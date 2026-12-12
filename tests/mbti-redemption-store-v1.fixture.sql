\set ON_ERROR_STOP on
DO $guard$ BEGIN
 IF current_database() !~ '^mbti_fixture_redeem_[a-z0-9_]+$'
 OR to_regnamespace('mbti_redemption_private') IS NOT NULL THEN
  RAISE EXCEPTION 'requires fresh disposable redemption fixture';
 END IF;
END $guard$;
\ir ../docs/mbti-redemption-store-v1.candidate.sql
INSERT INTO mbti_redemption_private.season_gate(season,enabled) VALUES(2026,true);
SET ROLE mbti_redemption_worker;
DO $test$ BEGIN
 IF mbti_redemption_private.commit_redemption(2026,repeat('a',64),repeat('b',64),'mbti:explore') IS DISTINCT FROM 'accepted' THEN RAISE EXCEPTION 'expected accepted'; END IF;
 IF mbti_redemption_private.commit_redemption(2026,repeat('a',64),repeat('c',64),'mbti:explore') IS DISTINCT FROM 'used' THEN RAISE EXCEPTION 'proof replay'; END IF;
 IF mbti_redemption_private.check_capability(2026,repeat('b',64),'mbti:explore') IS DISTINCT FROM true THEN RAISE EXCEPTION 'capability denied'; END IF;
 IF mbti_redemption_private.check_capability(2026,repeat('b',64),'lv2') IS DISTINCT FROM false OR mbti_redemption_private.check_capability(2027,repeat('b',64),'mbti:explore') IS DISTINCT FROM false THEN RAISE EXCEPTION 'scope or season bypass'; END IF;
 BEGIN
  PERFORM mbti_redemption_private.commit_redemption(2026,repeat('d',64),repeat('b',64),'mbti:explore');
  RAISE EXCEPTION 'digest collision accepted';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM mbti_redemption_private.spent_proofs WHERE nullifier=repeat('d',64)) THEN RAISE EXCEPTION 'collision consumed proof'; END IF;
 IF mbti_redemption_private.commit_redemption(2026,repeat('d',64),repeat('e',64),'mbti:explore') IS DISTINCT FROM 'accepted' THEN RAISE EXCEPTION 'rollback failed'; END IF;
 BEGIN
  UPDATE mbti_redemption_private.season_gate SET enabled=false;
  RAISE EXCEPTION 'worker could modify season';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $test$;
RESET ROLE;
UPDATE mbti_redemption_private.capabilities SET revoked=true WHERE digest=repeat('b',64);
SET ROLE mbti_redemption_worker;
DO $test$ BEGIN
 IF mbti_redemption_private.check_capability(2026,repeat('b',64),'mbti:explore') IS DISTINCT FROM false THEN RAISE EXCEPTION 'revoked capability accepted'; END IF;
END $test$;
RESET ROLE;
SELECT 'redemption fixture PASS (sequential; concurrency test still required)' AS result;
