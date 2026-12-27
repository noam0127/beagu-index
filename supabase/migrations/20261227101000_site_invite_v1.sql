-- v2.02.28n — 사이트 입장 초대(?site_ref=CODE) v1 (로컬 배치 13차).
-- 운영 DB 미적용 후보. 정오 통합 배포 때 SQL 먼저 → beagu-level-api(v124: site_invite·site_visit·issue_lv0) → 웹 순서.
-- 체크리스트: work/v202228/server/deploy-notes.md 9절.
--
--  · beagu_private.site_invite_codes_v1   : Lv.1 이상 개인 회원 1인 1코드(10자리) — 설문 초대(survey_invite_codes_v1)와 별도 표.
--  · beagu_private.site_invite_visits_v1  : 방문자 해시(64hex) 기준 1명당 1회 적립 원장(감사·중복 차단).
--  · point_ledger_v1.reason_code CHECK    : 'SITE_INVITE' 추가(라이브 목록 그대로 + SITE_INVITE).
--      source_type 은 기존 'invite_attribution', source_id = 'site:<code>:<visitor_hash>' (멱등).
--  · public.beagu_site_invite_v1(p_member_id)                  : Lv.1+(누적 배구공 ≥ 100 또는 회원번호 account_level ≥ 1)
--                                                                 이면 코드 발급/반환, 미만이면 LV1_REQUIRED.
--  · public.beagu_site_invite_visit_v1(p_code, p_visitor_hash, p_visitor_member_id)
--      ?site_ref=CODE 첫 방문 1회 — 자기 초대 차단(로그인 회원 = 초대자), 같은 방문자 중복 차단(전역 1회),
--      추천인에게 +10 배구공(SITE_INVITE) 멱등 적립.
--  · 어뷰징 가드: 하루 상한 없음(설문 유효 초대와 같은 무제한 정책). 방문자 1명 = 평생 1회 적립,
--      같은 (reason,source_type,source_id) 재전송은 원장 유니크로 멱등.
--  · Lv.0 상한(99개): point_award_v1 은 SITE_INVITE 를 Lv.0 비설문 상한 목록에 넣지 않았다.
--      호출 전 초대자가 Lv.1+ 인지 확인하고, 적립이 0으로 막히면(lv0_cap_reached) credited=false 로 돌려준다.
begin;

-- 1) 사이트 입장 초대 코드(회원 1인 1코드) ---------------------------------------------
create table if not exists beagu_private.site_invite_codes_v1 (
  site_invite_id uuid primary key default gen_random_uuid(),
  member_id      uuid not null unique references beagu_private.point_accounts_v1(member_id),
  code           text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  code_sha256    text not null unique check (code_sha256 ~ '^[a-f0-9]{64}$'),
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  disabled_at    timestamptz
);
comment on table beagu_private.site_invite_codes_v1 is
  'v2.02.28n 사이트 입장 초대 코드 — Lv.1 이상 개인 회원 1인 1코드(10자리). 공개 링크 https://baeguindex.com/?site_ref=<code>';

-- 2) 사이트 입장 초대 방문 기록(방문자 해시 기준 1명당 1회) -----------------------------
create table if not exists beagu_private.site_invite_visits_v1 (
  visit_id          uuid primary key default gen_random_uuid(),
  site_invite_id    uuid not null references beagu_private.site_invite_codes_v1(site_invite_id) on delete cascade,
  inviter_member_id uuid not null references beagu_private.point_accounts_v1(member_id),
  code              text not null check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  visitor_hash      text not null check (visitor_hash ~ '^[a-f0-9]{64}$'),
  outcome           text not null check (outcome in ('credited','self_invite','duplicate_visitor','cap_reached')),
  points            integer not null default 0 check (points >= 0),
  ledger_id         uuid,
  created_at        timestamptz not null default now()
);
comment on table beagu_private.site_invite_visits_v1 is
  'v2.02.28n 사이트 입장 초대 방문 기록 — visitor_hash 는 방문자 토큰의 SHA-256(원문 비저장). 적립은 방문자 1명당 1회.';
create index if not exists site_invite_visits_inviter_idx on beagu_private.site_invite_visits_v1 (inviter_member_id);
create unique index if not exists site_invite_visits_credited_once_v1
  on beagu_private.site_invite_visits_v1 (visitor_hash) where outcome = 'credited';
create unique index if not exists site_invite_visits_code_visitor_v1
  on beagu_private.site_invite_visits_v1 (site_invite_id, visitor_hash);

-- 3) 원장 reason_code 허용에 SITE_INVITE 추가(라이브 목록 그대로 + SITE_INVITE) ------------
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_reason_code_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_reason_code_check
  check (reason_code = any (array[
    'SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5',
    'INVITE_VALID','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE','ADMIN_ADJUST','COUPON_LV1',
    'GAME_BALL','STORE_SPEND','REISSUE_LV2','SITE_INVITE'
  ]::text[]));

-- 4) 정책 값(보기용 · 적립은 고정 10개) -------------------------------------------------
insert into beagu_private.point_policy_v1(policy_key, int_value, description)
values ('site_invite_points', 10, 'v2.02.28n 사이트 입장 초대 유효 방문 1명당 배구공 10개(방문자 1명당 1회)')
on conflict (policy_key) do update
  set int_value = excluded.int_value, description = excluded.description, updated_at = now();

-- 5) 사이트 입장 초대 코드 발급/조회 ---------------------------------------------------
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
  if v_earned < beagu_private.point_policy_int_v1('lv1_threshold') and v_account < 1 then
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

