-- =====================================================================
-- 2026-12-27 v2.02.28p 로컬 배치 15차
--   ① 배구공(재화) · 경험치(EXP, 레벨 결정) 이원화(A안) + 기존 양(+) 누적 1:1 EXP 이관
--      - EXP 지급: 설문 1~5단계(SURVEY_STAGE1~5) · 적립코드(COUPON_LV1) · 동료 초대(INVITE_VALID·SITE_INVITE)
--        · 소급(LEGACY_LV1_GRANT·LEGACY_LV2_UPGRADE) · 관리자 보정(ADMIN_ADJUST) · 재발급(REISSUE_LV2)
--      - 배구공만(EXP=0): 플레이 게임(ARCADE_PLAY) · 볼리 토스(GAME_BALL) · 체류 배구공(STAY_CATCH)
--      - 스토어 사용(STORE_SPEND)은 배구공만 차감(EXP·레벨 불변)
--   ② 체류 배구공 잡기: public.beagu_stay_ball_award_v1 — 배구공 +1(STAY_CATCH, EXP 0), 최소 4분 30초 간격, 하루 12개
--   ③ 기존 설문 초대 실적 소급: valid_referrals × 20 을 배구공 + EXP 로 1회성·멱등 적립(legacy_referral_backfill)
--   ④ 옛 초대링크·같은 기기 visitor_id 만으로 계정 복구: public.beagu_legacy_invite_recover_v1
--      — 30일 세션 로그인 + 새 10자리 회원번호(학교명·시기·참여코드는 묻지 않는다)
--
--  ⚠ 운영 DB 미적용 후보. 적용 순서: 배치 12·13·14차 SQL(20261227100000~103000) 다음,
--     Edge beagu-level-api v126(+ _shared/points-system-v1.mjs) · 웹 v2.02.28p 보다 먼저.
--  되돌리기: 이 마이그레이션이 바꾼 함수를 직전 본문(20261227103000 · 101000)으로 재적용하고
--            point_ledger_v1.exp_points 컬럼·STAY_CATCH 행·legacy_referral_backfill 행은
--            point_ledger_no_update_delete 트리거를 잠시 끄고 지운다(아래 주석 참고).
-- =====================================================================
begin;

-- 0) 원장 reason_code / source_type 확장 --------------------------------------
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_reason_code_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_reason_code_check
  check (reason_code = any (array[
    'SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5',
    'INVITE_VALID','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE','ADMIN_ADJUST','COUPON_LV1',
    'GAME_BALL','STORE_SPEND','REISSUE_LV2','SITE_INVITE','ARCADE_PLAY','STAY_CATCH'
  ]::text[]));
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_source_type_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_source_type_check
  check (source_type = any (array[
    'survey_stage','invite_attribution','legacy_backfill','admin','coupon','game','store','member_reissue',
    'stay','legacy_referral_backfill'
  ]::text[]));

-- 1) exp_points 컬럼 + 기존 양(+) 누적 1:1 EXP 이관 ---------------------------------
alter table beagu_private.point_ledger_v1 add column if not exists exp_points integer not null default 0;
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_exp_points_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_exp_points_check
  check (exp_points >= 0 and exp_points <= 1000);
comment on column beagu_private.point_ledger_v1.exp_points is
  'v2.02.28p 경험치(EXP · 레벨 기준). 설문 1~5단계·적립코드·동료 초대·소급·관리자 보정만 양수, 게임·체류 배구공(STAY_CATCH)·스토어 사용은 0.';

-- append-only 가드 트리거를 잠시 끄고 기존 양(+) 점수를 그대로 초기 EXP로 이관한다(레벨·보유량 손실 0).
alter table beagu_private.point_ledger_v1 disable trigger point_ledger_no_update_delete;
update beagu_private.point_ledger_v1 set exp_points = points where points > 0 and exp_points = 0;
alter table beagu_private.point_ledger_v1 enable trigger point_ledger_no_update_delete;

-- 2) EXP 합계 헬퍼 -------------------------------------------------------------------
create or replace function beagu_private.point_exp_v1(p_member uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(exp_points), 0)::int
  from beagu_private.point_ledger_v1
  where member_id = p_member and exp_points > 0
