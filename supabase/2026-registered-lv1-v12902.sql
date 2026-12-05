-- Preserve the existing service-role ACL and honor-hall branch.
DO $patch$
DECLARE f text; src text;
BEGIN
 SELECT pg_get_functiondef(oid),prosrc INTO f,src FROM pg_proc WHERE oid='public.beagu_2026_edited_read_v1(text[],integer)'::regprocedure;
 IF md5(src)<>'0c9314a0b8ec001230013b1169f68de7' THEN RAISE EXCEPTION 'reader baseline changed'; END IF;
 f:=replace(f,'and p_level=2 and cardinality(p_ids) between 1 and 20','and p_level in (1,2) and cardinality(p_ids) between 1 and 20');
 f:=replace(f,'and d2.access_level=p_level order by d2.decided_at desc,d2.id desc limit 1) and d.decision=''REVOKE'')','and d2.access_level=p_level order by d2.decided_at desc,d2.id desc limit 1) and d.decision=''REVOKE'') and (p_level=2 or not exists(select 1 from beagu_private.beagu_2026_percentile_v13_decisions d where d.id=(select d2.id from beagu_private.beagu_2026_percentile_v13_decisions d2 where d2.school_id=r.school_id and d2.access_level=2 order by d2.decided_at desc,d2.id desc limit 1) and d.decision=''REVOKE''))');
 IF position('and p_level in (1,2) and cardinality(p_ids)' in f)=0 OR position('and (p_level=2 or not exists' in f)=0 THEN RAISE EXCEPTION 'reader patch mismatch'; END IF;
 EXECUTE f;
 SELECT pg_get_functiondef(oid),prosrc INTO f,src FROM pg_proc WHERE oid='public.beagu_school_percentile_rank_v12306(text,text,text,text,text,integer,integer)'::regprocedure;
 IF md5(src)<>'a9f14c53728add33817c374518cf7f1a' THEN RAISE EXCEPTION 'rank baseline changed'; END IF;
 f:=replace(f,'AND $7 IN (1,2) AND ($4 <> ''beagu_percentile_2026'' OR $7=2)','AND $7 IN (1,2)');
 f:=replace(f,'WHERE $4=''beagu_percentile_2026'' AND $7=2 AND e.survey_year=2026','WHERE $4=''beagu_percentile_2026'' AND $7 IN (1,2) AND e.survey_year=2026');
 f:=replace(f,'), latest AS (','    AND ($7=2 OR NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.id=(SELECT d2.id FROM beagu_private.beagu_2026_percentile_v13_decisions d2 WHERE d2.school_id=e.school_id AND d2.access_level=1 ORDER BY d2.decided_at DESC,d2.id DESC LIMIT 1) AND d.decision=''REVOKE''))' || chr(10) || '), latest AS (');
 IF position('AND $7 IN (1,2) AND e.survey_year=2026' in f)=0 OR position('AND ($7=2 OR NOT EXISTS' in f)=0 THEN RAISE EXCEPTION 'rank patch mismatch'; END IF;
 EXECUTE f;
END $patch$;
DO $verify$
DECLARE s text; a jsonb; b jsonb; c jsonb;
BEGIN
 SELECT school_id INTO s FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND release_status='APPROVED' AND source_tab='2026 최종 편집본' ORDER BY school_id LIMIT 1;
 a:=public.beagu_2026_edited_read_v1(ARRAY[s],0);
 b:=public.beagu_2026_edited_read_v1(ARRAY[s],1);
 c:=public.beagu_2026_edited_read_v1(ARRAY[s],2);
 IF a->'schools'<>'{}'::jsonb OR b->'schools'='{}'::jsonb OR b->'schools' IS DISTINCT FROM c->'schools' THEN RAISE EXCEPTION 'tier regression'; END IF;
 IF has_function_privilege('anon','public.beagu_2026_edited_read_v1(text[],integer)','EXECUTE') OR has_function_privilege('authenticated','public.beagu_2026_edited_read_v1(text[],integer)','EXECUTE') THEN RAISE EXCEPTION 'unexpected public grant'; END IF;
END $verify$;
