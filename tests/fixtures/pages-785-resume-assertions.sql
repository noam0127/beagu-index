\set ON_ERROR_STOP on
begin;
-- Disposable fixture only. Reset earlier fixture repair/rollback, preserving original approval.
delete from public.beagu_site_release_history_v1 where action='prod_repair';
delete from public.beagu_admin_audit_events where event_type='site_release_prod_repair';
delete from public.beagu_site_release_jobs_v1 where action in ('prod_repair','prod_rollback');
insert into public.beagu_site_release_jobs_v1(id,action,target,from_sha,to_sha,version,status,created_by,public_data_blob_sha)
 values('01683dfc-d806-4cbf-b994-0df3cd1a2dd0','prod_repair','production','b73cf32f0a9845dd62524a76e209c73d6e271578','b73cf32f0a9845dd62524a76e209c73d6e271578','v2.00.14','running','00000000-0000-4000-8000-000000000001','d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3');
do $test$
declare old constant text:='118d4b49475e0a6f56b5d462e39ebeddb3ef6c1d'; sha constant text:=repeat('c',40); j constant uuid:='01683dfc-d806-4cbf-b994-0df3cd1a2dd0'; r jsonb;
begin
 if has_function_privilege('anon','public.beagu_release_resume_785_v1(text,text,text)','EXECUTE') or has_function_privilege('authenticated','public.beagu_release_resume_785_v1(text,text,text)','EXECUTE') or not has_function_privilege('service_role','public.beagu_release_resume_785_v1(text,text,text)','EXECUTE') then raise exception 'resume ACL'; end if;
 if public.beagu_release_resume_785_v1('48930202354',sha,old)->>'error' is distinct from 'resume_scope_mismatch' then raise exception 'old run'; end if;
 if public.beagu_release_resume_785_v1('60000000000',sha,repeat('f',40))->>'error' is distinct from 'resume_scope_mismatch' then raise exception 'wrong public'; end if;
 if public.beagu_release_resume_785_v1('60000000000',sha,old)->>'error' is distinct from 'resume_original_approval_missing' then raise exception 'missing audit'; end if;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details) values('00000000-0000-4000-8000-000000000001','site_release_prod_repair','success',jsonb_build_object('job_id',j,'original_approval_job_id','f654f04b-cd88-4d48-b9b8-eb0a9b56a169','to_sha','b73cf32f0a9845dd62524a76e209c73d6e271578','replayed_original_approval',true));
 r:=public.beagu_release_resume_785_v1('60000000000',sha,old);
 if r->>'id' is distinct from j::text or r->>'run_id' is distinct from '60000000000' or r->>'controller_sha' is distinct from sha then raise exception 'lease %',r; end if;
 if public.beagu_release_resume_785_v1('60000000001',repeat('d',40),old)->>'error' is distinct from 'resume_already_reserved' then raise exception 'replay'; end if;
 if (select count(*) from public.beagu_site_release_jobs_v1 where status in ('queued','running'))<>1 or not exists(select 1 from public.beagu_site_release_jobs_v1 where id=j and status='running' and repair_resume_run_id='60000000000' and repair_resume_controller_sha=sha and repair_resume_claimed_at is not null) then raise exception 'job changed'; end if;
 if exists(select 1 from public.beagu_site_release_history_v1 where job_id=j) or (select count(*) from public.beagu_admin_audit_events where event_type='site_release_prod_repair_resume_785')<>1 then raise exception 'premature history or audit'; end if;
 raise notice 'PASS resume scope, original MFA, private ACL, atomic one-shot lease, same running job, no premature history';
end $test$;
set role service_role;
do $$ begin
 if public.beagu_release_resume_785_v1('60000000002',repeat('e',40),'118d4b49475e0a6f56b5d462e39ebeddb3ef6c1d')->>'error' is distinct from 'resume_already_reserved' then raise exception 'actual service role guard'; end if;
end $$;
reset role;
rollback;
