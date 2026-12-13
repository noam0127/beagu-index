-- REVIEW ONLY: disposable fixture first. Not installed or wired to production.
begin;
alter table public.beagu_site_release_jobs_v1
 add column if not exists normal_controller_sha text,
 add column if not exists normal_run_id bigint,
 add column if not exists normal_claimed_at timestamptz;
create unique index if not exists beagu_normal_controller_once on public.beagu_site_release_jobs_v1(normal_controller_sha) where normal_controller_sha is not null;
create unique index if not exists beagu_normal_run_once on public.beagu_site_release_jobs_v1(normal_run_id) where normal_run_id is not null;
-- All stages run under the same state -> job lock order. Never use a mutable
-- draft as rollback evidence, or represent an automatic refresh as an owner.
alter table public.beagu_site_release_jobs_v1
 add column if not exists normal_expected_controller text,
 add column if not exists data_refresh_generator_run_id bigint,
 add column if not exists data_refresh_previous_blob text,
 add column if not exists data_refresh_previous_job_id uuid;

create or replace function public.beagu_release_route_current_v1(
 j public.beagu_site_release_jobs_v1,s public.beagu_site_release_state_v1)
returns boolean language sql stable security invoker set search_path=pg_catalog,public as $$
 select coalesce(j.target='production' and j.from_sha=s.production_sha and j.version is not null and
  case j.action
   when 'prod_apply' then j.created_by is not null and j.to_sha<>j.from_sha
     and j.to_sha=s.draft_sha and j.version=s.draft_version
   when 'prod_rollback' then j.created_by is not null and j.to_sha<>j.from_sha and
     (select h.from_sha=j.to_sha and h.to_sha=j.from_sha from public.beagu_site_release_history_v1 h
      where h.target='production' and h.action not in ('data_refresh','prod_repair')
      order by h.deployed_at desc,h.id desc limit 1) and
     exists(select from public.beagu_site_release_history_v1 h where h.target='production'
       and h.to_sha=j.to_sha and h.version=j.version and h.action not in ('data_refresh','prod_repair'))
   when 'data_refresh' then j.created_by is null and j.from_sha=j.to_sha and j.version=s.production_version
     and s.draft_sha=s.production_sha and s.draft_version=s.production_version
     and j.data_refresh_previous_blob=s.public_data_blob_sha and j.public_data_blob_sha<>s.public_data_blob_sha
     and j.data_refresh_generator_run_id>0 and j.data_refresh_generator_run_id<>j.normal_run_id
     and j.dispatch_requested_at is null and j.dispatch_result_at is null and j.dispatch_outcome is null
     and j.dispatch_http_status is null and j.dispatch_workflow_run_id is null
     and j.data_refresh_previous_job_id=(select job_id from public.beagu_site_release_history_v1
       where target='production' order by deployed_at desc,id desc limit 1)
   else false end,false)
$$;
revoke all on function public.beagu_release_route_current_v1(public.beagu_site_release_jobs_v1,public.beagu_site_release_state_v1) from public,anon,authenticated;
grant execute on function public.beagu_release_route_current_v1(public.beagu_site_release_jobs_v1,public.beagu_site_release_state_v1) to service_role;

-- This wrapper is reached only after the existing owner, active AAL2, exact
-- candidate and controller prechecks. Enqueue and approval audit commit together.
create or replace function public.beagu_release_enqueue_approved_v1(
 p_job jsonb,p_controller text,p_blob text,p_quick boolean,p_draft text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare s public.beagu_site_release_state_v1%rowtype; j public.beagu_site_release_jobs_v1%rowtype;
 r jsonb; actor uuid:=(p_job->>'created_by')::uuid;
begin
 select * into strict s from public.beagu_site_release_state_v1 where id=1 for update;
 if actor is null or p_controller is null or p_controller !~ '^[a-f0-9]{40}$'
 or p_blob is null or p_blob is distinct from s.public_data_blob_sha
 or p_controller in (s.production_sha,p_job->>'to_sha') or s.production_sha is null
 or s.production_sha is distinct from p_job->>'from_sha' or s.draft_sha is distinct from p_draft
 or p_job->>'target' is distinct from 'production' or p_quick is null
 or (p_quick and p_job->>'action' is distinct from 'prod_apply')
 or coalesce(p_job->>'version','') !~ '^v[0-9]+\.[0-9]+\.[0-9]+(\.[0-9]+)?$'
 or (p_job->>'action'='prod_apply' and p_job->>'version'=s.production_version)
 or exists(select 1 from public.beagu_site_release_jobs_v1 where status in ('queued','running')
   or normal_controller_sha=p_controller or normal_expected_controller=p_controller or repair_resume_controller_sha=p_controller)
 then return jsonb_build_object('error','controller_or_approval_conflict');end if;
 if p_quick then
  r:=public.beagu_release_transition_v2('register',jsonb_build_object('base',s.production_sha,
     'expected_draft',s.draft_sha,'sha',p_job->>'to_sha','version',p_job->>'version','summary',p_job->>'summary'));
  if r?'error' then return r;end if;
  select * into strict s from public.beagu_site_release_state_v1 where id=1;
  insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details)
   values(actor,'site_release_register_direct','success',jsonb_build_object('sha',s.draft_sha,'version',s.draft_version,'base',s.production_sha));
 end if;
 r:=public.beagu_release_transition_v2('enqueue',p_job);
 if r?'error' then raise exception 'enqueue_conflict';end if;
 update public.beagu_site_release_jobs_v1 set normal_expected_controller=p_controller, public_data_blob_sha=p_blob
  where id=(r->>'id')::uuid and status='queued' returning * into strict j;
 if not public.beagu_release_route_current_v1(j,s) then raise exception 'invalid_release_route';end if;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details)
 values(actor,case j.action when 'prod_apply' then 'site_release_prod_direct_apply' else 'site_release_prod_rollback' end,
  'success',jsonb_build_object('job_id',j.id,'target',j.target,'from_sha',j.from_sha,'to_sha',j.to_sha,
   'version',j.version,'controller_sha',p_controller,'blob',p_blob));
 return r;
