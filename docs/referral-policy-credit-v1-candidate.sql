-- DEV-0591 review-only candidate; NOT a migration. No installation here.
-- Requires approval and a disposable DB test before integrating or running.
-- Companion writer change: preserve all current validation, CAS and restore
-- behavior in beagu_link_policy_append_v1. Under its existing exclusive
-- bigint advisory transaction lock, read the last revision's changed_at,
-- capture clock_timestamp() AFTER lock acquisition and validation, immediately
-- before INSERT, and explicitly supply changed_at in the new row. Reject a
-- non-increasing timestamp rather than backdate a new revision or rewrite old
-- rows. Check exact live writer definition in the private deployment path.
-- The timestamp is the serialized policy decision boundary, not a measured
-- Forms closure or exact transaction commit timestamp. Existing timestamps
-- cannot be corrected retrospectively without independent evidence.
-- Keep the trusted ingest-secret, HMAC, proof-window and form quality checks
-- in Edge. Pass ONLY its authenticated Form submission timestamp to this RPC.
begin;
create or replace function public.beagu_referral_credit_guarded_v1(
  p_event_hash text, p_referral_hash text, p_respondent_hash text,
  p_respondent_uuid uuid, p_quality_attested boolean,
  p_quality_signals text[], p_submitted_at timestamptz
) returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $$
declare
  first_time timestamptz;
  first_revision bigint;
  latest_revision bigint;
  revision_count bigint;
  bad_history boolean;
  cfg jsonb;
  result jsonb;
begin
  if p_submitted_at is null or not pg_catalog.isfinite(p_submitted_at) or
     p_submitted_at < '2026-11-01 00:00:00+09'::timestamptz or
     p_event_hash is null or p_event_hash !~ '^[a-f0-9]{64}$' or
     p_referral_hash is null or p_referral_hash !~ '^[a-f0-9]{64}$' or
     p_respondent_hash is null or p_respondent_hash !~ '^[a-f0-9]{64}$' or
     p_respondent_uuid is null or p_quality_attested is null or
     p_quality_signals is null
  then raise exception 'invalid guarded credit' using errcode='22023'; end if;

  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'unsupported isolation' using errcode='40001';
  end if;
  if not pg_catalog.pg_try_advisory_xact_lock_shared(11600001::bigint) then
    raise exception 'policy transition busy' using errcode='55P03';
  end if;
  -- A future submitted_at can race a future policy change, even within the
  -- prior Edge clock tolerance. Retry, rather than permanently denying credit.
  if p_submitted_at > pg_catalog.clock_timestamp() then
    raise exception 'submission clock ahead' using errcode='40001';
  end if;

  -- Check integrity without returning ledger details. Existing ledgers are
  -- small; benchmark/bound this scan on the real candidate before deployment.
  with timeline as (
    select revision, changed_at, config,
      lag(changed_at) over (order by revision) as previous_time
    from public.beagu_link_policy_revisions_v1
  )
  select min(revision), max(revision), count(*), min(changed_at),
    coalesce(bool_or(
      changed_at is null or not pg_catalog.isfinite(changed_at) or
      (previous_time is not null and changed_at <= previous_time) or
      pg_catalog.jsonb_typeof(config) is distinct from 'object' or
      config->'schema' is distinct from '1'::jsonb or
      coalesce(config->>'mode','') not in ('survey-open','survey-closed','home','individual')
    ),true)
  into first_revision,latest_revision,revision_count,first_time,bad_history
  from timeline;
  if first_revision is distinct from 1 or latest_revision is distinct from revision_count
     or first_time is null or bad_history
  then raise exception 'policy history unavailable' using errcode='55000'; end if;

  select config into cfg
  from public.beagu_link_policy_revisions_v1
  where changed_at <= p_submitted_at
  order by revision desc limit 1;
  if not found then
    -- Preserve pre-ledger submissions only for a verified complete timeline.
    if p_submitted_at >= first_time then
      raise exception 'policy history unavailable' using errcode='55000';
    end if;
  elsif cfg->>'mode'='survey-closed' then
    -- No credit mutation; never revoke any pre-existing award due to closure.
    return pg_catalog.jsonb_build_object('credited',false,'decision','survey_closed_at_submission');
  end if;

  -- home/individual route decisions are not external Form closure.
  -- All existing quality, replay, self-referral and duplicate safeguards stay
  -- inside the original trusted gate. Do not swallow errors or log identifiers.
  result := public.beagu_referral_credit_quality_gate(
    p_event_hash,p_referral_hash,p_respondent_hash,p_respondent_uuid,
    p_quality_attested,p_quality_signals);
  if result is null or pg_catalog.jsonb_typeof(result) is distinct from 'object' then
    raise exception 'credit result unavailable' using errcode='55000';
  end if;
  return result;
end;
$$;
revoke all on function public.beagu_referral_credit_guarded_v1(text,text,text,uuid,boolean,text[],timestamptz)
  from public,anon,authenticated;
grant execute on function public.beagu_referral_credit_guarded_v1(text,text,text,uuid,boolean,text[],timestamptz)
  to service_role;
commit;
