-- Apply only after the edition-basis reader is installed, in an approved database change.
BEGIN;

-- Review the live table policies, function ACLs and registered reader before approving.
-- Refuse an unknown rank implementation; a failed precondition rolls back this transaction.
DO $preflight$
DECLARE rank_source text;
BEGIN
  SELECT md5(prosrc) INTO STRICT rank_source FROM pg_proc
  WHERE oid='public.beagu_school_percentile_rank_v12306(text,text,text,text,text,integer,integer)'::regprocedure;
  IF rank_source NOT IN ('a9f14c53728add33817c374518cf7f1a', -- original v12306
                         'e9b7bdd2449275939b161a01dfeeffe2', -- registered Lv1 v12902
                         '959c318b81a878ca66d93b10c1ab8b75', -- previous isolated candidate
                         '5c77facee693defad931859d240a9b38') THEN -- this candidate
    RAISE EXCEPTION 'Unrecognized percentile rank implementation';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_policies p
    WHERE p.schemaname='public'
      AND (p.tablename,p.policyname) IN (('beagu_school_report_yearly','beagu_browser_index_history_only'),
          ('beagu_edited_school_rows','beagu_browser_registered_history_only'))
      AND (p.permissive<>'RESTRICTIVE' OR p.cmd<>'SELECT'
        OR p.roles @> ARRAY['anon','authenticated']::name[] IS NOT TRUE
        OR ARRAY['anon','authenticated']::name[] @> p.roles IS NOT TRUE
        OR p.qual IS DISTINCT FROM '(survey_year <> 2026)')
  ) THEN RAISE EXCEPTION 'Unrecognized browser percentile policy'; END IF;
END $preflight$;

-- The yearly table also has a browser-readable historical projection. Restrictive
-- policies are ANDed with every applicable permissive policy, including future ones.
ALTER TABLE public.beagu_school_report_yearly ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS beagu_browser_index_history_only ON public.beagu_school_report_yearly;
CREATE POLICY beagu_browser_index_history_only ON public.beagu_school_report_yearly
AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (survey_year <> 2026);

-- Direct browser roles must use the authenticated projection for registered 2026 rows.
ALTER TABLE public.beagu_edited_school_rows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS beagu_browser_registered_history_only ON public.beagu_edited_school_rows;
CREATE POLICY beagu_browser_registered_history_only ON public.beagu_edited_school_rows
AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (survey_year <> 2026);

-- Keep the installed reader's honor branch and all its hold, consent and tier predicates.
-- Lv1 receives questions only. The registered source row is internal provenance
-- for Lv2 edition checks and overrides a same-named key in uploaded JSON.
DO $reader$
DECLARE
  original text;
  matches integer;
  anchor constant text := 'jsonb_object_agg(r.school_id,r.display_values)';
  previous constant text := 'jsonb_object_agg(r.school_id,CASE WHEN p_level=2 THEN r.display_values ELSE jsonb_build_object(''questions'',r.display_values->''questions'') END)';
  replacement constant text := 'jsonb_object_agg(r.school_id,CASE WHEN p_level=2 THEN r.display_values || jsonb_build_object(''_indexSourceRow'',r.source_row) ELSE jsonb_build_object(''questions'',r.display_values->''questions'') END)';
BEGIN
  SELECT pg_get_functiondef('public.beagu_2026_edited_read_v1(text[],integer)'::regprocedure)
    INTO original;
  SELECT sum(cardinality(string_to_array(original,variant))-1) INTO matches
    FROM unnest(ARRAY[anchor,previous,replacement]) AS known(variant);
  IF matches <> 1 THEN RAISE EXCEPTION 'Unrecognized registered school projection'; END IF;
  IF strpos(original, replacement) = 0 THEN
    EXECUTE replace(replace(original, anchor, replacement), previous, replacement);
  END IF;
