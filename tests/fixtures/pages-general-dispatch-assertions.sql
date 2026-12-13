\set ON_ERROR_STOP on
begin;
delete from public.beagu_site_release_history_v1 where action='prod_repair';
delete from public.beagu_site_release_jobs_v1 where action in ('prod_repair','prod_rollback');
do $test$
declare j constant uuid:='11111111-1111-4111-8111-111111111111'; actor constant uuid:='00000000-0000-4000-8000-000000000001'; b constant text:='b73cf32f0a9845dd62524a76e209c73d6e271578'; c constant text:=repeat('c',40); h constant text:=repeat('d',40); blob constant text:='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3'; r jsonb; ts timestamptz;
begin
 if has_function_privilege('anon','public.beagu_release_reserve_normal_dispatch_v1(uuid,text)','EXECUTE') or has_function_privilege('authenticated','public.beagu_release_record_normal_dispatch_v1(uuid,text,timestamptz,text,integer,bigint)','EXECUTE') or not has_function_privilege('service_role','public.beagu_release_reserve_normal_dispatch_v1(uuid,text)','EXECUTE') or not has_function_privilege('service_role','public.beagu_release_record_normal_dispatch_v1(uuid,text,timestamptz,text,integer,bigint)','EXECUTE') then raise exception 'dispatch ACL';end if;
 update public.beagu_site_release_state_v1 set draft_sha=c,draft_version='v2.00.15' where id=1;
 insert into public.beagu_site_release_jobs_v1(id,action,target,from_sha,to_sha,version,status,normal_expected_controller,public_data_blob_sha,created_by) values(j,'prod_apply','production',b,c,'v2.00.15','queued',h,blob,actor);
 if public.beagu_release_reserve_normal_dispatch_v1(j,c)->>'error' is distinct from 'dispatch_approval_missing' then raise exception 'missing approval accepted';end if;
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details) values(actor,'site_release_prod_direct_apply','success',jsonb_build_object('controller_sha',repeat('d',40),'blob','d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3','job_id',j,'from_sha',b,'to_sha',c,'version','v2.00.15'));
 r:=public.beagu_release_reserve_normal_dispatch_v1(j,c);
 if r->>'ok' is distinct from 'true' or r->>'job_id' is distinct from j::text then raise exception 'reservation %',r;end if;
 ts:=(r->>'reserved_at')::timestamptz;
 if public.beagu_release_reserve_normal_dispatch_v1(j,c)->>'error' is distinct from 'dispatch_already_reserved' then raise exception 'repeat reservation accepted';end if;
 if public.beagu_release_claim_normal_v1(j,b,c,blob,h,60000000000,1)->>'error' is distinct from 'dispatch_not_proven' then raise exception 'claim before result';end if;
 if public.beagu_release_record_normal_dispatch_v1(j,c,ts-interval '1 microsecond','dispatched',200,60000000000)->>'error' is distinct from 'dispatch_result_conflict' then raise exception 'foreign reservation accepted';end if;
 if public.beagu_release_record_normal_dispatch_v1(j,c,ts,'dispatched',204,60000000000)->>'error' is distinct from 'dispatch_result_invalid' then raise exception '204 proof accepted';end if;
 if public.beagu_release_record_normal_dispatch_v1(j,c,ts,'dispatched',200,null)->>'error' is distinct from 'dispatch_result_invalid' then raise exception 'missing run accepted';end if;
 r:=public.beagu_release_record_normal_dispatch_v1(j,c,ts,'dispatched',200,60000000000);
 if r->>'ok' is distinct from 'true' or r->>'run_id' is distinct from '60000000000' or (r->>'reserved_at')::timestamptz is distinct from ts then raise exception 'dispatch result %',r;end if;
 if public.beagu_release_record_normal_dispatch_v1(j,c,ts,'dispatched',200,60000000001)->>'error' is distinct from 'dispatch_result_conflict' then raise exception 'second result accepted';end if;
 r:=public.beagu_release_claim_normal_v1(j,b,c,blob,h,60000000000,1);
 if r->>'id' is distinct from j::text then raise exception 'bound claim %',r;end if;
 if (select production_sha from public.beagu_site_release_state_v1 where id=1) is distinct from b or exists(select 1 from public.beagu_site_release_history_v1 where job_id=j) then raise exception 'premature publication';end if;
 raise notice 'PASS dispatch original approval, permanent reservation, exact result, one claim and no publication';
end $test$;
rollback;
begin;
delete from public.beagu_site_release_history_v1 where action='prod_repair';
delete from public.beagu_site_release_jobs_v1 where action in ('prod_repair','prod_rollback');
do $test$
declare j constant uuid:='22222222-2222-4222-8222-222222222222'; actor constant uuid:='00000000-0000-4000-8000-000000000001'; b constant text:='b73cf32f0a9845dd62524a76e209c73d6e271578'; c constant text:=repeat('c',40); h constant text:=repeat('d',40); blob constant text:='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3'; r jsonb; ts timestamptz;
begin
 update public.beagu_site_release_state_v1 set draft_sha=c,draft_version='v2.00.15' where id=1;
 insert into public.beagu_site_release_jobs_v1(id,action,target,from_sha,to_sha,version,status,normal_expected_controller,public_data_blob_sha,created_by) values(j,'prod_apply','production',b,c,'v2.00.15','queued',h,blob,actor);
 insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details) values(actor,'site_release_prod_direct_apply','success',jsonb_build_object('controller_sha',repeat('d',40),'blob','d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3','job_id',j,'from_sha',b,'to_sha',c,'version','v2.00.15'));
 ts:=(public.beagu_release_reserve_normal_dispatch_v1(j,c)->>'reserved_at')::timestamptz;
 r:=public.beagu_release_record_normal_dispatch_v1(j,c,ts,'dispatch_unavailable',204,null);
 if r->>'ok' is distinct from 'true' then raise exception 'ambiguous record %',r;end if;
 if public.beagu_release_reserve_normal_dispatch_v1(j,c)->>'error' is distinct from 'dispatch_already_reserved' then raise exception 'ambiguous retry accepted';end if;
 if public.beagu_release_claim_normal_v1(j,b,c,blob,h,60000000000,1)->>'error' is distinct from 'dispatch_not_proven' then raise exception 'ambiguous claim accepted';end if;
 if not exists(select 1 from public.beagu_site_release_jobs_v1 where id=j and status='queued' and dispatch_http_status=204 and dispatch_workflow_run_id is null) then raise exception 'ambiguous job lost';end if;
 raise notice 'PASS ambiguous 204 preserved for owner reconciliation, no retry or claim';
end $test$;
rollback;
