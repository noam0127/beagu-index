-- v2.02.31d — 긴급(2026-12-28): 승급(Lv.1→Lv.2 등) 직후 verify 가 401 AUTH_REQUIRED 를 돌려
-- 프론트가 저장된 인증을 지워 버리던 서버 검증 오류 수정. (web_feedback_v1 id=116)
--
-- 원인: `beagu_participation_auth_v2` 의 verify 분기가
--   · member_login_sessions_v2 : `account <> m.account_level` 이면 401
--   · beagu_level_sessions (member_id 있음) : `account <> 1 or tier <> 1` 이면 401
-- 이라서, 로그인한 뒤 회원번호 계정 등급이 올라가면(정상 승급) 기존 세션이 그대로 끊겼다.
--
-- 수정(세션은 유지하고 새 등급에 맞춰 반환·갱신):
--   1) member_login_sessions_v2 개인 회원: enabled 이고 account >= m.account_level 이며
--      (account <> 3 or p_allow_level3) 이면 정상 승급으로 보고 세션을 끊지 않는다.
--      account_level 이 올라간 경우 세션 행의 account_level 도 새 account 로 맞춘다.
--      반환 level 은 새 account 등급에 맞춘다(0→0, 1→1, 2 이상→2).
--   2) beagu_level_sessions 개인 회원(member_id not null): enabled 이고 account >= 1 이며
--      tier <= account(강등 방지) 이고 (account <> 3 or p_allow_level3) 이면 세션 유지.
--      access_level 을 현재 account 등급에 맞춰 갱신한다(Lv.2 승급 → access_level 2, Lv.3 은 허용 시 2 상한).
--   3) 그 밖의 변경 없음: login·logout, 공용코드(shared), 레거시 visitor 세션 분기, stage-1 members_v1 카드 분기 그대로.
--   · 기본 인증 유지 시간은 30일(로그인 시 now()+interval '30 days')이며 이 마이그레이션은 만료 시간을 늘리지 않는다.
--
-- 적용: 승인 후 즉시 운영 DB 반영(work/sqlq.py). 되돌리기: 직전 라이브 본문을 그대로 재적용
--   (2026-12-28 00:30 UTC pg_get_functiondef 대조본, work/v202228/auth_v2_before_20261228.sql).
begin;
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
   if account=1 then
    -- Personal Lv.1 enters the protected session table like legacy Lv.1.
    insert into public.beagu_level_sessions(token_sha256,access_level,expires_at,like_actor_id,member_id)
     values(p_token_hash,1,expiry,member,member);
    tier:=1;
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
commit;
