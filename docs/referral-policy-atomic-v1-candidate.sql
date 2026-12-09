-- DEV-0591: review-only referral issuance transaction candidate.
-- NOT a migration, not installed. Do not run on production or shared staging.
-- Dependency: existing service-role-only RPCs and policy ledger, with the
-- approved policy writer taking the exclusive bigint transaction lock below.
-- Future Edge integration MUST pass a revision and an official Form alias
-- validated against its existing trusted allowlist, never a client-supplied URL.
-- No data, settings, credentials or old function definitions are changed here.
begin;
create or replace function public.beagu_referral_issue_guarded_v1(
  p_visitor uuid, p_device_hash text, p_identity_code text,
  p_referral_hash text, p_expected_revision bigint, p_expected_survey_url text
) returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  latest_revision bigint;
  cfg jsonb;
  bound jsonb;
  enrollment jsonb;
  short_code text;
  mode text;
begin
  if p_visitor is null or p_device_hash is null or
     p_device_hash !~ '^[0-9a-f]{64}$' or p_referral_hash is null or
     p_referral_hash !~ '^[0-9a-f]{64}$' or p_identity_code is null or
     p_identity_code !~ '^(BG26-([A-F0-9]{4}-){4}[A-F0-9]{4}|BG26-[A-HJ-NP-Z2-9]{6}-[A-HJ-NP-Z2-9]{6}|[A-HJ-NP-Z2-9]{10})$' or
     p_expected_revision is null or p_expected_revision < 1 or
     p_expected_survey_url is null or pg_catalog.length(p_expected_survey_url)>256
  then
    raise exception 'invalid guarded issuance' using errcode='22023';
  end if;

  -- A fresh statement snapshot after the lock is required. Do not accept a
  -- transaction-level frozen snapshot from a different isolation contract.
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'unsupported isolation' using errcode='40001';
  end if;

  -- Same bigint key as the existing policy append/restore RPC. Concurrent
  -- issuers may share it, but cannot overlap an exclusive policy transition.
  -- Do not queue a write indefinitely while the administrator is saving.
  if not pg_catalog.pg_try_advisory_xact_lock_shared(11600001::bigint) then
    raise exception 'policy transition busy' using errcode='55P03';
  end if;

  select revision, config into latest_revision, cfg
    from public.beagu_link_policy_revisions_v1
    order by revision desc limit 1;

  if latest_revision is null or cfg is null or
     pg_catalog.jsonb_typeof(cfg) is distinct from 'object' or
     cfg->'schema' is distinct from '1'::jsonb or
     pg_catalog.jsonb_typeof(cfg->'routes') is distinct from 'object'
  then
    raise exception 'policy unavailable' using errcode='55000';
  end if;
  mode := cfg->>'mode';
  if mode is null or mode not in ('survey-open','home','survey-closed','individual')
     or coalesce(cfg->'routes'->>'survey','') not in ('home','survey','game')
  then
    raise exception 'policy unavailable' using errcode='55000';
  end if;

  if latest_revision is distinct from p_expected_revision then
    return pg_catalog.jsonb_build_object('decision','policy_changed');
  end if;
  if not (mode='survey-open' or
          (mode='individual' and cfg->'routes'->>'survey'='survey')) or
     cfg->>'surveyUrl' is distinct from p_expected_survey_url
  then
    return pg_catalog.jsonb_build_object('decision','inactive');
  end if;

  -- Never create a claim, profile or short code before the policy checks.
  -- These calls are in this same transaction, including their existing
  -- visitor/profile locks. No exception is swallowed: any failure rolls back.
  bound := public.beagu_issue_challenge_identity_bound(
    p_visitor,p_device_hash,p_identity_code);
  if bound->>'identity_code' is distinct from p_identity_code then
    raise exception 'ownership verification failed' using errcode='28000';
  end if;
  enrollment := public.beagu_referral_enroll(
    p_visitor,p_identity_code,p_referral_hash);
  if enrollment is null or pg_catalog.jsonb_typeof(enrollment) is distinct from 'object' then
    raise exception 'enrollment unavailable' using errcode='55000';
  end if;
  short_code := public.beagu_referral_short_issue(p_referral_hash);
  if short_code is null or short_code !~ '^[A-Za-z0-9_-]{8}$' then
    raise exception 'short code unavailable' using errcode='55000';
  end if;

  return pg_catalog.jsonb_build_object(
    'decision','issued','shortCode',short_code,
    'level',enrollment->'level','validReferrals',enrollment->'validReferrals',
    'revision',latest_revision);
end;
$$;
revoke all on function public.beagu_referral_issue_guarded_v1(uuid,text,text,text,bigint,text)
  from public,anon,authenticated;
grant execute on function public.beagu_referral_issue_guarded_v1(uuid,text,text,text,bigint,text)
  to service_role;
commit;
