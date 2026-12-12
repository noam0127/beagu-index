do $$
begin
 if has_schema_privilege('anon','beagu_title_private','usage') or has_schema_privilege('authenticated','beagu_title_private','usage') then raise exception 'private schema exposed'; end if;
 if has_function_privilege('anon','public.beagu_title_activity_state_v1(text)','execute')
 or has_function_privilege('authenticated','public.beagu_title_activity_consent_v1(text,uuid,boolean,text)','execute')
 or has_function_privilege('anon','public.beagu_title_activity_sync_v1(text,uuid,jsonb,boolean)','execute')
 or not has_function_privilege('service_role','public.beagu_title_activity_sync_v1(text,uuid,jsonb,boolean)','execute') then raise exception 'wrong RPC grants'; end if;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='beagu_title_private' and c.relkind='r' and not c.relrowsecurity) then raise exception 'RLS missing'; end if;
end $$;
set role service_role;
do $$
declare a text:=repeat('a',64);b text:=repeat('b',64);r jsonb;ep uuid;ep2 uuid;
begin
 r:=public.beagu_title_activity_state_v1(a);if r->>'active' is distinct from 'false' then raise exception 'implicit consent';end if;
 r:=public.beagu_title_activity_sync_v1(a,gen_random_uuid(),'[]',true);if r->>'error' is distinct from 'CONSENT_REQUIRED' then raise exception 'preconsent write';end if;
 r:=public.beagu_title_activity_consent_v1(a,null,true,'title-sync-v1');ep:=(r->>'epoch')::uuid;if ep is null or r->>'active' is distinct from 'true' then raise exception 'consent';end if;
 r:=public.beagu_title_activity_consent_v1(a,null,true,'title-sync-v1');if r->>'error' is distinct from 'STALE_CONSENT' then raise exception 'stale consent';end if;
 r:=public.beagu_title_activity_sync_v1(a,ep,jsonb_build_array(jsonb_build_object('kind','school','target','A123456'),jsonb_build_object('kind','school','target','A123456'),jsonb_build_object('kind','province','target','부산'||chr(31)),jsonb_build_object('kind','office','target','부산'||chr(31)||'동래교육지원청'),jsonb_build_object('kind','office','target','경남'||chr(31)||'창원교육지원청'),jsonb_build_object('kind','national','target','national')),true);
 if r#>>'{lifetime,school}' is distinct from '1' or r#>>'{lifetime,province}' is distinct from '1' or r#>>'{lifetime,office}' is distinct from '2' or r#>>'{lifetime,national}' is distinct from '1' or r->>'visitDays' is distinct from '1' or r->>'streak' is distinct from '1' then raise exception 'sync: %',r;end if;
 r:=public.beagu_title_activity_sync_v1(a,ep,'[{"kind":"school","target":"A123456"}]',true);if r#>>'{current,school}' is distinct from '1' or r->>'visitDays' is distinct from '1' then raise exception 'dedup';end if;
 r:=public.beagu_title_activity_sync_v1(a,ep,'[{"kind":"school","target":"A123457"},{"kind":"school","target":"A123458"}]',true);if r->>'error' is distinct from 'INVALID_TARGET' then raise exception 'closed target';end if;
 r:=public.beagu_title_activity_state_v1(a);if r#>>'{lifetime,school}' is distinct from '1' then raise exception 'partial invalid write';end if;
 r:=public.beagu_title_activity_sync_v1(a,ep,'[{"kind":"like","target":"A123456"}]',true);if r->>'error' is distinct from 'INVALID_TARGET' then raise exception 'forged verified activity';end if;
 r:=public.beagu_title_activity_sync_v1(a,ep,'[{"kind":"school","target":"A123457","day":"2026-10-01"}]',true);if r->>'error' is distinct from 'INVALID_TARGET' then raise exception 'client date accepted';end if;
 r:=public.beagu_title_activity_consent_v1(b,null,true,'title-sync-v1');if r#>>'{lifetime,school}' is distinct from '0' then raise exception 'cross subject leak';end if;
 r:=public.beagu_title_activity_consent_v1(a,ep,false,'title-sync-v1');ep2:=(r->>'epoch')::uuid;
 if ep2=ep or r->>'active' is distinct from 'false' or exists(select 1 from beagu_title_private.discovery_v1 where subject=a) or exists(select 1 from beagu_title_private.visit_day_v1 where subject=a) then raise exception 'revocation delete';end if;
 r:=public.beagu_title_activity_sync_v1(a,ep,'[]',true);if r->>'error' is distinct from 'CONSENT_REQUIRED' then raise exception 'revoked sync';end if;
 r:=public.beagu_title_activity_consent_v1(a,ep,true,'title-sync-v1');if r->>'error' is distinct from 'STALE_CONSENT' then raise exception 'stale reenable';end if;
 r:=public.beagu_title_activity_consent_v1(a,ep2,true,'title-sync-v1');if r#>>'{lifetime,school}' is distinct from '0' or (r->>'epoch')::uuid=ep2 then raise exception 'new generation';end if;
 r:=public.beagu_title_activity_sync_v1(a,ep,'[]',true);if r->>'error' is distinct from 'STALE_CONSENT' then raise exception 'stale queued sync';end if;
 raise notice 'PASS consent, grants, directory, unique targets, daily visits, atomic validation, isolation, revoke and stale writes';
end $$;
reset role;
