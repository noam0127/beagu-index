-- Read-only fixture for the candidate's hash prefilter and withdrawal behavior.
-- Safe to execute without installing the candidate. No production rows used.
with fixture(case_name, old_rows, new_rows, expected_writes, expected_withdrawals) as (values
('unchanged','[{"school_id":"A000001","questions":[1]}]'::jsonb,'[{"school_id":"A000001","questions":[1]}]'::jsonb,0,0),
('changed','[{"school_id":"A000001","questions":[1]}]'::jsonb,'[{"school_id":"A000001","questions":[2]}]'::jsonb,1,0),
('added','[]'::jsonb,'[{"school_id":"A000001","questions":[1]}]'::jsonb,1,0),
('withdrawn','[{"school_id":"A000001","questions":[1]}]'::jsonb,'[]'::jsonb,0,1),
('mixed','[{"school_id":"A000001","questions":[1]},{"school_id":"A000002","questions":[1]},{"school_id":"A000003","questions":[1]}]'::jsonb,'[{"school_id":"A000001","questions":[1]},{"school_id":"A000002","questions":[2]},{"school_id":"A000004","questions":[1]}]'::jsonb,2,1)),
old_h as materialized (select case_name,payload->>'school_id' school_id,encode(extensions.digest(payload::text,'sha256'),'hex') payload_sha256 from fixture cross join lateral jsonb_array_elements(old_rows) as x(payload)),
incoming as materialized (select case_name,payload->>'school_id' school_id,encode(extensions.digest(payload::text,'sha256'),'hex') payload_hash from fixture cross join lateral jsonb_array_elements(new_rows) as x(payload)),
results as (
 select f.case_name,expected_writes,expected_withdrawals,
 (select count(*) from incoming i left join old_h r on r.case_name=i.case_name and r.school_id=i.school_id where i.case_name=f.case_name and r.payload_sha256 is distinct from i.payload_hash) as writes,
 (select count(*) from old_h r where r.case_name=f.case_name and not exists(select 1 from incoming i where i.case_name=r.case_name and i.school_id=r.school_id)) as withdrawals
 from fixture f
)
select *, writes=expected_writes and withdrawals=expected_withdrawals as passed from results order by case_name;
-- Integration gate (not satisfied by the fixture above):
-- In a pre-existing isolated database, install the candidate and invoke the actual RPC
-- with valid synthetic full snapshots. Assert identical payload preserves approval and
-- timestamps, changed payload resets approval, removed rows are deleted, stale/invalid
-- payload rolls back, anon/authenticated lack execute, and service_role succeeds.
-- Two independent sessions: hold advisory lock (2026,5017) in session A; RPC in B
-- must return 55P03 promptly without changing rows or sync metadata. Release A,
-- retry B, verify atomic commit. Compare execution times with the old RPC.
-- Never run mutation/lock contention fixtures against live production.
