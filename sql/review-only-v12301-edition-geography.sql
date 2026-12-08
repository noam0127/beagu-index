-- REVIEW ONLY: never execute during candidate development.
BEGIN;
CREATE TABLE IF NOT EXISTS beagu_private.beagu_2026_edition_geography_v1 (
 edition_start bigint PRIMARY KEY,
 edition_schools integer NOT NULL CHECK(edition_schools BETWEEN 1 AND 7000),
 comparisons jsonb NOT NULL CHECK(jsonb_typeof(comparisons)='array'),
 registered_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE beagu_private.beagu_2026_edition_geography_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON beagu_private.beagu_2026_edition_geography_v1 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.beagu_2026_edited_publish_geography_v1(p_actor uuid,p_session uuid,p_rows jsonb,p_comparisons jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE result jsonb; start_id bigint; schools_n integer;
BEGIN
 IF jsonb_typeof(p_comparisons) IS DISTINCT FROM 'array' OR jsonb_array_length(p_comparisons)>4000 THEN RAISE EXCEPTION 'invalid comparison'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_comparisons) r WHERE jsonb_typeof(r)<>'object' OR NOT(r ?& array['region','questionId','row','kind','value']) OR (r-array['region','questionId','row','kind','value'])<>'{}'::jsonb OR coalesce(r->>'region','') NOT IN ('전국','서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주') OR coalesce(r->>'questionId','') !~ '^Q(0[1-9]|[1-4][0-9])$' OR r->>'questionId'='Q31' OR jsonb_typeof(r->'row')<>'number' OR coalesce(r->>'kind','') NOT IN ('ordinal_mean','time_mean','most_frequent') OR jsonb_typeof(r->'value')<>'string' OR length(r->>'value') NOT BETWEEN 1 AND 200) THEN RAISE EXCEPTION 'invalid comparison'; END IF;
 IF (SELECT count(DISTINCT (r->>'region',r->>'questionId',r->>'row')) FROM jsonb_array_elements(p_comparisons) r)<>jsonb_array_length(p_comparisons) THEN RAISE EXCEPTION 'duplicate comparison'; END IF;
 -- Existing owner MFA, validation, advisory lock and archival behavior remain authoritative.
 result:=public.beagu_2026_edited_publish_v1(p_actor,p_session,p_rows);
 IF result->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'edition rejected'; END IF;
 SELECT min(source_row),count(*) INTO start_id,schools_n FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED';
 IF start_id IS NULL OR schools_n<>(result->>'schools')::integer THEN RAISE EXCEPTION 'edition mismatch'; END IF;
 INSERT INTO beagu_private.beagu_2026_edition_geography_v1(edition_start,edition_schools,comparisons) VALUES(start_id,schools_n,p_comparisons);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.beagu_2026_edited_publish_geography_v1(uuid,uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_2026_edited_publish_geography_v1(uuid,uuid,jsonb,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.beagu_2026_geography_read_v1(p_region text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 WITH active AS(SELECT min(source_row) edition_start,count(*) edition_schools FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED')
 SELECT coalesce((SELECT jsonb_agg(r) FROM active a JOIN beagu_private.beagu_2026_edition_geography_v1 g USING(edition_start,edition_schools) CROSS JOIN LATERAL jsonb_array_elements(g.comparisons) r WHERE r->>'region' IN ('전국',p_region) AND p_region IN ('서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주')), '[]'::jsonb);
$$;
REVOKE ALL ON FUNCTION public.beagu_2026_geography_read_v1(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_2026_geography_read_v1(text) TO service_role;
-- Read school and aggregate in the same statement snapshot, even during edition replacement.
CREATE OR REPLACE FUNCTION public.beagu_2026_school_geography_read_v1(p_school_id text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT public.beagu_2026_edited_read_v1(array[p_school_id],2)
   || jsonb_build_object('geographyRegion',s.sido_standard,'geography',public.beagu_2026_geography_read_v1(s.sido_standard))
 FROM public.schools s WHERE s.school_id=p_school_id AND s.status='운영' AND s.school_kind IN ('초등학교','재외한국학교');
$$;
REVOKE ALL ON FUNCTION public.beagu_2026_school_geography_read_v1(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_2026_school_geography_read_v1(text) TO service_role;
COMMIT;
