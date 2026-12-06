-- 검토용 SQL. 운영에 적용하지 않았으며, 기존 테이블과 정식 전이 RPC를 재사용한다.
-- 권한 부여 및 발행 요청 접수는 기존 상태 행 잠금으로 직렬화한다.
begin;
create or replace function public.beagu_release_delegation_v1(p_action text,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public
as $fn$
declare
 s public.beagu_site_release_state_v1%rowtype;
 g public.beagu_admin_audit_events%rowtype;
 uid uuid; sid uuid; gid text; t timestamptz; expires timestamptz; created timestamptz;
 req text; src text; dest text; ver text; sm text; result jsonb; job jsonb;
begin
 if current_user <> 'service_role' then return jsonb_build_object('error','delegation_role_denied'); end if;
 select * into strict s from public.beagu_site_release_state_v1 where id=1 for update;
 t:=clock_timestamp();
 if p_action in ('grant','revoke') then
  uid:=(p_payload->>'owner_id')::uuid; sid:=(p_payload->>'session_id')::uuid;
  if not exists(select 1 from public.beagu_admin_accounts where user_id=uid and enabled is true and role='owner' for share)
    or public.beagu_admin_active_mfa_session(uid,sid) is distinct from true
    or p_payload->>'confirmed' is distinct from 'true' then
   return jsonb_build_object('error','admin_mfa_required');
  end if;
  if p_action='revoke' then
   insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details)
     values(uid,'release_delegation_revoked_v1','success',jsonb_build_object('scope','production_release'));
   return jsonb_build_object('active',false);
  end if;
  -- 서버가 소유자 확인을 거친 저장소 및 연결 앱만 위임할 수 있다.
  if p_payload->>'github_user_id' is distinct from '128855058' or p_payload->>'github_app_id' is distinct from '1144995' then
   return jsonb_build_object('error','delegation_identity_mismatch');
  end if;
  gid:=gen_random_uuid()::text;
  expires:=t+interval '7 days';
  insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details)
   values(uid,'release_delegation_granted_v1','success',jsonb_build_object(
    'id',gid,'scope','production_release','repo','noam0127/beagu-index','issue',501,
    'githubUserId',128855058,'githubAppId',1144995,
    'issuedAt',to_char(t at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'expiresAt',to_char(expires at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')));
  return jsonb_build_object('active',true,'expiresAt',expires);
 end if;
 select * into g from public.beagu_admin_audit_events
   where event_type in ('release_delegation_granted_v1','release_delegation_revoked_v1') and outcome='success'
   order by id desc limit 1;
 if not found or g.event_type<>'release_delegation_granted_v1' then
  return jsonb_build_object('error','delegation_inactive');
 end if;
 if not exists(select 1 from public.beagu_admin_accounts where user_id=g.actor_user_id and enabled is true and role='owner' for share) then
  return jsonb_build_object('error','delegation_inactive');
 end if;
 expires:=(g.details->>'expiresAt')::timestamptz;
 if expires is null or expires<=t then return jsonb_build_object('error','delegation_expired'); end if;
 if p_action='read' then
  return g.details||jsonb_build_object('active',true,'ownerMfaVerified',true,'ownerId',g.actor_user_id);
 end if;
 if p_action<>'submit' then return jsonb_build_object('error','invalid_action'); end if;
 if p_payload->>'grant_id' is distinct from g.details->>'id' or p_payload->>'owner_id' is distinct from g.actor_user_id::text
  or p_payload->>'github_user_id' is distinct from g.details->>'githubUserId'
  or p_payload->>'github_app_id' is distinct from g.details->>'githubAppId' then
  return jsonb_build_object('error','delegation_identity_mismatch');
 end if;
 req:=p_payload->>'request_id'; created:=(p_payload->>'created_at')::timestamptz;
 if req is null or req !~ '^[1-9][0-9]{0,15}$' or created is null or created<= (g.details->>'issuedAt')::timestamptz
  or created>t or created<t-interval '15 minutes' or p_payload->>'body_sha256' is null or p_payload->>'body_sha256' !~ '^[0-9a-f]{64}$'
  or p_payload->>'run_id' is null or p_payload->>'run_id' !~ '^[1-9][0-9]{0,19}$' then
  return jsonb_build_object('error','delegation_request_invalid');
 end if;
 if exists(select 1 from public.beagu_admin_audit_events where event_type='release_delegation_consumed_v1' and outcome='success' and details->>'request_id'=req) then
  return jsonb_build_object('error','delegation_request_consumed');
 end if;
 src:=p_payload->>'base'; dest:=p_payload->>'candidate'; ver:=p_payload->>'version'; sm:=p_payload->>'summary';
 if src is null or src !~ '^[0-9a-f]{40}$' or dest is null or dest !~ '^[0-9a-f]{40}$'
   or s.production_sha is distinct from src or dest=src or ver is null or ver !~ '^v[0-9]+\.[0-9]+\.[0-9]+(\.[0-9]+)?$'
   or sm is null or length(sm)<3 or length(sm)>500 or (s.draft_sha is not null and s.draft_sha<>src and s.draft_sha<>dest)
   or exists(select 1 from public.beagu_site_release_history_v1 where target='production' and to_sha=dest) then
  return jsonb_build_object('error','delegation_state_conflict');
 end if;
 -- 기존 register/enqueue를 한 트랜잭션에서 호출한다. 실패 시 부분 등록도 롤백한다.
 begin
  result:=public.beagu_release_transition_v2('register',jsonb_build_object('base',src,'expected_draft',s.draft_sha,'sha',dest,'version',ver,'summary',sm));
  if result->>'draft_sha' is distinct from dest then raise exception 'delegated_register_failed'; end if;
  job:=public.beagu_release_transition_v2('enqueue',jsonb_build_object('action','prod_apply','target','production','from_sha',src,'to_sha',dest,'version',ver,'summary',sm,'created_by',g.actor_user_id));
  if job->>'id' is null or job ? 'error' then raise exception 'delegated_enqueue_failed'; end if;
  insert into public.beagu_admin_audit_events(actor_user_id,event_type,outcome,details)
   values(g.actor_user_id,'release_delegation_consumed_v1','success',jsonb_build_object('grant_id',g.details->>'id','request_id',req,'body_sha256',p_payload->>'body_sha256','run_id',p_payload->>'run_id','job_id',job->>'id','from_sha',src,'to_sha',dest,'version',ver));
  return jsonb_build_object('id',job->>'id');
 exception when raise_exception or unique_violation then
  return jsonb_build_object('error','delegation_transition_conflict');
 end;
end;
$fn$;
revoke all on function public.beagu_release_delegation_v1(text,jsonb) from public,anon,authenticated;
grant execute on function public.beagu_release_delegation_v1(text,jsonb) to service_role;
commit;