$$;
revoke all on function beagu_private.point_exp_v1(uuid) from public, anon, authenticated;
grant execute on function beagu_private.point_exp_v1(uuid) to service_role;
comment on function beagu_private.point_exp_v1(uuid) is 'v2.02.28p 경험치(EXP) 합계 — 레벨 판정 기준.';

-- point_earned_v1 은 경험치(EXP) 합계를 돌려준다(기존 호출부·API earned_points 호환).
create or replace function beagu_private.point_earned_v1(p_member uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select beagu_private.point_exp_v1(p_member)
$$;
revoke all on function beagu_private.point_earned_v1(uuid) from public, anon, authenticated;
grant execute on function beagu_private.point_earned_v1(uuid) to service_role;

-- 3) 포인트 적립 — exp_points 이원화 반영 ----------------------------------------------
-- (3a) 적립 — EXP 사유면 exp_points = points, 게임·체류면 0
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
  v_exp integer;
  v_is_exp boolean;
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
                              'exp_points', beagu_private.point_exp_v1(p_member), 'earned_points', beagu_private.point_earned_v1(p_member),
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
                                'exp_points', beagu_private.point_exp_v1(p_member), 'earned_points', beagu_private.point_earned_v1(p_member),
                                'level', beagu_private.point_level_for_member_v1(p_member));
    end if;
  end if;

  -- v2.02.28p 이원화: 배구공(재화)과 경험치(EXP, 레벨 기준)를 분리한다.
  --   EXP 지급 사유 = 설문 1~5단계 · 적립코드 · 동료 초대(INVITE_VALID·SITE_INVITE) · 소급(LEGACY_*) · 관리자 보정 · 재발급(REISSUE_LV2).
  --   게임(ARCADE_PLAY·GAME_BALL) · 체류 배구공(STAY_CATCH)은 배구공만 지급하고 EXP = 0.
  --   기존 Lv.0 상한 99개는 게임·체류 적립이 EXP를 올리지 않게 되어 더이상 필요 없다(배구공만 쌓인다).
  v_grant := p_points;
  v_is_exp := p_reason in ('SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5',
                           'COUPON_LV1','INVITE_VALID','SITE_INVITE','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE',
                           'ADMIN_ADJUST','REISSUE_LV2');
  v_exp := case when v_is_exp then v_grant else 0 end;

  begin
    insert into beagu_private.point_ledger_v1
      (member_id, points, exp_points, reason_code, survey_year, source_type, source_id, note, created_by)
    values
      (p_member, v_grant, v_exp, p_reason, p_survey_year, p_source_type, p_source_id,
       coalesce(p_note, ''),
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
                            'total_points', v_total, 'exp_points', v_exp, 'earned_points', v_earned, 'level', v_level);
end $function$;

-- (3b) 사용 — 배구공만 차감(exp_points 0)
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
      'exp_points', beagu_private.point_exp_v1(p_member), 'earned_points', beagu_private.point_earned_v1(p_member),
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
    'total_points', v_balance, 'exp_points', beagu_private.point_exp_v1(p_member), 'earned_points', v_earned, 'level', v_level);
end $$;

-- (3c) 요약 — total_points(보유 배구공) · exp_points(경험치) · earned_points(=경험치, 호환)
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
  v_exp integer := 0;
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
  v_exp := beagu_private.point_exp_v1(v_member);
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
    'exp_points', v_exp,
    'earned_points', v_earned,
    'level', v_level,
    'effective_level', v_level,
    'policy', jsonb_build_object(
      'lv1_threshold', beagu_private.point_policy_int_v1('lv1_threshold'),
      'lv2_threshold', beagu_private.point_policy_int_v1('lv2_threshold')),
    'ledger', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select id, points, exp_points, reason_code, reason_code as reason, survey_year, note, created_at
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

