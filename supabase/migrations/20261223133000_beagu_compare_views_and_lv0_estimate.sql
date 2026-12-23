-- 2026-12-23: 볼리 Lv.0 예상 함수, 2023~2026 문항·지수·공시 4대 비교집단 뷰 및 위치 RPC
-- (프로덕션 DB 반영 완료본 저장소 동기화)

CREATE OR REPLACE FUNCTION public.beagu_text_bar(p_val numeric, p_max numeric DEFAULT 100, p_width integer DEFAULT 10)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN p_val IS NULL OR p_max IS NULL OR p_max <= 0 OR p_width <= 0 THEN NULL
    ELSE
      repeat('█', greatest(0, least(p_width, round((p_val / p_max) * p_width)::int)))
      || repeat('░', p_width - greatest(0, least(p_width, round((p_val / p_max) * p_width)::int)))
  END;
$function$;
CREATE OR REPLACE FUNCTION public.beagu_lv0_school_estimate(p_school_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_sido text;
  v_office text;
  v_nat_avg numeric; v_nat_count int;
  v_office_avg numeric; v_office_count int;
  v_students numeric; v_jtr numeric; v_mtr numeric;
  v_years jsonb; v_own_avg numeric; v_own_n int;
  v_sim_count int; v_sim_avg numeric;
  v_reg_avg numeric; v_reg_count int;
begin
  if p_school_id is null or p_school_id !~ '^[A-Za-z0-9_-]{1,24}$' then
    return null;
  end if;
  select s.sido_standard, s.support_office into v_sido, v_office from public.schools s where s.school_id = p_school_id;
  if v_sido is null then
    return null;
  end if;

  select
    max(case when fact_key = 'students' then fact_value::numeric end),
    max(case when fact_key = 'junior_teacher_ratio' then fact_value::numeric end),
    max(case when fact_key = 'male_teacher_ratio' then fact_value::numeric end)
  into v_students, v_jtr, v_mtr
  from public.beagu_school_report_official_facts
  where school_id = p_school_id and review_status = 'APPROVED'
    and fact_key in ('students', 'junior_teacher_ratio', 'male_teacher_ratio');

  select coalesce(jsonb_agg(jsonb_build_object('year', survey_year, 'percentile', round(percentile, 1)) order by survey_year), '[]'::jsonb),
         round(avg(percentile), 1), count(*)
  into v_years, v_own_avg, v_own_n
  from public.beagu_school_report_yearly
  where school_id = p_school_id and publication_status = 'PUBLISHED' and percentile is not null;

  if v_students is not null and v_jtr is not null and v_mtr is not null and v_students > 0 then
    with f as (
      select school_id,
        max(case when fact_key = 'students' then fact_value::numeric end) as students,
        max(case when fact_key = 'junior_teacher_ratio' then fact_value::numeric end) as jtr,
        max(case when fact_key = 'male_teacher_ratio' then fact_value::numeric end) as mtr
      from public.beagu_school_report_official_facts
      where review_status = 'APPROVED'
        and fact_key in ('students', 'junior_teacher_ratio', 'male_teacher_ratio')
      group by school_id
    ),
    y as (
      select school_id, avg(percentile) as avg_p
      from public.beagu_school_report_yearly
      where publication_status = 'PUBLISHED' and percentile is not null
      group by school_id
    )
    select count(*), round(avg(y.avg_p), 1)
    into v_sim_count, v_sim_avg
    from f join y on y.school_id = f.school_id
    where f.school_id <> p_school_id
      and f.students between v_students * 0.7 and v_students * 1.3
      and f.jtr between v_jtr - 10 and v_jtr + 10
      and f.mtr between v_mtr - 10 and v_mtr + 10;
  elsif v_students is not null and v_students > 0 then
    with f as (
      select school_id,
        max(case when fact_key = 'students' then fact_value::numeric end) as students
      from public.beagu_school_report_official_facts
      where review_status = 'APPROVED' and fact_key = 'students'
      group by school_id
    ),
    y as (
      select school_id, avg(percentile) as avg_p
      from public.beagu_school_report_yearly
      where publication_status = 'PUBLISHED' and percentile is not null
      group by school_id
    )
    select count(*), round(avg(y.avg_p), 1)
    into v_sim_count, v_sim_avg
    from f join y on y.school_id = f.school_id
    where f.school_id <> p_school_id
      and f.students between v_students * 0.7 and v_students * 1.3;
  end if;

  with y as (
    select y.school_id, avg(y.percentile) as avg_p
    from public.beagu_school_report_yearly y
    join public.schools s2 on s2.school_id = y.school_id
    where y.publication_status = 'PUBLISHED' and y.percentile is not null
      and s2.sido_standard = v_sido
    group by y.school_id
  )
  select round(avg(avg_p), 1), count(*) into v_reg_avg, v_reg_count from y;

  with y as (
    select y.school_id, avg(y.percentile) as avg_p
    from public.beagu_school_report_yearly y
    where y.publication_status = 'PUBLISHED' and y.percentile is not null
    group by y.school_id
  )
  select round(avg(avg_p), 1), count(*) into v_nat_avg, v_nat_count from y;

  if v_office is not null and btrim(v_office) <> '' then
    with y as (
      select y.school_id, avg(y.percentile) as avg_p
      from public.beagu_school_report_yearly y
      join public.schools s2 on s2.school_id = y.school_id
      where y.publication_status = 'PUBLISHED' and y.percentile is not null
        and s2.support_office = v_office
      group by y.school_id
    )
    select round(avg(avg_p), 1), count(*) into v_office_avg, v_office_count from y;
  end if;

  return jsonb_build_object(
    'school_id', p_school_id,
    'sido_standard', v_sido,
    'students', v_students,
    'junior_teacher_ratio', v_jtr,
    'male_teacher_ratio', v_mtr,
    'own_years', v_years,
    'own_avg_percentile', v_own_avg,
    'own_year_count', coalesce(v_own_n, 0),
    'similar_count', coalesce(v_sim_count, 0),
    'similar_avg_percentile', v_sim_avg,
    'region_avg_percentile', v_reg_avg,
    'region_count', coalesce(v_reg_count, 0),
    'national_avg_percentile', v_nat_avg,
    'national_count', coalesce(v_nat_count, 0),
    'support_office', v_office,
    'office_avg_percentile', v_office_avg,
    'office_count', coalesce(v_office_count, 0)
  );
end;
$function$;

DROP VIEW IF EXISTS public.beagu_q_compare CASCADE;

CREATE VIEW public.beagu_q_compare AS
WITH school_size AS (
  SELECT DISTINCT ON (school_id)
    school_id,
    CASE
      WHEN fact_value <= 30 THEN '30명 이하'
      WHEN fact_value <= 60 THEN '31~60명'
      WHEN fact_value <= 179 THEN '61~179명'
      WHEN fact_value <= 299 THEN '180~299명'
      WHEN fact_value <= 449 THEN '300~449명'
      WHEN fact_value <= 599 THEN '450~599명'
      WHEN fact_value <= 849 THEN '600~849명'
      ELSE '850명 이상'
    END AS size_band
  FROM public.beagu_school_report_official_facts
  WHERE fact_key = 'students' AND review_status = 'APPROVED' AND fact_value IS NOT NULL
  ORDER BY school_id, source_year DESC NULLS LAST
),
school_q_closed AS (
  SELECT
    a.school_id,
    a.survey_year,
    s.sido_standard AS sido,
    s.support_office AS office,
    ss.size_band,
    q.value ->> 'questionId' AS question_id,
    q.value ->> 'modeOption' AS mode_option,
    COALESCE(q.value -> 'roundedDistribution', '[]'::jsonb) AS dist
  FROM public.beagu_school_question_aggregates_v2 a
  JOIN public.schools s ON s.school_id = a.school_id
  LEFT JOIN school_size ss ON ss.school_id = a.school_id
  CROSS JOIN LATERAL jsonb_array_elements(a.questions) q
  WHERE a.review_status = 'OWNER_AUTHORIZED_CLOSED_CHOICE'
    AND jsonb_array_length(COALESCE(q.value -> 'roundedDistribution', '[]'::jsonb)) > 0
),
closed_base AS (
  SELECT
    sq.school_id, sq.survey_year, sq.sido, sq.office, sq.size_band,
    sq.question_id, sq.mode_option,
    d.value ->> 'label' AS label,
    (d.value ->> 'pct')::numeric AS pct
  FROM school_q_closed sq
  CROSS JOIN LATERAL jsonb_array_elements(sq.dist) d
),
-- 2025 Q03, Q04 체크박스 다중선택
owner_2025 AS (
  SELECT DISTINCT school_id FROM public.beagu_school_question_aggregates_v2
  WHERE survey_year = 2025 AND review_status = 'OWNER_AUTHORIZED_CLOSED_CHOICE'
),
school_q_checkbox AS (
  SELECT
    c.school_id, 2025 AS survey_year, s.sido_standard AS sido, s.support_office AS office, ss.size_band,
    c.question_id, NULL::text AS mode_option, c.selected_options
  FROM public.beagu_school_checkbox_choices_v1 c
  JOIN owner_2025 o ON o.school_id = c.school_id
  JOIN public.schools s ON s.school_id = c.school_id
  LEFT JOIN school_size ss ON ss.school_id = c.school_id
  WHERE c.survey_year = 2025 AND c.question_id IN ('Q03', 'Q04')
    AND c.review_status = 'SOURCE_VERIFIED_MULTI_SELECTION'
    AND jsonb_typeof(c.selected_options) = 'array'
    AND jsonb_array_length(c.selected_options) > 0
),
checkbox_base AS (
  SELECT DISTINCT
    sq.school_id, sq.survey_year, sq.sido, sq.office, sq.size_band,
    sq.question_id, sq.mode_option,
    btrim(opt.val) AS label,
    100::numeric AS pct
  FROM school_q_checkbox sq
  CROSS JOIN LATERAL jsonb_array_elements_text(sq.selected_options) opt(val)
  WHERE btrim(opt.val) <> ''
),
-- 2025 Q30 보완 최빈값
school_q_supp AS (
  SELECT
    m.school_id, 2025 AS survey_year, s.sido_standard AS sido, s.support_office AS office, ss.size_band,
    m.question_id, btrim(m.mode_option) AS mode_option, btrim(m.mode_option) AS label, 100::numeric AS pct
  FROM public.beagu_school_question_modes_supplement_v1 m
  JOIN owner_2025 o ON o.school_id = m.school_id
  JOIN public.schools s ON s.school_id = m.school_id
  LEFT JOIN school_size ss ON ss.school_id = m.school_id
  WHERE m.survey_year = 2025 AND m.question_id = 'Q30'
    AND m.review_status = 'SOURCE_VERIFIED_UNIQUE_MODE'
    AND coalesce(m.valid_rows, 0) >= 1 AND btrim(coalesce(m.mode_option, '')) <> ''
),
all_school_q AS (
  SELECT school_id, survey_year, sido, office, size_band, question_id FROM school_q_closed
  UNION ALL
  SELECT school_id, survey_year, sido, office, size_band, question_id FROM school_q_checkbox
  UNION ALL
  SELECT school_id, survey_year, sido, office, size_band, question_id FROM school_q_supp
),
all_base AS (
  SELECT * FROM closed_base
  UNION ALL
  SELECT * FROM checkbox_base
  UNION ALL
  SELECT * FROM school_q_supp
),
denoms AS (
  SELECT survey_year, question_id, 'all'::text AS group_type, '전국'::text AS group_key, count(DISTINCT school_id)::int AS n_schools FROM all_school_q GROUP BY 1, 2
  UNION ALL
  SELECT survey_year, question_id, 'sido'::text, sido, count(DISTINCT school_id)::int FROM all_school_q WHERE sido IS NOT NULL GROUP BY 1, 2, 4
  UNION ALL
  SELECT survey_year, question_id, 'office'::text, office, count(DISTINCT school_id)::int FROM all_school_q WHERE office IS NOT NULL GROUP BY 1, 2, 4
  UNION ALL
  SELECT survey_year, question_id, 'size_band'::text, size_band, count(DISTINCT school_id)::int FROM all_school_q WHERE size_band IS NOT NULL GROUP BY 1, 2, 4
),
agg_sums AS (
  SELECT survey_year, question_id, label, 'all'::text AS group_type, '전국'::text AS group_key, sum(pct) AS sum_pct FROM all_base GROUP BY 1, 2, 3
  UNION ALL
  SELECT survey_year, question_id, label, 'sido'::text, sido, sum(pct) FROM all_base WHERE sido IS NOT NULL GROUP BY 1, 2, 3, 5
  UNION ALL
  SELECT survey_year, question_id, label, 'office'::text, office, sum(pct) FROM all_base WHERE office IS NOT NULL GROUP BY 1, 2, 3, 5
  UNION ALL
  SELECT survey_year, question_id, label, 'size_band'::text, size_band, sum(pct) FROM all_base WHERE size_band IS NOT NULL GROUP BY 1, 2, 3, 5
)
SELECT
  a.survey_year, a.question_id, a.label, NULL::text AS mode_option,
  a.group_type, a.group_key, d.n_schools,
  round(a.sum_pct / NULLIF(d.n_schools, 0), 1) AS avg_pct
FROM agg_sums a
JOIN denoms d
  ON d.survey_year = a.survey_year AND d.question_id = a.question_id
 AND d.group_type = a.group_type AND d.group_key = a.group_key
UNION ALL
SELECT
  survey_year, question_id, label, mode_option,
  'school'::text AS group_type, school_id AS group_key, 1::int AS n_schools, round(pct, 1) AS avg_pct
FROM all_base;
-- 1. 2026 분야별 지수 8종 비교 뷰 (전국 / 시도 / 지원청 / 8단계 규모 / 학교별)
CREATE OR REPLACE VIEW public.beagu_domain2026_compare AS
WITH base AS (
  SELECT
    m.school_id,
    m.question_id,
    m.label,
    m.value::numeric AS val,
    s.sido_standard AS sido,
    s.support_office AS office,
    CASE
      WHEN f.fact_value <= 30 THEN '30명 이하'
      WHEN f.fact_value <= 60 THEN '31~60명'
      WHEN f.fact_value <= 179 THEN '61~179명'
      WHEN f.fact_value <= 299 THEN '180~299명'
      WHEN f.fact_value <= 449 THEN '300~449명'
      WHEN f.fact_value <= 599 THEN '450~599명'
      WHEN f.fact_value <= 849 THEN '600~849명'
      WHEN f.fact_value IS NOT NULL THEN '850명 이상'
      ELSE NULL
    END AS size_band
  FROM public.beagu_release_metrics_v2 m
  JOIN public.schools s ON s.school_id = m.school_id
  LEFT JOIN LATERAL (
    SELECT fact_value
    FROM public.beagu_school_report_official_facts
    WHERE school_id = m.school_id
      AND fact_key = 'students'
      AND review_status = 'APPROVED'
    ORDER BY source_year DESC NULLS LAST
    LIMIT 1
  ) f ON true
  WHERE m.survey_year = 2026
    AND m.release_version = '2026:3847:1188'
    AND m.access_level = 1
    AND m.approval_status = 'APPROVED'
    AND m.question_id ~ '^D26R4_0[1-8]$'
)
SELECT question_id, label, 'all'::text AS group_type, '전국'::text AS group_key, count(*)::int AS n_schools, round(avg(val), 1) AS avg_val FROM base GROUP BY 1, 2
UNION ALL
SELECT question_id, label, 'sido'::text AS group_type, sido AS group_key, count(*)::int AS n_schools, round(avg(val), 1) AS avg_val FROM base WHERE sido IS NOT NULL GROUP BY 1, 2, 4
UNION ALL
SELECT question_id, label, 'office'::text AS group_type, office AS group_key, count(*)::int AS n_schools, round(avg(val), 1) AS avg_val FROM base WHERE office IS NOT NULL GROUP BY 1, 2, 4
UNION ALL
SELECT question_id, label, 'size_band'::text AS group_type, size_band AS group_key, count(*)::int AS n_schools, round(avg(val), 1) AS avg_val FROM base WHERE size_band IS NOT NULL GROUP BY 1, 2, 4
UNION ALL
SELECT question_id, label, 'school'::text AS group_type, school_id AS group_key, 1::int AS n_schools, round(val, 1) AS avg_val FROM base;

REVOKE ALL ON public.beagu_domain2026_compare FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.beagu_domain2026_compare TO service_role;

-- 2. 2026 분야별 지수 위치 조회 함수
CREATE OR REPLACE FUNCTION public.beagu_domain2026_position(p_school_id text, p_question_id text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_sido text;
  v_office text;
  v_students numeric;
  v_size_band text;
  v_items jsonb;
BEGIN
  IF p_school_id IS NULL OR p_school_id !~ '^[A-Za-z0-9_-]{1,24}$' THEN
    RETURN NULL;
  END IF;
  SELECT s.sido_standard, s.support_office INTO v_sido, v_office
  FROM public.schools s WHERE s.school_id = p_school_id;
  IF v_sido IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT fact_value INTO v_students
  FROM public.beagu_school_report_official_facts
  WHERE school_id = p_school_id AND fact_key = 'students' AND review_status = 'APPROVED'
  ORDER BY source_year DESC NULLS LAST LIMIT 1;

  v_size_band := CASE
    WHEN v_students <= 30 THEN '30명 이하'
    WHEN v_students <= 60 THEN '31~60명'
    WHEN v_students <= 179 THEN '61~179명'
    WHEN v_students <= 299 THEN '180~299명'
    WHEN v_students <= 449 THEN '300~449명'
    WHEN v_students <= 599 THEN '450~599명'
    WHEN v_students <= 849 THEN '600~849명'
    WHEN v_students IS NOT NULL THEN '850명 이상'
    ELSE NULL
  END;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'question_id', sch.question_id,
    'label', sch.label,
    'school_val', sch.avg_val,
    'national_avg', nat.avg_val, 'national_n', nat.n_schools,
    'sido_avg', sd.avg_val, 'sido_n', sd.n_schools,
    'office_avg', ofc.avg_val, 'office_n', ofc.n_schools,
    'size_band', v_size_band,
    'size_avg', sz.avg_val, 'size_n', sz.n_schools
  ) ORDER BY sch.question_id), '[]'::jsonb)
  INTO v_items
  FROM public.beagu_domain2026_compare sch
  LEFT JOIN public.beagu_domain2026_compare nat
    ON nat.question_id = sch.question_id AND nat.group_type = 'all' AND nat.group_key = '전국'
  LEFT JOIN public.beagu_domain2026_compare sd
    ON sd.question_id = sch.question_id AND sd.group_type = 'sido' AND sd.group_key = v_sido
  LEFT JOIN public.beagu_domain2026_compare ofc
    ON ofc.question_id = sch.question_id AND ofc.group_type = 'office' AND ofc.group_key = v_office
  LEFT JOIN public.beagu_domain2026_compare sz
    ON sz.question_id = sch.question_id AND sz.group_type = 'size_band' AND sz.group_key = v_size_band
  WHERE sch.group_type = 'school' AND sch.group_key = p_school_id
    AND (p_question_id IS NULL OR sch.question_id = p_question_id);

  RETURN jsonb_build_object(
    'school_id', p_school_id,
    'sido', v_sido,
    'office', v_office,
    'size_band', v_size_band,
    'items', v_items
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.beagu_domain2026_position(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_domain2026_position(text, text) TO service_role;

-- 3. 공시 수치 비교 뷰 (최신 source_year 기준, 전국 / 시도 / 지원청 / 8단계 규모 / 학교별)
CREATE OR REPLACE VIEW public.beagu_official_compare AS
WITH latest_facts AS (
  SELECT DISTINCT ON (f.school_id, f.fact_key)
    f.school_id,
    f.fact_key,
    f.fact_value::numeric AS val
  FROM public.beagu_school_report_official_facts f
  WHERE f.review_status = 'APPROVED'
    AND f.fact_value IS NOT NULL
  ORDER BY f.school_id, f.fact_key, f.source_year DESC NULLS LAST
),
school_size AS (
  SELECT school_id,
    CASE
      WHEN val <= 30 THEN '30명 이하'
      WHEN val <= 60 THEN '31~60명'
      WHEN val <= 179 THEN '61~179명'
      WHEN val <= 299 THEN '180~299명'
      WHEN val <= 449 THEN '300~449명'
      WHEN val <= 599 THEN '450~599명'
      WHEN val <= 849 THEN '600~849명'
      ELSE '850명 이상'
    END AS size_band
  FROM latest_facts
  WHERE fact_key = 'students'
),
base AS (
  SELECT
    lf.school_id,
    lf.fact_key,
    lf.val,
    s.sido_standard AS sido,
    s.support_office AS office,
    ss.size_band
  FROM latest_facts lf
  JOIN public.schools s ON s.school_id = lf.school_id
  LEFT JOIN school_size ss ON ss.school_id = lf.school_id
)
SELECT fact_key, 'all'::text AS group_type, '전국'::text AS group_key, count(*)::int AS n_schools, round(avg(val), 1) AS avg_val FROM base GROUP BY 1
UNION ALL
SELECT fact_key, 'sido'::text AS group_type, sido AS group_key, count(*)::int AS n_schools, round(avg(val), 1) AS avg_val FROM base WHERE sido IS NOT NULL GROUP BY 1, 3
UNION ALL
SELECT fact_key, 'office'::text AS group_type, office AS group_key, count(*)::int AS n_schools, round(avg(val), 1) AS avg_val FROM base WHERE office IS NOT NULL GROUP BY 1, 3
UNION ALL
SELECT fact_key, 'size_band'::text AS group_type, size_band AS group_key, count(*)::int AS n_schools, round(avg(val), 1) AS avg_val FROM base WHERE size_band IS NOT NULL GROUP BY 1, 3
UNION ALL
SELECT fact_key, 'school'::text AS group_type, school_id AS group_key, 1::int AS n_schools, round(val, 1) AS avg_val FROM base;

REVOKE ALL ON public.beagu_official_compare FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.beagu_official_compare TO service_role;

-- 4. 공시 수치 위치 조회 함수
CREATE OR REPLACE FUNCTION public.beagu_official_position(p_school_id text, p_fact_key text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_sido text;
  v_office text;
  v_students numeric;
  v_size_band text;
  v_items jsonb;
BEGIN
  IF p_school_id IS NULL OR p_school_id !~ '^[A-Za-z0-9_-]{1,24}$' THEN
    RETURN NULL;
  END IF;
  SELECT s.sido_standard, s.support_office INTO v_sido, v_office
  FROM public.schools s WHERE s.school_id = p_school_id;
  IF v_sido IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT avg_val INTO v_students
  FROM public.beagu_official_compare
  WHERE group_type = 'school' AND group_key = p_school_id AND fact_key = 'students'
  LIMIT 1;

  v_size_band := CASE
    WHEN v_students <= 30 THEN '30명 이하'
    WHEN v_students <= 60 THEN '31~60명'
    WHEN v_students <= 179 THEN '61~179명'
    WHEN v_students <= 299 THEN '180~299명'
    WHEN v_students <= 449 THEN '300~449명'
    WHEN v_students <= 599 THEN '450~599명'
    WHEN v_students <= 849 THEN '600~849명'
    WHEN v_students IS NOT NULL THEN '850명 이상'
    ELSE NULL
  END;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'fact_key', sch.fact_key,
    'school_val', sch.avg_val,
    'national_avg', nat.avg_val, 'national_n', nat.n_schools,
    'sido_avg', sd.avg_val, 'sido_n', sd.n_schools,
    'office_avg', ofc.avg_val, 'office_n', ofc.n_schools,
    'size_band', v_size_band,
    'size_avg', sz.avg_val, 'size_n', sz.n_schools
  ) ORDER BY sch.fact_key), '[]'::jsonb)
  INTO v_items
  FROM public.beagu_official_compare sch
  LEFT JOIN public.beagu_official_compare nat
    ON nat.fact_key = sch.fact_key AND nat.group_type = 'all' AND nat.group_key = '전국'
  LEFT JOIN public.beagu_official_compare sd
    ON sd.fact_key = sch.fact_key AND sd.group_type = 'sido' AND sd.group_key = v_sido
  LEFT JOIN public.beagu_official_compare ofc
    ON ofc.fact_key = sch.fact_key AND ofc.group_type = 'office' AND ofc.group_key = v_office
  LEFT JOIN public.beagu_official_compare sz
    ON sz.fact_key = sch.fact_key AND sz.group_type = 'size_band' AND sz.group_key = v_size_band
  WHERE sch.group_type = 'school' AND sch.group_key = p_school_id
    AND (p_fact_key IS NULL OR sch.fact_key = p_fact_key);

  RETURN jsonb_build_object(
    'school_id', p_school_id,
    'sido', v_sido,
    'office', v_office,
    'size_band', v_size_band,
    'items', v_items
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.beagu_official_position(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_official_position(text, text) TO service_role;

REVOKE ALL ON public.beagu_q_compare FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.beagu_q_compare TO service_role;
