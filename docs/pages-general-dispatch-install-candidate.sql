-- REVIEW ONLY. Existing dispatch columns; no new table, secret or permission expansion.
-- A reservation is consumed even if POST times out or its response cannot be stored.
-- Never re-dispatch an ambiguous job. Reconcile independently before any new job.
begin;
create or replace function public.beagu_release_reserve_normal_dispatch_v1(p_job uuid,p_candidate text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare s public.beagu_site_release_state_v1%rowtype; j public.beagu_site_release_jobs_v1%rowtype; reserved timestamptz;
begin
 if p_job is null or p_candidate is null or p_candidate !~ '^[a-f0-9]{40}$' then return jsonb_build_object('error','invalid_dispatch_identity');end if;
 select * into strict s from public.beagu_site_release_state_v1 where id=1 for update;
 select * into j from public.beagu_site_release_jobs_v1 where id=p_job for update;
 if not found or j.status<>'queued' or j.target<>'production' or j.action<>'prod_apply' or j.created_by is null
 or j.from_sha is distinct from s.production_sha or j.to_sha is distinct from p_candidate or s.draft_sha is distinct from p_candidate
 or j.version is distinct from s.draft_version or j.from_sha is null or j.from_sha=j.to_sha or j.finished_at is not null
 then return jsonb_build_object('error','dispatch_job_not_current');end if;
 if j.dispatch_requested_at is not null or j.dispatch_result_at is not null or j.dispatch_outcome is not null
 or j.dispatch_http_status is not null or j.dispatch_workflow_run_id is not null
 then return jsonb_build_object('error','dispatch_already_reserved');end if;
 if (select count(*) from public.beagu_site_release_jobs_v1 where status in ('queued','running'))<>1
 or exists(select 1 from public.beagu_site_release_history_v1 where job_id=p_job)
 then return jsonb_build_object('error','dispatch_job_conflict');end if;
 if not exists(select 1 from public.beagu_admin_audit_events a where a.actor_user_id=j.created_by and a.event_type='site_release_prod_direct_apply' and a.outcome='success'
 and a.details->>'job_id'=p_job::text and a.details->>'from_sha'=j.from_sha and a.details->>'to_sha'=j.to_sha and a.details->>'version'=j.version)
 then return jsonb_build_object('error','dispatch_approval_missing');end if;
 reserved:=clock_timestamp();
 update public.beagu_site_release_jobs_v1 set dispatch_requested_at=reserved where id=p_job;
 return jsonb_build_object('ok',true,'job_id',p_job,'candidate_sha',p_candidate,'reserved_at',reserved);
end $$;
create or replace function public.beagu_release_record_normal_dispatch_v1(p_job uuid,p_candidate text,p_reserved_at timestamptz,p_outcome text,p_http integer,p_run bigint)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare s public.beagu_site_release_state_v1%rowtype; j public.beagu_site_release_jobs_v1%rowtype;
begin
 if p_job is null or p_candidate is null or p_candidate !~ '^[a-f0-9]{40}$' or p_reserved_at is null
 or p_outcome is null or p_outcome not in ('dispatched','dispatch_unavailable','dispatch_auth_invalid','dispatch_github_rate_limited','dispatch_permission_denied','dispatch_request_rejected')
 or (p_http is not null and (p_http<100 or p_http>599))
 or (p_outcome='dispatched' and (p_http is distinct from 200 or p_run is null or p_run<=0 or p_run>9007199254740991))
 or (p_outcome<>'dispatched' and p_run is not null)
 or (p_outcome='dispatch_auth_invalid' and p_http is distinct from 401)
 or (p_outcome='dispatch_github_rate_limited' and coalesce(p_http,0) not in (403,429))
 or (p_outcome='dispatch_permission_denied' and p_http is distinct from 403)
 or (p_outcome='dispatch_request_rejected' and p_http is distinct from 422)
 then return jsonb_build_object('error','dispatch_result_invalid');end if;
 select * into strict s from public.beagu_site_release_state_v1 where id=1 for update;
 select * into j from public.beagu_site_release_jobs_v1 where id=p_job for update;
 if not found or j.status<>'queued' or j.target<>'production' or j.action<>'prod_apply' or j.created_by is null
 or j.from_sha is distinct from s.production_sha or j.to_sha is distinct from p_candidate or s.draft_sha is distinct from p_candidate
 or j.version is distinct from s.draft_version or j.finished_at is not null or j.dispatch_requested_at is distinct from p_reserved_at
 or j.dispatch_result_at is not null or j.dispatch_outcome is not null or j.dispatch_http_status is not null or j.dispatch_workflow_run_id is not null
 then return jsonb_build_object('error','dispatch_result_conflict');end if;
 if (select count(*) from public.beagu_site_release_jobs_v1 where status in ('queued','running'))<>1
 or exists(select 1 from public.beagu_site_release_history_v1 where job_id=p_job)
 or (p_run is not null and exists(select 1 from public.beagu_site_release_jobs_v1 where dispatch_workflow_run_id=p_run or normal_run_id=p_run or repair_resume_run_id=p_run::text))
 then return jsonb_build_object('error','dispatch_result_conflict');end if;
 if not exists(select 1 from public.beagu_admin_audit_events a where a.actor_user_id=j.created_by and a.event_type='site_release_prod_direct_apply' and a.outcome='success'
 and a.details->>'job_id'=p_job::text and a.details->>'from_sha'=j.from_sha and a.details->>'to_sha'=j.to_sha and a.details->>'version'=j.version)
 then return jsonb_build_object('error','dispatch_approval_missing');end if;
 update public.beagu_site_release_jobs_v1 set dispatch_outcome=p_outcome,dispatch_http_status=p_http,dispatch_workflow_run_id=p_run,dispatch_result_at=clock_timestamp() where id=p_job;
 return jsonb_build_object('ok',true,'job_id',p_job,'candidate_sha',p_candidate,'reserved_at',p_reserved_at,'outcome',p_outcome,'http_status',p_http,'run_id',p_run);
end $$;
revoke all on function public.beagu_release_reserve_normal_dispatch_v1(uuid,text) from public,anon,authenticated;
revoke all on function public.beagu_release_record_normal_dispatch_v1(uuid,text,timestamptz,text,integer,bigint) from public,anon,authenticated;
grant execute on function public.beagu_release_reserve_normal_dispatch_v1(uuid,text) to service_role;
grant execute on function public.beagu_release_record_normal_dispatch_v1(uuid,text,timestamptz,text,integer,bigint) to service_role;
commit;
