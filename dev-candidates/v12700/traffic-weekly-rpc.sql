-- v1.27.00 isolated SQL candidate; NOT a migration. Do not execute in production.
-- Assumes a verified server-only activation timestamp and a full week of approved collection.
-- The Edge Function must remain policy_blocked until all gates pass.
-- No individual records or new identifiers are returned; no survey tables are accessed.
-- Requires review of service_role privileges to beagu_private.visits and deployed schema exposure.
begin;
create or replace function public.beagu_admin_traffic_v12700(p_approved_since timestamptz)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  v_end timestamptz := date_trunc('week', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  v_start timestamptz := v_end - interval '168 hours';
  v_rows jsonb;
begin
  if current_user <> 'service_role' then
    raise exception 'ACCESS_DENIED' using errcode = '42501';
  end if;
  if p_approved_since is null or p_approved_since > v_start then
    return jsonb_build_object('contract','aggregate_source_v12700','complete',false,'rows',null);
  end if;
  -- A completed week only; no arbitrary filter, cross-tabulation, or overlapping time range.
  with grouped as (
    select measurement_source as source, count(*) as visits, count(distinct visitor_id) as visitors
    from beagu_private.visits
    where visited_at >= v_start and visited_at < v_end
      and measurement_device is not null
      and measurement_source in ('google_forms','google_docs','google_search','naver_search','daum_search','bing_search','chatgpt','gemini','claude','perplexity','copilot','youtube','indischool','kakao','instagram','facebook','internal','other','unknown','direct')
    group by measurement_source
    having count(distinct visitor_id) >= 5
  )
  select coalesce(jsonb_agg(jsonb_build_object('source',source,'visits',visits,'visitors',visitors) order by visits desc,source),'[]'::jsonb)
    into v_rows from grouped;
  return jsonb_build_object('contract','aggregate_source_v12700','complete',true,
    'start',to_char(v_start at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'end',to_char(v_end at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'rows',v_rows);
end;
$fn$;
revoke all on function public.beagu_admin_traffic_v12700(timestamptz) from public, anon, authenticated;
grant execute on function public.beagu_admin_traffic_v12700(timestamptz) to service_role;
commit;
-- Deployment gate: validate exact runtime role, grants, performance, coverage and suppression;
-- do not expose an activation timestamp input to a public/client-facing request.
-- No backfill, no modification of existing record-visit RPC, no retention mutations.
