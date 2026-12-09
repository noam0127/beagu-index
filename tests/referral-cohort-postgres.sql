-- Disposable PostgreSQL ONLY. Run from repository root with psql -v ON_ERROR_STOP=1 -f this file.
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end $$;
create schema beagu_private;
grant usage on schema beagu_private to service_role;
create table beagu_private.challenge_referral_profiles (
 campaign text not null,visitor_id uuid not null,referral_token_sha256 text not null,
 disabled boolean not null default false,short_code text,valid_referrals integer default 0,
 access_level integer default 1,issued_at timestamptz default now()
);
create table beagu_private.challenge_referral_events (
 referrer_visitor_id uuid,decision text,created_at timestamptz default now()
);
insert into beagu_private.challenge_referral_profiles(campaign,visitor_id,referral_token_sha256,short_code)
 values('2026','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',repeat('a',64),'TEST0001');
\i supabase/migrations/20261121093000_referral_funnel_private_v1.sql
\i supabase/candidates/referral-cohort-v1.sql
do $$ begin
  if has_function_privilege('anon','public.beagu_referral_cohort_record_v1(text,text,text,text,bigint,timestamptz)','execute')
  or has_function_privilege('authenticated','public.beagu_admin_referral_cohort_v1(text)','execute')
  or has_table_privilege('anon','beagu_private.challenge_referral_cohorts_v1','select')
  then raise exception 'cohort public access'; end if;
end $$;
-- Historical issuance fixture just before midnight KST; submit next day.
insert into beagu_private.challenge_referral_cohorts_v1
 (referral_token_sha256,cohort_sha256,cohort_day,first_expires_at,last_expires_at)
select repeat('a',64),repeat('d',64),d,
  ((d+time '23:59') at time zone 'Asia/Seoul')+interval '24 hours',
  ((d+time '23:59') at time zone 'Asia/Seoul')+interval '24 hours'
from (select (now() at time zone 'Asia/Seoul')::date-2 as d) x;
set role service_role;
do $$
declare
  ep bigint:=floor(extract(epoch from now()))::bigint+86400;
  old_ep bigint;
  old_sub timestamptz;
  r jsonb;
begin
  if not public.beagu_referral_cohort_record_v1(repeat('a',64),repeat('b',64),repeat('c',64),'proof',ep,null)
    then raise exception 'proof failed'; end if;
  perform public.beagu_referral_cohort_record_v1(repeat('a',64),repeat('b',64),repeat('c',64),'proof',ep,null);
  if not public.beagu_referral_cohort_record_v1(repeat('a',64),repeat('b',64),repeat('c',64),'handoff',ep,null)
    then raise exception 'handoff failed'; end if;
  if public.beagu_referral_cohort_record_v1(repeat('a',64),null,repeat('f',64),'submitted',ep,now())
    then raise exception 'unmatched numerator'; end if;
  if public.beagu_referral_cohort_record_v1(repeat('a',64),null,repeat('c',64),'submitted',ep,to_timestamp(ep+1))
    then raise exception 'expired numerator'; end if;
  if not public.beagu_referral_cohort_record_v1(repeat('a',64),null,repeat('c',64),'submitted',ep,now())
    then raise exception 'verified submit failed'; end if;
  perform public.beagu_referral_cohort_record_v1(repeat('a',64),null,repeat('c',64),'submitted',ep,now());
  select floor(extract(epoch from last_expires_at))::bigint,last_expires_at-interval '22 hours'
    into old_ep,old_sub from beagu_private.challenge_referral_cohorts_v1 where cohort_sha256=repeat('d',64);
  if not public.beagu_referral_cohort_record_v1(repeat('a',64),null,repeat('d',64),'submitted',old_ep,old_sub)
    then raise exception 'midnight submission failed'; end if;
  r:=public.beagu_admin_referral_cohort_v1('today');
  if (r->>'issued')::int<>1 or (r->>'submitted')::int<>1 or (r->>'handoffs')::int<>1
    then raise exception 'today dedup mismatch: %',r; end if;
  r:=public.beagu_admin_referral_cohort_v1('7d');
  if (r->>'issued')::int<>2 or (r->>'submitted')::int<>2 or (r->>'closed_submitted')::int<>1
    then raise exception 'cohort day mismatch: %',r; end if;
  raise notice 'PASS: cohort scope, ACL, retry dedup, missing/expired proof, midnight, closed-window totals';
end $$;
reset role;
