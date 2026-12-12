-- REVIEW ONLY: disposable fixture first. Not installed or wired to production.
begin;
alter table public.beagu_site_release_jobs_v1
 add column if not exists normal_controller_sha text,
 add column if not exists normal_run_id bigint,
 add column if not exists normal_claimed_at timestamptz;
create unique index if not exists beagu_normal_controller_once on public.beagu_site_release_jobs_v1(normal_controller_sha) where normal_controller_sha is not null;
create unique index if not exists beagu_normal_run_once on public.beagu_site_release_jobs_v1(normal_run_id) where normal_run_id is not null;
create or replace function public.beagu_release_claim_normal_v1(p_job uuid,p_base text,p_candidate text,p_blob text,p_controller text,p_run bigint,p_attempt integer)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare s public.beagu_site_release_state_v1%rowtype; j public.beagu_site_release_jobs_v1%rowtype;
begin
 if p_job is null or p_run is null or p_run<=0 or p_attempt is distinct from 1
 or p_base is null or p_base !~ '^[a-f0-9]{40}$' or p_candidate is null or p_candidate !~ '^[a-f0-9]{40}$'
 or p_blob is null or p_blob !~ '^[a-f0-9]{40}$' or p_controller is null or p_controller !~ '^[a-f0-9]{40}$'
 or p_controller in (p_base,p_candidate,'7ce3018d5cb26d876dd08d90bc8c4bc7ea6396f1','ecfcac62567177ae5e65ba856a9b6eedfe8fa3dc') or p_base=p_candidate
 then return jsonb_build_object('error','invalid_identity'); end if;
 select * into strict s from public.beagu_site_release_state_v1 where id=1 for update;
 select * into j from public.beagu_site_release_jobs_v1 where id=p_job for update;
 if not found or j.status<>'queued' or j.target<>'production' or j.action<>'prod_apply'
 or j.from_sha is distinct from p_base or j.to_sha is distinct from p_candidate or j.created_by is null
 or s.production_sha is distinct from p_base or s.draft_sha is distinct from p_candidate
 or s.draft_version is distinct from j.version or s.public_data_blob_sha is distinct from p_blob
 or (j.public_data_blob_sha is not null and j.public_data_blob_sha<>p_blob)
 or j.normal_controller_sha is not null or j.normal_run_id is not null or j.normal_claimed_at is not null
 or j.finished_at is not null then return jsonb_build_object('error','stale_or_unapproved_job'); end if;
 if j.dispatch_http_status is distinct from 200 or j.dispatch_outcome is distinct from 'dispatched'
 or j.dispatch_workflow_run_id is distinct from p_run or j.dispatch_result_at is null
 then return jsonb_build_object('error','dispatch_not_proven'); end if;
 if (select count(*) from public.beagu_site_release_jobs_v1 where status in ('queued','running'))<>1
 or exists(select 1 from public.beagu_site_release_history_v1 where job_id=p_job)
 or exists(select 1 from public.beagu_site_release_jobs_v1 where normal_controller_sha=p_controller or normal_run_id=p_run or repair_resume_controller_sha=p_controller or repair_resume_run_id=p_run::text)
 then return jsonb_build_object('error','identity_used_or_concurrent'); end if;
 if not exists(select 1 from public.beagu_admin_audit_events a where a.actor_user_id=j.created_by and a.event_type='site_release_prod_direct_apply' and a.outcome='success' and a.details->>'job_id'=p_job::text and a.details->>'from_sha'=p_base and a.details->>'to_sha'=p_candidate and a.details->>'version'=j.version)
 then return jsonb_build_object('error','approval_missing'); end if;
 update public.beagu_site_release_jobs_v1 set status='running',started_at=now(),public_data_blob_sha=p_blob,normal_controller_sha=p_controller,normal_run_id=p_run,normal_claimed_at=now() where id=p_job;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details) values(j.created_by,'site_release_normal_claim_v1','success',jsonb_build_object('job_id',p_job,'from_sha',p_base,'to_sha',p_candidate,'blob',p_blob,'run_id',p_run,'controller_sha',p_controller,'attempt',1));
 return jsonb_build_object('id',p_job,'run_id',p_run,'controller_sha',p_controller,'attempt',1,'production_sha',p_candidate,'public_data_blob_sha',p_blob);
end $$;
revoke all on function public.beagu_release_claim_normal_v1(uuid,text,text,text,text,bigint,integer) from public,anon,authenticated;
grant execute on function public.beagu_release_claim_normal_v1(uuid,text,text,text,text,bigint,integer) to service_role;
commit;
