-- =====================================================================
-- 2026-12-27 v2.02.28s · 레벨 3(경험치 400 EXP) · 네온 Lv.3 해금 · 학교 상세 「역대 주관식 정보」와 댓글
-- =====================================================================
-- 석담님 지시(2026-12-27 23:02 / 23:08):
--   · 레벨 3 = 경험치(EXP) 400 (1,000→500→400, 배구공과 EXP 이원화 A안).
--   · 네온(회원증 디자인 «네온 스매시»)은 Lv.3부터 사용.
--   · 학교 상세 하단: 주변학교 2개 → 역대 주관식 정보(연도 + 일반화 한 문장) → 댓글 작성(저장→AI 요약·검토→게시).
--     댓글이 게시되면 EXP + 배구공 지급(일일/학교당 상한).
--
--  이 마이그레이션에서 바꾸는 것
--   1) point_policy_v1: lv3_threshold 400 · neon_min_level 3 · subjective_comment_* 정책
--   2) point_ledger_v1 CHECK: reason_code 'SUBJECTIVE_COMMENT', source_type 'school_note' 추가
--   3) beagu_private.point_level_from_total_v1: 400 이상 → 3 (EXP 레벨 0/1/2/3)
--   4) beagu_private.point_level_for_member_v1: 주석만 갱신(위 함수를 그대로 사용)
--   5) beagu_private.point_award_v1: SUBJECTIVE_COMMENT 는 EXP + 배구공 함께 적립
--   6) public.beagu_store_purchase_v1 · beagu_store_equip_v1: card_neon_smash 는 Lv.3 미만이면 LEVEL3_REQUIRED
--   7) 새 비공개 테이블: school_subjective_notes_v1(게시된 연도+한 문장) · school_subjective_comments_v1(접수 원문·검토)
--   8) 새 RPC(모두 service_role 전용):
--        · public.beagu_school_subjective_notes_v1(p_token_hash, p_school_id)          — Lv.3만 목록 조회
--        · public.beagu_school_subjective_comment_v1(p_token_hash, p_school_id, p_year, p_text) — Lv.3만 접수(대기)
--        · public.beagu_school_subjective_finalize_v1(p_comment_id, p_decision, p_sentence, p_note) — AI 요약 뒤 게시/보류/반려 + 보상
--        · public.beagu_school_subjective_note_admin_v1(p_school_id, p_year, p_sentence, p_source) — 기존 코퍼스 이관용(운영자)
--   9) Edge beagu-school-subjective-v1(같은 날 새 함수) 과 함께 배포.
--
--  ⚠️ 운영 DB 미적용 후보. 적용 순서: 배치 12~15차 SQL(20261227100000~104000) 다음,
--     Edge beagu-level-api v127 · beagu-school-subjective-v1 · 웹 v2.02.28s 보다 먼저.
--  ⚠️ 적용 전 라이브 함수 본문(pg_get_functiondef)과 대조할 것.
--     point_award_v1·beagu_store_purchase_v1 본문은 20261227104000, beagu_store_equip_v1 본문은 20261227102000 사본이다.
--  되돌리기: 아래 「되돌리기」 주석 참고.
-- =====================================================================
begin;

-- 1) 정책 상수 ---------------------------------------------------------------------
insert into beagu_private.point_policy_v1(policy_key, int_value, description) values
  ('lv3_threshold', 400, 'v2.02.28s Lv.3 달성 경험치(EXP) — 1,000→500→400 확정'),
  ('neon_min_level', 3, 'v2.02.28s 네온(회원증 디자인 네온 스매시) 사용 최소 레벨'),
  ('subjective_comment_points', 20, 'v2.02.28s 학교 주관식 정보 댓글 게시 보상(EXP·배구공 각 20)'),
  ('subjective_comment_daily_limit', 3, 'v2.02.28s 주관식 정보 댓글 하루 상한(회원당, KST)'),
  ('subjective_comment_school_daily_limit', 1, 'v2.02.28s 주관식 정보 댓글 학교당 하루 상한(회원당, KST)'),
  ('subjective_comment_min_chars', 10, 'v2.02.28s 주관식 정보 댓글 최소 글자 수(공백 제외)'),
  ('subjective_comment_max_chars', 400, 'v2.02.28s 주관식 정보 댓글 최대 글자 수')
