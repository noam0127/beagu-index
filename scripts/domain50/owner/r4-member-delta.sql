-- Delta on the installed v33 owner procedure. Never migrate a prior packet or its receipts.
begin;
set local lock_timeout='2s';
select pg_advisory_xact_lock(501,202650);
lock table beagu_private.domain50_packet,public.beagu_metric_catalog,public.beagu_release_metrics_v2 in access exclusive mode nowait;
do $migration$
declare
 owner_fn regprocedure:='public.beagu_domain50_owner(uuid,uuid,text,text)'::regprocedure;
 expected text:=$old$CHECK ((access_level =
CASE
    WHEN ((survey_year = 2026) AND ((question_id = 'percentile'::text) OR (question_id ~ '^Q(0[1-9]|1[0-3])$'::text))) THEN 1
    ELSE 2
END))$old$;
 src text;
begin
 if (select encode(sha256(convert_to(prosrc,'UTF8')),'hex') from pg_proc where oid=owner_fn)
      is distinct from 'bb5f7aa216d440a449af4ad781d7b6907fdcf4f943fee335b1ae6f6c9b34a694'
    or has_function_privilege('anon',owner_fn,'execute') or has_function_privilege('authenticated',owner_fn,'execute')
    or not has_function_privilege('service_role',owner_fn,'execute')
    or (select pg_get_constraintdef(oid) from pg_constraint where conrelid='public.beagu_metric_catalog'::regclass and conname='beagu_metric_catalog_check2') is distinct from expected
    or (select pg_get_constraintdef(oid) from pg_constraint where conrelid='public.beagu_release_metrics_v2'::regclass and conname='beagu_release_metrics_level_policy') is distinct from expected
    then raise exception 'OWNER_OR_LEVEL_POLICY_CHANGED';end if;
 if exists(select from beagu_private.domain50_packet)
    or exists(select from public.beagu_metric_catalog where survey_year=2026 and question_id like 'D26R4%')
    or exists(select from public.beagu_release_metrics_v2 where survey_year=2026 and question_id like 'D26R4%')
    then raise exception 'R4_SCOPE_NOT_EMPTY';end if;
 -- Preserve the original signature, MFA, owner, PENDING-only state machine, grants and audit.
 src:=pg_get_functiondef(owner_fn);
 src:=replace(src,$a$if b->>'formula' is distinct from f$a$,$a$if b->'access_level' is distinct from '1'::jsonb or b->>'formula' is distinct from f$a$);
 src:=replace(src,$a$d->>'access_level'='2'$a$,$a$d->'access_level'='1'::jsonb$a$);
 src:=replace(src,$a$coalesce((select decision from beagu_private.beagu_2026_percentile_v13_decisions a where a.school_id=s.school_id
            and access_level=2 order by decided_at desc,id desc limit 1),'')<>'REVOKE'$a$,$a$not exists (
        select from (select distinct on (a.access_level) a.decision
          from beagu_private.beagu_2026_percentile_v13_decisions a
          where a.school_id=s.school_id and a.access_level in (1,2)
          order by a.access_level,a.decided_at desc,a.id desc) latest where latest.decision='REVOKE')$a$);
 src:=replace(src,'0,100,2,false','0,100,1,false');
 src:=replace(src,$a$2026,r->>'key',2,$a$,$a$2026,r->>'key',1,$a$);
 src:=replace(src,'c.access_level=2','c.access_level=1');
 if position('distinct on (a.access_level)' in src)=0 or position('c.access_level=1' in src)=0
    or position('access_level=2' in src)>0 then raise exception 'UNEXPECTED_SOURCE';end if;
 execute src;
end $migration$;

-- The two exceptions are restricted to the same R4 formula, edition and eight school keys.
alter table public.beagu_metric_catalog drop constraint beagu_metric_catalog_check2,
 add constraint beagu_metric_catalog_check2 check (case when survey_year=2026 and question_id ~ '^D26R4_0[1-8]$'
 then (access_level=1 and source_ref='2026-DOMAIN-Q50-BURDEN-R4' and scoring->>'formula'=source_ref
       and scoring->>'release_version'='2026:3847:1188' and scoring->>'matrix_sha256' ~ '^[a-f0-9]{64}$') is true
 else access_level=case when survey_year=2026 and (question_id='percentile' or question_id ~ '^Q(0[1-9]|1[0-3])$') then 1 else 2 end end);
alter table public.beagu_release_metrics_v2 drop constraint beagu_release_metrics_level_policy,
 add constraint beagu_release_metrics_level_policy check (case when survey_year=2026 and question_id ~ '^D26R4_0[1-8]$'
 then (access_level=1 and release_version='2026:3847:1188' and source_ref ~ '^2026-DOMAIN-Q50-BURDEN-R4:[a-f0-9]{64}$') is true
 else access_level=case when survey_year=2026 and (question_id='percentile' or question_id ~ '^Q(0[1-9]|1[0-3])$') then 1 else 2 end end);

-- Internal to the existing school read. No browser EXECUTE or new table privilege.
-- Mirror the personal membership check used by the existing subscription route.
create function public.beagu_domain50_member_read(p_token_hash text,p_school text,p_level int)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 auth jsonb; packet jsonb; snapshot jsonb; current_pin text; result jsonb;
 f constant text:='2026-DOMAIN-Q50-BURDEN-R4';
 v constant text:='2026:3847:1188';
