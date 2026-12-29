-- v2.02.33c — 로컬 배치 34차 (web_feedback #117·#118·#120·#122)
-- ① 승급된 Lv.0 로그인 세션(member_login_sessions_v2)을 protected level-session 표(beagu_level_sessions)로 옮긴다.
--    · 원인: beagu_participation_auth_v2 verify 는 승급(member_login_sessions_v2 · account_level>=1)을 정상 승인(level 2)하는데,
--      beagu-school-qa-v1(verifyLevelSession)·beagu-challenge-identity·beagu-referral-link-v1 Edge 는 beagu_level_sessions 만 읽어
--      401 「참여코드 세션이 만료되었거나 확인할 수 없습니다」(#118)·기본대화 차단(#122)·참여 순번 조회 실패(#117)·전용 조사 링크 차단(#120).
--    · 실웹 확인(2026-12-28 22:0x KST): 합성 승급 세션으로 school-qa 401 / level-api verify 200 / challenge-identity 401 / referral-link 401 재현.
--    · 현재 실패 중인 활성 토큰 9개(회원 3명) backfill 포함. 적용 후 Edge 재배포 없이 다음 verify 때부터 정상 동작.
-- ② 석담님 지시(#117·#120): 초대 한도·조건·확산 방지 장치 철회 —
--    · beagu_site_invite_v1: Lv.1(LV1_REQUIRED) 조건 삭제 — 회원번호가 있으면 Lv.0부터 사이트 입장 초대 링크 발급.
--    · beagu_site_invite_visit_v1: 자기 초대 차단·방문자 1명 1회(duplicate_visitor) 삭제, 매 방문 +10 적립.
--    · beagu_referral_code_v1: 설문 초대 코드 발급의 LEVEL1_REQUIRED 조건 삭제.
--    · 보조: site_invite_visits_v1 의 중복 차단용 unique index 2개 제거.
--  ⚠ 운영 DB 미적용 후보. 자정(00:00~01:29 KST) 통합 배포 때 이 파일 먼저 적용 → 웹 v2.02.33c.
--  ⚠ 위험: 방문마다 적립되므로 같은 링크를 반복 방문하면 배구공이 무한 적립될 수 있다(석담님 명시 지시로 감수).
--  되돌리기: 자기 초대·중복 차단 되살리기 — 직전 라이브 본문 pg_get_functiondef 대조본 work/v202228/batch34/fn_invite.json,
--           beagu_participation_auth_v2 는 supabase/migrations/20261228020000_participation_auth_v2_promotion_keep_session_v1.sql.
begin;

-- 1) 승급 로그인 세션 이동 헬퍼 (멱등) ------------------------------------------------
create or replace function beagu_private.promote_login_sessions_v1(p_member uuid)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  r record;
  v_account integer;
  v_level smallint;
  moved integer := 0;
begin
  if p_member is null then return 0; end if;
  select coalesce(max(account_level), 0) into v_account
    from beagu_private.member_short_codes_v2
   where member_id = p_member and not disabled;
  if v_account not in (1, 2) then return 0; end if;
  v_level := case when v_account >= 2 then 2 else 1 end;
  for r in select token_hash, member_id, expires_at
             from beagu_private.member_login_sessions_v2
            where member_id = p_member and expires_at > now() loop
    insert into public.beagu_level_sessions as s(token_sha256, access_level, expires_at, like_actor_id, member_id)
    values (r.token_hash, v_level, r.expires_at, r.member_id, r.member_id)
    on conflict (token_sha256) do update
      set access_level = greatest(s.access_level, excluded.access_level),
          expires_at = greatest(s.expires_at, excluded.expires_at),
          member_id = coalesce(s.member_id, excluded.member_id);
    delete from beagu_private.member_login_sessions_v2 where token_hash = r.token_hash;
    moved := moved + 1;
  end loop;
  return moved;
end $$;
revoke all on function beagu_private.promote_login_sessions_v1(uuid) from public, anon, authenticated;
grant execute on function beagu_private.promote_login_sessions_v1(uuid) to service_role;

-- 2) 트리거 — 승급 시점(계정 등급 상승)과 승급 회원의 Lv.0 로그인 세션 생성 시점 모두 이동 ------------
create or replace function beagu_private.member_short_codes_promote_trg()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.account_level in (1, 2) then
    perform beagu_private.promote_login_sessions_v1(new.member_id);
  end if;
  return new;
end $$;
drop trigger if exists member_short_codes_promote_sessions_v1 on beagu_private.member_short_codes_v2;
create trigger member_short_codes_promote_sessions_v1
after insert or update of account_level on beagu_private.member_short_codes_v2
for each row execute function beagu_private.member_short_codes_promote_trg();

create or replace function beagu_private.member_login_sessions_promote_trg()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform beagu_private.promote_login_sessions_v1(new.member_id);
  return null;
end $$;
drop trigger if exists member_login_sessions_promote_sessions_v1 on beagu_private.member_login_sessions_v2;
create trigger member_login_sessions_promote_sessions_v1
after insert on beagu_private.member_login_sessions_v2
for each row execute function beagu_private.member_login_sessions_promote_trg();

-- 3) beagu_participation_auth_v2 — login 은 account 1·2 를 level-session 표에 바로 넣고, verify 는 mls 승급 세션을 옮긴다 ----
create or replace function public.beagu_participation_auth_v2(p_action text, p_token_hash text, p_code_hash text default null::text, p_personal_hash text default null::text, p_allow_level3 boolean default false)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare s public.beagu_level_sessions%rowtype; m beagu_private.member_login_sessions_v2%rowtype;
 a public.beagu_level_codes%rowtype; legacy record; member uuid; owner uuid; tier integer; account integer;
 original_member uuid; short_member uuid; matches integer; expiry timestamptz; kind text; enabled boolean;