-- 6) 사이트 입장 초대 첫 방문 — 방문자 1명당 1회 +10 배구공(SITE_INVITE) ------------------
create or replace function public.beagu_site_invite_visit_v1(
  p_code text,
  p_visitor_hash text,
  p_visitor_member_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  inv beagu_private.site_invite_codes_v1%rowtype;
  v_code text := upper(coalesce(p_code, ''));
  v_existing uuid;
  v_award jsonb;
  v_awarded boolean := false;
  v_grant integer := 0;
  v_outcome text;
  v_visit_id uuid;
  v_points integer := coalesce(beagu_private.point_policy_int_v1('site_invite_points'), 10);
  v_source_id text;
begin
  if v_code !~ '^[A-HJ-NP-Z2-9]{10}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_CODE');
  end if;
  if p_visitor_hash is null or p_visitor_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_VISITOR');
  end if;
  if v_points <= 0 then v_points := 10; end if;

  select * into inv from beagu_private.site_invite_codes_v1 where code = v_code;
  if not found then
    return jsonb_build_object('ok', true, 'credited', false, 'outcome', 'invalid_code');
  end if;
  if not inv.active or inv.disabled_at is not null then
    return jsonb_build_object('ok', true, 'credited', false, 'outcome', 'inactive_code');
  end if;

  -- 자기 초대 차단: 방문자 로그인 회원이 초대자 본인이면 적립하지 않는다.
  if p_visitor_member_id is not null and p_visitor_member_id = inv.member_id then
    insert into beagu_private.site_invite_visits_v1(site_invite_id, inviter_member_id, code, visitor_hash, outcome)
    values (inv.site_invite_id, inv.member_id, inv.code, p_visitor_hash, 'self_invite')
    on conflict (site_invite_id, visitor_hash) do nothing;
    return jsonb_build_object('ok', true, 'credited', false, 'outcome', 'self_invite');
  end if;

  -- 같은 방문자 직렬화: 전역(다른 초대 코드 포함) 1명당 1회 적립.
  perform pg_advisory_xact_lock(hashtextextended('site_invite_visitor:' || p_visitor_hash, 2615));
  if exists (select 1 from beagu_private.site_invite_visits_v1
              where visitor_hash = p_visitor_hash and outcome = 'credited') then
    return jsonb_build_object('ok', true, 'credited', false, 'outcome', 'duplicate_visitor');
  end if;
  if exists (select 1 from beagu_private.site_invite_visits_v1
              where site_invite_id = inv.site_invite_id and visitor_hash = p_visitor_hash) then
    return jsonb_build_object('ok', true, 'credited', false, 'outcome', 'duplicate_visitor');
  end if;

  v_source_id := 'site:' || inv.code || ':' || p_visitor_hash;
  select id into v_existing from beagu_private.point_ledger_v1
   where reason_code = 'SITE_INVITE' and source_type = 'invite_attribution' and source_id = v_source_id;
  if found then
    return jsonb_build_object('ok', true, 'credited', false, 'outcome', 'duplicate_visitor');
  end if;

  -- 추천인에게 +10 배구공(SITE_INVITE). point_award_v1 이 (reason,source_type,source_id) 멱등을 보장한다.
  v_award := beagu_private.point_award_v1(
    inv.member_id, 'SITE_INVITE', v_points, 'invite_attribution', v_source_id,
    null, '사이트 입장 초대 (동료 1명 첫 방문)', 'system');
  v_awarded := coalesce((v_award ->> 'awarded')::boolean, false);
  v_grant := case when v_awarded then coalesce((v_award ->> 'awarded_points')::int, v_points) else 0 end;
  v_outcome := case
    when v_awarded then 'credited'
    when coalesce(v_award ->> 'outcome', '') = 'already_awarded' then 'duplicate_visitor'
    else 'cap_reached'
  end;

  insert into beagu_private.site_invite_visits_v1
    (site_invite_id, inviter_member_id, code, visitor_hash, outcome, points, ledger_id)
  values
    (inv.site_invite_id, inv.member_id, inv.code, p_visitor_hash, v_outcome,
     case when v_awarded then v_grant else 0 end,
     case when v_awarded then (v_award ->> 'ledger_id')::uuid else null end)
  on conflict (site_invite_id, visitor_hash) do nothing
  returning visit_id into v_visit_id;

  return jsonb_build_object(
    'ok', true,
    'credited', v_awarded,
    'outcome', v_outcome,
    'points', case when v_awarded then v_grant else 0 end,
    'total_points', coalesce((v_award ->> 'total_points')::int, beagu_private.point_total_v1(inv.member_id)),
    'earned_points', coalesce((v_award ->> 'earned_points')::int, beagu_private.point_earned_v1(inv.member_id)),
    'level', coalesce((v_award ->> 'level')::int, beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(inv.member_id)))
  );
end $$;

-- 7) 권한 ---------------------------------------------------------------------------
revoke all on function public.beagu_site_invite_v1(uuid) from public, anon, authenticated;
revoke all on function public.beagu_site_invite_visit_v1(text, text, uuid) from public, anon, authenticated;
grant execute on function public.beagu_site_invite_v1(uuid) to service_role;
grant execute on function public.beagu_site_invite_visit_v1(text, text, uuid) to service_role;

comment on function public.beagu_site_invite_v1(uuid) is
  'v2.02.28n 사이트 입장 초대 코드 — Lv.1 이상 개인 회원 1인 1코드(10자리) 발급/반환. 미만이면 LV1_REQUIRED.';
comment on function public.beagu_site_invite_visit_v1(text, text, uuid) is
  'v2.02.28n 사이트 입장 초대 첫 방문 — 자기 초대·같은 방문자 중복 차단 뒤 추천인에게 +10 배구공(SITE_INVITE) 멱등 적립.';

commit;
