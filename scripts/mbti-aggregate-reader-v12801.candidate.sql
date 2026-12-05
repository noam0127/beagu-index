-- R5 REVIEW ONLY. Not a migration. Do not apply or register.
-- Existing RPC signature, existing non-empty school batch logic preserved.
-- No aggregate data can be returned; approval and atomic scope gate are still required for a ready path.
CREATE OR REPLACE FUNCTION public.beagu_2026_edited_mbti_read_r6e(p_token_sha256 text, p_ids text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE hidden jsonb := '[]'::jsonb; result jsonb;
BEGIN
 -- R5 reserved aggregate selector: this candidate can never publish statistics.
 -- No caller-controlled approval, no scope or private-payload read while blocked.
 IF p_ids IS NOT NULL AND cardinality(p_ids)=0 THEN
   IF p_token_sha256 IS NULL OR p_token_sha256 !~ '^[a-f0-9]{64}$'
      OR NOT EXISTS(SELECT 1 FROM public.beagu_level_sessions s
        WHERE s.token_sha256=p_token_sha256 AND s.expires_at>now()
        AND s.access_level=2 AND s.identity_visitor_id IS NOT NULL)
   THEN RETURN NULL; END IF;
   RETURN jsonb_build_object('status','blocked');
 END IF;
 -- Reject invalid or expired sessions before any optional gate lookup.
 IF p_token_sha256 IS NULL OR p_token_sha256 !~ '^[a-f0-9]{64}$'
    OR p_ids IS NULL OR cardinality(p_ids) NOT BETWEEN 1 AND 20
    OR cardinality(p_ids)<>(SELECT count(DISTINCT x) FROM unnest(p_ids) x)
    OR EXISTS(SELECT 1 FROM unnest(p_ids) x WHERE x IS NULL OR x !~ '^[A-Z0-9]{7}$')
    OR NOT EXISTS(SELECT 1 FROM public.beagu_level_sessions s WHERE s.token_sha256=p_token_sha256 AND s.expires_at>now() AND s.access_level IN (1,2))
 THEN RETURN NULL; END IF;
 -- The registered-edition hold and latest REVOKE predicates below are mandatory
 -- on all environments, as in the existing edited_read_v1. A deployment that
 -- has the additional automatic gate must also honor it. Only genuine absence
 -- from the function catalog permits the registered-edition baseline; a broken
 -- or differently shaped gate MUST NOT be treated as an empty exclusion list.
 IF to_regprocedure('public.beagu_2026_auto_hidden_ids(text[])') IS NOT NULL THEN
   EXECUTE 'SELECT pg_catalog.to_jsonb(public.beagu_2026_auto_hidden_ids($1))' INTO hidden USING p_ids;
   IF jsonb_typeof(hidden) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'automatic hold gate invalid result'; END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(hidden) e WHERE jsonb_typeof(e) IS DISTINCT FROM 'string' OR NOT ((e #>> '{}')=ANY(p_ids))) THEN RAISE EXCEPTION 'automatic hold gate invalid scope'; END IF;
 ELSIF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='beagu_2026_auto_hidden_ids') THEN
   RAISE EXCEPTION 'automatic hold gate incompatible signature';
 END IF;
 WITH viewer AS (SELECT CASE WHEN access_level=2 AND identity_visitor_id IS NOT NULL THEN 2 ELSE 1 END AS lvl FROM public.beagu_level_sessions WHERE token_sha256=p_token_sha256 AND expires_at>now() AND access_level IN (1,2) AND p_token_sha256 ~ '^[a-f0-9]{64}$' AND cardinality(p_ids) BETWEEN 1 AND 20 AND cardinality(p_ids)=(SELECT count(DISTINCT x) FROM unnest(p_ids) x) AND NOT EXISTS(SELECT 1 FROM unnest(p_ids) x WHERE x !~ '^[A-Z0-9]{7}$')),
 active AS (SELECT min(source_row) AS start_id,count(*) AS n,max(source_row) AS end_id FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED'),
 current_edition AS (SELECT m.payload FROM active a JOIN beagu_private.beagu_2026_edition_mbti_r6e m ON m.edition_start=a.start_id AND m.edition_schools=a.n WHERE a.end_id-a.start_id+1=a.n),
 allowed AS (SELECT r.school_id,e.payload->'schools'->r.school_id AS mbti,e.payload,v.lvl FROM current_edition e CROSS JOIN viewer v JOIN public.beagu_edited_school_rows r ON r.school_id=ANY(p_ids) AND r.survey_year=2026 AND r.source_tab='2026 최종 편집본' AND r.release_status='APPROVED' WHERE NOT (hidden ? r.school_id) AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=r.school_id AND h.active) AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.school_id=r.school_id AND d.access_level IN (1,2) AND d.id=(SELECT d2.id FROM beagu_private.beagu_2026_percentile_v13_decisions d2 WHERE d2.school_id=r.school_id AND d2.access_level=d.access_level ORDER BY d2.decided_at DESC,d2.id DESC LIMIT 1) AND d.decision='REVOKE'))
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM viewer) THEN NULL WHEN NOT EXISTS(SELECT 1 FROM current_edition) THEN jsonb_build_object('status','not_registered') ELSE jsonb_build_object('status','ready','level',(SELECT lvl FROM viewer),'edition',(SELECT payload->>'edition' FROM current_edition),'values',(SELECT jsonb_object_agg(i,CASE WHEN a.mbti->>'status'='published' THEN jsonb_build_object('status','published','type',a.mbti->>'type','schoolId',i,'year',2026,'edition',a.payload->>'edition','asOf',a.payload->>'asOf')||CASE WHEN a.lvl=2 THEN jsonb_build_object('axes',a.mbti->'axes') ELSE '{}'::jsonb END ELSE '{"status":"not_published"}'::jsonb END) FROM unnest(p_ids) i LEFT JOIN allowed a ON a.school_id=i)) END INTO result;
 RETURN result;
END $function$;
