-- Execute after the isolated fixture and deployment candidate. Roll back test events.
begin;

do $assertions$
declare
  f regprocedure;
  invalid record;
  rejected boolean;
begin
  foreach f in array array[
    'public.beagu_telemetry_guard_v2(text,uuid,text)'::regprocedure,
    'public.beagu_record_visit(uuid,uuid,text)'::regprocedure
  ] loop
    if pg_catalog.has_function_privilege('anon',f,'EXECUTE')
       or pg_catalog.has_function_privilege('authenticated',f,'EXECUTE')
       or not pg_catalog.has_function_privilege('service_role',f,'EXECUTE') then
      raise exception 'gateway-only ACL changed for %',f;
    end if;
    if exists (
      select 1 from pg_catalog.pg_proc p,
        lateral pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a
      where p.oid=f and a.grantee=0 and a.privilege_type='EXECUTE'
    ) then raise exception 'PUBLIC can execute %',f; end if;
  end loop;
  if not exists (
    select 1 from pg_catalog.pg_proc
    where oid='public.beagu_telemetry_guard_v2(text,uuid,text)'::regprocedure
      and provolatile='i' and not prosecdef
  ) then raise exception 'guard must be immutable and security invoker'; end if;

  if public.beagu_telemetry_guard_v2(repeat('a',64),'20000000-0000-4000-8000-000000000001','visit') is not true
     or public.beagu_telemetry_guard_v2(repeat('b',64),'20000000-0000-4000-8000-000000000002','ping') is not true then
    raise exception 'valid telemetry was rejected';
  end if;
  for invalid in
    select * from (values
      (null::text,'20000000-0000-4000-8000-000000000001'::uuid,'visit'::text),
      ('short','20000000-0000-4000-8000-000000000001'::uuid,'visit'),
      (repeat('g',64),'20000000-0000-4000-8000-000000000001'::uuid,'visit'),
      (repeat('a',64),null::uuid,'visit'),
      (repeat('a',64),'20000000-0000-1000-8000-000000000001'::uuid,'visit'),
      (repeat('a',64),'20000000-0000-4000-7000-000000000001'::uuid,'visit'),
      (repeat('a',64),'20000000-0000-4000-8000-000000000001'::uuid,null::text),
      (repeat('a',64),'20000000-0000-4000-8000-000000000001'::uuid,'other')
    ) values_to_reject(source_hash,visitor,action)
  loop
    rejected:=false;
    begin
      perform public.beagu_telemetry_guard_v2(invalid.source_hash,invalid.visitor,invalid.action);
    exception when sqlstate '22023' then rejected:=true;
    end;
    if not rejected then raise exception 'invalid guard input accepted: %',invalid; end if;
  end loop;

  for invalid in
    select * from (values
      (null::uuid,'10000000-0000-4000-8000-000000000001'::uuid,'index'::text),
      ('20000000-0000-4000-8000-000000000001'::uuid,null::uuid,'index'),
      ('20000000-0000-4000-8000-000000000001'::uuid,'10000000-0000-4000-8000-000000000001'::uuid,null::text),
      ('20000000-0000-4000-8000-000000000001'::uuid,'10000000-0000-4000-8000-000000000001'::uuid,'invalid-page'),
      ('20000000-0000-1000-8000-000000000001'::uuid,'10000000-0000-4000-8000-000000000001'::uuid,'index'),
      ('20000000-0000-4000-8000-000000000001'::uuid,'10000000-0000-1000-8000-000000000001'::uuid,'index')
    ) values_to_reject(visitor,event,page)
  loop
    rejected:=false;
    begin
      perform public.beagu_record_visit(invalid.visitor,invalid.event,invalid.page);
    exception when sqlstate '22023' then rejected:=true;
    end;
    if not rejected then raise exception 'invalid visit input accepted: %',invalid; end if;
  end loop;
  if exists(select 1 from beagu_private.visits) then
    raise exception 'invalid visits changed the ledger';
  end if;
end;
$assertions$;

-- A service caller can validate without access to any private guard tables.
set local role service_role;
select public.beagu_telemetry_guard_v2(repeat('c',64),'20000000-0000-4000-8000-000000000001','ping');
select public.beagu_record_visit('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','index');
reset role;
truncate beagu_private.visits;

-- Seed the retired minute and hour thresholds in one insert, not 121 RPC calls.
insert into beagu_private.visits(event_id,visitor_id,page,visited_at)
select ('10000000-0000-4000-8000-'||lpad(to_hex(n),12,'0'))::uuid,
  '20000000-0000-4000-8000-000000000001'::uuid,'index',now()-interval '10 seconds'
