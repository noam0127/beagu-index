-- v2.02.28n — 적립코드 등록 시 Lv.2(배구공 200개) 상향 마이그레이션 (로컬 배치 13차).
-- 운영 DB 미적용 후보. 정오 통합 배포 때 SQL 먼저 → beagu-level-api(v124) → 웹 순서.
-- 체크리스트: work/v202228/server/deploy-notes.md 9절.
--
-- 바뀌는 것(라이브 2026-12-27 조회 본문을 그대로 두고 목표 기준만 바꿈):
--   · public.beagu_coupon_redeem_v1  : 적립코드 목표 lv1_threshold(100) → lv2_threshold(200).
--       이미 누적 200개 이상이면 outcome 'already_lv2' 로 적립 없음(기존 already_lv1 자리).
--       적립코드 1회 사용(COUPON_LV1 partial unique) · 이미 COUPON_LV1 원장이 있으면 'already_coupon' 그대로.
--       부족분(200 - 누적 획득)만 COUPON_LV1(+최대 200) 적립 → 비회원 자동 발급도 Lv.2 회원증.
--       회원번호 account_level 0/1 → 2 갱신(3 은 그대로).
--   · public.beagu_shared_to_member_v1 : 공용코드 Lv.1 세션 → 개인 회원 전환 보상도 같은 목표 200.
--   · COUPON_LV1 reason_code 는 기존 호환성을 위해 이름 그대로 유지한다.
-- 되돌리기: 라이브 본문 재적용(lv1_threshold) — 20261224130000_beagu_points_economy_v1.sql 의 redeem 본문과
--   live_shared_to_member_v1.sql(work/site-ref-check, 2026-12-27 06:44 조회)이 원래 정의.
begin;

