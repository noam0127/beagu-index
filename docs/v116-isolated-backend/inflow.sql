-- PROPOSAL ONLY; no migration or production execution.
-- Event UUID is one request identifier, never a user or device identifier.
begin;
create table public.beagu_link_inflow_events_v1 (
 event_id uuid primary key,
 source text not null check (source ~ '^(d(00[1-9]|0[1-5][0-9]|06[0-9])|game-volley|game-run|game-other|ext-run09|ext-run10|ext-game|other)$'),
 route text not null check (route in ('home','survey','game','game-end','archive','legacy')),
 destination text not null check (destination in ('home','survey','game')),
 clicked_at timestamptz not null default now()
);
create index beagu_link_inflow_events_v1_time on public.beagu_link_inflow_events_v1(clicked_at);
alter table public.beagu_link_inflow_events_v1 enable row level security;
revoke all on public.beagu_link_inflow_events_v1 from public,anon,authenticated,service_role;
grant select,insert on public.beagu_link_inflow_events_v1 to service_role;
-- A bounded global acceptance ceiling, not a person-based rate limit.
-- Serialize acceptance within each minute to prevent concurrent overrun.
create function public.beagu_link_inflow_record_v1(p_event uuid,p_source text,p_route text,p_destination text)
returns text language plpgsql security invoker set search_path=pg_catalog,public as $$
declare n int; inserted int; accepted_at timestamptz; minute_start timestamptz;
begin
 perform pg_advisory_xact_lock(11600008);
 accepted_at:=clock_timestamp(); minute_start:=date_trunc('minute',accepted_at);
 if exists(select 1 from public.beagu_link_inflow_events_v1 where event_id=p_event) then return 'duplicate'; end if;
 select count(*) into n from public.beagu_link_inflow_events_v1 where clicked_at>=minute_start;
 if n>=300 then return 'limited'; end if;
 insert into public.beagu_link_inflow_events_v1(event_id,source,route,destination,clicked_at)
 values(p_event,p_source,p_route,p_destination,accepted_at) on conflict(event_id) do nothing;
 get diagnostics inserted=row_count;
 return case when inserted=1 then 'accepted' else 'duplicate' end;
end; $$;
create function public.beagu_link_inflow_admin_v1(p_period text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare since timestamptz; local_day timestamp:=date_trunc('day',now() at time zone 'Asia/Seoul');
begin
 if p_period not in ('today','7d','30d','90d') or p_period is null then raise exception 'invalid period'; end if;
 since:=(local_day - case p_period when 'today' then interval '0 days' when '7d' then interval '6 days' when '30d' then interval '29 days' else interval '89 days' end) at time zone 'Asia/Seoul';
 return jsonb_build_object('period',p_period,'rows',coalesce((select jsonb_agg(to_jsonb(t) order by t.source) from (
 select source,count(*) as clicks,count(*) filter(where destination='survey') as survey_connections
 from public.beagu_link_inflow_events_v1 where clicked_at>=since group by source
 )t),'[]'::jsonb),'survey_submissions',null,'submission_status','not_attributed');
end; $$;
revoke all on function public.beagu_link_inflow_record_v1(uuid,text,text,text),public.beagu_link_inflow_admin_v1(text) from public,anon,authenticated,service_role;
grant execute on function public.beagu_link_inflow_record_v1(uuid,text,text,text),public.beagu_link_inflow_admin_v1(text) to service_role;
commit;
-- Owner directive: preserve cumulative inflow events indefinitely; no deletion grant, no retention job.
-- The 90-day report remains a query window, not a deletion policy.
-- Global ingress protection and platform log privacy still require separate proof before activation.
