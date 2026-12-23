-- Common-code entry issues (guest) or promotes (Lv.0) a personal Lv.1 code.
-- Additive: original codes, members and records are preserved; a promoted
-- member keeps the same short code, only account_level 0 -> 1 changes.
-- Apply only with separate server approval, together with the updated
-- beagu-member-v1 edge function (issue_lv1 action).
begin;

-- Allow account level 1 for members (was 0 = Lv.0, 3 = isolated test).
alter table beagu_private.member_short_codes_v2
  drop constraint if exists member_short_codes_v2_account_level_check;
alter table beagu_private.member_short_codes_v2
  add constraint member_short_codes_v2_account_level_check
  check (account_level in (0,1,3));
alter table beagu_private.member_login_sessions_v2
  drop constraint if exists member_login_sessions_v2_account_level_check;
alter table beagu_private.member_login_sessions_v2
  add constraint member_login_sessions_v2_account_level_check
  check (account_level in (0,1,3));

-- A personal Lv.1 member session lives in the protected session table so
-- every existing level reader sees access_level=1; member_id says whose.
alter table public.beagu_level_sessions
  add column if not exists member_id uuid
  references beagu_private.members_v1(member_id);

-- Issue or promote. Proof: a live shared Lv.1 session (the common code was
-- just verified by login) plus a device member proof hash, which is either
-- the stage-1 credential of an existing Lv.0 member, a live Lv.0 member
-- session token, or a fresh credential for a guest. Returns the member's
-- one stable short code; retries return the same member and code.
create or replace function public.beagu_member_issue_lv1_v1(
 p_shared_digest text,p_member_hash text,p_new_session_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.beagu_level_sessions%rowtype; member uuid; code text;
 account integer; enabled boolean; existed boolean:=false; expiry timestamptz;
begin
 if p_shared_digest is null or p_shared_digest !~ '^[a-f0-9]{64}$'
  or p_member_hash is null or p_member_hash !~ '^[a-f0-9]{64}$'
  or p_new_session_hash is null or p_new_session_hash !~ '^[a-f0-9]{64}$' then
  return jsonb_build_object('error','INVALID_REQUEST');
 end if;
 if not public.beagu_consume_login_budget() then
  return jsonb_build_object('error','RATE_LIMITED');
 end if;
 -- Serialize create/promote retries for one device proof.
 perform pg_advisory_xact_lock(hashtextextended(p_member_hash,2603));
 select * into s from public.beagu_level_sessions
  where token_sha256=p_shared_digest and expires_at>now();
 if not found or s.access_level<>1 or s.identity_visitor_id is not null
  or s.member_id is not null
  or (s.like_actor_id is not null and not exists(
   select 1 from public.beagu_level_codes c
   where c.id=s.like_actor_id and c.access_level=1 and c.active)) then
  return jsonb_build_object('error','AUTH_REQUIRED');
 end if;
 -- Resolve the device member from any of its existing proofs.
 select member_id into member from beagu_private.member_login_sessions_v2
  where token_hash=p_member_hash and expires_at>now();
 if member is null then
  select member_id into member from public.beagu_level_sessions
   where token_sha256=p_member_hash and expires_at>now() and member_id is not null;
 end if;
 if member is null then
  select member_id into member from beagu_private.members_v1
   where credential_hash=p_member_hash;
  if found then
   -- A credential proof must still be live; a session proof above is
   -- already bounded by its own expiry.
   if exists(select 1 from beagu_private.members_v1
     where member_id=member and (revoked_at is not null or expires_at<=now())) then
    return jsonb_build_object('error','MEMBER_AUTH_EXPIRED');
   end if;
  end if;
 end if;
 if member is not null then
  existed:=true;
 else
  insert into beagu_private.members_v1(participation_code,credential_hash)
   values('M0-'||upper(encode(extensions.gen_random_bytes(16),'hex')),p_member_hash)
   returning member_id into member;
 end if;
 code:=beagu_private.member_short_code_v2(member);
 select account_level,not disabled into account,enabled
  from beagu_private.member_short_codes_v2 where member_id=member;
 if not enabled or account=3 then
  return jsonb_build_object('error','AUTH_REQUIRED');
 end if;
 update beagu_private.member_short_codes_v2 set account_level=1
  where member_id=member;
 expiry:=now()+interval '30 days';
 insert into public.beagu_level_sessions(
   token_sha256,access_level,expires_at,like_actor_id,member_id)
  values(p_new_session_hash,1,expiry,member,member);
 return jsonb_build_object('available',true,'memberId',member,'code',code,
  'level',1,'promoted',existed,'created',not existed,'expiresAt',expiry);
end $$;
revoke all on function public.beagu_member_issue_lv1_v1(text,text,text)
 from public,anon,authenticated;
grant execute on function public.beagu_member_issue_lv1_v1(text,text,text)
 to service_role;

-- Participation auth: a member whose account_level is 1 logs in as a
-- personal Lv.1 (protected session table); Lv.0/isolated Lv.3 unchanged.
create or replace function public.beagu_participation_auth_v2(p_action text,p_token_hash text,
 p_code_hash text default null,p_personal_hash text default null,p_allow_level3 boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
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
   if not enabled or account<>m.account_level or (account=3 and not p_allow_level3) then return jsonb_build_object('error','AUTH_REQUIRED'); end if;
   member:=m.member_id; expiry:=m.expires_at; tier:=0; kind:='personal';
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
    -- Personal member Lv.1: the account must still be Lv.1 and enabled.
    select account_level,not disabled into account,enabled
     from beagu_private.member_short_codes_v2 where member_id=s.member_id;
    if not found or not enabled or account<>1 or tier<>1 then
     return jsonb_build_object('error','AUTH_REQUIRED');
    end if;
    member:=s.member_id; kind:='personal';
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
end $$;
revoke all on function public.beagu_participation_auth_v2(text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.beagu_participation_auth_v2(text,text,text,text,boolean) to service_role;

-- Member status reports the member's real level (0 or 1) with the same code.
create or replace function public.beagu_member_v1(p_action text,p_credential_hash text default null,
 p_digest text default null,p_visitor uuid default null,p_device_hash text default null,p_challenge_hash text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; member uuid; code text; account integer;
begin
 if p_digest is not null then
  if exists(select 1 from beagu_private.member_login_sessions_v2 where token_hash=p_digest)
   or exists(select 1 from beagu_private.members_v1 where credential_hash=p_digest)
   or exists(select 1 from public.beagu_level_sessions where token_sha256=p_digest and member_id is not null) then
   result:=public.beagu_participation_auth_v2('verify',p_digest);
   if result ? 'error' then return result; end if;
   if p_action='logout' then return public.beagu_participation_auth_v2('logout',p_digest); end if;
   if p_action not in ('status','create') then return jsonb_build_object('error','INVALID_REQUEST'); end if;
   member:=(result->>'memberId')::uuid;
   code:=beagu_private.member_short_code_v2(member);
   return jsonb_build_object('available',true,'memberId',member,'code',code,
    'level',(result->>'level')::integer,'expiresAt',result->>'expires_at');
  end if;
 end if;
 result:=beagu_private.member_stage1_v1(p_action,p_credential_hash,p_digest,p_visitor,p_device_hash,p_challenge_hash);
 if result->>'available'='true' then
  code:=beagu_private.member_short_code_v2((result->>'memberId')::uuid);
  select account_level into account from beagu_private.member_short_codes_v2
   where member_id=(result->>'memberId')::uuid and not disabled;
  if not found or account not in (0,1) then
   return jsonb_build_object('error','AUTH_REQUIRED');
  end if;
  result:=result||jsonb_build_object('shortCode',code,'loginCompatible',true,'level',account);
 end if;
 return result;
end $$;
revoke all on function public.beagu_member_v1(text,text,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.beagu_member_v1(text,text,text,uuid,text,text) to service_role;
commit;
