-- =====================================================================
-- 2026-12-24 v2.01.59 · 배구공 경제 원칙 v1 보정: 쿠폰번호 redeem 도 누적 획득(earned) 기준
--   - already_lv1 판단과 부족분(top-up) 계산을 잔액이 아닌 누적 획득 기준으로 한다.
--   - 반환에 earned_points 추가(보유 배구공 total_points 와 구분).
-- =====================================================================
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
  v_lv1_threshold integer;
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

  v_lv1_threshold := coalesce(beagu_private.point_policy_int_v1('lv1_threshold'), 100);
  -- v2.01.59 경제 원칙: 쿠폰 판단과 레벨은 '누적 획득(양수 적립 합계)' 기준.
  -- (스토어에서 배구공을 사용해 잔액이 줄어도 이미 얻은 레벨·적립 기준은 내려가지 않는다.)
  v_before := beagu_private.point_earned_v1(v_member);
  v_level_before := beagu_private.point_level_from_total_v1(v_before);

  if exists (select 1 from beagu_private.point_ledger_v1
              where member_id = v_member and reason_code = 'COUPON_LV1') then
    v_outcome := 'already_coupon';
  elsif v_before >= v_lv1_threshold then
    v_outcome := 'already_lv1';
  else
    v_needed := v_lv1_threshold - v_before;
    -- source_id는 회원+쿠폰 조합(원장 (reason,source_type,source_id) 유니크와 정합).
    -- 1인 1회는 partial unique index(point_ledger_one_coupon_lv1_per_member)가 막는다.
    v_award := beagu_private.point_award_v1(
      v_member, 'COUPON_LV1', v_needed, 'coupon', v_member::text || ':' || a.id::text, null, '쿠폰번호 등록', 'system');
    v_granted := coalesce((v_award ->> 'awarded')::boolean, false);
    v_outcome := coalesce(v_award ->> 'outcome', '');
  end if;

  v_total := beagu_private.point_total_v1(v_member);
  v_level := beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(v_member));
  -- 회원번호(10자리) 확보: 없으면 여기서 발급한다.
  v_code := beagu_private.member_short_code_v2(v_member);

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
revoke all on function public.beagu_coupon_redeem_v1(text,text,text,text) from public, anon, authenticated;
grant execute on function public.beagu_coupon_redeem_v1(text,text,text,text) to service_role;
