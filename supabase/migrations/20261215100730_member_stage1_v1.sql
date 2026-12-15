-- Stage 1 only. Additive candidate; rehearse in isolation before server application.
-- No UPDATE/DELETE of legacy codes, participants, referrals, points or game records.
begin;
create schema if not exists beagu_private;
create table if not exists beagu_private.members_v1 (
  member_id uuid primary key default gen_random_uuid(),
  participation_code text not null unique check (participation_code ~ '^M0-[A-F0-9]{32}$'),
  credential_hash text not null unique check (credential_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '30 days'),
  revoked_at timestamptz
);
create table if not exists beagu_private.member_creation_receipts_v1 (
  challenge_hash text primary key check (challenge_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now()
);
create index if not exists member_creation_receipts_v1_created on beagu_private.member_creation_receipts_v1(created_at);
alter table beagu_private.members_v1 enable row level security;
alter table beagu_private.member_creation_receipts_v1 enable row level security;
revoke all on beagu_private.members_v1,beagu_private.member_creation_receipts_v1 from public,anon,authenticated,service_role;

-- Adapted from #844: a UUID is only a locator, never ownership evidence.
-- Read-only; it neither creates a claim nor rebinds an old code.
create or replace function public.beagu_member_legacy_v1(p_digest text default null,p_visitor uuid default null,p_device_hash text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.beagu_level_sessions%rowtype; owned uuid; device_owned uuid; c record; tier integer;
begin
 if p_digest is not null then
  select * into s from public.beagu_level_sessions where token_sha256=p_digest and expires_at>now();
  if not found or p_digest !~ '^[a-f0-9]{64}$' then return jsonb_build_object('error','AUTH_REQUIRED'); end if;
  if s.identity_visitor_id is not null then
   if s.identity_campaign is distinct from '2026' or s.access_level<>2
      or not public.beagu_has_earned_challenge_visitor(s.identity_visitor_id) then
    return jsonb_build_object('error','AUTH_REQUIRED');
   end if;
   owned:=s.identity_visitor_id;
  elsif s.access_level=1 and s.like_actor_id is not null
    and not exists(select 1 from public.beagu_level_codes where id=s.like_actor_id) then
   owned:=s.like_actor_id;
  end if;
 end if;
 if p_visitor is not null and p_device_hash ~ '^[a-f0-9]{64}$' then
  select visitor_id into device_owned from beagu_private.challenge_device_claims
   where campaign='2026' and visitor_id=p_visitor and device_secret_sha256=p_device_hash;
 end if;
 if owned is not null and device_owned is not null and owned<>device_owned then
  return jsonb_build_object('error','OWNERSHIP_CONFLICT');
 end if;
 owned:=coalesce(owned,device_owned);
 if owned is null then return jsonb_build_object('available',false); end if;
 select * into c from beagu_private.challenge_identity_codes where campaign='2026' and visitor_id=owned;
 if not found or public.beagu_issued_challenge_code_level_v1(c.identity_code)<>1 then
  return jsonb_build_object('error','AUTH_REQUIRED');
 end if;
 tier:=case when public.beagu_has_earned_challenge_visitor(owned) then 2 else 1 end;
 return jsonb_build_object('available',true,'identityCode',c.identity_code,'participantNo',c.participant_no,
  'visitorId',owned,'level',tier,'lv2Access',s.identity_visitor_id=owned and s.access_level=2);
end $$;
revoke all on function public.beagu_member_legacy_v1(text,uuid,text) from public,anon,authenticated;
grant execute on function public.beagu_member_legacy_v1(text,uuid,text) to service_role;

-- A separate capability can only open this member's private card. It is never
-- inserted into beagu_level_sessions or accepted by existing level/game APIs.
create or replace function public.beagu_member_v1(p_action text,p_credential_hash text default null,
 p_digest text default null,p_visitor uuid default null,p_device_hash text default null,p_challenge_hash text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m beagu_private.members_v1%rowtype; legacy jsonb;
begin
 if p_action not in ('status','create','logout') or (p_credential_hash is not null and p_credential_hash !~ '^[a-f0-9]{64}$') then
  return jsonb_build_object('error','INVALID_REQUEST');
 end if;
 if p_action='logout' then
  update beagu_private.members_v1 set revoked_at=coalesce(revoked_at,now()) where credential_hash=p_credential_hash;
  return jsonb_build_object('available',false);
 end if;
 legacy:=public.beagu_member_legacy_v1(p_digest,p_visitor,p_device_hash);
 if legacy ? 'error' then return legacy; end if;
 -- A proven legacy owner receives their original highest earned code, never a new M0 code.
 if (legacy->>'available')::boolean then return jsonb_build_object('available',false,'existing',true); end if;
 if p_action='create' then
  -- Serialize create+retry+budget+receipt in one transaction across all API instances.
  perform pg_advisory_xact_lock(2026,15001);
 end if;
 select * into m from beagu_private.members_v1 where credential_hash=p_credential_hash;
 if found then
  if m.revoked_at is not null or m.expires_at<=now() then return jsonb_build_object('error','MEMBER_AUTH_EXPIRED'); end if;
 elsif p_action='status' then
  return jsonb_build_object('available',false);
 else
  if p_credential_hash is null or p_challenge_hash is null or p_challenge_hash !~ '^[a-f0-9]{64}$' then
   return jsonb_build_object('error','CHALLENGE_REQUIRED');
  end if;
  if exists(select 1 from beagu_private.member_creation_receipts_v1 where challenge_hash=p_challenge_hash) then
   return jsonb_build_object('error','CHALLENGE_REUSED');
  end if;
  if (select count(*) from beagu_private.member_creation_receipts_v1 where created_at>now()-interval '1 minute')>=20
   or (select count(*) from beagu_private.member_creation_receipts_v1 where created_at>now()-interval '1 day')>=500 then
   return jsonb_build_object('error','RATE_LIMITED');
  end if;
  insert into beagu_private.member_creation_receipts_v1(challenge_hash) values(p_challenge_hash);
  insert into beagu_private.members_v1(participation_code,credential_hash)
   values('M0-'||upper(encode(extensions.gen_random_bytes(16),'hex')),p_credential_hash) returning * into m;
 end if;
 return jsonb_build_object('available',true,'memberId',m.member_id,'code',m.participation_code,'level',0,'expiresAt',m.expires_at);
end $$;
revoke all on function public.beagu_member_v1(text,text,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.beagu_member_v1(text,text,text,uuid,text,text) to service_role;
commit;
