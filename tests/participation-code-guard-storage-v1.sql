-- DEV-0766 PostgreSQL review fixture; use only an isolated disposable DB
-- after installing docs/dev-0766/guard-storage-candidate.sql.
-- Nothing committed; role names anon/authenticated/service_role must exist.
begin;
do $$
declare
  c uuid := '76600000-0000-4000-8000-000000000001';
  v uuid := '76600000-0000-4000-8000-000000000002';
  d uuid := '76600000-0000-4000-8000-000000000003';
  s bytea := decode(repeat('ab',32),'hex');
  wrong bytea := decode(repeat('cd',32),'hex');
  r jsonb;
  i integer;
  id uuid;
begin
  if has_schema_privilege('anon','beagu_code_guard_v1','USAGE') or
     has_schema_privilege('authenticated','beagu_code_guard_v1','USAGE') or
     has_schema_privilege('service_role','beagu_code_guard_v1','USAGE') then raise exception 'schema grant leak'; end if;
  if has_function_privilege('anon','beagu_code_guard_v1.record_attempt(uuid,integer,uuid,bytea)','EXECUTE') or
     has_function_privilege('authenticated','beagu_code_guard_v1.revoke_binding(uuid,integer,text)','EXECUTE') then raise exception 'function grant leak'; end if;
  if has_table_privilege('anon','beagu_code_guard_v1.devices','SELECT') or
     has_table_privilege('authenticated','beagu_code_guard_v1.credentials','UPDATE') then raise exception 'table grant leak'; end if;
  insert into beagu_code_guard_v1.credentials(credential_id,visitor_id) values(c,v);
  r := beagu_code_guard_v1.record_attempt(c,1,d,s);
  if r->>'device' is distinct from 'candidate' or r->>'new24h' is distinct from '1' then raise exception 'first candidate %',r; end if;
  if beagu_code_guard_v1.check_binding(c,1,d,s) then raise exception 'candidate auto-promoted'; end if;
  r := beagu_code_guard_v1.record_attempt(c,1,d,s);
  if r->>'new24h' is distinct from '1' then raise exception 'retry double counted'; end if;
  r := beagu_code_guard_v1.record_attempt(c,1,d,wrong);
  if r->>'ok' is distinct from 'false' then raise exception 'secret mismatch allowed'; end if;
  r := beagu_code_guard_v1.record_attempt(c,2,d,s);
  if r->>'ok' is distinct from 'false' then raise exception 'wrong epoch allowed'; end if;
  r := beagu_code_guard_v1.record_attempt(c,1,d,decode('ab','hex'));
  if r->>'ok' is distinct from 'false' then raise exception 'invalid digest allowed'; end if;
  for i in 2..101 loop
    id := ('76600000-0000-4000-9000-' || lpad(i::text,12,'0'))::uuid;
    r := beagu_code_guard_v1.record_attempt(c,1,id,s);
    if i=6 and r->>'new24h' is distinct from '6' then raise exception '24h threshold %',r; end if;
    if i=10 and r->>'new7d' is distinct from '10' then raise exception '7d threshold %',r; end if;
    if i=101 and (r->>'new7d' is distinct from '100' or r->>'saturated' is distinct from 'true') then raise exception 'storage cap %',r; end if;
  end loop;
  if (select count(*) from beagu_code_guard_v1.devices where credential_id=c) <> 100 then raise exception 'row limit failed'; end if;
  -- Owner-only fixture emulates separate independently verified promotion.
  -- The candidate itself exposes no promotion function.
  update beagu_code_guard_v1.devices set state='trusted' where credential_id=c and device_id=d;
  if not beagu_code_guard_v1.check_binding(c,1,d,s) then raise exception 'trusted binding rejected'; end if;
  if beagu_code_guard_v1.check_binding(c,1,d,wrong) then raise exception 'wrong secret trusted'; end if;
  r := beagu_code_guard_v1.record_attempt(c,1,d,s);
  if r->>'device' is distinct from 'trusted' or r->>'registered' is distinct from '1' then raise exception 'trusted classification %',r; end if;
  if beagu_code_guard_v1.revoke_binding(c,1,'unverified') then raise exception 'invalid reason revoked'; end if;
  if not beagu_code_guard_v1.revoke_binding(c,1,'verified_leak') then raise exception 'valid revoke failed'; end if;
  if beagu_code_guard_v1.revoke_binding(c,1,'verified_leak') then raise exception 'replay accepted'; end if;
  if beagu_code_guard_v1.check_binding(c,1,d,s) or beagu_code_guard_v1.check_binding(c,2,d,s) then raise exception 'revoked binding usable'; end if;
  if (select count(*) from beagu_code_guard_v1.revocations where credential_id=c) <> 1 then raise exception 'audit duplication'; end if;
  r := beagu_code_guard_v1.record_attempt(c,1,d,s);
  if r->>'ok' is distinct from 'false' then raise exception 'revoked credential enrolled'; end if;
  insert into beagu_code_guard_v1.credentials(credential_id,visitor_id)
    values('76600000-0000-4000-8000-000000000004',v);
  if (select count(*) from beagu_code_guard_v1.credentials where visitor_id=v) <> 2 then raise exception 'visitor preservation failed'; end if;
  -- Separate replacement credential remains associated with the same visitor.
  c := '76600000-0000-4000-8000-000000000004';
  insert into beagu_code_guard_v1.devices(credential_id,device_id,secret_digest,first_seen,last_seen)
    values(c,d,s,clock_timestamp()-interval '31 days',clock_timestamp());
  r := beagu_code_guard_v1.record_attempt(c,1,d,wrong);
  if r->>'new24h' is distinct from '1' or r->>'device' is distinct from 'candidate' then raise exception 'expired candidate retention %',r; end if;
  if beagu_code_guard_v1.check_binding(c,1,d,wrong) then raise exception 'replacement candidate auto-trusted'; end if;
  update beagu_code_guard_v1.credentials set state='manual_hold' where credential_id=c;
  r := beagu_code_guard_v1.record_attempt(c,1,d,wrong);
  if r->>'ok' is distinct from 'false' then raise exception 'manual hold bypass'; end if;
  begin
    insert into beagu_code_guard_v1.credentials(credential_id,visitor_id)
      values('76600000-0000-4000-8000-000000000005',v);
    raise exception 'duplicate live credential allowed';
  exception when unique_violation then null;
  end;
  raise notice 'DEV-0766 storage fixture PASS';
end $$;
rollback;
