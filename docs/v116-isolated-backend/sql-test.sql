\set ON_ERROR_STOP on
do $$ begin
 if not (select relrowsecurity from pg_class where oid='public.beagu_link_policy_revisions_v1'::regclass) or not (select relrowsecurity from pg_class where oid='public.beagu_link_inflow_events_v1'::regclass) then raise exception 'RLS missing'; end if;
 if has_table_privilege('anon','public.beagu_link_policy_revisions_v1','SELECT') or has_table_privilege('authenticated','public.beagu_link_inflow_events_v1','SELECT') or has_table_privilege('service_role','public.beagu_link_inflow_events_v1','DELETE') or has_table_privilege('service_role','public.beagu_link_policy_revisions_v1','UPDATE') then raise exception 'forbidden grant'; end if;
 if exists(select 1 from pg_proc p where p.proname in ('beagu_link_policy_append_v1','beagu_link_inflow_record_v1','beagu_link_inflow_admin_v1') and (p.prosecdef or has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE') or not has_function_privilege('service_role',p.oid,'EXECUTE'))) then raise exception 'RPC ACL'; end if;
end $$;
set role service_role;
do $$ declare c jsonb; altered jsonb; r bigint; old_id uuid:=gen_random_uuid(); ev uuid:=gen_random_uuid(); i int; accepted int:=0;
begin
 select config into c from public.beagu_link_policy_revisions_v1 where revision=1;
 altered:=jsonb_set(c,'{mode}','"home"');
 r:=public.beagu_link_policy_append_v1(1,altered,'11111111-1111-4111-8111-111111111111',null);
 if r<>2 then raise exception 'append';end if;
 if public.beagu_link_policy_append_v1(1,c,'11111111-1111-4111-8111-111111111111',null) is not null then raise exception 'stale acceptance';end if;
 r:=public.beagu_link_policy_append_v1(2,null,'11111111-1111-4111-8111-111111111111',1);
 if r<>3 or (select config from public.beagu_link_policy_revisions_v1 where revision=3)<>c then raise exception 'restore';end if;
 begin perform public.beagu_link_policy_append_v1(3,jsonb_set(c,'{surveyUrl}','"https://example.invalid"'),'11111111-1111-4111-8111-111111111111',null);raise exception 'unsafe URL accepted';exception when others then if sqlerrm<>'invalid policy' then raise;end if;end;
 insert into public.beagu_link_inflow_events_v1 values(old_id,'d001','survey','survey',now()-interval '120 days');
 if public.beagu_link_inflow_record_v1(ev,'d001','survey','survey')<>'accepted' or public.beagu_link_inflow_record_v1(ev,'d001','survey','survey')<>'duplicate' then raise exception 'dedup';end if;
 begin perform public.beagu_link_inflow_record_v1(gen_random_uuid(),'bad-source','survey','survey');raise exception 'unsafe source accepted';exception when check_violation then null;end;
 if (public.beagu_link_inflow_admin_v1('90d')->'rows'->0->>'clicks')::int<>1 or not exists(select 1 from public.beagu_link_inflow_events_v1 where event_id=old_id) then raise exception 'query window/long retention';end if;
 begin delete from public.beagu_link_inflow_events_v1 where event_id=old_id;raise exception 'delete privilege';exception when insufficient_privilege then null;end;
end $$;
reset role;
\echo PASS RLS ACL append stale restore dedup allowlist 90d query long retention no deletion