on conflict (policy_key) do update
  set int_value = excluded.int_value, description = excluded.description, updated_at = now();

-- 2) 원장 reason_code / source_type 확장 --------------------------------------------
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_reason_code_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_reason_code_check
  check (reason_code = any (array[
    'SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5',
    'INVITE_VALID','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE','ADMIN_ADJUST','COUPON_LV1',
    'GAME_BALL','STORE_SPEND','REISSUE_LV2','SITE_INVITE','ARCADE_PLAY','STAY_CATCH',
    'SUBJECTIVE_COMMENT'
  ]::text[]));
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_source_type_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_source_type_check
  check (source_type = any (array[
    'survey_stage','invite_attribution','legacy_backfill','admin','coupon','game','store','member_reissue',
    'stay','legacy_referral_backfill','school_note'
  ]::text[]));

-- 3) EXP 레벨 판정 — 400 이상 Lv.3 ----------------------------------------------------
create or replace function beagu_private.point_level_from_total_v1(p_total integer)
returns smallint
language sql stable security definer set search_path = '' as $$
  select case
    when coalesce(p_total, 0) >= coalesce(beagu_private.point_policy_int_v1('lv3_threshold'), 400) then 3::smallint
    when coalesce(p_total, 0) >= coalesce(beagu_private.point_policy_int_v1('lv2_threshold'), 200) then 2::smallint
    when coalesce(p_total, 0) >= coalesce(beagu_private.point_policy_int_v1('lv1_threshold'), 100) then 1::smallint
    else 0::smallint
  end
$$;
comment on function beagu_private.point_level_from_total_v1(integer) is
  'v2.02.28s 경험치(EXP) 기준 레벨 0/1/2/3 — 100=Lv.1 · 200=Lv.2 · 400=Lv.3.';

-- 4) 회원 실효 레벨(게이트 반영) — 위 함수를 그대로 사용 -----------------------------
create or replace function beagu_private.point_level_for_member_v1(p_member uuid)
returns smallint
language sql stable security definer set search_path = '' as $$
  select case
    when p_member is null then 0::smallint
    when not beagu_private.point_stage_gate_ok_v1(p_member) then 0::smallint
    else beagu_private.point_level_from_total_v1(beagu_private.point_exp_v1(p_member))::smallint
  end
$$;
revoke all on function beagu_private.point_level_for_member_v1(uuid) from public, anon, authenticated;
grant execute on function beagu_private.point_level_for_member_v1(uuid) to service_role;
comment on function beagu_private.point_level_for_member_v1(uuid) is
  'v2.02.28s 실효 레벨: 설문 1스테이지/적립코드/레거시 자격 이력이 없으면 0, 있으면 경험치(EXP) 기준 0/1/2/3(400=Lv.3).';