end $$;
revoke all on function public.beagu_release_enqueue_approved_v1(jsonb,text,text,boolean,text) from public,anon,authenticated;
grant execute on function public.beagu_release_enqueue_approved_v1(jsonb,text,text,boolean,text) to service_role;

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
 if not found or j.status<>'queued' or j.target<>'production' or j.action not in ('prod_apply','prod_rollback')
 or j.from_sha is distinct from p_base or j.to_sha is distinct from p_candidate or j.created_by is null
 or s.production_sha is distinct from p_base or not public.beagu_release_route_current_v1(j,s)
 or j.normal_expected_controller is distinct from p_controller or s.public_data_blob_sha is distinct from p_blob
 or (j.public_data_blob_sha is not null and j.public_data_blob_sha<>p_blob)
 or j.normal_controller_sha is not null or j.normal_run_id is not null or j.normal_claimed_at is not null
 or j.finished_at is not null then return jsonb_build_object('error','stale_or_unapproved_job'); end if;
 if j.dispatch_requested_at is null or j.dispatch_http_status is distinct from 200 or j.dispatch_outcome is distinct from 'dispatched'
 or j.dispatch_workflow_run_id is distinct from p_run or j.dispatch_result_at is null
 then return jsonb_build_object('error','dispatch_not_proven'); end if;
 if (select count(*) from public.beagu_site_release_jobs_v1 where status in ('queued','running'))<>1
 or exists(select 1 from public.beagu_site_release_history_v1 where job_id=p_job)
 or exists(select 1 from public.beagu_site_release_jobs_v1 where normal_controller_sha=p_controller or normal_run_id=p_run or repair_resume_controller_sha=p_controller or repair_resume_run_id=p_run::text)
 then return jsonb_build_object('error','identity_used_or_concurrent'); end if;
 if not exists(select 1 from public.beagu_admin_audit_events a where a.actor_user_id=j.created_by and a.event_type=case j.action when 'prod_apply' then 'site_release_prod_direct_apply' else 'site_release_prod_rollback' end and a.outcome='success' and a.details->>'controller_sha'=j.normal_expected_controller and a.details->>'blob'=s.public_data_blob_sha
 and a.details->>'job_id'=p_job::text and a.details->>'from_sha'=p_base and a.details->>'to_sha'=p_candidate and a.details->>'version'=j.version)
 then return jsonb_build_object('error','approval_missing'); end if;
 update public.beagu_site_release_jobs_v1 set status='running',started_at=now(),public_data_blob_sha=p_blob,normal_controller_sha=p_controller,normal_run_id=p_run,normal_claimed_at=now() where id=p_job;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details) values(j.created_by,'site_release_normal_claim_v1','success',jsonb_build_object('job_id',p_job,'from_sha',p_base,'to_sha',p_candidate,'blob',p_blob,'run_id',p_run,'controller_sha',p_controller,'attempt',1));
 return jsonb_build_object('id',p_job,'run_id',p_run,'controller_sha',p_controller,'attempt',1,'production_sha',p_candidate,'public_data_blob_sha',p_blob);
end $$;
revoke all on function public.beagu_release_claim_normal_v1(uuid,text,text,text,text,bigint,integer) from public,anon,authenticated;
grant execute on function public.beagu_release_claim_normal_v1(uuid,text,text,text,text,bigint,integer) to service_role;
commit;