-- (4) 스토어 — exp_points 병기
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
      'exp_points', beagu_private.point_exp_v1(v_member), 'earned_points', beagu_private.point_earned_v1(v_member),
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
      'exp_points', beagu_private.point_exp_v1(v_member), 'earned_points', beagu_private.point_earned_v1(v_member),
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
    'exp_points', (v_spend->>'earned_points')::int, 'earned_points', (v_spend->>'earned_points')::int,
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
    'exp_points', beagu_private.point_exp_v1(v_member), 'earned_points', beagu_private.point_earned_v1(v_member),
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
      'exp_points', beagu_private.point_exp_v1(v_member), 'earned_points', beagu_private.point_earned_v1(v_member),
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
      'exp_points', beagu_private.point_exp_v1(v_member), 'earned_points', beagu_private.point_earned_v1(v_member),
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
    'exp_points', coalesce((v_award->>'exp_points')::int, coalesce((v_award->>'earned_points')::int, beagu_private.point_earned_v1(v_member))), 'earned_points', coalesce((v_award->>'earned_points')::int, beagu_private.point_earned_v1(v_member)),
    'level', coalesce((v_award->>'level')::int, beagu_private.point_level_for_member_v1(v_member)));
end $$;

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
      'exp_points', beagu_private.point_exp_v1(v_member), 'earned_points', beagu_private.point_earned_v1(v_member),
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
    'exp_points', coalesce((v_award->>'exp_points')::int, coalesce((v_award->>'earned_points')::int, beagu_private.point_earned_v1(v_member))), 'earned_points', coalesce((v_award->>'earned_points')::int, beagu_private.point_earned_v1(v_member)),
    'level', coalesce((v_award->>'level')::int, beagu_private.point_level_for_member_v1(v_member))
  );
end $$;

revoke all on function public.beagu_arcade_award_v1(uuid, text, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.beagu_arcade_award_v1(uuid, text, uuid, text, integer) to service_role;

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

-- 8) 체류 배구공 잡기 적립 — 배구공 +1 (EXP 0, STAY_CATCH) -------------------------------
insert into beagu_private.point_policy_v1(policy_key, int_value, description) values
  ('stay_ball_daily_limit', 12, 'v2.02.28p 체류 배구공 잡기 하루 상한(개)'),
  ('stay_ball_min_interval_seconds', 270, 'v2.02.28p 체류 배구공 적립 최소 간격(초) — 5분 주기보다 짧게 4분 30초'),
  ('stay_ball_first_spawn_seconds', 600, 'v2.02.28p 페이지 10분 체류 후 체류 배구공 첫 등장(초)'),
  ('stay_ball_interval_seconds', 300, 'v2.02.28p 체류 배구공 등장 간격(초) — 이후 5분마다')
on conflict (policy_key) do update
  set int_value = excluded.int_value, description = excluded.description, updated_at = now();

