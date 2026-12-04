-- Execute only against disposable CI database after candidate SQL.
begin;
set local role service_role;
do $$
declare
  k text := repeat('a',64);
  k2 text := repeat('b',64);
  m bigint := floor(extract(epoch from clock_timestamp()) / 60);
  d bigint := m / 1440;
  i integer;
begin
  -- Isolated fixture only; the surrounding transaction rolls back.
  delete from public.beagu_read_shield_v1 where bucket in ('public','protected',k,k2);
  insert into public.beagu_read_shield_v1(bucket,minute_epoch,day_epoch,minute_used,day_used)
    values(k,m,d,120,1200);
  if not public.beagu_consume_read_budget_v1('public',20) then raise exception 'public read rejected'; end if;
  -- 100 reads x 20 = 2000: exceeds both retired personal quotas.
  for i in 1..100 loop
    if not public.beagu_consume_read_budget_v1(k,20) then raise exception 'personal quota still applied'; end if;
  end loop;
  if not public.beagu_consume_read_budget_v1(k2,5) then raise exception 'other user affected'; end if;
  if not exists(select 1 from public.beagu_read_shield_v1 where bucket=k and minute_used=120 and day_used=1200)
    or exists(select 1 from public.beagu_read_shield_v1 where bucket=k2) then
    raise exception 'personal counter changed or created';
  end if;
  if (select day_used from public.beagu_read_shield_v1 where bucket='protected')<>2005 then raise exception 'shared counter mismatch'; end if;
  if public.beagu_consume_read_budget_v1('forged',1) then raise exception 'invalid key accepted'; end if;
  if public.beagu_consume_read_budget_v1(k,21) then raise exception 'invalid cost accepted'; end if;
  update public.beagu_read_shield_v1 set day_used=150000,minute_used=0 where bucket='protected';
  if public.beagu_consume_read_budget_v1(k,1) then raise exception 'shared daily quota bypass'; end if;
  if not public.beagu_consume_read_budget_v1('public',1) then raise exception 'shared pools not isolated'; end if;
  update public.beagu_read_shield_v1 set day_epoch=day_epoch-1,minute_epoch=minute_epoch-1440 where bucket='protected';
  if not public.beagu_consume_read_budget_v1(k,20) then raise exception 'shared window reset failed'; end if;
  if (select day_used from public.beagu_read_shield_v1 where bucket='protected')<>20 then raise exception 'shared daily reset failed'; end if;
  update public.beagu_read_shield_v1 set minute_epoch=floor(extract(epoch from clock_timestamp()) / 60),minute_used=3600 where bucket='protected';
  -- Avoid a false failure if the real clock crosses a minute boundary.
  m := floor(extract(epoch from clock_timestamp()) / 60);
  if (select minute_epoch from public.beagu_read_shield_v1 where bucket='protected')=m then
    if public.beagu_consume_read_budget_v1(k,1) and floor(extract(epoch from clock_timestamp()) / 60)=m then
      raise exception 'shared minute quota bypass';
    end if;
  end if;
end $$;
reset role;
do $$ begin
 if has_function_privilege('anon','public.beagu_consume_read_budget_v1(text,integer)','EXECUTE') or has_function_privilege('authenticated','public.beagu_consume_read_budget_v1(text,integer)','EXECUTE') then raise exception 'public RPC grant'; end if;
 if has_table_privilege('anon','public.beagu_read_shield_v1','SELECT') or has_table_privilege('authenticated','public.beagu_read_shield_v1','SELECT') then raise exception 'public table grant'; end if;
end $$;
rollback;
