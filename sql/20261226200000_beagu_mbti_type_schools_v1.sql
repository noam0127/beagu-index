-- =====================================================================
-- 2026-12-26 v2.02.28 · 학교 MBTI 유형별 학교 목록 (Lv.2 전용)
-- =====================================================================
-- school-mbti.html 의 「이 유형의 학교 목록」이 쓰는 서버 조회.
--  - 기존 집계 함수(beagu_2026_edited_mbti_read_r6e)의 검증 조건을 그대로 따른다:
--    승인 편집본 범위·edition 일치·aggregateReview REVOKED 제외·보류/철회/제외 학교 제외.
--  - 집계 공개가 허용된(같은 기준으로 schools>=10·나머지>=10·단일 소표본군 제외) 유형만 반환한다.
--  - 반환값은 school_id 목록뿐이다(이름·지역·원응답·개인정보 없음). 화면은 공개 학교 명부 JSON으로 이름을 붙인다.
--  - Lv.2 세션(identity_visitor_id 있음)만. service_role 전용 실행.
--  주의: 운영 DB에 적용 전 검토 필요(미적용). 로컬 후보 파일이다.
-- =====================================================================
create or replace function public.beagu_2026_edited_mbti_type_schools_v1(p_token_sha256 text, p_type text)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare result jsonb;
begin
  if p_token_sha256 is null or p_token_sha256 !~ '^[a-f0-9]{64}$'
     or p_type is null or p_type !~ '^[EI][SN][TF][JP]$'
     or not exists (
       select 1 from public.beagu_level_sessions s
        where s.token_sha256 = p_token_sha256 and s.expires_at > now()
          and s.access_level = 2 and s.identity_visitor_id is not null
     )
  then return null; end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname = 'beagu_2026_auto_hidden_ids')
  then return jsonb_build_object('status', 'source_changed'); end if;

  with active as materialized (
    select school_id, source_row from public.beagu_edited_school_rows
     where survey_year = 2026 and source_tab = '2026 최종 편집본' and release_status = 'APPROVED'
  ), extent as (
    select min(source_row) s, max(source_row) last_id, count(*) n,
           count(distinct school_id) ids, count(distinct source_row) rn from active
  ), bound as materialized (
    select m.payload p, e.n, '2026:' || e.s || ':' || e.n as edition
      from extent e
      join beagu_private.beagu_2026_edition_mbti_r6e m
        on m.edition_start = e.s and m.edition_schools = e.n
     where e.n between 1 and 7000 and e.last_id - e.s + 1 = e.n and e.ids = e.n and e.rn = e.n
  ), valid as materialized (
    select b.* from bound b
     where p->>'edition' = edition
       and p->'privateAggregate'->>'edition' = edition
       and p->'privateAggregate'->>'source' = 'registered_2026_edited_sheet'
       and p->'privateAggregate'->'year' = '2026'::jsonb
       and p->'privateAggregate'->>'asOf' = p->>'asOf'
       and p->'privateAggregate'->>'asOf' ~ '^2026-[0-9]{2}-[0-9]{2}$'
       and p->'privateAggregate'->'schoolCount' = to_jsonb(n)
       and jsonb_typeof(p->'privateAggregate'->'scope') = 'array'
       and jsonb_typeof(p->'privateAggregate'->'aggregates') = 'object'
       and jsonb_typeof(p->'schools') = 'object'
       and (select array_agg(v order by v) from jsonb_array_elements_text(p->'privateAggregate'->'scope') v)
           is not distinct from (select array_agg(school_id order by school_id) from active)
       and (select count(*) from jsonb_object_keys(p->'schools')) = n
       and not exists (select 1 from active r where not (p->'schools' ? r.school_id))
       and not exists (
         select 1 from jsonb_each(p->'schools') x
          where not coalesce(x.value->>'status' = 'not_published' or
            (x.value->>'status' = 'published' and x.value->>'type' ~ '^[EI][SN][TF][JP]$'), false)
       )
       and coalesce(p->'aggregateReviewV12801'->>'decision', '') <> 'REVOKED'
  ), eligible as materialized (
    select r.school_id from active r
     where not exists (select 1 from beagu_private.beagu_2026_civic_publication_hold h
                        where h.school_id = r.school_id and h.active)
       and not exists (
         select 1 from (
           select distinct on (d.access_level) d.decision
             from beagu_private.beagu_2026_percentile_v13_decisions d
            where d.school_id = r.school_id and d.access_level in (1, 2)
            order by d.access_level, d.decided_at desc, d.id desc
         ) l where l.decision = 'REVOKE'
       )
       and not exists (
         select 1 from (
           select z.action, z.evidence from beagu_private.beagu_2026_results_approval_audit z
            where z.school_id = r.school_id
            order by z.recorded_at desc, z.id desc limit 1
         ) l where l.action = 'WITHHELD' and l.evidence->>'decision' = 'HOLD'
       )
  ), original_counts as materialized (
    select x.value->>'type' type, count(*) n
      from valid b cross join lateral jsonb_each(b.p->'schools') x
     where x.value->>'status' = 'published' group by 1
  ), counts as materialized (
    select x.value->>'type' type, count(*) n
      from valid b cross join lateral jsonb_each(b.p->'schools') x
      join eligible e on e.school_id = x.key
     where x.value->>'status' = 'published' group by 1
  ), totals as (
    select coalesce(sum(n), 0)::bigint n,
           count(*) filter (where n between 1 and 9) small_groups
      from counts
  ), permitted as materialized (
    select c.type, c.n schools, t.n classified, b.edition
      from counts c
      join original_counts oc using (type)
      cross join totals t cross join valid b
     where c.n >= 10 and t.n - c.n >= 10
       and oc.n = c.n
       and (select count(*) from eligible) = b.n
       and not (t.small_groups = 1 and c.type = (select type from counts where n >= 10 order by n, type limit 1))
  ), mine as (
    select x.key school_id
      from valid v cross join lateral jsonb_each(v.p->'schools') x
      join eligible e on e.school_id = x.key
     where x.value->>'status' = 'published' and x.value->>'type' = p_type
  )
  select case
    when (select count(*) from valid) <> 1 then jsonb_build_object('status', 'source_unavailable')
    when not exists (select 1 from permitted p where p.type = p_type) then jsonb_build_object('status', 'source_unavailable')
    else (
      select jsonb_build_object(
        'status', 'ready', 'level', 2, 'edition', p.edition, 'type', p_type,
        'total', (select count(*) from mine),
        'schoolIds', coalesce((select jsonb_agg(school_id order by school_id) from mine), '[]'::jsonb)
      ) from permitted p where p.type = p_type
    )
  end into result;
  return result;
end $$;

revoke all on function public.beagu_2026_edited_mbti_type_schools_v1(text, text) from public, anon, authenticated;
grant execute on function public.beagu_2026_edited_mbti_type_schools_v1(text, text) to service_role;

comment on function public.beagu_2026_edited_mbti_type_schools_v1(text, text) is
  'v2.02.28 school-mbti 유형별 학교 목록(Lv.2). 기존 집계 검증 조건과 같은 공개 허용 유형만 school_id 목록으로 반환한다.';

-- 2026-12-26 끝: 학교 MBTI 유형별 학교 목록 v1 (미적용 후보)
