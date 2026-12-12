#!/usr/bin/env bash
# Run only after tests/lv3-isolated-postgres-v1.sql in the disposable CI container.
set -euo pipefail
unset PGHOST PGHOSTADDR PGPORT PGSERVICE PGSERVICEFILE PGDATABASE PGUSER PGPASSWORD PGOPTIONS PGAPPNAME
db=lv3_core_ci_disposable
psqlq(){ psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@"; }
q(){ psqlq -c "$1"; }
guard=$(q "select current_database()='lv3_core_ci_disposable' and to_regprocedure('public.lv3_ci_assert(boolean,text)') is not null and to_regclass('beagu_lv3_private.interest_profile_v1') is not null and not exists(select 1 from beagu_lv3_private.visit_gate_v1) and not exists(select 1 from beagu_lv3_private.interest_profile_v1) and (select count(*)=7 from public.beagu_level_sessions)")
[[ "$guard" == t ]] || { echo REFUSE_NON_DISPOSABLE_FIXTURE; exit 1; }
work=$(mktemp -d)
a_pid= b_pid=
cleanup(){ if [[ -n "$a_pid" ]]; then kill "$a_pid" 2>/dev/null || true; fi; if [[ -n "$b_pid" ]]; then kill "$b_pid" 2>/dev/null || true; fi; rm -rf "$work"; }
trap cleanup EXIT
wait_for(){
 local sql="$1" i
 for ((i=0;i<100;i++)); do
   if [[ "$(q "$sql")" == t ]]; then return 0; fi
   sleep 0.1
 done
 echo "FAIL: expected PostgreSQL transaction/lock state not observed" >&2
 return 1
}
pair(){
 local name="$1" first="$2" second="$3" expected_first="$4" expected_second="$5"
 mkfifo "$work/$name.in"
 exec 3<>"$work/$name.in"
 PGAPPNAME="lv3_ci_a_$name" psqlq <"$work/$name.in" >"$work/$name.a" 2>"$work/$name.a.err" &
 a_pid=$!
 printf '%s\n' "begin;" "set local statement_timeout='30s';" "set local idle_in_transaction_session_timeout='30s';" "set local role service_role;" "$first;" >&3
 wait_for "select exists(select 1 from pg_stat_activity where application_name='lv3_ci_a_$name' and state='idle in transaction' and query like 'select %')"
 PGAPPNAME="lv3_ci_b_$name" psqlq -c "set statement_timeout='30s'; set role service_role; $second;" >"$work/$name.b" 2>"$work/$name.b.err" &
 b_pid=$!
 wait_for "select exists(select 1 from pg_stat_activity b join pg_stat_activity a on a.pid=any(pg_blocking_pids(b.pid)) where b.application_name='lv3_ci_b_$name' and a.application_name='lv3_ci_a_$name' and b.wait_event_type='Lock')"
 printf '%s\n' 'commit;' '\q' >&3
 exec 3>&-
 if ! wait "$a_pid"; then cat "$work/$name.a.err" >&2; return 1; fi
 a_pid=
 if ! wait "$b_pid"; then cat "$work/$name.b.err" >&2; return 1; fi
 b_pid=
 [[ "$(cat "$work/$name.a")" == "$expected_first" ]] || { echo "FAIL: $name first result"; return 1; }
 [[ "$(cat "$work/$name.b")" == "$expected_second" ]] || { echo "FAIL: $name second result"; return 1; }
 echo "PASS_CONCURRENT: $name (verified blocking transaction and both results)"
}
q "update beagu_private.challenge_referral_profiles set disabled=false where visitor_id='00000000-0000-4000-8000-000000000001'; update beagu_lv3_private.profile_catalog_v1 set consent_version='ci-consent-v1';"
a="repeat('a',64)"
b="repeat('b',64)"
pair first_visit "select public.beagu_lv3_visit_gate_v1($a,'observe')->>'visit_count'" "select public.beagu_lv3_visit_gate_v1($b,'observe')->>'visit_count'" 1 1
[[ "$(q "select count(*)=1 and min(visit_count)=1 from beagu_lv3_private.visit_gate_v1")" == t ]]
q "update beagu_lv3_private.visit_gate_v1 set last_activity_at=clock_timestamp()-interval '31 minutes'"
pair second_visit "select public.beagu_lv3_visit_gate_v1($a,'observe')->>'visit_count'" "select public.beagu_lv3_visit_gate_v1($b,'observe')->>'visit_count'" 2 2
[[ "$(q "select count(*)=1 and min(visit_count)=2 and bool_and(last_activity_at is null) from beagu_lv3_private.visit_gate_v1")" == t ]]
rev=$(q "select profile_revision from beagu_lv3_private.visit_gate_v1")
[[ "$rev" =~ ^[0-9a-f-]{36}$ ]]
payload='{"schema_version":1,"catalog_version":"ci-v1","consent_version":"ci-consent-v1","consent":true,"selection_method":"manual","profile":{"region":"부산","support_office":"동래","school_size":null,"school_mbti":"ENFJ","school_type64":null,"beagu_grade":null}}'
save_a="select public.beagu_lv3_profile_v1($a,'save','$rev'::uuid,'$payload'::jsonb)->>'lv3'"
save_b="select public.beagu_lv3_profile_v1($b,'save','$rev'::uuid,'$payload'::jsonb)->>'error'"
pair simultaneous_save "$save_a" "$save_b" true STALE_REVISION
[[ "$(q "select count(*)=1 from beagu_lv3_private.interest_profile_v1")" == t ]]
rev=$(q "select profile_revision from beagu_lv3_private.visit_gate_v1")
[[ "$rev" =~ ^[0-9a-f-]{36}$ ]]
pair withdraw_before_save "select public.beagu_lv3_profile_v1($a,'withdraw')->>'withdrawn'" "select public.beagu_lv3_profile_v1($b,'save','$rev'::uuid,'$payload'::jsonb)->>'error'" true REVISIT_REQUIRED
[[ "$(q "select not exists(select 1 from beagu_lv3_private.interest_profile_v1) and not exists(select 1 from beagu_lv3_private.visit_gate_v1)")" == t ]]
# Diagnostic only: currently observe can recreate a gate after withdrawal. Do not
# encode this as desired behavior or enable automatic observation in production.
recreated=$(q "set role service_role; select public.beagu_lv3_visit_gate_v1($b,'observe')->>'visit_count'")
if [[ "$recreated" == 1 ]]; then echo "KNOWN_BLOCKER: automatic observe after withdrawal recreated visit state"; else echo "DIAGNOSTIC: post-withdraw observe did not create first visit"; fi
q "set role service_role; select public.beagu_lv3_profile_v1($b,'withdraw')->>'withdrawn'" >/dev/null
[[ "$(q "select not exists(select 1 from beagu_lv3_private.interest_profile_v1) and not exists(select 1 from beagu_lv3_private.visit_gate_v1) and (select bool_and(access_level=2) from public.beagu_level_sessions where token_sha256 in ($a,$b))")" == t ]]
echo LV3_CONCURRENT_POSTGRES_CHECKS_COMPLETED
