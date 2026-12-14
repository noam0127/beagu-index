-- Home release migration. Apply only after the approved v2.00.20 predecessor.
-- A common exact 2023–2026 mean is a publication surface: with the old public
-- percentiles, a reader may solve for the included 2026 value. This is NOT a
-- secrecy boundary. The common all-level mean is part of the approved home release.
-- School: arithmetic mean of available reviewed/published annual percentiles.
-- Region: equally weighted mean of those school means; years is their UNION,
-- not a promise that every included school has all four years.
-- Missing/null is excluded; zero is valid. Missing current edition fails closed.
-- Existing endpoints, authentication, source tables and their policies are unchanged.
BEGIN;
CREATE OR REPLACE FUNCTION public.beagu_home_feed_means_v1(p_school_ids text[],p_region_ids text[])
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $means$
WITH request_ok AS (
 SELECT p_school_ids IS NOT NULL AND p_region_ids IS NOT NULL
   AND cardinality(p_school_ids) BETWEEN 0 AND 20 AND cardinality(p_region_ids) BETWEEN 0 AND 6
   AND cardinality(p_school_ids)+cardinality(p_region_ids)>0
   AND NOT EXISTS(SELECT 1 FROM unnest(p_school_ids) AS id WHERE id IS NULL OR id !~ '^[A-Z0-9]{7}$')
   AND cardinality(p_school_ids)=(SELECT count(DISTINCT id) FROM unnest(p_school_ids) AS id)
   AND cardinality(p_region_ids)=(SELECT count(DISTINCT id) FROM unnest(p_region_ids) AS id)
   AND NOT EXISTS(SELECT 1 FROM unnest(p_region_ids) AS id WHERE id IS NULL OR NOT (
     id='national' OR (
       cardinality(string_to_array(id,chr(31)))=2
       AND split_part(id,chr(31),1)=ANY(ARRAY['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'])
       AND length(split_part(id,chr(31),2))<=120
       AND btrim(split_part(id,chr(31),2))=split_part(id,chr(31),2)
       AND split_part(id,chr(31),2) !~ '[[:cntrl:]]'
       AND (split_part(id,chr(31),2)='' OR split_part(id,chr(31),2) LIKE '%교육지원청')
     )
   )) AS valid
), requested_schools AS (
 SELECT id,ordinality FROM unnest(p_school_ids) WITH ORDINALITY AS t(id,ordinality)
), requested_regions AS (
 SELECT id,ordinality,split_part(id,chr(31),1) AS province,split_part(id,chr(31),2) AS office
 FROM unnest(p_region_ids) WITH ORDINALITY AS t(id,ordinality)
), school_directory AS (
 SELECT s.school_id,s.sido_standard AS province,
   CASE WHEN s.support_office IN ('창원교육지원청(마산센터)','창원교육지원청(진해센터)')
     THEN '창원교육지원청' ELSE coalesce(s.support_office,'') END AS office
 FROM public.schools s WHERE s.school_kind='초등학교' AND s.status='운영'
), scoped AS MATERIALIZED (
 SELECT s.* FROM school_directory s
 WHERE (SELECT valid FROM request_ok) AND (
   s.school_id=ANY(p_school_ids) OR EXISTS(SELECT 1 FROM requested_regions r WHERE
     (r.id='national' AND s.province=ANY(ARRAY['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']))
     OR (r.id<>'national' AND r.province=s.province AND (r.office='' OR r.office=s.office))
   )
 )
), historical_year AS MATERIALIZED (
 SELECT h.school_id,h.survey_year,min(h.percentile) AS value,count(DISTINCT h.percentile) AS variants
 FROM public.beagu_school_report_yearly h JOIN scoped s USING(school_id)
 WHERE h.survey_year BETWEEN 2023 AND 2025 AND h.publication_status='PUBLISHED'
   AND h.privacy_reviewed IS TRUE AND h.percentile BETWEEN 0 AND 100
 GROUP BY h.school_id,h.survey_year
), latest_decisions AS MATERIALIZED (
 -- Preserve the latest revocation at either existing percentile tier. A public
 -- aggregate must not bypass a more restrictive outstanding tier decision.
 SELECT DISTINCT ON (d.school_id,d.access_level) d.school_id,d.access_level,d.decision
 FROM beagu_private.beagu_2026_percentile_v13_decisions d JOIN scoped s USING(school_id)
 WHERE d.access_level IN (1,2) ORDER BY d.school_id,d.access_level,d.decided_at DESC,d.id DESC
), current_rows AS MATERIALIZED (
 SELECT e.school_id,
   CASE WHEN jsonb_typeof(e.display_values->'percentile')='number' THEN (e.display_values->>'percentile')::numeric END AS value,
   jsonb_typeof(e.display_values->'percentile') AS value_type
 FROM public.beagu_edited_school_rows e JOIN scoped s USING(school_id)
 WHERE e.survey_year=2026 AND e.source_tab='2026 최종 편집본' AND e.release_status='APPROVED'
   AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=e.school_id AND h.active)
   AND NOT EXISTS(SELECT 1 FROM latest_decisions d WHERE d.school_id=e.school_id AND d.decision='REVOKE')
), annual_values AS (
 SELECT school_id,survey_year,value FROM historical_year
 UNION ALL
 SELECT school_id,2026,value FROM current_rows WHERE value BETWEEN 0 AND 100
), school_means AS MATERIALIZED (
 SELECT s.school_id,s.province,s.office,avg(v.value) AS mean,array_agg(v.survey_year ORDER BY v.survey_year) AS years
 FROM scoped s JOIN annual_values v USING(school_id) GROUP BY s.school_id,s.province,s.office
), region_members AS MATERIALIZED (
 SELECT r.id,m.school_id,m.mean,m.years FROM requested_regions r JOIN school_means m ON
   (r.id='national' AND m.province=ANY(ARRAY['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']))
   OR (r.id<>'national' AND r.province=m.province AND (r.office='' OR r.office=m.office))
), region_means AS (
 SELECT id,avg(mean) AS mean,count(*)::integer AS school_count FROM region_members GROUP BY id
), region_years AS (
 SELECT id,array_agg(DISTINCT year ORDER BY year) AS years FROM region_members CROSS JOIN LATERAL unnest(years) AS year GROUP BY id
)
SELECT CASE WHEN NOT (SELECT valid FROM request_ok)
 OR NOT EXISTS(SELECT 1 FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED')
 OR EXISTS(SELECT 1 FROM historical_year WHERE variants>1)
 OR EXISTS(SELECT 1 FROM current_rows GROUP BY school_id HAVING count(*)>1)
 OR EXISTS(SELECT 1 FROM current_rows WHERE value_type IS NULL OR value_type NOT IN ('number','null') OR (value_type='number' AND value NOT BETWEEN 0 AND 100))
 THEN NULL ELSE jsonb_build_object(
   'schema',1,'period',jsonb_build_array(2023,2026),'method','available-year-mean-then-school-mean',
   'schools',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'mean',m.mean,'years',coalesce(m.years,'{}'::integer[]),
     'schoolCount',CASE WHEN m.school_id IS NULL THEN 0 ELSE 1 END,'status',CASE WHEN m.school_id IS NULL THEN 'missing' ELSE 'ready' END) ORDER BY r.ordinality)
     FROM requested_schools r LEFT JOIN school_means m ON m.school_id=r.id),'[]'::jsonb),
   'regions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'mean',m.mean,'years',coalesce(y.years,'{}'::integer[]),
     'schoolCount',coalesce(m.school_count,0),'status',CASE WHEN m.id IS NULL THEN 'missing' ELSE 'ready' END) ORDER BY r.ordinality)
     FROM requested_regions r LEFT JOIN region_means m ON m.id=r.id LEFT JOIN region_years y ON y.id=r.id),'[]'::jsonb)
 ) END;
$means$;
REVOKE ALL ON FUNCTION public.beagu_home_feed_means_v1(text[],text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_home_feed_means_v1(text[],text[]) TO service_role;
COMMIT;
