-- DEV-0757 storage candidate. Apply ONLY after visit-gate-v1.sql in approved isolated staging.
-- Not a migration; no active catalog, no production data collection by default.
begin;
alter table beagu_lv3_private.visit_gate_v1
  add column profile_revision uuid not null default pg_catalog.gen_random_uuid();

create table beagu_lv3_private.profile_catalog_v1 (
  singleton boolean primary key default true check (singleton),
  catalog_version text not null check (catalog_version ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
  consent_version text not null check (consent_version ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
  catalog jsonb not null check (jsonb_typeof(catalog)='object')
);
create table beagu_lv3_private.interest_profile_v1 (
  visitor_id uuid primary key references beagu_lv3_private.visit_gate_v1(visitor_id) on delete cascade,
  schema_version integer not null check (schema_version=1),
  catalog_version text not null,
  consent_version text not null,
  selection_method text not null check (selection_method in ('manual','confirmed_prediction')),
  profile jsonb not null check (jsonb_typeof(profile)='object'),
  updated_at timestamptz not null
);
alter table beagu_lv3_private.profile_catalog_v1 enable row level security;
alter table beagu_lv3_private.interest_profile_v1 enable row level security;
revoke all on beagu_lv3_private.profile_catalog_v1, beagu_lv3_private.interest_profile_v1
  from public, anon, authenticated;
grant select, update(singleton) on beagu_lv3_private.profile_catalog_v1 to service_role;
grant select, insert, update, delete on beagu_lv3_private.interest_profile_v1 to service_role;

-- Narrow private helper: lock only the matching existing earned authorization row.
-- Requires the migration owner to have existing private-table privileges.
-- Do not broaden service_role access to existing referral data.
create function beagu_lv3_private.lock_earned_v1(p_actor uuid)
returns boolean language plpgsql volatile security definer set search_path=''
as $fn$
begin
  perform 1 from beagu_private.challenge_referral_profiles p
   where p.campaign='2026' and p.visitor_id=p_actor
     and p.access_level>=2 and p.valid_referrals>=1
     and p.upgraded_at is not null and not p.disabled
   for share;
  return found;
end;
$fn$;
revoke all on function beagu_lv3_private.lock_earned_v1(uuid) from public, anon, authenticated;
grant execute on function beagu_lv3_private.lock_earned_v1(uuid) to service_role;

-- Validate again at persistence boundary; catalog must be owner-installed and official.
create function beagu_lv3_private.validate_profile_v1(p_input jsonb,p_catalog jsonb,p_catalog_version text,p_consent_version text,p_offer jsonb)
returns text language plpgsql immutable security invoker set search_path=''
as $fn$
declare
  fields text[] := array['region','support_office','school_size','school_mbti','school_type64','beagu_grade'];
  keys text[] := array['schema_version','catalog_version','consent_version','consent','selection_method','profile'];
  f text; val jsonb; opts jsonb; p jsonb; known int:=0;
begin
  if p_input is null or jsonb_typeof(p_input) is distinct from 'object'
     or not (p_input ?& keys) or p_input-keys<>'{}'::jsonb then return 'INVALID_REQUEST'; end if;
  if p_input->'schema_version' is distinct from '1'::jsonb or
     p_input->'catalog_version' is distinct from to_jsonb(p_catalog_version) then return 'CATALOG_CHANGED'; end if;
  if p_input->'consent' is distinct from 'true'::jsonb or
     p_input->'consent_version' is distinct from to_jsonb(p_consent_version) then return 'CONSENT_REQUIRED'; end if;
  if p_input->>'selection_method' is null or p_input->>'selection_method' not in ('manual','confirmed_prediction') then return 'INVALID_SELECTION_METHOD'; end if;
  p:=p_input->'profile';
  if jsonb_typeof(p) is distinct from 'object' or not (p ?& fields) or p-fields<>'{}'::jsonb then return 'INVALID_FIELDS'; end if;
  if jsonb_typeof(p_catalog) is distinct from 'object' or jsonb_typeof(p_catalog->'values') is distinct from 'object'
     or jsonb_typeof(p_catalog->'officesByRegion') is distinct from 'object' then return 'CATALOG_UNAVAILABLE'; end if;
  foreach f in array fields loop
    val:=p->f;
    if val='null'::jsonb then continue; end if;
    if jsonb_typeof(val) is distinct from 'string' or length(p->>f) not between 1 and 80
       or btrim(p->>f)<>p->>f or (p->>f) ~ '[[:cntrl:]]' then return 'INVALID_VALUE'; end if;
    if f='support_office' then
      if jsonb_typeof(p->'region') is distinct from 'string' then return 'REGION_OFFICE_MISMATCH'; end if;
      opts:=p_catalog->'officesByRegion'->(p->>'region');
      if jsonb_typeof(opts) is distinct from 'array' or not (opts @> jsonb_build_array(val)) then return 'REGION_OFFICE_MISMATCH'; end if;
    else
      opts:=p_catalog->'values'->f;
      if jsonb_typeof(opts) is distinct from 'array' or not (opts @> jsonb_build_array(val)) then return 'UNSUPPORTED_VALUE'; end if;
    end if;
    known:=known+1;
  end loop;
  if known=0 then return 'PROFILE_EMPTY'; end if;
  -- p_offer is SERVER-ONLY, never copied from HTTP body. Absent verified offer -> reject.
  if p_input->>'selection_method'='confirmed_prediction' and p_offer is distinct from p then return 'PREDICTION_CHANGED'; end if;
  return null;
end;
$fn$;
revoke all on function beagu_lv3_private.validate_profile_v1(jsonb,jsonb,text,text,jsonb) from public, anon, authenticated;
grant execute on function beagu_lv3_private.validate_profile_v1(jsonb,jsonb,text,text,jsonb) to service_role;

-- One atomic RPC. HTTP gateway must derive session hash and verified offer itself.
-- Existing access_level remains 2. No identity, code, historical rows or raw visits returned.
create function public.beagu_lv3_profile_v1(p_session_hash text,p_action text,p_revision uuid default null,p_input jsonb default null,p_offer jsonb default null)
returns jsonb language plpgsql volatile security invoker set search_path=''
as $fn$
declare
  actor uuid; expiry timestamptz; g beagu_lv3_private.visit_gate_v1%rowtype;
  c beagu_lv3_private.profile_catalog_v1%rowtype;
  current_profile beagu_lv3_private.interest_profile_v1%rowtype;
  err text; next_revision uuid; has_profile boolean; active boolean;
begin
  if p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
     or p_action is null or p_action not in ('status','catalog','save','withdraw')
     or (p_action<>'save' and (p_input is not null or p_offer is not null or p_revision is not null)) then
    return jsonb_build_object('error','INVALID_REQUEST');
  end if;
  select s.identity_visitor_id,s.expires_at into actor,expiry
    from public.beagu_level_sessions s
   where s.token_sha256=p_session_hash and s.access_level=2 and s.identity_campaign='2026'
     and s.identity_visitor_id is not null for share;
  if actor is null or expiry is null or expiry<=clock_timestamp() then return jsonb_build_object('error','LV2_REQUIRED'); end if;
  select * into g from beagu_lv3_private.visit_gate_v1 v where v.visitor_id=actor for update;
  if expiry<=clock_timestamp() then return jsonb_build_object('error','LV2_REQUIRED'); end if;
  -- Withdrawal erases only the authenticated subject's data, even if referral credit
  -- has been revoked but the same bound session is still valid. No profile returned.
  if p_action='withdraw' then
    delete from beagu_lv3_private.visit_gate_v1 v where v.visitor_id=actor;
    -- foreign key cascades to current profile; next observation starts a new gate.
    return jsonb_build_object('lv3',false,'withdrawn',true);
  end if;
  -- Lock authorization after gate, then keep it locked through the transaction.
  if not beagu_lv3_private.lock_earned_v1(actor) or expiry<=clock_timestamp() then
    return jsonb_build_object('error','LV2_REQUIRED');
  end if;
  if g.visitor_id is null or g.visit_count<>2 then
    if p_action='status' then return jsonb_build_object('eligible',false,'lv3',false); end if;
    return jsonb_build_object('error','REVISIT_REQUIRED');
  end if;
  select * into c from beagu_lv3_private.profile_catalog_v1 where singleton for share;
  if not found then return jsonb_build_object('error','CATALOG_UNAVAILABLE'); end if;
  -- Catalog uses the same session, earned and revisit locks as profile status.
  if p_action='catalog' then
    if expiry<=clock_timestamp() then return jsonb_build_object('error','LV2_REQUIRED'); end if;
    if c.catalog->>'version' is distinct from c.catalog_version then
      return jsonb_build_object('error','CATALOG_UNAVAILABLE');
    end if;
    return jsonb_build_object('enabled',true,'catalog_version',c.catalog_version,
      'consent_version',c.consent_version,'catalog',c.catalog);
  end if;
  if p_action='status' then
    select * into current_profile from beagu_lv3_private.interest_profile_v1 where visitor_id=actor;
    has_profile:=found;
    active:=has_profile and current_profile.catalog_version=c.catalog_version and current_profile.consent_version=c.consent_version;
    if expiry<=clock_timestamp() then return jsonb_build_object('error','LV2_REQUIRED'); end if;
    return jsonb_build_object('eligible',true,'lv3',active,'needs_review',has_profile and not active,
       'revision',g.profile_revision,'catalog_version',c.catalog_version,'consent_version',c.consent_version,
       'profile',case when active then current_profile.profile else null end,
       'selection_method',case when active then current_profile.selection_method else null end);
  end if;
  if p_revision is distinct from g.profile_revision then return jsonb_build_object('error','STALE_REVISION'); end if;
  err:=beagu_lv3_private.validate_profile_v1(p_input,c.catalog,c.catalog_version,c.consent_version,p_offer);
  if err is not null then return jsonb_build_object('error',err); end if;
  insert into beagu_lv3_private.interest_profile_v1(visitor_id,schema_version,catalog_version,consent_version,selection_method,profile,updated_at)
   values(actor,1,c.catalog_version,c.consent_version,p_input->>'selection_method',p_input->'profile',clock_timestamp())
   on conflict(visitor_id) do update set schema_version=excluded.schema_version,catalog_version=excluded.catalog_version,
     consent_version=excluded.consent_version,selection_method=excluded.selection_method,profile=excluded.profile,updated_at=excluded.updated_at;
  next_revision:=pg_catalog.gen_random_uuid();
  update beagu_lv3_private.visit_gate_v1 set profile_revision=next_revision where visitor_id=actor;
  if expiry<=clock_timestamp() then raise exception using errcode='42501',message='LV2_REQUIRED'; end if;
  return jsonb_build_object('eligible',true,'lv3',true,'revision',next_revision,'catalog_version',c.catalog_version,
     'consent_version',c.consent_version,'profile',p_input->'profile','selection_method',p_input->>'selection_method');
end;
$fn$;
revoke all on function public.beagu_lv3_profile_v1(text,text,uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.beagu_lv3_profile_v1(text,text,uuid,jsonb,jsonb) to service_role;
commit;
