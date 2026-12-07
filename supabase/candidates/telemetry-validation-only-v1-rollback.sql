-- Recovery only: exact operational definitions captured 2026-12-07 before telemetry validation-only change.
-- Execute only to roll back this candidate. Existing browser/source quotas are restored.
begin;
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

CREATE OR REPLACE FUNCTION public.beagu_telemetry_guard_v2(p_source_hash text, p_visitor uuid, p_action text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_min integer;
  v_hour integer;
  v_limit_min integer;
  v_limit_hour integer;
  v_5m bigint;
  v_1h bigint;
  v_now timestamptz:=now();
begin
  if p_source_hash !~ '^[0-9a-f]{64}$' or p_action not in ('visit','ping')
     or p_visitor is null or
     p_visitor::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception 'INVALID_TELEMETRY' using errcode='22023';
  end if;
  insert into beagu_private.beagu_telemetry_source_windows_v2
    (source_hash,action,window_kind,window_start,hits)
  values(p_source_hash,p_action,'minute',pg_catalog.date_trunc('minute',v_now),1)
  on conflict(source_hash,action,window_kind,window_start)
    do update set hits=beagu_private.beagu_telemetry_source_windows_v2.hits+1
  returning hits into v_min;

  insert into beagu_private.beagu_telemetry_source_windows_v2
    (source_hash,action,window_kind,window_start,hits)
  values(p_source_hash,p_action,'hour',pg_catalog.date_trunc('hour',v_now),1)
  on conflict(source_hash,action,window_kind,window_start)
    do update set hits=beagu_private.beagu_telemetry_source_windows_v2.hits+1
  returning hits into v_hour;

  v_limit_min:=case when p_action='visit' then 240 else 500 end;
  v_limit_hour:=case when p_action='visit' then 2000 else 6000 end;
  if v_min>v_limit_min or v_hour>v_limit_hour then
    perform beagu_private.beagu_note_telemetry_guard_v2(p_action,'source_limit');
    return false;
  end if;

  insert into beagu_private.beagu_telemetry_source_visitors_v2
    (source_hash,visitor_id,first_seen_at,last_seen_at)
  values(p_source_hash,p_visitor,v_now,v_now)
  on conflict(source_hash,visitor_id)
    do update set last_seen_at=excluded.last_seen_at;

  select count(*) filter (where first_seen_at>=v_now-interval '5 minutes'),
         count(*) filter (where first_seen_at>=v_now-interval '1 hour')
    into v_5m,v_1h
    from beagu_private.beagu_telemetry_source_visitors_v2
   where source_hash=p_source_hash and first_seen_at>=v_now-interval '1 hour';
  if v_5m>100 or v_1h>400 then
    perform beagu_private.beagu_note_telemetry_guard_v2(p_action,'id_rotation');
    return false;
  end if;
  perform beagu_private.beagu_note_telemetry_guard_v2(p_action,'allowed');
  return true;
end;
$function$
;
revoke all on function public.beagu_telemetry_guard_v2(text,uuid,text) from public,anon,authenticated;
grant execute on function public.beagu_telemetry_guard_v2(text,uuid,text) to service_role;
revoke all on function public.beagu_record_visit(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.beagu_record_visit(uuid,uuid,text) to service_role;
commit;

