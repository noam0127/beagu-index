-- Uninstalled draft. Depends on the existing private edition archive and owner MFA functions.
begin;

create table beagu_private.waterway_501_control (
 singleton boolean primary key default true check (singleton),
 revision integer not null check (revision > 0),
 high_water integer not null check (high_water between 1000 and 2147482000 and high_water % 1000 = 0),
 approved_edition integer not null check (approved_edition = case high_water when 1000 then 1056 else high_water end),
 approved_schools text[] not null,
 stopped_schools text[] not null,
 paused boolean not null default true,
 pending boolean not null default true,
 reconciled boolean not null default false,
 corrections_verified boolean not null default false,
 review_hash text not null check (review_hash ~ '^[a-f0-9]{64}$')
);

create table beagu_private.waterway_501_candidate (
 singleton boolean primary key default true check (singleton),
 revision integer not null,
 digest text not null check (digest ~ '^[a-f0-9]{64}$'),
 status text not null check (status in ('AWAITING_501','STAGED','HOLD')),
 target integer not null,
 eligible integer not null check (eligible >= target),
 source_id text not null,
 matrix jsonb,
 manifest jsonb not null,
 received_at timestamptz not null default clock_timestamp(),
 check ((status = 'AWAITING_501') = (matrix is not null))
);

alter table beagu_private.waterway_501_control enable row level security;
alter table beagu_private.waterway_501_candidate enable row level security;
revoke all on beagu_private.waterway_501_control, beagu_private.waterway_501_candidate
 from public, anon, authenticated, service_role;

-- Only a database owner can configure reviewed controls. Preserve the revision
-- across withdrawals by updating the control row; a new revision invalidates the slot.
create function beagu_private.waterway_501_control_change() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
 if tg_op = 'DELETE' then raise exception 'pause the existing control revision'; end if;
 if tg_op = 'UPDATE' and new.revision <= old.revision then raise exception 'revision must advance'; end if;
 if array_ndims(new.approved_schools) is distinct from 1 or cardinality(new.approved_schools) = 0
    or coalesce(array_ndims(new.stopped_schools),1) <> 1
    or exists (select from unnest(new.approved_schools || new.stopped_schools) as s(id)
               where id is null or id !~ '^[A-Z0-9]{7}$')
    or (select count(distinct id) from unnest(new.approved_schools) as s(id)) <> cardinality(new.approved_schools)
    or (select count(distinct id) from unnest(new.stopped_schools) as s(id)) <> cardinality(new.stopped_schools)
 then raise exception 'invalid reviewed school set'; end if;
 delete from beagu_private.waterway_501_candidate where singleton;
 return new;
end $$;
revoke all on function beagu_private.waterway_501_control_change() from public, anon, authenticated, service_role;
create trigger waterway_501_review_change before insert or update or delete on beagu_private.waterway_501_control
 for each row execute function beagu_private.waterway_501_control_change();

