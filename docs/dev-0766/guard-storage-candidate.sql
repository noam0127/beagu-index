-- DEV-0766 / REVIEW-ONLY SQL. Not an auto migration. Never run on production without approval.
-- No current auth table changes; only a private shadow registry.
-- The eventual trusted server adapter must map canonical credentials to this registry,
-- derive device digest using a separate server secret, and use a least privilege role.
-- No code-only device promotion and no public RPC in this candidate.
begin;
create schema beagu_code_guard_v1;
revoke all on schema beagu_code_guard_v1 from public, anon, authenticated, service_role;
create table beagu_code_guard_v1.credentials (
  credential_id uuid primary key,
  visitor_id uuid not null,
  version integer not null default 1 check (version > 0),
  state text not null default 'active' check (state in ('active','manual_hold','revoked')),
  created_at timestamptz not null default clock_timestamp(),
  revoked_at timestamptz,
  check ((state = 'revoked') = (revoked_at is not null))
);
-- One live credential per stable visitor. This is a separate shadow registry;
-- canonical issued/earned/shared classification is outside this candidate.
create unique index code_guard_one_live_visitor
  on beagu_code_guard_v1.credentials(visitor_id) where state in ('active','manual_hold');
create table beagu_code_guard_v1.devices (
  credential_id uuid not null references beagu_code_guard_v1.credentials(credential_id),
  device_id uuid not null,
  secret_digest bytea not null check (octet_length(secret_digest) = 32),
  state text not null default 'candidate' check (state in ('candidate','trusted','revoked')),
  first_seen timestamptz not null,
  last_seen timestamptz not null,
  primary key (credential_id,device_id),
  check (last_seen >= first_seen)
);
create index code_guard_device_window on beagu_code_guard_v1.devices(credential_id,first_seen);
create table beagu_code_guard_v1.revocations (
  credential_id uuid not null references beagu_code_guard_v1.credentials(credential_id),
  old_version integer not null,
  new_version integer not null check (new_version = old_version + 1),
  reason text not null check (reason in ('verified_leak','owner_rotation','admin_decision')),
  occurred_at timestamptz not null,
  primary key (credential_id,old_version)
);
alter table beagu_code_guard_v1.credentials enable row level security;
alter table beagu_code_guard_v1.devices enable row level security;
alter table beagu_code_guard_v1.revocations enable row level security;
revoke all on all tables in schema beagu_code_guard_v1 from public, anon, authenticated, service_role;
-- All enrollment/revocation operations serialize per credential. The caller must
-- authenticate the existing credential first and consume the existing global
-- login budget. Device UUID and digest are derived by a verified server adapter,
-- never trusted merely because they appear in a browser request.
create function beagu_code_guard_v1.record_attempt(
  p_credential uuid, p_version integer, p_device uuid, p_digest bytea
) returns jsonb language plpgsql security invoker set search_path = pg_catalog as $$
declare
  c beagu_code_guard_v1.credentials%rowtype;
  d beagu_code_guard_v1.devices%rowtype;
  t timestamptz;
  n24 integer;
  n7 integer;
  registered integer;
  known boolean;
  saturated boolean := false;
begin
  if p_credential is null or p_version is null or p_device is null or
     p_digest is null or octet_length(p_digest) <> 32 then
    return jsonb_build_object('ok',false,'reason','INVALID_INPUT');
  end if;
  select * into c from beagu_code_guard_v1.credentials
    where credential_id = p_credential for update;
  if not found or c.version <> p_version or c.state <> 'active' then
    return jsonb_build_object('ok',false,'reason','CREDENTIAL_UNAVAILABLE');
  end if;
  t := clock_timestamp();
  -- Bounded candidate retention; trusted and explicitly revoked device rows are
  -- not removed by this routine. A separate approved retention job is required.
  delete from beagu_code_guard_v1.devices
    where credential_id = p_credential and state = 'candidate'
      and first_seen < t - interval '30 days';
  select * into d from beagu_code_guard_v1.devices
    where credential_id = p_credential and device_id = p_device;
  known := found;
  if known and (d.state = 'revoked' or d.secret_digest <> p_digest) then
    return jsonb_build_object('ok',false,'reason','DEVICE_UNAVAILABLE');
  end if;
  if not known then
    -- Bound attacker-controlled storage growth. Once saturated, do not insert
    -- more rows; the existing high count is enough for the guard decision.
    select count(*)::integer into n7 from beagu_code_guard_v1.devices
      where credential_id = p_credential and first_seen >= t - interval '7 days';
    if n7 >= 100 then
      saturated := true;
    else
      insert into beagu_code_guard_v1.devices(credential_id,device_id,secret_digest,state,first_seen,last_seen)
        values(p_credential,p_device,p_digest,'candidate',t,t);
    end if;
  else
    -- No duplicate admission count on refresh, retry or same-device login.
    update beagu_code_guard_v1.devices set last_seen = greatest(last_seen,t)
      where credential_id = p_credential and device_id = p_device;
  end if;
  select count(*) filter(where first_seen >= t - interval '24 hours')::integer,
         count(*) filter(where first_seen >= t - interval '7 days')::integer,
         count(*) filter(where state = 'trusted')::integer
    into n24,n7,registered from beagu_code_guard_v1.devices
    where credential_id = p_credential;
  return jsonb_build_object('ok',true,'device',case when known and d.state='trusted' then 'trusted' else 'candidate' end,
    'registered',registered,'new24h',n24,'new7d',n7,'saturated',saturated);
end $$;
-- This only checks a registry binding. It does NOT grant existing Lv1/Lv2/Lv3
-- entitlements. A positive result is not enough for a protected operation.
create function beagu_code_guard_v1.check_binding(
  p_credential uuid, p_version integer, p_device uuid, p_digest bytea
) returns boolean language sql stable security invoker set search_path = pg_catalog as $$
  select exists (
    select 1 from beagu_code_guard_v1.credentials c join beagu_code_guard_v1.devices d
      on d.credential_id = c.credential_id
    where c.credential_id = p_credential and c.version = p_version and c.state = 'active'
      and d.device_id = p_device and d.state = 'trusted' and d.secret_digest = p_digest
  );
$$;
-- Revocation invalidates registry bindings by version and state. The actual
-- existing auth sessions/cache/point transactions are NOT linked yet.
-- A caller must be separately authorized for the reason; no client RPC.
create function beagu_code_guard_v1.revoke_binding(
  p_credential uuid, p_version integer, p_reason text
) returns boolean language plpgsql security invoker set search_path = pg_catalog as $$
declare v integer; t timestamptz;
begin
  if p_reason is null or p_reason not in ('verified_leak','owner_rotation','admin_decision') then return false; end if;
  update beagu_code_guard_v1.credentials
    set state = 'revoked', version = version + 1, revoked_at = clock_timestamp()
    where credential_id = p_credential and version = p_version and state in ('active','manual_hold')
    returning version, revoked_at into v,t;
  if not found then return false; end if;
  insert into beagu_code_guard_v1.revocations(credential_id,old_version,new_version,reason,occurred_at)
    values(p_credential,p_version,v,p_reason,t);
  return true;
end $$;
revoke all on all functions in schema beagu_code_guard_v1 from public, anon, authenticated, service_role;
alter default privileges in schema beagu_code_guard_v1 revoke execute on functions from public;
commit;
