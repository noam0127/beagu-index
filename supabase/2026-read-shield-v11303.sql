-- v1.13.03 candidate only. Install and test before deploying the edge functions.
begin;
create table if not exists public.beagu_read_shield_v1 (
  bucket text primary key check(bucket ~ '^(public|protected|[a-f0-9]{64})$'),
  minute_epoch bigint not null,
  day_epoch bigint not null,
  minute_used integer not null check(minute_used >= 0),
  day_used integer not null check(day_used >= 0)
);
alter table public.beagu_read_shield_v1 enable row level security;
revoke all on public.beagu_read_shield_v1 from public, anon, authenticated;
grant select, insert, update, delete on public.beagu_read_shield_v1 to service_role;

-- One atomic counter per bucket; no client-supplied identity or IP is trusted.
create or replace function public.beagu_consume_read_budget_v1(p_subject text,p_cost integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  m bigint := floor(extract(epoch from clock_timestamp()) / 60);
  d bigint := m / 1440;
  b text;
  cap_min integer;
  cap_day integer;
  accepted boolean;
begin
  if p_subject is null or p_subject !~ '^(public|[a-f0-9]{64})$' or p_cost is null or p_cost not between 1 and 20 then
    return false;
  end if;
  -- Public requests share a pool; authenticated requests have a per-subject
  -- quota plus a separate global pool to limit session rotation.
  foreach b in array (case when p_subject='public' then array['public'] else array[p_subject,'protected'] end) loop
    cap_min := case when b='public' then 2400 when b='protected' then 3600 else 120 end;
    cap_day := case when b='public' then 100000 when b='protected' then 150000 else 1200 end;
    accepted := null;
    insert into public.beagu_read_shield_v1 as t(bucket,minute_epoch,day_epoch,minute_used,day_used)
      values(b,m,d,p_cost,p_cost)
    on conflict(bucket) do update set
      minute_epoch=excluded.minute_epoch, day_epoch=excluded.day_epoch,
      minute_used=case when t.minute_epoch=m then t.minute_used+p_cost else p_cost end,
      day_used=case when t.day_epoch=d then t.day_used+p_cost else p_cost end
    where (case when t.minute_epoch=m then t.minute_used else 0 end)+p_cost<=cap_min
      and (case when t.day_epoch=d then t.day_used else 0 end)+p_cost<=cap_day
    returning true into accepted;
    if accepted is distinct from true then return false; end if;
  end loop;
  return true;
end;
$$;
revoke all on function public.beagu_consume_read_budget_v1(text,integer) from public, anon, authenticated;
grant execute on function public.beagu_consume_read_budget_v1(text,integer) to service_role;
-- Maintenance after explicit approval: delete expired counters older than two UTC days.
-- No raw session, IP, school ID or survey answer is stored in the counter table.
commit;
