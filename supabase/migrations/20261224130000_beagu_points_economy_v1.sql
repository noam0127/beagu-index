-- =====================================================================
-- 2026-12-24 v2.01.59 · 배구공 경제 원칙 v1
-- =====================================================================
-- 확정 원칙
--  1) 레벨 판정(누적 획득)과 사용 가능 잔액(보유 배구공) 분리
--     - 레벨은 '양수(+) 적립 합계(누적 획득, point_earned_v1)'로만 계산한다.
--     - 레벨업(배구공 100개=Lv.1, 200개=Lv.2)은 배구공을 소비하지 않는다.
--     - 추후 스토어에서 배구공을 사용(point_spend_v1, STORE_SPEND, 음수)해도
--       누적 획득은 그대로이므로 레벨은 절대 내려가지 않는다. 차감은 잔액(total_points)에서만 뺀다.
--  2) Lv.0 회원의 비설문·비쿠폰 적립 상한 99개
--     - 설문(SURVEY_STAGE1~5)·쿠폰번호(COUPON_LV1)·유효 초대(INVITE_VALID)·소급(LEGACY_*)·관리자(ADMIN_ADJUST)가
--       아닌 적립 경로(예: GAME_BALL)는 Lv.0 상태에서 누적 획득 99개를 넘길 수 없다(100개 도달 불가).
--  3) Lv.1 이상은 상한 없이 무제한 누적한다.
--  4) 쿠폰번호는 활성 access_level=1 코드만 해당한다(일반 이용자용, Lv.1 기준 배구공 100개·계정당 1회).
--     active access_level=2 코드(관리자 테스트용 Lv.2)는 기존 공유 로그인 경로를 유지한다.
--  5) point_ledger_v1 check 제약에 소비(STORE_SPEND/store)와 게임 적립(GAME_BALL/game) 코드를 추가한다.

-- 1) 쿠폰 판별: 활성 Lv.1 코드만 쿠폰 -------------------------------------------------
create or replace function public.beagu_coupon_lookup_v1(p_code_hash text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.beagu_level_codes%rowtype;
begin
  if p_code_hash is null or p_code_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('coupon', false);
  end if;
  -- v2.01.59 확정: 쿠폰번호는 활성 access_level=1 코드만 해당한다(Lv.1 기준 배구공 100개·계정당 1회).
  -- 관리자 테스트용 Lv.2 코드(access_level=2)는 기존 공유 로그인 경로를 그대로 쓴다.
  select * into a from public.beagu_level_codes
    where code_sha256 = p_code_hash and active and access_level = 1;
  if not found then
    return jsonb_build_object('coupon', false);
  end if;
  return jsonb_build_object('coupon', true, 'code_id', a.id, 'access_level', a.access_level, 'name', a.name);
end $$;

-- 2) 누적 획득 배구공(양수 적립 합계) ---------------------------------------------------
create or replace function beagu_private.point_earned_v1(p_member uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(points), 0)::int
  from beagu_private.point_ledger_v1
  where member_id = p_member and points > 0
$$;

