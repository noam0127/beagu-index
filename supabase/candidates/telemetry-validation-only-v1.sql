-- Deployment candidate: remove retired telemetry quotas without changing visit totals.
-- The existing source/decision tables remain available as historical records.
-- New guard decisions are not written; the old hourly guard monitor will report
-- insufficient input while saved_visits_24h/latest_saved_visit remain meaningful.
begin;

create or replace function public.beagu_telemetry_guard_v2(
  p_source_hash text, p_visitor uuid, p_action text
) returns boolean
language plpgsql immutable security invoker set search_path = ''
as $function$
begin
  if p_source_hash is null or p_source_hash !~ '^[0-9a-f]{64}$'
     or p_action is null or p_action not in ('visit','ping')
     or p_visitor is null
     or p_visitor::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception 'INVALID_TELEMETRY' using errcode = '22023';
  end if;
  return true;
end;
$function$;

create or replace function public.beagu_record_visit(
  p_visitor uuid, p_event uuid, p_page text
) returns jsonb
language plpgsql volatile security definer set search_path = ''
as $function$
declare
  d date := (now() at time zone 'Asia/Seoul')::date;
  result jsonb;
  normalized_page text;
begin
  normalized_page := case
    when p_page in ('index','search','result','survey','challenge') then p_page
    when p_page in ('search-lv1','search-lv2','school-report','statistics') then 'search'
    else null end;
  if p_visitor is null or p_event is null or normalized_page is null
     or p_visitor::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
     or p_event::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception 'Invalid visit' using errcode = '22023';
  end if;

  -- Keep the existing visitor-scoped serialization used by the dimensions path.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_visitor::text, 873122::bigint)
  );
  if not exists (
    select 1 from beagu_private.visits where event_id = p_event
  ) then
    insert into beagu_private.visits(event_id,visitor_id,page)
      values (p_event,p_visitor,normalized_page)
      on conflict(event_id) do nothing;
    -- Existing BEFORE INSERT administrator exclusion still applies.
  end if;

  -- Preserve the live grouping and Seoul-day response contract exactly.
  select pg_catalog.jsonb_build_object(
    'today',count(*) filter(where seen_today),
    'month',count(*) filter(where seen_month),
    'total',count(*),'as_of',d,'rate_limited',false
  ) into result
  from (
    select visitor_id,
      bool_or(visit_day=d) as seen_today,
      bool_or(visit_day >= pg_catalog.date_trunc('month',d::timestamp)::date) as seen_month
    from beagu_private.visits
    where visitor_id is not null
    group by visitor_id
  ) grouped;
  return result;
end;
$function$;

-- Preserve the deployed gateway-only ACL, including the later public-RPC cutover.
revoke all on function public.beagu_telemetry_guard_v2(text,uuid,text)
  from public,anon,authenticated;
grant execute on function public.beagu_telemetry_guard_v2(text,uuid,text) to service_role;
revoke all on function public.beagu_record_visit(uuid,uuid,text)
  from public,anon,authenticated;
grant execute on function public.beagu_record_visit(uuid,uuid,text) to service_role;

commit;
