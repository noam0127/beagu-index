-- v2.02.28m — Lv.0 회원번호 즉시 발급(회원번호 생성기).
-- 운영 DB 미적용 후보. 정오 통합 배포 때 서버 SQL 로 적용한다(체크리스트 work/v202228/server/deploy-notes.md).
--
-- 설문 참여 전이라도 비회원이 바로 Lv.0 개인 회원번호와 30일 세션을 받는다.
--   · members_v1          : 새 member_id + M0- 장기 자격(기존 형식 그대로)
--   · member_short_codes_v2: 10자리 회원번호(account_level=0) — member_short_code_v2 가 생성
--   · member_login_sessions_v2: token_hash 세션(account_level=0, 30일) — 곧바로 로그인 상태
-- 검증(beagu_participation_auth_v2 'verify')은 member_login_sessions_v2 행을 읽어
--   {level:0, accountLevel:0, memberId, authKind:'personal'} 를 돌려주고,
--   같은 토큰으로 beagu_school_subscription_v1 (20261227100000) 이 Lv.0 개인 회원 구독을 연다.
--
-- 어뷰징·충돌 방지:
--   · p_token_hash 는 64자 hex 만 받는다(원문 토큰은 저장하지 않는다 — Edge 가 SHA-256 해시를 넘긴다).
--   · public.beagu_consume_login_budget() 으로 로그인·발급과 같은 레이트 리밋을 쓴다(소진 시 RATE_LIMITED).
--   · 같은 토큰 해시로 다시 부르면 새 회원을 만들지 않고 그 세션을 그대로 돌려준다(재전송 멱등).
--   · 이미 회원 자격(credential_hash)이나 레벨 세션 토큰으로 쓰인 해시는 거절한다(INVALID_REQUEST).
--   · lock_fixed_test_member_short_code_level_v1 트리거는 고정 시험 회원 3명의 UUID 만 바꾸므로
--     새 무작위 UUID 에는 영향이 없다(매칭 안 됨 → NEW 그대로 반환). 추가 트리거·테이블 변경 없음.
--   · 새 회원은 포인트 0·배구공 0 이라 보호 자료나 원장에 아무 권한이 생기지 않는다.
begin;
create or replace function public.beagu_member_issue_lv0_v1(p_token_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare existing beagu_private.member_login_sessions_v2%rowtype; member uuid; code text;
 account integer; enabled boolean; expiry timestamptz;
begin
 if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
  return jsonb_build_object('error','INVALID_REQUEST');
 end if;
 if not public.beagu_consume_login_budget() then
  return jsonb_build_object('error','RATE_LIMITED');
 end if;
 -- 같은 세션 토큰의 동시·재전송 요청을 한 명으로 직렬화한다.
 perform pg_advisory_xact_lock(hashtextextended(p_token_hash,2604));
 select * into existing from beagu_private.member_login_sessions_v2 where token_hash=p_token_hash;
 if found then
  select account_level,not disabled into account,enabled
   from beagu_private.member_short_codes_v2 where member_id=existing.member_id;
  if existing.expires_at<=now() or existing.account_level<>0 or enabled is not true or account is distinct from 0 then
   return jsonb_build_object('error','AUTH_REQUIRED');
  end if;
  code:=beagu_private.member_short_code_v2(existing.member_id);
  return jsonb_build_object('available',true,'memberId',existing.member_id,'member_number',code,
   'level',0,'expires_at',existing.expires_at);
 end if;
 -- 다른 자격·레벨 세션으로 이미 쓰인 해시는 새 Lv.0 세션으로 재사용하지 않는다.
 if exists(select 1 from beagu_private.members_v1 where credential_hash=p_token_hash)
    or exists(select 1 from public.beagu_level_sessions where token_sha256=p_token_hash) then
  return jsonb_build_object('error','INVALID_REQUEST');
 end if;
 insert into beagu_private.members_v1(participation_code,credential_hash)
  values('M0-'||upper(encode(extensions.gen_random_bytes(16),'hex')),p_token_hash)
  returning member_id into member;
 code:=beagu_private.member_short_code_v2(member);
 expiry:=now()+interval '30 days';
 insert into beagu_private.member_login_sessions_v2(token_hash,member_id,account_level,expires_at)
  values(p_token_hash,member,0,expiry);
 return jsonb_build_object('available',true,'memberId',member,'member_number',code,
  'level',0,'expires_at',expiry);
end $$;
revoke all on function public.beagu_member_issue_lv0_v1(text) from public,anon,authenticated;
grant execute on function public.beagu_member_issue_lv0_v1(text) to service_role;
commit;
