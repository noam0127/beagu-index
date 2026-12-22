-- 2026 Q49 reviewed school means. No grants on private objects, no supplied answers or automatic approvals.
begin;
create table beagu_private.q49_evidence (
 receipt text primary key check(receipt ~ '^[a-f0-9]{64}$' and receipt <> repeat('0',64)),
 edition_pin text not null check(edition_pin ~ '^[a-f0-9]{64}$'),
 source_pin text not null check(source_pin ~ '^[a-f0-9]{64}$' and source_pin <> repeat('0',64)),
 school text not null check(school ~ '^[A-Z0-9]{7}$'),
 axis text not null check(axis in ('satisfaction','stay')),
 matched integer not null check(matched > 0),
 valid_n integer not null check(valid_n between 1 and matched),
 weighted bigint not null check(weighted between valid_n and 5::bigint*valid_n),
 field_hash text not null check(field_hash=encode(sha256(convert_to(
   '["'||source_pin||'","'||school||'","'||axis||'",'||valid_n||','||weighted||']','UTF8')),'hex')),
 definition_pin text not null check(definition_pin ~ '^[a-f0-9]{64}$' and definition_pin<>repeat('0',64)),
 scope_pin text not null check(scope_pin ~ '^[a-f0-9]{64}$' and scope_pin<>repeat('0',64)),
 paired_receipt text check(paired_receipt ~ '^[a-f0-9]{64}$' and paired_receipt<>repeat('0',64)),
 reviewer uuid not null, reviewed_at timestamptz not null,
 quality boolean not null check(quality), identity_review boolean not null check(identity_review),
 question_review boolean not null check(question_review), small_cell boolean not null check(small_cell),
 differencing boolean not null check(differencing), previous_edition boolean not null check(previous_edition),
 current_exposure boolean not null check(current_exposure), school_level2 boolean not null check(school_level2),
 inference_risk boolean not null check(not inference_risk)
);
-- The existing protected release operator supplies references to actual completed reviews only.
-- No browser, API or service-role INSERT/UPDATE/DELETE on this ledger.
create table beagu_private.q49_packet (
 digest text primary key check(digest ~ '^[a-f0-9]{64}$'),
 receipts text[] not null check(cardinality(receipts) between 1 and 2376 and array_ndims(receipts)=1 and array_position(receipts,null) is null),
 check(digest=encode(sha256(convert_to(array_to_string(receipts,','),'UTF8')),'hex')),
 selected boolean not null default false
);
create unique index q49_selected on beagu_private.q49_packet(selected) where selected;
create table beagu_private.q49_event (
 digest text not null references beagu_private.q49_packet(digest),
 step text not null check(step in ('PENDING','APPROVED','RETRACTED')),
 actor uuid not null, occurred_at timestamptz not null default clock_timestamp(),
 primary key(digest,step)
);
create table beagu_private.q49_revocation (
 receipt text primary key references beagu_private.q49_evidence(receipt),
 revoked_at timestamptz not null default clock_timestamp()
);
alter table beagu_private.q49_packet enable row level security;
alter table beagu_private.q49_event enable row level security;
alter table beagu_private.q49_evidence enable row level security;
alter table beagu_private.q49_revocation enable row level security;
revoke all on beagu_private.q49_packet,beagu_private.q49_event,beagu_private.q49_evidence,beagu_private.q49_revocation from public,anon,authenticated,service_role;
create function beagu_private.q49_immutable() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_table_name='q49_packet' and tg_op='UPDATE' then
   if old.digest=new.digest and old.receipts=new.receipts and
      (not old.selected or new.selected or exists(select 1 from beagu_private.q49_event where digest=old.digest and step='RETRACTED'))
      then return new; end if;
 end if;
 raise exception 'Q49_IMMUTABLE';
end $$;
revoke all on function beagu_private.q49_immutable() from public,anon,authenticated,service_role;
create trigger q49_immutable before update or delete on beagu_private.q49_evidence for each row execute function beagu_private.q49_immutable();
create trigger q49_immutable before update or delete on beagu_private.q49_packet for each row execute function beagu_private.q49_immutable();
create trigger q49_immutable before update or delete on beagu_private.q49_event for each row execute function beagu_private.q49_immutable();
create trigger q49_immutable before update or delete on beagu_private.q49_revocation for each row execute function beagu_private.q49_immutable();

