-- v1.23.05 Opening Court | approval-only candidate, NOT an automatic migration.
-- Apply only at approved cutover after checking the live schema and source lineage.
-- No personal codes, session tokens, device identifiers or survey answers are stored here.
-- Welcome history, not promotion or login history, governs eligibility.
-- Existing and newly promoted personal Lv.2 identities use the same claim.
begin;
create table beagu_private.level2_welcome_once_v1 (
  visitor_id uuid primary key,
  recorded_at timestamptz not null default now()
);
alter table beagu_private.level2_welcome_once_v1 enable row level security;
revoke all on table beagu_private.level2_welcome_once_v1 from public, anon, authenticated, service_role;
grant usage on schema beagu_private to service_role;
grant select, insert on table beagu_private.level2_welcome_once_v1 to service_role;

-- Intentionally empty at launch: existing earned Lv.2 users are eligible too.

-- Only a service role can call this function; the digest is computed server-side.
-- The new session must exist, be personal, unexpired and still earned.
-- A single primary key insert arbitrates competing logins from different devices.
create function public.beagu_claim_level2_welcome_v1(p_session text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_visitor uuid;
  v_inserted uuid;
begin
  if p_session is null or p_session !~ '^[a-f0-9]{64}$' then return false; end if;
  select s.identity_visitor_id into v_visitor
  from public.beagu_level_sessions s
  where s.token_sha256=p_session
    and s.access_level=2 and s.identity_campaign='2026'
    and s.identity_visitor_id is not null and s.expires_at>now();
  if v_visitor is null then return false; end if;
  if public.beagu_has_earned_challenge_visitor(v_visitor) is distinct from true then return false; end if;
  insert into beagu_private.level2_welcome_once_v1(visitor_id)
  values(v_visitor)
  on conflict(visitor_id) do nothing returning visitor_id into v_inserted;
  return v_inserted is not null;
end;
$$;
revoke all on function public.beagu_claim_level2_welcome_v1(text) from public, anon, authenticated;
grant execute on function public.beagu_claim_level2_welcome_v1(text) to service_role;
commit;