-- 5) 포인트 적립 — SUBJECTIVE_COMMENT 는 EXP + 배구공 ---------------------------------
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
  --   EXP 지급 사유 = 설문 1~5단계 · 적립코드 · 동료 초대(INVITE_VALID·SITE_INVITE) · 소급(LEGACY_*) · 관리자 보정 · 재발급(REISSUE_LV2) · 주관식 댓글(SUBJECTIVE_COMMENT).
  --   게임(ARCADE_PLAY·GAME_BALL) · 체류 배구공(STAY_CATCH)은 배구공만 지급하고 EXP = 0.
  --   기존 Lv.0 상한 99개는 게임·체류 적립이 EXP를 올리지 않게 되어 더이상 필요 없다(배구공만 쌓인다).
  v_grant := p_points;
  v_is_exp := p_reason in ('SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5',
                           'SUBJECTIVE_COMMENT',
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
-- 6) 스토어 구매 — 네온 스매시는 Lv.3부터 ---------------------------------------------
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

  -- v2.02.28s Lv.3 해금(네온): «네온 스매시» 회원증 디자인은 경험치 Lv.3(EXP 400)부터 구매할 수 있다.
  if v_item.item_id = 'card_neon_smash'
     and beagu_private.point_level_for_member_v1(v_member) < coalesce(beagu_private.point_policy_int_v1('neon_min_level'), 3) then
    return jsonb_build_object(
      'ok', false, 'error', 'LEVEL3_REQUIRED', 'item_id', v_item.item_id, 'required_level', 3,
      'level', beagu_private.point_level_for_member_v1(v_member),
      'total_points', beagu_private.point_total_v1(v_member),
      'exp_points', beagu_private.point_exp_v1(v_member), 'earned_points', beagu_private.point_earned_v1(v_member));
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
-- 7) 회원증 디자인 장착 — 네온 스매시는 Lv.3부터 --------------------------------------
create or replace function public.beagu_store_equip_v1(p_member_id uuid default null, p_visitor_id text default null, p_item_id text default null)
returns jsonb
language plpgsql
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
  if p_item_id is not null then
    if p_item_id !~ '^[a-z0-9_]{3,40}$' then
      return jsonb_build_object('ok', false, 'error', 'INVALID_ITEM');
    end if;
    -- v2.02.28s Lv.3 해금(네온): Lv.3 미만은 «네온 스매시» 디자인을 장착할 수 없다(구매분도 잠금).
    if p_item_id = 'card_neon_smash'
       and beagu_private.point_level_for_member_v1(v_member) < coalesce(beagu_private.point_policy_int_v1('neon_min_level'), 3) then
      return jsonb_build_object('ok', false, 'error', 'LEVEL3_REQUIRED', 'item_id', p_item_id, 'required_level', 3,
        'level', beagu_private.point_level_for_member_v1(v_member));
    end if;
    if not exists (
      select 1 from beagu_private.store_owned_items_v1 o
      join beagu_private.store_items_v1 i on i.item_id = o.item_id and i.active and i.kind = 'member_card_design'
      where o.member_id = v_member and o.item_id = p_item_id
    ) then
      return jsonb_build_object('ok', false, 'error', 'NOT_OWNED');
    end if;
  end if;
  insert into beagu_private.member_card_designs_v1(member_id, equipped_item_id, updated_at)
  values (v_member, p_item_id, now())
  on conflict (member_id) do update
    set equipped_item_id = excluded.equipped_item_id, updated_at = now();
  return jsonb_build_object('ok', true, 'equipped_item_id', p_item_id);
end $$;

revoke all on function public.beagu_store_purchase_v1(uuid, text, text) from public, anon, authenticated;
grant execute on function public.beagu_store_purchase_v1(uuid, text, text) to service_role;
revoke all on function public.beagu_store_equip_v1(uuid, text, text) from public, anon, authenticated;
grant execute on function public.beagu_store_equip_v1(uuid, text, text) to service_role;

-- 8) 학교 주관식 정보 테이블 -----------------------------------------------------------
-- 8-a) 게시된 연도 + 일반화 한 문장 (신원 유추 단서 없음 — 원문은 여기에 넣지 않는다)
create table if not exists beagu_private.school_subjective_notes_v1 (
  note_id      bigint generated always as identity primary key,
  school_id    text not null check (school_id ~ '^[A-Z0-9]{7}$'),
  year         integer not null check (year between 2023 and 2030),
  sentence     text not null check (char_length(sentence) between 8 and 80),
  source       text not null default 'comment' check (source in ('corpus','comment')),
  status       text not null default 'published' check (status in ('published','hidden')),
  source_comment_id uuid,
  created_at   timestamptz not null default now()
);
comment on table beagu_private.school_subjective_notes_v1 is
  'v2.02.28s 학교 상세 「역대 주관식 정보」 — 연도 + 일반화 한 문장만 공개. 원문·특정 어투·개인 유추 단서 비저장.';
create index if not exists school_subjective_notes_school_year_idx
  on beagu_private.school_subjective_notes_v1 (school_id, year desc, note_id desc);
create unique index if not exists school_subjective_notes_unique_sentence_v1
  on beagu_private.school_subjective_notes_v1 (school_id, year, sentence);
