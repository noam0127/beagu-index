-- REVIEW CANDIDATE ONLY. Generate an approved migration using the existing release process after isolated tests.
-- Service-role only RPCs; never expose candidate IDs or private visit rows to anonymous/authenticated clients.
BEGIN;
CREATE OR REPLACE FUNCTION public.beagu_discovery_mbti_candidates_v1(p_token_sha256 text,p_school_id text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE anchor jsonb; kind text; edition text; ids jsonb;
BEGIN
 IF p_token_sha256 IS NULL OR p_token_sha256 !~ '^[a-f0-9]{64}$' OR p_school_id IS NULL OR p_school_id !~ '^[A-Z0-9]{7}$'
 OR NOT EXISTS(SELECT 1 FROM public.beagu_level_sessions s WHERE s.token_sha256=p_token_sha256 AND s.access_level=2 AND s.identity_visitor_id IS NOT NULL AND s.expires_at>now()) THEN RETURN NULL; END IF;
 anchor:=public.beagu_2026_edited_mbti_read_r6e(p_token_sha256,ARRAY[p_school_id]);
 kind:=anchor->'values'->p_school_id->>'type'; edition:=anchor->>'edition';
 IF anchor->>'status' IS DISTINCT FROM 'ready' OR anchor->>'level' IS DISTINCT FROM '2' OR anchor->'values'->p_school_id->>'status' IS DISTINCT FROM 'published' OR kind IS NULL OR kind !~ '^[EI][SN][TF][JP]$' OR edition IS NULL OR edition !~ '^2026:[1-9][0-9]*:[1-9][0-9]*$' THEN RETURN jsonb_build_object('status','source_unavailable'); END IF;
 WITH active AS MATERIALIZED (SELECT school_id,source_row FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED'),
 extent AS (SELECT min(source_row) s,max(source_row) e,count(*) n,count(DISTINCT school_id) ids,count(DISTINCT source_row) rn FROM active),
 bound AS (SELECT m.payload FROM extent x JOIN beagu_private.beagu_2026_edition_mbti_r6e m ON m.edition_start=x.s AND m.edition_schools=x.n WHERE x.n BETWEEN 1 AND 7000 AND x.e-x.s+1=x.n AND x.ids=x.n AND x.rn=x.n AND m.payload->>'edition'=edition),
 eligible AS (SELECT DISTINCT a.school_id FROM active a JOIN public.schools s ON s.school_id=a.school_id AND s.status='운영' CROSS JOIN bound b WHERE a.school_id<>p_school_id AND a.school_id ~ '^[A-Z0-9]{7}$' AND b.payload->'schools'->a.school_id->>'status'='published' AND b.payload->'schools'->a.school_id->>'type'=kind AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=a.school_id AND h.active)
 AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.school_id=a.school_id AND d.access_level IN (1,2) AND d.id=(SELECT d2.id FROM beagu_private.beagu_2026_percentile_v13_decisions d2 WHERE d2.school_id=a.school_id AND d2.access_level=d.access_level ORDER BY d2.decided_at DESC,d2.id DESC LIMIT 1) AND d.decision='REVOKE')),
 ranked AS (SELECT school_id FROM eligible ORDER BY md5(p_school_id||school_id),school_id LIMIT 19)
 SELECT coalesce(jsonb_agg(school_id),'[]'::jsonb) INTO ids FROM ranked;
 -- The Edge reader must revalidate the anchor AND these IDs via the existing guarded reader before returning up to five same-type matches.
 RETURN jsonb_build_object('status','ready','edition',edition,'ids',ids);
