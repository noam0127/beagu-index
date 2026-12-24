-- 레벨 세션(토큰 해시) → 포인트 소유 member_id 해석 RPC (service_role 전용)
--   beagu-level-api check()가 레거시 Lv.1 세션(identity_visitor_id·like_actor_id)의
--   누적 포인트 레벨(Lv.2 승급)을 유효 레벨에 반영할 때 사용한다.
--   기존 beagu_private.member_for_level_session_v1 을 그대로 감싼다(새 규칙 없음).
create or replace function public.beagu_member_for_level_session_v1(p_token_hash text)
returns uuid
language sql stable security definer set search_path = '' as $$
  select beagu_private.member_for_level_session_v1(p_token_hash)
$$;

revoke all on function public.beagu_member_for_level_session_v1(text) from public, anon, authenticated;
grant execute on function public.beagu_member_for_level_session_v1(text) to service_role;

comment on function public.beagu_member_for_level_session_v1(text) is
  '레벨 세션 토큰 해시로 포인트 계정 member_id를 해석한다(회원·2026 레거시 신원·like_actor). service_role 전용.';
