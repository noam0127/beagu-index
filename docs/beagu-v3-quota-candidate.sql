-- DEV-0713 REVIEW ONLY. Not a migration. Do not execute on production.
-- Example policy: 60/min global, 6/min per session, 1000/day calls,
-- 1,000,000 micro-USD/day maximum reservation. NOT an approved paid plan.
-- Zero reserve is for deterministic rules only. Paid provider must reserve a
-- verified upper bound BEFORE any call, including input/output and retries.
-- The service-role transport is trusted; never expose it to the browser.
begin;
create schema beagu_v3_quota;
revoke all on schema beagu_v3_quota from public, anon, authenticated, service_role;
create table beagu_v3_quota.global_state (
 singleton boolean primary key default true check(singleton),
 minute_id bigint not null,
 day_id bigint not null,
 minute_calls integer not null check(minute_calls between 0 and 60),
 day_calls integer not null check(day_calls between 0 and 1000),
 day_reserved_micros bigint not null check(day_reserved_micros between 0 and 1000000)
);
insert into beagu_v3_quota.global_state values(true,0,0,0,0,0);
create table beagu_v3_quota.subject_state (
 subject text primary key check(subject ~ '^(anonymous_public|session_[a-f0-9]{64})$'),
 minute_calls integer not null check(minute_calls between 1 and 6)
);
revoke all on all tables in schema beagu_v3_quota from public, anon, authenticated, service_role;
create function public.beagu_v3_reserve_quota(p_subject text,p_reserve_micros bigint)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog
set lock_timeout = '500ms'
as $$
declare
 s beagu_v3_quota.global_state%rowtype;
 seconds_now numeric;
 m bigint;
 d bigint;
 subject_calls integer;
begin
 if p_subject is null or p_subject !~ '^(anonymous_public|session_[a-f0-9]{64})$'
    or p_reserve_micros is null or p_reserve_micros < 0 or p_reserve_micros > 1000000 then
   raise exception 'invalid quota reservation';
 end if;
 -- All writes, including minute rollover, serialize through this one lock.
 -- Database clock is sampled after acquiring it, not before waiting.
 select * into strict s from beagu_v3_quota.global_state where singleton for update;
 seconds_now := extract(epoch from clock_timestamp());
 m := floor(seconds_now / 60)::bigint;
 d := floor(seconds_now / 86400)::bigint;
 if m < s.minute_id or d < s.day_id then return false; end if;
 if m > s.minute_id then
   s.minute_id := m; s.minute_calls := 0;
   delete from beagu_v3_quota.subject_state;
 end if;
 if d > s.day_id then
   s.day_id := d; s.day_calls := 0; s.day_reserved_micros := 0;
 end if;
 select minute_calls into subject_calls from beagu_v3_quota.subject_state where subject=p_subject;
 subject_calls := coalesce(subject_calls,0);
 if s.minute_calls >= 60 or s.day_calls >= 1000 or subject_calls >= 6
    or s.day_reserved_micros + p_reserve_micros > 1000000 then
   -- Persist rollover even on denial so stale subject counters are not revived.
   update beagu_v3_quota.global_state set minute_id=s.minute_id,day_id=s.day_id,
     minute_calls=s.minute_calls,day_calls=s.day_calls,day_reserved_micros=s.day_reserved_micros where singleton;
   return false;
 end if;
 insert into beagu_v3_quota.subject_state(subject,minute_calls) values(p_subject,1)
 on conflict(subject) do update set minute_calls=subject_state.minute_calls+1;
 update beagu_v3_quota.global_state set minute_id=s.minute_id,day_id=s.day_id,
   minute_calls=s.minute_calls+1,day_calls=s.day_calls+1,
   day_reserved_micros=s.day_reserved_micros+p_reserve_micros where singleton;
 return true;
end;
$$;
revoke all on function public.beagu_v3_reserve_quota(text,bigint) from public, anon, authenticated, service_role;
grant execute on function public.beagu_v3_reserve_quota(text,bigint) to service_role;
commit;
-- REVIEW: verify owner/role isolation, transaction and 500-session behavior on a
-- disposable database; no refund after uncertain outcome, no automatic retry.
-- Subject rows persist until next minute's call (at most 60); review retention
-- and scheduled cleanup before approval. Session reissue and anonymous shared
-- bucket remain limitations. UTC fixed windows allow boundary bursts.
