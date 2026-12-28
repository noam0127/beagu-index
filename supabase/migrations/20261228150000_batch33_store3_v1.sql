-- v2.02.33b — 로컬 배치 33차 · 신규 스토어 3종(비교 칸 확장권 · 볼리 질문권 · 피드카드 은은한 꾸미기) + 대화 문맥 확정 학교 메타.
-- 운영 DB 미적용 후보. 자정 통합 배포 때 SQL 먼저 → beagu-level-api(후보) → beagu-school-qa-v1(후보) → 웹 순서.
-- 되돌리기: 아래 「되돌리기」 절 참고.
--
--  · store_items_v1.kind CHECK 에 compare_slot · question_ticket · feed_card_deco 추가 + 상품 5종 등록
--       compare_slot(80개 · 최대 3회 구매 · 학교/지역 비교 공용 +1칸, 2→5칸)
--       question_ticket(30개 · 보관형 · 사용 시 오늘 볼리 질문 한도 +5회)
--       feed_deco_ribbon(50개) · feed_deco_sparkle(50개) · feed_deco_gold(80개) — 모두의 피드 카드에 7일간 표시
--  · member_compare_slots_v1  : 회원별 비교 칸 확장 횟수(0..3) — 2 + extra_slots = 2..5칸
--  · member_question_tickets_v1 : 회원별 보관 중인 볼리 질문권 수(사용 시 -1)
--  · public.qa_question_bonus_v1 : 세션 토큰 해시별·KST 날짜별 오늘의 추가 질문 한도(질문권 1장 = +5)
--  · beagu_private.feed_card_deco_placements_v1 : 학교별 활성 꾸미기(7일 만료 · 학교당 1개 · 회원·꾸미기당 1학교)
--  · beagu_store_summary_v1 확장: compare_slots · compare_slot_unlocks · question_tickets · feed_card_decoration_placements
--  · beagu_store_purchase_v1 확장: compare_slot(반복·최대 3회) · question_ticket(반복) · feed_card_deco(1종 1회 · 적용은 따로)
--  · 신규 RPC: beagu_store_use_question_ticket_v1 · beagu_store_apply_card_deco_v1
--              beagu_public_feed_card_decos_v1 · qa_get_question_bonus_v1
begin;

-- 1) 상품 종류 확장 + 신규 상품 5종 -----------------------------------------------------------
alter table beagu_private.store_items_v1 drop constraint if exists store_items_v1_kind_check;
alter table beagu_private.store_items_v1 add constraint store_items_v1_kind_check
  check (kind = any (array['member_card_design','bolly_skin','compare_slot','question_ticket','feed_card_deco']::text[]));

insert into beagu_private.store_items_v1(item_id, kind, name, tagline, price_points, sort_order, active) values
  ('compare_slot',      'compare_slot',     '비교 칸 확장권',     '학교·지역 비교 공용 · +1칸씩 최대 5칸',          80, 21, true),
  ('question_ticket',   'question_ticket',  '볼리 질문권',        '보관 후 사용 · 오늘 볼리 질문 한도 +5회',        30, 22, true),
  ('feed_deco_ribbon',  'feed_card_deco',   '은은한 리본',        '모두의 피드 카드 모서리에 얇은 새틴 리본 · 7일',  50, 23, true),
  ('feed_deco_sparkle', 'feed_card_deco',   '은은한 반짝임',      '작은 별 포인트와 미세한 빛 결 테두리 · 7일',      50, 24, true),
  ('feed_deco_gold',    'feed_card_deco',   '은은한 샴페인 골드', '리본과 빛 결을 함께 · 모두의 피드 7일',           80, 25, true)
on conflict (item_id) do update
  set kind = excluded.kind, name = excluded.name, tagline = excluded.tagline,
      price_points = excluded.price_points, sort_order = excluded.sort_order, active = true;

