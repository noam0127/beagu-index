-- =====================================================================
-- 2026-12-26 v2.02.28 · 2026 조사 Q37(교직원 스포츠활동 종목) 배구 공개 집계 뷰
-- =====================================================================
-- 홈 주제피드 「배구하는 학교·지원청 / 배구 안 하는 학교·지원청」의 원천.
--  - 원천: public.beagu_2026_results_snapshot (2026 조사 학교별 문항 집계) + public.schools.
--    v2.02.17 2026 지역분석 표(beagu_region_2026_domain_v1 등)와 같은 원천·같은 스냅샷 기준.
--    자체설문(survey_sessions_v1) 완료분은 아직 섞지 않는다(v2.02.17 지역 표와 같은 기준).
--  - Q37 정의: 2026학년도 학교에서 운영한 교직원 스포츠활동 종목(복수선택).
--      선택지 0 = '배구'(counts[0] > 0 이면 그 학교가 배구를 골랐다고 본다).
--      선택지 13 = '교직원 스포츠활동을 운영하지 않는다'(참고용 n_no_sports).
--      응답 학교(answered) = Q37 valid > 0 (2026 지역 표의 n_schools 와 같은 기준).
--      응답했지만 배구를 고르지 않은 학교(n_no_volley) = answered - volley.
--  - Lv.0 홈 공개 경로: anon/authenticated SELECT 허용. 개별 학교 ID·이름·원응답 없음.
--  - 소집단 보호: n_answered >= 10 인 지역(전국·시도·교육지원청)만 행을 만든다.
--    (학교 1~9개가 응답한 지역은 이 뷰에 아예 나오지 않는다.)
--  - office 정규화는 v2.02.17 지역 표와 동일:
--      창원 마산/진해센터 → 창원교육지원청, 세종특별자치시교육청·교육부 → office ''(시도 집계에만 포함).
--  - ⚠️ 운영 DB 미적용 후보 파일. 자정 통합 배포 회차에 라이브 스냅샷·권한을 대조한 뒤 적용한다.
--     적용 전 확인: (1) public.beagu_2026_results_snapshot 이 비어 있지 않은지(2026-12-26 기준 1,151행),
--                   (2) 뷰 소유자(postgres)의 security_invoker 기본값(off)으로 RLS 를 우회해 집계만 노출하는지,
--                   (3) anon REST 로 GET /rest/v1/beagu_region_2026_volleyball_v1?limit=3 이 200 인지.
-- =====================================================================

begin;

create or replace view public.beagu_region_2026_volleyball_v1
with (security_barrier = true) as
with school_scope as (
  select sc.school_id,
         sc.sido_standard as sido,
         case when sc.support_office in ('창원교육지원청(마산센터)', '창원교육지원청(진해센터)') then '창원교육지원청'
              when sc.support_office in ('세종특별자치시교육청', '교육부') then ''
              else sc.support_office end as office
    from public.schools sc
   where sc.sido_standard in ('서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주')
), answers as (
  select ss.school_id, ss.sido, ss.office,
         ((q->>'valid')::int > 0) as answered,
         (coalesce((q->'counts'->>0)::int, 0) > 0) as volley,
         (coalesce((q->'counts'->>13)::int, 0) > 0) as no_sports
    from school_scope ss
    join public.beagu_2026_results_snapshot r on r.school_id = ss.school_id
   cross join lateral jsonb_array_elements(r.questions) q
   where q->>'id' = 'Q37'
), scoped as (
  select 'national'::text as scope, 'national'::text as region_key, ''::text as sido, ''::text as office,
         '대한민국'::text as region_name, a.school_id, a.volley, a.no_sports
    from answers a where a.answered
  union all
  select 'sido', a.sido, a.sido, '', a.sido, a.school_id, a.volley, a.no_sports
    from answers a where a.answered
  union all
  select 'office', a.sido || '/' || a.office, a.sido, a.office, a.office, a.school_id, a.volley, a.no_sports
    from answers a where a.answered and a.office <> ''
)
select scope,
       region_key,
       sido,
       office,
       region_name,
       count(*)::int as n_answered,
       count(*) filter (where volley)::int as n_volley,
       (count(*) - count(*) filter (where volley))::int as n_no_volley,
       round(100.0 * count(*) filter (where volley) / count(*), 1) as volley_share_pct,
       count(*) filter (where no_sports)::int as n_no_sports,
       now() as computed_at
  from scoped
 group by scope, region_key, sido, office, region_name
having count(*) >= 10;

comment on view public.beagu_region_2026_volleyball_v1 is
  '2026 조사 Q37(교직원 스포츠활동 종목) 중 배구 선택 학교 비중의 전국·시도·교육지원청 공개 집계 v1. 응답 학교(answered) = Q37 valid>0, n_volley = 배구 선택 학교. n_answered>=10 지역만 포함(소집단 보호). 개별 학교 식별 정보 없음. v2.02.28 홈 주제피드 「배구하는 학교·지원청 / 배구 안 하는 학교·지원청」 원천.';

-- 공개 읽기: 기존 2026 공개 집계 표(beagu_region_2026_*_v1)와 같은 수준 — anon/authenticated SELECT만.
revoke all on public.beagu_region_2026_volleyball_v1 from public, anon, authenticated;
grant select on public.beagu_region_2026_volleyball_v1 to anon, authenticated;
grant select on public.beagu_region_2026_volleyball_v1 to service_role;

-- 적용 후 검산(주석): 아래 세 줄을 따로 실행해 확인한다.
--   select scope, count(*) from public.beagu_region_2026_volleyball_v1 group by 1 order by 1;
--     → 2026-12-26 초안 기준 national 1 · sido 17 · office 41 (총 59행)
--   select n_answered, n_volley, volley_share_pct from public.beagu_region_2026_volleyball_v1 where region_key = 'national';
--     → 1120 · 418 · 37.3
--   select count(*) filter (where n_answered < 10) from public.beagu_region_2026_volleyball_v1; → 0

commit;

-- 2026-12-26 끝: 2026 조사 Q37 배구 공개 집계 뷰 v1 (미적용 후보)
