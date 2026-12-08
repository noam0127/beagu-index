DO $test$
DECLARE c jsonb; m jsonb; f jsonb; d date:=(now() AT TIME ZONE 'Asia/Seoul')::date; role_name text; fn text;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
  FOREACH fn IN ARRAY ARRAY['public.beagu_discovery_current_v1(text,text)','public.beagu_discovery_mbti_candidates_v1(text,text)','public.beagu_discovery_today_v1()'] LOOP
   IF has_function_privilege(role_name,fn,'EXECUTE') OR NOT has_function_privilege('service_role',fn,'EXECUTE') THEN RAISE EXCEPTION 'role % %',role_name,fn; END IF;
  END LOOP;
 END LOOP;
 IF public.beagu_discovery_current_v1(repeat('b',64),'1000000') IS NOT NULL OR public.beagu_discovery_current_v1(repeat('c',64),'1000000') IS NOT NULL OR public.beagu_discovery_current_v1(repeat('d',64),'1000000') IS NOT NULL OR public.beagu_discovery_current_v1('bad','1000000') IS NOT NULL THEN RAISE EXCEPTION 'auth gate'; END IF;
 IF public.beagu_discovery_mbti_candidates_v1(repeat('b',64),'1000000') IS NOT NULL THEN RAISE EXCEPTION 'MBTI gate'; END IF;
 c:=public.beagu_discovery_current_v1(repeat('a',64),'1000000');
 IF c->>'status' IS DISTINCT FROM 'ready' OR c->>'target' IS DISTINCT FROM '50' OR jsonb_array_length(c->'matches') IS DISTINCT FROM 5 OR c->'matches'->0->>'schoolId' IS DISTINCT FROM '1000003' THEN RAISE EXCEPTION 'current ranking %',c; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(c->'matches') x WHERE x->>'schoolId' IN ('1000000','1000001','1000002','1000011')) THEN RAISE EXCEPTION 'current disclosure'; END IF;
 IF public.beagu_discovery_current_v1(repeat('a',64),'1000001')->>'status' IS DISTINCT FROM 'source_unavailable' THEN RAISE EXCEPTION 'held anchor'; END IF;
 m:=public.beagu_discovery_mbti_candidates_v1(repeat('a',64),'1000000');
 IF m->>'status' IS DISTINCT FROM 'ready' OR m->>'edition' IS DISTINCT FROM '2026:1:12' OR jsonb_array_length(m->'ids') IS DISTINCT FROM 7 OR (m->'ids') ?| ARRAY['1000000','1000001','1000002','1000009','1000011'] THEN RAISE EXCEPTION 'MBTI candidates %',m; END IF;
 f:=public.beagu_discovery_today_v1();IF jsonb_array_length(f->'rows') IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'empty feed'; END IF;
 INSERT INTO beagu_private.school_view_daily SELECT '1000003','t'||i,d FROM generate_series(1,5) i;
 INSERT INTO beagu_private.school_view_daily SELECT '1000004','p'||i,d-1 FROM generate_series(1,6) i;
 INSERT INTO beagu_private.school_view_daily SELECT '1000007','p'||i,d-7 FROM generate_series(1,5) i;
 INSERT INTO beagu_private.school_view_daily SELECT '1000008','dup',d-1 FROM generate_series(1,10) i;
 INSERT INTO beagu_private.school_view_daily SELECT '1000011','p'||i,d-1 FROM generate_series(1,10) i;
 INSERT INTO beagu_private.school_view_daily SELECT '1000010','old'||i,d-8 FROM generate_series(1,10) i;
 f:=public.beagu_discovery_today_v1();IF f->>'window' IS DISTINCT FROM 'previous7' OR f->>'asOf' IS DISTINCT FROM d::text OR jsonb_array_length(f->'rows') IS DISTINCT FROM 2 OR EXISTS(SELECT 1 FROM jsonb_array_elements(f->'rows') x WHERE x->>'school_id' NOT IN ('1000004','1000007') OR (SELECT count(*) FROM jsonb_object_keys(x))<>3) THEN RAISE EXCEPTION 'previous7 isolation %',f; END IF;
 INSERT INTO beagu_private.school_view_daily SELECT s.school_id,'t'||i,d FROM public.schools s CROSS JOIN generate_series(1,5) i WHERE s.school_id IN ('1000000','1000001','1000005','1000006');
 f:=public.beagu_discovery_today_v1();IF f->>'window' IS DISTINCT FROM 'today' OR jsonb_array_length(f->'rows') IS DISTINCT FROM 5 OR f->'rows'->0->>'region'=f->'rows'->1->>'region' THEN RAISE EXCEPTION 'today diversity %',f; END IF;
 INSERT INTO public.beagu_edited_school_rows SELECT * FROM public.beagu_edited_school_rows WHERE school_id='1000003';
 IF public.beagu_discovery_current_v1(repeat('a',64),'1000000')->>'status' IS DISTINCT FROM 'source_unavailable' THEN RAISE EXCEPTION 'duplicate source'; END IF;
END $test$;
SELECT 'PASS isolated discovery SQL fixtures; synthetic reader only';

-- Execute the actual SECURITY DEFINER routines with the service role,
-- not just with a superuser checking ACL metadata.
SET ROLE service_role;
DO $role$
BEGIN
 IF public.beagu_discovery_current_v1(repeat('b',64),'1000000') IS NOT NULL THEN RAISE EXCEPTION 'service role Lv1 gate'; END IF;
 IF public.beagu_discovery_today_v1()->>'status' IS DISTINCT FROM 'ready' THEN RAISE EXCEPTION 'service role feed'; END IF;
 IF public.beagu_discovery_mbti_candidates_v1(repeat('c',64),'1000000') IS NOT NULL THEN RAISE EXCEPTION 'expired MBTI gate'; END IF;
END $role$;
RESET ROLE;
-- Direct calls from lower DB roles must fail even with a known valid token.
SET ROLE anon;
DO $deny$
BEGIN
 BEGIN PERFORM public.beagu_discovery_current_v1(repeat('a',64),'1000000'); RAISE EXCEPTION 'anonymous execution succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.beagu_discovery_today_v1(); RAISE EXCEPTION 'anonymous feed execution succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $deny$;
RESET ROLE;
SET ROLE authenticated;
DO $deny$
BEGIN
 BEGIN PERFORM public.beagu_discovery_mbti_candidates_v1(repeat('a',64),'1000000'); RAISE EXCEPTION 'authenticated execution succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $deny$;
RESET ROLE;
SELECT 'PASS actual synthetic service role execution and direct lower-role denial';
