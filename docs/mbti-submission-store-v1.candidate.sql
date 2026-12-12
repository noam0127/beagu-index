-- DEV-0723 R4 REVIEW ONLY: independent anonymous submission database.
-- Do not run in the live Supabase project or together with the redemption script.
-- The dedicated NOLOGIN group mbti_submission_worker must be provisioned separately.
BEGIN;
DO $guard$ BEGIN
 IF to_regnamespace('mbti_redemption_private') IS NOT NULL THEN
  RAISE EXCEPTION 'submission and redemption stores must not share a database';
 END IF;
END $guard$;
CREATE SCHEMA mbti_submission_private;
REVOKE ALL ON SCHEMA mbti_submission_private FROM PUBLIC;
CREATE TABLE mbti_submission_private.season_gate (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 season integer NOT NULL CHECK (season BETWEEN 2026 AND 2100),
 enabled boolean NOT NULL DEFAULT false
);
CREATE TABLE mbti_submission_private.school_gate (
 season integer NOT NULL CHECK (season BETWEEN 2026 AND 2100),
 school_id text NOT NULL CHECK (school_id ~ '^[A-Z0-9]{7}$'),
 question_version text NOT NULL CHECK (question_version='2026-q14-q17-v1.2'),
 open boolean NOT NULL DEFAULT false,
 valid_until timestamptz NOT NULL,
 PRIMARY KEY(season,school_id,question_version)
);
-- No school, answers, timestamps, identifiers or signature in the replay ledger.
CREATE TABLE mbti_submission_private.spent_admissions (
 season integer NOT NULL CHECK (season BETWEEN 2026 AND 2100),
 nullifier text NOT NULL CHECK (nullifier ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(season,nullifier)
);
-- Only marginal counters. No individual answer tuple is retained.
CREATE TABLE mbti_submission_private.answer_counts (
 season integer NOT NULL CHECK (season BETWEEN 2026 AND 2100),
 school_id text NOT NULL CHECK (school_id ~ '^[A-Z0-9]{7}$'),
 question_version text NOT NULL CHECK (question_version='2026-q14-q17-v1.2'),
 question_index smallint NOT NULL CHECK (question_index BETWEEN 14 AND 17),
 answer_index smallint NOT NULL CHECK (answer_index BETWEEN 0 AND 5),
 n bigint NOT NULL CHECK(n>0),
 PRIMARY KEY(season,school_id,question_version,question_index,answer_index)
);
ALTER TABLE mbti_submission_private.season_gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE mbti_submission_private.school_gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE mbti_submission_private.spent_admissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE mbti_submission_private.answer_counts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA mbti_submission_private FROM PUBLIC;
GRANT USAGE ON SCHEMA mbti_submission_private TO mbti_submission_worker;
GRANT SELECT ON mbti_submission_private.season_gate,mbti_submission_private.school_gate TO mbti_submission_worker;
-- SELECT FOR SHARE requires UPDATE privilege AND the UPDATE policy's USING.
-- WITH CHECK(false) allows locking existing rows but rejects actual modifications.
-- PostgreSQL CREATE POLICY docs, command table SELECT FOR UPDATE/SHARE.
GRANT UPDATE(enabled) ON mbti_submission_private.season_gate TO mbti_submission_worker;
GRANT UPDATE(open) ON mbti_submission_private.school_gate TO mbti_submission_worker;
GRANT SELECT,INSERT ON mbti_submission_private.spent_admissions TO mbti_submission_worker;
GRANT SELECT,INSERT,UPDATE ON mbti_submission_private.answer_counts TO mbti_submission_worker;
CREATE POLICY read_season ON mbti_submission_private.season_gate FOR SELECT TO mbti_submission_worker USING (true);
CREATE POLICY read_school ON mbti_submission_private.school_gate FOR SELECT TO mbti_submission_worker USING (true);
CREATE POLICY lock_season ON mbti_submission_private.season_gate FOR UPDATE TO mbti_submission_worker USING(true) WITH CHECK(false);
CREATE POLICY lock_school ON mbti_submission_private.school_gate FOR UPDATE TO mbti_submission_worker USING(true) WITH CHECK(false);
CREATE POLICY read_spent ON mbti_submission_private.spent_admissions FOR SELECT TO mbti_submission_worker USING (true);
CREATE POLICY insert_spent ON mbti_submission_private.spent_admissions FOR INSERT TO mbti_submission_worker WITH CHECK (true);
CREATE POLICY read_counts ON mbti_submission_private.answer_counts FOR SELECT TO mbti_submission_worker USING (true);
CREATE POLICY insert_counts ON mbti_submission_private.answer_counts FOR INSERT TO mbti_submission_worker WITH CHECK (true);
CREATE POLICY update_counts ON mbti_submission_private.answer_counts FOR UPDATE TO mbti_submission_worker USING (true) WITH CHECK (true);
CREATE FUNCTION mbti_submission_private.commit_aggregate(
 p_season integer,p_school_id text,p_question_version text,p_answers smallint[],p_nullifier text
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE active integer; affected integer; allowed boolean;
BEGIN
 IF p_season IS NULL OR p_season NOT BETWEEN 2026 AND 2100
 OR p_school_id IS NULL OR p_school_id !~ '^[A-Z0-9]{7}$'
 OR p_question_version IS DISTINCT FROM '2026-q14-q17-v1.2'
 OR p_nullifier IS NULL OR p_nullifier !~ '^[a-f0-9]{64}$'
 OR p_answers IS NULL OR array_ndims(p_answers) IS DISTINCT FROM 1
 OR array_lower(p_answers,1) IS DISTINCT FROM 1 OR cardinality(p_answers)<>4
 OR EXISTS (SELECT 1 FROM unnest(p_answers) a(v) WHERE v IS NULL OR v NOT BETWEEN 0 AND 5)
 THEN RETURN 'invalid'; END IF;
 SELECT season INTO active FROM mbti_submission_private.season_gate
 WHERE singleton AND enabled FOR SHARE;
 IF active IS DISTINCT FROM p_season THEN RETURN 'not_open'; END IF;
 SELECT open AND valid_until>clock_timestamp() INTO allowed
 FROM mbti_submission_private.school_gate
 WHERE season=p_season AND school_id=p_school_id AND question_version=p_question_version
 FOR SHARE;
 IF allowed IS DISTINCT FROM true THEN RETURN 'not_open'; END IF;
 INSERT INTO mbti_submission_private.spent_admissions(season,nullifier)
 VALUES(p_season,p_nullifier) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RETURN 'used'; END IF;
 INSERT INTO mbti_submission_private.answer_counts AS c
 (season,school_id,question_version,question_index,answer_index,n)
 SELECT p_season,p_school_id,p_question_version,(a.i+13)::smallint,a.v,1
 FROM unnest(p_answers) WITH ORDINALITY AS a(v,i) ORDER BY a.i
 ON CONFLICT(season,school_id,question_version,question_index,answer_index)
 DO UPDATE SET n=c.n+1;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>4 THEN RAISE EXCEPTION 'aggregate commit invariant'; END IF;
 RETURN 'accepted';
END $fn$;
REVOKE ALL ON FUNCTION mbti_submission_private.commit_aggregate(integer,text,text,smallint[],text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION mbti_submission_private.commit_aggregate(integer,text,text,smallint[],text) TO mbti_submission_worker;
COMMIT;
