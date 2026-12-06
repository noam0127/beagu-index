#!/usr/bin/env bash
# Candidate-only regression. Reuse the existing disposable master CI container.
# Never connect to a hosted database; every psql invocation is docker exec local.
set -euo pipefail
container="${1:?existing disposable CI container required}"
[[ "$container" =~ ^master-fixture-[0-9]+$ ]] || { echo 'not a master fixture container'; exit 1; }
[[ "$(docker inspect -f '{{.Config.Image}}' "$container")" == 'postgres:16' ]] || exit 1
# Explicit local Unix socket; never inherit a remote PGHOST from container env.
docker exec "$container" createdb -h /var/run/postgresql -U postgres waterway_fixture
sql() { docker exec -i "$container" psql -h /var/run/postgresql -X -v ON_ERROR_STOP=1 -U postgres -d waterway_fixture "$@"; }
sql <<'SQL'
create schema beagu_private;
create schema extensions;
create extension pgcrypto schema extensions;
create table public.schools(school_id text primary key);
insert into public.schools values ('A000001'),('A000002'),('A000003'),('A000004');
SQL
sql < supabase/migrations/20261119170000_beagu_2026_question_results.sql
sql < supabase/2026-waterway-snapshot-lock-candidate.sql
sql <<'SQL'
-- Test helpers exist only in the disposable database.
create function public.fixture_payload(ts timestamptz, school_rows jsonb)
returns jsonb language sql as $f$
 select jsonb_build_object('source_spreadsheet_id','1T_rEz1LqX97pC9gOv33SRmspK2IizTU3wFtxA8P1pC4',
 'official_start_day','2026-11-01','schema_version',1,'snapshot_at',ts,'totals','{}'::jsonb,'schools',school_rows)
$f$;
create function public.fixture_school(id text, n integer)
returns jsonb language sql as $f$
 select jsonb_build_object('school_id',id,'school_response_rows',n,
 'school_match_status','EXACT_REGION_OFFICE_NAME','questions',jsonb_build_array(jsonb_build_object('id','Q01','invalid',0,'valid',n)))
$f$;
do $t$begin
 if current_database()<>'waterway_fixture' then raise exception 'fixture only';end if;
 if has_function_privilege('anon','public.beagu_2026_replace_results_snapshot(jsonb)','EXECUTE')
 or has_function_privilege('authenticated','public.beagu_2026_replace_results_snapshot(jsonb)','EXECUTE')
 or not has_function_privilege('service_role','public.beagu_2026_replace_results_snapshot(jsonb)','EXECUTE')
 then raise exception 'RPC access boundary changed';end if;
end$t$;
set role service_role;
do $t$begin
 if public.beagu_2026_replace_results_snapshot(public.fixture_payload(now()-interval '4 minutes',
 jsonb_build_array(public.fixture_school('A000001',1),public.fixture_school('A000002',1),public.fixture_school('A000003',1))))<>3 then
 raise exception 'first registration count';end if;
end$t$;
reset role;
-- Synthetic approvals only. Test that unchanged data retains the exact metadata.
update public.beagu_2026_results_snapshot set approval_status='APPROVED',approved_by='fixture',
 approved_at=now()-interval '1 day',approved_payload_sha256=payload_sha256,approval_evidence='{"fixture":true}',
 updated_at=now()-interval '2 days';
create table public.fixture_before as select * from public.beagu_2026_results_snapshot;
grant select on public.fixture_before to service_role;
set role service_role;
do $t$begin
 if public.beagu_2026_replace_results_snapshot(public.fixture_payload(now()-interval '3 minutes',
 jsonb_build_array(public.fixture_school('A000001',1),public.fixture_school('A000002',1),public.fixture_school('A000003',1))))<>3 then
 raise exception 'unchanged registration count';end if;
 if exists(select 1 from public.beagu_2026_results_snapshot r join public.fixture_before b using(school_id)
 where to_jsonb(r) is distinct from to_jsonb(b)) then raise exception 'unchanged metadata mutated';end if;
 if public.beagu_2026_replace_results_snapshot(public.fixture_payload(now()-interval '2 minutes',
 jsonb_build_array(public.fixture_school('A000001',1),public.fixture_school('A000002',2),public.fixture_school('A000004',1))))<>3 then
 raise exception 'mixed registration count';end if;
 if exists(select 1 from public.beagu_2026_results_snapshot r join public.fixture_before b using(school_id)
 where r.school_id='A000001' and to_jsonb(r) is distinct from to_jsonb(b)) then raise exception 'unchanged approval lost';end if;
 if not exists(select 1 from public.beagu_2026_results_snapshot where school_id='A000002' and school_response_rows=2
 and approval_status='WITHHELD' and approved_by is null and approved_at is null and approved_payload_sha256 is null and approval_evidence is null)
 then raise exception 'changed approval not cleared';end if;
 if exists(select 1 from public.beagu_2026_results_snapshot where school_id='A000003')
 or not exists(select 1 from public.beagu_2026_results_snapshot where school_id='A000004' and approval_status='WITHHELD')
 then raise exception 'withdrawal/new school wrong';end if;
