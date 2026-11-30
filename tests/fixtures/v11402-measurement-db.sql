\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create schema beagu_private;
create table public.beagu_admin_accounts(user_id uuid,enabled boolean);
create table beagu_private.visits(event_id uuid primary key,visitor_id uuid not null,page text not null,visited_at timestamptz not null default now(),visit_day date generated always as ((visited_at at time zone 'Asia/Seoul')::date) stored);
create table beagu_private.beagu_live_presence_v1(visitor_id uuid primary key,page text,last_seen_at timestamptz);
\i supabase/migrations/20261120_telemetry_visit_presence_guard.sql
\i supabase/migrations/20261120_telemetry_gateway_v2_cutover.sql
-- Stub scheduling solely in disposable DB, existing sample schema and RPC unchanged.
create schema cron;
create function cron.schedule(text,text,text) returns bigint language sql as $$ select 1::bigint $$;
\i supabase/migrations/20261120_admin_page_perf_v1.sql
\i supabase/candidates/v11402-measurement.sql
do $$
declare a uuid:='11111111-1111-4111-8111-111111111111'; b uuid:='22222222-2222-4222-8222-222222222222';
 e1 uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';e2 uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';e3 uuid:='cccccccc-cccc-4ccc-8ccc-cccccccccccc';e4 uuid:='dddddddd-dddd-4ddd-8ddd-dddddddddddd'; result jsonb;
begin
 if has_function_privilege('anon','public.beagu_record_visit_dimensions_v1(uuid,uuid,text,text,text,text,text,text)','EXECUTE') or has_function_privilege('authenticated','public.beagu_admin_measurement_v1(text)','EXECUTE') then raise exception 'PUBLIC ACCESS'; end if;
 if not has_function_privilege('service_role','public.beagu_admin_measurement_v1(text)','EXECUTE') then raise exception 'SERVICE DENIED';end if;
 perform public.beagu_record_visit(a,e1,'index');
 perform public.beagu_record_visit_dimensions_v1(a,e2,'index','chatgpt','referrer','mobile','ios','about');
 perform public.beagu_record_visit_dimensions_v1(a,e2,'index','claude','utm','desktop','windows','index');
 perform public.beagu_record_visit_dimensions_v1(a,e3,'search','internal','none','mobile','ios','search');
 perform public.beagu_record_visit_dimensions_v1(b,e4,'index','gemini','referrer','desktop','windows','index');
 if (select count(*) from beagu_private.visits)<>4 then raise exception 'DUPLICATE';end if;
 if (select measurement_source from beagu_private.visits where event_id=e2)<>'chatgpt' then raise exception 'RETRY MUTATED';end if;
 if (select measurement_device from beagu_private.visits where event_id=e1) is not null then raise exception 'HISTORY INFERRED';end if;
 if not public.beagu_perf_record_v2(a,'search','school_search',200,true,'mobile') then raise exception 'SAMPLE LOST';end if;
 if public.beagu_perf_record_v2(a,'search','school_search',200,true,'desktop') then raise exception 'SHARED RATE BYPASS';end if;
 result:=public.beagu_admin_measurement_v1('all');
 if (result->>'visits')::int<>3 or (result->>'visitors')::int<>2 or (result->>'ai_visitors')::int<>2 then raise exception 'AGGREGATE %',result;end if;
 if not exists(select 1 from jsonb_array_elements(result->'devices') d where d->>'device'='mobile' and (d->>'search_visitors')::int=1 and (d->>'visitors')::int=1) then raise exception 'DEVICE SEARCH';end if;
 if not exists(select 1 from jsonb_array_elements(result->'performance') p where p->>'device'='mobile' and (p->>'avg_ms')::int=200) then raise exception 'PERF';end if;
 if result::text like '%'||a::text||'%' then raise exception 'VISITOR LEAK';end if;
 begin perform public.beagu_admin_measurement_v1('bad');raise exception 'INVALID PERIOD ACCEPTED';exception when sqlstate '22023' then null;end;
end $$;