create or replace function public.beagu_stay_ball_award_v1(
  p_member_id uuid default null,
  p_visitor_id text default null,
  p_round_id text default null
)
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
  v_limit := coalesce(beagu_private.point_policy_int_v1('stay_ball_daily_limit'), 12);
  v_gap := coalesce(beagu_private.point_policy_int_v1('stay_ball_min_interval_seconds'), 270);
  v_day := to_char(now() at time zone 'Asia/Seoul', 'YYYYMMDD');

  select max(created_at) into v_last
    from beagu_private.point_ledger_v1
   where member_id = v_member and reason_code = 'STAY_CATCH';
  if v_last is not null and v_last > now() - make_interval(secs => v_gap) then
    return jsonb_build_object('ok', true, 'awarded', false, 'outcome', 'too_soon',
      'retry_after_seconds', greatest(1, ceil(extract(epoch from (v_last + make_interval(secs => v_gap) - now()))))::int,
      'daily_used', (select count(*) from beagu_private.point_ledger_v1 l
                      where l.member_id = v_member and l.reason_code = 'STAY_CATCH'
                        and l.created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')),
      'daily_limit', v_limit,
      'total_points', beagu_private.point_total_v1(v_member),
      'exp_points', beagu_private.point_exp_v1(v_member),
      'earned_points', beagu_private.point_earned_v1(v_member),
      'level', beagu_private.point_level_for_member_v1(v_member));
  end if;

  select count(*) into v_used
    from beagu_private.point_ledger_v1 l
   where l.member_id = v_member and l.reason_code = 'STAY_CATCH'
     and l.created_at >= (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  if v_used >= v_limit then
    return jsonb_build_object('ok', true, 'awarded', false, 'outcome', 'daily_limit_reached',
      'daily_used', v_used, 'daily_limit', v_limit,
      'total_points', beagu_private.point_total_v1(v_member),
      'exp_points', beagu_private.point_exp_v1(v_member),
      'earned_points', beagu_private.point_earned_v1(v_member),
      'level', beagu_private.point_level_for_member_v1(v_member));
  end if;

  v_source := 'stay:' || v_member::text || ':' || v_day || ':' || p_round_id;
  v_award := beagu_private.point_award_v1(v_member, 'STAY_CATCH', 1, 'stay', v_source, null, '페이지 체류 배구공 잡기', 'system');
  v_awarded := coalesce((v_award->>'awarded')::boolean, false);
  return jsonb_build_object(
    'ok', true,
    'awarded', v_awarded,
    'outcome', coalesce(v_award->>'outcome', 'unknown'),
    'delta', coalesce((v_award->>'delta')::int, 0),
    'balls', 1,
    'exp', 0,
    'daily_used', v_used + case when v_awarded then 1 else 0 end,
    'daily_limit', v_limit,
    'total_points', coalesce((v_award->>'total_points')::int, beagu_private.point_total_v1(v_member)),
    'exp_points', coalesce((v_award->>'exp_points')::int, beagu_private.point_exp_v1(v_member)),
    'earned_points', coalesce((v_award->>'earned_points')::int, beagu_private.point_earned_v1(v_member)),
    'level', coalesce((v_award->>'level')::int, beagu_private.point_level_for_member_v1(v_member)));
end $$;
revoke all on function public.beagu_stay_ball_award_v1(uuid, text, text) from public, anon, authenticated;
grant execute on function public.beagu_stay_ball_award_v1(uuid, text, text) to service_role;
comment on function public.beagu_stay_ball_award_v1(uuid, text, text) is
  'v2.02.28p 체류 배구공 잡기 — 배구공 +1(EXP 0, STAY_CATCH). 최소 4분 30초 간격 · 하루 12개.';

-- 9) 기존 설문 초대 실적 소급 적립 (1회성 · idempotent) --------------------------------
--   challenge_referral_profiles.valid_referrals > 0 ↔ member_legacy_identities_v2.member_id
--   valid_referrals × 20 만큼 배구공(points) + 경험치(exp_points), reason INVITE_VALID,
--   source_type legacy_referral_backfill, source_id visitor_id(1,000개 초과 시 :2, :3 …).
--   원장 points CHECK(<= 1000) 때문에 50명(1,000개) 단위로 나눠 넣는다. 재실행해도 중복 0.
insert into beagu_private.point_ledger_v1
  (member_id, points, exp_points, reason_code, survey_year, source_type, source_id, note, created_by)
select m.member_id,
       least(p.valid_referrals * 20 - (chunk.i - 1) * 1000, 1000),
       least(p.valid_referrals * 20 - (chunk.i - 1) * 1000, 1000),
       'INVITE_VALID', 2026, 'legacy_referral_backfill',
       case when chunk.i = 1 then p.visitor_id::text else p.visitor_id::text || ':' || chunk.i::text end,
       '기존 설문 초대 실적 소급 (' || p.valid_referrals || '명 × 20 = ' || (p.valid_referrals * 20) || ')',
       'system'
  from beagu_private.challenge_referral_profiles p
  join beagu_private.member_legacy_identities_v2 m
    on m.campaign = p.campaign and m.visitor_id = p.visitor_id
 cross join lateral generate_series(1, ceil(p.valid_referrals * 20 / 1000.0)::int) as chunk(i)
 where p.campaign = '2026' and p.valid_referrals > 0 and not p.disabled
   and (p.valid_referrals * 20 - (chunk.i - 1) * 1000) > 0
   and not exists (
     select 1 from beagu_private.point_ledger_v1 l
      where l.reason_code = 'INVITE_VALID' and l.source_type = 'legacy_referral_backfill'
        and l.source_id = case when chunk.i = 1 then p.visitor_id::text else p.visitor_id::text || ':' || chunk.i::text end)
on conflict (reason_code, source_type, source_id) do nothing;

-- 10) 옛 초대링크 · 같은 기기 기록으로 회원 계정 복구 -------------------------------------
--   · 같은 기기: localStorage 의 옛 visitor_id(UUID)만으로 복구(별도 입력 없음).
--   · 다른 기기: 옛 초대링크의 8자리 short_code · 64hex 추천 토큰 · visitor UUID 중 하나만 입력.
--   · 설문 학교명·시기·참여코드는 묻지 않는다(초대받은 선생님의 학교명은 알 수 없다).
--   · 레거시 회원(member_legacy_identities_v2)은 members_v1 행이 없어 10자리 회원번호를 만들 수 없으므로
--     같은 member_id로 members_v1 행을 보장한 뒤 새 10자리 회원번호를 발급한다(EXP·배구공·레벨 유지).
create or replace function public.beagu_legacy_invite_recover_v1(
  p_ref text default null,
  p_visitor_id uuid default null,
  p_token_hash text default null
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_ref text := nullif(btrim(coalesce(p_ref, '')), '');
  v_visitor uuid := p_visitor_id;
  v_profile beagu_private.challenge_referral_profiles%rowtype;
  v_member uuid;
  v_code text;
  v_account integer;
  v_disabled boolean;
  v_level smallint;
  v_expiry timestamptz;
  v_existing beagu_private.member_login_sessions_v2%rowtype;
  v_mode text;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  -- 1) 옛 초대링크 코드 해석: 8자리 short_code · 64hex 추천 토큰 · visitor UUID
  if v_ref is not null then
    if v_ref ~ '^[A-Za-z0-9_-]{8}$' then
      select * into v_profile from beagu_private.challenge_referral_profiles
        where campaign = '2026' and short_code = v_ref limit 1;
      if v_profile.campaign is not null then v_visitor := v_profile.visitor_id; end if;
    elsif v_ref ~ '^[a-f0-9]{64}$' then
      select * into v_profile from beagu_private.challenge_referral_profiles
        where campaign = '2026' and referral_token_sha256 = v_ref limit 1;
      if v_profile.campaign is not null then v_visitor := v_profile.visitor_id; end if;
    elsif v_ref ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      v_visitor := v_ref::uuid;
    end if;
  end if;
  if v_visitor is null then
    return jsonb_build_object('ok', false, 'error', 'REF_NOT_FOUND');
  end if;

  -- 2) 옛 visitor_id → 회원(개인참여코드 시절 계정)
  select li.member_id into v_member
    from beagu_private.member_legacy_identities_v2 li
   where li.campaign = '2026' and li.visitor_id = v_visitor;
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'REF_NOT_FOUND');
  end if;

  if not public.beagu_consume_login_budget() then
    return jsonb_build_object('ok', false, 'error', 'RATE_LIMITED');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_token_hash, 2604));

  v_mode := case when p_visitor_id is not null and p_visitor_id = v_visitor then 'device' else 'invite_link' end;

  -- 같은 토큰 재전송은 기존 세션을 그대로 돌려준다(멱등).
  select * into v_existing from beagu_private.member_login_sessions_v2 where token_hash = p_token_hash;
  if found then
    if v_existing.member_id <> v_member or v_existing.expires_at <= now() then
      return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
    end if;
    select participation_code, account_level, disabled into v_code, v_account, v_disabled
      from beagu_private.member_short_codes_v2 where member_id = v_member;
    return jsonb_build_object('ok', true, 'memberId', v_member, 'member_number', v_code,
      'level', beagu_private.point_level_for_member_v1(v_member), 'accountLevel', v_account,
      'authKind', 'personal', 'expires_at', v_existing.expires_at, 'mode', v_mode,
      'exp_points', beagu_private.point_exp_v1(v_member), 'total_points', beagu_private.point_total_v1(v_member));
  end if;
  -- 이미 다른 자격으로 쓰인 토큰 해시는 재사용하지 않는다.
  if exists (select 1 from beagu_private.members_v1 where credential_hash = p_token_hash and member_id <> v_member)
     or exists (select 1 from public.beagu_level_sessions where token_sha256 = p_token_hash) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;
  if exists (select 1 from beagu_private.members_v1 where credential_hash = p_token_hash and member_id = v_member) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;

  -- 3) 레거시 회원이면 같은 member_id로 members_v1 행을 보장한 뒤 새 10자리 회원번호를 만든다.
  insert into beagu_private.members_v1(member_id, participation_code, credential_hash)
  values (v_member, 'M0-' || upper(encode(extensions.gen_random_bytes(16), 'hex')),
          encode(extensions.gen_random_bytes(32), 'hex'))
  on conflict (member_id) do nothing;

  v_code := beagu_private.member_short_code_v2(v_member);
  v_level := beagu_private.point_level_for_member_v1(v_member);

  select account_level, disabled into v_account, v_disabled
    from beagu_private.member_short_codes_v2 where member_id = v_member;
  if v_disabled is true or v_account = 3 then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_DISABLED');
  end if;
  -- 계정 등급은 레벨에 맞춰 올리기만 한다(내리지 않는다).
  if v_level >= 2 and v_account < 2 then
    update beagu_private.member_short_codes_v2 set account_level = 2 where member_id = v_member and not disabled;
    v_account := 2;
  elsif v_level >= 1 and v_account < 1 then
    update beagu_private.member_short_codes_v2 set account_level = 1 where member_id = v_member and not disabled;
    v_account := 1;
  end if;

  v_expiry := now() + interval '30 days';
  insert into beagu_private.member_login_sessions_v2(token_hash, member_id, account_level, expires_at)
  values (p_token_hash, v_member, v_account, v_expiry);

  return jsonb_build_object('ok', true, 'memberId', v_member, 'member_number', v_code,
    'level', v_level, 'accountLevel', v_account, 'authKind', 'personal',
    'expires_at', v_expiry, 'mode', v_mode,
    'exp_points', beagu_private.point_exp_v1(v_member),
    'total_points', beagu_private.point_total_v1(v_member),
    'valid_referrals', (select coalesce(max(valid_referrals), 0) from beagu_private.challenge_referral_profiles
                          where campaign = '2026' and visitor_id = v_visitor));
