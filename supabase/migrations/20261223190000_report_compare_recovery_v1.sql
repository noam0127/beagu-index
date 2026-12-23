-- Applied 2026-12-23: detailed report (school-report) comparison data recovery.
-- 1) 2026 math question comparisons: recomputed edition geography (1,188 schools) + eight-band size geography.
-- 2) 2026/2025 domain index percentile ranks (BURDEN-RANK-2) read functions.
-- Data inserts were applied directly through the Management API; see /workspace/work/_recover20261223/*.sql for the exact statements.

-- === part 1: 2026 geography (data omitted) and eight-band size geography ===

BEGIN;
-- data: beagu_2026_edition_geography_v1 edition (3847, 1188) computed from the approved 1,188-school edition
-- (applied 2026-12-23; 1,875 comparisons, small-cell rule den<10 || schools<5)


CREATE TABLE IF NOT EXISTS beagu_private.beagu_2026_edition_size_geography_v1 (
  edition_start bigint NOT NULL,
  edition_schools integer NOT NULL CHECK (edition_schools BETWEEN 1 AND 7000),
  comparisons jsonb NOT NULL CHECK (jsonb_typeof(comparisons)='array'),
  registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (edition_start, edition_schools)
);
ALTER TABLE beagu_private.beagu_2026_edition_size_geography_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON beagu_private.beagu_2026_edition_size_geography_v1 FROM PUBLIC, anon, authenticated;

-- data: beagu_2026_edition_size_geography_v1 edition (3847, 1188) eight-band comparisons (749 rows; band 30명 이하 withheld)


CREATE OR REPLACE FUNCTION public.beagu_2026_size_geography_read_v1(p_school_id text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE
  v_sido text; v_students numeric; v_band text; v_start bigint; v_schools integer; v_rows jsonb;
BEGIN
  IF p_school_id IS NULL OR p_school_id !~ '^[A-Z0-9]{7}$' THEN RETURN NULL; END IF;
  SELECT s.sido_standard INTO v_sido FROM public.schools s WHERE s.school_id = p_school_id;
  IF v_sido IS NULL THEN RETURN NULL; END IF;
  SELECT f.fact_value::numeric INTO v_students
    FROM public.beagu_school_report_official_facts f
   WHERE f.school_id = p_school_id AND f.fact_key = 'students' AND f.review_status = 'APPROVED' AND f.fact_value IS NOT NULL
   ORDER BY f.source_year DESC NULLS LAST LIMIT 1;
  v_band := CASE
    WHEN v_students <= 30 THEN '30명 이하'
    WHEN v_students <= 60 THEN '31~60명'
    WHEN v_students <= 179 THEN '61~179명'
    WHEN v_students <= 299 THEN '180~299명'
    WHEN v_students <= 449 THEN '300~449명'
    WHEN v_students <= 599 THEN '450~599명'
    WHEN v_students <= 849 THEN '600~849명'
    WHEN v_students IS NOT NULL THEN '850명 이상'
    ELSE NULL END;
  IF v_band IS NULL THEN RETURN NULL; END IF;
  SELECT min(source_row), count(*) INTO v_start, v_schools FROM public.beagu_edited_school_rows
   WHERE survey_year = 2026 AND source_tab = '2026 최종 편집본' AND release_status = 'APPROVED';
  SELECT coalesce(jsonb_agg((x - 'sizeBand') || jsonb_build_object('region', v_band)), '[]'::jsonb) INTO v_rows
    FROM beagu_private.beagu_2026_edition_size_geography_v1 g
    CROSS JOIN LATERAL jsonb_array_elements(g.comparisons) x
   WHERE g.edition_start = v_start AND g.edition_schools = v_schools AND x->>'sizeBand' = v_band;
  RETURN jsonb_build_object('sizeBand', v_band, 'comparisons', v_rows);
END $fn$;
REVOKE ALL ON FUNCTION public.beagu_2026_size_geography_read_v1(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_2026_size_geography_read_v1(text) TO service_role;
COMMIT;

-- === part 2: 2026 domain rank table (fills from approved 2026 metrics) ===
BEGIN;
CREATE TABLE IF NOT EXISTS beagu_private.beagu_2026_domain_rank_v1 (
  school_id text NOT NULL,
  question_id text NOT NULL,
  label text NOT NULL,
  value numeric NOT NULL,
  region text,
  size_band text,
  national_p numeric, national_n integer,
  regional_p numeric, regional_n integer,
  similar_p numeric, similar_n integer,
  computed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (school_id, question_id)
);
ALTER TABLE beagu_private.beagu_2026_domain_rank_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON beagu_private.beagu_2026_domain_rank_v1 FROM PUBLIC, anon, authenticated;

DELETE FROM beagu_private.beagu_2026_domain_rank_v1;
WITH base AS (
  SELECT m.school_id, m.question_id, m.label, m.value::numeric AS val,
         s.sido_standard AS region,
         CASE WHEN st.avg_val <= 60 THEN '60명 이하'
              WHEN st.avg_val <= 299 THEN '61~299명'
              WHEN st.avg_val <= 599 THEN '300~599명'
              WHEN st.avg_val IS NOT NULL THEN '600명 이상' END AS size_band
  FROM public.beagu_release_metrics_v2 m
  JOIN public.schools s ON s.school_id = m.school_id
  LEFT JOIN public.beagu_official_compare st
    ON st.group_type = 'school' AND st.group_key = m.school_id AND st.fact_key = 'students'
  WHERE m.survey_year = 2026 AND m.release_version = '2026:3847:1188' AND m.access_level = 1
    AND m.approval_status = 'APPROVED' AND m.question_id ~ '^D26R4_0[1-8]$'
),
r1 AS (
  SELECT b.*,
    count(*) OVER (PARTITION BY question_id) AS n_nat,
    count(*) OVER (PARTITION BY question_id, region) AS n_reg,
    count(*) OVER (PARTITION BY question_id, size_band) AS n_sim,
    row_number() OVER (PARTITION BY question_id ORDER BY val, school_id) AS rn_nat,
    row_number() OVER (PARTITION BY question_id, region ORDER BY val, school_id) AS rn_reg,
    row_number() OVER (PARTITION BY question_id, size_band ORDER BY val, school_id) AS rn_sim
  FROM base b
),
r2 AS (
  SELECT r.*,
    min(rn_nat) OVER (PARTITION BY question_id, val) AS i_nat, max(rn_nat) OVER (PARTITION BY question_id, val) AS j_nat,
    min(rn_reg) OVER (PARTITION BY question_id, region, val) AS i_reg, max(rn_reg) OVER (PARTITION BY question_id, region, val) AS j_reg,
    min(rn_sim) OVER (PARTITION BY question_id, size_band, val) AS i_sim, max(rn_sim) OVER (PARTITION BY question_id, size_band, val) AS j_sim
  FROM r1 r
)
INSERT INTO beagu_private.beagu_2026_domain_rank_v1
  (school_id, question_id, label, value, region, size_band, national_p, national_n, regional_p, regional_n, similar_p, similar_n)
SELECT school_id, question_id, label, val, region, size_band,
  CASE WHEN n_nat >= 5 THEN round(round(1000.0 * ((i_nat - 1) + (j_nat - 1)) / (2.0 * (n_nat - 1))) / 10.0, 1) END,
  n_nat,
  CASE WHEN n_reg >= 5 THEN round(round(1000.0 * ((i_reg - 1) + (j_reg - 1)) / (2.0 * (n_reg - 1))) / 10.0, 1) END,
  n_reg,
  CASE WHEN n_sim >= 5 THEN round(round(1000.0 * ((i_sim - 1) + (j_sim - 1)) / (2.0 * (n_sim - 1))) / 10.0, 1) END,
  n_sim
FROM r2;
COMMIT;

-- === part 3: 2025 domain rank table (fills from curated 2025 metrics) ===
BEGIN;
CREATE TABLE IF NOT EXISTS beagu_private.beagu_2025_domain_rank_v1 (
  school_id text NOT NULL,
  label text NOT NULL,
  value numeric NOT NULL,
  region text,
  size_band text,
  national_p numeric, national_n integer,
  regional_p numeric, regional_n integer,
  similar_p numeric, similar_n integer,
  computed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (school_id, label)
);
ALTER TABLE beagu_private.beagu_2025_domain_rank_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON beagu_private.beagu_2025_domain_rank_v1 FROM PUBLIC, anon, authenticated;

DELETE FROM beagu_private.beagu_2025_domain_rank_v1;
WITH cur AS (
  SELECT d.school_id, x->>'label' AS label, replace(x->>'value','점','')::numeric AS val
  FROM public.beagu_level_data d
  CROSS JOIN LATERAL jsonb_array_elements(d.summary->'public_release_v1'->'metrics') x
  WHERE d.survey_year=2025 AND d.access_level=1 AND d.release_status='approved'
    AND d.respondents>=1
    AND d.summary->'quality'->'release_gate_20261027'->>'status'='APPROVED_SANITIZED_LEGACY_VIEW'
    AND (d.summary->'quality'->'release_gate_20261027'->>'approved_for_public_api')::boolean IS TRUE
    AND d.summary->'quality'->'release_gate_20261027'->>'public_approval_scope'='ONLY_PUBLIC_RELEASE_V1_WHITELIST'
    AND d.summary->'quality'->'release_gate_20261027'->>'privacy_restriction'='NO_RAW_QUESTION_VALUES_NO_FREE_TEXT_NO_PERSONAL_IDENTIFIERS'
    AND d.summary->'quality'->'release_gate_20261027'->>'owner_authorized_on' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    AND d.summary->'public_release_v1'->>'release_format'='DOMAIN_AGGREGATES_ONLY'
    AND x->>'label' IN ('학생·학부모 문화','교직원 문화','조직운영','업무부하','교직관행','체험학습 관행','복무관행','학교환경')
    AND (x->>'value') ~ '^(100(\.0)?|[1-9]?[0-9](\.[0-9])?|0(\.0)?)점$'
),
base AS (
  SELECT c.school_id, c.label, c.val, s.sido_standard AS region,
    CASE WHEN st.avg_val <= 60 THEN '60명 이하'
         WHEN st.avg_val <= 299 THEN '61~299명'
         WHEN st.avg_val <= 599 THEN '300~599명'
         WHEN st.avg_val IS NOT NULL THEN '600명 이상' END AS size_band
  FROM cur c
  JOIN public.schools s ON s.school_id=c.school_id
  LEFT JOIN public.beagu_official_compare st
    ON st.group_type='school' AND st.group_key=c.school_id AND st.fact_key='students'
),
r1 AS (
  SELECT b.*,
    count(*) OVER (PARTITION BY label) AS n_nat,
    count(*) OVER (PARTITION BY label, region) AS n_reg,
    count(*) OVER (PARTITION BY label, size_band) AS n_sim,
    row_number() OVER (PARTITION BY label ORDER BY val, school_id) AS rn_nat,
    row_number() OVER (PARTITION BY label, region ORDER BY val, school_id) AS rn_reg,
    row_number() OVER (PARTITION BY label, size_band ORDER BY val, school_id) AS rn_sim
  FROM base b
),
r2 AS (
  SELECT r.*,
    min(rn_nat) OVER (PARTITION BY label, val) AS i_nat, max(rn_nat) OVER (PARTITION BY label, val) AS j_nat,
    min(rn_reg) OVER (PARTITION BY label, region, val) AS i_reg, max(rn_reg) OVER (PARTITION BY label, region, val) AS j_reg,
    min(rn_sim) OVER (PARTITION BY label, size_band, val) AS i_sim, max(rn_sim) OVER (PARTITION BY label, size_band, val) AS j_sim
  FROM r1 r
)
INSERT INTO beagu_private.beagu_2025_domain_rank_v1
  (school_id, label, value, region, size_band, national_p, national_n, regional_p, regional_n, similar_p, similar_n)
SELECT school_id, label, val, region, size_band,
  CASE WHEN n_nat >= 5 THEN round(round(1000.0 * ((i_nat - 1) + (j_nat - 1)) / (2.0 * (n_nat - 1))) / 10.0, 1) END,
  n_nat,
  CASE WHEN n_reg >= 5 THEN round(round(1000.0 * ((i_reg - 1) + (j_reg - 1)) / (2.0 * (n_reg - 1))) / 10.0, 1) END,
  n_reg,
  CASE WHEN n_sim >= 5 THEN round(round(1000.0 * ((i_sim - 1) + (j_sim - 1)) / (2.0 * (n_sim - 1))) / 10.0, 1) END,
  n_sim
FROM r2;
COMMIT;

-- === part 4: rank read functions ===
BEGIN;
CREATE OR REPLACE FUNCTION public.beagu_domain2026_rank_read_v1(p_school_id text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
  SELECT CASE WHEN count(*) = 0 THEN NULL ELSE jsonb_build_object(
    'school_id', p_school_id,
    'items', jsonb_object_agg(r.question_id, jsonb_build_object(
      'value', r.value,
      'region', r.region,
      'size', r.size_band,
      'national', CASE WHEN r.national_p IS NOT NULL AND r.national_n >= 5 THEN jsonb_build_object('p', r.national_p, 'schools', r.national_n) END,
      'regional', CASE WHEN r.regional_p IS NOT NULL AND r.regional_n >= 5 THEN jsonb_build_object('p', r.regional_p, 'schools', r.regional_n) END,
      'similar', CASE WHEN r.similar_p IS NOT NULL AND r.similar_n >= 5 THEN jsonb_build_object('p', r.similar_p, 'schools', r.similar_n) END
    ))) END
  FROM beagu_private.beagu_2026_domain_rank_v1 r
  WHERE p_school_id ~ '^[A-Z0-9]{7}$' AND r.school_id = p_school_id;
$fn$;
REVOKE ALL ON FUNCTION public.beagu_domain2026_rank_read_v1(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_domain2026_rank_read_v1(text) TO service_role;

CREATE OR REPLACE FUNCTION public.beagu_domain2025_rank_read_v1(p_school_id text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
  SELECT CASE WHEN count(*) = 0 THEN NULL ELSE jsonb_build_object(
    'school_id', p_school_id,
    'items', jsonb_object_agg(r.label, jsonb_build_object(
      'value', r.value,
      'region', r.region,
      'size', r.size_band,
      'national', CASE WHEN r.national_p IS NOT NULL AND r.national_n >= 5 THEN jsonb_build_object('p', r.national_p, 'schools', r.national_n) END,
      'regional', CASE WHEN r.regional_p IS NOT NULL AND r.regional_n >= 5 THEN jsonb_build_object('p', r.regional_p, 'schools', r.regional_n) END,
      'similar', CASE WHEN r.similar_p IS NOT NULL AND r.similar_n >= 5 THEN jsonb_build_object('p', r.similar_p, 'schools', r.similar_n) END
    ))) END
  FROM beagu_private.beagu_2025_domain_rank_v1 r
  WHERE p_school_id ~ '^[A-Z0-9]{7}$' AND r.school_id = p_school_id;
$fn$;
REVOKE ALL ON FUNCTION public.beagu_domain2025_rank_read_v1(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_domain2025_rank_read_v1(text) TO service_role;
COMMIT;

-- === fix: schools without a size band never get a similar percentile ===
UPDATE beagu_private.beagu_2026_domain_rank_v1 SET similar_p=NULL, similar_n=NULL WHERE size_band IS NULL;
UPDATE beagu_private.beagu_2025_domain_rank_v1 SET similar_p=NULL, similar_n=NULL WHERE size_band IS NULL;
