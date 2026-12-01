\set ON_ERROR_STOP on
begin;
do $$ begin
 if not (select relrowsecurity from pg_class where oid='public.beagu_editorial_publications_v1'::regclass) then raise exception 'RLS missing'; end if;
 if has_table_privilege('anon','public.beagu_editorial_publications_v1','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','public.beagu_editorial_publications_v1','SELECT,INSERT,UPDATE,DELETE') then raise exception 'public grants'; end if;
 if not has_table_privilege('service_role','public.beagu_editorial_publications_v1','SELECT') then raise exception 'service role missing'; end if;
end $$;
set local role service_role;
insert into public.beagu_editorial_publications_v1(slug,audience,category,title,body,source,limitations,status,published_at) values ('pair','human','qa','human','body','source','limits','published',now()),('pair','agent','qa','agent','body','source','limits','published',now());
do $$ begin
 begin
 insert into public.beagu_editorial_publications_v1(slug,audience,category,title,body,source,limitations) values ('new','human','qa','title','body','source','limits'),('pair','human','qa','title','body','source','limits');
 raise exception 'duplicate accepted';
 exception when unique_violation then null; end;
 if exists(select 1 from public.beagu_editorial_publications_v1 where slug='new') then raise exception 'partial batch'; end if;
 update public.beagu_editorial_publications_v1 set status='deleted' where slug='pair' and audience='agent';
 if (select count(*) from public.beagu_editorial_publications_v1 where slug='pair' and status='published' and audience='human')<>1 then raise exception 'cross-audience change'; end if;
end $$;
reset role;
rollback;
select 'PASS: independent audience keys, RLS and atomic batch rollback' as result;
