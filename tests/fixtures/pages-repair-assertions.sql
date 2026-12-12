\set ON_ERROR_STOP on
do $test$
declare
 v_sha constant text:='b73cf32f0a9845dd62524a76e209c73d6e271578';
 observed constant text:='118d4b49475e0a6f56b5d462e39ebeddb3ef6c1d';
 blob constant text:='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3';
 p jsonb:=jsonb_build_object('sha',v_sha,'observed_sha',observed,'data_blob_sha',blob);
 original uuid:='f654f04b-cd88-4d48-b9b8-eb0a9b56a169';
 j uuid; r jsonb;
begin
 if has_function_privilege('anon','public.beagu_release_transition_v2(text,jsonb)','execute') or has_function_privilege('authenticated','public.beagu_release_transition_v2(text,jsonb)','execute') or not has_function_privilege('service_role','public.beagu_release_transition_v2(text,jsonb)','execute') then raise exception 'ACL';end if;
 if public.beagu_release_transition_v2('repair_v20014',p||jsonb_build_object('observed_sha',v_sha))->>'error' is distinct from 'repair_scope_mismatch' then raise exception 'live scope';end if;
 if public.beagu_release_transition_v2('repair_v20014',p||jsonb_build_object('data_blob_sha',repeat('a',40)))->>'error' is distinct from 'repair_scope_mismatch' then raise exception 'data scope';end if;
 if public.beagu_release_transition_v2('repair_v20014',p)->>'error' is distinct from 'repair_original_approval_missing' then raise exception 'missing approval';end if;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details) values('00000000-0000-4000-8000-000000000001','site_release_prod_direct_apply','success',jsonb_build_object('job_id',original,'to_sha',v_sha));
 insert into public.beagu_site_release_jobs_v1(action,target,from_sha,to_sha,version) values('prod_apply','production',v_sha,repeat('c',40),'v2.00.15') returning id into j;
 if public.beagu_release_transition_v2('repair_v20014',p)->>'error' is distinct from 'release_in_progress' then raise exception 'active job isolation';end if;
 delete from public.beagu_site_release_jobs_v1 where id=j;
 r:=public.beagu_release_transition_v2('repair_v20014',p);j:=(r->>'id')::uuid;
 if j is null or not exists(select 1 from public.beagu_site_release_jobs_v1 where id=j and action='prod_repair' and status='queued' and from_sha=v_sha and to_sha=v_sha and public_data_blob_sha=blob) then raise exception 'exact repair job';end if;
 if not exists(select 1 from public.beagu_admin_audit_events where event_type='site_release_prod_repair' and details->>'original_approval_job_id'=original::text and details->>'replayed_original_approval'='true') then raise exception 'audit';end if;
 if public.beagu_release_transition_v2('complete',jsonb_build_object('job_id',j))->>'error' is distinct from 'job_not_running' then raise exception 'premature complete';end if;
 update public.beagu_site_release_jobs_v1 set status='running',public_data_blob_sha=repeat('a',40) where id=j;
 if public.beagu_release_transition_v2('complete',jsonb_build_object('job_id',j))->>'error' is distinct from 'repair_scope_mismatch' then raise exception 'completion data';end if;
 update public.beagu_site_release_jobs_v1 set public_data_blob_sha=blob where id=j;
 r:=public.beagu_release_transition_v2('complete',jsonb_build_object('job_id',j));if r->>'ok' is distinct from 'true' then raise exception 'completion %',r;end if;
 if not exists(select 1 from public.beagu_site_release_state_v1 where id=1 and production_sha=v_sha and production_version='v2.00.14' and draft_sha=v_sha and public_data_blob_sha=blob) then raise exception 'state changed';end if;
 if (select count(*) from public.beagu_site_release_history_v1)<>2 or not exists(select 1 from public.beagu_site_release_history_v1 where job_id=original and action='prod_apply' and from_sha=observed and to_sha=v_sha) or not exists(select 1 from public.beagu_site_release_history_v1 where job_id=j and action='prod_repair' and from_sha=v_sha and to_sha=v_sha) then raise exception 'history';end if;
 if public.beagu_release_transition_v2('repair_v20014',p)->>'error' is distinct from 'repair_already_recorded' then raise exception 'replay';end if;
 if public.beagu_release_transition_v2('complete',jsonb_build_object('job_id',j))->>'ok' is distinct from 'true' or (select count(*) from public.beagu_site_release_history_v1)<>2 then raise exception 'idempotent completion';end if;
 r:=public.beagu_release_transition_v2('enqueue',jsonb_build_object('action','prod_rollback','from_sha',v_sha,'to_sha',observed,'version','v2.00.13','summary','fixture rollback','created_by','00000000-0000-4000-8000-000000000001'));
 if r->>'id' is null then raise exception 'rollback must skip repair %',r;end if;
 raise notice 'PASS exact incident scope, original approval, active lock, ACL, audit, same SHA/blob, completion, history, replay and rollback';
end $test$;

set role service_role;
do $role$
begin
 if public.beagu_release_transition_v2('repair_v20014',jsonb_build_object('sha','b73cf32f0a9845dd62524a76e209c73d6e271578','observed_sha','118d4b49475e0a6f56b5d462e39ebeddb3ef6c1d','data_blob_sha','d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3'))->>'error' is distinct from 'release_in_progress' then raise exception 'service role transition guard';end if;
 raise notice 'PASS actual service_role execution';
end $role$;
reset role;
