-- v2.02.33a 로컬 배치 32차(석담님 2026-12-28) — 설문 시작 자동 Lv.0 회원 연결 · 회원번호 기준 다른 브라우저 설문 이어받기
-- 운영 DB 미적용 후보. 자정 통합 배포 때 SQL 먼저 → beagu-survey-api(Edge 후보 `work/v202228/server/batch32/survey-api/`) → 웹(v2.02.33a) 순서로 반영한다.
--  1) beagu_private.member_for_level_session_v1: Lv.0 개인 세션(beagu_private.member_login_sessions_v2 — issue_lv0 · 회원번호 로그인)도
--     회원으로 해석한다. → beagu_survey_start_v1 / beagu_survey_state_v1 이 Lv.0 회원의 member_id 로 세션을 묶고 이어받는다.
--  2) public.beagu_survey_resolve_session_token_v1: 설문 요청 토큰 해시가 세션과 맞지 않을 때(다른 브라우저·기기에서 회원번호로 로그인해
--     들어온 경우) 로그인 회원(member_for_level_session_v1)의 설문 세션을 찾아 그 응답 토큰 해시를 Edge(handler.mjs)에 돌려준다.
--     같은 브라우저에서 로그인 상태로 이어서 하면, 토큰으로 찾은 익명 세션을 그 회원에게 결속(claim)한다
--     (beagu_survey_start_v1 의 자기초대 차단 가드와 같은 조건. 회원의 기존 세션이 있으면 결속하지 않는다 — survey_sessions_member_year_key 보호).
--  권한: 두 함수 모두 service_role 전용(SECURITY DEFINER, search_path ''). 반환하는 token_hash 는 응답 토큰의 SHA-256 해시(원문 토큰 아님)다.
--  되돌리기: beagu_survey_resolve_session_token_v1 을 drop 하고, member_for_level_session_v1 을 아래 주석의 이전 정의
--            (beagu_private.member_login_sessions_v2 블록 없이 public.beagu_level_sessions 만 조회)로 되돌린다.
begin;

create or replace function beagu_private.member_for_level_session_v1(p_token_hash text)
returns uuid
language plpgsql
stable security definer
set search_path to ''
as $function$
declare
  s public.beagu_level_sessions%rowtype;
  v_member uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then return null; end if;
  -- v2.02.33a: Lv.0 개인 세션(issue_lv0 · 회원번호 로그인)도 회원으로 본다.
  select m.member_id into v_member from beagu_private.member_login_sessions_v2 m
    where m.token_hash = p_token_hash and m.expires_at > now();
  if v_member is not null then return v_member; end if;
  select * into s from public.beagu_level_sessions
    where token_sha256 = p_token_hash and expires_at > now();
  if not found then return null; end if;
  if s.member_id is not null then return s.member_id; end if;
  if s.identity_visitor_id is not null then
    select li.member_id into v_member from beagu_private.member_legacy_identities_v2 li
      where li.campaign = '2026' and li.visitor_id = s.identity_visitor_id;
    return v_member;
  end if;
  if s.like_actor_id is not null
     and not exists (select 1 from public.beagu_level_codes c where c.id = s.like_actor_id) then
    select li.member_id into v_member from beagu_private.member_legacy_identities_v2 li
      where li.campaign = '2026' and li.visitor_id = s.like_actor_id;
    return v_member;
  end if;
  return null;
end $function$;

create or replace function public.beagu_survey_resolve_session_token_v1(
  p_token_hash text,
  p_level_token_hash text default null,
  p_survey_year integer default 2026
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  s beagu_private.survey_sessions_v1%rowtype;
  v_member uuid;
  v_hash text;
  v_sid uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_TOKEN');
  end if;
  if p_survey_year is null or p_survey_year < 2026 or p_survey_year > 2100 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_YEAR');
  end if;
  if p_level_token_hash is not null and p_level_token_hash !~ '^[a-f0-9]{64}$' then
    p_level_token_hash := null;
  end if;

  -- (1) 이 브라우저의 설문 토큰으로 찾은 세션
  select * into s from beagu_private.survey_sessions_v1
    where survey_year = p_survey_year and respondent_token_sha256 = p_token_hash;
  if found then
    -- 로그인 회원이 있고 이 세션이 아직 주인 없는 익명 세션이면 그 회원에게 결속한다.
    -- 회원에게 이미 다른 세션이 있으면(survey_sessions_member_year_key) 결속하지 않는다.
    if s.member_id is null and p_level_token_hash is not null then
      v_member := beagu_private.member_for_level_session_v1(p_level_token_hash);
      if v_member is not null
         and not exists (
           select 1 from beagu_private.survey_sessions_v1 x
           where x.survey_year = p_survey_year and x.member_id = v_member
         )
         and not exists (
           select 1 from beagu_private.survey_invite_attributions_v1 a
           where a.invitee_session_id = s.session_id
             and a.decision = 'credited' and a.inviter_member_id = v_member
         ) then
        update beagu_private.survey_sessions_v1
          set member_id = v_member, updated_at = now()
          where session_id = s.session_id and member_id is null;
      end if;
    end if;
    return jsonb_build_object('ok', true, 'matched', 'token', 'session_id', s.session_id, 'token_hash', p_token_hash);
  end if;

  -- (2) 다른 브라우저·기기에서 회원번호로 로그인해 들어온 경우 — 그 회원의 진행 중 설문 세션을 찾는다.
  if p_level_token_hash is not null then
    v_member := beagu_private.member_for_level_session_v1(p_level_token_hash);
    if v_member is not null then
      select s2.respondent_token_sha256, s2.session_id into v_hash, v_sid
        from beagu_private.survey_sessions_v1 s2
        where s2.survey_year = p_survey_year and s2.member_id = v_member
        limit 1;
      if v_hash is not null and v_hash ~ '^[a-f0-9]{64}$' then
        return jsonb_build_object('ok', true, 'matched', 'member', 'session_id', v_sid, 'token_hash', v_hash);
      end if;
    end if;
  end if;

  return jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND');
end $function$;

revoke all on function public.beagu_survey_resolve_session_token_v1(text, text, integer) from public, anon, authenticated;
grant execute on function public.beagu_survey_resolve_session_token_v1(text, text, integer) to service_role;

commit;

-- (되돌리기용 이전 정의 — 실행하지 않는다)
-- create or replace function beagu_private.member_for_level_session_v1(p_token_hash text)
-- returns uuid language plpgsql stable security definer set search_path to '' as $function$
-- declare s public.beagu_level_sessions%rowtype; v_member uuid;
-- begin
--   if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then return null; end if;
--   select * into s from public.beagu_level_sessions where token_sha256 = p_token_hash and expires_at > now();
--   if not found then return null; end if;
--   if s.member_id is not null then return s.member_id; end if;
--   if s.identity_visitor_id is not null then
--     select li.member_id into v_member from beagu_private.member_legacy_identities_v2 li
--       where li.campaign = '2026' and li.visitor_id = s.identity_visitor_id;
--     return v_member;
--   end if;
--   if s.like_actor_id is not null and not exists (select 1 from public.beagu_level_codes c where c.id = s.like_actor_id) then
--     select li.member_id into v_member from beagu_private.member_legacy_identities_v2 li
--       where li.campaign = '2026' and li.visitor_id = s.like_actor_id;
--     return v_member;
--   end if;
--   return null;
-- end $function$;
