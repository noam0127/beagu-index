-- REVIEW ONLY. One-time same-job recovery after #785 HTTP 404; owner approval required.
begin;
alter table public.beagu_site_release_jobs_v1
 add column if not exists repair_resume_run_id text,
 add column if not exists repair_resume_controller_sha text,
 add column if not exists repair_resume_claimed_at timestamptz;
create or replace function public.beagu_release_resume_785_v1(p_run_id text,p_controller_sha text,p_observed_sha text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare
 s public.beagu_site_release_state_v1%rowtype;
 j public.beagu_site_release_jobs_v1%rowtype;
 o public.beagu_site_release_jobs_v1%rowtype;
 repair_id constant uuid:='01683dfc-d806-4cbf-b994-0df3cd1a2dd0';
 original_id constant uuid:='f654f04b-cd88-4d48-b9b8-eb0a9b56a169';
 cur constant text:='b73cf32f0a9845dd62524a76e209c73d6e271578';
 old constant text:='118d4b49475e0a6f56b5d462e39ebeddb3ef6c1d';
 blob constant text:='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3';
begin
 select * into strict s from public.beagu_site_release_state_v1 where id=1 for update;
 if p_run_id is null or p_run_id !~ '^[1-9][0-9]{0,19}$' or p_run_id='48930202354'
  or p_controller_sha is null or p_controller_sha !~ '^[a-f0-9]{40}$'
  or p_controller_sha in (cur,old,'ecfcac62567177ae5e65ba856a9b6eedfe8fa3dc','fd85a77fa465c96dcb3f1c2ea6af98e83d8d5ce6','74d2d99108bc95fba80688a0d2cfa356cd49ac73')
  or p_observed_sha is distinct from old or s.production_sha is distinct from cur
  or s.production_version is distinct from 'v2.00.14' or s.public_data_blob_sha is distinct from blob
 then return jsonb_build_object('error','resume_scope_mismatch'); end if;
 select * into j from public.beagu_site_release_jobs_v1 where id=repair_id for update;
 if not found or j.action<>'prod_repair' or j.target<>'production' or j.status<>'running'
  or j.to_sha is distinct from cur or j.from_sha is distinct from cur or j.version is distinct from 'v2.00.14'
  or j.public_data_blob_sha is distinct from blob or j.finished_at is not null or j.created_by is null
 then return jsonb_build_object('error','resume_job_mismatch'); end if;
 if j.repair_resume_run_id is not null or j.repair_resume_controller_sha is not null or j.repair_resume_claimed_at is not null
 then return jsonb_build_object('error','resume_already_reserved'); end if;
 if (select count(*) from public.beagu_site_release_jobs_v1 where status in ('queued','running'))<>1
  or exists(select 1 from public.beagu_site_release_history_v1 where job_id=repair_id)
 then return jsonb_build_object('error','resume_concurrent_or_completed'); end if;
 select * into o from public.beagu_site_release_jobs_v1 where id=original_id;
 if not found or o.action<>'prod_apply' or o.target<>'production' or o.status<>'deployed'
  or o.from_sha is distinct from old or o.to_sha is distinct from cur or o.version is distinct from 'v2.00.14'
  or o.public_data_blob_sha is distinct from blob or o.created_by is distinct from j.created_by
  or not exists(select 1 from public.beagu_site_release_history_v1 h where h.job_id=original_id and h.target='production' and h.action='prod_apply' and h.to_sha=cur)
  or not exists(select 1 from public.beagu_admin_audit_events a where a.actor_user_id=j.created_by and a.event_type='site_release_prod_direct_apply' and a.outcome='success' and a.details->>'job_id'=original_id::text and a.details->>'to_sha'=cur)
  or not exists(select 1 from public.beagu_admin_audit_events a where a.actor_user_id=j.created_by and a.event_type='site_release_prod_repair' and a.outcome='success' and a.details->>'job_id'=repair_id::text and a.details->>'original_approval_job_id'=original_id::text and a.details->>'to_sha'=cur and a.details->>'replayed_original_approval'='true')
 then return jsonb_build_object('error','resume_original_approval_missing'); end if;
 update public.beagu_site_release_jobs_v1 set repair_resume_run_id=p_run_id,repair_resume_controller_sha=p_controller_sha,repair_resume_claimed_at=now() where id=repair_id;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details)
 values(j.created_by,'site_release_prod_repair_resume_785','success',jsonb_build_object('job_id',repair_id,'original_approval_job_id',original_id,'previous_failed_run','48930202354','previous_artifact','16596923364','run_id',p_run_id,'controller_sha',p_controller_sha,'to_sha',cur,'observed_sha',old,'same_job',true));
 return jsonb_build_object('id',repair_id,'run_id',p_run_id,'controller_sha',p_controller_sha,'attempt',1);
end $$;
revoke all on function public.beagu_release_resume_785_v1(text,text,text) from public,anon,authenticated;
grant execute on function public.beagu_release_resume_785_v1(text,text,text) to service_role;
commit;
