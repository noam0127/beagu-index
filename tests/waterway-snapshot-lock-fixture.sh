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
create function public.fixture_pack(snapshot jsonb)
returns jsonb language sql as $f$
 select jsonb_set(snapshot,'{schools}',coalesce((
   select jsonb_agg(jsonb_set(s,'{questions}',to_jsonb((s->'questions')::text)) order by ord)
   from jsonb_array_elements(snapshot->'schools') with ordinality as school(s,ord)
 ),'[]'::jsonb)) || '{"transport_format":"QUESTION_JSON_V1"}'::jsonb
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
 if public.beagu_2026_replace_results_snapshot(public.fixture_pack(public.fixture_payload(now()-interval '150 seconds',
 jsonb_build_array(public.fixture_school('A000001',1),public.fixture_school('A000002',1),public.fixture_school('A000003',1)))))<>3 then
 raise exception 'packed unchanged registration count';end if;
 if exists(select 1 from public.beagu_2026_results_snapshot r join public.fixture_before b using(school_id)
 where to_jsonb(r) is distinct from to_jsonb(b)) then raise exception 'packed canonical hash or approval changed';end if;
 if public.beagu_2026_replace_results_snapshot(public.fixture_pack(public.fixture_payload(now()-interval '2 minutes',
 jsonb_build_array(public.fixture_school('A000001',1),public.fixture_school('A000002',2),public.fixture_school('A000004',1)))))<>3 then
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
declare bad jsonb; accepted boolean; baseline jsonb; packed jsonb; canonical jsonb;
begin
 select state into baseline from public.fixture_checkpoint;
 canonical:=public.fixture_payload(now(),jsonb_build_array(public.fixture_school('A000001',9),public.fixture_school('A000002',1)));
 packed:=public.fixture_pack(canonical);
 for bad in select v from (values
 (public.fixture_payload(now()-interval '5 minutes',jsonb_build_array(public.fixture_school('A000001',1)))),
 (public.fixture_payload(now()+interval '10 minutes',jsonb_build_array(public.fixture_school('A000001',1)))),
 (public.fixture_payload(now(),jsonb_build_array(public.fixture_school('A000001',1),public.fixture_school('A000001',1)))),
 (public.fixture_payload(now(),jsonb_build_array(public.fixture_school('BAD',1)))),
 (public.fixture_payload(now(),jsonb_build_array(public.fixture_school('A000001',2),public.fixture_school('A999999',1)))),
 (public.fixture_payload(now(),jsonb_build_array(public.fixture_school('A000001',0)))),
 (packed || '{"transport_format":"UNKNOWN"}'::jsonb),
 (packed || '{"transport_format":null}'::jsonb),
 (packed || '{"transport_format":1}'::jsonb),
 (packed - 'transport_format'),
 (canonical || '{"transport_format":"QUESTION_JSON_V1"}'::jsonb),
 (jsonb_set(packed,'{schools,1,questions}','[]'::jsonb)),
 (jsonb_set(packed,'{schools,1,questions}',to_jsonb('{'::text))),
 (jsonb_set(packed,'{schools,1,questions}',to_jsonb('{}'::text)))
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
  perform public.beagu_2026_replace_results_snapshot(public.fixture_pack(public.fixture_payload(now(),jsonb_build_array(public.fixture_school('A000001',3)))));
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
# Reuse this same isolated PostgreSQL job for the actual 1,028-school shape.
# Node emits only synthetic input into psql; survey data and hosted DB are absent.
node --input-type=module <<'JS' | sql -q
import assert from 'node:assert/strict';
import {catalog} from './supabase/functions/_shared/questionnaire-2026.mjs';
import {sourceId,validateSnapshot,snapshotRpcTransport} from './supabase/functions/_shared/results-2026.mjs';
const questions=Object.entries(catalog).flatMap(([id,m])=>(m.kind==='grid'?m.rows:[null]).map((_,row)=>({
 id,row:m.kind==='grid'?row:-1,valid:0,invalid:0,
 counts:(m.kind==='grid'?m.columns:m.options).map(()=>0),minutes_sum:0
})));
assert.equal(questions.length,109);
assert.equal(questions.reduce((n,q)=>n+q.counts.length,0),585);
const original={source_spreadsheet_id:sourceId,official_start_day:'2026-11-01',schema_version:1,
 snapshot_at:new Date().toISOString(),
 totals:{source_rows:1028,official_rows:1028,prelaunch_rows:0,unmatched_rows:0,undated_rows:0},
 schools:Array.from({length:1028},(_,i)=>({school_id:'B'+String(i+1).padStart(6,'0'),
  school_response_rows:1,school_match_status:'EXACT_REGION_OFFICE_NAME',questions}))};
const before=JSON.stringify(original),seen=new WeakSet();
function freeze(value){if(value&&typeof value==='object'&&!seen.has(value)){
 seen.add(value);Object.values(value).forEach(freeze);Object.freeze(value);}}
freeze(original);
const packed=snapshotRpcTransport(validateSnapshot(original));
assert.equal(JSON.stringify(original),before);
assert.equal(packed.transport_format,'QUESTION_JSON_V1');
assert.ok(packed.schools.every(s=>typeof s.questions==='string'));
const {transport_format,...decoded}=packed;
decoded.schools=packed.schools.map(s=>({...s,questions:JSON.parse(s.questions)}));
assert.deepEqual(decoded,original);
assert.equal(validateSnapshot(decoded),decoded);
assert.throws(()=>validateSnapshot(packed),/INVALID_SNAPSHOT/);
console.error('PASS: canonical validation / lossless full-size transport / original immutable / external packed input rejected');
const wire=JSON.stringify({p_snapshot:packed});
process.stdout.write([
 "insert into public.schools select 'B'||lpad(n::text,6,'0') from generate_series(1,1028) n;",
 "create table public.fixture_full_wire(payload json);",
 "insert into public.fixture_full_wire values ($fixture_wire$"+wire+"$fixture_wire$::json);",
 "grant select on public.fixture_full_wire to service_role;",
 "set work_mem='2184kB';",
 "set statement_timeout='8s';",
 "set role service_role;",
 "do $t$",
 "declare started timestamptz:=clock_timestamp(); result integer; elapsed_ms numeric;",
 "begin",
 " if current_setting('statement_timeout')<>'8s' then raise exception 'fixture timeout not applied';end if;",
 " select public.beagu_2026_replace_results_snapshot(body.p_snapshot) into result",
 " from public.fixture_full_wire as wire cross join lateral json_to_record(wire.payload) as body(p_snapshot jsonb);",
 " if result<>1028 or (select count(*) from public.beagu_2026_results_snapshot)<>1028 then",
 "  raise exception 'full-size snapshot incomplete';end if;",
 " if exists(select 1 from public.beagu_2026_results_snapshot where jsonb_array_length(questions)<>109",
 "  or approval_status<>'WITHHELD') then raise exception 'full-size snapshot shape/approval changed';end if;",
 " elapsed_ms:=extract(epoch from clock_timestamp()-started)*1000;",
 " raise notice 'PASS: full-size service-role RPC / 1028 schools / 109 questions / 8s cap / % ms',round(elapsed_ms,2);",
 "end$t$;",
 "reset role;",
 "update public.beagu_2026_results_snapshot set approval_status='APPROVED',approved_by='fixture',approved_payload_sha256=payload_sha256,approved_at=now(),approval_evidence='{\"fixture\":true}' where school_id in ('B000001','B000006');",
 "create table public.fixture_full_before as select * from public.beagu_2026_results_snapshot;",
 "grant select on public.fixture_full_before to service_role;",
 "update public.fixture_full_wire set payload=jsonb_build_object('p_snapshot',jsonb_set(jsonb_set(jsonb_set(payload::jsonb->'p_snapshot','{snapshot_at}',to_jsonb(clock_timestamp())),'{totals}',jsonb_build_object('source_rows',1034,'official_rows',1034,'prelaunch_rows',0,'unmatched_rows',0,'undated_rows',0)),'{schools}',(select jsonb_agg(case when ord<=5 then jsonb_set(s,'{school_response_rows}',to_jsonb(case when ord=1 then 3 else 2 end)) else s end order by ord) from jsonb_array_elements(payload::jsonb->'p_snapshot'->'schools') with ordinality x(s,ord))))::json;",
 "set role service_role;",
 "do $t$ declare started timestamptz:=clock_timestamp(); result integer; begin",
 " select public.beagu_2026_replace_results_snapshot(body.p_snapshot) into result from public.fixture_full_wire wire cross join lateral json_to_record(wire.payload) as body(p_snapshot jsonb);",
 " if result<>1028 or (select sum(school_response_rows) from public.beagu_2026_results_snapshot)<>1034 then raise exception 'delta snapshot incomplete';end if;",
 " if (select count(*) from public.beagu_2026_results_snapshot r join public.fixture_full_before b using(school_id) where r.payload_sha256 is distinct from b.payload_sha256)<>5 then raise exception 'delta changed wrong schools';end if;",
 " if exists(select 1 from public.beagu_2026_results_snapshot r join public.fixture_full_before b using(school_id) where r.payload_sha256=b.payload_sha256 and to_jsonb(r) is distinct from to_jsonb(b)) then raise exception 'unchanged row mutated';end if;",
 " if not exists(select 1 from public.beagu_2026_results_snapshot where school_id='B000001' and approval_status='WITHHELD' and approved_payload_sha256 is null) or not exists(select 1 from public.beagu_2026_results_snapshot where school_id='B000006' and approval_status='APPROVED') then raise exception 'delta approval changed incorrectly';end if;",
 " raise notice 'PASS: low-work-mem delta / 1028 schools / 6 new responses / 5 changed schools / 8s cap / % ms',round(extract(epoch from clock_timestamp()-started)*1000,2);",
 "end$t$;",
 "reset role;",
 "reset work_mem;",
 "reset statement_timeout;"
].join('\n')+'\n');
JS
