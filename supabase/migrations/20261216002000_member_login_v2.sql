-- Stage 2: preserve every original code and record; add login metadata only.
begin;
create table if not exists beagu_private.member_short_codes_v2 (
 member_id uuid primary key references beagu_private.members_v1(member_id),
 participation_code text not null unique check(participation_code ~ '^[A-HJ-NP-Z2-9]{10}$'),
 code_hash text not null unique check(code_hash ~ '^[a-f0-9]{64}$'),
 account_level smallint not null default 0 check(account_level in (0,3)),
 disabled boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists beagu_private.member_legacy_identities_v2 (
 campaign text not null, visitor_id uuid not null,
 member_id uuid not null unique default gen_random_uuid(),
 primary key(campaign,visitor_id),
 foreign key(campaign,visitor_id) references beagu_private.challenge_identity_codes(campaign,visitor_id)
);
-- One new identifier per existing code record; never merge two records by UUID.
insert into beagu_private.member_legacy_identities_v2(campaign,visitor_id)
 select campaign,visitor_id from beagu_private.challenge_identity_codes on conflict do nothing;
create table if not exists beagu_private.member_login_sessions_v2 (
 token_hash text primary key check(token_hash ~ '^[a-f0-9]{64}$'),
 member_id uuid not null references beagu_private.members_v1(member_id),
 account_level smallint not null check(account_level in (0,3)),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 days',
 check(expires_at>created_at)
);
alter table beagu_private.member_short_codes_v2 enable row level security;
alter table beagu_private.member_legacy_identities_v2 enable row level security;
alter table beagu_private.member_login_sessions_v2 enable row level security;
revoke all on beagu_private.member_short_codes_v2,beagu_private.member_legacy_identities_v2,beagu_private.member_login_sessions_v2 from public,anon,authenticated,service_role;

create or replace function beagu_private.member_short_code_v2(p_member uuid) returns text
language plpgsql security definer set search_path='' as $$
declare code text; random_bytes bytea; alphabet constant text:='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i integer; h text;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_member::text,2602));
 select participation_code into code from beagu_private.member_short_codes_v2 where member_id=p_member;
 if found then return code; end if;
 for attempt in 1..10 loop
  random_bytes:=extensions.gen_random_bytes(10); code:='';
  for i in 0..9 loop code:=code||substr(alphabet,1+(get_byte(random_bytes,i)&31),1); end loop;
  h:=encode(extensions.digest(code,'sha256'),'hex');
  if exists(select 1 from public.beagu_level_codes where code_sha256=h)
   or exists(select 1 from beagu_private.challenge_identity_codes where identity_code=code) then continue; end if;
  begin
   insert into beagu_private.member_short_codes_v2(member_id,participation_code,code_hash) values(p_member,code,h);
   return code;
  exception when unique_violation then null;
  end;
 end loop;
 raise exception 'short code allocation unavailable';
end $$;
revoke all on function beagu_private.member_short_code_v2(uuid) from public,anon,authenticated,service_role;

-- Existing shared Lv1 access lasts until 2027-03-01 00:00 KST, including old routes.
-- Personal sessions never use a shared code's actor ID and are not affected.
create or replace function beagu_private.shared_lv1_expiry_v2() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.access_level=1 and ((new.like_actor_id is null and new.identity_visitor_id is null)
  or exists(select 1 from public.beagu_level_codes c where c.id=new.like_actor_id and c.access_level=1)) then
  new.expires_at:=least(new.expires_at,timestamptz '2027-02-28 15:00:00+00');
 end if;
 return new;
end $$;
revoke all on function beagu_private.shared_lv1_expiry_v2() from public,anon,authenticated,service_role;
drop trigger if exists beagu_shared_lv1_expiry_v2 on public.beagu_level_sessions;
create trigger beagu_shared_lv1_expiry_v2 before insert or update of expires_at,like_actor_id,access_level
 on public.beagu_level_sessions for each row execute function beagu_private.shared_lv1_expiry_v2();
update public.beagu_level_sessions s set expires_at=timestamptz '2027-02-28 15:00:00+00'
 where s.access_level=1 and s.expires_at>timestamptz '2027-02-28 15:00:00+00'
 and ((s.like_actor_id is null and s.identity_visitor_id is null)
  or exists(select 1 from public.beagu_level_codes c where c.id=s.like_actor_id and c.access_level=1));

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
   -- Lv0 and isolated Lv3 test credentials never enter the protected level-session table.
   insert into beagu_private.member_login_sessions_v2(token_hash,member_id,account_level,expires_at)
    values(p_token_hash,member,account,expiry);
   tier:=0; kind:='personal';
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

-- Retain the tested stage-1 issuer unchanged; this wrapper only resolves owned cards
-- and gives each Lv0 member one stable short alias. Old long codes stay valid.
do $$begin
 if to_regprocedure('beagu_private.member_stage1_v1(text,text,text,uuid,text,text)') is null then
  alter function public.beagu_member_v1(text,text,text,uuid,text,text) set schema beagu_private;
  alter function beagu_private.beagu_member_v1(text,text,text,uuid,text,text) rename to member_stage1_v1;
 end if;
end $$;
revoke all on function beagu_private.member_stage1_v1(text,text,text,uuid,text,text) from public,anon,authenticated,service_role;
create or replace function public.beagu_member_v1(p_action text,p_credential_hash text default null,
 p_digest text default null,p_visitor uuid default null,p_device_hash text default null,p_challenge_hash text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; member uuid; code text;
begin
 if p_digest is not null then
  if exists(select 1 from beagu_private.member_login_sessions_v2 where token_hash=p_digest)
   or exists(select 1 from beagu_private.members_v1 where credential_hash=p_digest) then
   result:=public.beagu_participation_auth_v2('verify',p_digest);
   if result ? 'error' then return result; end if;
   if p_action='logout' then return public.beagu_participation_auth_v2('logout',p_digest); end if;
   if p_action not in ('status','create') then return jsonb_build_object('error','INVALID_REQUEST'); end if;
   member:=(result->>'memberId')::uuid;
   code:=beagu_private.member_short_code_v2(member);
   return jsonb_build_object('available',true,'memberId',member,'code',code,'level',0,'expiresAt',result->>'expires_at');
  end if;
 end if;
 result:=beagu_private.member_stage1_v1(p_action,p_credential_hash,p_digest,p_visitor,p_device_hash,p_challenge_hash);
 if result->>'available'='true' then
  code:=beagu_private.member_short_code_v2((result->>'memberId')::uuid);
  if exists(select 1 from beagu_private.member_short_codes_v2 where member_id=(result->>'memberId')::uuid and (disabled or account_level<>0)) then
   return jsonb_build_object('error','AUTH_REQUIRED');
  end if;
  -- Old stage-1 pages still accept only the original M0 code. Preserve that
  -- response field until they reload; the new client selects the short alias.
  result:=result||jsonb_build_object('shortCode',code,'loginCompatible',true);
 end if;
 return result;
end $$;
revoke all on function public.beagu_member_v1(text,text,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.beagu_member_v1(text,text,text,uuid,text,text) to service_role;
commit;
