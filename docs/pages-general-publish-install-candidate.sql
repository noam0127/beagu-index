-- REVIEW ONLY. Run on disposable PostgreSQL; never install alone.
begin;
alter table public.beagu_site_release_jobs_v1
 add column if not exists normal_publish_authorized_at timestamptz,
 add column if not exists normal_publish_artifact_id bigint,
 add column if not exists normal_publish_artifact_digest text;
create unique index if not exists beagu_normal_publish_artifact_once
 on public.beagu_site_release_jobs_v1(normal_publish_artifact_id) where normal_publish_artifact_id is not null;
create or replace function public.beagu_release_authorize_publish_v1(
 p_job uuid,p_controller text,p_run bigint,p_attempt integer,p_artifact bigint,p_digest text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare s public.beagu_site_release_state_v1%rowtype;
 j public.beagu_site_release_jobs_v1%rowtype;
begin
 if p_job is null or p_controller is null or p_controller !~ '^[a-f0-9]{40}$'
 or p_run is null or p_run<=0 or p_attempt is distinct from 1
 or p_artifact is null or p_artifact<=0 or p_digest is null or p_digest !~ '^sha256:[a-f0-9]{64}$'
 then return jsonb_build_object('error','invalid_publish_identity'); end if;
 select * into strict s from public.beagu_site_release_state_v1 where id=1 for update;
 select * into j from public.beagu_site_release_jobs_v1 where id=p_job for update;
 if not found or j.status<>'running' or j.finished_at is not null
 or not public.beagu_release_route_current_v1(j,s)
 or j.normal_controller_sha is distinct from p_controller or j.normal_run_id is distinct from p_run
 or j.normal_claimed_at is null or j.public_data_blob_sha is null
 or (j.action<>'data_refresh' and (
   j.normal_expected_controller is distinct from p_controller or j.dispatch_requested_at is null
   or j.dispatch_workflow_run_id is distinct from p_run or j.dispatch_http_status is distinct from 200
   or j.dispatch_outcome is distinct from 'dispatched' or j.dispatch_result_at is null
   or s.public_data_blob_sha is distinct from j.public_data_blob_sha))
 or j.normal_publish_authorized_at is not null or j.normal_publish_artifact_id is not null
 or j.normal_publish_artifact_digest is not null
 then return jsonb_build_object('error','publish_lease_mismatch_or_used'); end if;
 if (select count(*) from public.beagu_site_release_jobs_v1 where status in ('queued','running'))<>1
 or exists(select 1 from public.beagu_site_release_history_v1 where job_id=p_job)
 then return jsonb_build_object('error','publish_history_or_active_conflict'); end if;
 if (j.action<>'data_refresh' and not exists(select 1 from public.beagu_admin_audit_events a where a.actor_user_id=j.created_by
 and a.event_type=case j.action when 'prod_apply' then 'site_release_prod_direct_apply' else 'site_release_prod_rollback' end and a.outcome='success'
 and a.details->>'controller_sha'=j.normal_expected_controller and a.details->>'blob'=s.public_data_blob_sha
 and a.details->>'job_id'=p_job::text and a.details->>'from_sha'=j.from_sha
 and a.details->>'to_sha'=j.to_sha and a.details->>'version'=j.version))
 then return jsonb_build_object('error','approval_missing'); end if;
 update public.beagu_site_release_jobs_v1 set normal_publish_authorized_at=now(),
 normal_publish_artifact_id=p_artifact,normal_publish_artifact_digest=p_digest where id=p_job;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details)
 values(j.created_by,'site_release_normal_publish_permit_v1','success',
 jsonb_build_object('job_id',p_job,'controller_sha',p_controller,'run_id',p_run,'artifact_id',p_artifact,'artifact_digest',p_digest,'attempt',1));
 return jsonb_build_object('id',p_job,'controller_sha',p_controller,'run_id',p_run,'attempt',1,'artifact_id',p_artifact,'artifact_digest',p_digest);
 exception when unique_violation then return jsonb_build_object('error','artifact_already_used');
end $$;
revoke all on function public.beagu_release_authorize_publish_v1(uuid,text,bigint,integer,bigint,text) from public,anon,authenticated;
grant execute on function public.beagu_release_authorize_publish_v1(uuid,text,bigint,integer,bigint,text) to service_role;
commit;
