\set ON_ERROR_STOP on
begin;
delete from public.beagu_site_release_history_v1 where action='prod_repair';
delete from public.beagu_site_release_jobs_v1 where action in ('prod_repair','prod_rollback');
do $test$
declare j constant uuid:='11111111-1111-4111-8111-111111111111'; actor constant uuid:='00000000-0000-4000-8000-000000000001'; b constant text:='b73cf32f0a9845dd62524a76e209c73d6e271578'; c constant text:=repeat('c',40); h constant text:=repeat('d',40); blob constant text:='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3'; r jsonb;
begin
 if has_function_privilege('anon','public.beagu_release_claim_normal_v1(uuid,text,text,text,text,bigint,integer)','EXECUTE') or has_function_privilege('authenticated','public.beagu_release_claim_normal_v1(uuid,text,text,text,text,bigint,integer)','EXECUTE') or not has_function_privilege('service_role','public.beagu_release_claim_normal_v1(uuid,text,text,text,text,bigint,integer)','EXECUTE') then raise exception 'ACL'; end if;
 update public.beagu_site_release_state_v1 set draft_sha=c,draft_version='v2.00.15' where id=1;
 insert into public.beagu_site_release_jobs_v1(id,action,target,from_sha,to_sha,version,status,normal_expected_controller,dispatch_requested_at,created_by,dispatch_outcome,dispatch_http_status,dispatch_workflow_run_id,dispatch_result_at) values(j,'prod_apply','production',b,c,'v2.00.15','queued',repeat('d',40),now(),actor,'dispatched',200,60000000000,now());
 if public.beagu_release_claim_normal_v1(j,b,c,blob,h,60000000001,1)->>'error' is distinct from 'dispatch_not_proven' then raise exception 'foreign dispatch'; end if;
 if public.beagu_release_claim_normal_v1(j,b,c,blob,h,60000000000,2)->>'error' is distinct from 'invalid_identity' then raise exception 'repeat attempt'; end if;
 if public.beagu_release_claim_normal_v1(j,b,c,blob,h,60000000000,1)->>'error' is distinct from 'approval_missing' then raise exception 'missing MFA audit'; end if;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details) values(actor,'site_release_prod_direct_apply','success',jsonb_build_object('controller_sha',repeat('d',40),'blob','d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3','job_id',j,'from_sha',b,'to_sha',c,'version','v2.00.15'));
 r:=public.beagu_release_claim_normal_v1(j,b,c,blob,h,60000000000,1);
 if r->>'id' is distinct from j::text or r->>'controller_sha' is distinct from h then raise exception 'lease %',r; end if;
 if public.beagu_release_claim_normal_v1(j,b,c,blob,h,60000000000,1)->>'error' is distinct from 'stale_or_unapproved_job' then raise exception 'replay'; end if;
 if not exists(select 1 from public.beagu_site_release_jobs_v1 where id=j and status='running' and normal_controller_sha=h and normal_run_id=60000000000 and public_data_blob_sha=blob) or exists(select 1 from public.beagu_site_release_history_v1 where job_id=j) or (select count(*) from public.beagu_admin_audit_events where event_type='site_release_normal_claim_v1')<>1 then raise exception 'atomic lease'; end if;
 if (select production_sha from public.beagu_site_release_state_v1 where id=1) is distinct from b then raise exception 'premature publication'; end if;
 raise notice 'PASS normal claim ACL, exact dispatch, original approval, single lease, no publication';
end $test$;
rollback;
