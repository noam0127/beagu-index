#!/usr/bin/env bash
# DEV-0723 R6: synthetic SQL verification in existing code-only CI.
# Not a deployment script. No external DB connection or project credentials.
set -euo pipefail
container="$1"
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_EVENT_NAME" == pull_request ]]
[[ "$container" == "beagu-release-db-$GITHUB_RUN_ID" ]]
[[ "$(docker inspect --format '{{.Config.Image}}' "$container")" == 'postgres:16' ]]
[[ "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$container")" != host ]]
[[ "$(docker inspect --format '{{.HostConfig.Privileged}}' "$container")" == false ]]
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
sub=mbti_fixture_submit_ci
red=mbti_fixture_redeem_ci
# Local Unix socket in existing disposable container only.
pg(){ local database="$1"; shift; docker exec -i "$container" psql -X -q -At -v ON_ERROR_STOP=1 -U postgres -d "$database" "$@"; }
docker exec "$container" createdb -U postgres "$sub"
docker exec "$container" createdb -U postgres "$red"
pg postgres <<'SQL'
CREATE ROLE mbti_submission_worker NOLOGIN;
CREATE ROLE mbti_redemption_worker NOLOGIN;
REVOKE CONNECT ON DATABASE mbti_fixture_submit_ci FROM PUBLIC;
REVOKE CONNECT ON DATABASE mbti_fixture_redeem_ci FROM PUBLIC;
GRANT CONNECT ON DATABASE mbti_fixture_submit_ci TO mbti_submission_worker;
GRANT CONNECT ON DATABASE mbti_fixture_redeem_ci TO mbti_redemption_worker;
DO $$ BEGIN
 IF has_database_privilege('mbti_submission_worker','mbti_fixture_redeem_ci','CONNECT')
 OR has_database_privilege('mbti_redemption_worker','mbti_fixture_submit_ci','CONNECT')
 THEN RAISE EXCEPTION 'cross-database role grant'; END IF;
END $$;
SQL
docker exec "$container" mkdir -p /tmp/mbti-ci/docs /tmp/mbti-ci/tests
for f in submission redemption; do
 docker cp "docs/mbti-$f-store-v1.candidate.sql" "$container:/tmp/mbti-ci/docs/"
 docker cp "tests/mbti-$f-store-v1.fixture.sql" "$container:/tmp/mbti-ci/tests/"
done
pg "$sub" -f /tmp/mbti-ci/tests/mbti-submission-store-v1.fixture.sql
pg "$red" -f /tmp/mbti-ci/tests/mbti-redemption-store-v1.fixture.sql
# Each invocation is a separate session. Use only synthetic constants.
pids=""
for i in 1 2 3 4 5 6; do
 pg "$sub" -c "SET ROLE mbti_submission_worker; SELECT mbti_submission_private.commit_aggregate(2026,'1000000','2026-q14-q17-v1.2',ARRAY[0,1,2,5]::smallint[],repeat('f',64));" >"$tmp/sub-duplicate-$i" &
 pids="$pids $!"
done
for pid in $pids; do wait "$pid"; done
awk '$0=="accepted"{a++} $0=="used"{u++} END{if(a!=1||u!=5)exit 1}' "$tmp"/sub-duplicate-*
pids=""
for i in 1 2 3 4 5 6; do
 pg "$sub" -c "SET ROLE mbti_submission_worker; SELECT mbti_submission_private.commit_aggregate(2026,'1000000','2026-q14-q17-v1.2',ARRAY[0,1,2,5]::smallint[],lpad(to_hex(100+$i),64,'0'));" >"$tmp/sub-distinct-$i" &
 pids="$pids $!"
done
for pid in $pids; do wait "$pid"; done
awk '$0=="accepted"{a++} END{if(a!=6)exit 1}' "$tmp"/sub-distinct-*
pg "$sub" <<'SQL'
DO $$ BEGIN
 IF (SELECT count(*) FROM mbti_submission_private.spent_admissions)<>8
 OR (SELECT sum(n) FROM mbti_submission_private.answer_counts)<>32
 OR (SELECT count(*) FROM (SELECT question_index FROM mbti_submission_private.answer_counts GROUP BY question_index HAVING sum(n)=8) q)<>4
 THEN RAISE EXCEPTION 'concurrent counts lost or duplicated'; END IF;
 IF has_schema_privilege('mbti_redemption_worker','mbti_submission_private','USAGE')
 OR has_schema_privilege('anon','mbti_submission_private','USAGE')
 OR has_schema_privilege('authenticated','mbti_submission_private','USAGE')
 THEN RAISE EXCEPTION 'submission schema exposed'; END IF;
END $$;
UPDATE mbti_submission_private.school_gate SET open=false WHERE school_id='1000000';
SET ROLE mbti_submission_worker;
DO $$ BEGIN
 IF mbti_submission_private.commit_aggregate(2026,'1000000','2026-q14-q17-v1.2',ARRAY[0,1,2,5]::smallint[],repeat('b',64)) IS DISTINCT FROM 'not_open'
 THEN RAISE EXCEPTION 'closed school accepted'; END IF;
END $$;
RESET ROLE;
SQL
pids=""
for i in 1 2 3 4 5 6; do
 pg "$red" -c "SET ROLE mbti_redemption_worker; SELECT mbti_redemption_private.commit_redemption(2026,repeat('f',64),lpad(to_hex(200+$i),64,'0'),'mbti:explore');" >"$tmp/redeem-duplicate-$i" &
 pids="$pids $!"
done
for pid in $pids; do wait "$pid"; done
awk '$0=="accepted"{a++} $0=="used"{u++} END{if(a!=1||u!=5)exit 1}' "$tmp"/redeem-duplicate-*
pg "$red" <<'SQL'
DO $$ BEGIN
 IF (SELECT count(*) FROM mbti_redemption_private.spent_proofs)<>3
 OR (SELECT count(*) FROM mbti_redemption_private.capabilities)<>3
 THEN RAISE EXCEPTION 'concurrent redemption duplicate'; END IF;
 IF has_schema_privilege('mbti_submission_worker','mbti_redemption_private','USAGE')
 OR has_schema_privilege('anon','mbti_redemption_private','USAGE')
 OR has_schema_privilege('authenticated','mbti_redemption_private','USAGE')
 THEN RAISE EXCEPTION 'redemption schema exposed'; END IF;
END $$;
UPDATE mbti_redemption_private.season_gate SET enabled=false;
SET ROLE mbti_redemption_worker;
DO $$ BEGIN
 IF mbti_redemption_private.check_capability(2026,repeat('e',64),'mbti:explore') IS DISTINCT FROM false
 THEN RAISE EXCEPTION 'disabled season allowed'; END IF;
 IF mbti_redemption_private.commit_redemption(2026,repeat('c',64),repeat('9',64),'mbti:explore') IS DISTINCT FROM 'not_open'
 THEN RAISE EXCEPTION 'disabled season accepted proof'; END IF;
END $$;
RESET ROLE;
SQL
echo 'PASS MBTI SQL: sequential fixtures, six-way duplicate submissions/redemptions, six distinct concurrent increments, schema/role boundaries, gate close and season disable'
