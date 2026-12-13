\set ON_ERROR_STOP on
begin;
delete from public.beagu_site_release_jobs_v1 where action='prod_rollback';
update public.beagu_site_release_state_v1 set draft_sha=repeat('c',40),draft_version='v2.00.15' where id=1;
insert into public.beagu_site_release_jobs_v1(id,action,target,from_sha,to_sha,version,status,normal_expected_controller,dispatch_requested_at,created_by,dispatch_outcome,dispatch_http_status,dispatch_workflow_run_id,dispatch_result_at)
values('11111111-1111-4111-8111-111111111111','prod_apply','production','b73cf32f0a9845dd62524a76e209c73d6e271578',repeat('c',40),'v2.00.15','queued',repeat('d',40),now(),'00000000-0000-4000-8000-000000000001','dispatched',200,60000000000,now());
insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details)
values('00000000-0000-4000-8000-000000000001','site_release_prod_direct_apply','success',jsonb_build_object('controller_sha',repeat('d',40),'blob','d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3','job_id','11111111-1111-4111-8111-111111111111','from_sha','b73cf32f0a9845dd62524a76e209c73d6e271578','to_sha',repeat('c',40),'version','v2.00.15'));
do $$ begin
 if has_function_privilege('anon','public.beagu_release_fail_prepublish_v1(uuid,text,bigint,integer)','EXECUTE') or has_function_privilege('authenticated','public.beagu_release_fail_prepublish_v1(uuid,text,bigint,integer)','EXECUTE') or not has_function_privilege('service_role','public.beagu_release_fail_prepublish_v1(uuid,text,bigint,integer)','EXECUTE') then raise exception 'failure ACL';end if;
end $$;
set role service_role;
do $$ declare j constant uuid:='11111111-1111-4111-8111-111111111111'; b constant text:='b73cf32f0a9845dd62524a76e209c73d6e271578'; c constant text:=repeat('c',40); h constant text:=repeat('d',40); blob constant text:='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3'; dig constant text:='sha256:'||repeat('a',64);r jsonb;
begin
 if public.beagu_release_fail_prepublish_v1(j,h,60000000000,1)->>'error' is distinct from 'failure_lease_or_permit' then raise exception 'unclaimed failure';end if;
 r:=public.beagu_release_claim_normal_v1(j,b,c,blob,h,60000000000,1);if r->>'id' is distinct from j::text then raise exception 'claim %',r;end if;
 if public.beagu_release_fail_prepublish_v1(j,h,60000000001,1)->>'error' is distinct from 'failure_lease_or_permit' then raise exception 'wrong run';end if;
 if public.beagu_release_fail_prepublish_v1(j,h,60000000000,2)->>'error' is distinct from 'invalid_failure_identity' then raise exception 'wrong attempt';end if;
 begin
  r:=public.beagu_release_authorize_publish_v1(j,h,60000000000,1,42,dig);if r->>'id' is distinct from j::text then raise exception 'permit %',r;end if;
  if public.beagu_release_fail_prepublish_v1(j,h,60000000000,1)->>'error' is distinct from 'failure_lease_or_permit' then raise exception 'permitted failure';end if;
  raise exception using errcode='P9999',message='undo permit fixture';
 exception when sqlstate 'P9999' then null;end;
 r:=public.beagu_release_fail_prepublish_v1(j,h,60000000000,1);if r->>'ok' is distinct from 'true' then raise exception 'failure %',r;end if;
 if public.beagu_release_authorize_publish_v1(j,h,60000000000,1,42,dig)->>'error' is distinct from 'publish_lease_mismatch_or_used' then raise exception 'permit after terminal failure';end if;
 if public.beagu_release_fail_prepublish_v1(j,h,60000000000,1)->>'error' is distinct from 'failure_lease_or_permit' then raise exception 'replayed failure';end if;
 if (select production_sha from public.beagu_site_release_state_v1 where id=1) is distinct from b or exists(select 1 from public.beagu_site_release_history_v1 where job_id=j) or not exists(select 1 from public.beagu_site_release_jobs_v1 where id=j and status='failed' and error_code='prepublish_proven_failure' and finished_at is not null) or (select count(*) from public.beagu_admin_audit_events where event_type='site_release_normal_prepublish_failure_v1' and details->>'job_id'=j::text)<>1 then raise exception 'failure ledger';end if;
 raise notice 'PASS failure/permit mutual exclusion, ACL, original production, no history, single terminal audit';
end $$;
reset role;
rollback;
