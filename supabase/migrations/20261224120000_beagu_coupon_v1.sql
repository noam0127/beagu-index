-- =====================================================================
-- 2026-12-24 v2.01.59 · 쿠폰번호(구 공통참여코드) → 배구공 100개(Lv.1) 적립
-- =====================================================================
-- 목적
--   1) 기존 공통참여코드(public.beagu_level_codes, active)를 '쿠폰번호'로 전환한다.
--   2) 쿠폰번호를 입력하면
--      a) 비회원(세션에 회원이 없음)이면 설문/기기 토큰 해시(p_token_hash)로
--         members_v1 회원 + 10자리 회원번호(member_short_codes_v2)를 자동 발급하고
--         세션을 그 회원에게 결속한다.
--      b) point_ledger_v1 에 reason_code='COUPON_LV1' 1인 1회 유니크 제약
--         (partial unique index: member_id WHERE reason_code='COUPON_LV1')으로
--         중복 적립을 차단한다.
--      c) 현재 배구공이 100개 미만이면 부족분(100 - current)만 적립해 정확히
--         100개(Lv.1)로 맞춘다. 이미 100개 이상(Lv.1 이상)이면 적립 없이
--         보유 배구공만 반환한다(쿠폰으로 Lv.2 우회 불가).
--      d) 적립 결과(level_up, total_points, personal_code)를 반환해
--         프론트가 레벨업 축하 + 회원증 이동 버튼을 띄운다.
--   3) beagu_points_summary_v1 이 내 회원번호(personal_code)를 함께 돌려준다
--      (회원증 페이지 표시용).
-- 변경 대상
--   beagu_private.point_ledger_v1 check constraint 2개(reason_code·source_type)
--   + unique index point_ledger_one_coupon_lv1_per_member
--   public.beagu_coupon_lookup_v1(text)
--   public.beagu_coupon_redeem_v1(text,text,text,text)
--   public.beagu_points_summary_v1(uuid,text) (replace: personal_code 추가)
-- =====================================================================

-- 1) 원장 허용 값 확장 + 1인 1회 유니크 제약 ------------------------------
alter table beagu_private.point_ledger_v1
  drop constraint if exists point_ledger_v1_reason_code_check;
alter table beagu_private.point_ledger_v1
  add constraint point_ledger_v1_reason_code_check check (reason_code in (
    'SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5',
    'INVITE_VALID','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE','ADMIN_ADJUST','COUPON_LV1'));

alter table beagu_private.point_ledger_v1
  drop constraint if exists point_ledger_v1_source_type_check;
alter table beagu_private.point_ledger_v1
  add constraint point_ledger_v1_source_type_check check (source_type in (
    'survey_stage','invite_attribution','legacy_backfill','admin','coupon'));

-- (member_id, reason_code='COUPON_LV1') 1인 1회: 한 회원은 어떤 쿠폰번호로든 1번만 적립된다.
create unique index if not exists point_ledger_one_coupon_lv1_per_member
  on beagu_private.point_ledger_v1 (member_id)
  where reason_code = 'COUPON_LV1';

comment on index beagu_private.point_ledger_one_coupon_lv1_per_member is
  '쿠폰번호(구 공통참여코드) 적립은 회원(member_id)당 1회. reason_code=COUPON_LV1 부분 유니크.';

-- 2) 쿠폰번호 판별 (login 흐름에서 쿠폰/개인 회원번호를 구분할 때 사용) -------
create or replace function public.beagu_coupon_lookup_v1(p_code_hash text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.beagu_level_codes%rowtype;
begin
  if p_code_hash is null or p_code_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('coupon', false);
  end if;
  select * into a from public.beagu_level_codes
    where code_sha256 = p_code_hash and active;
  if not found then
    return jsonb_build_object('coupon', false);
  end if;
  return jsonb_build_object('coupon', true, 'code_id', a.id, 'access_level', a.access_level, 'name', a.name);
end $$;

-- 3) 쿠폰번호 등록(배구공 100개까지 부족분 보충) ----------------------------
create or replace function public.beagu_coupon_redeem_v1(
  p_code_hash        text,
  p_session_hash     text default null,
  p_token_hash       text default null,
  p_new_session_hash text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
  select * into a from public.beagu_level_codes where code_sha256 = p_code_hash and active;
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
  v_before := beagu_private.point_total_v1(v_member);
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
  v_level := beagu_private.point_level_from_total_v1(v_total);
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
    'level', v_level,
    'member_id', v_member,
    'member_created', v_created,
    'personal_code', v_code,
    'session', v_session,
    'expires_at', v_expiry
  );
end $$;

-- 4) 포인트 요약에 회원번호(personal_code) 포함 ----------------------------
create or replace function public.beagu_points_summary_v1(
  p_member_id  uuid default null,
  p_visitor_id text default null
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_member uuid;
  v_total integer := 0;
  v_level smallint := 0;
  v_code text;
  v_invite text;
  v_valid integer := 0;
  v_pending integer := 0;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  v_total := beagu_private.point_total_v1(v_member);
  v_level := beagu_private.point_level_from_total_v1(v_total);
  -- 내 회원번호(구 개인참여코드): 10자리 회원번호 우선, 없으면 기존 2026 챌린지 고유번호.
  select participation_code into v_code from beagu_private.member_short_codes_v2
    where member_id = v_member and not disabled;
  if v_code is null then
    select c.identity_code into v_code
      from beagu_private.member_legacy_identities_v2 li
      join beagu_private.challenge_identity_codes c
        on c.campaign = li.campaign and c.visitor_id = li.visitor_id
      where li.campaign = '2026' and li.member_id = v_member
      limit 1;
  end if;
  select i.code into v_invite from beagu_private.survey_invite_codes_v1 i
    where i.member_id = v_member and i.active and i.disabled_at is null;
  select count(*) filter (where decision = 'credited'),
         count(*) filter (where decision = 'pending_review')
    into v_valid, v_pending
    from beagu_private.survey_invite_attributions_v1
    where inviter_member_id = v_member and survey_year = 2026;
  return jsonb_build_object(
    'ok', true,
    'member_id', v_member,
    'personal_code', v_code,
    'total_points', v_total,
    'level', v_level,
    'effective_level', v_level,
    'policy', jsonb_build_object(
      'lv1_threshold', beagu_private.point_policy_int_v1('lv1_threshold'),
      'lv2_threshold', beagu_private.point_policy_int_v1('lv2_threshold')),
    'ledger', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select id, points, reason_code, reason_code as reason, survey_year, note, created_at
        from beagu_private.point_ledger_v1
        where member_id = v_member
        order by created_at desc, id
        limit 50) x),
    'referral_code', v_invite,
    'referrals', jsonb_build_object(
      'code', v_invite,
      'valid_count', v_valid,
      'pending_review_count', v_pending,
      'daily_remaining', null,
      'yearly_remaining', null,
      'unlimited', true,
      'points_per_valid', beagu_private.point_policy_int_v1('invite_valid_points'))
  );
end $$;

-- 5) 실행 권한: service_role 전용 ------------------------------------------
revoke all on function public.beagu_coupon_lookup_v1(text) from public, anon, authenticated;
revoke all on function public.beagu_coupon_redeem_v1(text,text,text,text) from public, anon, authenticated;
revoke all on function public.beagu_points_summary_v1(uuid,text) from public, anon, authenticated;
grant execute on function public.beagu_coupon_lookup_v1(text) to service_role;
grant execute on function public.beagu_coupon_redeem_v1(text,text,text,text) to service_role;
grant execute on function public.beagu_points_summary_v1(uuid,text) to service_role;
