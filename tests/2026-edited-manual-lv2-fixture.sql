-- Isolated database only. Apply the existing RPC fixture followed by narrow v1.12.09 replacement.
\set ON_ERROR_STOP on
\ir edited-2026-fixture.sql
\ir ../supabase/2026-edited-upload-v1.sql
\ir ../supabase/2026-edited-upload-v11209.sql
set role service_role;
do $$
declare a uuid:='11111111-1111-1111-1111-111111111111'; s uuid:='22222222-2222-2222-2222-222222222222'; r jsonb;
data jsonb:='[{"school_id":"1000001","percentile":82.3,"questions":[{"questionId":"Q01","row":-1,"values":["보통이다"]}]},{"school_id":"1000002","percentile":null,"questions":[{"questionId":"Q01","row":-1,"values":["그렇다"]}]}]';
begin
 r:=public.beagu_2026_edited_publish_v1(a,s,data);
 if r->>'schools'<>'2' then raise exception 'manual registration failed';end if;
 for i in 0..1 loop
  if public.beagu_2026_edited_read_v1(array['1000001','1000002'],i)->'schools'<>'{}'::jsonb then raise exception 'lower tier leakage';end if;
 end loop;
 r:=public.beagu_2026_edited_read_v1(array['1000001','1000002'],2);
 if r#>>'{schools,1000001,percentile}'<>'82.3' or r#>>'{schools,1000001,questions,0,values,0}'<>'보통이다' or r#>>'{schools,1000002,questions,0,values,0}'<>'그렇다' or r#>>'{schools,1000002,percentile}' is not null then raise exception 'detail/history mismatch';end if;
 begin
  perform public.beagu_2026_edited_publish_v1(a,s,jsonb_set(data,'{0,questions,0,questionId}','"Q31"'));
  raise exception 'unexpected success';
 exception when others then if sqlerrm='unexpected success' then raise;end if;end;
 if public.beagu_2026_edited_read_v1(array['1000001'],2)#>>'{schools,1000001,percentile}'<>'82.3' then raise exception 'invalid import changed active edition';end if;
end $$;
reset role;
insert into beagu_private.beagu_2026_civic_publication_hold(school_id,active) values('1000001',true);
insert into beagu_private.beagu_2026_percentile_v13_decisions(id,school_id,access_level,decision,decided_at) values(1,'1000002',2,'REVOKE',now());
set role service_role;
do $$
declare a uuid:='11111111-1111-1111-1111-111111111111';s uuid:='22222222-2222-2222-2222-222222222222';
begin
 perform public.beagu_2026_edited_publish_v1(a,s,'[{"school_id":"1000001","percentile":77,"questions":[]},{"school_id":"1000002","percentile":55,"questions":[]}]');
 if public.beagu_2026_edited_read_v1(array['1000001','1000002'],2)->'schools'<>'{}'::jsonb then raise exception 'hold or revoke lost';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from public.beagu_edited_school_rows where survey_year=2026 and release_status='REJECTED')<>2 or not exists(select 1 from public.beagu_edited_school_rows where survey_year=2025 and display_values='{"old":12}') then raise exception 'old records lost';end if;
 if has_function_privilege('anon','public.beagu_2026_edited_read_v1(text[],integer)','EXECUTE') or has_function_privilege('authenticated','public.beagu_2026_edited_publish_v1(uuid,uuid,jsonb)','EXECUTE') then raise exception 'unexpected privilege';end if;
end $$;
