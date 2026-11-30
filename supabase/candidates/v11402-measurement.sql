-- REVIEW CANDIDATE ONLY: never applied by CI to production.
begin;
alter table beagu_private.visits add column if not exists measurement_source text,
 add column if not exists measurement_channel text,
 add column if not exists measurement_device text,
 add column if not exists measurement_os text,
 add column if not exists measurement_page text;
alter table beagu_private.beagu_page_perf_samples_v1 add column if not exists device text;
-- existing visits are immutable apart from first measurement metadata in the same transaction.
create or replace function public.beagu_record_visit_dimensions_v1(
 p_visitor uuid,p_event uuid,p_page text,p_source text,p_channel text,p_device text,p_os text,p_entry_page text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if p_source is null or p_source not in ('chatgpt','gemini','claude','perplexity','copilot','direct','internal','other','unknown')
 or p_channel is null or p_channel not in ('referrer','utm','none')
 or p_device is null or p_device not in ('mobile','desktop','tablet','unknown')
 or p_os is null or p_os not in ('ios','android','windows','macos','linux','chromeos','unknown')
 or p_entry_page is null or p_entry_page not in ('index','search','search-lv1','search-lv2','school-report','statistics','result','survey','challenge','about','school-culture','teacher-transfer','work-environment','democratic-culture','research','methodology','faq','ai-guide','other')
 then raise exception 'INVALID_DIMENSIONS' using errcode='22023'; end if;
 -- Only a fresh accepted event may get metadata; old records and retries are not rewritten.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_visitor::text,873122::bigint));
 if exists(select 1 from beagu_private.visits where event_id=p_event) then
   return public.beagu_record_visit(p_visitor,p_event,p_page);
 end if;
 result:=public.beagu_record_visit(p_visitor,p_event,p_page);
 update beagu_private.visits set measurement_source=p_source,measurement_channel=p_channel,measurement_device=p_device,measurement_os=p_os,measurement_page=p_entry_page
 where event_id=p_event and visitor_id=p_visitor and measurement_device is null;
 return result;
