\set ON_ERROR_STOP on
-- Run only in an explicitly disposable database with a pre-provisioned test worker.
DO $guard$ BEGIN
 IF current_database() !~ '^mbti_fixture_submit_[a-z0-9_]+$'
 OR to_regnamespace('mbti_submission_private') IS NOT NULL THEN
  RAISE EXCEPTION 'requires fresh disposable submission fixture';
 END IF;
END $guard$;
\ir ../docs/mbti-submission-store-v1.candidate.sql
INSERT INTO mbti_submission_private.season_gate(season,enabled) VALUES(2026,true);
INSERT INTO mbti_submission_private.school_gate(season,school_id,question_version,open,valid_until) VALUES
 (2026,'1000000','2026-q14-q17-v1.2',true,clock_timestamp()+interval '1 hour'),
 (2026,'1000001','2026-q14-q17-v1.2',false,clock_timestamp()+interval '1 hour'),
 (2026,'1000002','2026-q14-q17-v1.2',true,clock_timestamp()-interval '1 hour');
SET ROLE mbti_submission_worker;
DO $test$ DECLARE n integer; a text;
BEGIN
 a:=mbti_submission_private.commit_aggregate(2026,'1000000','2026-q14-q17-v1.2',ARRAY[0,1,2,5]::smallint[],repeat('a',64));
 IF a IS DISTINCT FROM 'accepted' THEN RAISE EXCEPTION 'expected accepted, got %',a; END IF;
 IF mbti_submission_private.commit_aggregate(2026,'1000000','2026-q14-q17-v1.2',ARRAY[4,4,4,4]::smallint[],repeat('a',64)) IS DISTINCT FROM 'used' THEN RAISE EXCEPTION 'duplicate accepted'; END IF;
 IF mbti_submission_private.commit_aggregate(2026,'1000001','2026-q14-q17-v1.2',ARRAY[0,1,2,5]::smallint[],repeat('b',64)) IS DISTINCT FROM 'not_open' THEN RAISE EXCEPTION 'closed gate accepted'; END IF;
 IF mbti_submission_private.commit_aggregate(2026,'1000002','2026-q14-q17-v1.2',ARRAY[0,1,2,5]::smallint[],repeat('b',64)) IS DISTINCT FROM 'not_open' THEN RAISE EXCEPTION 'expired gate accepted'; END IF;
 IF mbti_submission_private.commit_aggregate(2026,'1000000','2026-q14-q17-v1.2',ARRAY[0,1,NULL,5]::smallint[],repeat('b',64)) IS DISTINCT FROM 'invalid' THEN RAISE EXCEPTION 'invalid answer accepted'; END IF;
 IF (SELECT count(*) FROM mbti_submission_private.spent_admissions)<>1 OR (SELECT sum(n) FROM mbti_submission_private.answer_counts)<>4 THEN RAISE EXCEPTION 'replay/counter mismatch'; END IF;
 BEGIN
  UPDATE mbti_submission_private.school_gate SET open=true WHERE school_id='1000001';
  RAISE EXCEPTION 'worker could modify gate';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  UPDATE mbti_submission_private.season_gate SET enabled=false;
  RAISE EXCEPTION 'worker could modify season';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $test$;
RESET ROLE;
SELECT 'submission fixture PASS (sequential; concurrency test still required)' AS result;
