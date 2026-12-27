-- =====================================================================
-- 2026-12-27 v2.02.28o 로컬 배치 14차 · Lv.1 설문 1스테이지 필수 게이트(적립코드 예외) + 게임 1,000점당 1개
-- =====================================================================
-- 석담님 지시:
--  1) 「설문조사 1스테이지를 하지 않으면 레벨1레벨업 불가능하게 해두자 기존 적립코드 레벨업은 예외로 두고」
--  2) 「게임포인트도 5000점이 아니라 1000점당 한개로 하향하자」
--
--  게이트 규칙 (v2.02.28o)
--   - 개인 회원의 Lv.1 이상 실효 레벨은 '자격 이력'이 있을 때만 누적 배구공(earned)으로 올라간다.
--     자격 이력 = point_ledger_v1.reason_code in ('SURVEY_STAGE1','COUPON_LV1','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE')
--                 또는 survey_sessions_v1(회원 세션).highest_stage_completed >= 1
--                 또는 survey_stage_completions_v1 stage 1 완료.
--   - 게임(GAME_BALL/ARCADE_PLAY)·유효 초대(INVITE_VALID)·관리자 조정(ADMIN_ADJUST)만으로 누적 100+가 되어도
--     설문 1스테이지 완료·적립코드 사용 이력이 없으면 레벨은 0을 넘지 않는다(누적 배구공 earned_points 자체는 그대로 표시).
--   - 적립코드 사용(COUPON_LV1)은 예외 — COUPON_LV1 원장이 생기면 게이트를 통과해 Lv.1(또는 Lv.2)까지 열린다.
--   - 기존 레거시 Lv.1/Lv.2(LEGACY_*)·기존 계정 account_level>=1 은 그대로 유지한다(강제 강등 없음).
--
--  ⚠️ 운영 DB 미적용 후보. 적용 전 라이브 함수 본문(pg_get_functiondef)과 대조할 것.
--  ⚠️ 적용 순서: 배치 13차 SQL(20261227101000·101100·102000) 다음, Edge v125 · 웹 v2.02.28o 보다 먼저.
--  되돌리기: 아래 함수들을 직전 정의로 재적용(변경 전 본문 백업 = pg_get_functiondef 출력) + arcade policy 5000 복원.
-- =====================================================================
begin;

-- 1) Lv.1 게이트 자격 이력 -------------------------------------------------------------
create or replace function beagu_private.point_stage_gate_ok_v1(p_member uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from beagu_private.point_ledger_v1 l
     where l.member_id = p_member
       and l.reason_code in ('SURVEY_STAGE1', 'COUPON_LV1', 'LEGACY_LV1_GRANT', 'LEGACY_LV2_UPGRADE')
  )
  or exists (
    select 1 from beagu_private.survey_sessions_v1 s
     where s.member_id = p_member and s.highest_stage_completed >= 1
  )
  or exists (
    select 1 from beagu_private.survey_stage_completions_v1 c
      join beagu_private.survey_sessions_v1 s on s.session_id = c.session_id
     where s.member_id = p_member and c.stage = 1
  )
$$;
revoke all on function beagu_private.point_stage_gate_ok_v1(uuid) from public, anon, authenticated;
grant execute on function beagu_private.point_stage_gate_ok_v1(uuid) to service_role;
comment on function beagu_private.point_stage_gate_ok_v1(uuid) is
  'v2.02.28o Lv.1 이상 게이트 자격 이력(설문 1스테이지 완료 · 적립코드 사용 · 레거시 소급). 없으면 실효 레벨 0.';

-- 2) 회원 실효 레벨(게이트 반영) -------------------------------------------------------
create or replace function beagu_private.point_level_for_member_v1(p_member uuid)
returns smallint
language sql stable security definer set search_path = '' as $$
  select case
    when p_member is null then 0::smallint
    when not beagu_private.point_stage_gate_ok_v1(p_member) then 0::smallint
    else beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(p_member))::smallint
  end
$$;
revoke all on function beagu_private.point_level_for_member_v1(uuid) from public, anon, authenticated;
grant execute on function beagu_private.point_level_for_member_v1(uuid) to service_role;
comment on function beagu_private.point_level_for_member_v1(uuid) is
  'v2.02.28o 실효 레벨: 설문 1스테이지/적립코드/레거시 자격 이력이 없으면 0, 있으면 누적 배구공 기준 0/1/2.';

