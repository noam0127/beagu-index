#!/usr/bin/env bash
# DEV-0591: local, synthetic PostgreSQL contract and lock test only.
# Never target an existing DB. Creates a private Unix-socket cluster, then removes it.
# Requires PostgreSQL initdb/pg_ctl/psql on PATH, and a non-root OS account.
# Does not validate real dependency bodies, writer CAS, Edge, or Forms.
set -euo pipefail
for bin in initdb pg_ctl psql; do command -v "$bin" >/dev/null || { echo "SKIP: missing $bin" >&2; exit 77; }; done
if [[ "$(id -u)" == 0 ]]; then echo 'SKIP: initdb requires a non-root user' >&2; exit 77; fi
repo="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d /tmp/beagu-dev0591.XXXXXXXX)"
chmod 700 "$work"
cleanup() {
  pg_ctl -D "$work/data" -m immediate -w stop >/dev/null 2>&1 || :
  rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
# Explicitly clear libpq connection/environment overrides.
localenv() { env -i PATH="$PATH" HOME="$work" LC_ALL=C "$@"; }
localenv initdb -D "$work/data" -U test_owner -A trust --no-locale >/dev/null
localenv pg_ctl -D "$work/data" -l "$work/server.log" -o "-k $work -h '' -p 55432" -w start >/dev/null
db() { localenv psql -X -v ON_ERROR_STOP=1 -h "$work" -p 55432 -U test_owner -d postgres "$@"; }
db <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create table public.beagu_link_policy_revisions_v1(revision bigint primary key, config jsonb not null, changed_at timestamptz not null);
grant select on public.beagu_link_policy_revisions_v1 to service_role;
create table public.fixture_events(kind text not null);
-- Synthetic dependencies: append events to prove atomic rollback. Deliberately
-- fail the final dependency for an all-f referral hash.
create function public.beagu_issue_challenge_identity_bound(uuid,text,text) returns jsonb language plpgsql security definer set search_path='' as $$
begin insert into public.fixture_events values ('bound'); return jsonb_build_object('identity_code',$3); end $$;
create function public.beagu_referral_enroll(uuid,text,text) returns jsonb language plpgsql security definer set search_path='' as $$
begin insert into public.fixture_events values ('enroll'); return '{"level":1,"validReferrals":0}'::jsonb; end $$;
create function public.beagu_referral_short_issue(text) returns text language plpgsql security definer set search_path='' as $$
begin if $1=repeat('f',64) then raise exception 'synthetic last step failure'; end if;
insert into public.fixture_events values ('short'); return 'Abcd1234'; end $$;
create function public.beagu_referral_credit_quality_gate(text,text,text,uuid,boolean,text[]) returns jsonb language plpgsql security definer set search_path='' as $$
begin insert into public.fixture_events values ('credit'); return '{"credited":true,"decision":"credited"}'::jsonb; end $$;
revoke all on function public.beagu_issue_challenge_identity_bound(uuid,text,text),public.beagu_referral_enroll(uuid,text,text),public.beagu_referral_short_issue(text),public.beagu_referral_credit_quality_gate(text,text,text,uuid,boolean,text[]) from public,anon,authenticated;
grant execute on function public.beagu_issue_challenge_identity_bound(uuid,text,text),public.beagu_referral_enroll(uuid,text,text),public.beagu_referral_short_issue(text),public.beagu_referral_credit_quality_gate(text,text,text,uuid,boolean,text[]) to service_role;
insert into public.beagu_link_policy_revisions_v1 values
 (1,'{"schema":1,"mode":"survey-open","routes":{"survey":"survey"},"surveyUrl":"synthetic-alias"}','2026-11-02 00:00+09');
SQL
db -f "$repo/docs/referral-policy-atomic-v1-candidate.sql"
db -f "$repo/docs/referral-policy-credit-v1-candidate.sql"
db <<'SQL'
-- Actual candidate functions (not copied). Helpers use invoker privileges.
create function public.fixture_issue(rev bigint, hash text default repeat('b',64)) returns jsonb language sql as $$
select public.beagu_referral_issue_guarded_v1('00000000-0000-0000-0000-000000000001',repeat('a',64),'ABCDEFGHJK',hash,rev,'synthetic-alias') $$;
create function public.fixture_credit(ts timestamptz) returns jsonb language sql as $$
select public.beagu_referral_credit_guarded_v1(repeat('a',64),repeat('b',64),repeat('c',64),'00000000-0000-0000-0000-000000000002',true,array[]::text[],ts) $$;
create function public.fixture_assert(ok boolean, label text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'assertion failed: %',label; end if; end $$;
-- ACL checks for the real candidate functions and three roles.
select public.fixture_assert(
 (select count(*)=2 and bool_and(has_function_privilege('service_role',oid,'EXECUTE') and
 not has_function_privilege('anon',oid,'EXECUTE') and not has_function_privilege('authenticated',oid,'EXECUTE'))
 from pg_proc where proname in ('beagu_referral_issue_guarded_v1','beagu_referral_credit_guarded_v1')), 'candidate ACL');
set role service_role;
select public.fixture_assert((public.fixture_issue(1)->>'decision')='issued','open issuance');
select public.fixture_assert((public.fixture_issue(2)->>'decision')='policy_changed','stale revision');
do $$ begin
  perform public.fixture_issue(1,repeat('f',64));
  raise exception 'unexpected successful issue' using errcode='XX000';
exception when raise_exception then
  if SQLERRM <> 'synthetic last step failure' then raise; end if;
end $$;
select public.fixture_assert((public.fixture_credit('2026-11-03 00:00+09')->>'credited')='true','credit before closure');
reset role;
select public.fixture_assert((select count(*)=4 from public.fixture_events),'failed issue rollback and stale no writes');
-- A serialized decision boundary (fixture only; NOT the production writer).
begin;
select pg_advisory_xact_lock(11600001::bigint);
insert into public.beagu_link_policy_revisions_v1 values
 (2,'{"schema":1,"mode":"survey-closed","routes":{"survey":"home"},"surveyUrl":"synthetic-alias"}','2026-11-04 00:00+09');
commit;
set role service_role;
select public.fixture_assert((public.fixture_issue(2)->>'decision')='inactive','closed issuance');
select public.fixture_assert((public.fixture_credit('2026-11-04 00:00+09')->>'decision')='survey_closed_at_submission','exact closure boundary');
select public.fixture_assert((public.fixture_credit('2026-11-03 23:59:59+09')->>'credited')='true','late-arriving earlier credit');
do $$ begin
  perform public.fixture_credit(clock_timestamp()+interval '1 hour');
  raise exception 'unexpected successful future credit' using errcode='XX000';
exception when serialization_failure then null; end $$;
reset role;
select public.fixture_assert((select count(*)=5 from public.fixture_events),'closed/future no writes');
begin isolation level repeatable read;
set local role service_role;
do $$ begin
  perform public.fixture_issue(2);
  raise exception 'unexpected isolation' using errcode='XX000';
exception when serialization_failure then null; end $$;
rollback;
SQL
# Real two-session checks. Poll for the actual granted lock, not a guessed delay.
# The holder sleeps only as a bounded safety timeout; terminate it in our private cluster.
holder() {
  db -c "begin; select $1(11600001::bigint); select pg_sleep(60); rollback;" >"$work/holder.log" 2>&1 &
  holder_job=$!
  holder_pid=''
  for ((i=0;i<100;i++)); do
    holder_pid="$(db -Atc "select pid from pg_locks where locktype='advisory' and classid=0 and objid=11600001 and objsubid=1 and granted and mode='$2' limit 1")"
    [[ -n "$holder_pid" ]] && return
    sleep .1
  done
  echo 'fixture lock was not acquired' >&2
  exit 1
}
release_holder() { db -Atc "select pg_terminate_backend($holder_pid)" | grep -qx t; wait "$holder_job" || :; }
holder pg_advisory_xact_lock ExclusiveLock
db <<'SQL'
set role service_role;
do $$ begin
  perform public.fixture_issue(2);
  raise exception 'issue ignored writer lock' using errcode='XX000';
exception when lock_not_available then null; end $$;
do $$ begin
  perform public.fixture_credit('2026-11-03 00:00+09');
  raise exception 'credit ignored writer lock' using errcode='XX000';
exception when lock_not_available then null; end $$;
reset role;
select public.fixture_assert((select count(*)=5 from public.fixture_events),'writer contention no writes');
SQL
release_holder
holder pg_advisory_xact_lock_shared ShareLock
db <<'SQL'
begin;
select public.fixture_assert(not pg_try_advisory_xact_lock(11600001::bigint),'exclusive writer blocked by shared lock');
select public.fixture_assert(pg_try_advisory_xact_lock_shared(11600001::bigint),'concurrent readers allowed');
rollback;
SQL
release_holder
db <<'SQL'
set role service_role;
select public.fixture_assert((public.fixture_issue(2)->>'decision')='inactive','policy rechecked after contention');
reset role;
-- Deliberately malformed ledger: missing revision must fail closed.
insert into public.beagu_link_policy_revisions_v1 values
 (4,'{"schema":1,"mode":"survey-open"}','2026-11-05 00:00+09');
set role service_role;
do $$ begin
  perform public.fixture_credit('2026-11-05 00:00+09');
  raise exception 'invalid timeline accepted' using errcode='XX000';
exception when object_not_in_prerequisite_state then null; end $$;
reset role;
select public.fixture_assert((select count(*)=5 from public.fixture_events),'malformed history no writes');
SQL
echo 'PASS: synthetic disposable PostgreSQL candidate/lock/ACL/rollback contracts only'
