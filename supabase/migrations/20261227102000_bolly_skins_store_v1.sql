-- v2.02.28n — 볼리 캐릭터 스킨 4종 스토어 판매·장착 (로컬 배치 13차 · 석담님 「볼리캐릭터구매안돼」 수정).
-- 운영 DB 미적용 후보. 정오 통합 배포 때 SQL 먼저 → beagu-level-api(v124: points-system store_equip_bolly 포함) → 웹.
-- 체크리스트: work/v202228/server/deploy-notes.md 9절.
--
--  · store_items_v1.kind CHECK 에 'bolly_skin' 추가 + 유료 볼리 스킨 4종 등록(60·90·120·150개).
--  · member_bolly_skins_v1 : 회원별 착용 중인 볼리 스킨(없으면 기본 볼리 bolly_base).
--  · public.beagu_store_purchase_v1 : 회원증 디자인(card_*)만 member_card_designs_v1.equipped_item_id 를 덮어쓴다.
--      볼리 스킨(bolly_*)은 구매만 하고 회원증 디자인을 건드리지 않는다(착용은 store_equip_bolly).
--  · public.beagu_store_equip_v1    : 회원증 디자인(member_card_design)만 장착할 수 있게 kind 검증을 더한다.
--  · public.beagu_store_equip_bolly_v1 : 소유한 볼리 스킨 장착( null → 기본 볼리 ).
--  · public.beagu_store_summary_v1  : equipped_bolly_skin 필드 추가('bolly_base' | 'bolly_*').
-- 되돌리기: 20261224170000_beagu_store_and_toss_v1.sql 의 purchase/equip/summary 본문 재적용 + 볼리 상품·테이블 drop.
begin;

-- 1) 상품 종류에 bolly_skin 추가 + 유료 볼리 스킨 4종 등록 --------------------------------
alter table beagu_private.store_items_v1 drop constraint if exists store_items_v1_kind_check;
alter table beagu_private.store_items_v1 add constraint store_items_v1_kind_check
  check (kind = any (array['member_card_design','bolly_skin']::text[]));

insert into beagu_private.store_items_v1(item_id, kind, name, tagline, price_points, sort_order, active) values
  ('bolly_rose',     'bolly_skin', '리본 로즈 볼리',     '소프트 핑크 · 미니 리본 · 발그레한 볼',       60, 11, true),
  ('bolly_lavender', 'bolly_skin', '라벤더 티타임 볼리', '파스텔 라벤더 · 진주와 별 반짝임',            90, 12, true),
  ('bolly_sage',     'bolly_skin', '세이지 플로럴 볼리', '차분한 세이지 민트 · 작은 꽃잎과 잎사귀',    120, 13, true),
  ('bolly_gold',     'bolly_skin', '골드 문라이트 볼리', '크림·샴페인 골드 · 초승달과 우아한 안경',    150, 14, true)
on conflict (item_id) do update
  set kind = excluded.kind, name = excluded.name, tagline = excluded.tagline,
      price_points = excluded.price_points, sort_order = excluded.sort_order, active = true;

-- 2) 회원별 볼리 스킨 착용 -----------------------------------------------------------------
create table if not exists beagu_private.member_bolly_skins_v1 (
  member_id        uuid primary key references beagu_private.members_v1(member_id) on delete cascade,
  equipped_item_id text null references beagu_private.store_items_v1(item_id),
  updated_at       timestamptz not null default now()
);
comment on table beagu_private.member_bolly_skins_v1 is
  'v2.02.28n 회원별 볼리 캐릭터 스킨 착용. 행이 없거나 equipped_item_id 가 null 이면 기본 볼리(bolly_base).';

-- 3) 스토어 구매 — 회원증 디자인(card_*)만 회원증에 덮어쓴다. 볼리 스킨(bolly_*)은 구매만 ------------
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
      'level', beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(v_member)),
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
      'level', beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(v_member)));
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

-- 4) 회원증 디자인 장착 — member_card_design 종류만 허용 ---------------------------------------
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

-- 5) 볼리 캐릭터 스킨 장착(소유 확인 · null 이면 기본 볼리) -----------------------------------
create or replace function public.beagu_store_equip_bolly_v1(p_member_id uuid default null, p_visitor_id text default null, p_item_id text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare v_member uuid; v_owned boolean;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  if p_item_id is null then
    insert into beagu_private.member_bolly_skins_v1(member_id, equipped_item_id, updated_at)
    values (v_member, null, now())
    on conflict (member_id) do update set equipped_item_id = null, updated_at = now();
    return jsonb_build_object('ok', true, 'equipped_bolly_skin', 'bolly_base');
  end if;
  if p_item_id !~ '^[a-z0-9_]{3,40}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ITEM');
  end if;
  select exists(
    select 1 from beagu_private.store_owned_items_v1 o
    join beagu_private.store_items_v1 i on i.item_id = o.item_id
    where o.member_id = v_member and o.item_id = p_item_id and i.kind = 'bolly_skin' and i.active
  ) into v_owned;
  if not v_owned then
    return jsonb_build_object('ok', false, 'error', 'NOT_OWNED');
  end if;
  insert into beagu_private.member_bolly_skins_v1(member_id, equipped_item_id, updated_at)
  values (v_member, p_item_id, now())
  on conflict (member_id) do update set equipped_item_id = excluded.equipped_item_id, updated_at = now();
  return jsonb_build_object('ok', true, 'equipped_bolly_skin', p_item_id);
end $$;

-- 6) 스토어 요약 — equipped_bolly_skin 포함 --------------------------------------------------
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
    'level', beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(v_member)),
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

-- 7) 권한 -----------------------------------------------------------------------------------
revoke all on function public.beagu_store_purchase_v1(uuid, text, text) from public, anon, authenticated;
revoke all on function public.beagu_store_equip_v1(uuid, text, text) from public, anon, authenticated;
revoke all on function public.beagu_store_equip_bolly_v1(uuid, text, text) from public, anon, authenticated;
revoke all on function public.beagu_store_summary_v1(uuid, text) from public, anon, authenticated;
grant execute on function public.beagu_store_purchase_v1(uuid, text, text) to service_role;
grant execute on function public.beagu_store_equip_v1(uuid, text, text) to service_role;
grant execute on function public.beagu_store_equip_bolly_v1(uuid, text, text) to service_role;
grant execute on function public.beagu_store_summary_v1(uuid, text) to service_role;

comment on function public.beagu_store_equip_bolly_v1(uuid, text, text) is 'v2.02.28n 볼리 캐릭터 스킨 착용(소유 확인). null 이면 기본 볼리.';
comment on function public.beagu_store_purchase_v1(uuid, text, text) is 'v2.02.28n 스토어 구매 — 회원증 디자인(card_*)만 즉시 적용, 볼리 스킨(bolly_*)은 구매만.';
comment on function public.beagu_store_summary_v1(uuid, text) is 'v2.02.28n 스토어 요약 — equipped_bolly_skin 포함.';

commit;