-- 1) 적립코드 등록(beagu_coupon_redeem_v1) — 목표 200(Lv.2) -----------------------------
CREATE OR REPLACE FUNCTION public.beagu_coupon_redeem_v1(p_code_hash text, p_session_hash text DEFAULT NULL::text, p_token_hash text DEFAULT NULL::text, p_new_session_hash text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  a public.beagu_level_codes%rowtype;
  s public.beagu_level_sessions%rowtype;
  v_has_session boolean := false;
  v_member uuid;
  v_revoked timestamptz;
  v_created boolean := false;
  v_before integer := 0;
  v_level_before smallint := 0;
  v_needed integer := 0;
  v_award jsonb;
  v_total integer := 0;
  v_level smallint := 0;
  v_code text;
  v_granted boolean := false;
  v_outcome text := '';
  v_session text := 'none';
  v_expiry timestamptz := null;
  v_target integer := 200;
begin
  if p_code_hash is null or p_code_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_COUPON');
  end if;
  select * into a from public.beagu_level_codes where code_sha256 = p_code_hash and active and access_level = 1;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'INVALID_COUPON');
  end if;

  if p_session_hash is not null and p_session_hash !~ '^[a-f0-9]{64}$' then p_session_hash := null; end if;
  if p_token_hash is not null and p_token_hash !~ '^[a-f0-9]{64}$' then p_token_hash := null; end if;
  if p_new_session_hash is not null and p_new_session_hash !~ '^[a-f0-9]{64}$' then p_new_session_hash := null; end if;

  -- (1) 현재 레벨 세션이 포인트 소유 회원을 가리키면 그 회원.
  if p_session_hash is not null then
    select * into s from public.beagu_level_sessions
      where token_sha256 = p_session_hash and expires_at > now();
    if found then
      v_has_session := true;
      v_member := beagu_private.member_for_level_session_v1(p_session_hash);
    end if;
  end if;

  -- (2) 회원이 없으면 설문/기기 토큰 해시로 회원 확보, 없으면 자동 발급(회원번호 생성).
  if v_member is null and p_token_hash is not null then
    select member_id, revoked_at into v_member, v_revoked
      from beagu_private.members_v1 where credential_hash = p_token_hash;
    if v_member is null then
      begin
        insert into beagu_private.members_v1(participation_code, credential_hash)
        values ('M0-' || upper(encode(extensions.gen_random_bytes(16), 'hex')), p_token_hash)
        returning member_id into v_member;
        v_revoked := null;
        v_created := true;
      exception when unique_violation then
        select member_id, revoked_at into v_member, v_revoked
          from beagu_private.members_v1 where credential_hash = p_token_hash;
      end;
    end if;
    if v_revoked is not null then
      return jsonb_build_object('ok', false, 'error', 'MEMBER_DISABLED');
    end if;
  end if;

  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'COUPON_MEMBER_REQUIRED');
  end if;

  if exists (select 1 from beagu_private.member_short_codes_v2
              where member_id = v_member and disabled) then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_DISABLED');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_member::text, 2614));
  insert into beagu_private.point_accounts_v1(member_id) values (v_member)
    on conflict (member_id) do nothing;

  -- v2.02.28n: 적립코드 등록 목표를 Lv.1(100) → Lv.2(lv2_threshold=200)로 상향(이미 200개 이상이면 중복 적립 없음).
  v_target := coalesce(beagu_private.point_policy_int_v1('lv2_threshold'), 200);
  -- v2.01.59 경제 원칙: 쿠폰 판단과 레벨은 '누적 획득(양수 적립 합계)' 기준.
  -- (스토어에서 배구공을 사용해 잔액이 줄어도 이미 얻은 레벨·적립 기준은 내려가지 않는다.)
  v_before := beagu_private.point_earned_v1(v_member);
  v_level_before := beagu_private.point_level_from_total_v1(v_before);

  if exists (select 1 from beagu_private.point_ledger_v1
              where member_id = v_member and reason_code = 'COUPON_LV1') then
    v_outcome := 'already_coupon';
  elsif v_before >= v_target then
    v_outcome := 'already_lv2';
  else
    v_needed := v_target - v_before;
    -- source_id는 회원+쿠폰 조합(원장 (reason,source_type,source_id) 유니크와 정합).
    -- 1인 1회는 partial unique index(point_ledger_one_coupon_lv1_per_member)가 막는다.
    v_award := beagu_private.point_award_v1(
      v_member, 'COUPON_LV1', v_needed, 'coupon', v_member::text || ':' || a.id::text, null, '적립코드 등록 (Lv.2 배구공)', 'system');
    v_granted := coalesce((v_award ->> 'awarded')::boolean, false);
    v_outcome := coalesce(v_award ->> 'outcome', '');
  end if;

  v_total := beagu_private.point_total_v1(v_member);
  v_level := beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(v_member));
  -- 회원번호(10자리) 확보: 없으면 여기서 발급한다.
  v_code := beagu_private.member_short_code_v2(v_member);
  -- v2.02.04: 새 회원은 포인트 적립 뒤에 회원번호 행이 생기므로 적립 등급을 다시 맞춘다.
  if v_level >= 2 then
    update beagu_private.member_short_codes_v2
       set account_level = 2
     where member_id = v_member and not disabled and account_level in (0, 1);
  elsif v_level >= 1 then
    update beagu_private.member_short_codes_v2
       set account_level = 1
     where member_id = v_member and not disabled and account_level = 0;
  end if;

  -- (3) 세션 연결.
  if v_has_session and s.token_sha256 is not null then
    if s.member_id is null and s.identity_visitor_id is null then
      -- 공용 코드 세션(또는 like_actor 전용 세션)을 개인 회원 세션으로 결속한다.
      update public.beagu_level_sessions
         set member_id = v_member,
             like_actor_id = v_member,
             access_level = 1
       where token_sha256 = p_session_hash
         and member_id is null and identity_visitor_id is null;
    end if;
    v_session := 'existing';
  elsif p_new_session_hash is not null then
    v_expiry := now() + interval '30 days';
    insert into public.beagu_level_sessions(token_sha256, access_level, expires_at, like_actor_id, member_id)
    values (p_new_session_hash, 1, v_expiry, v_member, v_member)
    on conflict (token_sha256) do nothing;
    v_session := 'new';
  end if;

  return jsonb_build_object(
    'ok', true,
    'coupon_granted', v_granted,
    'outcome', v_outcome,
    'awarded_points', case when v_granted then v_needed else 0 end,
    'level_before', v_level_before,
    'level_up', v_level > v_level_before,
    'total_points', v_total,
    'earned_points', beagu_private.point_earned_v1(v_member),
    'level', v_level,
    'member_id', v_member,
    'member_created', v_created,
    'personal_code', v_code,
    'session', v_session,
    'expires_at', v_expiry
  );
end $function$;

