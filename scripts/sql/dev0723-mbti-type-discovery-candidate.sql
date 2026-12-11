-- DEV-0723 candidate only. No production install without central approval.
begin;
create or replace function beagu_private.beagu_mbti_type_discovery_v1(p_token_sha256 text,p_type text,p_seed text)
returns jsonb language plpgsql stable security definer set search_path = '' as $function$
declare summary jsonb; edition text; ids jsonb;
begin
 if p_token_sha256 is null or p_token_sha256 !~ '^[a-f0-9]{64}$' or p_type is null or p_type !~ '^[EI][SN][TF][JP]$'
 or p_seed is null or p_seed !~ '^[a-f0-9]{32}$'
 or not exists(select 1 from public.beagu_level_sessions s where s.token_sha256=p_token_sha256 and s.access_level=2 and s.identity_visitor_id is not null and s.expires_at>now())
 then return null; end if;
 -- Never broaden the permitted aggregate cohort or ignore its revocation/hold gate.
 summary:=public.beagu_2026_edited_mbti_read_r6e(p_token_sha256,array[]::text[]);
 edition:=summary->>'edition';
 if summary->>'status' is distinct from 'ready' or summary->>'level' is distinct from '2'
 or edition is null or edition !~ '^2026:[1-9][0-9]*:[1-9][0-9]*$'
 or not coalesce((summary->'types') ? p_type,false)
 then return jsonb_build_object('status','source_unavailable'); end if;
 with active as materialized (
  select school_id,source_row from public.beagu_edited_school_rows
  where survey_year=2026 and source_tab='2026 최종 편집본' and release_status='APPROVED'
 ), extent as (
  select min(source_row) s,max(source_row) e,count(*) n,count(distinct school_id) ids,count(distinct source_row) rn from active
 ), bound as (
  select m.payload from extent x join beagu_private.beagu_2026_edition_mbti_r6e m on m.edition_start=x.s and m.edition_schools=x.n
  where x.n between 1 and 7000 and x.e-x.s+1=x.n and x.ids=x.n and x.rn=x.n and m.payload->>'edition'=edition
 ), eligible as (
  select distinct a.school_id from active a join public.schools s on s.school_id=a.school_id and s.status='운영'
  cross join bound b
  where a.school_id ~ '^[A-Z0-9]{7}$' and b.payload->'schools'->a.school_id->>'status'='published'
   and b.payload->'schools'->a.school_id->>'type'=p_type
   and not exists(select 1 from beagu_private.beagu_2026_civic_publication_hold h where h.school_id=a.school_id and h.active)
   and not exists(select 1 from (select distinct on (d.access_level) d.decision from beagu_private.beagu_2026_percentile_v13_decisions d
     where d.school_id=a.school_id and d.access_level in (1,2) order by d.access_level,d.decided_at desc,d.id desc) latest where latest.decision='REVOKE')
   and not exists(select 1 from (select z.action,z.evidence from beagu_private.beagu_2026_results_approval_audit z where z.school_id=a.school_id
     order by z.recorded_at desc,z.id desc limit 1) latest where latest.action='WITHHELD' and latest.evidence->>'decision'='HOLD')
 ), sampled as (
  select school_id from eligible order by md5(p_seed||school_id),school_id limit 15
 )
 select coalesce(jsonb_agg(school_id order by md5(p_seed||school_id),school_id),'[]'::jsonb) into ids from sampled;
 return jsonb_build_object('status','ready','edition',edition,'ids',ids);
end $function$;
-- Preserve existing denial of direct SELECT on private MBTI and audit tables.
revoke all on function beagu_private.beagu_mbti_type_discovery_v1(text,text,text) from public,anon,authenticated;
grant execute on function beagu_private.beagu_mbti_type_discovery_v1(text,text,text) to service_role;
create or replace function public.beagu_mbti_type_discovery_v1(p_token_sha256 text,p_type text,p_seed text)
returns jsonb language sql stable security invoker set search_path = '' as $wrapper$
 select beagu_private.beagu_mbti_type_discovery_v1(p_token_sha256,p_type,p_seed);
$wrapper$;
revoke all on function public.beagu_mbti_type_discovery_v1(text,text,text) from public,anon,authenticated;
grant execute on function public.beagu_mbti_type_discovery_v1(text,text,text) to service_role;
commit;