create function beagu_private.q49_edition() returns text language sql stable set search_path='' as $$
 select encode(sha256(convert_to(string_agg(concat_ws('|',s.school_id,s.source_row,
   extract(epoch from s.imported_at)::numeric(24,6),extract(epoch from s.reviewed_at)::numeric(24,6)),
   chr(10) order by s.source_row),'UTF8')),'hex')
 from public.beagu_edited_school_rows s where s.survey_year=2026 and s.source_tab='2026 최종 편집본' and s.release_status='APPROVED'
 having min(source_row)=3847 and max(source_row)=5034 and count(*)=1188 and count(distinct school_id)=1188 and count(distinct source_row)=1188
$$;
revoke all on function beagu_private.q49_edition() from public,anon,authenticated,service_role;

create function beagu_private.q49_allowed(p_school text) returns boolean language sql stable set search_path='' as $$
 select exists(select from public.beagu_edited_school_rows s join public.schools z using(school_id)
   where s.school_id=p_school and s.survey_year=2026 and s.source_tab='2026 최종 편집본'
     and s.release_status='APPROVED' and s.reviewed_at is not null and s.reviewed_by is not null)
 and not exists(select from beagu_private.beagu_2026_civic_publication_hold h where h.school_id=p_school and h.active)
 and not exists(select from (select distinct on (a.access_level) a.decision
   from beagu_private.beagu_2026_percentile_v13_decisions a where a.school_id=p_school and a.access_level in (1,2)
   order by a.access_level,a.decided_at desc,a.id desc) d where d.decision='REVOKE')
$$;
revoke all on function beagu_private.q49_allowed(text) from public,anon,authenticated,service_role;

