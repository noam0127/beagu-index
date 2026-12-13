\set ON_ERROR_STOP on
begin;
delete from public.beagu_site_release_jobs_v1 where action='prod_rollback';
update public.beagu_site_release_state_v1 set draft_sha=repeat('c',40),draft_version='v2.00.15' where id=1;
insert into public.beagu_site_release_jobs_v1(id,action,target,from_sha,to_sha,version,status,normal_expected_controller,dispatch_requested_at,created_by,dispatch_outcome,dispatch_http_status,dispatch_workflow_run_id,dispatch_result_at)
values('11111111-1111-4111-8111-111111111111','prod_apply','production','b73cf32f0a9845dd62524a76e209c73d6e271578',repeat('c',40),'v2.00.15','queued',repeat('d',40),now(),'00000000-0000-4000-8000-000000000001','dispatched',200,60000000000,now());
insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details)
values('00000000-0000-4000-8000-000000000001','site_release_prod_direct_apply','success',
jsonb_build_object('controller_sha',repeat('d',40),'blob','d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3','job_id','11111111-1111-4111-8111-111111111111','from_sha','b73cf32f0a9845dd62524a76e209c73d6e271578','to_sha',repeat('c',40),'version','v2.00.15'));
do $test$
begin
 if has_function_privilege('anon','public.beagu_release_ack_normal_v1(uuid,text,bigint,integer,bigint,text,jsonb)','EXECUTE')
 or has_function_privilege('authenticated','public.beagu_release_ack_normal_v1(uuid,text,bigint,integer,bigint,text,jsonb)','EXECUTE')
 or not has_function_privilege('service_role','public.beagu_release_ack_normal_v1(uuid,text,bigint,integer,bigint,text,jsonb)','EXECUTE')
 then raise exception 'ACK ACL';end if;
end $test$;
set role service_role;
do $test$
declare j constant uuid:='11111111-1111-4111-8111-111111111111'; b constant text:='b73cf32f0a9845dd62524a76e209c73d6e271578'; c constant text:=repeat('c',40); h constant text:=repeat('d',40);
 blob constant text:='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3'; dig constant text:='sha256:'||repeat('a',64);
 hashes constant jsonb:=jsonb_build_object('release-info.json',repeat('1',64),'index.html',repeat('2',64),'levels.html',repeat('3',64),'data/public-compare-school-directory-v1.json',repeat('4',64)); r jsonb;
begin
 if public.beagu_release_ack_normal_v1(j,h,60000000000,1,42,dig,hashes)->>'error' is distinct from 'ack_lease_or_state_mismatch' then raise exception 'unclaimed ACK';end if;
 r:=public.beagu_release_claim_normal_v1(j,b,c,blob,h,60000000000,1);
 if r->>'id' is distinct from j::text then raise exception 'claim %',r;end if;
 if public.beagu_release_ack_normal_v1(j,h,60000000000,1,42,dig,hashes)->>'error' is distinct from 'ack_lease_or_state_mismatch' then raise exception 'unpermitted ACK';end if;
 r:=public.beagu_release_authorize_publish_v1(j,h,60000000000,1,42,dig);
 if r->>'id' is distinct from j::text then raise exception 'permit %',r;end if;
 if public.beagu_release_ack_normal_v1(j,h,60000000001,1,42,dig,hashes)->>'error' is distinct from 'ack_lease_or_state_mismatch' then raise exception 'foreign run';end if;
 if public.beagu_release_ack_normal_v1(j,h,60000000000,2,42,dig,hashes)->>'error' is distinct from 'invalid_ack_identity' then raise exception 'attempt';end if;
 if public.beagu_release_ack_normal_v1(j,h,60000000000,1,43,dig,hashes)->>'error' is distinct from 'ack_lease_or_state_mismatch' then raise exception 'foreign artifact';end if;
 if public.beagu_release_ack_normal_v1(j,h,60000000000,1,42,'sha256:'||repeat('b',64),hashes)->>'error' is distinct from 'ack_lease_or_state_mismatch' then raise exception 'foreign digest';end if;
 if public.beagu_release_ack_normal_v1(j,h,60000000000,1,42,dig,hashes-'levels.html')->>'error' is distinct from 'invalid_ack_hashes' then raise exception 'missing hash';end if;
 if public.beagu_release_ack_normal_v1(j,h,60000000000,1,42,dig,hashes||jsonb_build_object('levels.html',42))->>'error' is distinct from 'invalid_ack_hashes' then raise exception 'wrong hash type';end if;
 update public.beagu_site_release_state_v1 set draft_sha=repeat('f',40) where id=1;
 if public.beagu_release_ack_normal_v1(j,h,60000000000,1,42,dig,hashes)->>'error' is distinct from 'ack_lease_or_state_mismatch' then raise exception 'stale draft';end if;
 update public.beagu_site_release_state_v1 set draft_sha=c where id=1;
 if (select production_sha from public.beagu_site_release_state_v1 where id=1) is distinct from b or exists(select 1 from public.beagu_site_release_history_v1 where job_id=j) then raise exception 'premature ACK';end if;
 r:=public.beagu_release_ack_normal_v1(j,h,60000000000,1,42,dig,hashes);
 if r->>'ok' is distinct from 'true' or r->>'production_sha' is distinct from c then raise exception 'ACK %',r;end if;
 if not exists(select 1 from public.beagu_site_release_state_v1 where id=1 and production_sha=c and production_version='v2.00.15' and public_data_blob_sha=blob)
 or not exists(select 1 from public.beagu_site_release_jobs_v1 where id=j and status='deployed' and finished_at is not null)
 or (select count(*) from public.beagu_site_release_history_v1 where job_id=j and from_sha=b and to_sha=c)<>1
 or (select count(*) from public.beagu_admin_audit_events where event_type='site_release_normal_ack_v1' and details->>'job_id'=j::text and details->'hashes'=hashes)<>1
 then raise exception 'atomic ACK ledger/history/proof';end if;
 if public.beagu_release_ack_normal_v1(j,h,60000000000,1,42,dig,hashes)->>'error' is distinct from 'ack_lease_or_state_mismatch' then raise exception 'replay ACK';end if;
 raise notice 'PASS exact ACK after permit, service_role, stale state, one history, proof audit and replay rejection';
end $test$;
reset role;
rollback;
