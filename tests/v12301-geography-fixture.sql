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
 if has_function_privilege('anon','public.beagu_2026_school_geography_read_v1(text)','EXECUTE') or not has_function_privilege('service_role','public.beagu_2026_school_geography_read_v1(text)','EXECUTE') then raise exception 'school read privilege changed';end if;
 if not exists(select 1 from public.beagu_edited_school_rows where survey_year=2025 and display_values='{"old":12}') then raise exception 'historical row lost';end if;
end $$;

-- Reuse this disposable fixture; no new database, production I/O or survey rows.
-- The overseas directory entry deliberately has no 2026 edition row.
begin;
insert into public.schools(school_id,school_name,sido_standard,support_office,school_kind,status) values
 ('9900001','재외 조회 시험학교','재외한국학교','시험 국가','재외한국학교','운영'),
 ('9900002','재외 폐교 시험학교','재외한국학교','시험 국가','재외한국학교','폐교'),
 ('1000003','국내 폐교 시험학교','부산','동래','초등학교','폐교'),
 ('2000001','학교급 제외 시험학교','부산','동래','중학교','운영');
set local role service_role;
do $$
declare r jsonb; domestic jsonb;
begin
 r:=public.beagu_2026_school_geography_read_v1('9900001');
 if r is null or r->'active' is distinct from 'true'::jsonb or r->'schools' is distinct from '{}'::jsonb
    or r->>'geographyRegion' is distinct from '재외한국학교' or r->'geography' is distinct from '[]'::jsonb then
   raise exception 'overseas school without current edition must return a valid empty snapshot';
 end if;
 domestic:=public.beagu_2026_edited_read_v1(array['1000001'],2)
   || jsonb_build_object('geographyRegion','부산','geography',public.beagu_2026_geography_read_v1('부산'));
 if public.beagu_2026_school_geography_read_v1('1000001') is distinct from domestic then
   raise exception 'domestic edition and geography changed';
 end if;
 if public.beagu_2026_school_geography_read_v1('9900002') is not null
    or public.beagu_2026_school_geography_read_v1('1000003') is not null
    or public.beagu_2026_school_geography_read_v1('2000001') is not null
    or public.beagu_2026_school_geography_read_v1('0000000') is not null then
   raise exception 'closed, unknown or unrelated school kind admitted';
 end if;
end $$;
reset role;
rollback;
