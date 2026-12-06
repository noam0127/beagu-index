-- Review candidate; install only via central release controller after isolated SQL tests.
-- Preserve existing RPC signature, authorization and atomic withdrawal semantics.
-- Avoid waiting for another full ingestion and avoid conflict-row locks on unchanged payloads.
create or replace function public.beagu_2026_replace_results_snapshot(p_snapshot jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
 snapshot_time timestamptz;
 previous_time timestamptz;
 school_ids text[];
 distinct_ids integer;
begin
 if p_snapshot->>'source_spreadsheet_id' is distinct from '1T_rEz1LqX97pC9gOv33SRmspK2IizTU3wFtxA8P1pC4'
   or p_snapshot->>'official_start_day' is distinct from '2026-11-01'
   or p_snapshot->>'schema_version' is distinct from '1'
   or jsonb_typeof(p_snapshot->'schools') is distinct from 'array' then
   raise exception 'invalid snapshot';
 end if;
 snapshot_time:=(p_snapshot->>'snapshot_at')::timestamptz;
 if snapshot_time is null or snapshot_time>now()+interval '5 minutes' then
   raise exception 'invalid timestamp';
 end if;
 if jsonb_array_length(p_snapshot->'schools')>10000 or jsonb_typeof(p_snapshot->'totals') is distinct from 'object' then
   raise exception 'invalid snapshot size or totals';
 end if;
 select coalesce(array_agg(payload->>'school_id'),array[]::text[]),count(distinct payload->>'school_id')
 into school_ids,distinct_ids
 from jsonb_array_elements(p_snapshot->'schools') as school(payload);
 if distinct_ids<>cardinality(school_ids) or exists(select 1 from unnest(school_ids) as ids(id) where id !~ '^[A-Z0-9]{7}

 if not pg_try_advisory_xact_lock(2026,5017) then
   raise exception using errcode='55P03', message='snapshot ingestion busy';
 end if;
 select snapshot_at into previous_time from beagu_private.beagu_2026_results_sync where singleton;
 if previous_time is not null and snapshot_time<previous_time then
   raise exception 'stale snapshot';
 end if;

 with incoming as materialized (
   select payload->>'school_id' as school_id, (payload->>'school_response_rows')::integer as response_rows,
     payload->>'school_match_status' as match_status, payload->'questions' as questions,
     encode(extensions.digest(payload::text,'sha256'),'hex') as payload_hash
   from jsonb_array_elements(p_snapshot->'schools') as school(payload)
 )
 insert into public.beagu_2026_results_snapshot as existing
   (school_id,school_response_rows,school_match_status,questions,payload_sha256,source_snapshot_at)
 select i.school_id,i.response_rows,i.match_status,i.questions,i.payload_hash,snapshot_time
 from incoming i left join public.beagu_2026_results_snapshot r on r.school_id=i.school_id
 where r.payload_sha256 is distinct from i.payload_hash
 order by i.school_id
 on conflict(school_id) do update set
   school_response_rows=excluded.school_response_rows,
   school_match_status=excluded.school_match_status,
   questions=excluded.questions,payload_sha256=excluded.payload_sha256,
   source_snapshot_at=excluded.source_snapshot_at,updated_at=now(),
   approval_status='WITHHELD',approved_by=null,approved_at=null,
   approval_evidence=null,approved_payload_sha256=null
 where existing.payload_sha256 is distinct from excluded.payload_sha256;

 delete from public.beagu_2026_results_snapshot r where not (r.school_id=any(school_ids));

 insert into beagu_private.beagu_2026_results_sync(singleton,snapshot_at,totals)
 values(true,snapshot_time,p_snapshot->'totals')
 on conflict(singleton) do update set snapshot_at=excluded.snapshot_at,totals=excluded.totals;
 return cardinality(school_ids);
end $$;

revoke all on function public.beagu_2026_replace_results_snapshot(jsonb) from public,anon,authenticated;
grant execute on function public.beagu_2026_replace_results_snapshot(jsonb) to service_role;
) then
   raise exception 'invalid school identifiers';
 end if;

 if not pg_try_advisory_xact_lock(2026,5017) then
   raise exception using errcode='55P03', message='snapshot ingestion busy';
 end if;
 select snapshot_at into previous_time from beagu_private.beagu_2026_results_sync where singleton;
 if previous_time is not null and snapshot_time<previous_time then
   raise exception 'stale snapshot';
 end if;

 with incoming as materialized (
   select payload->>'school_id' as school_id, (payload->>'school_response_rows')::integer as response_rows,
     payload->>'school_match_status' as match_status, payload->'questions' as questions,
     encode(extensions.digest(payload::text,'sha256'),'hex') as payload_hash
   from jsonb_array_elements(p_snapshot->'schools') as school(payload)
 )
 insert into public.beagu_2026_results_snapshot as existing
   (school_id,school_response_rows,school_match_status,questions,payload_sha256,source_snapshot_at)
 select i.school_id,i.response_rows,i.match_status,i.questions,i.payload_hash,snapshot_time
 from incoming i left join public.beagu_2026_results_snapshot r on r.school_id=i.school_id
 where r.payload_sha256 is distinct from i.payload_hash
 order by i.school_id
 on conflict(school_id) do update set
   school_response_rows=excluded.school_response_rows,
   school_match_status=excluded.school_match_status,
   questions=excluded.questions,payload_sha256=excluded.payload_sha256,
   source_snapshot_at=excluded.source_snapshot_at,updated_at=now(),
   approval_status='WITHHELD',approved_by=null,approved_at=null,
   approval_evidence=null,approved_payload_sha256=null
 where existing.payload_sha256 is distinct from excluded.payload_sha256;

 school_ids:=array(select payload->>'school_id'
   from jsonb_array_elements(p_snapshot->'schools') as school(payload));
 delete from public.beagu_2026_results_snapshot r where not (r.school_id=any(school_ids));

 insert into beagu_private.beagu_2026_results_sync(singleton,snapshot_at,totals)
 values(true,snapshot_time,p_snapshot->'totals')
 on conflict(singleton) do update set snapshot_at=excluded.snapshot_at,totals=excluded.totals;
 return cardinality(school_ids);
end $$;

revoke all on function public.beagu_2026_replace_results_snapshot(jsonb) from public,anon,authenticated;
grant execute on function public.beagu_2026_replace_results_snapshot(jsonb) to service_role;