-- 3) 공개 회원 레벨 조회(Edge check()가 호출) --------------------------------------------
create or replace function public.beagu_member_level_v1(p_member uuid)
returns smallint
language sql stable security definer set search_path = '' as $$
  select beagu_private.point_level_for_member_v1(p_member)
$$;
revoke all on function public.beagu_member_level_v1(uuid) from public, anon, authenticated;
grant execute on function public.beagu_member_level_v1(uuid) to service_role;

-- 4) 포인트 적립 — 레벨·계정 등급을 게이트 기준으로 ---------------------------------------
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
                              'level', beagu_private.point_level_for_member_v1(p_member));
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
                                'level', beagu_private.point_level_for_member_v1(p_member));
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
                                'level', beagu_private.point_level_for_member_v1(p_member));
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
  v_level := beagu_private.point_level_for_member_v1(p_member);

  -- v2.02.28o: 레벨은 point_level_for_member_v1(설문 1스테이지/적립코드/레거시 게이트) 결과 — 게이트 없이 누적만 쌓이면 0.
  -- 계정 등급(account_level)은 0→1 만 올린다(게이트 통과 시 v_level>=1일 때만).
  -- account_level=2 허용 및 세션 access_level=2 반영은 Day 3 인증 함수 패치와 함께 확장한다.
  if v_level >= 1 then
    update beagu_private.member_short_codes_v2
      set account_level = 1
      where member_id = p_member and not disabled and account_level = 0;
  end if;

  return jsonb_build_object('awarded', true, 'outcome', 'awarded', 'ledger_id', v_id, 'delta', v_grant,
                            'total_points', v_total, 'earned_points', v_earned, 'level', v_level);
end $function$;

-- 5) 포인트 사용 — 반환 레벨을 게이트 기준으로 -------------------------------------------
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
      'level', beagu_private.point_level_for_member_v1(p_member));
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
  v_level := beagu_private.point_level_for_member_v1(p_member);
  return jsonb_build_object('spent', true, 'outcome', 'spent', 'ledger_id', v_id, 'spent_points', p_points,
    'total_points', v_balance, 'earned_points', v_earned, 'level', v_level);
end $$;

-- 6) 포인트 요약(points_summary) — 레벨을 게이트 기준으로 ---------------------------------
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
  v_level := beagu_private.point_level_for_member_v1(v_member);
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

-- 7) 스토어 구매·요약 — 레벨을 게이트 기준으로 -------------------------------------------
create or replace function public.beagu_store_purchase_v1(p_member_id uuid default null, p_visitor_id text default null, p_item_id text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_member uuid;
  v_item beagu_private.store_items_v1%rowtype;
  v_owned boolean;
  v_spend jsonb;
  v_outcome text;
  v_equipped text;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  if p_item_id is null or p_item_id !~ '^[a-z0-9_]{3,40}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ITEM');
  end if;
  select * into v_item from beagu_private.store_items_v1 where item_id = p_item_id and active;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ITEM');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_member::text, 2614));
  select d.equipped_item_id into v_equipped from beagu_private.member_card_designs_v1 d where d.member_id = v_member;

  select exists (select 1 from beagu_private.store_owned_items_v1 o where o.member_id = v_member and o.item_id = v_item.item_id) into v_owned;
  if v_owned then
    return jsonb_build_object(
      'ok', true, 'purchased', false, 'outcome', 'already_owned', 'item_id', v_item.item_id,
      'kind', v_item.kind,
      'total_points', beagu_private.point_total_v1(v_member),
      'earned_points', beagu_private.point_earned_v1(v_member),
      'level', beagu_private.point_level_for_member_v1(v_member),
      'equipped_item_id', v_equipped);
  end if;

  v_spend := beagu_private.point_spend_v1(
    v_member, v_item.price_points, 'store',
    'store:' || v_member::text || ':' || v_item.item_id,
    (case when v_item.kind = 'bolly_skin' then '볼리 캐릭터 ' else '회원증 디자인 ' end) || v_item.name
  );
  if coalesce((v_spend->>'spent')::boolean, false) is not true then
    v_outcome := coalesce(v_spend->>'outcome', 'spend_failed');
    return jsonb_build_object(
      'ok', false,
      'error', case when v_outcome = 'insufficient_points' then 'INSUFFICIENT_POINTS' else 'PURCHASE_FAILED' end,
      'outcome', v_outcome,
      'item_id', v_item.item_id, 'price_points', v_item.price_points,
      'total_points', beagu_private.point_total_v1(v_member),
      'earned_points', beagu_private.point_earned_v1(v_member),
      'level', beagu_private.point_level_for_member_v1(v_member));
  end if;

  insert into beagu_private.store_owned_items_v1(member_id, item_id, price_points, ledger_id)
  values (v_member, v_item.item_id, v_item.price_points, (v_spend->>'ledger_id')::uuid)
  on conflict (member_id, item_id) do nothing;

  -- v2.02.28n: 회원증 디자인만 즉시 회원증에 적용한다. 볼리 스킨은 구매만 하고 착용은 따로(store_equip_bolly).
  if v_item.kind = 'member_card_design' then
    insert into beagu_private.member_card_designs_v1(member_id, equipped_item_id, updated_at)
    values (v_member, v_item.item_id, now())
    on conflict (member_id) do update
      set equipped_item_id = excluded.equipped_item_id, updated_at = now();
    v_equipped := v_item.item_id;
  end if;

  return jsonb_build_object(
    'ok', true, 'purchased', true, 'outcome', 'purchased', 'item_id', v_item.item_id,
    'kind', v_item.kind,
    'price_points', v_item.price_points, 'spent_points', v_item.price_points,
    'ledger_id', v_spend->>'ledger_id', 'equipped_item_id', v_equipped,
    'total_points', (v_spend->>'total_points')::int,
    'earned_points', (v_spend->>'earned_points')::int,
    'level', (v_spend->>'level')::int);
