-- DEV-0723 R4 REVIEW ONLY: distinct anonymous MBTI capability database.
-- Do not run in the live Supabase project or in the submission database.
BEGIN;
DO $guard$ BEGIN
 IF to_regnamespace('mbti_submission_private') IS NOT NULL THEN
  RAISE EXCEPTION 'submission and redemption stores must not share a database';
 END IF;
END $guard$;
CREATE SCHEMA mbti_redemption_private;
REVOKE ALL ON SCHEMA mbti_redemption_private FROM PUBLIC;
CREATE TABLE mbti_redemption_private.season_gate(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 season integer NOT NULL CHECK(season BETWEEN 2026 AND 2100),
 enabled boolean NOT NULL DEFAULT false
);
CREATE TABLE mbti_redemption_private.spent_proofs(
 season integer NOT NULL CHECK(season BETWEEN 2026 AND 2100),
 nullifier text NOT NULL CHECK(nullifier ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(season,nullifier)
);
CREATE TABLE mbti_redemption_private.capabilities(
 season integer NOT NULL CHECK(season BETWEEN 2026 AND 2100),
 digest text NOT NULL CHECK(digest ~ '^[a-f0-9]{64}$'),
 scope text NOT NULL CHECK(scope='mbti:explore'),
 revoked boolean NOT NULL DEFAULT false,
 PRIMARY KEY(season,digest)
);
ALTER TABLE mbti_redemption_private.season_gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE mbti_redemption_private.spent_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE mbti_redemption_private.capabilities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA mbti_redemption_private FROM PUBLIC;
GRANT USAGE ON SCHEMA mbti_redemption_private TO mbti_redemption_worker;
GRANT SELECT ON mbti_redemption_private.season_gate TO mbti_redemption_worker;
GRANT UPDATE(enabled) ON mbti_redemption_private.season_gate TO mbti_redemption_worker;
GRANT SELECT,INSERT ON mbti_redemption_private.spent_proofs,mbti_redemption_private.capabilities TO mbti_redemption_worker;
CREATE POLICY read_season ON mbti_redemption_private.season_gate FOR SELECT TO mbti_redemption_worker USING(true);
CREATE POLICY lock_season ON mbti_redemption_private.season_gate FOR UPDATE TO mbti_redemption_worker USING(true) WITH CHECK(false);
CREATE POLICY read_proofs ON mbti_redemption_private.spent_proofs FOR SELECT TO mbti_redemption_worker USING(true);
CREATE POLICY insert_proofs ON mbti_redemption_private.spent_proofs FOR INSERT TO mbti_redemption_worker WITH CHECK(true);
CREATE POLICY read_caps ON mbti_redemption_private.capabilities FOR SELECT TO mbti_redemption_worker USING(true);
CREATE POLICY insert_caps ON mbti_redemption_private.capabilities FOR INSERT TO mbti_redemption_worker WITH CHECK(scope='mbti:explore' AND NOT revoked);
CREATE FUNCTION mbti_redemption_private.commit_redemption(
 p_season integer,p_proof_nullifier text,p_digest text,p_scope text
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $fn$
DECLARE active integer; affected integer;
BEGIN
 IF p_season IS NULL OR p_season NOT BETWEEN 2026 AND 2100
 OR p_proof_nullifier IS NULL OR p_proof_nullifier !~ '^[a-f0-9]{64}$'
 OR p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$'
 OR p_digest=p_proof_nullifier OR p_scope IS DISTINCT FROM 'mbti:explore'
 THEN RETURN 'invalid'; END IF;
 SELECT season INTO active FROM mbti_redemption_private.season_gate WHERE singleton AND enabled FOR SHARE;
 IF active IS DISTINCT FROM p_season THEN RETURN 'not_open'; END IF;
 INSERT INTO mbti_redemption_private.spent_proofs(season,nullifier)
 VALUES(p_season,p_proof_nullifier) ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RETURN 'used'; END IF;
 -- Digest collision raises and rolls back the proof consumption. Never upsert.
 INSERT INTO mbti_redemption_private.capabilities(season,digest,scope)
 VALUES(p_season,p_digest,p_scope);
 RETURN 'accepted';
END $fn$;
CREATE FUNCTION mbti_redemption_private.check_capability(p_season integer,p_digest text,p_scope text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $fn$
 SELECT coalesce(p_scope='mbti:explore' AND p_digest ~ '^[a-f0-9]{64}$' AND EXISTS(
 SELECT 1 FROM mbti_redemption_private.season_gate s
 JOIN mbti_redemption_private.capabilities c ON c.season=s.season
 WHERE s.singleton AND s.enabled AND s.season=p_season AND c.digest=p_digest
 AND c.scope='mbti:explore' AND NOT c.revoked),false)
$fn$;
REVOKE ALL ON FUNCTION mbti_redemption_private.commit_redemption(integer,text,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION mbti_redemption_private.check_capability(integer,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION mbti_redemption_private.commit_redemption(integer,text,text,text) TO mbti_redemption_worker;
GRANT EXECUTE ON FUNCTION mbti_redemption_private.check_capability(integer,text,text) TO mbti_redemption_worker;
COMMIT;