revoke all on table beagu_private.school_subjective_notes_v1 from public, anon, authenticated;

-- 8-b) 댓글 접수(원문은 비공개 검토용) — 게시되면 status='published' + 요약 저장
create table if not exists beagu_private.school_subjective_comments_v1 (
  comment_id   uuid primary key default gen_random_uuid(),
  member_id    uuid not null,
  school_id    text not null check (school_id ~ '^[A-Z0-9]{7}$'),
  year         integer not null check (year between 2023 and 2030),
  raw_text     text not null check (char_length(raw_text) between 10 and 400),
  status       text not null default 'pending' check (status in ('pending','published','rejected')),
  summary      text,
  review_note  text,
  ledger_id    uuid,
  created_at   timestamptz not null default now(),
  reviewed_at  timestamptz
);
comment on table beagu_private.school_subjective_comments_v1 is
  'v2.02.28s 학교 상세 주관식 정보 댓글 접수·검토 원장. 원문은 비공개이며 공개되는 것은 AI가 일반화한 한 문장(summary)뿐이다.';
create index if not exists school_subjective_comments_member_day_idx
  on beagu_private.school_subjective_comments_v1 (member_id, created_at desc);
create index if not exists school_subjective_comments_school_idx
  on beagu_private.school_subjective_comments_v1 (school_id, created_at desc);
revoke all on table beagu_private.school_subjective_comments_v1 from public, anon, authenticated;

-- 8-c) 문장 안전 검사 — 한 문장·짧게·숫자/인명/학교명/따옴표/1인칭 금지(보수적)
create or replace function beagu_private.school_note_sentence_ok_v1(p_sentence text)
returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  s text := btrim(coalesce(p_sentence, ''));
begin
  if s is null or char_length(s) < 8 or char_length(s) > 80 then return false; end if;
  if s !~ '\.$' then return false; end if;
  -- 정확히 한 문장: 끝 마침표 하나 전에는 문장 부호·줄바꿈 없음
  if left(s, char_length(s) - 1) ~ '[.!?。！？\r\n]' then return false; end if;
  if s ~ '[0-9<>@]' or s ~ 'https?://|www\.' then return false; end if;
  if s ~ '["'']|[()\[\]{}]' then return false; end if;
  -- 특정인 호칭(이름+선생님/쌤), 학교명, 1인칭, 시점·사건 단서 금지
  if s ~ '[가-힣]{2,4}(선생님|쌤)' then return false; end if;
  if s ~ '[가-힣]{2,6}(초등학교|중학교|고등학교|초교|유치원)' or s ~ '[가-힣]{2,4}초([^등]|$)' then return false; end if;
  if s ~ '(^|[^가-힣])(제가|저는|내가|나는)([^가-힣]|$)|우리 반|담임' then return false; end if;
  if s ~ '어제|오늘|그날|지난주|이번 주|지난달' then return false; end if;
  -- v2.02.30d(#54271): 연령·성별·신원을 유추할 수 있는 단어가 하나라도 있으면 부적합(지우지 않고 통째로 보류)
  if s ~ '나이|연세|연령|젊|어린(?!이집)|어리|최연소|최고령|고령|노년|중년|장년|정년|퇴직|은퇴|신규\s*(교사|교원|선생|임용)|새내기|초임|저연차|고연차|연차가\s*(높|낮|많|적)' then return false; end if;
  if s ~ '남자|여자|남성|여성|남교사|여교사|남선생|여선생|남쌤|여쌤|남교원|여교원|그녀|아저씨|아줌마|할머니|할아버지' then return false; end if;
  if s ~ '아빠|엄마|아버지|어머니|부친|모친|남편|아내|배우자|부인|결혼|미혼|비혼|기혼|이혼|자녀|아들|딸|임신|출산|육아|산전|산후' then return false; end if;
  if s ~ '종교|기독|불교|천주교|가톨릭|개신교|교회|성당|법당|목사|신부님|스님|신자|전도' then return false; end if;
  if s ~ '출신|동문|모교|학벌|고향|향토|국적|귀화|탈북|다문화\s*가정' then return false; end if;
  if s ~ '정치|좌파|우파|당원|지지자|보수적|진보적|보수\s*성향|진보\s*성향|시위' then return false; end if;
  if s ~ '병원|진단|질환|질병|장애|수술|투병|우울|공황|요양|간병' then return false; end if;
  if s ~ '외모|못생|예쁘|잘생|뚱뚱|날씬|키가\s*(크|작)' then return false; end if;
  return true;
end $$;
revoke all on function beagu_private.school_note_sentence_ok_v1(text) from public, anon, authenticated;
grant execute on function beagu_private.school_note_sentence_ok_v1(text) to service_role;

-- 8-d) 세션 토큰(해시) → 회원 uuid (beagu_level_sessions · member_login_sessions_v2 · 레거시 매핑)
create or replace function beagu_private.level3_session_member_v1(p_token_hash text)
returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_member uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then return null; end if;
  select ls.member_id into v_member
    from public.beagu_level_sessions ls
   where ls.token_sha256 = p_token_hash and ls.expires_at > now()
     and ls.member_id is not null
   limit 1;
  if v_member is null then
    select li.member_id into v_member
      from public.beagu_level_sessions ls
      join beagu_private.member_legacy_identities_v2 li
        on li.campaign = ls.identity_campaign and li.visitor_id = ls.identity_visitor_id
     where ls.token_sha256 = p_token_hash and ls.expires_at > now()
       and ls.identity_visitor_id is not null
     limit 1;
  end if;
  if v_member is null then
    select ms.member_id into v_member
      from beagu_private.member_login_sessions_v2 ms
     where ms.token_hash = p_token_hash and ms.expires_at > now()
       and ms.account_level in (0, 1, 2)
     limit 1;
  end if;
  if v_member is null then return null; end if;
  if exists (select 1 from beagu_private.member_short_codes_v2 c where c.member_id = v_member and c.disabled) then
    return null;
  end if;
  return v_member;
