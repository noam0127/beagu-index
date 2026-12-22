-- Inert rollback first. Preserve private receipts and audit history.
begin;
select pg_advisory_xact_lock(501,202649);
drop function public.beagu_q49_member_read(text,text,int);
drop function public.beagu_q49_owner(uuid,uuid,text,text);
-- Keep receipt history and private objects locked. No release records are deleted.
commit;
