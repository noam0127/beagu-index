-- #612: isolated deployment candidate. Apply only via central review; no production DDL here.
-- Prerequisites: existing private referral funnel RPC, service_role schema USAGE,
-- and the separately reviewed retention job. No raw proof, response, UUID or IP is stored.
begin;
create table if not exists beagu_private.challenge_referral_cohorts_v1 (
  referral_token_sha256 text not null check (referral_token_sha256 ~ '^[0-9a-f]{64}$'),
  cohort_sha256 text not null check (cohort_sha256 ~ '^[0-9a-f]{64}$'),
  cohort_day date not null,
  first_expires_at timestamptz not null,
  last_expires_at timestamptz not null,
  handoff_at timestamptz,
  submitted_at timestamptz,
  submission_received_at timestamptz,
  primary key (referral_token_sha256,cohort_day,cohort_sha256),
  check (last_expires_at>=first_expires_at),
  check ((submitted_at is null)=(submission_received_at is null))
);
create index if not exists challenge_referral_cohorts_day_v1
  on beagu_private.challenge_referral_cohorts_v1(cohort_day);
alter table beagu_private.challenge_referral_cohorts_v1 enable row level security;
revoke all on beagu_private.challenge_referral_cohorts_v1 from public,anon,authenticated;
grant select,insert,update,delete on beagu_private.challenge_referral_cohorts_v1 to service_role;

create or replace function public.beagu_referral_cohort_record_v1(
  p_referral_hash text,p_browser_hash text,p_cohort_hash text,p_stage text,
  p_expires_epoch bigint,p_submitted_at timestamptz
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  v_now timestamptz:=now();
  v_today date:=(v_now at time zone 'Asia/Seoul')::date;
  v_exp timestamptz;
  v_issued timestamptz;
  v_day date;
begin
  if p_referral_hash is null or p_referral_hash !~ '^[0-9a-f]{64}$'
     or p_cohort_hash is null or p_cohort_hash !~ '^[0-9a-f]{64}$'
     or p_stage is null or p_stage not in ('proof','handoff','submitted')
     or p_expires_epoch is null
     or p_expires_epoch < extract(epoch from v_now-interval '30 days')
     or p_expires_epoch > extract(epoch from v_now+interval '24 hours 60 seconds') then
    return false;
  end if;
  v_exp:=to_timestamp(p_expires_epoch::double precision);
  v_issued:=v_exp-interval '24 hours';
  v_day:=(v_issued at time zone 'Asia/Seoul')::date;
  if v_day<v_today-29 or v_day>v_today then return false; end if;

  if p_stage in ('proof','handoff') then
    if p_browser_hash is null or p_browser_hash !~ '^[0-9a-f]{64}$'
       or p_submitted_at is not null or v_exp<v_now then return false; end if;
    if p_stage='proof' and v_issued<v_now-interval '10 minutes' then return false; end if;
    -- Preserve the existing enabled-referral check and per-day stage accounting.
    if public.beagu_referral_funnel_record_v1(p_referral_hash,p_browser_hash,p_stage) is distinct from true then
      return false;
    end if;
    if p_stage='proof' then
      insert into beagu_private.challenge_referral_cohorts_v1 as c
        (referral_token_sha256,cohort_sha256,cohort_day,first_expires_at,last_expires_at)
      values(p_referral_hash,p_cohort_hash,v_day,v_exp,v_exp)
      on conflict(referral_token_sha256,cohort_day,cohort_sha256) do update
        set first_expires_at=least(c.first_expires_at,excluded.first_expires_at),
            last_expires_at=greatest(c.last_expires_at,excluded.last_expires_at);
    else
      -- Handoff is only an attempted navigation, never a Forms page-load.
      update beagu_private.challenge_referral_cohorts_v1
        set handoff_at=coalesce(handoff_at,v_now)
        where referral_token_sha256=p_referral_hash and cohort_sha256=p_cohort_hash
          and cohort_day=v_day and v_exp between first_expires_at and last_expires_at;
    end if;
    return true;
  end if;

  -- Only the authenticated, HMAC-validated official ingest Edge function calls this.
  -- Missing issuance never creates a numerator, including pre-rollout proofs.
  if p_browser_hash is not null or p_submitted_at is null
     or p_submitted_at<v_issued-interval '5 minutes'
     or p_submitted_at>v_exp or p_submitted_at>v_now+interval '5 minutes' then return false; end if;
  update beagu_private.challenge_referral_cohorts_v1
    set submitted_at=least(coalesce(submitted_at,p_submitted_at),p_submitted_at),
        submission_received_at=coalesce(submission_received_at,v_now)
    where referral_token_sha256=p_referral_hash and cohort_sha256=p_cohort_hash
      and cohort_day=v_day and v_exp between first_expires_at and last_expires_at;
  return found;
end $$;
revoke all on function public.beagu_referral_cohort_record_v1(text,text,text,text,bigint,timestamptz)
  from public,anon,authenticated;
grant execute on function public.beagu_referral_cohort_record_v1(text,text,text,text,bigint,timestamptz)
  to service_role;

create or replace function public.beagu_admin_referral_cohort_v1(p_period text)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  v_today date:=(now() at time zone 'Asia/Seoul')::date;
  v_start date;
begin
  if p_period is null or p_period not in ('today','7d','30d','all') then
    raise exception 'invalid period' using errcode='22023';
  end if;
  v_start:=v_today-case p_period when 'today' then 0 when '7d' then 6 else 29 end;
  -- The denominator is all recorded issued cohorts, not the 200 displayed codes.
  -- A KST day is closed only after the entire day's 24-hour proof windows elapsed.
  -- Closure is not proof of healthy ingest; delayed reconciliation may change counts.
  return (
    with selected as (
      select * from beagu_private.challenge_referral_cohorts_v1
      where cohort_day between v_start and v_today
    ), daily as (
      select cohort_day,count(*) as issued,count(submitted_at) as submitted,
        count(handoff_at) as handoffs
      from selected group by cohort_day
    )
    select jsonb_build_object(
      'as_of',now(),'period',p_period,'since_day',v_start,'through_day',v_today,
      'first_retained_day',(select min(cohort_day) from beagu_private.challenge_referral_cohorts_v1),
      'latest_submission_received_at',(select max(submission_received_at) from beagu_private.challenge_referral_cohorts_v1),
      'legacy_proof',(select count(*) from beagu_private.challenge_referral_funnel_events
        where campaign='2026' and stage='proof' and day_kst between v_start and v_today),
      'issued',count(*),'submitted',count(submitted_at),'handoffs',count(handoff_at),
      'closed_issued',count(*) filter(where cohort_day<=v_today-2),
      'closed_submitted',count(submitted_at) filter(where cohort_day<=v_today-2),
      'daily',coalesce((select jsonb_agg(to_jsonb(d) order by d.cohort_day) from daily d),'[]'::jsonb)
    ) from selected
  );
end $$;
revoke all on function public.beagu_admin_referral_cohort_v1(text) from public,anon,authenticated;
grant execute on function public.beagu_admin_referral_cohort_v1(text) to service_role;
commit;