-- 2) 회원별 비교 칸 확장(0..3) ---------------------------------------------------------------
create table if not exists beagu_private.member_compare_slots_v1 (
  member_id   uuid primary key references beagu_private.members_v1(member_id) on delete cascade,
  extra_slots smallint not null default 0 check (extra_slots >= 0 and extra_slots <= 3),
  updated_at  timestamptz not null default now()
);
comment on table beagu_private.member_compare_slots_v1 is
  'v2.02.33b 비교 칸 확장권 구매 횟수. 비교 칸 = 2 + extra_slots (최대 5). 학교 비교·지역 비교 공용.';

-- 3) 회원별 보관형 볼리 질문권 ---------------------------------------------------------------
create table if not exists beagu_private.member_question_tickets_v1 (
  member_id  uuid primary key references beagu_private.members_v1(member_id) on delete cascade,
  tickets    integer not null default 0 check (tickets >= 0 and tickets <= 1000),
  updated_at timestamptz not null default now()
);
comment on table beagu_private.member_question_tickets_v1 is
  'v2.02.33b 인벤토리에 보관 중인 볼리 질문권 수. 「사용하기」 시 -1, 오늘(KST) 질문 한도 +5.';

-- 4) 오늘의 추가 질문 한도(세션 토큰 해시별 · KST 날짜별) ------------------------------------
create table if not exists public.qa_question_bonus_v1 (
  token_sha256   text not null check (token_sha256 ~ '^[a-f0-9]{64}$'),
  usage_date_kst date not null,
  bonus_count    integer not null default 0 check (bonus_count >= 0 and bonus_count <= 100),
  updated_at     timestamptz not null default now(),
  primary key (token_sha256, usage_date_kst)
);
alter table public.qa_question_bonus_v1 enable row level security;
revoke all on public.qa_question_bonus_v1 from public, anon, authenticated;
comment on table public.qa_question_bonus_v1 is
  'v2.02.33b 볼리 질문권 사용으로 오늘(KST) 늘어난 질문 한도. beagu-school-qa-v1 이 caller.tokenSha256 으로 읽어 dailyLimit 에 더한다.';

-- 5) 학교별 활성 피드카드 꾸미기(7일) ---------------------------------------------------------
create table if not exists beagu_private.feed_card_deco_placements_v1 (
  school_id  text primary key,
  deco_id    text not null references beagu_private.store_items_v1(item_id),
  member_id  uuid not null references beagu_private.members_v1(member_id) on delete cascade,
  applied_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists feed_card_deco_placements_v1_member_idx
  on beagu_private.feed_card_deco_placements_v1(member_id, deco_id);
create index if not exists feed_card_deco_placements_v1_expires_idx
  on beagu_private.feed_card_deco_placements_v1(expires_at);
comment on table beagu_private.feed_card_deco_placements_v1 is
  'v2.02.33b 학교별 피드카드 꾸미기 적용(적용 시점부터 7일). 학교당 1개, 회원·꾸미기 1종당 1학교. 만료 뒤에는 공개 조회에서 빠진다.';

-- 6) 스토어 요약 확장 ----------------------------------------------------------------------
create or replace function public.beagu_store_summary_v1(p_member_id uuid default null, p_visitor_id text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_member uuid;
  v_extra integer;
  v_tickets integer;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  v_extra := coalesce((select c.extra_slots from beagu_private.member_compare_slots_v1 c where c.member_id = v_member), 0);
  v_tickets := coalesce((select t.tickets from beagu_private.member_question_tickets_v1 t where t.member_id = v_member), 0);
  return jsonb_build_object(
    'ok', true,
    'member_id', v_member,
    'total_points', beagu_private.point_total_v1(v_member),
    'exp_points', beagu_private.point_exp_v1(v_member), 'earned_points', beagu_private.point_earned_v1(v_member),
    'level', beagu_private.point_level_for_member_v1(v_member),
    'equipped_item_id', (select d.equipped_item_id from beagu_private.member_card_designs_v1 d where d.member_id = v_member),
    'equipped_bolly_skin', coalesce(
      (select b.equipped_item_id from beagu_private.member_bolly_skins_v1 b where b.member_id = v_member), 'bolly_base'),
    'compare_slot_unlocks', v_extra,
    'compare_slots', 2 + v_extra,
    'question_tickets', v_tickets,
    'feed_card_decoration_placements', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'school_id', p.school_id,
          'school_name', coalesce(s.school_name, p.school_id),
          'sido', coalesce(s.sido_standard, ''),
          'deco_id', p.deco_id,
          'applied_at', p.applied_at,
          'expires_at', p.expires_at) order by p.expires_at desc), '[]'::jsonb)
      from beagu_private.feed_card_deco_placements_v1 p
      left join public.schools s on s.school_id = p.school_id
      where p.member_id = v_member and p.expires_at > now()),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'item_id', i.item_id,
        'kind', i.kind,
        'name', i.name,
        'tagline', i.tagline,
        'price_points', i.price_points,
        'owned', case
          when i.kind = 'compare_slot' then v_extra >= 3
          when i.kind = 'question_ticket' then v_tickets > 0
          else exists (select 1 from beagu_private.store_owned_items_v1 o where o.member_id = v_member and o.item_id = i.item_id)
        end,
        'count', case
          when i.kind = 'compare_slot' then v_extra
          when i.kind = 'question_ticket' then v_tickets
          when i.kind = 'feed_card_deco' then (select count(*)::int from beagu_private.feed_card_deco_placements_v1 p where p.member_id = v_member and p.deco_id = i.item_id and p.expires_at > now())
          else null
        end,
        'equipped', exists (select 1 from beagu_private.member_card_designs_v1 d where d.member_id = v_member and d.equipped_item_id = i.item_id)
      ) order by i.price_points desc, i.sort_order asc), '[]'::jsonb)
      from beagu_private.store_items_v1 i
      where i.active)
  );