-- 3) 적립: 레벨=누적 획득 기준, Lv.0 비설문·비쿠폰 상한 99 ---------------------------------
CREATE OR REPLACE FUNCTION beagu_private.point_award_v1(p_member uuid, p_reason text, p_points integer, p_source_type text, p_source_id text, p_survey_year integer DEFAULT NULL::integer, p_note text DEFAULT ''::text, p_created_by text DEFAULT 'system'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_existing uuid;
  v_id uuid;
  v_total integer;
  v_earned integer;
  v_grant integer;
  v_level smallint;
begin
  if p_member is null then
    return jsonb_build_object('awarded', false, 'outcome', 'missing_member');
  end if;
  if p_points <= 0 then
    return jsonb_build_object('awarded', false, 'outcome', 'non_positive_points');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_member::text, 2614));

  insert into beagu_private.point_accounts_v1(member_id) values (p_member)
  on conflict (member_id) do nothing;

  select id into v_existing from beagu_private.point_ledger_v1
    where reason_code = p_reason and source_type = p_source_type and source_id = p_source_id;
  if found then
    return jsonb_build_object('awarded', false, 'outcome', 'already_awarded', 'ledger_id', v_existing,
                              'total_points', beagu_private.point_total_v1(p_member),
                              'earned_points', beagu_private.point_earned_v1(p_member),
                              'level', beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(p_member)));
  end if;

  -- 소급 회원의 같은 연도 1스테이지 중복 적립 금지:
  -- 같은 설문연도에 LEGACY_LV1_GRANT / LEGACY_LV2_UPGRADE 가 있으면 1스테이지 보상은 건너뛴다.
  -- (1스테이지 응답 자체는 계속 가능하고 2~4스테이지 포인트는 정상 적립된다.)
  if p_reason = 'SURVEY_STAGE1' and p_survey_year is not null then
    if exists (
      select 1 from beagu_private.point_ledger_v1 l
      where l.member_id = p_member and l.survey_year = p_survey_year
        and l.reason_code in ('SURVEY_STAGE1', 'LEGACY_LV1_GRANT', 'LEGACY_LV2_UPGRADE')
    ) then
      return jsonb_build_object('awarded', false, 'outcome', 'stage1_already_credited',
                                'total_points', beagu_private.point_total_v1(p_member),
                                'earned_points', beagu_private.point_earned_v1(p_member),
                                'level', beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(p_member)));
    end if;
  end if;

  -- v2.01.59 경제 원칙: 레벨은 '양수(+) 적립 합계(누적 획득)'로만 판정한다.
  -- Lv.0 회원이 설문·쿠폰번호·소급·관리자 적립이 아닌 경로(예: 배구공 찾기 게임)로
  -- Lv.1 기준(100개)을 채울 수 없도록 99개에서 상한을 둔다. Lv.1 이상은 상한이 없다.
  v_earned := beagu_private.point_earned_v1(p_member);
  v_grant := p_points;
  if v_earned < beagu_private.point_policy_int_v1('lv1_threshold')
     and p_reason not in ('SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5','COUPON_LV1','INVITE_VALID','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE','ADMIN_ADJUST') then
    v_grant := greatest(0, least(p_points, greatest(beagu_private.point_policy_int_v1('lv1_threshold') - 1, 0) - v_earned));
    if v_grant <= 0 then
      return jsonb_build_object('awarded', false, 'outcome', 'lv0_cap_reached',
                                'total_points', beagu_private.point_total_v1(p_member),
                                'earned_points', v_earned,
                                'level', beagu_private.point_level_from_total_v1(v_earned));
    end if;
  end if;

  begin
    insert into beagu_private.point_ledger_v1
      (member_id, points, reason_code, survey_year, source_type, source_id, note, created_by)
    values
      (p_member, v_grant, p_reason, p_survey_year, p_source_type, p_source_id,
       coalesce(p_note, '') || case when v_grant < p_points then ' (Lv.0 상한 99개 적용)' else '' end,
       coalesce(p_created_by, 'system'))
    returning id into v_id;
  exception when unique_violation then
    select id into v_existing from beagu_private.point_ledger_v1
      where reason_code = p_reason and source_type = p_source_type and source_id = p_source_id;
    return jsonb_build_object('awarded', false, 'outcome', 'already_awarded', 'ledger_id', v_existing);
  end;

  v_total := beagu_private.point_total_v1(p_member);
  v_earned := beagu_private.point_earned_v1(p_member);
  v_level := beagu_private.point_level_from_total_v1(v_earned);

  -- Day 1 호환 동기화: 계정 등급은 0→1 만 올린다.
  -- account_level=2 허용 및 세션 access_level=2 반영은 Day 3 인증 함수 패치와 함께 확장한다.
  if v_level >= 1 then
    update beagu_private.member_short_codes_v2
      set account_level = 1
      where member_id = p_member and not disabled and account_level = 0;
  end if;

  return jsonb_build_object('awarded', true, 'outcome', 'awarded', 'ledger_id', v_id, 'delta', v_grant,
                            'total_points', v_total, 'earned_points', v_earned, 'level', v_level);
end $function$;