end $$;

create or replace function public.beagu_store_summary_v1(p_member_id uuid default null, p_visitor_id text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_member uuid;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  return jsonb_build_object(
    'ok', true,
    'member_id', v_member,
    'total_points', beagu_private.point_total_v1(v_member),
    'earned_points', beagu_private.point_earned_v1(v_member),
    'level', beagu_private.point_level_for_member_v1(v_member),
    'equipped_item_id', (select d.equipped_item_id from beagu_private.member_card_designs_v1 d where d.member_id = v_member),
    'equipped_bolly_skin', coalesce(
      (select b.equipped_item_id from beagu_private.member_bolly_skins_v1 b where b.member_id = v_member), 'bolly_base'),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'item_id', i.item_id,
        'kind', i.kind,
        'name', i.name,
        'tagline', i.tagline,
        'price_points', i.price_points,
        'owned', exists (select 1 from beagu_private.store_owned_items_v1 o where o.member_id = v_member and o.item_id = i.item_id),
        'equipped', exists (select 1 from beagu_private.member_card_designs_v1 d where d.member_id = v_member and d.equipped_item_id = i.item_id)
      ) order by i.price_points desc, i.sort_order asc), '[]'::jsonb)
      from beagu_private.store_items_v1 i
      where i.active)
  );
end $$;

