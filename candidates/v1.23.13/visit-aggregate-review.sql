-- REVIEW ONLY. Not a migration; do not execute against production.
CREATE OR REPLACE FUNCTION public.beagu_record_visit(p_visitor uuid, p_event uuid, p_page text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  d date := (now() at time zone 'Asia/Seoul')::date;
  result jsonb;
  normalized_page text;
  v_throttled boolean := false;
begin
  normalized_page := case
    when p_page in ('index','search','result','survey','challenge') then p_page
    when p_page in ('search-lv1','search-lv2','school-report','statistics') then 'search'
    else null end;
  -- Browsers create RFC4122 UUID v4 values via crypto.randomUUID().
  if p_visitor is null or p_event is null or normalized_page is null
     or p_visitor::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
     or p_event::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception 'Invalid visit' using errcode = '22023';
  end if;

  -- Serialize calls for the *same* browser UUID only. This makes the
  -- 30/minute and 120/hour checks atomic without locking other browsers.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_visitor::text, 873122::bigint)
  );

  -- Stable event UUID makes retries idempotent. Do not penalize retries.
  if not exists (
    select 1 from beagu_private.visits where event_id = p_event
  ) then
    if (select count(*) from beagu_private.visits
        where visitor_id = p_visitor
          and visited_at >= now() - interval '1 minute') >= 30
       or (select count(*) from beagu_private.visits
        where visitor_id = p_visitor
          and visited_at >= now() - interval '1 hour') >= 120 then
      v_throttled := true;
    else
      insert into beagu_private.visits(event_id,visitor_id,page)
        values (p_event,p_visitor,normalized_page)
        on conflict(event_id) do nothing;
      -- Existing BEFORE INSERT admin-exclusion trigger continues to run.
    end if;
  end if;
  -- One grouping per visitor instead of three distinct aggregates.
  select pg_catalog.jsonb_build_object(
    'today',count(*) filter(where seen_today),
    'month',count(*) filter(where seen_month),
    'total',count(*),'as_of',d,'rate_limited',v_throttled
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
$function$
;