end $$;

-- 7) 스토어 구매 확장 — 반복 구매 가능한 compare_slot · question_ticket, 피드카드 꾸미기(feed_card_deco) ---
--    (3인자 구버전은 지운다 — 기본값 4인자와 겹쳐 PostgREST RPC 호출이 모호해지지 않게)
drop function if exists public.beagu_store_purchase_v1(uuid, text, text);
create or replace function public.beagu_store_purchase_v1(p_member_id uuid default null, p_visitor_id text default null, p_item_id text default null, p_request_id text default null)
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
  v_extra integer := 0;
  v_tickets integer := 0;
  v_seq integer := 0;
  v_source text;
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

  -- v2.02.33b 반복 구매 상품: compare_slot(최대 3회) · question_ticket(보관형 · 횟수 제한 없음)
  if v_item.kind = 'compare_slot' then
    v_extra := coalesce((select c.extra_slots from beagu_private.member_compare_slots_v1 c where c.member_id = v_member), 0);
    if v_extra >= 3 then
      return jsonb_build_object(
        'ok', true, 'purchased', false, 'outcome', 'max_reached', 'item_id', v_item.item_id,
        'kind', v_item.kind, 'compare_slot_unlocks', v_extra, 'compare_slots', 5,
        'total_points', beagu_private.point_total_v1(v_member),
        'exp_points', beagu_private.point_exp_v1(v_member), 'earned_points', beagu_private.point_earned_v1(v_member),
        'level', beagu_private.point_level_for_member_v1(v_member), 'equipped_item_id', v_equipped);
    end if;
  elsif v_item.kind = 'question_ticket' then
    v_tickets := coalesce((select t.tickets from beagu_private.member_question_tickets_v1 t where t.member_id = v_member), 0);
  else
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
  end if;

  -- 결제 멱등 키: 요청 id가 있으면 그것을, 없으면 같은 상품의 지난 구매 수 + 1
  if p_request_id is not null and p_request_id ~ '^[a-z0-9-]{8,64}$' then
    v_source := 'store:' || v_member::text || ':' || v_item.item_id || ':' || p_request_id;
  else
    select count(*) into v_seq from beagu_private.point_ledger_v1 l
      where l.member_id = v_member and l.reason_code = 'STORE_SPEND' and l.source_type = 'store'
        and l.source_id like 'store:' || v_member::text || ':' || v_item.item_id || ':%';
    v_source := 'store:' || v_member::text || ':' || v_item.item_id || ':' || (v_seq + 1)::text;
  end if;

  v_spend := beagu_private.point_spend_v1(
    v_member, v_item.price_points, 'store',
    v_source,
    (case v_item.kind
       when 'bolly_skin' then '볼리 캐릭터 '
       when 'compare_slot' then '비교 칸 확장권 '
       when 'question_ticket' then '볼리 질문권 '
       when 'feed_card_deco' then '피드카드 꾸미기 '
       else '회원증 디자인 ' end) || v_item.name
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

  -- v2.02.28n: 회원증 디자인만 즉시 회원증에 적용한다. 볼리 스킨·피드카드 꾸미기는 구매만.
  if v_item.kind = 'member_card_design' then
    insert into beagu_private.member_card_designs_v1(member_id, equipped_item_id, updated_at)
    values (v_member, v_item.item_id, now())
    on conflict (member_id) do update
      set equipped_item_id = excluded.equipped_item_id, updated_at = now();
    v_equipped := v_item.item_id;
  elsif v_item.kind = 'compare_slot' then
    insert into beagu_private.member_compare_slots_v1(member_id, extra_slots, updated_at)
    values (v_member, 1, now())
    on conflict (member_id) do update
      set extra_slots = least((select c.extra_slots from beagu_private.member_compare_slots_v1 c where c.member_id = v_member) + 1, 3),
          updated_at = now();
    select c.extra_slots into v_extra from beagu_private.member_compare_slots_v1 c where c.member_id = v_member;
  elsif v_item.kind = 'question_ticket' then
    insert into beagu_private.member_question_tickets_v1(member_id, tickets, updated_at)
    values (v_member, 1, now())
    on conflict (member_id) do update
      set tickets = least((select t.tickets from beagu_private.member_question_tickets_v1 t where t.member_id = v_member) + 1, 1000),
          updated_at = now();
    select t.tickets into v_tickets from beagu_private.member_question_tickets_v1 t where t.member_id = v_member;
  end if;

  return jsonb_build_object(
    'ok', true, 'purchased', true, 'outcome', 'purchased', 'item_id', v_item.item_id,
    'kind', v_item.kind,
    'price_points', v_item.price_points, 'spent_points', v_item.price_points,
    'ledger_id', v_spend->>'ledger_id', 'equipped_item_id', v_equipped,
    'compare_slot_unlocks', case when v_item.kind = 'compare_slot' then v_extra else null end,
    'compare_slots', case when v_item.kind = 'compare_slot' then 2 + v_extra else null end,
    'question_tickets', case when v_item.kind = 'question_ticket' then v_tickets else null end,
    'total_points', (v_spend->>'total_points')::int,
    'exp_points', (v_spend->>'earned_points')::int, 'earned_points', (v_spend->>'earned_points')::int,
    'level', (v_spend->>'level')::int);
end $$;

-- 8) 볼리 질문권 사용 — 오늘(KST) 질문 한도 +5 -------------------------------------------------
create or replace function public.beagu_store_use_question_ticket_v1(p_member_id uuid default null, p_visitor_id text default null, p_token_sha256 text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_member uuid;
  v_tickets integer;
  v_today date := (now() at time zone 'Asia/Seoul')::date;
  v_bonus integer := 0;
  v_resets timestamptz;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  if p_token_sha256 is null or p_token_sha256 !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SESSION');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_member::text, 2614));
  select coalesce(t.tickets, 0) into v_tickets from beagu_private.member_question_tickets_v1 t where t.member_id = v_member;
  if v_tickets is null or v_tickets < 1 then
    return jsonb_build_object('ok', false, 'error', 'NOT_OWNED', 'tickets', 0);
  end if;
  update beagu_private.member_question_tickets_v1 t
     set tickets = t.tickets - 1, updated_at = now()
   where t.member_id = v_member
  returning t.tickets into v_tickets;
  insert into public.qa_question_bonus_v1(token_sha256, usage_date_kst, bonus_count, updated_at)
  values (p_token_sha256, v_today, 5, now())
  on conflict (token_sha256, usage_date_kst) do update
    set bonus_count = least((select b.bonus_count from public.qa_question_bonus_v1 b where b.token_sha256 = p_token_sha256 and b.usage_date_kst = v_today) + 5, 100),
        updated_at = now();
  select b.bonus_count into v_bonus from public.qa_question_bonus_v1 b where b.token_sha256 = p_token_sha256 and b.usage_date_kst = v_today;
  v_resets := ((v_today + 1)::timestamp at time zone 'Asia/Seoul');
  return jsonb_build_object(
    'ok', true, 'used', 1, 'bonus_added', 5, 'bonus_today', v_bonus, 'tickets_left', v_tickets,
    'usage_date_kst', v_today, 'resets_at', v_resets);
end $$;

-- 9) 피드카드 꾸미기 학교 적용(7일) ------------------------------------------------------------
create or replace function public.beagu_store_apply_card_deco_v1(p_member_id uuid default null, p_visitor_id text default null, p_item_id text default null, p_school_id text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_member uuid;
  v_item beagu_private.store_items_v1%rowtype;
  v_school_name text;
  v_sido text;
  v_prev text;
  v_expires timestamptz := now() + interval '7 days';
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  if p_item_id is null or p_item_id !~ '^[a-z0-9_]{3,40}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ITEM');
  end if;
  select * into v_item from beagu_private.store_items_v1 where item_id = p_item_id and active and kind = 'feed_card_deco';
  if not found then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ITEM');
  end if;
  if not exists (select 1 from beagu_private.store_owned_items_v1 o where o.member_id = v_member and o.item_id = v_item.item_id) then
    return jsonb_build_object('ok', false, 'error', 'NOT_OWNED');
  end if;
  if p_school_id is null or p_school_id !~ '^[A-Z0-9]{7}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SCHOOL');
  end if;
  select s.school_name, s.sido_standard into v_school_name, v_sido from public.schools s where s.school_id = p_school_id;
  if v_school_name is null then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SCHOOL');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('feed-deco:' || p_school_id, 2614));
  -- 같은 회원의 같은 꾸미기는 한 학교에만 (다른 학교로 옮기면 이전 학교에서 내려간다)
  delete from beagu_private.feed_card_deco_placements_v1 f
   where f.member_id = v_member and f.deco_id = v_item.item_id and f.school_id <> p_school_id;
  select f.deco_id into v_prev from beagu_private.feed_card_deco_placements_v1 f where f.school_id = p_school_id;
  insert into beagu_private.feed_card_deco_placements_v1(school_id, deco_id, member_id, applied_at, expires_at)
  values (p_school_id, v_item.item_id, v_member, now(), v_expires)
  on conflict (school_id) do update
    set deco_id = excluded.deco_id, member_id = excluded.member_id,
        applied_at = excluded.applied_at, expires_at = excluded.expires_at;
  return jsonb_build_object(
    'ok', true, 'school_id', p_school_id, 'school_name', v_school_name, 'sido', coalesce(v_sido, ''),
    'deco_id', v_item.item_id, 'deco_name', v_item.name, 'previous_deco_id', v_prev,
    'applied_at', now(), 'expires_at', v_expires, 'days', 7);