begin
 if (p_school ~ '^[A-Z0-9]{7}$' and p_token_hash ~ '^[0-9a-f]{64}$' and p_level in (1,2)) is not true then return null;end if;
 if not exists(select from public.beagu_release_metrics_v2 where school_id=p_school and survey_year=2026
    and release_version=v and access_level=1 and question_id ~ '^D26R4_0[1-8]$' and approval_status='APPROVED') then return null;end if;
 auth:=public.beagu_participation_auth_v2('verify',p_token_hash,null,null,false);
 if (auth->>'error' is null and auth->>'authKind'='personal' and nullif(auth->>'memberId','') is not null
     and auth->>'level' in ('1','2') and (auth->>'level')::int>=p_level
     and auth->'provisional'='false'::jsonb) is not true then return null;end if;

 select p.body::jsonb into packet from beagu_private.domain50_packet p
  where p.selected and exists(select from beagu_private.domain50_event e where e.digest=p.digest and e.step='PENDING')
   and not exists(select from beagu_private.domain50_event e where e.digest=p.digest and e.step='RETRACTED');
 if (packet->'access_level'='1'::jsonb and packet->>'formula'=f and packet->>'edition'=v) is not true then return null;end if;
 select encode(sha256(convert_to(string_agg(concat_ws('|',s.school_id,s.source_row,
   extract(epoch from s.imported_at)::numeric(24,6),extract(epoch from s.reviewed_at)::numeric(24,6)),
   chr(10) order by s.source_row),'UTF8')),'hex') into current_pin
   from public.beagu_edited_school_rows s where s.survey_year=2026 and s.source_tab='2026 최종 편집본' and s.release_status='APPROVED'
   having min(source_row)=3847 and max(source_row)=5034 and count(*)=1188 and count(distinct school_id)=1188 and count(distinct source_row)=1188;
 if current_pin is null or current_pin is distinct from packet->>'editionPin' then return null;end if;
 snapshot:=public.beagu_2026_edited_read_v1(array[p_school],p_level);
 if snapshot->'active' is distinct from 'true'::jsonb or jsonb_typeof(snapshot->'schools'->p_school) is distinct from 'object'
    then return null;end if;

 -- Only reviewed, still-active school values. No counts, source cells, identities or receipts leave SQL.
 select jsonb_agg(jsonb_build_object('key',m.question_id,'value',m.value,'label',c.label,
    'meaning',c.meaning,'direction',c.direction,'topic',m.topic,'scoring',c.scoring,
    'approved_at',m.approved_at,'status',m.approval_status,'access_level',m.access_level) order by m.question_id)
 into result from public.beagu_release_metrics_v2 m
 join public.beagu_metric_catalog c using(survey_year,question_id)
 join public.beagu_edited_school_rows s on s.school_id=m.school_id and s.survey_year=2026
    and s.source_tab='2026 최종 편집본' and s.release_status='APPROVED' and s.reviewed_at is not null and s.reviewed_by is not null
 join jsonb_array_elements(packet->'metrics') r on r->>'school'=m.school_id and r->>'key'=m.question_id and r->>'sha'=m.payload_sha256
 join jsonb_array_elements(packet->'definitions') d on d->>'question_id'=m.question_id and d->'access_level'='1'::jsonb
    and d->>'source_ref'=f and d->'scoring'=c.scoring and d->>'label'=c.label and d->>'meaning'=c.meaning and d->>'direction'=c.direction
 where m.school_id=p_school and m.survey_year=2026 and m.question_id ~ '^D26R4_0[1-8]$'
    and m.release_version=v and m.access_level=1 and c.access_level=1 and c.verified is true
    and nullif(btrim(c.verification_evidence),'') is not null and c.label=m.label and c.unit='점'
    and c.spatial_scope='학교' and c.value_type='number' and c.minimum=0 and c.maximum=100
    and c.source_ref=f and c.scoring->>'formula'=f and c.scoring->>'release_version'=v
    and c.scoring->>'matrix_sha256'=packet->>'matrix' and m.source_ref=f||':'||(packet->>'matrix')
    and m.approval_status='APPROVED' and m.privacy_status='PASSED' and m.quality_status='REVIEWED'
    and m.identity_reviewed and m.question_reviewed and m.small_cell_reviewed and m.differencing_reviewed
    and m.approved_at is not null and nullif(btrim(m.approved_by),'') is not null and nullif(btrim(m.approval_evidence),'') is not null
    and r->>'quality' ~ '^[0-9a-f]{64}$' and r->>'scope' ~ '^[0-9a-f]{64}$'
    and m.value=r->>'value' and m.topic=r->>'topic' and m.n_valid=(r->>'n')::int and m.teacher_count=(r->>'teachers')::int
    and m.teacher_count>=10 and m.n_valid between 1 and (r->>'available')::int
    and not exists(select from beagu_private.beagu_2026_civic_publication_hold h where h.school_id=s.school_id and h.active)
    and not exists (
        select from (select distinct on (a.access_level) a.decision
          from beagu_private.beagu_2026_percentile_v13_decisions a
          where a.school_id=s.school_id and a.access_level in (1,2)
          order by a.access_level,a.decided_at desc,a.id desc) latest where latest.decision='REVOKE');
 if jsonb_array_length(result) between 1 and 8 then
   return jsonb_build_object('year',2026,'formula',f,'edition',v,'school',p_school,'level',p_level,'items',result);
 end if;
 return null;
end $$;
revoke all on function public.beagu_domain50_member_read(text,text,int) from public,anon,authenticated;
grant execute on function public.beagu_domain50_member_read(text,text,int) to service_role;
commit;
