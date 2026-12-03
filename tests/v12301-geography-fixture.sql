-- Disposable database only: base schema and old RPCs loaded separately.
\set ON_ERROR_STOP on
set role service_role;
do $$
declare a uuid:='11111111-1111-1111-1111-111111111111'; s uuid:='22222222-2222-2222-2222-222222222222'; r jsonb;
d jsonb:='[{"school_id":"1000001","percentile":82.3,"questions":[{"questionId":"Q01","row":-1,"values":["보통이다"]}]},{"school_id":"1000002","percentile":null,"questions":[]}]';
g jsonb:='[{"region":"전국","questionId":"Q01","row":-1,"kind":"ordinal_mean","value":"그렇다"},{"region":"부산","questionId":"Q01","row":-1,"kind":"ordinal_mean","value":"보통이다"}]';
begin
 r:=public.beagu_2026_edited_publish_geography_v1(a,s,d,g);
 if r->>'schools'<>'2' then raise exception 'register';end if;
 r:=public.beagu_2026_school_geography_read_v1('1000001');
 if r#>>'{schools,1000001,percentile}'<>'82.3' or jsonb_array_length(r->'geography')<>2 or r->>'geographyRegion'<>'부산' then raise exception 'read';end if;
 if jsonb_array_length(public.beagu_2026_geography_read_v1('서울'))<>1 then raise exception 'region';end if;
 begin
 perform public.beagu_2026_edited_publish_geography_v1(a,s,d,g||g);
 raise exception 'unexpected success';
 exception when others then if sqlerrm='unexpected success' then raise;end if;end;
 if public.beagu_2026_geography_read_v1('부산') is distinct from g and not(public.beagu_2026_geography_read_v1('부산') @> g) then raise exception 'rollback';end if;
 begin
 perform public.beagu_2026_edited_publish_geography_v1(a,'33333333-3333-3333-3333-333333333333',d,g);
 raise exception 'unexpected success';
 exception when others then if sqlerrm='unexpected success' then raise;end if;end;
 if jsonb_array_length(public.beagu_2026_geography_read_v1('부산'))<>2 then raise exception 'MFA rollback';end if;
 perform public.beagu_2026_edited_publish_v1(a,s,d);
 if public.beagu_2026_geography_read_v1('부산')<>'[]'::jsonb then raise exception 'stale geography';end if;
end $$;
reset role;
do $$ begin
 if has_function_privilege('anon','public.beagu_2026_geography_read_v1(text)','EXECUTE') or has_function_privilege('authenticated','public.beagu_2026_school_geography_read_v1(text)','EXECUTE') or has_function_privilege('authenticated','public.beagu_2026_edited_publish_geography_v1(uuid,uuid,jsonb,jsonb)','EXECUTE') or has_table_privilege('anon','beagu_private.beagu_2026_edition_geography_v1','SELECT') then raise exception 'privilege leakage';end if;
 if not exists(select 1 from public.beagu_edited_school_rows where survey_year=2025 and display_values='{"old":12}') then raise exception 'historical row lost';end if;
end $$;
