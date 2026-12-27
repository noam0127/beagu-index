-- v2.02.28m — 학교 구독을 회원증(개인 회원번호) 보유자 Lv.0부터 허용.
-- 운영 DB 미적용 후보. 정오 통합 배포 때 서버 SQL 로 적용한다(체크리스트 work/v202228/server/deploy-notes.md).
-- 바뀌는 것: public.beagu_school_subscription_v1 의 개인 회원 자격
--   기존: identity level in ('1','2')  →  변경: identity level in ('0','1','2')
--   전제는 그대로다: authKind='personal' 이고 memberId 가 있어야 한다(공용코드 shared 세션은 계속 차단).
-- 반환·오류 코드(INVALID_REQUEST/AUTH_REQUIRED/PERSONAL_LEVEL_REQUIRED/SCHOOL_NOT_FOUND/SUBSCRIPTION_LIMIT)·
-- 권한(service_role 만 execute)·테이블은 기존과 같다. 앞선 20261216010000_school_subscriptions_v1.sql 의
-- 본문에서 자격 조건 한 줄만 바꾼 create or replace 다.
begin;
create or replace function public.beagu_school_subscription_v1(p_action text,p_token_hash text,p_school_id text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare identity jsonb; owner uuid;
begin
 if p_action is null or p_action not in ('list','add','remove') or (p_action='list' and p_school_id is not null)
    or (p_action<>'list' and (p_school_id is null or p_school_id !~ '^[A-Z0-9]{7}$')) then
  return jsonb_build_object('error','INVALID_REQUEST');
 end if;
 identity:=public.beagu_participation_auth_v2('verify',p_token_hash,null,null,false);
 if identity->>'error' is not null then return jsonb_build_object('error','AUTH_REQUIRED'); end if;
 -- v2.02.28m: 회원증(개인 회원번호)이 있으면 Lv.0부터 구독할 수 있다. 공용코드(shared)는 그대로 막는다.
 if identity->>'authKind' is distinct from 'personal' or identity->>'memberId' is null
    or identity->>'level' is null or identity->>'level' not in ('0','1','2') then
  return jsonb_build_object('error','PERSONAL_LEVEL_REQUIRED');
 end if;
 owner:=(identity->>'memberId')::uuid;
 if p_action<>'list' then
  perform pg_advisory_xact_lock(hashtextextended('school-subscription-v1:'||owner::text,0));
  if p_action='remove' then
   delete from beagu_private.school_subscriptions_v1 where member_id=owner and school_id=p_school_id;
  else
   if not exists(select 1 from public.schools where school_id=p_school_id) then
    return jsonb_build_object('error','SCHOOL_NOT_FOUND');
   end if;
   if not exists(select 1 from beagu_private.school_subscriptions_v1 where member_id=owner and school_id=p_school_id) then
    if (select count(*) from beagu_private.school_subscriptions_v1 where member_id=owner)>=100 then
     return jsonb_build_object('error','SUBSCRIPTION_LIMIT');
    end if;
    insert into beagu_private.school_subscriptions_v1(member_id,school_id) values(owner,p_school_id) on conflict do nothing;
   end if;
  end if;
 end if;
 return jsonb_build_object('schools',coalesce((
   select jsonb_agg(jsonb_build_object('id',s.school_id,'name',s.school_name) order by n.created_at desc,s.school_id)
   from beagu_private.school_subscriptions_v1 n join public.schools s using(school_id)
   where n.member_id=owner
 ),'[]'::jsonb));
end $$;
revoke all on function public.beagu_school_subscription_v1(text,text,text) from public,anon,authenticated;
grant execute on function public.beagu_school_subscription_v1(text,text,text) to service_role;
commit;
