-- Execute only against disposable CI database after candidate SQL.
begin;
set local role service_role;
do $$
declare k text := repeat('a',64); i integer;
begin
  if not public.beagu_consume_read_budget_v1('public',20) then raise exception 'public read rejected'; end if;
  for i in 1..6 loop
    if not public.beagu_consume_read_budget_v1(k,20) then raise exception 'valid read rejected'; end if;
  end loop;
  if public.beagu_consume_read_budget_v1(k,1) then raise exception 'minute quota bypass'; end if;
  if not public.beagu_consume_read_budget_v1(repeat('b',64),5) then raise exception 'other user affected'; end if;
  if public.beagu_consume_read_budget_v1('forged',1) then raise exception 'invalid key accepted'; end if;
  if public.beagu_consume_read_budget_v1(k,21) then raise exception 'invalid cost accepted'; end if;
  update public.beagu_read_shield_v1 set day_used=1200,minute_used=0 where bucket=k;
  if public.beagu_consume_read_budget_v1(k,1) then raise exception 'daily quota bypass'; end if;
  update public.beagu_read_shield_v1 set day_epoch=day_epoch-1,minute_epoch=minute_epoch-1440 where bucket=k;
  if not public.beagu_consume_read_budget_v1(k,20) then raise exception 'window reset failed'; end if;
  if (select day_used from public.beagu_read_shield_v1 where bucket=k)<>20 then raise exception 'daily reset failed'; end if;
end $$;
reset role;
do $$ begin
 if has_function_privilege('anon','public.beagu_consume_read_budget_v1(text,integer)','EXECUTE') or has_function_privilege('authenticated','public.beagu_consume_read_budget_v1(text,integer)','EXECUTE') then raise exception 'public RPC grant'; end if;
 if has_table_privilege('anon','public.beagu_read_shield_v1','SELECT') or has_table_privilege('authenticated','public.beagu_read_shield_v1','SELECT') then raise exception 'public table grant'; end if;
end $$;
rollback;
