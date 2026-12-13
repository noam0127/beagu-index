-- Only in a disposable fixture. Simulate three independent first attempts.
\set ON_ERROR_STOP on
begin;
delete from public.beagu_site_release_history_v1 where action='prod_repair';
delete from public.beagu_site_release_jobs_v1 where action in ('prod_repair','prod_rollback');
update public.beagu_site_release_state_v1 set draft_sha=production_sha,draft_version=production_version where id=1;
set role service_role;
do $test$
declare
 b constant text:='b73cf32f0a9845dd62524a76e209c73d6e271578';
 c constant text:='7f16abf45bbfed06275f229aa79e28bc486fdc62';
 blob constant text:='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3';
 actor constant uuid:='00000000-0000-4000-8000-000000000001';
 r jsonb; approval jsonb; jid uuid; prev uuid; expected text; dest text; base text; version text;
 h text; art bigint; run bigint; dig text; ts timestamptz; i int;
 hashes jsonb:=jsonb_build_object('release-info.json',repeat('a',64),'index.html',repeat('b',64),
  'levels.html',repeat('c',64),'data/public-compare-school-directory-v1.json',repeat('d',64));
begin
 if has_function_privilege('anon','public.beagu_release_enqueue_approved_v1(jsonb,text,text,boolean,text)','EXECUTE')
 or has_function_privilege('authenticated','public.beagu_release_previous_publication_v1()','EXECUTE')
 then raise exception 'unsafe ACL';end if;
 for i in 1..3 loop
  h:=repeat(i::text,40); run:=60000000100+i; art:=70000000100+i;dig:='sha256:'||repeat(i::text,64);
  base:=case when i=1 then b else c end;dest:=case when i=3 then b else c end;
  expected:=case when i=1 then blob else repeat('a',40) end;
  version:=case when i=3 then 'v2.00.14' else 'v2.00.15' end;
  if i=2 then
   r:=public.beagu_release_previous_publication_v1();
   if r->0->>'previous_job_id' is distinct from prev::text or r->0->>'completion_matches' is distinct from 'true'
   then raise exception 'previous proof %',r;end if;
   r:=public.beagu_release_claim_data_refresh_v1(c,version,blob,expected,h,run,1,61000000100,prev);
   jid:=(r->>'id')::uuid;
   if jid is null or r->>'action'<>'data_refresh' then raise exception 'schedule %',r;end if;
   if public.beagu_release_reserve_normal_dispatch_v1(jid,c)->>'error' is null then raise exception 'schedule adopted by dispatch';end if;
  else
   approval:=jsonb_build_object('from_sha',base,'to_sha',dest,'target','production','created_by',actor,
    'version',version,'summary','fixture', 'action',case when i=1 then 'prod_apply' else 'prod_rollback' end);
   r:=public.beagu_release_enqueue_approved_v1(approval,h,expected,i=1,base);
   jid:=(r->>'id')::uuid;
   if jid is null then raise exception 'enqueue %',r;end if;
   if public.beagu_release_enqueue_approved_v1(approval,h,expected,i=1,base)->>'error' is null then raise exception 'duplicate enqueue';end if;
   ts:=(public.beagu_release_reserve_normal_dispatch_v1(jid,dest)->>'reserved_at')::timestamptz;
   if ts is null then raise exception 'reservation absent';end if;
   r:=public.beagu_release_record_normal_dispatch_v1(jid,dest,ts,'dispatched',200,run);
   if r->>'run_id' is distinct from run::text then raise exception 'record %',r;end if;
   if public.beagu_release_claim_normal_v1(jid,base,dest,expected,repeat('f',40),run,1)->>'error' is null then raise exception 'changed controller';end if;
   r:=public.beagu_release_claim_normal_v1(jid,base,dest,expected,h,run,1);
   if r->>'id' is distinct from jid::text then raise exception 'claim %',r;end if;
  end if;
  r:=public.beagu_release_authorize_publish_v1(jid,h,run,1,art,dig);
  if r->>'artifact_id' is distinct from art::text then raise exception 'permit %',r;end if;
  if public.beagu_release_authorize_publish_v1(jid,h,run,1,art,dig)->>'error' is null then raise exception 'second permit';end if;
  if public.beagu_release_ack_normal_v1(jid,h,run,1,art,dig,hashes-'index.html')->>'error' is null then raise exception 'partial evidence';end if;
  r:=public.beagu_release_ack_normal_v1(jid,h,run,1,art,dig,hashes);
  if r->>'production_sha' is distinct from dest or (select public_data_blob_sha from public.beagu_site_release_state_v1 where id=1) is distinct from expected then raise exception 'ACK %',r;end if;
  if public.beagu_release_ack_normal_v1(jid,h,run,1,art,dig,hashes)->>'error' is null then raise exception 'duplicate ACK';end if;
  if (select count(*) from public.beagu_site_release_history_v1 where job_id=jid)<>1 then raise exception 'history count';end if;
  prev:=jid;
 end loop;
 raise notice 'PASS exact approved apply, scheduled directory-only update and approved rollback, three one-shot permits and ACKs';
end $test$;
rollback;