from generate_series(1,121) n;
insert into beagu_private.visits(event_id,visitor_id,page,visited_at) values
  ('10000000-0000-4000-8000-000000000201','20000000-0000-4000-8000-000000000002','index',
   (((now() at time zone 'Asia/Seoul')::date-1)::timestamp+interval '12 hours') at time zone 'Asia/Seoul'),
  ('10000000-0000-4000-8000-000000000202','20000000-0000-4000-8000-000000000003','index',
   (date_trunc('month',now() at time zone 'Asia/Seoul')-interval '12 hours') at time zone 'Asia/Seoul'),
  ('10000000-0000-4000-8000-000000000203','20000000-0000-4000-8000-000000000001','index',
   (date_trunc('month',now() at time zone 'Asia/Seoul')-interval '12 hours') at time zone 'Asia/Seoul'),
  ('10000000-0000-4000-8000-000000000204',null,'index',now());

do $assertions$
declare
  before_count bigint;
  actual jsonb;
  expected jsonb;
  d date:=(now() at time zone 'Asia/Seoul')::date;
  admin_id uuid:='a0000000-0000-4000-8000-000000000001';
begin
  select count(*) into before_count from beagu_private.visits;
  actual:=public.beagu_record_visit('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000301','school-report');
  if (select count(*) from beagu_private.visits)<>before_count+1
     or actual->'rate_limited'<>'false'::jsonb then
    raise exception 'the retired 30/minute or 120/hour quota still rejects a valid event';
  end if;
  if (select page from beagu_private.visits where event_id='10000000-0000-4000-8000-000000000301')<>'search' then
    raise exception 'page normalization changed';
  end if;
  select jsonb_build_object(
    'today',count(distinct visitor_id) filter(where visit_day=d),
    'month',count(distinct visitor_id) filter(where visit_day>=date_trunc('month',d::timestamp)::date),
    'total',count(distinct visitor_id),'as_of',d,'rate_limited',false
  ) into expected from beagu_private.visits;
  if actual is distinct from expected then
    raise exception 'exact visit totals changed: actual %, expected %',actual,expected;
  end if;
  actual:=public.beagu_record_visit('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000301','challenge');
  if (select count(*) from beagu_private.visits)<>before_count+1 or actual is distinct from expected then
    raise exception 'retry inserted a duplicate or changed the totals';
  end if;

  insert into public.beagu_admin_accounts(user_id,enabled) values(admin_id,true);
  perform set_config('request.jwt.claim.sub',admin_id::text,true);
  actual:=public.beagu_record_visit('20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000302','index');
  if exists(select 1 from beagu_private.visits where event_id='10000000-0000-4000-8000-000000000302')
     or actual is distinct from expected then
    raise exception 'administrator exclusion changed';
  end if;
  perform set_config('request.jwt.claim.sub','',true);

  perform public.beagu_record_visit_dimensions_v1(
    '20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000303',
    'search-lv2','chatgpt','referrer','mobile','ios','school-report');
  if not exists(select 1 from beagu_private.visits
    where event_id='10000000-0000-4000-8000-000000000303' and page='search'
      and measurement_source='chatgpt' and measurement_channel='referrer'
      and measurement_device='mobile' and measurement_os='ios'
      and measurement_page='school-report') then
    raise exception 'fresh dimensions metadata was not saved';
  end if;
  select count(*) into before_count from beagu_private.visits;
  perform public.beagu_record_visit_dimensions_v1(
    '20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000303',
    'index','direct','none','desktop','windows','index');
  if (select count(*) from beagu_private.visits)<>before_count
     or not exists(select 1 from beagu_private.visits
       where event_id='10000000-0000-4000-8000-000000000303' and page='search'
         and measurement_source='chatgpt' and measurement_channel='referrer'
         and measurement_device='mobile' and measurement_os='ios'
         and measurement_page='school-report') then
    raise exception 'a dimensions retry rewrote original metadata';
  end if;
  perform public.beagu_record_visit_dimensions_v1(
    '20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000301',
    'index','direct','none','desktop','windows','index');
  if exists(select 1 from beagu_private.visits
    where event_id='10000000-0000-4000-8000-000000000301'
      and measurement_device is not null) then
    raise exception 'an existing legacy event received replacement metadata';
  end if;
  if pg_get_functiondef('public.beagu_record_visit_dimensions_v1(uuid,uuid,text,text,text,text,text,text)'::regprocedure)
      is distinct from (select definition from public.telemetry_test_function_baseline) then
    raise exception 'the dimensions function was changed by the candidate';
  end if;

  if (select array_agg(marker) from beagu_private.beagu_telemetry_source_windows_v2)
       is distinct from array['preserve-window']::text[]
     or (select array_agg(marker) from beagu_private.beagu_telemetry_source_visitors_v2)
       is distinct from array['preserve-visitor']::text[]
     or (select array_agg(marker) from beagu_private.beagu_telemetry_guard_decisions_v2)
       is distinct from array['preserve-decision']::text[] then
    raise exception 'validation mutated retired guard history';
  end if;
end;
$assertions$;

rollback;