end $$;
revoke all on function public.beagu_record_visit_dimensions_v1(uuid,uuid,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.beagu_record_visit_dimensions_v1(uuid,uuid,text,text,text,text,text,text) to service_role;
create or replace function public.beagu_perf_record_v2(
 p_visitor uuid,p_page text,p_operation text,p_duration_ms integer,p_ok boolean,p_device text
) returns boolean
language plpgsql security definer set search_path = ''
as $function$
declare v_accepted boolean:=false;
begin
 if p_visitor is null or substring(p_visitor::text from 15 for 1)<>'4'
    or p_page not in ('index','search','search-lv1','statistics',
       'school-report','result','challenge','volleyball','teacher-run')
    or p_operation not in ('navigation','school_search','school_selection','compare_directory')
    or p_duration_ms is null or p_duration_ms < 1 or p_duration_ms > 120000
    or p_ok is null or p_device is null or p_device not in ('mobile','desktop','tablet','unknown') then return false; end if;
 if (p_operation='school_selection' and p_page not in ('volleyball','teacher-run'))
    or (p_operation='compare_directory' and p_page<>'statistics')
    or (p_operation='school_search' and p_page not in
       ('search','search-lv1','volleyball','teacher-run')) then return false; end if;
 if exists(select 1 from public.beagu_admin_accounts a
           where a.user_id=auth.uid() and a.enabled=true) then return false; end if;
 insert into beagu_private.beagu_page_perf_rate_v1(visitor_id,page,operation,last_sample_at)
 values(p_visitor,p_page,p_operation,now())
 on conflict(visitor_id,page,operation) do update
  set last_sample_at=excluded.last_sample_at
  where beagu_private.beagu_page_perf_rate_v1.last_sample_at
    < now()-interval '20 seconds'
 returning true into v_accepted;
 if v_accepted is not true then return false; end if;
 insert into beagu_private.beagu_page_perf_samples_v1(page,operation,duration_ms,succeeded,device)
 values(p_page,p_operation,p_duration_ms,p_ok,p_device);
 return true;
end
$function$;
revoke all on function public.beagu_perf_record_v2(uuid,text,text,integer,boolean,text)
 from public,anon,authenticated;
grant execute on function public.beagu_perf_record_v2(uuid,text,text,integer,boolean,text)
 to anon,authenticated,service_role;


create or replace function public.beagu_admin_measurement_v1(p_period text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_start timestamptz; v_perf_start timestamptz; result jsonb;
begin
 if p_period is null or p_period not in ('today','7d','30d','all') then raise exception 'INVALID_PERIOD' using errcode='22023';end if;
 v_start:=case p_period when 'today' then ((now() at time zone 'Asia/Seoul')::date::timestamp at time zone 'Asia/Seoul') when '7d' then now()-interval '7 days' when '30d' then now()-interval '30 days' else '-infinity'::timestamptz end;
 v_perf_start:=greatest(v_start,now()-interval '30 days');
 with measured as materialized(select visitor_id,visited_at,measurement_source as source,measurement_device as device,measurement_os as os,measurement_page as page from beagu_private.visits where visited_at>=v_start and measurement_device is not null),
 ai as materialized(select * from measured where source in ('chatgpt','gemini','claude','perplexity','copilot')),
 dev as (select device,count(*) visits,count(distinct visitor_id) visitors,count(distinct visitor_id) filter(where page in ('search','search-lv1','search-lv2')) search_visitors from measured group by device),
 os_rows as (select os,count(*) visits,count(distinct visitor_id) visitors from measured group by os),
 ai_dev as (select source,device,count(*) visits,count(distinct visitor_id) visitors from ai group by source,device),
 ai_src as (select source,count(*) visits,count(distinct visitor_id) visitors from ai group by source),
 pages as (select page,count(*) visits from ai group by page order by visits desc,page limit 10),
 trend as (select (visited_at at time zone 'Asia/Seoul')::date as day,count(*) visits from ai group by 1 order by day desc limit 366),
 perf_rows as (select device,operation,count(*) samples,count(*) filter(where not succeeded) failures,round(avg(duration_ms) filter(where succeeded))::integer avg_ms from beagu_private.beagu_page_perf_samples_v1 where recorded_at>=v_perf_start and device is not null group by device,operation)
 select jsonb_build_object('visits',(select count(*) from measured),'visitors',(select count(distinct visitor_id) from measured),'ai_visitors',(select count(distinct visitor_id) from ai),
 'devices',coalesce((select jsonb_agg(to_jsonb(d) order by d.visits desc,d.device) from dev d),'[]'::jsonb),
 'os',coalesce((select jsonb_agg(to_jsonb(o) order by o.visits desc,o.os) from os_rows o),'[]'::jsonb),
 'ai_sources',coalesce((select jsonb_agg(to_jsonb(s)||jsonb_build_object('devices',coalesce((select jsonb_agg(to_jsonb(ad)-'source' order by ad.visits desc,ad.device) from ai_dev ad where ad.source=s.source),'[]'::jsonb)) order by s.visits desc,s.source) from ai_src s),'[]'::jsonb),
 'pages',coalesce((select jsonb_agg(to_jsonb(p) order by p.visits desc,p.page) from pages p),'[]'::jsonb),
 'trend',coalesce((select jsonb_agg(to_jsonb(t) order by t.day) from trend t),'[]'::jsonb),
 'performance',coalesce((select jsonb_agg(to_jsonb(p) order by p.device,p.operation) from perf_rows p),'[]'::jsonb),
 'as_of',now(),'period',p_period,'performance_max_days',30) into result;
 return result;
end $$;
revoke all on function public.beagu_admin_measurement_v1(text) from public,anon,authenticated;
grant execute on function public.beagu_admin_measurement_v1(text) to service_role;
commit;