end $$;
revoke all on function beagu_private.level3_session_member_v1(text) from public, anon, authenticated;
grant execute on function beagu_private.level3_session_member_v1(text) to service_role;

-- 9) Lv.3 잠금 응답 공통 JSON -----------------------------------------------------------
create or replace function beagu_private.level3_required_body_v1(p_member uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ok', false, 'error', 'LEVEL3_REQUIRED',
    'level', beagu_private.point_level_for_member_v1(p_member),
    'threshold', coalesce(beagu_private.point_policy_int_v1('lv3_threshold'), 400),
    'exp_points', beagu_private.point_exp_v1(p_member))
$$;
revoke all on function beagu_private.level3_required_body_v1(uuid) from public, anon, authenticated;
grant execute on function beagu_private.level3_required_body_v1(uuid) to service_role;

-- 10) RPC — 목록 조회(Lv.3 전용) --------------------------------------------------------
create or replace function public.beagu_school_subjective_notes_v1(p_token_hash text, p_school_id text)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_member uuid;
begin
  if p_school_id is null or p_school_id !~ '^[A-Z0-9]{7}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SCHOOL');
  end if;
  v_member := beagu_private.level3_session_member_v1(p_token_hash);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  end if;
  if beagu_private.point_level_for_member_v1(v_member) < 3 then
    return beagu_private.level3_required_body_v1(v_member);
  end if;
  return jsonb_build_object(
    'ok', true, 'level', 3, 'school_id', p_school_id,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('year', n.year, 'sentence', n.sentence) order by n.year desc, n.note_id desc)
      from (
        select note_id, year, sentence
          from beagu_private.school_subjective_notes_v1
         where school_id = p_school_id and status = 'published'
         order by year desc, note_id desc
         limit 40
      ) n), '[]'::jsonb));
end $$;
revoke all on function public.beagu_school_subjective_notes_v1(text, text) from public, anon, authenticated;
grant execute on function public.beagu_school_subjective_notes_v1(text, text) to service_role;
comment on function public.beagu_school_subjective_notes_v1(text, text) is
  'v2.02.28s 학교 상세 역대 주관식 정보 목록 — Lv.3(경험치 400)만. 연도 + 일반화 한 문장만 반환.';

