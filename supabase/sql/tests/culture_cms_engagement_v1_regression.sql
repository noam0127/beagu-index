-- Run ONLY in isolated staging with fixtures; install candidates before use.
-- This test must be rolled back; never run against production.
begin;
insert into public.beagu_culture_reports_v1(issue,title,body,source,limitations,status,revision,published_at) values
 (999998,'fixture','fixture','fixture','fixture','draft',1,null),
 (999999,'fixture','fixture','fixture','fixture','published',1,now()),
 (1000,'fixture','fixture','fixture','fixture','published',1,now());
do $test$ begin
 if has_function_privilege('anon','public.beagu_culture_cms_engage_v1(integer,text,text)','EXECUTE')
 or has_function_privilege('authenticated','public.beagu_culture_cms_counts_v1(integer[],text)','EXECUTE') then raise exception 'public grant';end if;
end $test$;
set local role service_role;
do $test$ declare j jsonb; h text:=repeat('a',64); begin
 j:=public.beagu_culture_cms_counts_v1(array[1000,999999],h);
 if j->'r1000'->>'views'<>'0' or j->'r999999'->>'hearts'<>'0' then raise exception 'zero counts wrong';end if;
 begin perform public.beagu_culture_cms_counts_v1(array[999998,999999],h);raise exception 'draft exposed';exception when invalid_parameter_value then null;end;
 begin perform public.beagu_culture_cms_engage_v1(999998,h,'view');raise exception 'draft accepted';exception when invalid_parameter_value then null;end;
 begin perform public.beagu_culture_cms_engage_v1(999997,h,'view');raise exception 'missing accepted';exception when invalid_parameter_value then null;end;
 begin perform public.beagu_culture_cms_engage_v1(30,h,'view');raise exception 'legacy accepted';exception when invalid_parameter_value then null;end;
 j:=public.beagu_culture_cms_engage_v1(1000,h,'view'); if j->>'views'<>'1' then raise exception 'view wrong';end if;
 j:=public.beagu_culture_cms_engage_v1(1000,h,'view'); if j->>'views'<>'1' then raise exception 'view duplicate';end if;
 j:=public.beagu_culture_cms_engage_v1(1000,h,'heart'); if j->>'hearts'<>'1' or j->>'liked'<>'true' then raise exception 'heart wrong';end if;
 j:=public.beagu_culture_cms_engage_v1(1000,h,'heart'); if j->>'hearts'<>'1' then raise exception 'duplicate heart';end if;
 j:=public.beagu_culture_cms_engage_v1(1000,h,'unheart'); if j->>'hearts'<>'0' or j->>'liked'<>'false' then raise exception 'unheart wrong';end if;
 update public.beagu_culture_reports_v1 set status='deleted' where issue=1000;
 begin perform public.beagu_culture_cms_counts_v1(array[1000],h);raise exception 'deleted exposed';exception when invalid_parameter_value then null;end;
 begin perform public.beagu_culture_cms_engage_v1(1000,h,'heart');raise exception 'deleted accepted';exception when invalid_parameter_value then null;end;
end $test$;
reset role;
rollback;
