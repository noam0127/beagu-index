-- =====================================================================
-- 2026-12-24 v2.02.01 · 배구지수 스토어(회원증 디자인 4종) + 볼리 토스 미니게임 적립 v1
-- =====================================================================
-- 원칙
--  1) 스토어 가격은 서버(DB)가 권위다. 클라이언트가 보낸 가격은 쓰지 않는다.
--  2) 구매는 point_spend_v1(잔액 차감, STORE_SPEND)만 사용한다.
--     레벨은 누적 획득(point_earned_v1) 기준이므로 구매·사용으로 레벨이 내려가지 않는다.
--  3) 보유 아이템은 회원당 1회(멱등). 같은 아이템을 다시 사도 추가 차감하지 않는다.
--  4) 토스 미니게임 적립은 GAME_BALL +1. Lv.0은 point_award_v1의 99개 상한이 그대로 적용되고,
--     Lv.1 이상은 상한 없이 적립된다. 하루 상한(toss_daily_limit=5)과 최소 간격(10초)으로 어뷰징을 막는다.
--  5) 회원증 디자인은 '회원증 디자인 4종'만 출시한다(골든 마스터 제외). 가격 내림차순 진열.
--  6) 운영 적용 파일은 코드 전용 후보 정책(supabase/ 변경 금지) 때문에 sql/ 아래에 둔다.
-- =====================================================================

-- 1) 상품 카탈로그 ------------------------------------------------------------
create table if not exists beagu_private.store_items_v1 (
  item_id      text primary key check (item_id ~ '^[a-z0-9_]{3,40}$'),
  kind         text not null check (kind in ('member_card_design')),
  name         text not null check (length(name) between 1 and 40),
  tagline      text not null default '' check (length(tagline) <= 80),
  price_points integer not null check (price_points between 1 and 1000),
  sort_order   integer not null default 0,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

comment on table beagu_private.store_items_v1 is
  'v2.02.01 스토어 상품 카탈로그. 가격의 권위는 이 표이며 클라이언트가 보낸 가격을 쓰지 않는다.';

insert into beagu_private.store_items_v1(item_id, kind, name, tagline, price_points, sort_order, active)
values
  ('card_champion',     'member_card_design', '챔피언 에디션', '프리미엄 스페셜 에디션 · 가장 빛나는 회원증', 150, 10, true),
  ('card_neon_smash',   'member_card_design', '네온 스매시',   '네온 스트라이프가 흐르는 코트 스타일',        120, 20, true),
  ('card_court_classic','member_card_design', '코트 클래식',   '초록 코트의 정석, 클래식 회원증',              90, 30, true),
  ('card_sky_court',    'member_card_design', '스카이 코트',   '맑은 하늘빛 데일리 회원증',                    60, 40, true)
on conflict (item_id) do update
  set kind = excluded.kind, name = excluded.name, tagline = excluded.tagline,
      price_points = excluded.price_points, sort_order = excluded.sort_order, active = excluded.active;

-- 2) 보유 아이템(회원당 1회) -----------------------------------------------------
create table if not exists beagu_private.store_owned_items_v1 (
  member_id    uuid not null references beagu_private.point_accounts_v1(member_id),
  item_id      text not null references beagu_private.store_items_v1(item_id),
  price_points integer not null check (price_points between 0 and 1000),
  ledger_id    uuid references beagu_private.point_ledger_v1(id),
  acquired_at  timestamptz not null default now(),
  primary key (member_id, item_id)
);

comment on table beagu_private.store_owned_items_v1 is
  'v2.02.01 스토어 보유 아이템. (member_id, item_id) 1회 구매 멱등. 지급 원장은 point_ledger_v1(STORE_SPEND).';

-- 3) 회원증에 적용 중인 디자인 ---------------------------------------------------
create table if not exists beagu_private.member_card_designs_v1 (
  member_id        uuid primary key references beagu_private.point_accounts_v1(member_id),
  equipped_item_id text references beagu_private.store_items_v1(item_id),
  updated_at       timestamptz not null default now()
);

comment on table beagu_private.member_card_designs_v1 is
  'v2.02.01 회원증에 적용 중인 디자인(equipped_item_id). null이면 기본 디자인. 보유한 아이템만 적용할 수 있다.';

-- 4) 정책 값 ---------------------------------------------------------------
insert into beagu_private.point_policy_v1(policy_key, int_value, description)
values
  ('toss_daily_limit', 5, 'v2.02.01 볼리 토스 미니게임 10초 성공 일일 적립 상한(회원당 하루)'),
  ('toss_min_interval_seconds', 10, 'v2.02.01 볼리 토스 미니게임 적립 사이 최소 간격(초)')