end $$;

-- 10) 모두의 피드 공개 조회 — 활성(만료 전) 꾸미기만 -------------------------------------------------
create or replace function public.beagu_public_feed_card_decos_v1(p_school_ids text[])
returns table(school_id text, deco_id text, expires_at timestamptz)
language sql
stable
security definer
set search_path to ''
as $$
  select f.school_id, f.deco_id, f.expires_at
  from beagu_private.feed_card_deco_placements_v1 f
  join beagu_private.store_items_v1 i on i.item_id = f.deco_id and i.active and i.kind = 'feed_card_deco'
  where f.expires_at > now()
    and f.school_id = any (coalesce(p_school_ids, array[]::text[]))
$$;

-- 11) 오늘의 추가 질문 한도 읽기(beagu-school-qa-v1) ----------------------------------------------
create or replace function public.qa_get_question_bonus_v1(p_token_sha256 text)
returns integer
language sql
stable
security definer
set search_path to ''
as $$
  select case
    when p_token_sha256 ~ '^[a-f0-9]{64}$' then coalesce((
      select b.bonus_count from public.qa_question_bonus_v1 b
      where b.token_sha256 = p_token_sha256
        and b.usage_date_kst = (now() at time zone 'Asia/Seoul')::date), 0)
    else 0
  end
