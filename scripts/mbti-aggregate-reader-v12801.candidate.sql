-- R8 REVIEW ONLY. Not a migration. Do not apply or register.
-- Existing signature and non-empty batch path preserved. Ready requires an exact R7 review and current scope.
-- Requires isolated SQL tests, service-role-only ACL verification and separate approval before application.
CREATE OR REPLACE FUNCTION public.beagu_2026_edited_mbti_read_r6e(p_token_sha256 text, p_ids text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE hidden jsonb := '[]'::jsonb; result jsonb;
BEGIN
 -- R8 candidate: one snapshot for viewer, current edition, review and exact eligible scope.
 IF p_ids IS NOT NULL AND cardinality(p_ids)=0 THEN
   IF p_token_sha256 IS NULL OR p_token_sha256 !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
   -- A future automatic gate must be explicitly integrated; never skip it.
   WITH viewer AS MATERIALIZED (
     SELECT 1 FROM public.beagu_level_sessions s WHERE s.token_sha256=p_token_sha256
       AND s.expires_at>now() AND s.access_level=2 AND s.identity_visitor_id IS NOT NULL
   ), active_rows AS MATERIALIZED (
     SELECT school_id,source_row FROM public.beagu_edited_school_rows
       WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED'
   ), extent AS (
     SELECT min(source_row) AS start_id,max(source_row) AS end_id,count(*) AS n,
       count(DISTINCT school_id) AS ids,count(DISTINCT source_row) AS rows,
       coalesce(bool_and(school_id ~ '^[A-Z0-9]{7}$'),false) AS valid_ids
     FROM active_rows
   ), eligible AS MATERIALIZED (
     SELECT r.school_id FROM active_rows r
     WHERE NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=r.school_id AND h.active)
       AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d
         WHERE d.school_id=r.school_id AND d.access_level IN (1,2) AND d.id=(
           SELECT d2.id FROM beagu_private.beagu_2026_percentile_v13_decisions d2
           WHERE d2.school_id=d.school_id AND d2.access_level=d.access_level
           ORDER BY d2.decided_at DESC,d2.id DESC LIMIT 1) AND d.decision='REVOKE')
   ), bound AS MATERIALIZED (
     SELECT m.payload AS p,m.payload->'privateAggregate' AS a,
       m.payload->'aggregateReviewV12801' AS review,
       m.payload->'aggregateReviewHistoryV12801' AS history,e.n,
       '2026:'||e.start_id||':'||e.n AS edition
     FROM extent e JOIN beagu_private.beagu_2026_edition_mbti_r6e m
       ON m.edition_start=e.start_id AND m.edition_schools=e.n
     WHERE e.n BETWEEN 1 AND 7000 AND e.end_id-e.start_id+1=e.n AND e.ids=e.n AND e.rows=e.n AND e.valid_ids
       AND (SELECT count(*) FROM viewer)=1
       AND NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace
         WHERE ns.nspname='public' AND p.proname='beagu_2026_auto_hidden_ids')
   ), reviewed AS MATERIALIZED (
     SELECT b.* FROM bound b WHERE p->>'edition'=edition AND a->>'edition'=edition
       AND a->>'source'='registered_2026_edited_sheet' AND a->'year'='2026'::jsonb
       AND a->>'publication'='BLOCKED_PENDING_REVIEW'
       AND a->'asOf'=p->'asOf' AND a->>'asOf' ~ '^2026-[0-9]{2}-[0-9]{2}$'
       AND a->'schoolCount'=to_jsonb(n)
       AND jsonb_typeof(a->'scope')='array' AND jsonb_typeof(a->'aggregates')='object'
       AND jsonb_typeof(p->'schools')='object' AND jsonb_typeof(review)='object'
       AND jsonb_typeof(history)='array'
       AND review->>'edition'=edition AND review->>'decision'='APPROVED'
       AND review->'level'='2'::jsonb AND review->>'digestVersion'='pg-jsonb-sha256-v1'
       AND review->'ownerMfaVerified'='true'::jsonb AND review->'consentReviewed'='true'::jsonb
       AND review->'smallCellReviewed'='true'::jsonb AND review->'differencingReviewed'='true'::jsonb
       AND review->'revision'=to_jsonb(jsonb_array_length(CASE WHEN jsonb_typeof(history)='array' THEN history ELSE '[]'::jsonb END))
       AND history->-1=review
       AND EXISTS(SELECT 1 FROM public.beagu_admin_accounts owner_account WHERE owner_account.enabled
         AND owner_account.role='owner' AND owner_account.user_id::text=review->>'actor')
       AND review->>'contentDigest'=encode(sha256(convert_to(jsonb_build_object('edition',p->'edition','asOf',p->'asOf','schools',p->'schools','privateAggregate',a)::text,'UTF8')),'hex')
       AND jsonb_typeof(review->'allowedTypes')='object'
   ), scoped AS MATERIALIZED (
     SELECT r.* FROM reviewed r
     WHERE (SELECT count(*) FROM eligible)=n
       AND (SELECT array_agg(v ORDER BY v) FROM jsonb_array_elements_text(a->'scope') v)
         IS NOT DISTINCT FROM (SELECT array_agg(school_id ORDER BY school_id) FROM eligible)
       AND (SELECT count(*) FROM jsonb_object_keys(p->'schools'))=n
       AND NOT EXISTS(SELECT 1 FROM eligible e WHERE NOT(p->'schools' ? e.school_id))
       AND NOT EXISTS(SELECT 1 FROM jsonb_each(p->'schools') s
         WHERE NOT coalesce(s.value->>'status'='not_published' OR
           (s.value->>'status'='published' AND s.value->>'type' ~ '^[EI][SN][TF][JP]$'),false))
   ), counts AS MATERIALIZED (
     SELECT s.value->>'type' AS type,count(*) AS n FROM scoped b
       CROSS JOIN LATERAL jsonb_each(b.p->'schools') s
     WHERE s.value->>'status'='published' GROUP BY 1
   ), totals AS (
     SELECT coalesce(sum(n),0)::bigint AS n,count(*) FILTER(WHERE n BETWEEN 1 AND 9) AS small_groups,count(*) AS groups FROM counts
   ), selected AS MATERIALIZED (
     SELECT b.edition,b.a,b.n AS scope_n,t.n AS classified,p.key AS type,p.value AS permit,
       b.a->'aggregates'->p.key AS g,c.n AS schools
     FROM scoped b CROSS JOIN totals t CROSS JOIN LATERAL jsonb_each(b.review->'allowedTypes') p
       LEFT JOIN counts c ON c.type=p.key
     WHERE t.n>=10 AND (SELECT count(*) FROM jsonb_object_keys(b.review->'allowedTypes')) BETWEEN 1 AND 16
       AND NOT(t.small_groups=1 AND (SELECT count(*) FROM jsonb_object_keys(b.review->'allowedTypes'))>=t.groups-1)
   ), checked AS MATERIALIZED (
     SELECT * FROM selected s WHERE type ~ '^[EI][SN][TF][JP]$' AND schools>=10 AND scope_n-schools>=10
       AND g->>'status'='published' AND g->>'type'=type AND g->>'edition'=edition AND g->'year'='2026'::jsonb
       AND g->'asOf'=a->'asOf' AND g->'schools'=to_jsonb(schools) AND g->'classifiedSchools'=to_jsonb(classified)
       AND jsonb_typeof(g->'metrics')='object' AND jsonb_typeof(g->'questions')='array'
       AND jsonb_typeof(permit)='object' AND permit ?& ARRAY['satisfaction','retention','features']
       AND (permit-ARRAY['satisfaction','retention','features'])='{}'::jsonb
       AND jsonb_typeof(permit->'satisfaction')='boolean' AND jsonb_typeof(permit->'retention')='boolean'
       AND jsonb_typeof(permit->'features')='array'
       AND jsonb_array_length(CASE WHEN jsonb_typeof(permit->'features')='array' THEN permit->'features' ELSE '[]'::jsonb END)<=12
   ), requested_metrics AS MATERIALIZED (
     SELECT c.type,c.schools,k.key,c.g->'metrics'->k.key AS m
     FROM checked c CROSS JOIN LATERAL (VALUES ('Q49_1','satisfaction'),('Q49_2','retention')) k(key,flag)
     WHERE c.permit->k.flag='true'::jsonb
   ), safe_metrics AS MATERIALIZED (
     SELECT type,key,jsonb_build_object('schools',m->'schools','mean',m->'mean') AS value
     FROM requested_metrics WHERE jsonb_typeof(m)='object'
       AND jsonb_typeof(m->'schools')='number' AND jsonb_typeof(m->'mean')='number'
       AND (m->>'schools')::numeric BETWEEN 10 AND schools
       AND (m->>'schools')::numeric=trunc((m->>'schools')::numeric)
       AND (m->>'mean')::numeric BETWEEN 1 AND 5
   ), requested_features AS MATERIALIZED (
     SELECT c.type,c.schools,c.g,f.value AS f FROM checked c CROSS JOIN LATERAL jsonb_array_elements(c.permit->'features') f
   ), safe_features AS MATERIALIZED (
     SELECT r.type,r.f,jsonb_build_object('questionId',q->>'questionId','row',q->'row','choice',v->>'label',
       'kind',q->>'kind','schools',q->'schools','mean',v->'mean','overall',v->'overall') AS value
     FROM requested_features r CROSS JOIN LATERAL jsonb_array_elements(r.g->'questions') q
       CROSS JOIN LATERAL jsonb_array_elements(q->'choices') v
     WHERE jsonb_typeof(f)='object' AND f ?& ARRAY['questionId','row','choice']
       AND (f-ARRAY['questionId','row','choice'])='{}'::jsonb
       AND f->>'questionId' ~ '^Q(0[1-9]|[1-4][0-9])$' AND f->>'questionId' NOT IN ('Q19','Q20','Q31','Q50','Q51')
       AND jsonb_typeof(f->'row')='number' AND f->>'row' ~ '^(-1|0|[1-9][0-9]?|100)$'
       AND jsonb_typeof(f->'choice')='string' AND length(f->>'choice') BETWEEN 1 AND 200
       AND f->>'choice' !~ '(^기타($|[[:space:]:(])|[<>]|잘[[:space:]]*모르|해당[[:space:]]*없|미정)'
       AND q->>'questionId'=f->>'questionId' AND q->'row'=f->'row' AND v->>'label'=f->>'choice'
       AND q->>'kind' IN ('school_weighted_choice_rate','school_weighted_selection_rate')
       AND jsonb_typeof(q->'schools')='number' AND (q->>'schools')::numeric BETWEEN 10 AND r.schools
       AND (q->>'schools')::numeric=trunc((q->>'schools')::numeric)
       AND jsonb_typeof(v->'mean')='number' AND jsonb_typeof(v->'overall')='number'
       AND (v->>'mean')::numeric BETWEEN 0 AND 100 AND (v->>'overall')::numeric BETWEEN 0 AND 100
   ), projected AS (
     SELECT c.type,jsonb_build_object('schools',c.schools,
       'satisfaction',(SELECT m.value FROM safe_metrics m WHERE m.type=c.type AND m.key='Q49_1'),
       'retention',(SELECT m.value FROM safe_metrics m WHERE m.type=c.type AND m.key='Q49_2'),
       'features',coalesce((SELECT jsonb_agg(f.value ORDER BY f.f::text) FROM safe_features f WHERE f.type=c.type),'[]'::jsonb)) AS value
     FROM checked c
   )
   SELECT CASE WHEN (SELECT count(*) FROM viewer)<>1 THEN NULL
     WHEN (SELECT count(*) FROM scoped)<>1
       OR (SELECT count(*) FROM checked)=0
       OR (SELECT count(*) FROM checked)<>(SELECT count(*) FROM selected)
       OR (SELECT count(*) FROM requested_metrics)<>(SELECT count(*) FROM safe_metrics)
       OR EXISTS(SELECT 1 FROM requested_features GROUP BY type,f HAVING count(*)<>1)
       OR EXISTS(SELECT 1 FROM requested_features r WHERE (SELECT count(*) FROM safe_features s WHERE s.type=r.type AND s.f=r.f)<>1)
       THEN jsonb_build_object('status','blocked')
     ELSE (SELECT jsonb_build_object('status','ready','level',2,'edition',b.edition,'asOf',b.a->>'asOf',
       'source','registered_2026_edited_sheet','classifiedSchools',(SELECT n FROM totals),
       'types',(SELECT jsonb_object_agg(type,value) FROM projected)) FROM scoped b)
     END INTO result;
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
