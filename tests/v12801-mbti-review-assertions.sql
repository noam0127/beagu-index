-- Execute candidate functions in the same isolated SQL transaction.
REVOKE ALL ON FUNCTION public.beagu_2026_edited_mbti_read_r6e(text,text[]),public.beagu_2026_edited_publish_mbti_r6f(uuid,uuid,jsonb,jsonb,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_2026_edited_mbti_read_r6e(text,text[]),public.beagu_2026_edited_publish_mbti_r6f(uuid,uuid,jsonb,jsonb,jsonb,jsonb) TO service_role;
DO $test$
DECLARE actor uuid:='11111111-1111-1111-1111-111111111111'; sess uuid:='22222222-2222-2222-2222-222222222222'; r jsonb; req jsonb;
base jsonb:='{"action":"mbti_aggregate_review_v12801","edition":"2026:1001:30"}'; approval jsonb; original jsonb;
BEGIN
 IF public.beagu_2026_edited_mbti_read_r6e(repeat('a',64),'{}') IS DISTINCT FROM '{"status":"blocked"}'::jsonb THEN RAISE EXCEPTION 'pending aggregate'; END IF;
 IF public.beagu_2026_edited_mbti_read_r6e(repeat('b',64),'{}') IS NOT NULL OR public.beagu_2026_edited_mbti_read_r6e(repeat('c',64),'{}') IS NOT NULL OR public.beagu_2026_edited_mbti_read_r6e(repeat('d',64),'{}') IS NOT NULL THEN RAISE EXCEPTION 'session gate'; END IF;
 r:=public.beagu_2026_edited_publish_mbti_r6f(actor,sess,null,null,null,base||'{"operation":"inspect"}');
 IF r->>'decision' IS DISTINCT FROM 'PENDING' OR r->'revision' IS DISTINCT FROM '0'::jsonb THEN RAISE EXCEPTION 'inspect'; END IF;
 approval:=base||jsonb_build_object('operation','approve','expectedRevision',0,'expectedDigest',r->>'contentDigest','reason','synthetic fixture only','consentReviewed',true,'smallCellReviewed',true,'differencingReviewed',true,'allowedTypes','{"ISFP":{"satisfaction":true,"retention":false,"features":[{"questionId":"Q01","row":-1,"choice":"그렇다"}]}}'::jsonb);
 BEGIN PERFORM public.beagu_2026_edited_publish_mbti_r6f(actor,'33333333-3333-3333-3333-333333333333',null,null,null,approval); RAISE EXCEPTION 'unexpected MFA success'; EXCEPTION WHEN others THEN IF SQLERRM='unexpected MFA success' THEN RAISE; END IF; END;
 r:=public.beagu_2026_edited_publish_mbti_r6f(actor,sess,null,null,null,approval);
 IF r->>'decision' IS DISTINCT FROM 'APPROVED' OR r->'publicationEnabled' IS DISTINCT FROM 'false'::jsonb THEN RAISE EXCEPTION 'review record'; END IF;
 r:=public.beagu_2026_edited_mbti_read_r6e(repeat('a',64),'{}');
 IF r->>'status' IS DISTINCT FROM 'ready' OR r#>'{types,ISFP,satisfaction,mean}' IS DISTINCT FROM '4'::jsonb OR r#>'{types,ISFP,retention}' IS DISTINCT FROM 'null'::jsonb OR r#>>'{types,ISFP,features,0,choice}' IS DISTINCT FROM '그렇다' OR r ? 'scope' OR r ? 'payload' OR r::text LIKE '%X000001%' THEN RAISE EXCEPTION 'safe projection'; END IF;
 BEGIN PERFORM public.beagu_2026_edited_publish_mbti_r6f(actor,sess,null,null,null,approval); RAISE EXCEPTION 'unexpected stale revision success'; EXCEPTION WHEN others THEN IF SQLERRM='unexpected stale revision success' THEN RAISE; END IF; END;
 SELECT payload INTO original FROM beagu_private.beagu_2026_edition_mbti_r6e WHERE edition_start=1001;
 UPDATE beagu_private.beagu_2026_edition_mbti_r6e SET payload=jsonb_set(payload,'{privateAggregate,aggregates,ISFP,metrics,Q49_1,mean}','5') WHERE edition_start=1001;
 IF public.beagu_2026_edited_mbti_read_r6e(repeat('a',64),'{}')->>'status' IS DISTINCT FROM 'blocked' THEN RAISE EXCEPTION 'changed digest'; END IF;
 UPDATE beagu_private.beagu_2026_edition_mbti_r6e SET payload=original WHERE edition_start=1001;
 INSERT INTO beagu_private.beagu_2026_civic_publication_hold(school_id,active) VALUES('X000001',true);
 IF public.beagu_2026_edited_mbti_read_r6e(repeat('a',64),'{}')->>'status' IS DISTINCT FROM 'blocked' THEN RAISE EXCEPTION 'hold'; END IF;
 DELETE FROM beagu_private.beagu_2026_civic_publication_hold WHERE school_id='X000001';
 INSERT INTO beagu_private.beagu_2026_percentile_v13_decisions(id,school_id,access_level,decision,decided_at) VALUES(99999,'X000001',2,'REVOKE',now());
 IF public.beagu_2026_edited_mbti_read_r6e(repeat('a',64),'{}')->>'status' IS DISTINCT FROM 'blocked' THEN RAISE EXCEPTION 'school withdrawal'; END IF;
 DELETE FROM beagu_private.beagu_2026_percentile_v13_decisions WHERE id=99999;
 UPDATE public.beagu_edited_school_rows SET release_status='REJECTED' WHERE survey_year=2026 AND source_row=1001;
 IF public.beagu_2026_edited_mbti_read_r6e(repeat('a',64),'{}')->>'status' IS DISTINCT FROM 'blocked' THEN RAISE EXCEPTION 'changed edition'; END IF;
 UPDATE public.beagu_edited_school_rows SET release_status='APPROVED' WHERE survey_year=2026 AND source_row=1001;
 r:=public.beagu_2026_edited_publish_mbti_r6f(actor,sess,null,null,null,base||'{"operation":"revoke","expectedRevision":1,"reason":"synthetic withdrawal only"}');
 IF r->>'decision' IS DISTINCT FROM 'REVOKED' OR public.beagu_2026_edited_mbti_read_r6e(repeat('a',64),'{}')->>'status' IS DISTINCT FROM 'blocked' THEN RAISE EXCEPTION 'aggregate revoke'; END IF;
 r:=public.beagu_2026_edited_mbti_read_r6e(repeat('b',64),ARRAY['X000001']);
 IF r#>>'{values,X000001,type}' IS DISTINCT FROM 'ISFP' OR r#>'{values,X000001,axes}' IS NOT NULL THEN RAISE EXCEPTION 'school batch regression'; END IF;
 IF has_function_privilege('anon','public.beagu_2026_edited_mbti_read_r6e(text,text[])','EXECUTE') OR has_function_privilege('authenticated','public.beagu_2026_edited_publish_mbti_r6f(uuid,uuid,jsonb,jsonb,jsonb,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'fixture ACL'; END IF;
END $test$;
ROLLBACK;
\echo PASS R13 isolated MBTI approval, projection, scope, digest, withdrawal, MFA and batch contract
