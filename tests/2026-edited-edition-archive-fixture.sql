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

-- Verify restore changes only the candidate pointer and preserves current legacy restrictions.
create table beagu_private.beagu_2026_civic_publication_hold(school_id text primary key,active boolean);
insert into beagu_private.beagu_2026_civic_publication_hold values ('TEST001',true);
create table beagu_private.beagu_2026_percentile_v13_decisions(school_id text,access_level integer,decision text);
insert into beagu_private.beagu_2026_percentile_v13_decisions values ('TEST002',2,'REVOKE');
\ir ../docs/2026-edited-edition-restore-candidate.sql
do $$
begin
 if has_function_privilege('anon','public.beagu_2026_edition_select_private_v1(uuid,uuid,text,bigint)','EXECUTE') or has_function_privilege('authenticated','public.beagu_2026_edition_selection_status_v1(uuid,uuid)','EXECUTE') then raise exception 'restore leaked to public';end if;
 if has_table_privilege('authenticated','beagu_private.beagu_2026_edition_selection_v1','SELECT') or has_table_privilege('service_role','beagu_private.beagu_2026_edition_selection_log_v1','DELETE') then raise exception 'unexpected selection access';end if;
end $$;
set role service_role;
do $$
declare old_id text; new_id text; x jsonb; s jsonb;
 owner_id uuid:='00000000-0000-4000-8000-000000000001';session_id uuid:='00000000-0000-4000-8000-000000000003';
begin
 select edition_sha256 into old_id from beagu_private.beagu_2026_edition_archive_v1 where release_name='최초';
 select edition_sha256 into new_id from beagu_private.beagu_2026_edition_archive_v1 where release_name='2차';
 x:=public.beagu_2026_edition_selection_status_v1(owner_id,session_id);
 if x->>'revision'<>'0' or x->>'edition_sha256' is not null then raise exception 'unexpected initial selection';end if;
 x:=public.beagu_2026_edition_select_private_v1(owner_id,session_id,old_id,0);
 if x->>'revision'<>'1' or x->'publicationAuthorized'<>'false'::jsonb then raise exception 'initial select failed';end if;
 x:=public.beagu_2026_edition_select_private_v1(owner_id,session_id,new_id,1);
 if x->>'revision'<>'2' then raise exception 'next select failed';end if;
 begin
  perform public.beagu_2026_edition_select_private_v1(owner_id,session_id,old_id,1);
  raise exception 'unexpected success';
 exception when others then if sqlerrm<>'stale selection' then raise;end if;end;
 x:=public.beagu_2026_edition_select_private_v1(owner_id,session_id,old_id,2);
 if x->>'revision'<>'3' or x->>'edition_sha256'<>old_id then raise exception 'restore failed';end if;
 x:=public.beagu_2026_edition_select_private_v1(owner_id,session_id,old_id,3);
 if x->'changed'<>'false'::jsonb or x->>'revision'<>'3' then raise exception 'restore not idempotent';end if;
 begin
  perform public.beagu_2026_edition_select_private_v1(owner_id,session_id,repeat('0',64),3);
  raise exception 'unexpected success';
 exception when others then if sqlerrm<>'unknown edition' then raise;end if;end;
 begin
  perform public.beagu_2026_edition_select_private_v1('00000000-0000-4000-8000-000000000002',session_id,new_id,3);
  raise exception 'unexpected success';
 exception when others then if sqlerrm<>'owner MFA required' then raise;end if;end;
 s:=public.beagu_2026_edition_selection_status_v1(owner_id,session_id);
 if s->>'edition_sha256'<>old_id or s->>'revision'<>'3' then raise exception 'failure modified pointer';end if;
 if (select count(*) from beagu_private.beagu_2026_edition_archive_v1)<>2 or (select count(*) from beagu_private.beagu_2026_edition_selection_log_v1)<>3 then raise exception 'history not preserved';end if;
end $$;
reset role;
do $$
begin
 if not exists(select 1 from beagu_private.beagu_2026_civic_publication_hold where school_id='TEST001' and active) or not exists(select 1 from beagu_private.beagu_2026_percentile_v13_decisions where school_id='TEST002' and access_level=2 and decision='REVOKE') then raise exception 'legacy restrictions changed';end if;
end $$;
