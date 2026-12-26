-- =====================================================================
-- 2026-12-26 v2.02.28 · 볼리 캐릭터 스킨 4종(외형 상품 · 표정은 기본 세팅)
--   - store_items_v1.kind 에 'bolly_skin' 추가, 4종 등록(60·90·120·150개 = 회원증 디자인과 같은 가격대).
--   - 회원증 착용(member_card_designs_v1)과 별개로 볼리 스킨 착용(member_bolly_skins_v1)을 둔다.
--   - 구매는 기존 beagu_store_purchase_v1 그대로(가격·잔액·원장 STORE_SPEND), 착용만 새 RPC.
--   - 미적용 후보 파일. 적용 순서: SQL → Edge(points-system / beagu-level-api) 배포.
-- =====================================================================
alter table beagu_private.store_items_v1 drop constraint if exists store_items_v1_kind_check;
alter table beagu_private.store_items_v1 add constraint store_items_v1_kind_check
  check (kind = any (array['member_card_design','bolly_skin']::text[]));

insert into beagu_private.store_items_v1(item_id, kind, name, tagline, price_points, sort_order, active) values
  ('bolly_rose',     'bolly_skin', '리본 로즈 볼리',        '소프트 핑크 · 미니 리본 · 발그레한 볼',           60, 11, true),
  ('bolly_lavender', 'bolly_skin', '라벤더 티타임 볼리',    '파스텔 라벤더 · 진주와 별 반짝임',                90, 12, true),
  ('bolly_sage',     'bolly_skin', '세이지 플로럴 볼리',    '차분한 세이지 민트 · 작은 꽃잎과 잎사귀',        120, 13, true),
  ('bolly_gold',     'bolly_skin', '골드 문라이트 볼리',    '크림·샴페인 골드 · 초승달과 우아한 안경',        150, 14, true)
on conflict (item_id) do update
  set kind = excluded.kind, name = excluded.name, tagline = excluded.tagline,
      price_points = excluded.price_points, sort_order = excluded.sort_order, active = true;

create table if not exists beagu_private.member_bolly_skins_v1 (
  member_id uuid primary key references beagu_private.members_v1(member_id) on delete cascade,
  equipped_item_id text null references beagu_private.store_items_v1(item_id),
  updated_at timestamptz not null default now()
);

create or replace function public.beagu_store_equip_bolly_v1(
  p_member_id uuid default null, p_visitor_id text default null, p_item_id text default null
) returns jsonb
language plpgsql security definer set search_path to ''
as $$
declare v_member uuid; v_owned boolean;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND'); end if;
  if p_item_id is null then
    insert into beagu_private.member_bolly_skins_v1(member_id, equipped_item_id, updated_at)
    values (v_member, null, now())
    on conflict (member_id) do update set equipped_item_id = null, updated_at = now();
    return jsonb_build_object('ok', true, 'equipped_bolly_skin', 'bolly_base');
  end if;
  select exists(select 1 from beagu_private.store_owned_items_v1 o join beagu_private.store_items_v1 i on i.item_id = o.item_id
                 where o.member_id = v_member and o.item_id = p_item_id and i.kind = 'bolly_skin' and i.active) into v_owned;
  if not v_owned then return jsonb_build_object('ok', false, 'error', 'NOT_OWNED'); end if;
  insert into beagu_private.member_bolly_skins_v1(member_id, equipped_item_id, updated_at)
  values (v_member, p_item_id, now())
  on conflict (member_id) do update set equipped_item_id = excluded.equipped_item_id, updated_at = now();
  return jsonb_build_object('ok', true, 'equipped_bolly_skin', p_item_id);
end $$;

revoke all on function public.beagu_store_equip_bolly_v1(uuid, text, text) from public, anon, authenticated;
grant execute on function public.beagu_store_equip_bolly_v1(uuid, text, text) to service_role;

-- store_summary 응답에 착용 중인 볼리 스킨 id(없으면 null)를 합쳐 돌려주는 조회.
create or replace function public.beagu_store_bolly_equipped_v1(p_member_id uuid default null, p_visitor_id text default null)
returns jsonb
language sql security definer set search_path to ''
as $$
  select jsonb_build_object('equipped_bolly_skin', coalesce(
    (select coalesce(b.equipped_item_id, 'bolly_base')
       from beagu_private.member_bolly_skins_v1 b
      where b.member_id = beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id)), 'bolly_base'))
$$;
revoke all on function public.beagu_store_bolly_equipped_v1(uuid, text) from public, anon, authenticated;
grant execute on function public.beagu_store_bolly_equipped_v1(uuid, text) to service_role;

comment on function public.beagu_store_equip_bolly_v1(uuid, text, text) is 'v2.02.28 볼리 캐릭터 스킨 착용(소유 확인). null이면 기본 볼리.';
comment on function public.beagu_store_bolly_equipped_v1(uuid, text) is 'v2.02.28 착용 중인 볼리 스킨 id. store_summary 응답에 합친다.';

-- 2026-12-26 끝: 볼리 캐릭터 스킨 v1 (미적용 후보)
