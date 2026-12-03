-- v1.23.06 approval-only candidate. DO NOT auto-apply or run on production without explicit approval.
-- Caller: checked beagu-level-api session + readShield. No new tables, no new source privileges.
BEGIN;
CREATE OR REPLACE FUNCTION public.beagu_school_percentile_rank_v12306(p_keyword text,p_region text,p_office text,p_sort text,p_direction text,p_page integer,p_level integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $rank$
WITH matched AS MATERIALIZED (
  SELECT c.* FROM public.beagu_lv1_school_sort_cache_v1 c
  JOIN public.schools s ON s.school_id=c.school_id AND s.status='운영'
  WHERE $4 IN ('beagu_percentile_mean','beagu_percentile_2026')
    AND $7 IN (1,2) AND ($4 <> 'beagu_percentile_2026' OR $7=2)
    AND $5 IN ('asc','desc') AND $6 BETWEEN 0 AND 500
    AND ($1<>'' OR $2<>'') AND ($3='' OR $2<>'')
    AND ($1='' OR strpos(lower(c.school_name),lower($1))>0)
    AND ($2='' OR c.sido_standard=$2) AND ($3='' OR c.support_office=$3)
), historical_year AS MATERIALIZED (
  SELECT h.school_id,h.survey_year,min(h.percentile) AS v, count(DISTINCT h.percentile) AS variants
  FROM public.beagu_school_report_yearly h JOIN matched m USING(school_id)
  WHERE $4='beagu_percentile_mean' AND h.survey_year BETWEEN 2023 AND 2025
    AND h.publication_status='PUBLISHED' AND h.privacy_reviewed IS TRUE AND h.percentile BETWEEN 0 AND 100
  GROUP BY h.school_id,h.survey_year
), historical AS (
  SELECT school_id,avg(v) AS score,count(*)::integer AS years FROM historical_year GROUP BY school_id
), latest_rows AS MATERIALIZED (
  SELECT e.school_id, CASE WHEN jsonb_typeof(e.display_values->'percentile')='number'
    THEN (e.display_values->>'percentile')::numeric END AS v
  FROM public.beagu_edited_school_rows e JOIN matched m USING(school_id)
  WHERE $4='beagu_percentile_2026' AND $7=2 AND e.survey_year=2026
    AND e.source_tab='2026 최종 편집본' AND e.release_status='APPROVED'
    AND NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=e.school_id AND h.active)
    AND NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.id=(
      SELECT d2.id FROM beagu_private.beagu_2026_percentile_v13_decisions d2 WHERE d2.school_id=e.school_id AND d2.access_level=2 ORDER BY d2.decided_at DESC,d2.id DESC LIMIT 1
    ) AND d.decision='REVOKE')
), latest AS (
  SELECT school_id,min(v) FILTER(WHERE v BETWEEN 0 AND 100) AS score FROM latest_rows GROUP BY school_id
), ranked AS (
  SELECT m.school_id,m.school_name,m.sido,m.sido_standard,m.support_office,m.address,m.establishment,m.school_kind,m.status,
    m.beagu_percentile_2025,m.student_count,m.student_reference_year,m.junior_teacher_ratio,m.male_teacher_ratio,m.view_count,
    CASE WHEN $7=2 THEN m.housing_price_won END AS housing_price_won,
    h.score AS beagu_percentile_mean,coalesce(h.years,0) AS mean_year_count,l.score AS beagu_percentile_2026,
    CASE WHEN $4='beagu_percentile_mean' THEN h.score ELSE l.score END AS metric
  FROM matched m LEFT JOIN historical h USING(school_id) LEFT JOIN latest l USING(school_id)
), page AS (
  SELECT * FROM ranked ORDER BY CASE WHEN $5='asc' THEN metric END ASC NULLS LAST,
    CASE WHEN $5='desc' THEN metric END DESC NULLS LAST, school_name ASC NULLS LAST,school_id ASC
  LIMIT 20 OFFSET (greatest(0,least(500,$6))*20)
)
SELECT CASE WHEN EXISTS(SELECT 1 FROM historical_year WHERE variants>1)
  OR EXISTS(SELECT 1 FROM latest_rows GROUP BY school_id HAVING count(*)>1)
  OR ($4='beagu_percentile_2026' AND NOT EXISTS(SELECT 1 FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED'))
  THEN NULL
  ELSE jsonb_build_object('schools',coalesce((SELECT jsonb_agg(to_jsonb(p)-'metric' ORDER BY
    CASE WHEN $5='asc' THEN metric END ASC NULLS LAST,CASE WHEN $5='desc' THEN metric END DESC NULLS LAST,school_name ASC NULLS LAST,school_id ASC) FROM page p),'[]'::jsonb),
    'total',(SELECT count(*) FROM matched)) END;
$rank$;
REVOKE ALL ON FUNCTION public.beagu_school_percentile_rank_v12306(text,text,text,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_school_percentile_rank_v12306(text,text,text,text,text,integer,integer) TO service_role;
COMMIT;