$$;

-- 12) 권한 -----------------------------------------------------------------------------------
revoke all on function public.beagu_store_summary_v1(uuid, text) from public, anon, authenticated;
revoke all on function public.beagu_store_purchase_v1(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.beagu_store_use_question_ticket_v1(uuid, text, text) from public, anon, authenticated;
revoke all on function public.beagu_store_apply_card_deco_v1(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.beagu_public_feed_card_decos_v1(text[]) from public, anon, authenticated;
revoke all on function public.qa_get_question_bonus_v1(text) from public, anon, authenticated;
grant execute on function public.beagu_store_summary_v1(uuid, text) to service_role;
grant execute on function public.beagu_store_purchase_v1(uuid, text, text, text) to service_role;
grant execute on function public.beagu_store_use_question_ticket_v1(uuid, text, text) to service_role;
grant execute on function public.beagu_store_apply_card_deco_v1(uuid, text, text, text) to service_role;
grant execute on function public.beagu_public_feed_card_decos_v1(text[]) to service_role;
grant execute on function public.qa_get_question_bonus_v1(text) to service_role;

comment on function public.beagu_store_purchase_v1(uuid, text, text, text) is
  'v2.02.33b 스토어 구매 — 반복 구매 compare_slot(최대 3회)·question_ticket(보관), feed_card_deco(구매만), 회원증 디자인 즉시 적용.';
comment on function public.beagu_store_use_question_ticket_v1(uuid, text, text) is
  'v2.02.33b 볼리 질문권 1장 사용 — 오늘(KST) 세션 토큰 해시별 질문 한도 +5.';
comment on function public.beagu_store_apply_card_deco_v1(uuid, text, text, text) is
  'v2.02.33b 피드카드 꾸미기를 학교에 7일간 적용(학교당 1개 · 회원·꾸미기당 1학교).';
comment on function public.beagu_public_feed_card_decos_v1(text[]) is
  'v2.02.33b 모두의 피드 공개 조회 — 만료 전 학교별 꾸미기만.';
comment on function public.qa_get_question_bonus_v1(text) is
  'v2.02.33b beagu-school-qa-v1 오늘의 추가 질문 한도(질문권). 없으면 0.';

-- 13) 되돌리기 -------------------------------------------------------------------------------
--  · drop function if exists public.beagu_store_use_question_ticket_v1(uuid, text, text);
--  · drop function if exists public.beagu_store_apply_card_deco_v1(uuid, text, text, text);
--  · drop function if exists public.beagu_public_feed_card_decos_v1(text[]);
--  · drop function if exists public.qa_get_question_bonus_v1(text);
--  · drop table if exists public.qa_question_bonus_v1;
--  · drop table if exists beagu_private.feed_card_deco_placements_v1;
--  · drop table if exists beagu_private.member_compare_slots_v1;
--  · drop table if exists beagu_private.member_question_tickets_v1;
--  · delete from beagu_private.store_items_v1 where item_id in ('compare_slot','question_ticket','feed_deco_ribbon','feed_deco_sparkle','feed_deco_gold');
--  · beagu_store_summary_v1 · beagu_store_purchase_v1(3인자) 은 20261227102000_bolly_skins_store_v1.sql 본문 재적용.

commit;