end$t$;
reset role;
create table public.fixture_checkpoint as select jsonb_build_object('rows',
 (select jsonb_agg(to_jsonb(r) order by school_id) from public.beagu_2026_results_snapshot r),
 'sync',(select to_jsonb(s) from beagu_private.beagu_2026_results_sync s where singleton)) as state;
do $t$
declare bad jsonb; accepted boolean; baseline jsonb;
begin
 select state into baseline from public.fixture_checkpoint;
 for bad in select v from (values
 (public.fixture_payload(now()-interval '5 minutes',jsonb_build_array(public.fixture_school('A000001',1)))),
 (public.fixture_payload(now()+interval '10 minutes',jsonb_build_array(public.fixture_school('A000001',1)))),
 (public.fixture_payload(now(),jsonb_build_array(public.fixture_school('A000001',1),public.fixture_school('A000001',1)))),
 (public.fixture_payload(now(),jsonb_build_array(public.fixture_school('BAD',1)))),
 (public.fixture_payload(now(),jsonb_build_array(public.fixture_school('A000001',2),public.fixture_school('A999999',1)))),
 (public.fixture_payload(now(),jsonb_build_array(public.fixture_school('A000001',0))))
 ) as bad_rows(v) loop
  accepted:=true;
  begin perform public.beagu_2026_replace_results_snapshot(bad);
  exception when others then accepted:=false;end;
  if accepted then raise exception 'invalid input was accepted';end if;
  if baseline is distinct from jsonb_build_object('rows',
   (select jsonb_agg(to_jsonb(r) order by school_id) from public.beagu_2026_results_snapshot r),
   'sync',(select to_jsonb(s) from beagu_private.beagu_2026_results_sync s where singleton))
   then raise exception 'invalid input partially committed';end if;
 end loop;
end$t$;
SQL
# Hold the exact transaction lock in session A. Session B must fail quickly
# with 55P03 rather than time out, then succeed after A releases the lock.
sql -c 'begin; select pg_advisory_xact_lock(2026,5017); select pg_sleep(8); commit;' >/dev/null &
holder=$!
ready=false
for i in $(seq 1 30); do
 if [[ "$(sql -Atc "select count(*) from pg_locks where locktype='advisory' and classid=2026 and objid=5017 and objsubid=2 and granted")" == 1 ]]; then ready=true; break; fi
 sleep 0.1
done
[[ "$ready" == true ]]
sql <<'SQL'
set statement_timeout='2s';
set role service_role;
do $t$
begin
 begin
  perform public.beagu_2026_replace_results_snapshot(public.fixture_payload(now(),jsonb_build_array(public.fixture_school('A000001',3))));
  raise exception 'busy call unexpectedly succeeded';
 exception when lock_not_available then null;end;
end$t$;
reset role;
do $t$begin
 if (select state from public.fixture_checkpoint) is distinct from jsonb_build_object('rows',
 (select jsonb_agg(to_jsonb(r) order by school_id) from public.beagu_2026_results_snapshot r),
 'sync',(select to_jsonb(s) from beagu_private.beagu_2026_results_sync s where singleton))
 then raise exception 'busy call changed state';end if;
end$t$;
SQL
wait "$holder"
sql <<'SQL'
set role service_role;
do $t$begin
 if public.beagu_2026_replace_results_snapshot(public.fixture_payload(now(),jsonb_build_array(public.fixture_school('A000001',3))))<>1 then
 raise exception 'post-lock retry failed';end if;
 if (select count(*) from public.beagu_2026_results_snapshot)<>1 or not exists(select 1 from public.beagu_2026_results_snapshot where school_id='A000001' and school_response_rows=3)
 then raise exception 'post-lock atomic result wrong';end if;
end$t$;
reset role;
select 'PASS: actual candidate RPC / permissions / unchanged / changed / withdrawal / invalid rollback / lock 55P03 / retry' as result;
SQL