begin
 if p_action not in ('login','verify','logout') or p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
  return jsonb_build_object('error','INVALID_REQUEST');
 end if;
 if p_action='logout' then
  delete from public.beagu_level_sessions where token_sha256=p_token_hash;
  delete from beagu_private.member_login_sessions_v2 where token_hash=p_token_hash;
  update beagu_private.members_v1 set revoked_at=coalesce(revoked_at,now()) where credential_hash=p_token_hash;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='login' then
  if not public.beagu_consume_login_budget() then return jsonb_build_object('error','RATE_LIMITED'); end if;
  if p_code_hash is null or p_personal_hash is null or p_code_hash !~ '^[a-f0-9]{64}$' or p_personal_hash !~ '^[a-f0-9]{64}$' then
   return jsonb_build_object('error','INVALID_CODE');
  end if;
  select * into a from public.beagu_level_codes where code_sha256=p_code_hash and active;
  select c.*,case when public.beagu_earned_challenge_visitor(c.identity_code)=c.visitor_id then 2 else 1 end tier
   into legacy from beagu_private.challenge_identity_codes c
   where c.campaign='2026' and encode(extensions.digest(c.identity_code,'sha256'),'hex')=p_personal_hash
   and public.beagu_issued_challenge_code_level_v1(c.identity_code)=1;
  select member_id into original_member from beagu_private.members_v1
   where encode(extensions.digest(participation_code,'sha256'),'hex')=p_personal_hash;
  select member_id into short_member from beagu_private.member_short_codes_v2 where code_hash=p_personal_hash;
  if original_member is not null and short_member is not null and original_member<>short_member then
   return jsonb_build_object('error','INVALID_CODE');
  end if;
  member:=coalesce(original_member,short_member);
  matches:=(a.id is not null)::integer+(legacy.visitor_id is not null)::integer+(member is not null)::integer;
  if matches<>1 then return jsonb_build_object('error','INVALID_CODE'); end if;
  expiry:=now()+interval '30 days';
  if member is not null then
   perform beagu_private.member_short_code_v2(member);
   select account_level,not disabled into account,enabled from beagu_private.member_short_codes_v2 where member_id=member;
   if not enabled or (account=3 and not p_allow_level3) then return jsonb_build_object('error','INVALID_CODE'); end if;
   if account in (1,2) then
    -- v2.02.33c(배치 34차): Lv.1·Lv.2 개인 회원 로그인 세션도 protected level-session 표에 넣는다.
    -- (school-qa·challenge-identity·referral-link Edge 가 이 표만 읽어, Lv.2 로그인 토큰이
    --  「참여코드 세션이 만료되었거나 확인할 수 없습니다」·참여 순번 조회 실패로 떨어지던 문제.)
    insert into public.beagu_level_sessions(token_sha256,access_level,expires_at,like_actor_id,member_id)
     values(p_token_hash,case when account>=2 then 2 else 1 end,expiry,member,member);
    tier:=case when account>=2 then 2 else 1 end;
   else
    -- Lv0 and isolated Lv3 test credentials never enter the protected level-session table.
    insert into beagu_private.member_login_sessions_v2(token_hash,member_id,account_level,expires_at)
     values(p_token_hash,member,account,expiry);
    tier:=0;
   end if;
   kind:='personal';
  elsif a.id is not null then
   tier:=a.access_level; account:=tier; kind:='shared'; member:=null;
   if tier=1 then expiry:=least(expiry,timestamptz '2027-02-28 15:00:00+00'); end if;
   if expiry<=now() then return jsonb_build_object('error','INVALID_CODE'); end if;
   insert into public.beagu_level_sessions(token_sha256,access_level,expires_at,like_actor_id)
    values(p_token_hash,tier,expiry,a.id);
  else
   tier:=legacy.tier; account:=tier; owner:=legacy.visitor_id; kind:='personal';
   insert into beagu_private.member_legacy_identities_v2(campaign,visitor_id) values('2026',owner) on conflict do nothing;
   select member_id into member from beagu_private.member_legacy_identities_v2 where campaign='2026' and visitor_id=owner;
   insert into public.beagu_level_sessions(token_sha256,access_level,expires_at,identity_campaign,identity_visitor_id,like_actor_id)
    values(p_token_hash,tier,expiry,case when tier=2 then '2026' end,case when tier=2 then owner end,case when tier=1 then owner end);
  end if;
 else
  select * into m from beagu_private.member_login_sessions_v2 where token_hash=p_token_hash and expires_at>now();
  if found then
   select account_level,not disabled into account,enabled from beagu_private.member_short_codes_v2 where member_id=m.member_id;
   -- 2026-12-28 긴급: 승급(account > m.account_level)은 세션을 끊지 않는다. 정지·강등·Lv.3 시험 차단만 401.
   if not found or not enabled or account<m.account_level or (account=3 and not p_allow_level3) then
    return jsonb_build_object('error','AUTH_REQUIRED');
   end if;
   if account<>m.account_level then
    update beagu_private.member_login_sessions_v2 set account_level=account where token_hash=p_token_hash;
   end if;
   member:=m.member_id; expiry:=m.expires_at; kind:='personal';
   tier:=case when account>=2 then 2 when account=1 then 1 else 0 end;
   -- v2.02.33c(배치 34차): 승급된 Lv.1·Lv.2 로그인 세션을 protected level-session 표로 옮긴다.
   -- (account 3 시험 자격은 격리 규칙대로 옮기지 않는다.)
   if account in (1,2) then
    perform beagu_private.promote_login_sessions_v1(member);
   end if;
  else
   -- Preserve the original stage-1 30-day card capability as Lv0 authentication.
   select member_id,expires_at into member,expiry from beagu_private.members_v1
    where credential_hash=p_token_hash and revoked_at is null and expires_at>now();
   if found then
    select account_level,not disabled into account,enabled from beagu_private.member_short_codes_v2 where member_id=member;
    if not found or not enabled or account<>0 then return jsonb_build_object('error','AUTH_REQUIRED'); end if;
    return jsonb_build_object('level',0,'accountLevel',0,'memberId',member,'authKind','personal','provisional',false,'expires_at',expiry);
   end if;
   select * into s from public.beagu_level_sessions where token_sha256=p_token_hash and expires_at>now();
   if not found then return jsonb_build_object('error','AUTH_REQUIRED'); end if;
   tier:=s.access_level; account:=tier; expiry:=s.expires_at;
   if s.member_id is not null then
    -- 2026-12-28 긴급: 개인 회원 세션은 승급 뒤에도 유지한다(전에는 account<>1 or tier<>1 이면 401).
    select account_level,not disabled into account,enabled
     from beagu_private.member_short_codes_v2 where member_id=s.member_id;
    if not found or not enabled or account<1 or tier>account or (account=3 and not p_allow_level3) then
     return jsonb_build_object('error','AUTH_REQUIRED');
    end if;
    member:=s.member_id; kind:='personal';
    -- 세션 열람 등급을 현재 계정 등급에 맞춘다(Lv.2 승급 → access_level 2, Lv.3 은 시험용 허용 때만 2 상한).
    tier:=case when account>=2 then 2 else 1 end;
    if s.access_level<>tier then
     update public.beagu_level_sessions set access_level=tier where token_sha256=p_token_hash;
    end if;
    return jsonb_build_object('level',tier,'accountLevel',account,'memberId',member,'authKind',kind,
     'provisional',false,'expires_at',expiry);
   end if;
   if s.identity_visitor_id is not null then
    if tier<>2 or s.identity_campaign is distinct from '2026' or not public.beagu_has_earned_challenge_visitor(s.identity_visitor_id) then
     return jsonb_build_object('error','AUTH_REQUIRED');
    end if;
    owner:=s.identity_visitor_id;
   elsif s.like_actor_id is not null then
    select * into a from public.beagu_level_codes where id=s.like_actor_id;
    if not found then owner:=s.like_actor_id;
    elsif tier=1 and now()>=timestamptz '2027-02-28 15:00:00+00' then return jsonb_build_object('error','AUTH_REQUIRED'); end if;
   end if;
   if owner is not null then
    select i.member_id into member from beagu_private.member_legacy_identities_v2 i
     join beagu_private.challenge_identity_codes c using(campaign,visitor_id)
     where i.campaign='2026' and i.visitor_id=owner and public.beagu_issued_challenge_code_level_v1(c.identity_code)=1;
    if not found then return jsonb_build_object('error','AUTH_REQUIRED'); end if;
    kind:='personal';
   else
    kind:='shared'; member:=null;
    if tier=1 and now()>=timestamptz '2027-02-28 15:00:00+00' then return jsonb_build_object('error','AUTH_REQUIRED'); end if;
   end if;
  end if;
 end if;
 return jsonb_build_object('level',tier,'accountLevel',account,'memberId',member,'authKind',kind,
  'provisional',tier>=2 and kind='shared','expires_at',expiry);
