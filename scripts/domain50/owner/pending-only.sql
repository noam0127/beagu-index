-- Candidate only. No survey data, no change to authentication or public read policy.
-- The existing protected release operator may stage a separately reviewed packet.
-- The web caller never supplies the packet, quality findings, ACLs or school identifiers.
begin;
create table beagu_private.domain50_packet(
 digest text primary key check(digest ~ '^[0-9a-f]{64}$'),
 body text not null check(encode(sha256(convert_to(body,'UTF8')),'hex')=digest),
 selected boolean not null default false
);
create unique index domain50_selected on beagu_private.domain50_packet(selected) where selected;
create table beagu_private.domain50_event(
 digest text not null references beagu_private.domain50_packet, step text not null check(step in ('PENDING','RETRACTED')),
 actor uuid not null, occurred_at timestamptz not null default clock_timestamp(),
 primary key(digest,step)
);
alter table beagu_private.domain50_packet enable row level security;
alter table beagu_private.domain50_event enable row level security;
revoke all on beagu_private.domain50_packet,beagu_private.domain50_event from public,anon,authenticated,service_role;

create function public.beagu_domain50_owner(p_actor uuid,p_session uuid,p_action text,p_digest text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 b jsonb; pin text; cur text; phase text; n int; done int; schools int; current_source text;
 f constant text:='2026-DOMAIN-Q50-BURDEN-R4';
 v constant text:='2026:3847:1188';
begin
 if p_action is null or p_action not in ('preview','register','retract') or
    not exists(select from public.beagu_admin_accounts where user_id=p_actor and enabled is true and role='owner')
    or public.beagu_admin_active_mfa_session(p_actor,p_session) is not true then raise exception 'OWNER_MFA';end if;
 perform pg_advisory_xact_lock(501,202650);
 select digest,body::jsonb into pin,b from beagu_private.domain50_packet where selected for update;
 if not found then
  if p_action='preview' then return '{"state":"EMPTY"}'::jsonb; end if;
  raise exception 'EMPTY';
 end if;
 if p_action<>'preview' and pin is distinct from p_digest then raise exception 'STALE_PREVIEW';end if;
 phase:=case when exists(select from beagu_private.domain50_event e where e.digest=pin and step='RETRACTED') then 'RETRACTED'
             when exists(select from beagu_private.domain50_event e where e.digest=pin and step='PENDING') then 'PENDING'
             else 'READY' end;
 if b->>'formula' is distinct from f or b->>'edition' is distinct from v or (b->>'matrix' ~ '^[0-9a-f]{64}$') is not true
    or jsonb_typeof(b->'metrics') is distinct from 'array' or jsonb_typeof(b->'definitions') is distinct from 'array'
    then raise exception 'WRONG_CONTRACT';end if;
 select count(*),count(distinct r->>'school'),count(distinct (r->>'school',r->>'key'))
 into n,schools,done from jsonb_array_elements(b->'metrics') r;
 if n not between 1 and 9504 or n<>done then raise exception 'INVALID_SET';end if;
 if phase='READY' then
  -- Recheck the full approved edition and withdrawals in the same transaction as registration.
  lock table public.beagu_edited_school_rows,beagu_private.beagu_2026_civic_publication_hold,
   beagu_private.beagu_2026_percentile_v13_decisions in share mode nowait;
  select encode(sha256(convert_to(string_agg(concat_ws('|',s.school_id,s.source_row,
   extract(epoch from s.imported_at)::numeric(24,6),extract(epoch from s.reviewed_at)::numeric(24,6)),
   chr(10) order by s.source_row),'UTF8')),'hex') into current_source
   from public.beagu_edited_school_rows s where s.survey_year=2026 and s.source_tab='2026 최종 편집본' and s.release_status='APPROVED'
   having min(source_row)=3847 and max(source_row)=5034 and count(*)=1188 and count(distinct school_id)=1188 and count(distinct source_row)=1188;
  if current_source is null or current_source is distinct from b->>'editionPin' then raise exception 'EDITION_CHANGED';end if;
  if exists(
    select from jsonb_array_elements(b->'metrics') r
    left join public.beagu_edited_school_rows s on s.school_id=r->>'school' and s.survey_year=2026 and s.release_status='APPROVED' and s.source_tab='2026 최종 편집본'
    left join public.schools z on z.school_id=s.school_id
    left join jsonb_array_elements(b->'definitions') d on d->>'question_id'=r->>'key'
    where (z.school_id is not null and s.reviewed_at is not null and s.reviewed_by is not null and
      r->>'key' ~ '^D26R4_0[1-8]$' and r->>'value' ~ '^(100[.]0|[0-9]{1,2}[.][0-9])$'
      and (r->>'teachers')::int>=10 and (r->>'n')::int between 1 and (r->>'available')::int
      and r->>'quality' ~ '^[0-9a-f]{64}$' and r->>'scope' ~ '^[0-9a-f]{64}$' and r->>'sha' ~ '^[0-9a-f]{64}$'
      and d->>'source_ref'=f and d->>'survey_year'='2026' and d->>'access_level'='2' and d->>'verified'='false'
      and d#>>'{scoring,formula}'=f and d#>>'{scoring,release_version}'=v and d#>>'{scoring,matrix_sha256}'=b->>'matrix'
      and not exists(select from beagu_private.beagu_2026_civic_publication_hold h where h.school_id=s.school_id and h.active)
      and coalesce((select decision from beagu_private.beagu_2026_percentile_v13_decisions a where a.school_id=s.school_id
            and access_level=2 order by decided_at desc,id desc limit 1),'')<>'REVOKE') is not true
  ) then raise exception 'INELIGIBLE';end if;
 end if;
 if p_action='register' then
  if phase<>'READY' then raise exception 'ALREADY_PROCESSED';end if;
  insert into public.beagu_metric_catalog(survey_year,question_id,label,meaning,interpretation,direction,unit,spatial_scope,source_ref,scoring,value_type,minimum,maximum,access_level,verified)
   select 2026,d->>'question_id',d->>'label',d->>'meaning',d->>'interpretation',d->>'direction','점','학교',f,d->'scoring','number',0,100,2,false
    from jsonb_array_elements(b->'definitions') d where exists(select from jsonb_array_elements(b->'metrics') r where r->>'key'=d->>'question_id')
   on conflict(survey_year,question_id) do nothing;
  insert into public.beagu_release_metrics_v2(school_id,survey_year,question_id,access_level,n_valid,teacher_count,label,value,topic,source_ref,quality_status,release_version,approval_status,privacy_status,payload_sha256,identity_reviewed,question_reviewed,small_cell_reviewed,differencing_reviewed)
   select r->>'school',2026,r->>'key',2,(r->>'n')::int,(r->>'teachers')::int,c.label,r->>'value',r->>'topic',f||':'||(b->>'matrix'),'REVIEWED',v,'PENDING','NEEDS_REVIEW',r->>'sha',false,false,false,false
   from jsonb_array_elements(b->'metrics') r join public.beagu_metric_catalog c on c.survey_year=2026 and c.question_id=r->>'key' and c.access_level=2 and c.source_ref=f
   join jsonb_array_elements(b->'definitions') d on d->>'question_id'=c.question_id and c.label=d->>'label' and c.scoring=d->'scoring' and c.direction=d->>'direction';
  get diagnostics done=row_count;
  if done<>n then raise exception 'CATALOG_CONFLICT';end if;
  phase:='PENDING';
 elsif p_action='retract' then
  if phase<>'PENDING' then raise exception 'NOT_PENDING';end if;
  update public.beagu_release_metrics_v2 m set approval_status='REJECTED'
   from jsonb_array_elements(b->'metrics') r where m.school_id=r->>'school' and m.survey_year=2026 and m.question_id=r->>'key' and m.payload_sha256=r->>'sha'
   and m.release_version=v and m.approval_status='PENDING' and m.privacy_status='NEEDS_REVIEW' and m.approved_at is null;
  get diagnostics done=row_count;
  if done<>n then raise exception 'NO_LONGER_PENDING';end if;
  phase:='RETRACTED';
 end if;
 if p_action<>'preview' then
  if public.beagu_admin_active_mfa_session(p_actor,p_session) is not true or not exists(select from public.beagu_admin_accounts where user_id=p_actor and enabled is true and role='owner') then raise exception 'EXPIRED';end if;
  insert into beagu_private.domain50_event(digest,step,actor) values(pin,phase,p_actor);
 end if;
 return jsonb_build_object('state',phase,'digest',pin,'schools',schools,'items',n);
end $$;
revoke all on function public.beagu_domain50_owner(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.beagu_domain50_owner(uuid,uuid,text,text) to service_role;
commit;
