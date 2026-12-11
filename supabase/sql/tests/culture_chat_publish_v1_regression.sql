-- Run ONLY in an isolated staging DB with the existing culture board and candidate installed.
-- The test uses fictional content and always rolls back on success. Never use production.
begin;
do $test$
declare draft jsonb; pub jsonb; again jsonb; d text;
begin
 if exists(select 1 from public.beagu_culture_reports_v1 where issue in (999998,999999)) then
   raise exception 'fixture IDs occupied'; end if;
 if has_function_privilege('anon','public.beagu_culture_chat_stage_v1(integer,text,text,text,text,text)','EXECUTE')
 or has_function_privilege('authenticated','public.beagu_culture_chat_publish_v1(integer,integer,text,text)','EXECUTE')
 or has_function_privilege('service_role','public.beagu_culture_chat_publish_v1(integer,integer,text,text)','EXECUTE') then
   raise exception 'unexpected writer grant'; end if;
 draft:=public.beagu_culture_chat_stage_v1(999999,'가상 검증 제목','가상 본문','가상 출처','실제 자료 아님','fixture-v1');
 d:=draft->>'digest';
 if draft->>'status'<>'draft' or exists(select 1 from public.beagu_culture_reports_v1 where issue=999999 and status='published') then raise exception 'draft leak'; end if;
 again:=public.beagu_culture_chat_stage_v1(999999,'가상 검증 제목','가상 본문','가상 출처','실제 자료 아님','fixture-v1');
 if again->>'reused'<>'true' then raise exception 'stage retry failed'; end if;
 begin
   perform public.beagu_culture_chat_publish_v1(999999,1,repeat('0',64),'fixture-v1');
   raise exception 'wrong digest accepted';
 exception when unique_violation then null; end;
 begin
   perform public.beagu_culture_chat_stage_v1(999999,'다른 글','가상 본문','가상 출처','실제 자료 아님','fixture-v1');
   raise exception 'conflicting stage accepted';
 exception when unique_violation then null; end;
 pub:=public.beagu_culture_chat_publish_v1(999999,1,d,'fixture-v1');
 if pub->>'status'<>'published' or pub->>'revision'<>'2' then raise exception 'publish failed'; end if;
 again:=public.beagu_culture_chat_publish_v1(999999,1,d,'fixture-v1');
 if again->>'reused'<>'true' or again->>'published_at'<>pub->>'published_at' then raise exception 'publish retry failed'; end if;
 insert into public.beagu_culture_reports_v1(issue,title,body,source,limitations,status,revision,published_at,updated_at)
 values(999998,'기존 관리자 초안','가상 본문','가상 출처','실제 자료 아님','draft',1,null,now());
 begin
   perform public.beagu_culture_chat_stage_v1(999998,'기존 관리자 초안','가상 본문','가상 출처','실제 자료 아님','fixture-v1');
   raise exception 'unowned draft overwritten';
 exception when unique_violation then null; end;
end;
$test$;
rollback;