-- 8) 볼리 토스 적립 — 초기 반환 레벨을 게이트 기준으로 ------------------------------------
create or replace function public.beagu_store_toss_award_v1(p_member_id uuid default null, p_visitor_id text default null, p_round_id text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_day text;
  v_last timestamptz;
  v_used integer := 0;
  v_limit integer;
  v_gap integer;
  v_source text;
  v_award jsonb;
  v_awarded boolean;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  if p_round_id is null or p_round_id !~ '^[a-z0-9-]{8,64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ROUND');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_member::text, 2614));
  v_limit := coalesce(beagu_private.point_policy_int_v1('toss_daily_limit'), 5);
  v_gap := coalesce(beagu_private.point_policy_int_v1('toss_min_interval_seconds'), 10);
  v_day := to_char(now() at time zone 'Asia/Seoul', 'YYYYMMDD');

  select max(created_at) into v_last
    from beagu_private.point_ledger_v1
   where member_id = v_member and reason_code = 'GAME_BALL' and source_type = 'game' and source_id like 'toss:%';
  if v_last is not null and v_last > now() - make_interval(secs => v_gap) then
    return jsonb_build_object('ok', true, 'awarded', false, 'outcome', 'too_soon',
      'daily_used', (select count(*) from beagu_private.point_ledger_v1 l
                      where l.member_id = v_member and l.reason_code = 'GAME_BALL' and l.source_type = 'game'
                        and l.source_id like 'toss:%'
                        and l.created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')),
      'daily_limit', v_limit,
      'total_points', beagu_private.point_total_v1(v_member),
      'earned_points', beagu_private.point_earned_v1(v_member),
      'level', beagu_private.point_level_for_member_v1(v_member));
  end if;

  select count(*) into v_used
    from beagu_private.point_ledger_v1 l
   where l.member_id = v_member and l.reason_code = 'GAME_BALL' and l.source_type = 'game' and l.source_id like 'toss:%'
     and l.created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  if v_used >= v_limit then
    return jsonb_build_object('ok', true, 'awarded', false, 'outcome', 'daily_limit_reached',
      'daily_used', v_used, 'daily_limit', v_limit,
      'total_points', beagu_private.point_total_v1(v_member),
      'earned_points', beagu_private.point_earned_v1(v_member),
      'level', beagu_private.point_level_for_member_v1(v_member));
  end if;

  v_source := 'toss:' || v_member::text || ':' || v_day || ':' || p_round_id;
  v_award := beagu_private.point_award_v1(v_member, 'GAME_BALL', 1, 'game', v_source, null, '볼리 토스 미니게임 10초 성공', 'system');
  v_awarded := coalesce((v_award->>'awarded')::boolean, false);
  return jsonb_build_object(
    'ok', true,
    'awarded', v_awarded,
    'outcome', coalesce(v_award->>'outcome', 'unknown'),
    'delta', coalesce((v_award->>'delta')::int, 0),
    'daily_used', v_used + case when v_awarded then 1 else 0 end,
    'daily_limit', v_limit,
    'total_points', coalesce((v_award->>'total_points')::int, beagu_private.point_total_v1(v_member)),
    'earned_points', coalesce((v_award->>'earned_points')::int, beagu_private.point_earned_v1(v_member)),
    'level', coalesce((v_award->>'level')::int, beagu_private.point_level_for_member_v1(v_member)));
end $$;

-- 9) 사이트 입장 초대 — Lv.1 자격도 게이트 기준 ------------------------------------------
create or replace function public.beagu_site_invite_v1(p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_member uuid := p_member_id;
  v_earned integer;
  v_account integer;
  inv beagu_private.site_invite_codes_v1%rowtype;
  v_code text;
  v_bytes bytea;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i integer;
  attempt integer;
begin
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  end if;
  -- 개인 Lv.1 이상: 누적 배구공 ≥ lv1_threshold 또는 회원번호 account_level ≥ 1.
  v_earned := beagu_private.point_earned_v1(v_member);
  select coalesce(max(account_level), 0) into v_account
    from beagu_private.member_short_codes_v2
   where member_id = v_member and not disabled;
  if v_account < 1 and beagu_private.point_level_for_member_v1(v_member) < 1 then
    return jsonb_build_object('ok', false, 'error', 'LV1_REQUIRED', 'points', v_earned);
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_member::text, 2615));
  select * into inv from beagu_private.site_invite_codes_v1 where member_id = v_member;
  if found then
    return jsonb_build_object('ok', true, 'code', inv.code, 'site_invite_id', inv.site_invite_id,
                              'active', inv.active, 'existing', true);
  end if;

  for attempt in 1..10 loop
    v_bytes := extensions.gen_random_bytes(10);
    v_code := '';
    for i in 0..9 loop
      v_code := v_code || substr(v_alphabet, 1 + (get_byte(v_bytes, i) & 31), 1);
    end loop;
    begin
      insert into beagu_private.site_invite_codes_v1(member_id, code, code_sha256)
      values (v_member, v_code, encode(extensions.digest(v_code, 'sha256'), 'hex'))
      returning * into inv;
      return jsonb_build_object('ok', true, 'code', inv.code, 'site_invite_id', inv.site_invite_id,
                                'active', true, 'existing', false);
    exception when unique_violation then
      null; -- 코드 충돌: 재시도(회원 충돌이면 아래에서 기존 재조회)
    end;
  end loop;
  select * into inv from beagu_private.site_invite_codes_v1 where member_id = v_member;
  if found then
    return jsonb_build_object('ok', true, 'code', inv.code, 'site_invite_id', inv.site_invite_id,
                              'active', inv.active, 'existing', true);
  end if;
  return jsonb_build_object('ok', false, 'error', 'SITE_INVITE_UNAVAILABLE');