end $function$;
revoke all on function public.beagu_participation_auth_v2(text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.beagu_participation_auth_v2(text,text,text,text,boolean) to service_role;

-- 4) 기존 승급 세션 backfill (배포 시점에 실패 중이던 활성 토큰) ------------------------------------
insert into public.beagu_level_sessions as s(token_sha256, access_level, expires_at, like_actor_id, member_id)
select m.token_hash, case when c.account_level >= 2 then 2 else 1 end, m.expires_at, m.member_id, m.member_id
  from beagu_private.member_login_sessions_v2 m
  join beagu_private.member_short_codes_v2 c on c.member_id = m.member_id
 where m.expires_at > now() and not c.disabled and c.account_level in (1, 2)
on conflict (token_sha256) do update
  set access_level = greatest(s.access_level, excluded.access_level),
      expires_at = greatest(s.expires_at, excluded.expires_at),
      member_id = coalesce(s.member_id, excluded.member_id);
delete from beagu_private.member_login_sessions_v2 m
 using beagu_private.member_short_codes_v2 c
 where c.member_id = m.member_id and not c.disabled and c.account_level in (1, 2)
   and m.expires_at > now();

-- 5) 초대 한도·조건 철회 — beagu_site_invite_v1 (LV1_REQUIRED 삭제) -------------------------------
create or replace function public.beagu_site_invite_v1(p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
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
  -- v2.02.33c(배치 34차 · 석담님 지시): 초대 한도·조건 철회 — 회원번호가 있는 개인 회원이면
  -- Lv.0부터 누구나 사이트 입장 초대 링크를 만들 수 있다(LV1_REQUIRED 조건 삭제).
  v_earned := beagu_private.point_earned_v1(v_member);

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
end $function$;

-- 6) 초대 확산 방지 철회 — beagu_site_invite_visit_v1 (자기 초대·방문자 중복 차단 삭제, 방문마다 적립) -----
drop index if exists beagu_private.site_invite_visits_credited_once_v1;
drop index if exists beagu_private.site_invite_visits_code_visitor_v1;
create index if not exists site_invite_visits_visitor_idx
  on beagu_private.site_invite_visits_v1 (visitor_hash);