end $$;
revoke all on function public.beagu_legacy_invite_recover_v1(text, uuid, text) from public, anon, authenticated;
grant execute on function public.beagu_legacy_invite_recover_v1(text, uuid, text) to service_role;
comment on function public.beagu_legacy_invite_recover_v1(text, uuid, text) is
  'v2.02.28p 옛 초대링크(8자리 short_code · 64hex 토큰 · visitor UUID) 또는 같은 기기 visitor_id로 레거시 회원 복구 — 30일 세션 + 새 10자리 회원번호. 학교명·참여코드는 묻지 않는다.';
-- 11) 공지사항 마지막 5번 — 옛 초대링크로 회원번호 되찾기 안내(사용자 지시) ------------------
--   audience 'all' 공지 본문 끝에 5. 항목을 한 번만 붙인다(이미 붙었으면 아무 일 없음).
update public.beagu_notice_audience_v1
   set body = rtrim(body) || E'\n\n5. 예전에 동료에게 보냈던 초대링크로 회원번호를 되찾을 수 있습니다. 볼리 채팅창(또는 우측 하단 비서 볼리)에 그 초대링크 주소를 그대로 붙여 넣어 보내시거나, 「회원번호가 기억나지 않아요」라고 물은 뒤 「🔗 옛 초대링크로 찾기」를 고르시면 자동으로 로그인되고 새 10자리 회원번호와 보유 배구공·경험치를 안내해 드립니다. 같은 기기에서 예전에 쓰셨다면 링크 없이도 바로 찾아 드려요. (참여코드·학교 이름은 묻지 않습니다.)',
       revision = revision + 1,
       updated_at = now()
 where audience = 'all'
   and body not like '%5. 예전에 동료에게 보냈던 초대링크%';


commit;
-- 2026-12-27 끝: 배치 15차 (경험치 이원화 · 체류 배구공 · 초대 실적 소급 · 옛 초대링크 복구) — 운영 미적용 후보
-- 되돌리기 예시(적용 뒤 문제 시):
--   begin;
--   alter table beagu_private.point_ledger_v1 disable trigger point_ledger_no_update_delete;
--   delete from beagu_private.point_ledger_v1 where reason_code = 'STAY_CATCH';
--   delete from beagu_private.point_ledger_v1 where source_type = 'legacy_referral_backfill';
--   alter table beagu_private.point_ledger_v1 enable trigger point_ledger_no_update_delete;
--   alter table beagu_private.point_ledger_v1 drop column if exists exp_points;
--   (그 뒤 20261227103000 · 101000 본문으로 함수 8개 재적용, reason/source CHECK 원복)
--   rollback/commit;