-- The service entry point authenticates the caller before passing owner/session
-- identifiers. No client role can invoke the RPC or write to either table.
create function public.beagu_2026_private_501_v1(p_op text, p_revision integer, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
 c beagu_private.waterway_501_control%rowtype;
 q beagu_private.waterway_501_candidate%rowtype;
 held constant jsonb := '{"ok":false,"status":"HOLD","publicationAuthorized":false}';
 receipt jsonb;
 m jsonb;
 summary jsonb;
 archive_ack jsonb;
 matrix_digest text;
 school_count integer;
 matched_count bigint;
 target_count integer;
 eligible_count integer;
 owner_id uuid;
 session_id uuid;
begin
 if p_op is null or p_op not in ('control','hold','put','status','stage')
    or jsonb_typeof(p_payload) is distinct from 'object' then return held; end if;

 if p_op in ('status','stage') then
  if (p_payload - case when p_op='status' then array['actor','session'] else array['actor','session','digest'] end) <> '{}'::jsonb
     or not (p_payload ?& array['actor','session'])
     or (p_op='stage' and not (p_payload ? 'digest')) then return held; end if;
  begin
   owner_id := (p_payload->>'actor')::uuid;
   session_id := (p_payload->>'session')::uuid;
  exception when invalid_text_representation then raise exception 'owner MFA required'; end;
  if session_id is null or not exists (
   select from public.beagu_admin_accounts where user_id=owner_id and enabled and role='owner'
  ) or not coalesce(public.beagu_admin_active_mfa_session(owner_id,session_id),false)
  then raise exception 'owner MFA required'; end if;
 end if;

 select * into c from beagu_private.waterway_501_control where singleton for update;
 if not found or c.paused or c.pending or not c.reconciled or not c.corrections_verified then return held; end if;
 if p_op='control' then
  if p_payload <> '{}'::jsonb then return held; end if;
  return jsonb_build_object('ok',true,'status','READY','publicationAuthorized',false,'control',jsonb_build_object(
   'revision',c.revision,'highWater',c.high_water,'approvedEdition',c.approved_edition,
   'approvedSchools',c.approved_schools,'stoppedSchools',c.stopped_schools,'paused',c.paused,
   'pending',c.pending,'reconciled',c.reconciled,'correctionsVerified',c.corrections_verified,'reviewHash',c.review_hash));
 end if;
 if p_revision is distinct from c.revision and (p_op<>'status' or p_revision is distinct from 0) then return held; end if;

 select * into q from beagu_private.waterway_501_candidate where singleton;
 if p_op='hold' then
  update beagu_private.waterway_501_candidate set status='HOLD',matrix=null
   where singleton and revision=c.revision and status='AWAITING_501';
  return held || jsonb_build_object('ok',true);
 end if;
 if q.revision is not null and
    (q.revision<>c.revision or q.status='HOLD' or q.received_at <= clock_timestamp()-interval '2 hours') then
  update beagu_private.waterway_501_candidate set status='HOLD',matrix=null
   where singleton and status='AWAITING_501';
  return held;
 end if;

 if p_op='put' then
  if not (p_payload ?& array['target','eligible','carry','matrix','manifest','sourceId','reviewHash'])
     or (p_payload-array['target','eligible','carry','matrix','manifest','sourceId','reviewHash']) <> '{}'::jsonb
     or p_payload->>'reviewHash' is distinct from c.review_hash
     or jsonb_typeof(p_payload->'sourceId') is distinct from 'string' or (p_payload->>'sourceId') !~ '^[A-Za-z0-9_-]{20,128}$'
     or jsonb_typeof(p_payload->'target') is distinct from 'number'
     or jsonb_typeof(p_payload->'eligible') is distinct from 'number'
     or jsonb_typeof(p_payload->'carry') is distinct from 'number' then return held; end if;
  target_count := c.high_water + 1000;
  if (p_payload->>'target')::numeric <> target_count
     or (p_payload->>'eligible') !~ '^[0-9]{1,10}$'
     or (p_payload->>'eligible')::numeric not between target_count and 2147483647
     or (p_payload->>'carry')::numeric <> (p_payload->>'eligible')::numeric-target_count then return held; end if;
  eligible_count := (p_payload->>'eligible')::integer;
  m := p_payload->'matrix';
  summary := p_payload->'manifest';
  if jsonb_typeof(m) is distinct from 'array' or jsonb_typeof(summary) is distinct from 'object' then return held; end if;
  if jsonb_array_length(m) not between 2 and 10001 or octet_length(m::text)>32000000
     or m->0->>0 is distinct from 'school_id' or m->0->>10 is distinct from 'matched_response_count'
     or m->0->>57 is distinct from 'Q31' or summary->>'status' is distinct from 'STRUCTURAL_PASS_PRIVATE_ONLY'
     or summary->'publicationAuthorized' is distinct from 'false'::jsonb
     or summary->'matched' is distinct from to_jsonb(target_count)
     or summary->'schools' is distinct from to_jsonb(jsonb_array_length(m)-1)
     or summary-array['status','schools','matched','eligible','viObs','invalid','mbti','typeConflict','unknown_option_cells','duplicate_suspect_rows','mandatory_missing_rows','schools_needing_row_or_choice_review','publicationAuthorized'] <> '{}'::jsonb
  then return held; end if;
  if exists(select from jsonb_array_elements(m) s(r) where jsonb_typeof(r)<>'array') then return held; end if;
  if exists(select from jsonb_array_elements(m) s(r) where jsonb_array_length(r)<>79)
     or exists(select from jsonb_array_elements(m-0) s(r)
       where jsonb_typeof(r->0) is distinct from 'string' or not ((r->>0)=any(c.approved_schools))
          or (r->>0)=any(c.stopped_schools) or coalesce(r->>57,'')<>''
          or jsonb_typeof(r->10) is distinct from 'number' or (r->>10) !~ '^[1-9][0-9]{0,8}$') then return held; end if;
  select count(distinct r->>0),sum((r->>10)::integer) into school_count,matched_count
   from jsonb_array_elements(m-0) s(r);
  if school_count<>jsonb_array_length(m)-1 or matched_count<>target_count then return held; end if;
  matrix_digest := encode(sha256(convert_to(m::text,'UTF8')),'hex');
  if q.revision is null then
   insert into beagu_private.waterway_501_candidate(singleton,revision,digest,status,target,eligible,source_id,matrix,manifest)
    values(true,c.revision,matrix_digest,'AWAITING_501',target_count,eligible_count,p_payload->>'sourceId',m,summary);
   return jsonb_build_object('ok',true,'status','AWAITING_501','revision',c.revision,'target',target_count,'publicationAuthorized',false);
  end if;
  if q.digest=matrix_digest and q.source_id=p_payload->>'sourceId' and q.manifest=summary and q.eligible=eligible_count then
   if q.status='AWAITING_501' then
    update beagu_private.waterway_501_candidate set received_at=clock_timestamp() where singleton;
   end if;
   return jsonb_build_object('ok',true,'status','EXISTING','revision',c.revision,'target',q.target,'publicationAuthorized',false);
  end if;
  -- Divergent inputs require a newly reviewed control revision; never replace the slot.
  update beagu_private.waterway_501_candidate set status='HOLD',matrix=null where singleton and status='AWAITING_501';
  return held;
 end if;

 if q.revision is null then return held; end if;
 receipt := jsonb_build_object('ok',true,'revision',q.revision,'digest',q.digest,'target',q.target,
  'eligible',q.eligible,'carry',q.eligible-q.target,'schools',q.manifest->'schools','publicationAuthorized',false);
 if p_op='status' then return receipt || jsonb_build_object('status',q.status); end if;
 if p_payload->>'digest' is distinct from q.digest then return held; end if;
 if q.status='STAGED' then return receipt || jsonb_build_object('status','STAGED'); end if;
 archive_ack := public.beagu_2026_edition_archive_stage_v1(owner_id,session_id,q.source_id,
  '물길 '||q.target::text||'건 비공개 검토',q.matrix,q.manifest);
 if archive_ack->'ok' is distinct from 'true'::jsonb or archive_ack->'publicationAuthorized' is distinct from 'false'::jsonb
    or archive_ack->>'edition_sha256' is distinct from q.digest then raise exception 'private archive acknowledgement mismatch'; end if;
 update beagu_private.waterway_501_candidate set status='STAGED',matrix=null where singleton;
 return receipt || jsonb_build_object('status','STAGED');
end $$;
revoke all on function public.beagu_2026_private_501_v1(text,integer,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.beagu_2026_private_501_v1(text,integer,jsonb) to service_role;
commit;
