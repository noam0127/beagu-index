-- Existing RPC, same privileges and batch path. Independent hotfix candidate.
BEGIN;
DO $guard$ BEGIN IF md5((SELECT prosrc FROM pg_proc WHERE oid='public.beagu_2026_edited_mbti_read_r6e(text,text[])'::regprocedure)) IS DISTINCT FROM 'f69192c8636c656b752bc69e878317ee' THEN RAISE EXCEPTION 'MBTI reader baseline drift'; END IF; END $guard$;
CREATE OR REPLACE FUNCTION public.beagu_2026_edited_mbti_read_r6e(p_token_sha256 text, p_ids text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE hidden jsonb := '[]'::jsonb; result jsonb;
BEGIN
 -- v1.28.05.01: anonymous, precomputed cohort summaries. No human approval flag.
 -- The private aggregate itself remains private. Reuse the existing Lv.2 reader.
 IF p_ids IS NOT NULL AND cardinality(p_ids)=0 THEN
  IF p_token_sha256 IS NULL OR p_token_sha256 !~ '^[a-f0-9]{64} before any optional gate lookup.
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
END $function$
 OR NOT EXISTS(
    SELECT 1 FROM public.beagu_level_sessions s WHERE s.token_sha256=p_token_sha256
     AND s.expires_at>now() AND s.access_level=2 AND s.identity_visitor_id IS NOT NULL
  ) THEN RETURN NULL; END IF;
  -- An optional hidden-id gate must never be ignored on the new route.
  IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname='beagu_2026_auto_hidden_ids')
  THEN RETURN jsonb_build_object('status','source_changed'); END IF;
  WITH active AS MATERIALIZED (
   SELECT school_id,source_row FROM public.beagu_edited_school_rows
   WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED'
  ), extent AS (
   SELECT min(source_row) s,max(source_row) last_id,count(*) n,
    count(DISTINCT school_id) ids,count(DISTINCT source_row) rn FROM active
  ), bound AS MATERIALIZED (
   SELECT m.payload p,m.payload->'privateAggregate' a,e.n,'2026:'||e.s||':'||e.n edition
   FROM extent e JOIN beagu_private.beagu_2026_edition_mbti_r6e m ON m.edition_start=e.s AND m.edition_schools=e.n
   WHERE e.n BETWEEN 1 AND 7000 AND e.last_id-e.s+1=e.n AND e.ids=e.n AND e.rn=e.n
  ), valid AS MATERIALIZED (
   SELECT b.* FROM bound b WHERE p->>'edition'=edition AND a->>'edition'=edition
    AND a->>'source'='registered_2026_edited_sheet' AND a->'year'='2026'::jsonb
    AND a->'asOf'=p->'asOf' AND a->>'asOf' ~ '^2026-[0-9]{2}-[0-9]{2} before any optional gate lookup.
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
END $function$

    AND a->'schoolCount'=to_jsonb(n)
    AND jsonb_typeof(a->'scope')='array' AND jsonb_typeof(a->'aggregates')='object'
    AND jsonb_typeof(p->'schools')='object'
    AND (SELECT array_agg(v ORDER BY v) FROM jsonb_array_elements_text(a->'scope') v)
      IS NOT DISTINCT FROM (SELECT array_agg(school_id ORDER BY school_id) FROM active)
    AND (SELECT count(*) FROM jsonb_object_keys(p->'schools'))=n
    AND NOT EXISTS(SELECT 1 FROM active r WHERE NOT(p->'schools' ? r.school_id))
    AND NOT EXISTS(SELECT 1 FROM jsonb_each(p->'schools') x WHERE NOT coalesce(
     x.value->>'status'='not_published' OR (x.value->>'status'='published' AND x.value->>'type' ~ '^[EI][SN][TF][JP] before any optional gate lookup.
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
END $function$
),false))
   -- Respect any explicit aggregate-wide revocation from a prior review mechanism.
   AND coalesce(p->'aggregateReviewV12801'->>'decision','')<>'REVOKED'
  ), eligible AS MATERIALIZED (
   SELECT r.school_id FROM active r WHERE NOT EXISTS(
    SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=r.school_id AND h.active)
   AND NOT EXISTS(SELECT 1 FROM (SELECT DISTINCT ON (d.access_level) d.decision
    FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.school_id=r.school_id
    AND d.access_level IN (1,2) ORDER BY d.access_level,d.decided_at DESC,d.id DESC) l WHERE l.decision='REVOKE')
   AND NOT EXISTS(SELECT 1 FROM (SELECT z.action,z.evidence FROM beagu_private.beagu_2026_results_approval_audit z
    WHERE z.school_id=r.school_id ORDER BY z.recorded_at DESC,z.id DESC LIMIT 1) l
    WHERE l.action='WITHHELD' AND l.evidence->>'decision'='HOLD')
  ), original_counts AS MATERIALIZED (
   SELECT x.value->>'type' type,count(*) n FROM valid b CROSS JOIN LATERAL jsonb_each(b.p->'schools') x
   WHERE x.value->>'status'='published' GROUP BY 1
  ), counts AS MATERIALIZED (
   SELECT x.value->>'type' type,count(*) n FROM valid b CROSS JOIN LATERAL jsonb_each(b.p->'schools') x
   JOIN eligible e ON e.school_id=x.key WHERE x.value->>'status'='published' GROUP BY 1
  ), totals AS (
   SELECT coalesce(sum(n),0)::bigint n,count(*) FILTER(WHERE n BETWEEN 1 AND 9) small_groups FROM counts
  ), permitted AS MATERIALIZED (
   SELECT c.type,c.n schools,t.n classified,b.edition,b.a,b.n scope_n,b.a->'aggregates'->c.type g,
    oc.n=c.n AND (SELECT count(*) FROM eligible)=b.n AS same_scope
   FROM counts c JOIN original_counts oc USING(type) CROSS JOIN totals t CROSS JOIN valid b
   WHERE c.n>=10 AND t.n-c.n>=10
    AND NOT(t.small_groups=1 AND c.type=(SELECT type FROM counts WHERE n>=10 ORDER BY n,type LIMIT 1))
  ), safe AS (
   SELECT p.*,
    CASE WHEN same_scope AND g->>'status'='published' AND g->>'type'=type AND g->>'edition'=edition
     AND g->'year'='2026'::jsonb AND g->'asOf'=a->'asOf' AND g->'schools'=to_jsonb(schools)
     AND g->'classifiedSchools'=to_jsonb(classified) THEN g->'metrics' ELSE '{}'::jsonb END metrics
   FROM permitted p
  ), projected AS (
   SELECT s.type,jsonb_build_object('schools',s.schools,
    'satisfaction',CASE WHEN jsonb_typeof(metrics->'Q49_1'->'schools')='number' AND jsonb_typeof(metrics->'Q49_1'->'mean')='number'
     AND (metrics->'Q49_1'->>'schools')::numeric BETWEEN 10 AND schools AND (metrics->'Q49_1'->>'schools')::numeric=trunc((metrics->'Q49_1'->>'schools')::numeric)
     AND (metrics->'Q49_1'->>'mean')::numeric BETWEEN 1 AND 5
     THEN jsonb_build_object('schools',metrics->'Q49_1'->'schools','mean',round((metrics->'Q49_1'->>'mean')::numeric,1)) ELSE NULL END,
    'retention',CASE WHEN jsonb_typeof(metrics->'Q49_2'->'schools')='number' AND jsonb_typeof(metrics->'Q49_2'->'mean')='number'
     AND (metrics->'Q49_2'->>'schools')::numeric BETWEEN 10 AND schools AND (metrics->'Q49_2'->>'schools')::numeric=trunc((metrics->'Q49_2'->>'schools')::numeric)
     AND (metrics->'Q49_2'->>'mean')::numeric BETWEEN 1 AND 5
     THEN jsonb_build_object('schools',metrics->'Q49_2'->'schools','mean',round((metrics->'Q49_2'->>'mean')::numeric,1)) ELSE NULL END,
    'features','[]'::jsonb) value FROM safe s
  )
  SELECT CASE WHEN (SELECT count(*) FROM valid)<>1 OR (SELECT n FROM totals)<10 THEN jsonb_build_object('status','source_unavailable')
   ELSE (SELECT jsonb_build_object('status','ready','level',2,'edition',v.edition,'asOf',v.a->>'asOf',
    'source','registered_2026_edited_sheet','classifiedSchools',(SELECT n FROM totals),
    'types',coalesce((SELECT jsonb_object_agg(type,value) FROM projected),'{}'::jsonb)) FROM valid v) END INTO result;
  RETURN result;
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
COMMIT;