-- 11) RPC — 댓글 접수(Lv.3 전용 · 저장만, 게시·보상은 AI 검토 뒤 finalize) ----------------
create or replace function public.beagu_school_subjective_comment_v1(
  p_token_hash text, p_school_id text, p_year integer, p_text text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_text text := btrim(coalesce(p_text, ''));
  v_min integer := coalesce(beagu_private.point_policy_int_v1('subjective_comment_min_chars'), 10);
  v_max integer := coalesce(beagu_private.point_policy_int_v1('subjective_comment_max_chars'), 400);
  v_daily_limit integer := coalesce(beagu_private.point_policy_int_v1('subjective_comment_daily_limit'), 3);
  v_school_limit integer := coalesce(beagu_private.point_policy_int_v1('subjective_comment_school_daily_limit'), 1);
  v_day_start timestamptz;
  v_used integer := 0;
  v_school_used integer := 0;
  v_current_year integer := extract(year from (now() at time zone 'Asia/Seoul'))::integer;
  v_existing uuid;
  v_id uuid;
begin
  if p_school_id is null or p_school_id !~ '^[A-Z0-9]{7}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SCHOOL');
  end if;
  if not exists (select 1 from public.schools s where s.school_id = p_school_id) then
    return jsonb_build_object('ok', false, 'error', 'SCHOOL_NOT_FOUND');
  end if;
  if p_year is null or p_year < 2023 or p_year > v_current_year then
    return jsonb_build_object('ok', false, 'error', 'INVALID_YEAR');
  end if;
  v_member := beagu_private.level3_session_member_v1(p_token_hash);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  end if;
  if beagu_private.point_level_for_member_v1(v_member) < 3 then
    return beagu_private.level3_required_body_v1(v_member);
  end if;
  if v_text ~ '[\x00-\x08\x0b\x0c\x0e-\x1f]' or char_length(v_text) < v_min or char_length(v_text) > v_max then
    return jsonb_build_object('ok', false, 'error', 'INVALID_TEXT', 'min_chars', v_min, 'max_chars', v_max);
  end if;

  perform pg_advisory_xact_lock(hashtextextended('school_subjective_comment:' || v_member::text, 2614));
  v_day_start := date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';

  select count(*) into v_used
    from beagu_private.school_subjective_comments_v1 c
   where c.member_id = v_member and c.created_at >= v_day_start and c.status <> 'rejected';
  if v_used >= v_daily_limit then
    return jsonb_build_object('ok', false, 'error', 'DAILY_LIMIT_REACHED', 'daily_used', v_used, 'daily_limit', v_daily_limit);
  end if;
  select count(*) into v_school_used
    from beagu_private.school_subjective_comments_v1 c
   where c.member_id = v_member and c.school_id = p_school_id and c.created_at >= v_day_start and c.status <> 'rejected';
  if v_school_used >= v_school_limit then
    return jsonb_build_object('ok', false, 'error', 'SCHOOL_DAILY_LIMIT_REACHED', 'school_daily_limit', v_school_limit);
  end if;
  select c.comment_id into v_existing
    from beagu_private.school_subjective_comments_v1 c
   where c.member_id = v_member and c.school_id = p_school_id and c.year = p_year
     and c.raw_text = v_text and c.status <> 'rejected'
   limit 1;
  if found then
    return jsonb_build_object('ok', false, 'error', 'DUPLICATE_COMMENT', 'comment_id', v_existing);
  end if;

  insert into beagu_private.school_subjective_comments_v1(member_id, school_id, year, raw_text)
  values (v_member, p_school_id, p_year, v_text)
  returning comment_id into v_id;

  return jsonb_build_object('ok', true, 'comment_id', v_id, 'status', 'pending',
    'year', p_year, 'daily_used', v_used + 1, 'daily_limit', v_daily_limit,
    'school_daily_used', v_school_used + 1, 'school_daily_limit', v_school_limit,
    'points_per_post', coalesce(beagu_private.point_policy_int_v1('subjective_comment_points'), 20));