END $reader$;
REVOKE ALL ON FUNCTION public.beagu_2026_edited_read_v1(text[],integer) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.beagu_school_percentile_rank_v12306(
  p_keyword text,p_region text,p_office text,p_sort text,p_direction text,p_page integer,p_level integer
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $rank$
WITH matched AS MATERIALIZED (
  SELECT c.* FROM public.beagu_lv1_school_sort_cache_v1 c
  JOIN public.schools s ON s.school_id=c.school_id AND s.status='운영'
  WHERE p_sort IN ('beagu_percentile_mean','beagu_percentile_2026')
    AND (p_level=2 OR (p_level=1 AND p_sort='beagu_percentile_mean'))
    AND p_direction IN ('asc','desc') AND p_page BETWEEN 0 AND 500
    AND (p_keyword<>'' OR p_region<>'') AND (p_office='' OR p_region<>'')
    AND (p_keyword='' OR strpos(lower(c.school_name),lower(p_keyword))>0)
    AND (p_region='' OR c.sido_standard=p_region) AND (p_office='' OR c.support_office=p_office)
), historical_year AS MATERIALIZED (
  SELECT h.school_id,h.survey_year,min(h.percentile) AS v,count(DISTINCT h.percentile) AS variants
  FROM public.beagu_school_report_yearly h JOIN matched m USING(school_id)
  WHERE p_sort='beagu_percentile_mean' AND h.survey_year BETWEEN 2023 AND 2025
    AND h.publication_status='PUBLISHED' AND h.privacy_reviewed IS TRUE AND h.percentile BETWEEN 0 AND 100
  GROUP BY h.school_id,h.survey_year
), basis AS MATERIALIZED (
  SELECT beagu_private.beagu_2026_index_basis_v1() AS value WHERE p_level=2
), registered AS MATERIALIZED (
  SELECT e.school_id,
    e.source_row >= split_part(b.value->>'edition',':',2)::bigint AND
    e.source_row < split_part(b.value->>'edition',':',2)::bigint + split_part(b.value->>'edition',':',3)::bigint AS in_edition
  FROM public.beagu_edited_school_rows e JOIN matched m USING(school_id) CROSS JOIN basis b
  WHERE p_level=2 AND b.value IS NOT NULL
    AND e.survey_year=2026 AND e.source_tab='2026 최종 편집본' AND e.release_status='APPROVED'
), batches AS (
  SELECT array_agg(school_id ORDER BY school_id)::text[] AS ids
  FROM (SELECT school_id,row_number() OVER (ORDER BY school_id) AS n FROM registered WHERE in_edition) eligible
  GROUP BY (n-1)/20
), latest AS MATERIALIZED (
  -- The report reader applies the current school's hold/revocation policy. Its 20-ID
  -- limit is enforced here too, and ranking shares its statement snapshot.
  SELECT approved.key AS school_id,CASE WHEN jsonb_typeof(approved.value->'percentile')='number'
    THEN (approved.value->>'percentile')::numeric END AS v
  FROM batches b
  CROSS JOIN LATERAL jsonb_each(public.beagu_2026_edited_read_v1(b.ids,2)->'schools') approved
  WHERE approved.key=ANY(b.ids)
), observations AS (
  SELECT school_id,v FROM historical_year
  UNION ALL
  SELECT school_id,v FROM latest WHERE v BETWEEN 0 AND 100
), scores AS (
  SELECT school_id,avg(v) AS mean,count(*)::integer AS years FROM observations GROUP BY school_id
), ranked AS (
  SELECT m.school_id,m.school_name,m.sido,m.sido_standard,m.support_office,m.address,m.establishment,m.school_kind,m.status,
    m.beagu_percentile_2025,m.student_count,m.student_reference_year,m.junior_teacher_ratio,m.male_teacher_ratio,m.view_count,
    CASE WHEN p_level=2 THEN m.housing_price_won END AS housing_price_won,
    CASE WHEN p_sort='beagu_percentile_mean' THEN s.mean END AS beagu_percentile_mean,
    CASE WHEN p_sort='beagu_percentile_mean' THEN coalesce(s.years,0) END AS mean_year_count,
    l.v AS beagu_percentile_2026,
    CASE WHEN p_sort='beagu_percentile_mean' THEN s.mean ELSE l.v END AS metric
  FROM matched m LEFT JOIN scores s USING(school_id) LEFT JOIN latest l ON l.school_id=m.school_id AND l.v BETWEEN 0 AND 100
), page AS (
  SELECT * FROM ranked ORDER BY CASE WHEN p_direction='asc' THEN metric END ASC NULLS LAST,
    CASE WHEN p_direction='desc' THEN metric END DESC NULLS LAST, school_name ASC NULLS LAST,school_id ASC
  LIMIT 20 OFFSET (greatest(0,least(500,p_page))*20)
)
SELECT CASE WHEN p_level IS NULL OR p_level NOT IN (1,2) OR (p_level=1 AND p_sort='beagu_percentile_2026')
  OR EXISTS(SELECT 1 FROM historical_year WHERE variants>1)
  OR EXISTS(SELECT 1 FROM registered GROUP BY school_id HAVING count(*)>1)
  OR (p_sort='beagu_percentile_2026' AND (SELECT value FROM basis) IS NULL)
  THEN NULL
  ELSE jsonb_build_object(
    'rankPolicy','tier_history_v2',
    'schools',coalesce((SELECT jsonb_agg(
      CASE WHEN p_level=2 THEN to_jsonb(p)-'metric' ELSE to_jsonb(p)-ARRAY['metric','beagu_percentile_2026','housing_price_won'] END
      ORDER BY CASE WHEN p_direction='asc' THEN metric END ASC NULLS LAST,CASE WHEN p_direction='desc' THEN metric END DESC NULLS LAST,school_name ASC NULLS LAST,school_id ASC)
      FROM page p),'[]'::jsonb),
    'total',(SELECT count(*) FROM matched))
    || CASE WHEN p_level=2 THEN jsonb_build_object('indexBasis',(SELECT value FROM basis)) ELSE '{}'::jsonb END END;
$rank$;
REVOKE ALL ON FUNCTION public.beagu_school_percentile_rank_v12306(text,text,text,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_school_percentile_rank_v12306(text,text,text,text,text,integer,integer) TO service_role;
COMMIT;
