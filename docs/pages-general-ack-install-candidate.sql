-- REVIEW ONLY. Only the independent, verified postflight may call this RPC.
-- SQL binds the evidence to the durable lease; it does not itself observe GitHub or the public site.
begin;
create or replace function public.beagu_release_ack_normal_v1(
 p_job uuid,p_controller text,p_run bigint,p_attempt integer,p_artifact bigint,p_digest text,p_hashes jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare s public.beagu_site_release_state_v1%rowtype; j public.beagu_site_release_jobs_v1%rowtype; f text;
begin
 if p_job is null or p_controller is null or p_controller !~ '^[a-f0-9]{40}$'
 or p_run is null or p_run<=0 or p_attempt is distinct from 1
 or p_artifact is null or p_artifact<=0 or p_digest is null or p_digest !~ '^sha256:[a-f0-9]{64}$'
 or p_hashes is null or jsonb_typeof(p_hashes) is distinct from 'object'
 then return jsonb_build_object('error','invalid_ack_identity'); end if;
 if (select count(*) from jsonb_object_keys(p_hashes))<>4 then return jsonb_build_object('error','invalid_ack_hashes');end if;
 foreach f in array array['release-info.json','index.html','levels.html','data/public-compare-school-directory-v1.json'] loop
  if jsonb_typeof(p_hashes->f) is distinct from 'string' or coalesce(p_hashes->>f,'') !~ '^[a-f0-9]{64}$' then return jsonb_build_object('error','invalid_ack_hashes');end if;
 end loop;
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
 or j.normal_publish_authorized_at is null or j.normal_publish_artifact_id is distinct from p_artifact
 or j.normal_publish_artifact_digest is distinct from p_digest
 then return jsonb_build_object('error','ack_lease_or_state_mismatch');end if;
 if (select count(*) from public.beagu_site_release_jobs_v1 where status in ('queued','running'))<>1
 or exists(select 1 from public.beagu_site_release_history_v1 where job_id=p_job)
 then return jsonb_build_object('error','ack_active_or_history_conflict');end if;
 if (j.action<>'data_refresh' and not exists(select 1 from public.beagu_admin_audit_events a where a.actor_user_id=j.created_by and a.event_type=case j.action when 'prod_apply' then 'site_release_prod_direct_apply' else 'site_release_prod_rollback' end and a.outcome='success'
 and a.details->>'controller_sha'=j.normal_expected_controller and a.details->>'blob'=s.public_data_blob_sha
 and a.details->>'job_id'=p_job::text and a.details->>'from_sha'=j.from_sha and a.details->>'to_sha'=j.to_sha and a.details->>'version'=j.version) )
 or not exists(select 1 from public.beagu_admin_audit_events a where a.actor_user_id is not distinct from j.created_by and a.event_type='site_release_normal_publish_permit_v1' and a.outcome='success'
 and a.details->>'job_id'=p_job::text and a.details->>'controller_sha'=p_controller and a.details->>'run_id'=p_run::text and a.details->>'artifact_id'=p_artifact::text and a.details->>'artifact_digest'=p_digest and a.details->>'attempt'='1')
 then return jsonb_build_object('error','ack_approval_or_permit_missing');end if;
 -- All three writes plus the proof audit are one transaction. No generic complete RPC.
 insert into public.beagu_site_release_history_v1(job_id,target,action,version,summary,from_sha,to_sha,deployed_url)
 values(j.id,j.target,j.action,j.version,j.summary,j.from_sha,j.to_sha,'https://baeguindex.com/');
 update public.beagu_site_release_state_v1 set production_sha=j.to_sha,production_version=j.version,public_data_blob_sha=j.public_data_blob_sha,updated_at=now() where id=1;
 update public.beagu_site_release_jobs_v1 set status='deployed',finished_at=now(),deployed_url='https://baeguindex.com/' where id=j.id;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details)
 values(j.created_by,'site_release_normal_ack_v1','success',jsonb_build_object('job_id',j.id,'controller_sha',p_controller,'run_id',p_run,'attempt',1,'artifact_id',p_artifact,'artifact_digest',p_digest,'from_sha',j.from_sha,'to_sha',j.to_sha,'version',j.version,'blob',j.public_data_blob_sha,'hashes',p_hashes));
 return jsonb_build_object('ok',true,'id',j.id,'controller_sha',p_controller,'run_id',p_run,'attempt',1,'production_sha',j.to_sha,'version',j.version,'artifact_id',p_artifact,'artifact_digest',p_digest,'url','https://baeguindex.com/');
 exception when unique_violation then return jsonb_build_object('error','ack_history_conflict');
end $$;
revoke all on function public.beagu_release_ack_normal_v1(uuid,text,bigint,integer,bigint,text,jsonb) from public,anon,authenticated;
grant execute on function public.beagu_release_ack_normal_v1(uuid,text,bigint,integer,bigint,text,jsonb) to service_role;
commit;