-- 2) 공용코드 Lv.1 세션 → 개인 회원 전환(beagu_shared_to_member_v1) — 같은 목표 200 ---------
CREATE OR REPLACE FUNCTION public.beagu_shared_to_member_v1(p_session_hash text, p_credential_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s public.beagu_level_sessions%rowtype;
  a public.beagu_level_codes%rowtype;
  v_member uuid;
  v_revoked timestamptz;
  v_created boolean := false;
  v_account integer;
  v_enabled boolean;
  v_threshold integer;
  v_before integer;
  v_need integer;
  v_award jsonb;
  v_awarded integer := 0;
  v_earned integer;
  v_total integer;
  v_level smallint;
  v_code text;
  v_expiry timestamptz;
  v_source text;
begin
  if p_session_hash is null or p_session_hash !~ '^[a-f0-9]{64}$'
     or p_credential_hash is null or p_credential_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;
  if not public.beagu_consume_login_budget() then
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMITED');
  end if;

  select * into s from public.beagu_level_sessions where token_sha256 = p_session_hash for update;
  if not found or s.expires_at <= now() or s.access_level <> 1
     or s.member_id is not null or s.identity_visitor_id is not null then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  end if;
  if s.like_actor_id is not null then
    select * into a from public.beagu_level_codes where id = s.like_actor_id;
    if not found or a.access_level <> 1 or not a.active then
      return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
    end if;
    v_source := s.like_actor_id::text;
  else
    v_source := 'legacy-lv1';
  end if;

  -- 기기 회원 증명: 있으면 그 회원을 쓰고, 없으면 새 회원. (beagu_member_issue_lv1_v1과 같은 규칙)
  select member_id, revoked_at into v_member, v_revoked from beagu_private.members_v1
   where credential_hash = p_credential_hash;
  if v_member is not null then
    if v_revoked is not null or exists(select 1 from beagu_private.members_v1 where member_id = v_member and expires_at <= now()) then
      return jsonb_build_object('ok', false, 'error', 'MEMBER_AUTH_EXPIRED');
    end if;
  else
    insert into beagu_private.members_v1(participation_code, credential_hash)
      values ('M0-' || upper(encode(extensions.gen_random_bytes(16), 'hex')), p_credential_hash)
      returning member_id into v_member;
    v_created := true;
  end if;

  -- 회원번호(10자리) 확보 + 계정 등급 확인
  v_code := beagu_private.member_short_code_v2(v_member);
  select account_level, not disabled into v_account, v_enabled
    from beagu_private.member_short_codes_v2 where member_id = v_member;
  if not v_enabled or v_account = 3 then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  end if;

  -- 적립코드(공용코드) 등록과 같은 보상: 부족분만 최대 Lv.2 기준(200) 배구공 1회.
  perform pg_advisory_xact_lock(hashtextextended(v_member::text, 2614));
  insert into beagu_private.point_accounts_v1(member_id) values (v_member)
    on conflict (member_id) do nothing;
  v_threshold := coalesce(beagu_private.point_policy_int_v1('lv2_threshold'), 200); -- v2.02.28n: 적립코드 등록 목표 Lv.2(200)
  v_before := beagu_private.point_earned_v1(v_member);
  if v_before < v_threshold and not exists (
    select 1 from beagu_private.point_ledger_v1 where member_id = v_member and reason_code = 'COUPON_LV1'
  ) then
    v_need := v_threshold - v_before;
    v_award := beagu_private.point_award_v1(v_member, 'COUPON_LV1', v_need, 'coupon',
      v_member::text || ':shared-' || v_source, null, '적립코드 등록', 'system');
    if coalesce((v_award ->> 'awarded')::boolean, false) then v_awarded := v_need; end if;
  end if;

  v_earned := beagu_private.point_earned_v1(v_member);
  v_total := beagu_private.point_total_v1(v_member);
  v_level := beagu_private.point_level_from_total_v1(v_earned);
  if v_level >= 2 then
    update beagu_private.member_short_codes_v2 set account_level = 2
      where member_id = v_member and not disabled and account_level in (0, 1);
  elsif v_level >= 1 then
    update beagu_private.member_short_codes_v2 set account_level = 1
      where member_id = v_member and not disabled and account_level = 0;
  end if;

  -- 같은 세션 토큰을 개인 회원 세션으로 결속한다(공용 세션 소진, 새 토큰 불필요).
  v_expiry := greatest(s.expires_at, now() + interval '30 days');
  update public.beagu_level_sessions
     set member_id = v_member, like_actor_id = v_member, access_level = 1, expires_at = v_expiry
   where token_sha256 = p_session_hash and member_id is null and identity_visitor_id is null;

  return jsonb_build_object('ok', true, 'member_id', v_member, 'personal_code', v_code,
    'level', v_level, 'earned_points', v_earned, 'total_points', v_total,
    'awarded_points', v_awarded, 'created', v_created, 'promoted', not v_created,
    'expires_at', v_expiry);
end $function$;

-- 3) 권한·설명 ------------------------------------------------------------------------
revoke all on function public.beagu_coupon_redeem_v1(text,text,text,text) from public, anon, authenticated;
grant execute on function public.beagu_coupon_redeem_v1(text,text,text,text) to service_role;
revoke all on function public.beagu_shared_to_member_v1(text,text) from public, anon, authenticated;
grant execute on function public.beagu_shared_to_member_v1(text,text) to service_role;

comment on function public.beagu_coupon_redeem_v1(text,text,text,text) is
  'v2.02.28n 적립코드 등록 — 부족분만 Lv.2(배구공 200개)까지 COUPON_LV1 1회 적립(회원당 1회).';
comment on function public.beagu_shared_to_member_v1(text,text) is
  'v2.02.28n 공용코드 세션 → 개인 회원 전환 — 부족분만 Lv.2(200)까지 COUPON_LV1 1회 적립.';

commit;
