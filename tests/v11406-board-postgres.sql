\set ON_ERROR_STOP on
-- Execute only against disposable CI PostgreSQL.
do $$ begin
 if has_table_privilege('anon','public.beagu_culture_questions_v1','SELECT') or
    has_table_privilege('authenticated','public.beagu_culture_reports_v1','SELECT') or
    has_table_privilege('anon','public.beagu_culture_reports_v1','INSERT') or
    has_function_privilege('anon','public.beagu_culture_submit_question_v1(text)','EXECUTE') or
    has_function_privilege('authenticated','public.beagu_culture_submit_question_v1(text)','EXECUTE') then
   raise exception 'unexpected public access';
 end if;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('beagu_culture_reports_v1','beagu_culture_questions_v1') and c.relrowsecurity)<>2 then raise exception 'RLS missing';end if;
end $$;
set role service_role;
do $$ declare i integer; q uuid; begin
 if public.beagu_culture_submit_question_v1('short') then raise exception 'invalid length accepted';end if;
 for i in 1..20 loop
   if not public.beagu_culture_submit_question_v1('Synthetic isolated question '||i) then raise exception 'valid submission rejected';end if;
 end loop;
 if public.beagu_culture_submit_question_v1('Twenty-first synthetic question') then raise exception 'hourly cap not enforced';end if;
 select id into q from public.beagu_culture_questions_v1 limit 1;
 update public.beagu_culture_questions_v1 set raw_question=null,public_question='Curated public question',answer='Approved public answer',published_at=now(),status='published',revision=2 where id=q;
 if exists(select 1 from public.beagu_culture_questions_v1 where id=q and raw_question is not null) then raise exception 'raw retained';end if;
 begin
   update public.beagu_culture_questions_v1 set raw_question='Sensitive synthetic raw content' where id=q;
   raise exception 'invalid published raw permitted';
 exception when check_violation then null; end;
 update public.beagu_culture_questions_v1 set raw_question=null,public_question=null,answer=null,published_at=null,status='rejected',revision=3 where id=q;
 if exists(select 1 from public.beagu_culture_questions_v1 where id=q and (raw_question is not null or public_question is not null or answer is not null)) then raise exception 'rejection did not erase';end if;
 insert into public.beagu_culture_reports_v1(issue,title,body,source,limitations) values(1,'Synthetic title','Synthetic body','Synthetic source','Synthetic limitations');
 begin
   update public.beagu_culture_reports_v1 set status='published' where issue=1;
   raise exception 'publication without date allowed';
 exception when check_violation then null; end;
 update public.beagu_culture_reports_v1 set status='published',published_at=now(),revision=2 where issue=1 and revision=1;
 update public.beagu_culture_reports_v1 set status='deleted',revision=3 where issue=1 and revision=2;
 if exists(select 1 from public.beagu_culture_reports_v1 where issue=1 and status='published') then raise exception 'deleted report still published';end if;
end $$;
reset role;
select 'PASS: isolated RLS, service-role privileges, atomic admission cap, moderation constraints, report publication/deletion' as result;