end $$;
revoke all on function public.beagu_school_subjective_comment_v1(text, text, integer, text) from public, anon, authenticated;
grant execute on function public.beagu_school_subjective_comment_v1(text, text, integer, text) to service_role;
comment on function public.beagu_school_subjective_comment_v1(text, text, integer, text) is
  'v2.02.28s 학교 상세 주관식 정보 댓글 접수 — Lv.3만 · 저장만 하고 공개하지 않는다(하루 3건 · 학교당 1건).';

-- 12) RPC — AI 요약 검토 뒤 게시/보류/반려 + 보상 (service_role · Edge 전용) -------------
create or replace function public.beagu_school_subjective_finalize_v1(
  p_comment_id uuid, p_decision text, p_sentence text default null, p_note text default ''
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c beagu_private.school_subjective_comments_v1%rowtype;
  v_sentence text := nullif(btrim(coalesce(p_sentence, '')), '');
  v_points integer;
  v_award jsonb := '{}'::jsonb;
  v_awarded boolean := false;
  v_note_id bigint;
  v_delta integer := 0;
begin
  if p_comment_id is null or p_decision is null or p_decision not in ('publish','reject','hold') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;
  select * into c from beagu_private.school_subjective_comments_v1 where comment_id = p_comment_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'NOT_FOUND');
  end if;
  if c.status <> 'pending' then
    return jsonb_build_object('ok', true, 'outcome', 'already_processed', 'status', c.status, 'sentence', c.summary);
  end if;
  if p_decision = 'hold' then
    update beagu_private.school_subjective_comments_v1
       set review_note = left(coalesce(p_note, ''), 300), reviewed_at = now()
     where comment_id = p_comment_id;
    return jsonb_build_object('ok', true, 'outcome', 'held', 'status', 'pending');
  end if;
  if p_decision = 'reject' then
    update beagu_private.school_subjective_comments_v1
       set status = 'rejected', summary = left(v_sentence, 120), review_note = left(coalesce(p_note, ''), 300), reviewed_at = now()
     where comment_id = p_comment_id;
    return jsonb_build_object('ok', true, 'outcome', 'rejected', 'status', 'rejected');
  end if;

  if not beagu_private.school_note_sentence_ok_v1(v_sentence) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SENTENCE');
  end if;
  if exists (
    select 1 from beagu_private.school_subjective_notes_v1 n
     where n.school_id = c.school_id and n.year = c.year and n.sentence = v_sentence
  ) then
    update beagu_private.school_subjective_comments_v1
       set status = 'rejected', summary = v_sentence, review_note = 'duplicate sentence', reviewed_at = now()
     where comment_id = p_comment_id;
    return jsonb_build_object('ok', true, 'outcome', 'duplicate', 'status', 'rejected', 'sentence', v_sentence);
  end if;

  insert into beagu_private.school_subjective_notes_v1(school_id, year, sentence, source, source_comment_id)
  values (c.school_id, c.year, v_sentence, 'comment', c.comment_id)
  returning note_id into v_note_id;

  v_points := greatest(0, coalesce(beagu_private.point_policy_int_v1('subjective_comment_points'), 20));
  if v_points > 0 then
    v_award := beagu_private.point_award_v1(
      c.member_id, 'SUBJECTIVE_COMMENT', v_points, 'school_note',
      'school_note:' || c.comment_id::text, null, '학교 주관식 정보 댓글 보상', 'system');
    v_awarded := coalesce((v_award ->> 'awarded')::boolean, false);
    v_delta := case when v_awarded then coalesce((v_award ->> 'delta')::int, v_points) else 0 end;
  end if;

  update beagu_private.school_subjective_comments_v1
     set status = 'published', summary = v_sentence, review_note = left(coalesce(p_note, ''), 300), reviewed_at = now(),
         ledger_id = case when v_awarded then (v_award ->> 'ledger_id')::uuid else ledger_id end
   where comment_id = p_comment_id;

  return jsonb_build_object(
    'ok', true,
    'outcome', case when v_awarded then 'published' else 'published_no_award' end,
    'status', 'published', 'note_id', v_note_id, 'year', c.year, 'sentence', v_sentence,
    'award', jsonb_build_object(
      'awarded', v_awarded, 'points', v_delta,
      'total_points', coalesce((v_award ->> 'total_points')::int, beagu_private.point_total_v1(c.member_id)),
      'exp_points', coalesce((v_award ->> 'earned_points')::int, beagu_private.point_earned_v1(c.member_id)),
      'level', coalesce((v_award ->> 'level')::int, beagu_private.point_level_for_member_v1(c.member_id))));