create function public.beagu_q49_owner(p_actor uuid,p_session uuid,p_action text,p_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 pin text; claims text[]; phase text; edition text; n int; schools int; unique_fields int; origins int;
begin
 if p_action is null or p_action not in ('preview','register','approve','retract') or
    not exists(select from public.beagu_admin_accounts where user_id=p_actor and enabled is true and role='owner')
    or public.beagu_admin_active_mfa_session(p_actor,p_session) is not true then raise exception 'OWNER_MFA';end if;
 perform pg_advisory_xact_lock(501,202649);
 select digest,receipts into pin,claims from beagu_private.q49_packet where selected for update;
 if not found then
   if p_action='preview' then return '{"state":"EMPTY"}'::jsonb; end if;
   raise exception 'EMPTY';
 end if;
 if p_action<>'preview' and pin is distinct from p_digest then raise exception 'STALE_PREVIEW';end if;
 phase:=case when exists(select from beagu_private.q49_event where digest=pin and step='RETRACTED') then 'RETRACTED'
             when exists(select from beagu_private.q49_event where digest=pin and step='APPROVED') then 'APPROVED'
             when exists(select from beagu_private.q49_event where digest=pin and step='PENDING') then 'PENDING'
             else 'READY' end;
 select count(*),count(distinct school),count(distinct(school,axis)),count(distinct source_pin)
  into n,schools,unique_fields,origins from beagu_private.q49_evidence where receipt=any(claims);
 if n<>cardinality(claims) or unique_fields<>n or origins<>1 then raise exception 'INVALID_PACKET';end if;
 if p_action in ('register','approve') or (p_action='preview' and phase in ('READY','PENDING')) then
   lock table public.beagu_edited_school_rows,public.schools,beagu_private.beagu_2026_civic_publication_hold,
    beagu_private.beagu_2026_percentile_v13_decisions,beagu_private.q49_revocation in share mode nowait;
   edition:=beagu_private.q49_edition();
   if edition is null or exists(select from beagu_private.q49_evidence e where e.receipt=any(claims)
     and (e.edition_pin<>edition or not isfinite(e.reviewed_at) or e.reviewed_at>clock_timestamp()
       or beagu_private.q49_allowed(e.school) is not true
       or exists(select from beagu_private.q49_revocation x where x.receipt=e.receipt)))
     then raise exception 'INELIGIBLE';end if;
   if exists(select axis from beagu_private.q49_evidence where receipt=any(claims) group by axis having count(distinct definition_pin)>1)
      or exists(select school from beagu_private.q49_evidence where receipt=any(claims) group by school
        having count(distinct matched)>1 or (count(paired_receipt)>0 and (count(paired_receipt)<>2 or count(distinct paired_receipt)<>1)))
     then raise exception 'DEFINITION_OR_PAIR_MISMATCH';end if;
 end if;
 if p_action='register' and phase='READY' then phase:='PENDING';
 elsif p_action='approve' and phase='PENDING' then phase:='APPROVED';
 elsif p_action='retract' and phase in ('READY','PENDING','APPROVED') then phase:='RETRACTED';
 elsif p_action<>'preview' then raise exception 'INVALID_TRANSITION';end if;
 if p_action<>'preview' then
   if public.beagu_admin_active_mfa_session(p_actor,p_session) is not true or not exists(select from public.beagu_admin_accounts where user_id=p_actor and enabled is true and role='owner')
     then raise exception 'EXPIRED';end if;
   insert into beagu_private.q49_event(digest,step,actor) values(pin,phase,p_actor);
 end if;
 return jsonb_build_object('state',phase,'digest',pin,'schools',schools,'items',n);
end $$;
revoke all on function public.beagu_q49_owner(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.beagu_q49_owner(uuid,uuid,text,text) to service_role;

create function public.beagu_q49_member_read(p_school text,p_token_hash text,p_level int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare auth jsonb; snapshot jsonb; claims text[]; edition text; a numeric; b numeric; pair boolean;
begin
 if (p_school ~ '^[A-Z0-9]{7}$' and p_token_hash ~ '^[0-9a-f]{64}$' and p_level=2) is not true then return null;end if;
 select p.receipts into claims from beagu_private.q49_packet p
  where p.selected and exists(select from beagu_private.q49_event e where e.digest=p.digest and e.step='PENDING')
   and exists(select from beagu_private.q49_event e where e.digest=p.digest and e.step='APPROVED'
      and e.occurred_at <= clock_timestamp()-interval '24 hours')
   and not exists(select from beagu_private.q49_event e where e.digest=p.digest and e.step='RETRACTED')
   and exists(select from beagu_private.q49_evidence q where q.receipt=any(p.receipts) and q.school=p_school);
 if claims is null then return null;end if;
 auth:=public.beagu_participation_auth_v2('verify',p_token_hash,null,null,false);
 if (auth->>'error' is null and auth->>'authKind'='personal' and nullif(auth->>'memberId','') is not null
     and auth->>'level'='2' and auth->'provisional'='false'::jsonb) is not true then return null;end if;
 edition:=beagu_private.q49_edition();
 if edition is null or beagu_private.q49_allowed(p_school) is not true then return null;end if;
 snapshot:=public.beagu_2026_edited_read_v1(array[p_school],p_level);
 if snapshot->'active' is distinct from 'true'::jsonb or jsonb_typeof(snapshot->'schools'->p_school) is distinct from 'object'
    then return null;end if;
 select max(e.weighted::numeric/e.valid_n) filter(where axis='satisfaction'),
        max(e.weighted::numeric/e.valid_n) filter(where axis='stay'),
        count(e.paired_receipt)=2 and count(distinct e.paired_receipt)=1 into a,b,pair
   from beagu_private.q49_evidence e where e.receipt=any(claims) and e.school=p_school and e.edition_pin=edition
    and not exists(select from beagu_private.q49_revocation x where x.receipt=e.receipt);
 if a is null and b is null then return null;end if;
 return jsonb_build_object('year',2026,'scope','school','id',p_school,'edition','2026:3847:1188','level',2,'status','APPROVED',
   'satisfaction',a,'stay',b,'total',case when pair then (a+b)/2 end);
end $$;
revoke all on function public.beagu_q49_member_read(text,text,int) from public,anon,authenticated;
grant execute on function public.beagu_q49_member_read(text,text,int) to service_role;
commit;