-- 4) 요약: 보유 배구공(total_points)·누적 획득(earned_points)·레벨 -----------------------------
CREATE OR REPLACE FUNCTION public.beagu_points_summary_v1(p_member_id uuid DEFAULT NULL::uuid, p_visitor_id text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_member uuid;
  v_total integer := 0;
  v_earned integer := 0;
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
  v_earned := beagu_private.point_earned_v1(v_member);
  v_level := beagu_private.point_level_from_total_v1(v_earned);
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
    'earned_points', v_earned,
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
end $function$;

-- 5) 원장 코드 확장: 게임 적립(GAME_BALL/game) · 스토어 사용(STORE_SPEND/store) -----------------
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_reason_code_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_reason_code_check
  check (reason_code = any (array[
    'SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5',
    'INVITE_VALID','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE','ADMIN_ADJUST','COUPON_LV1',
    'GAME_BALL','STORE_SPEND']));
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_source_type_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_source_type_check
  check (source_type = any (array[
    'survey_stage','invite_attribution','legacy_backfill','admin','coupon','game','store']));

-- 6) 스토어 사용(spend): 잔액에서만 차감, 누적 획득·레벨 불변 -----------------------------------
create or replace function beagu_private.point_spend_v1(
  p_member uuid,
  p_points integer,
  p_source_type text default 'store',
  p_source_id text default null,
  p_note text default ''
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_existing uuid;
  v_id uuid;
  v_balance integer;
  v_earned integer;
  v_level smallint;
begin
  if p_member is null then
    return jsonb_build_object('spent', false, 'outcome', 'missing_member');
  end if;
  if p_points is null or p_points <= 0 then
    return jsonb_build_object('spent', false, 'outcome', 'non_positive_spend');
  end if;
  if p_source_id is null or length(p_source_id) < 1 or length(p_source_id) > 200 then
    return jsonb_build_object('spent', false, 'outcome', 'missing_source_id');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_member::text, 2614));
  insert into beagu_private.point_accounts_v1(member_id) values (p_member)
  on conflict (member_id) do nothing;
  select id into v_existing from beagu_private.point_ledger_v1
    where reason_code = 'STORE_SPEND' and source_type = p_source_type and source_id = p_source_id;
  if found then
    return jsonb_build_object('spent', false, 'outcome', 'already_spent', 'ledger_id', v_existing,
      'total_points', beagu_private.point_total_v1(p_member),
      'earned_points', beagu_private.point_earned_v1(p_member),
      'level', beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(p_member)));
  end if;
  v_balance := beagu_private.point_total_v1(p_member);
  if v_balance < p_points then
    return jsonb_build_object('spent', false, 'outcome', 'insufficient_points', 'total_points', v_balance);
  end if;
  insert into beagu_private.point_ledger_v1
    (member_id, points, reason_code, source_type, source_id, note, created_by)
  values
    (p_member, -p_points, 'STORE_SPEND', p_source_type, p_source_id, coalesce(p_note, ''), 'system')
  returning id into v_id;
  v_balance := beagu_private.point_total_v1(p_member);
  v_earned := beagu_private.point_earned_v1(p_member);
  v_level := beagu_private.point_level_from_total_v1(v_earned);
  return jsonb_build_object('spent', true, 'outcome', 'spent', 'ledger_id', v_id, 'spent_points', p_points,
    'total_points', v_balance, 'earned_points', v_earned, 'level', v_level);
end $$;

-- 7) 권한 ---------------------------------------------------------------------------
revoke all on function public.beagu_coupon_lookup_v1(text) from public, anon, authenticated;
revoke all on function public.beagu_coupon_redeem_v1(text,text,text,text) from public, anon, authenticated;
revoke all on function public.beagu_points_summary_v1(uuid,text) from public, anon, authenticated;
grant execute on function public.beagu_coupon_lookup_v1(text) to service_role;
grant execute on function public.beagu_coupon_redeem_v1(text,text,text,text) to service_role;
grant execute on function public.beagu_points_summary_v1(uuid,text) to service_role;
revoke all on function beagu_private.point_earned_v1(uuid) from public, anon, authenticated;
revoke all on function beagu_private.point_award_v1(uuid,text,integer,text,text,integer,text,text) from public, anon, authenticated;
revoke all on function beagu_private.point_spend_v1(uuid,integer,text,text,text) from public, anon, authenticated;
grant execute on function beagu_private.point_earned_v1(uuid) to service_role;
grant execute on function beagu_private.point_award_v1(uuid,text,integer,text,text,integer,text,text) to service_role;
grant execute on function beagu_private.point_spend_v1(uuid,integer,text,text,text) to service_role;

-- 2026-12-24 끝: 배구공 경제 원칙 v1
