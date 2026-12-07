-- Approval-only. Install before the tiered rank RPC and Edge. No data is written.
BEGIN;

-- A registered source date already belongs to the edition's metadata. Read the
-- latest registration and its two primary-key endpoints. The publisher archives
-- the previous edition atomically and assigns consecutive source_row IDs.
CREATE OR REPLACE FUNCTION beagu_private.beagu_2026_index_basis_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $basis$
 WITH latest AS MATERIALIZED (
   SELECT edition_start,edition_schools,payload->>'edition' AS edition,payload->>'asOf' AS as_of
   FROM beagu_private.beagu_2026_edition_mbti_r6e
   ORDER BY edition_start DESC LIMIT 1
 )
 SELECT jsonb_build_object('edition',m.edition,'asOf',m.as_of) FROM latest m
 JOIN public.beagu_edited_school_rows first_row ON first_row.survey_year=2026
  AND first_row.source_row=m.edition_start AND first_row.source_tab='2026 최종 편집본' AND first_row.release_status='APPROVED'
 JOIN public.beagu_edited_school_rows last_row ON last_row.survey_year=2026
  AND last_row.source_row=m.edition_start+m.edition_schools-1 AND last_row.source_tab='2026 최종 편집본' AND last_row.release_status='APPROVED'
 WHERE m.edition_schools BETWEEN 1 AND 7000 AND m.edition_start>0
   AND m.edition='2026:'||m.edition_start||':'||m.edition_schools
   AND m.as_of ~ '^2026-[0-9]{2}-[0-9]{2}$';
$basis$;
REVOKE ALL ON FUNCTION beagu_private.beagu_2026_index_basis_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION beagu_private.beagu_2026_index_basis_v1() TO service_role;

CREATE OR REPLACE FUNCTION public.beagu_2026_index_basis_read_v1(p_ids text[])
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $read$
 WITH approved AS MATERIALIZED (
   SELECT public.beagu_2026_edited_read_v1(p_ids,2) AS payload
   WHERE cardinality(p_ids) BETWEEN 1 AND 20
     AND NOT EXISTS (SELECT 1 FROM unnest(p_ids) AS id WHERE id IS NULL OR id !~ '^[A-Z0-9]{7}$')
 )
 SELECT jsonb_build_object('active',payload->'active','indexBasis',beagu_private.beagu_2026_index_basis_v1(),
   'schools',coalesce((SELECT jsonb_object_agg(r.key,jsonb_build_object('percentile',r.value->'percentile','_indexSourceRow',r.value->'_indexSourceRow'))
                       FROM jsonb_each(payload->'schools') r WHERE r.key=ANY(p_ids)),'{}'::jsonb))
 FROM approved;
$read$;
REVOKE ALL ON FUNCTION public.beagu_2026_index_basis_read_v1(text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_2026_index_basis_read_v1(text[]) TO service_role;

-- Preserve the existing school/geography reader, ACL and registered-edition
-- snapshot. Abort if the deployed function differs from the reviewed definition.
DO $guard$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc WHERE oid='public.beagu_2026_school_geography_read_v1(text)'::regprocedure
     AND md5(prosrc) IN ('f4709451fa79eb9a84b0291bdcb8b0dc','b3911871a3f1fb1b61dbac61c6295329'))
 THEN RAISE EXCEPTION 'school geography reader differs from reviewed definition'; END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.beagu_2026_school_geography_read_v1(p_school_id text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $geo$
 SELECT public.beagu_2026_edited_read_v1(array[p_school_id],2)
   || jsonb_build_object('indexBasis',beagu_private.beagu_2026_index_basis_v1(),'geographyRegion',s.sido_standard,'geography',public.beagu_2026_geography_read_v1(s.sido_standard))
 FROM public.schools s WHERE s.school_id=p_school_id AND s.status='운영' AND s.school_kind='초등학교';
$geo$;
REVOKE ALL ON FUNCTION public.beagu_2026_school_geography_read_v1(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_2026_school_geography_read_v1(text) TO service_role;
COMMIT;
