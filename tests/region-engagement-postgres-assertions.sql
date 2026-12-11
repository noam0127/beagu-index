-- Isolated PostgreSQL contract; not actual production auth or load.
do $$
begin
 if has_function_privilege('anon','public.beagu_region_engagement_v1(text,text[],text,uuid)','execute')
 or has_function_privilege('authenticated','public.beagu_region_engagement_v1(text,text[],text,uuid)','execute')
 or not has_function_privilege('service_role','public.beagu_region_engagement_v1(text,text[],text,uuid)','execute') then raise exception 'RPC ACL'; end if;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='beagu_private' and c.relname in ('region_engagement_settings_v1','region_engagement_totals_v1','region_engagement_likes_v1','region_engagement_daily_v1') and c.relrowsecurity)<>4 then raise exception 'RLS'; end if;
 if has_table_privilege('anon','beagu_private.region_engagement_totals_v1','select') or has_table_privilege('authenticated','beagu_private.region_engagement_likes_v1','select') or has_table_privilege('anon','beagu_private.region_engagement_settings_v1','select') then raise exception 'table ACL'; end if;
end $$;
set role service_role;
do $$
declare r jsonb; a constant uuid:='20000000-0000-4000-8000-000000000001'; b constant uuid:='20000000-0000-4000-8000-000000000002'; c constant uuid:='20000000-0000-4000-8000-000000000003'; office text:='부산'||chr(31)||'부산광역시동래교육지원청'; province text:='부산'||chr(31); changwon text:='경남'||chr(31)||'창원교육지원청'; i integer;
begin
 r:=public.beagu_region_engagement_v1('state',array['national',province,office,changwon],'',null);
 if jsonb_array_length(r->'regions') is distinct from 4 or r->>'canLike' is distinct from 'false' or exists(select 1 from jsonb_array_elements(r->'regions') q where (q->>'likes')::bigint<>0 or (q->>'views')::bigint<>0) or exists(select 1 from beagu_private.region_engagement_totals_v1) then raise exception 'zero/read-only: %',r;end if;
 r:=public.beagu_region_engagement_v1('like',array['national'],'',null);
 if r->>'error' is distinct from 'LV2_INDIVIDUAL_CODE_REQUIRED' then raise exception 'unauthorized like: %',r;end if;
 r:=public.beagu_region_engagement_v1('like',array['national'],'fixture-a',null);
 if r#>>'{regions,0,likes}' is distinct from '1' or r#>>'{regions,0,liked}' is distinct from 'true' then raise exception 'first like: %',r;end if;
 r:=public.beagu_region_engagement_v1('like',array['national'],'fixture-a',null);
 if r#>>'{regions,0,likes}' is distinct from '1' then raise exception 'duplicate like: %',r;end if;
 r:=public.beagu_region_engagement_v1('state',array['national'],'fixture-b',null);
 if r#>>'{regions,0,liked}' is distinct from 'false' or r->>'canLike' is distinct from 'true' then raise exception 'actor isolation: %',r;end if;
 r:=public.beagu_region_engagement_v1('like',array['national'],'fixture-b',null);
 if r#>>'{regions,0,likes}' is distinct from '2' then raise exception 'second actor: %',r;end if;
 r:=public.beagu_region_engagement_v1('view',array[office],'',a);
 if r#>>'{regions,0,views}' is distinct from '1' then raise exception 'first view: %',r;end if;
 r:=public.beagu_region_engagement_v1('view',array[office],'',a);
 if r#>>'{regions,0,views}' is distinct from '1' then raise exception 'duplicate view: %',r;end if;
 r:=public.beagu_region_engagement_v1('view',array[office],'',b);
 if r#>>'{regions,0,views}' is distinct from '2' then raise exception 'distinct visitor: %',r;end if;
 r:=public.beagu_region_engagement_v1('view',array[province],'',a);
 if r#>>'{regions,0,views}' is distinct from '1' then raise exception 'independent region total: %',r;end if;
 r:=public.beagu_region_engagement_v1('view',array['national'],'',null);
 if r->>'error' is distinct from 'INVALID_VISITOR' then raise exception 'missing visitor: %',r;end if;
 r:=public.beagu_region_engagement_v1('state',array['경남'||chr(31)||'창원교육지원청(마산센터)'],'',null);
 if r->>'error' is distinct from 'INVALID_REGIONS' then raise exception 'noncanonical alias: %',r;end if;
 r:=public.beagu_region_engagement_v1('state',array['부산'||chr(31)||'창원교육지원청'],'',null);
 if r->>'error' is distinct from 'INVALID_REGIONS' then raise exception 'cross province alias: %',r;end if;
 r:=public.beagu_region_engagement_v1('state',array['national','national'],'',null);
 if r->>'error' is distinct from 'INVALID_REGIONS' then raise exception 'duplicate ids: %',r;end if;
 for i in 1..41 loop
 r:=public.beagu_region_engagement_v1('view',array['강원'||chr(31)||'가상'||i::text||'교육지원청'],'',c);
 if r#>>'{regions,0,views}' is distinct from (case when i<=40 then '1' else '0' end) then raise exception 'daily cap %: %',i,r;end if;
 end loop;
 if (select count(*) from beagu_private.region_engagement_daily_v1)<>43 or (select count(*) from beagu_private.region_engagement_likes_v1)<>2 then raise exception 'dedup ledger totals';end if;
 raise notice 'PASS regional aggregate ACL/RLS, actor isolation, independent counts, KST daily dedup and 40 target cap';
end $$;
reset role;