end $$;
revoke all on function public.beagu_school_subjective_finalize_v1(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.beagu_school_subjective_finalize_v1(uuid, text, text, text) to service_role;
comment on function public.beagu_school_subjective_finalize_v1(uuid, text, text, text) is
  'v2.02.28s 주관식 정보 댓글 최종 처리 — 한 문장 안전 검사 통과 시 게시 + EXP·배구공 보상(멱등), 아니면 보류/반려.';

-- 13) RPC — 기존 코퍼스 이관·운영자 등록 (service_role) ---------------------------------
create or replace function public.beagu_school_subjective_note_admin_v1(
  p_school_id text, p_year integer, p_sentence text, p_source text default 'corpus'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_sentence text := nullif(btrim(coalesce(p_sentence, '')), '');
  v_source text := case when p_source = 'comment' then 'comment' else 'corpus' end;
  v_note_id bigint;
begin
  if p_school_id is null or p_school_id !~ '^[A-Z0-9]{7}$' or p_year is null or p_year < 2023 or p_year > 2030 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_REQUEST');
  end if;
  if not beagu_private.school_note_sentence_ok_v1(v_sentence) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SENTENCE');
  end if;
  insert into beagu_private.school_subjective_notes_v1(school_id, year, sentence, source)
  values (p_school_id, p_year, v_sentence, v_source)
  on conflict (school_id, year, sentence) do nothing
  returning note_id into v_note_id;
  return jsonb_build_object('ok', true, 'inserted', v_note_id is not null, 'note_id', v_note_id);
end $$;
revoke all on function public.beagu_school_subjective_note_admin_v1(text, integer, text, text) from public, anon, authenticated;
grant execute on function public.beagu_school_subjective_note_admin_v1(text, integer, text, text) to service_role;

commit;

-- 2026-12-27 끝: 레벨 3(EXP 400) · 네온 Lv.3 해금 · 학교 주관식 정보/댓글 — 운영 미적용 후보
-- 되돌리기 예시(적용 뒤 문제 시):
--   begin;
--   delete from beagu_private.school_subjective_notes_v1; delete from beagu_private.school_subjective_comments_v1;
--   drop table if exists beagu_private.school_subjective_notes_v1; drop table if exists beagu_private.school_subjective_comments_v1;
--   drop function if exists public.beagu_school_subjective_notes_v1(text,text);
--   drop function if exists public.beagu_school_subjective_comment_v1(text,text,integer,text);
--   drop function if exists public.beagu_school_subjective_finalize_v1(uuid,text,text,text);
--   drop function if exists public.beagu_school_subjective_note_admin_v1(text,integer,text,text);
--   drop function if exists beagu_private.school_note_sentence_ok_v1(text);
--   drop function if exists beagu_private.level3_session_member_v1(text);
--   drop function if exists beagu_private.level3_required_body_v1(uuid);
--   delete from beagu_private.point_policy_v1 where policy_key in ('lv3_threshold','neon_min_level','subjective_comment_points','subjective_comment_daily_limit','subjective_comment_school_daily_limit','subjective_comment_min_chars','subjective_comment_max_chars');
--   (그 뒤 20261227104000·20261227103000 본문으로 point_level_from_total_v1·point_level_for_member_v1·point_award_v1·beagu_store_purchase_v1, 20261227102000 본문으로 beagu_store_equip_v1 재적용 + reason/source CHECK 원복)
--   rollback/commit;
-- ⚠️ SUBJECTIVE_COMMENT 원장 행이 생긴 뒤에는 CHECK 를 되돌리기 전에 해당 행을 먼저 정리해야 한다(append-only 트리거 해제 필요).
