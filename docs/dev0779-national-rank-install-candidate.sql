-- Candidate only; install via the existing separately approved release procedure.
-- One domestic school universe, one DB query per requested page/summary.
BEGIN;
CREATE OR REPLACE FUNCTION public.beagu_national_rank_v1(
 p_sort text,p_direction text,p_page integer,p_level integer,p_designated text[],p_summary boolean
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $function$
WITH permitted AS (
 SELECT 1 WHERE (p_level IN (1,2) OR (p_level=0 AND p_sort IN ('address','like_count') AND NOT p_summary)) AND p_direction IN ('asc','desc')
 AND p_page BETWEEN 0 AND 500 AND p_summary IS NOT NULL
 AND p_sort IN ('address','beagu_percentile_2026','view_count','like_count','game_points','housing_price_won','september_participation_rate','promotion_designation')
 AND (p_level=2 OR (p_sort NOT IN ('beagu_percentile_2026','housing_price_won','september_participation_rate','promotion_designation') AND coalesce(cardinality(p_designated),0)=0))
), matched AS MATERIALIZED (
 SELECT s.school_id,s.school_name,s.sido_standard,s.support_office,s.address,
 c.view_count,c.housing_price_won
 FROM permitted CROSS JOIN public.schools s
 LEFT JOIN public.beagu_lv1_school_sort_cache_v1 c USING(school_id)
 WHERE s.status='운영' AND s.sido_standard IN ('서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주')
), latest_rows AS MATERIALIZED (
 SELECT e.school_id,CASE WHEN jsonb_typeof(e.display_values->'percentile')='number' THEN (e.display_values->>'percentile')::numeric END AS v
 FROM public.beagu_edited_school_rows e JOIN matched m USING(school_id)
 WHERE p_level=2 AND (p_summary OR p_sort='beagu_percentile_2026')
 AND e.survey_year=2026 AND e.source_tab='2026 최종 편집본' AND e.release_status='APPROVED'
 AND NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=e.school_id AND h.active)
 AND NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.id=(
 SELECT d2.id FROM beagu_private.beagu_2026_percentile_v13_decisions d2 WHERE d2.school_id=e.school_id AND d2.access_level=2 ORDER BY d2.decided_at DESC,d2.id DESC LIMIT 1
 ) AND d.decision='REVOKE')
 AND (p_level=2 OR NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.id=(
 SELECT d2.id FROM beagu_private.beagu_2026_percentile_v13_decisions d2 WHERE d2.school_id=e.school_id AND d2.access_level=1 ORDER BY d2.decided_at DESC,d2.id DESC LIMIT 1
 ) AND d.decision='REVOKE'))
), latest AS (
 SELECT school_id,min(v) FILTER(WHERE v BETWEEN 0 AND 100) AS score FROM latest_rows GROUP BY school_id HAVING count(*)=1
), latest_ok AS (
 SELECT NOT EXISTS(SELECT 1 FROM latest_rows GROUP BY school_id HAVING count(*)>1)
 AND EXISTS(SELECT 1 FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED') AS ok
), rates AS (
 SELECT f.school_id,min(f.fact_value) FILTER(WHERE f.fact_value BETWEEN 0 AND 100) AS rate FROM public.beagu_school_report_official_facts f JOIN matched m USING(school_id)
 WHERE p_level=2 AND (p_summary OR p_sort='september_participation_rate') AND f.fact_key='september_participation_rate'
 AND f.survey_year=2025 AND f.source_year=2023 AND f.unit='%' AND f.review_status='APPROVED'
 GROUP BY f.school_id HAVING count(*)=1
), likes AS (
 SELECT l.school_id,count(*)::numeric AS likes FROM public.beagu_school_likes_v1 l JOIN matched m USING(school_id)
 WHERE p_summary OR p_sort='like_count' GROUP BY l.school_id
), ranked AS MATERIALIZED (
 SELECT m.school_id,m.school_name,m.sido_standard,m.support_office,nullif(btrim(m.address),'') AS address,
 CASE WHEN (SELECT ok FROM latest_ok) THEN l.score END AS score,
 CASE WHEN m.view_count>=0 THEN m.view_count::numeric END AS views,
 coalesce(k.likes,0) AS likes,
 coalesce(g.points,0)::numeric AS points,
 CASE WHEN p_level=2 AND m.housing_price_won>=0 THEN m.housing_price_won END AS price,
 CASE WHEN p_level=2 THEN f.rate END AS rate,
 CASE WHEN p_level=2 AND m.school_id=ANY(coalesce(p_designated,ARRAY[]::text[])) THEN 1::numeric END AS designated
 FROM matched m LEFT JOIN latest l USING(school_id) LEFT JOIN rates f USING(school_id)
 LEFT JOIN likes k USING(school_id)
 LEFT JOIN public.beagu_school_game_point_totals g ON g.school_id=m.school_id AND (p_summary OR p_sort='game_points')
), metrics AS (
 SELECT *,CASE p_sort WHEN 'beagu_percentile_2026' THEN score WHEN 'view_count' THEN views WHEN 'like_count' THEN likes
 WHEN 'game_points' THEN points WHEN 'housing_price_won' THEN price WHEN 'september_participation_rate' THEN rate WHEN 'promotion_designation' THEN designated END AS metric
 FROM ranked
), page AS (
 SELECT * FROM metrics WHERE NOT p_summary
 ORDER BY CASE WHEN p_sort='address' AND p_direction='asc' THEN address END ASC NULLS LAST,
 CASE WHEN p_sort='address' AND p_direction='desc' THEN address END DESC NULLS LAST,
 CASE WHEN p_sort<>'address' AND p_direction='asc' AND p_sort<>'promotion_designation' THEN metric END ASC NULLS LAST,
 CASE WHEN p_sort<>'address' AND (p_direction='desc' OR p_sort='promotion_designation') THEN metric END DESC NULLS LAST,
 school_name ASC NULLS LAST,school_id ASC
 LIMIT 20 OFFSET (greatest(0,least(500,p_page))*20)
), totals AS (
 SELECT count(*) AS total,count(CASE WHEN p_sort='address' THEN 1 ELSE metric END) FILTER(WHERE p_sort<>'address' OR address IS NOT NULL) AS valid FROM metrics
), summary AS (
 SELECT jsonb_build_object('view_count',jsonb_build_object('value',avg(views),'n',count(views)),
 'like_count',jsonb_build_object('value',avg(likes),'n',count(likes)),
 'game_points',jsonb_build_object('value',avg(points),'n',count(points)))
 || CASE WHEN p_level=2 THEN jsonb_build_object(
 'beagu_percentile_2026',jsonb_build_object('value',CASE WHEN count(score)>=5 THEN avg(score) END,'n',CASE WHEN count(score)>=5 THEN count(score) END),
 'housing_price_won',jsonb_build_object('value',avg(price),'n',count(price)),
 'september_participation_rate',jsonb_build_object('value',CASE WHEN count(rate)>=5 THEN avg(rate) END,'n',CASE WHEN count(rate)>=5 THEN count(rate) END),
 'promotion_designation',jsonb_build_object('value',count(designated),'n',null)) ELSE '{}'::jsonb END AS items FROM ranked
)
SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM permitted) THEN NULL
 WHEN NOT p_summary AND p_sort='beagu_percentile_2026' AND NOT (SELECT ok FROM latest_ok) THEN NULL
 WHEN p_summary THEN jsonb_build_object('total',(SELECT total FROM totals),'items',(SELECT items FROM summary))
 ELSE jsonb_build_object('total',(SELECT total FROM totals),'valid',(SELECT valid FROM totals),'page',p_page,
 'schools',coalesce((SELECT jsonb_agg(jsonb_build_object('id',school_id,'name',school_name,'region',sido_standard,'office',coalesce(support_office,''),'value',CASE WHEN p_sort='address' THEN to_jsonb(address) ELSE to_jsonb(metric) END)
 ORDER BY CASE WHEN p_sort='address' AND p_direction='asc' THEN address END ASC NULLS LAST,
 CASE WHEN p_sort='address' AND p_direction='desc' THEN address END DESC NULLS LAST,
 CASE WHEN p_sort<>'address' AND p_direction='asc' AND p_sort<>'promotion_designation' THEN metric END ASC NULLS LAST,
 CASE WHEN p_sort<>'address' AND (p_direction='desc' OR p_sort='promotion_designation') THEN metric END DESC NULLS LAST,
 school_name ASC NULLS LAST,school_id ASC) FROM page),'[]'::jsonb)) END;
$function$;
REVOKE ALL ON FUNCTION public.beagu_national_rank_v1(text,text,integer,integer,text[],boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_national_rank_v1(text,text,integer,integer,text[],boolean) TO service_role;
COMMIT;
