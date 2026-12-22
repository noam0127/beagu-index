-- Optional companion for migration.sql. Prevent reuse of a previously registered receipt
-- in any later packet, even after retraction and regardless of ordering.
begin;
create function beagu_private.q49_once_per_receipt() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.step='PENDING' then
  perform pg_advisory_xact_lock(501,202649);
  if exists(select from beagu_private.q49_packet curr
      join beagu_private.q49_packet prev on prev.digest<>curr.digest and prev.receipts && curr.receipts
      join beagu_private.q49_event e on e.digest=prev.digest and e.step='PENDING'
      where curr.digest=new.digest) then raise exception 'REUSED_RECEIPT';end if;
 end if;
 return new;
end $$;
revoke all on function beagu_private.q49_once_per_receipt() from public,anon,authenticated,service_role;
create trigger q49_once_per_receipt before insert on beagu_private.q49_event
 for each row execute function beagu_private.q49_once_per_receipt();
commit;
