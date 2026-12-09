-- Mandatory prerequisite to enabling cohort Edge code. Existing pg_cron only.
-- Keep today and the preceding 29 KST dates; no raw identifiers.
-- The daily schedule leaves a buffer under the 31-day maximum. Confirm job health.
select cron.schedule(
  'beagu-referral-cohort-retention-v1','17 16 * * *',
  $job$delete from beagu_private.challenge_referral_cohorts_v1
    where cohort_day < (now() at time zone 'Asia/Seoul')::date-29$job$
);