end $$;

-- 10) 플레이 게임 적립 — 1,000점당 1개(arcade_points_per_ball=1000) -------------------------
insert into beagu_private.point_policy_v1(policy_key, int_value, description)
values ('arcade_points_per_ball', 1000, 'v2.02.28o 플레이 게임 1,000점당 배구공 1개(제한 없음)')
on conflict (policy_key) do update
  set int_value = excluded.int_value, description = excluded.description, updated_at = now();

create or replace function public.beagu_arcade_award_v1(
  p_member_id uuid default null,
  p_visitor_id text default null,
  p_arcade_session uuid default null,
  p_game text default null,
  p_score integer default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_member uuid;
  v_per_ball integer;
  v_row public.arcade_game_scores%rowtype;
  v_balls integer;
  v_award jsonb;
  v_awarded boolean;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  if p_arcade_session is null or p_game is null or p_game not in ('volleyball_25', 'teacher_run_retirement') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ROUND');
  end if;

  select * into v_row from public.arcade_game_scores s
   where s.session_id = p_arcade_session and s.game = p_game
   limit 1;
  if not found or p_score is null or v_row.score <> p_score then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ROUND');
  end if;

  v_per_ball := coalesce(beagu_private.point_policy_int_v1('arcade_points_per_ball'), 1000);
  if v_per_ball <= 0 then v_per_ball := 1000; end if;
  v_balls := floor(v_row.score::numeric / v_per_ball)::integer;
  if v_balls <= 0 then
    return jsonb_build_object('ok', true, 'awarded', false, 'outcome', 'below_threshold', 'delta', 0, 'balls', 0,
      'score', v_row.score, 'total_points', beagu_private.point_total_v1(v_member),
      'earned_points', beagu_private.point_earned_v1(v_member),
      'level', beagu_private.point_level_for_member_v1(v_member));
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_member::text, 2614));
  -- 한 번에 최대 1000개까지만 한 원장 행으로 (CHECK points <= 1000). 그 이상은 1000개씩 나눠 적립.
  v_award := beagu_private.point_award_v1(
    v_member, 'ARCADE_PLAY', least(v_balls, 1000), 'game',
    'arcade:' || v_member::text || ':' || p_arcade_session::text,
    null, case when p_game = 'volleyball_25' then '선생님배구 게임 적립' else '험난한 교직생활 게임 적립' end, 'system'
  );
  v_awarded := coalesce((v_award->>'awarded')::boolean, false);
  if v_awarded and v_balls > 1000 then
    declare v_chunk integer := 1001; v_left integer := v_balls - 1000;
    begin
      while v_left > 0 loop
        v_award := beagu_private.point_award_v1(
          v_member, 'ARCADE_PLAY', least(v_left, 1000), 'game',
          'arcade:' || v_member::text || ':' || p_arcade_session::text || ':' || v_chunk::text,
          null, '플레이 게임 적립', 'system'
        );
        v_left := v_left - least(v_left, 1000);
        v_chunk := v_chunk + 1;
      end loop;
    end;
  end if;
  return jsonb_build_object(
    'ok', true, 'awarded', v_awarded, 'outcome', coalesce(v_award->>'outcome', 'unknown'),
    'delta', case when v_awarded then v_balls else 0 end, 'balls', v_balls, 'score', v_row.score,
    'total_points', coalesce((v_award->>'total_points')::int, beagu_private.point_total_v1(v_member)),
    'earned_points', coalesce((v_award->>'earned_points')::int, beagu_private.point_earned_v1(v_member)),
    'level', coalesce((v_award->>'level')::int, beagu_private.point_level_for_member_v1(v_member))
  );
end $$;

revoke all on function public.beagu_arcade_award_v1(uuid, text, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.beagu_arcade_award_v1(uuid, text, uuid, text, integer) to service_role;

commit;
-- 2026-12-27 끝: Lv.1 게이트 + 게임 1,000점당 1개 (운영 미적용 후보)