END $f$;
REVOKE ALL ON FUNCTION public.beagu_discovery_mbti_candidates_v1(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_discovery_mbti_candidates_v1(text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.beagu_discovery_today_v1()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
 WITH day AS (SELECT (now() AT TIME ZONE 'Asia/Seoul')::date d),
 today AS MATERIALIZED (SELECT v.school_id,count(DISTINCT v.visitor_digest) n FROM beagu_private.school_view_daily v CROSS JOIN day WHERE v.view_day=day.d GROUP BY v.school_id HAVING count(DISTINCT v.visitor_digest)>=5),
 eligible_today AS (SELECT t.* FROM today t JOIN public.schools s ON s.school_id=t.school_id AND s.status='운영'),
 recent AS MATERIALIZED (SELECT v.school_id,count(DISTINCT v.visitor_digest) n FROM beagu_private.school_view_daily v JOIN public.schools s ON s.school_id=v.school_id AND s.status='운영' CROSS JOIN day WHERE (SELECT count(*) FROM eligible_today)<5 AND v.view_day>=day.d-7 AND v.view_day<day.d GROUP BY v.school_id HAVING count(DISTINCT v.visitor_digest)>=5),
 pool AS (SELECT t.school_id,t.n,'today'::text win FROM eligible_today t WHERE NOT EXISTS(SELECT 1 FROM recent) UNION ALL SELECT r.school_id,r.n,'previous7'::text FROM recent r),
 ranked AS (SELECT p.school_id,s.school_name,coalesce(s.sido_standard,s.sido,'') region,p.n,p.win,row_number() OVER(PARTITION BY coalesce(s.sido_standard,s.sido,'') ORDER BY p.n DESC,p.school_id) regional_order FROM pool p JOIN public.schools s ON s.school_id=p.school_id),
 picked AS (SELECT * FROM ranked ORDER BY regional_order,n DESC,school_id LIMIT 5)
 SELECT jsonb_build_object('status','ready','asOf',(SELECT d::text FROM day),'window',coalesce((SELECT win FROM picked LIMIT 1),'previous7'),'rows',coalesce((SELECT jsonb_agg(jsonb_build_object('school_id',school_id,'school_name',school_name,'region',region) ORDER BY regional_order,n DESC,school_id) FROM picked),'[]'::jsonb));
$f$;
REVOKE ALL ON FUNCTION public.beagu_discovery_today_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_discovery_today_v1() TO service_role;

-- Lv.2 only current-year discovery. Fail closed if an additional automatic
-- release gate appears; integrate that gate before enabling this route.
CREATE OR REPLACE FUNCTION public.beagu_discovery_current_v1(p_token_sha256 text,p_school_id text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $f$
DECLARE picked text[]; expected jsonb; checked jsonb; value jsonb;
BEGIN
 IF p_token_sha256 IS NULL OR p_token_sha256 !~ '^[a-f0-9]{64}$' OR p_school_id IS NULL OR p_school_id !~ '^[A-Z0-9]{7}$'
 OR NOT EXISTS(SELECT 1 FROM public.beagu_level_sessions s WHERE s.token_sha256=p_token_sha256 AND s.access_level=2 AND s.identity_visitor_id IS NOT NULL AND s.expires_at>now()) THEN RETURN NULL; END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='beagu_2026_auto_hidden_ids') THEN RETURN jsonb_build_object('status','source_changed'); END IF;
 IF EXISTS(SELECT 1 FROM public.beagu_edited_school_rows r WHERE r.survey_year=2026 AND r.source_tab='2026 최종 편집본' AND r.release_status='APPROVED' GROUP BY r.school_id HAVING count(*)<>1) THEN RETURN jsonb_build_object('status','source_unavailable'); END IF;
 WITH eligible AS MATERIALIZED (
   SELECT r.school_id,CASE WHEN jsonb_typeof(r.display_values->'percentile')='number' THEN (r.display_values->>'percentile')::numeric END AS v
   FROM public.beagu_edited_school_rows r JOIN public.schools s ON s.school_id=r.school_id AND s.status='운영'
   WHERE r.survey_year=2026 AND r.source_tab='2026 최종 편집본' AND r.release_status='APPROVED' AND r.school_id ~ '^[A-Z0-9]{7}$'
   AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=r.school_id AND h.active)
   AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.id=(SELECT d2.id FROM beagu_private.beagu_2026_percentile_v13_decisions d2 WHERE d2.school_id=r.school_id AND d2.access_level=2 ORDER BY d2.decided_at DESC,d2.id DESC LIMIT 1) AND d.decision='REVOKE')
 ), target AS (SELECT v FROM eligible WHERE school_id=p_school_id AND v BETWEEN 0 AND 100),
 nearest AS (SELECT e.school_id,e.v,abs(e.v-t.v) AS diff FROM eligible e CROSS JOIN target t WHERE e.school_id<>p_school_id AND e.v BETWEEN 0 AND 100 ORDER BY diff,e.school_id LIMIT 5)
 SELECT ARRAY[p_school_id]||ARRAY(SELECT school_id FROM nearest ORDER BY diff,school_id),
 (SELECT jsonb_build_object('status','ready','level',2,'year',2026,'schoolId',p_school_id,'target',t.v,'matches',coalesce((SELECT jsonb_agg(jsonb_build_object('schoolId',school_id,'value',v) ORDER BY diff,school_id) FROM nearest),'[]'::jsonb)) FROM target t)
 INTO picked,expected;
 IF expected IS NULL THEN RETURN jsonb_build_object('status','source_unavailable'); END IF;
 -- Reuse the existing protected 2026 reader; no result is released if the
 -- target or any selected candidate differs from the authoritative projection.
 checked:=public.beagu_2026_edited_read_v1(picked,2);
 IF checked->>'active' IS DISTINCT FROM 'true' OR checked->'schools'->p_school_id->'percentile' IS DISTINCT FROM expected->'target' THEN RETURN jsonb_build_object('status','source_unavailable'); END IF;
 FOR value IN SELECT * FROM jsonb_array_elements(expected->'matches') LOOP
   IF checked->'schools'->(value->>'schoolId')->'percentile' IS DISTINCT FROM value->'value' THEN RETURN jsonb_build_object('status','source_unavailable'); END IF;
 END LOOP;
 RETURN expected;
END $f$;
REVOKE ALL ON FUNCTION public.beagu_discovery_current_v1(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_discovery_current_v1(text,text) TO service_role;

COMMIT;