on conflict (policy_key) do update
  set int_value = excluded.int_value, description = excluded.description, updated_at = now();

-- 5) 카탈로그 조회 ------------------------------------------------------------
create or replace function public.beagu_store_catalog_v1()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ok', true,
    'items', coalesce(jsonb_agg(jsonb_build_object(
      'item_id', i.item_id,
      'kind', i.kind,
      'name', i.name,
      'tagline', i.tagline,
      'price_points', i.price_points
    ) order by i.price_points desc, i.sort_order asc), '[]'::jsonb))
  from beagu_private.store_items_v1 i
  where i.active;
$$;

-- 6) 내 스토어 요약(보유·적용·잔액) ------------------------------------------------
create or replace function public.beagu_store_summary_v1(p_member_id uuid default null, p_visitor_id text default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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

-- 7) 구매(잔액 차감 + 보유 저장 + 바로 적용) -----------------------------------------
create or replace function public.beagu_store_purchase_v1(p_member_id uuid default null, p_visitor_id text default null, p_item_id text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_item beagu_private.store_items_v1%rowtype;
  v_owned boolean;
  v_spend jsonb;
  v_outcome text;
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

  select exists (select 1 from beagu_private.store_owned_items_v1 o where o.member_id = v_member and o.item_id = v_item.item_id) into v_owned;
  if v_owned then
    return jsonb_build_object(
      'ok', true, 'purchased', false, 'outcome', 'already_owned', 'item_id', v_item.item_id,
      'total_points', beagu_private.point_total_v1(v_member),
      'earned_points', beagu_private.point_earned_v1(v_member),
      'level', beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(v_member)),
      'equipped_item_id', (select d.equipped_item_id from beagu_private.member_card_designs_v1 d where d.member_id = v_member));
  end if;

  v_spend := beagu_private.point_spend_v1(
    v_member, v_item.price_points, 'store',
    'store:' || v_member::text || ':' || v_item.item_id,
    '회원증 디자인 ' || v_item.name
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

  insert into beagu_private.member_card_designs_v1(member_id, equipped_item_id, updated_at)
  values (v_member, v_item.item_id, now())
  on conflict (member_id) do update
    set equipped_item_id = excluded.equipped_item_id, updated_at = now();

  return jsonb_build_object(
    'ok', true, 'purchased', true, 'outcome', 'purchased', 'item_id', v_item.item_id,
    'price_points', v_item.price_points, 'spent_points', v_item.price_points,
    'ledger_id', v_spend->>'ledger_id', 'equipped_item_id', v_item.item_id,
    'total_points', (v_spend->>'total_points')::int,
    'earned_points', (v_spend->>'earned_points')::int,
    'level', (v_spend->>'level')::int);
end $$;

-- 8) 보유 디자인 적용(또는 기본 디자인으로 되돌리기: p_item_id null) ---------------------
create or replace function public.beagu_store_equip_v1(p_member_id uuid default null, p_visitor_id text default null, p_item_id text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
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
      join beagu_private.store_items_v1 i on i.item_id = o.item_id and i.active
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

-- 9) 볼리 토스 미니게임 10초 성공 적립 (+1 배구공 · 일일 상한 · 최소 간격) -------------------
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
      'level', beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(v_member)));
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
      'level', beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(v_member)));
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
    'level', coalesce((v_award->>'level')::int, beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(v_member))));
end $$;

-- 10) 권한: 서버(service_role)만 실행 -------------------------------------------------
revoke all on function public.beagu_store_catalog_v1() from public, anon, authenticated;
revoke all on function public.beagu_store_summary_v1(uuid, text) from public, anon, authenticated;
revoke all on function public.beagu_store_purchase_v1(uuid, text, text) from public, anon, authenticated;
revoke all on function public.beagu_store_equip_v1(uuid, text, text) from public, anon, authenticated;
revoke all on function public.beagu_store_toss_award_v1(uuid, text, text) from public, anon, authenticated;
grant execute on function public.beagu_store_catalog_v1() to service_role;
grant execute on function public.beagu_store_summary_v1(uuid, text) to service_role;
grant execute on function public.beagu_store_purchase_v1(uuid, text, text) to service_role;
grant execute on function public.beagu_store_equip_v1(uuid, text, text) to service_role;
grant execute on function public.beagu_store_toss_award_v1(uuid, text, text) to service_role;

-- 2026-12-24 끝: 스토어(회원증 디자인 4종) + 볼리 토스 미니게임 적립 v1
