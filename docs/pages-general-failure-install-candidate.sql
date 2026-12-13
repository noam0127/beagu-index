-- REVIEW ONLY. Never install alone; not valid for legacy or repair jobs.
-- Caller must independently verify the exact signed failed publisher and stable old public bytes.
begin;
create or replace function public.beagu_release_fail_prepublish_v1(p_job uuid,p_controller text,p_run bigint,p_attempt integer)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare s public.beagu_site_release_state_v1%rowtype; j public.beagu_site_release_jobs_v1%rowtype;
begin
 if p_job is null or p_controller is null or p_controller !~ '^[a-f0-9]{40}$' or p_run is null or p_run<=0 or p_attempt is distinct from 1
 then return jsonb_build_object('error','invalid_failure_identity'); end if;
 -- Same lock order as the normal claim/publish/ACK RPCs.
 select * into strict s from public.beagu_site_release_state_v1 where id=1 for update;
 select * into j from public.beagu_site_release_jobs_v1 where id=p_job for update;
 if not found or j.status<>'running' or j.action<>'prod_apply' or j.target<>'production' or j.created_by is null or j.finished_at is not null
 or j.normal_controller_sha is distinct from p_controller or j.normal_run_id is distinct from p_run or j.normal_claimed_at is null
 or j.dispatch_http_status is distinct from 200 or j.dispatch_outcome is distinct from 'dispatched' or j.dispatch_workflow_run_id is distinct from p_run or j.dispatch_result_at is null
 or j.normal_publish_authorized_at is not null or j.normal_publish_artifact_id is not null or j.normal_publish_artifact_digest is not null
 or s.production_sha is distinct from j.from_sha or s.draft_sha is distinct from j.to_sha or s.draft_version is distinct from j.version or s.public_data_blob_sha is distinct from j.public_data_blob_sha
 then return jsonb_build_object('error','failure_lease_or_permit'); end if;
 if (select count(*) from public.beagu_site_release_jobs_v1 where status in ('queued','running'))<>1
 or exists(select 1 from public.beagu_site_release_history_v1 where job_id=p_job)
 or exists(select 1 from public.beagu_admin_audit_events where event_type='site_release_normal_publish_permit_v1' and details->>'job_id'=p_job::text)
 or not exists(select 1 from public.beagu_admin_audit_events a where a.actor_user_id=j.created_by and a.event_type='site_release_prod_direct_apply' and a.outcome='success' and a.details->>'job_id'=p_job::text and a.details->>'from_sha'=j.from_sha and a.details->>'to_sha'=j.to_sha and a.details->>'version'=j.version)
 then return jsonb_build_object('error','failure_approval_or_history'); end if;
 update public.beagu_site_release_jobs_v1 set status='failed',error_code='prepublish_proven_failure',finished_at=now() where id=p_job;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details) values(j.created_by,'site_release_normal_prepublish_failure_v1','success',jsonb_build_object('job_id',p_job,'controller_sha',p_controller,'run_id',p_run,'attempt',1,'from_sha',j.from_sha,'to_sha',j.to_sha,'version',j.version));
 return jsonb_build_object('ok',true,'id',p_job,'controller_sha',p_controller,'run_id',p_run,'attempt',1,'status','failed','error_code','prepublish_proven_failure');
end $$;
revoke all on function public.beagu_release_fail_prepublish_v1(uuid,text,bigint,integer) from public,anon,authenticated;
grant execute on function public.beagu_release_fail_prepublish_v1(uuid,text,bigint,integer) to service_role;
commit;
