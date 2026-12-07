-- ISOLATED TEST DATABASE ONLY. No production reads or writes are required.
-- This fixture refuses to replace any pre-existing visits table.
do $fixture$
begin
  if pg_catalog.to_regclass('beagu_private.visits') is not null then
    raise exception 'telemetry fixture requires an empty, isolated database';
  end if;
  if not exists(select 1 from pg_catalog.pg_roles where rolname='anon') then
    create role anon nologin;
  end if;
  if not exists(select 1 from pg_catalog.pg_roles where rolname='authenticated') then
    create role authenticated nologin;
  end if;
  if not exists(select 1 from pg_catalog.pg_roles where rolname='service_role') then
    create role service_role nologin;
  end if;
end;
$fixture$;

create schema auth;
create schema beagu_private;
grant usage on schema public to anon,authenticated,service_role;
create function auth.uid() returns uuid
language sql stable set search_path = ''
as $$select nullif(pg_catalog.current_setting('request.jwt.claim.sub',true),'')::uuid$$;

create table public.beagu_admin_accounts(
  user_id uuid primary key,
  enabled boolean not null default true
);
create table beagu_private.visits(
  event_id uuid primary key,
  visitor_id uuid,
  page text not null,
  visited_at timestamptz not null default now(),
  visit_day date generated always as ((visited_at at time zone 'Asia/Seoul')::date) stored,
  measurement_source text,
  measurement_channel text,
  measurement_device text,
  measurement_os text,
  measurement_page text
);
create index on beagu_private.visits(visitor_id,visited_at desc);
alter table beagu_private.visits enable row level security;
revoke all on beagu_private.visits from public,anon,authenticated,service_role;

-- Exact deployed administrator-exclusion behavior.
create function beagu_private.beagu_skip_admin_telemetry()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if auth.uid() is not null and exists (
    select 1 from public.beagu_admin_accounts
    where user_id=auth.uid() and enabled=true
  ) then
    return null;
  end if;
  return new;
end;
$function$;
create trigger beagu_skip_admin_visit before insert on beagu_private.visits
for each row execute function beagu_private.beagu_skip_admin_telemetry();

-- The existing dimensions contract is deliberately not part of the candidate.
create function public.beagu_record_visit_dimensions_v1(
 p_visitor uuid,p_event uuid,p_page text,p_source text,p_channel text,p_device text,p_os text,p_entry_page text
) returns jsonb language plpgsql security definer set search_path='' as $function$
declare result jsonb;
begin
 if p_source is null or p_source not in ('chatgpt','gemini','claude','perplexity','copilot','direct','internal','other','unknown')
 or p_channel is null or p_channel not in ('referrer','utm','none')
 or p_device is null or p_device not in ('mobile','desktop','tablet','unknown')
 or p_os is null or p_os not in ('ios','android','windows','macos','linux','chromeos','unknown')
 or p_entry_page is null or p_entry_page not in ('index','search','search-lv1','search-lv2','school-report','statistics','result','survey','challenge','about','school-culture','teacher-transfer','work-environment','democratic-culture','research','methodology','faq','ai-guide','other')
 then raise exception 'INVALID_DIMENSIONS' using errcode='22023'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_visitor::text,873122::bigint));
 if exists(select 1 from beagu_private.visits where event_id=p_event) then
   return public.beagu_record_visit(p_visitor,p_event,p_page);
 end if;
 result:=public.beagu_record_visit(p_visitor,p_event,p_page);
 update beagu_private.visits set measurement_source=p_source,measurement_channel=p_channel,
   measurement_device=p_device,measurement_os=p_os,measurement_page=p_entry_page
 where event_id=p_event and visitor_id=p_visitor and measurement_device is null;
 return result;
end;
$function$;
revoke all on function public.beagu_record_visit_dimensions_v1(uuid,uuid,text,text,text,text,text,text)
  from public,anon,authenticated;
grant execute on function public.beagu_record_visit_dimensions_v1(uuid,uuid,text,text,text,text,text,text)
  to service_role;

create table public.telemetry_test_function_baseline as
select pg_catalog.pg_get_functiondef(
  'public.beagu_record_visit_dimensions_v1(uuid,uuid,text,text,text,text,text,text)'::regprocedure
) as definition;

-- Sentinel history: valid guard calls must not need or mutate these private tables.
create table beagu_private.beagu_telemetry_source_windows_v2(marker text primary key);
create table beagu_private.beagu_telemetry_source_visitors_v2(marker text primary key);
create table beagu_private.beagu_telemetry_guard_decisions_v2(marker text primary key);
insert into beagu_private.beagu_telemetry_source_windows_v2 values ('preserve-window');
insert into beagu_private.beagu_telemetry_source_visitors_v2 values ('preserve-visitor');
insert into beagu_private.beagu_telemetry_guard_decisions_v2 values ('preserve-decision');
