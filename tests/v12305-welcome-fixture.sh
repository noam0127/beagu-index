#!/usr/bin/env bash
# Reuse the existing school-data CI PostgreSQL container. No additional container.
set -euo pipefail
container=${1:?existing fixture container required}
[[ "$container" =~ ^master-fixture-[0-9]+$ ]]
[[ "$(docker inspect --format '{{.Config.Image}}' "$container")" == postgres:16 ]]
db=welcome_fixture_v12305
docker exec "$container" createdb -h /var/run/postgresql -U postgres "$db"
p(){ docker exec -i "$container" psql -X -qAt -v ON_ERROR_STOP=1 -h /var/run/postgresql -U postgres -d "$db" "$@"; }
p <<'SQL'
create schema beagu_private;
create table public.beagu_level_sessions(token_sha256 text primary key,access_level integer,identity_campaign text,identity_visitor_id uuid,expires_at timestamptz);
create function public.beagu_has_earned_challenge_visitor(p_visitor uuid) returns boolean language sql stable as $$select p_visitor <> '00000000-0000-4000-8000-000000000004'::uuid$$;
grant select on public.beagu_level_sessions to service_role;
insert into public.beagu_level_sessions values
(repeat('a',64),2,'2026','00000000-0000-4000-8000-000000000001',now()+interval '1 hour'),
(repeat('b',64),2,'2026','00000000-0000-4000-8000-000000000001',now()+interval '1 hour'),
(repeat('c',64),2,'2026','00000000-0000-4000-8000-000000000002',now()+interval '1 hour'),
(repeat('d',64),1,'2026','00000000-0000-4000-8000-000000000003',now()+interval '1 hour'),
(repeat('e',64),2,'2026','00000000-0000-4000-8000-000000000004',now()+interval '1 hour'),
(repeat('f',64),2,'2026','00000000-0000-4000-8000-000000000005',now()-interval '1 hour'),
(repeat('0',64),2,null,null,now()+interval '1 hour');
SQL
p < sql/review-only-v12305-level2-welcome.sql
root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
claim(){ p -c "set role service_role; select public.beagu_claim_level2_welcome_v1(repeat('$1',64));"; }
# Independent connections compete for the same stable earned identity.
# One transaction holds the unique-key lock while the other attempts the insert.
p -c "begin; set role service_role; select public.beagu_claim_level2_welcome_v1(repeat('a',64)); select pg_sleep(0.25); commit;" > "$root/a" & pa=$!
claim b > "$root/b" & pb=$!
wait "$pa"; wait "$pb"
[[ $(grep -hE '^[tf]$' "$root/a" "$root/b" | sort | paste -sd, -) == 'f,t' ]]
[[ $(claim a) == f && $(claim b) == f ]]
[[ $(claim c) == t && $(claim c) == f ]]
for token in d e f 0 9; do [[ $(claim "$token") == f ]]; done
[[ $(p -c 'select count(*) from beagu_private.level2_welcome_once_v1') == 2 ]]
for role in anon authenticated; do
 [[ $(p -c "select has_function_privilege('$role','public.beagu_claim_level2_welcome_v1(text)','execute')") == f ]]
 [[ $(p -c "select has_table_privilege('$role','beagu_private.level2_welcome_once_v1','select,insert,update,delete')") == f ]]
done
[[ $(p -c "select relrowsecurity from pg_class where oid='beagu_private.level2_welcome_once_v1'::regclass") == t ]]
echo 'PASS v1.23.05 real isolated PostgreSQL simultaneous one-time claims, invalid/expired/revoked/shared sessions and role restrictions'

# v1.28.01: reuse the SAME geography fixture database and container.
# No extra container, database, or dependency. All synthetic mutations roll back.
if [[ -f tests/v12801-mbti-review-fixture.sql ]]; then
  cat tests/v12801-mbti-review-fixture.sql \
      scripts/mbti-aggregate-review-publisher-v12801.candidate.sql \
      scripts/mbti-aggregate-reader-v12801.candidate.sql \
      tests/v12801-mbti-review-assertions.sql |
    docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -h /var/run/postgresql -U postgres -d postgres
fi

# DEV-0612: same disposable PostgreSQL container, distinct synthetic database.
discovery_db=discovery_fixture_v1
docker exec "$container" createdb -h /var/run/postgresql -U postgres "$discovery_db"
cat tests/school-discovery-fixture.sql docs/school-discovery-v1-candidate.sql tests/school-discovery-assertions.sql | docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -h /var/run/postgresql -U postgres -d "$discovery_db"
