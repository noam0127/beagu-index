-- REVIEW ONLY. No production installation or invocation without separate approval.
-- Called only by the server after the signed, provider-verified data-only preflight.
-- Existing jobs/state/history and service_role boundary; no new publisher.
begin;
alter table public.beagu_site_release_jobs_v1
 add column if not exists data_refresh_generator_run_id bigint,
 add column if not exists data_refresh_previous_blob text,
 add column if not exists data_refresh_previous_job_id uuid;
create unique index if not exists beagu_data_refresh_generator_once
 on public.beagu_site_release_jobs_v1(data_refresh_generator_run_id) where data_refresh_generator_run_id is not null;
create or replace function public.beagu_release_claim_data_refresh_v1(
 p_base text,p_version text,p_old_blob text,p_new_blob text,p_controller text,
 p_run bigint,p_attempt integer,p_generator_run bigint,p_previous_job uuid)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare s public.beagu_site_release_state_v1%rowtype;
 prev public.beagu_site_release_jobs_v1%rowtype;
 h public.beagu_site_release_history_v1%rowtype;
 j public.beagu_site_release_jobs_v1%rowtype;
begin
 if p_base is null or p_base !~ '^[a-f0-9]{40}$'
 or p_version is null or p_version !~ '^v[0-9]+\.[0-9]+\.[0-9]+(\.[0-9]+)?$'
 or p_old_blob is null or p_old_blob !~ '^[a-f0-9]{40}$'
 or p_new_blob is null or p_new_blob !~ '^[a-f0-9]{40}$' or p_old_blob=p_new_blob
 or p_controller is null or p_controller !~ '^[a-f0-9]{40}$' or p_controller=p_base
 or p_run is null or p_run<=0 or p_attempt is distinct from 1
 or p_generator_run is null or p_generator_run<=0 or p_generator_run=p_run
 or p_previous_job is null
 then return jsonb_build_object('error','invalid_refresh_identity'); end if;
 select * into strict s from public.beagu_site_release_state_v1 where id=1 for update;
 if s.production_sha is distinct from p_base or s.production_version is distinct from p_version
 or s.public_data_blob_sha is distinct from p_old_blob or s.draft_sha is distinct from p_base
 or s.draft_version is distinct from p_version
 then return jsonb_build_object('error','refresh_state_mismatch'); end if;
 if exists(select 1 from public.beagu_site_release_jobs_v1 where status in ('queued','running'))
 then return jsonb_build_object('error','release_in_progress'); end if;
 select * into h from public.beagu_site_release_history_v1 where target='production' order by deployed_at desc,id desc limit 1;
 if not found or h.job_id is distinct from p_previous_job or h.to_sha is distinct from p_base
 or h.version is distinct from p_version
 then return jsonb_build_object('error','refresh_previous_history_mismatch'); end if;
 select * into prev from public.beagu_site_release_jobs_v1 where id=p_previous_job;
 if not found or prev.status<>'deployed' or prev.target<>'production'
 or prev.to_sha is distinct from p_base or prev.version is distinct from p_version
 or prev.public_data_blob_sha is distinct from p_old_blob or prev.finished_at is null
 or coalesce(prev.normal_controller_sha,prev.repair_resume_controller_sha) is null
 or coalesce(prev.normal_controller_sha,prev.repair_resume_controller_sha)=p_controller
 then return jsonb_build_object('error','refresh_previous_publication_mismatch'); end if;
 if exists(select 1 from public.beagu_site_release_jobs_v1
  where normal_controller_sha=p_controller or normal_run_id=p_run
   or repair_resume_controller_sha=p_controller or repair_resume_run_id=p_run::text
   or dispatch_workflow_run_id=p_run or data_refresh_generator_run_id=p_generator_run)
 then return jsonb_build_object('error','refresh_identity_already_used'); end if;
 -- No fabricated human approval: this is the existing automatic data_refresh action.
 -- The generator/run/previous publication evidence is persisted in the same row.
 insert into public.beagu_site_release_jobs_v1(
  action,target,from_sha,to_sha,version,summary,status,public_data_blob_sha,started_at,
  normal_controller_sha,normal_run_id,normal_claimed_at,
  data_refresh_generator_run_id,data_refresh_previous_blob,data_refresh_previous_job_id)
 values('data_refresh','production',p_base,p_base,p_version,'공개 학교 목록 자동 갱신','running',
  p_new_blob,now(),p_controller,p_run,now(),p_generator_run,p_old_blob,p_previous_job)
 returning * into j;
 return jsonb_build_object('id',j.id,'action',j.action,'target',j.target,
  'production_sha',p_base,'version',p_version,'public_data_blob_sha',p_new_blob,
  'old_blob',p_old_blob,'controller_sha',p_controller,'run_id',p_run,'attempt',1,
  'generator_run_id',p_generator_run,'previous_job_id',p_previous_job);
 exception when unique_violation then return jsonb_build_object('error','refresh_identity_already_used');
end $$;
revoke all on function public.beagu_release_claim_data_refresh_v1(text,text,text,text,text,bigint,integer,bigint,uuid) from public,anon,authenticated;
grant execute on function public.beagu_release_claim_data_refresh_v1(text,text,text,text,text,bigint,integer,bigint,uuid) to service_role;
commit;
