\set ON_ERROR_STOP on
-- Disposable database only; previous repair fixture simulates the completed #790.
begin;
delete from public.beagu_site_release_jobs_v1 where action='prod_rollback';
update public.beagu_site_release_jobs_v1 set
 repair_resume_controller_sha='7ce3018d5cb26d876dd08d90bc8c4bc7ea6396f1',
 repair_resume_run_id='48945662168',repair_resume_claimed_at=now(),finished_at=coalesce(finished_at,now())
 where action='prod_repair' and status='deployed';
do $test$
declare b constant text:='b73cf32f0a9845dd62524a76e209c73d6e271578'; v constant text:='v2.00.14';
 old constant text:='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3'; n constant text:='a6e90821c3b0145cf205eeebfa1519edf79340ec';
 h constant text:='1964d05dd9cf9d1b35415b79e8c3d8b156ef9194'; g constant bigint:=48960154204;
 prev uuid; r jsonb;
begin
 select id into strict prev from public.beagu_site_release_jobs_v1 where action='prod_repair' and status='deployed';
 if has_function_privilege('anon','public.beagu_release_claim_data_refresh_v1(text,text,text,text,text,bigint,integer,bigint,uuid)','EXECUTE') or has_function_privilege('authenticated','public.beagu_release_claim_data_refresh_v1(text,text,text,text,text,bigint,integer,bigint,uuid)','EXECUTE') or not has_function_privilege('service_role','public.beagu_release_claim_data_refresh_v1(text,text,text,text,text,bigint,integer,bigint,uuid)','EXECUTE') then raise exception 'refresh ACL'; end if;
 if public.beagu_release_claim_data_refresh_v1(b,v,old,n,h,60000000001,2,g,prev)->>'error' is distinct from 'invalid_refresh_identity' then raise exception 'repeat attempt'; end if;
 if public.beagu_release_claim_data_refresh_v1(b,v,old,old,h,60000000001,1,g,prev)->>'error' is distinct from 'invalid_refresh_identity' then raise exception 'unchanged blob'; end if;
 if public.beagu_release_claim_data_refresh_v1(b,v,repeat('a',40),n,h,60000000001,1,g,prev)->>'error' is distinct from 'refresh_state_mismatch' then raise exception 'stale old blob'; end if;
 if public.beagu_release_claim_data_refresh_v1(b,v,old,n,h,60000000001,1,g,'f654f04b-cd88-4d48-b9b8-eb0a9b56a169')->>'error' is distinct from 'refresh_previous_history_mismatch' then raise exception 'wrong history'; end if;
 if public.beagu_release_claim_data_refresh_v1(b,v,old,n,h,48945662168,1,g,prev)->>'error' is distinct from 'refresh_identity_already_used' then raise exception 'repair run reuse'; end if;
 update public.beagu_site_release_state_v1 set draft_sha=repeat('c',40) where id=1;
 if public.beagu_release_claim_data_refresh_v1(b,v,old,n,h,60000000001,1,g,prev)->>'error' is distinct from 'refresh_state_mismatch' then raise exception 'pending draft'; end if;
 update public.beagu_site_release_state_v1 set draft_sha=b where id=1;
 insert into public.beagu_site_release_jobs_v1(action,target,version,summary,status) values('prod_apply','production',v,'fixture','queued');
 if public.beagu_release_claim_data_refresh_v1(b,v,old,n,h,60000000001,1,g,prev)->>'error' is distinct from 'release_in_progress' then raise exception 'active conflict'; end if;
 delete from public.beagu_site_release_jobs_v1 where status='queued';
end $test$;
set role service_role;
do $test$
declare b constant text:='b73cf32f0a9845dd62524a76e209c73d6e271578'; v constant text:='v2.00.14';
 old constant text:='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3'; n constant text:='a6e90821c3b0145cf205eeebfa1519edf79340ec';
 h constant text:='1964d05dd9cf9d1b35415b79e8c3d8b156ef9194'; g constant bigint:=48960154204;
 prev uuid; j uuid; r jsonb;
begin
 select id into strict prev from public.beagu_site_release_jobs_v1 where action='prod_repair' and status='deployed';
 r:=public.beagu_release_claim_data_refresh_v1(b,v,old,n,h,60000000001,1,g,prev);j:=(r->>'id')::uuid;
 if j is null or r->>'action' is distinct from 'data_refresh' or r->>'production_sha' is distinct from b or r->>'public_data_blob_sha' is distinct from n then raise exception 'claim %',r; end if;
 if not exists(select 1 from public.beagu_site_release_jobs_v1 where id=j and status='running' and from_sha=b and to_sha=b and created_by is null and normal_controller_sha=h and normal_run_id=60000000001 and data_refresh_generator_run_id=g and data_refresh_previous_blob=old and data_refresh_previous_job_id=prev)
 or exists(select 1 from public.beagu_site_release_history_v1 where job_id=j)
 or not exists(select 1 from public.beagu_site_release_state_v1 where id=1 and production_sha=b and production_version=v and public_data_blob_sha=old)
 then raise exception 'atomic refresh must preserve old public ledger until ACK'; end if;
 if public.beagu_release_claim_data_refresh_v1(b,v,old,n,h,60000000002,1,g,prev)->>'error' is distinct from 'release_in_progress' then raise exception 'duplicate active'; end if;
 -- Simulate an interrupted run, not a successful publication. Identity still cannot be reused.
 update public.beagu_site_release_jobs_v1 set status='failed' where id=j;
 if public.beagu_release_claim_data_refresh_v1(b,v,old,n,repeat('e',40),60000000002,1,g,prev)->>'error' is distinct from 'refresh_identity_already_used' then raise exception 'generator reuse after failure'; end if;
 raise notice 'PASS data refresh actual service_role, history/active conflict, persisted one-shot generator/run, no premature ledger or history';
end $test$;
reset role;
rollback;