create or replace function public.beagu_site_invite_visit_v1(p_code text, p_visitor_hash text, p_visitor_member_id uuid default null::uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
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

  -- v2.02.33c(배치 34차 · 석담님 지시): 사이트 홍보 확산 방지 장치 철회 —
  --  · 자기 초대 차단(self_invite) 삭제: 본인 링크로 들어와도 적립한다.
  --  · 방문자 1명 평생 1회(duplicate_visitor) 삭제: 같은 방문자가 다시 들어와도 방문마다 적립한다.
  --  · 매 방문을 새 적립 이벤트(visit UUID)로 기록한다. (악용 시 무한 적립 가능 — 배포 노트에 위험 기록)
  v_visit_id := pg_catalog.gen_random_uuid();
  v_source_id := 'site:' || inv.code || ':' || p_visitor_hash || ':' || v_visit_id::text;

  -- 추천인에게 +10 배구공(SITE_INVITE). point_award_v1 이 (reason,source_type,source_id) 멱등을 보장한다.
  v_award := beagu_private.point_award_v1(
    inv.member_id, 'SITE_INVITE', v_points, 'invite_attribution', v_source_id,
    null, '사이트 입장 초대 (동료 방문)', 'system');
  v_awarded := coalesce((v_award ->> 'awarded')::boolean, false);
  v_grant := case when v_awarded then coalesce((v_award ->> 'awarded_points')::int, v_points) else 0 end;
  v_outcome := case when v_awarded then 'credited' else 'cap_reached' end;

  insert into beagu_private.site_invite_visits_v1
    (visit_id, site_invite_id, inviter_member_id, code, visitor_hash, outcome, points, ledger_id)
  values
    (v_visit_id, inv.site_invite_id, inv.member_id, inv.code, p_visitor_hash, v_outcome,
     case when v_awarded then v_grant else 0 end,
     case when v_awarded then (v_award ->> 'ledger_id')::uuid else null end);

  return jsonb_build_object(
    'ok', true,
    'credited', v_awarded,
    'outcome', v_outcome,
    'points', case when v_awarded then v_grant else 0 end,
    'total_points', coalesce((v_award ->> 'total_points')::int, beagu_private.point_total_v1(inv.member_id)),
    'earned_points', coalesce((v_award ->> 'earned_points')::int, beagu_private.point_earned_v1(inv.member_id)),
    'level', coalesce((v_award ->> 'level')::int, beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(inv.member_id)))
  );
