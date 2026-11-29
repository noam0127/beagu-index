-- Synthetic isolated PostgreSQL fixture; never connect to production.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema beagu_private;
create table public.beagu_admin_accounts(user_id uuid primary key,enabled boolean,role text);
insert into public.beagu_admin_accounts values ('00000000-0000-4000-8000-000000000001',true,'owner'),('00000000-0000-4000-8000-000000000002',true,'viewer');
grant select on public.beagu_admin_accounts to service_role;
create function public.beagu_admin_active_mfa_session(p_user uuid,p_session uuid) returns boolean language sql as $$ select p_session='00000000-0000-4000-8000-000000000003'::uuid $$;
revoke all on function public.beagu_admin_active_mfa_session(uuid,uuid) from public;
grant execute on function public.beagu_admin_active_mfa_session(uuid,uuid) to service_role;
\ir ../docs/2026-edited-edition-archive-candidate.sql
do $$
begin
 if has_table_privilege('anon','beagu_private.beagu_2026_edition_archive_v1','SELECT') or has_table_privilege('authenticated','beagu_private.beagu_2026_edition_archive_v1','SELECT') or has_table_privilege('service_role','beagu_private.beagu_2026_edition_archive_v1','UPDATE') or has_table_privilege('service_role','beagu_private.beagu_2026_edition_archive_v1','DELETE') then raise exception 'unexpected table privilege';end if;
 if has_function_privilege('authenticated','public.beagu_2026_edition_archive_stage_v1(uuid,uuid,text,text,jsonb,jsonb)','EXECUTE') then raise exception 'unexpected rpc privilege';end if;
end $$;
set role service_role;
do $$
declare h jsonb; d jsonb; m jsonb; a jsonb; b jsonb; hist jsonb;
 owner_id uuid:='00000000-0000-4000-8000-000000000001';session_id uuid:='00000000-0000-4000-8000-000000000003';
begin
 select jsonb_agg(case i when 0 then 'school_id' when 57 then 'Q31' else 'fixture' end order by i) into h from generate_series(0,78) i;
 select jsonb_agg(case i when 0 then 'TEST001' else null end order by i) into d from generate_series(0,78) i;
 m:=jsonb_build_object('status','STRUCTURAL_PASS_PRIVATE_ONLY','schools',1,'matched',1,'publicationAuthorized',false);
 a:=public.beagu_2026_edition_archive_stage_v1(owner_id,session_id,'abcdefghijklmnopqrst','최초',jsonb_build_array(h,d),m);
 b:=public.beagu_2026_edition_archive_stage_v1(owner_id,session_id,'abcdefghijklmnopqrst','최초 재시도',jsonb_build_array(h,d),m);
 if a->'created'<>'true'::jsonb or b->'created'<>'false'::jsonb or a->>'edition_sha256'<>b->>'edition_sha256' then raise exception 'idempotency';end if;
 d:=jsonb_set(d,'{0}','"TEST002"');
 b:=public.beagu_2026_edition_archive_stage_v1(owner_id,session_id,'abcdefghijklmnopqrst','2차',jsonb_build_array(h,d),m);
 if a->>'edition_sha256'=b->>'edition_sha256' then raise exception 'snapshot not independent';end if;
 hist:=public.beagu_2026_edition_archive_history_v1(owner_id,session_id,20,0);
 if jsonb_array_length(hist->'items')<>2 or hist->'items'->0 ? 'matrix' then raise exception 'history invalid';end if;
 begin
  perform public.beagu_2026_edition_archive_stage_v1('00000000-0000-4000-8000-000000000002',session_id,'abcdefghijklmnopqrst','viewer',jsonb_build_array(h,d),m);
  raise exception 'unexpected success';
 exception when others then if sqlerrm<>'owner MFA required' then raise;end if;end;
 begin
  perform public.beagu_2026_edition_archive_stage_v1(owner_id,session_id,'abcdefghijklmnopqrst','protected',jsonb_build_array(h,jsonb_set(d,'{57}','"secret"')),m);
  raise exception 'unexpected success';
 exception when others then if sqlerrm<>'invalid row' then raise;end if;end;
end $$;
reset role;