end $function$;

-- 7) 설문 초대 코드 발급 조건 철회 — beagu_referral_code_v1 (LEVEL1_REQUIRED 삭제) ----------------
create or replace function public.beagu_referral_code_v1(p_member_id uuid default null::uuid, p_visitor_id text default null::text, p_issue boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_member uuid;
  v_total integer;
  inv beagu_private.survey_invite_codes_v1%rowtype;
  v_code text;
  v_bytes bytea;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i integer;
  attempt integer;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  end if;
  -- v2.02.33c(배치 34차 · 석담님 지시): 설문 초대 링크 발급의 Lv.1 조건 철회 — 회원번호가 있으면 Lv.0부터 발급한다.
  v_total := beagu_private.point_total_v1(v_member);

  perform pg_advisory_xact_lock(hashtextextended(v_member::text, 2613));
  select * into inv from beagu_private.survey_invite_codes_v1 where member_id = v_member;
  if found then
    return jsonb_build_object('ok', true, 'code', inv.code, 'invite_id', inv.invite_id,
                              'active', inv.active, 'existing', true);
  end if;
  if not coalesce(p_issue, false) then
    return jsonb_build_object('ok', true, 'code', null, 'invite_id', null,
                              'active', false, 'existing', false);
  end if;

  for attempt in 1..10 loop
    v_bytes := extensions.gen_random_bytes(10);
    v_code := '';
    for i in 0..9 loop
      v_code := v_code || substr(v_alphabet, 1 + (get_byte(v_bytes, i) & 31), 1);
    end loop;
    begin
      insert into beagu_private.survey_invite_codes_v1(member_id, code, code_sha256)
      values (v_member, v_code, encode(extensions.digest(v_code, 'sha256'), 'hex'))
      returning * into inv;
      return jsonb_build_object('ok', true, 'code', inv.code, 'invite_id', inv.invite_id,
                                'active', true, 'existing', false);
    exception when unique_violation then
      null; -- 코드 충돌: 재시도(회원 충돌이면 아래에서 기존 재조회)
    end;
  end loop;
  select * into inv from beagu_private.survey_invite_codes_v1 where member_id = v_member;
  if found then
    return jsonb_build_object('ok', true, 'code', inv.code, 'invite_id', inv.invite_id,
                              'active', inv.active, 'existing', true);
  end if;
  return jsonb_build_object('ok', false, 'error', 'INVITE_CODE_UNAVAILABLE');
end $function$;

commit;
