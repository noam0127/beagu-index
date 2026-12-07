-- Run with psql -X -v ON_ERROR_STOP=1 in a fresh, disposable PostgreSQL cluster.
-- No production connection, data dump, network or real credentials are required.
\set ON_ERROR_STOP on
DO $$ BEGIN
 IF current_database()<>'beagu_tier_fixture' THEN RAISE EXCEPTION 'Disposable database beagu_tier_fixture required'; END IF;
END $$;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA beagu_private;
CREATE TABLE public.schools(school_id text PRIMARY KEY,status text);
CREATE TABLE public.beagu_lv1_school_sort_cache_v1(
 school_id text PRIMARY KEY,school_name text,sido text,sido_standard text,support_office text,address text,
 establishment text,school_kind text,status text,beagu_percentile_2025 numeric,student_count integer,
 student_reference_year integer,junior_teacher_ratio numeric,male_teacher_ratio numeric,view_count integer,housing_price_won bigint);
CREATE TABLE public.beagu_school_report_yearly(school_id text,survey_year integer,percentile numeric,publication_status text,privacy_reviewed boolean);
CREATE TABLE public.beagu_edited_school_rows(school_id text,survey_year integer,source_row integer,source_tab text,release_status text,display_values jsonb);
CREATE TABLE beagu_private.blocked(school_id text);
CREATE TABLE beagu_private.basis(value jsonb);
CREATE TABLE beagu_private.beagu_2026_civic_publication_hold(school_id text,active boolean);
CREATE TABLE beagu_private.beagu_2026_percentile_v13_decisions(id bigint,school_id text,access_level int,decided_at timestamptz,decision text);
CREATE FUNCTION beagu_private.beagu_2026_index_basis_v1() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT value FROM beagu_private.basis LIMIT 1
$$;
CREATE FUNCTION public.beagu_2026_edited_read_v1(p_ids text[],p_level integer) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN p_ids[1]='__beagu_honor_hall_v12311__' AND p_level=2
 THEN jsonb_build_object('scope','verified_honor_compact_v1')
 ELSE jsonb_build_object('active',true,'schools',coalesce((SELECT jsonb_object_agg(r.school_id,r.display_values)
 FROM public.beagu_edited_school_rows r WHERE r.survey_year=2026 AND r.release_status='APPROVED'
 AND p_level IN (1,2) AND cardinality(p_ids) BETWEEN 1 AND 20 AND r.school_id=ANY(p_ids)
 AND NOT EXISTS(SELECT 1 FROM beagu_private.blocked b WHERE b.school_id=r.school_id)),'{}'::jsonb)) END
$$;
CREATE POLICY allow_reviewed_fixture ON public.beagu_school_report_yearly FOR SELECT TO anon,authenticated USING (publication_status='PUBLISHED' AND privacy_reviewed);
CREATE POLICY allow_registered_fixture ON public.beagu_edited_school_rows FOR SELECT TO anon,authenticated USING (release_status='APPROVED');
GRANT SELECT ON public.beagu_school_report_yearly,public.beagu_edited_school_rows TO anon,authenticated;
GRANT USAGE ON SCHEMA beagu_private TO service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public,beagu_private TO service_role;
GRANT EXECUTE ON FUNCTION public.beagu_2026_edited_read_v1(text[],integer) TO service_role;
CREATE POLICY allow_service_year ON public.beagu_school_report_yearly FOR SELECT TO service_role USING(true);
CREATE POLICY allow_service_registered ON public.beagu_edited_school_rows FOR SELECT TO service_role USING(true);
\ir ../supabase/sql/v12306-school-percentile-rank-approval-only.sql
\ir ../supabase/sql/school-percentile-tier-policy-v2.sql
\ir ../supabase/sql/school-percentile-tier-policy-v2.sql

INSERT INTO public.schools VALUES ('T000001','운영'),('T000002','운영'),('T000003','운영'),('T000004','운영');
INSERT INTO public.beagu_lv1_school_sort_cache_v1(school_id,school_name,sido_standard,status)
 SELECT school_id,school_id,'fixture',status FROM public.schools;
INSERT INTO public.beagu_school_report_yearly VALUES
 ('T000001',2023,0,'PUBLISHED',true),('T000001',2024,30,'PUBLISHED',true),('T000001',2025,60,'PUBLISHED',true),
 ('T000001',2025,60,'PUBLISHED',true),('T000002',2023,35,'PUBLISHED',true),('T000003',2024,99,'PUBLISHED',false),
 ('T000001',2026,99,'PUBLISHED',true);
INSERT INTO beagu_private.basis VALUES ('{"edition":"2026:101:4","asOf":"2026-01-01"}');
INSERT INTO public.beagu_edited_school_rows VALUES
 ('T000001',2026,101,'2026 최종 편집본','APPROVED','{"percentile":90,"questions":[],"_indexSourceRow":9999}'),
 ('T000002',2026,102,'2026 최종 편집본','APPROVED','{"percentile":15,"questions":[]}'),
 ('T000003',2026,103,'2026 최종 편집본','APPROVED','{"percentile":0,"questions":[]}'),
 ('T000004',2026,199,'2026 최종 편집본','APPROVED','{"percentile":80,"questions":[]}');
INSERT INTO beagu_private.blocked VALUES('T000002');
CREATE FUNCTION public.fixture_rank(lvl integer,kind text DEFAULT 'beagu_percentile_mean') RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT public.beagu_school_percentile_rank_v12306('','fixture','',kind,'desc',0,lvl)
$$;
SET ROLE anon;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.beagu_school_report_yearly WHERE survey_year=2026)<>0 OR
    (SELECT count(*) FROM public.beagu_school_report_yearly WHERE survey_year<2026)<>5 OR
    EXISTS(SELECT 1 FROM public.beagu_edited_school_rows) THEN RAISE EXCEPTION 'anonymous direct projection'; END IF;
END $$;
RESET ROLE;
SET ROLE authenticated;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.beagu_school_report_yearly WHERE survey_year=2026) OR EXISTS(SELECT 1 FROM public.beagu_edited_school_rows)
 THEN RAISE EXCEPTION 'authenticated direct projection'; END IF;
END $$;
RESET ROLE;
SET ROLE service_role;
DO $$ DECLARE lo jsonb:=public.fixture_rank(1); hi jsonb:=public.fixture_rank(2); ed jsonb; BEGIN
 IF public.fixture_rank(0) IS NOT NULL OR public.fixture_rank(1,'beagu_percentile_2026') IS NOT NULL THEN RAISE EXCEPTION 'restricted sort'; END IF;
 IF lo->>'rankPolicy' IS DISTINCT FROM 'tier_history_v2' OR lo?'indexBasis' OR lo#>>'{schools,0,school_id}' IS DISTINCT FROM 'T000002' OR
    (lo#>>'{schools,1,beagu_percentile_mean}')::numeric IS DISTINCT FROM 30 OR
    (lo#>>'{schools,1,mean_year_count}')::integer IS DISTINCT FROM 3 OR (lo#>'{schools,0}')?'beagu_percentile_2026' THEN RAISE EXCEPTION 'lower rank'; END IF;
 IF hi#>>'{indexBasis,edition}' IS DISTINCT FROM '2026:101:4' OR hi#>>'{schools,0,school_id}' IS DISTINCT FROM 'T000001' OR
    (hi#>>'{schools,0,beagu_percentile_mean}')::numeric IS DISTINCT FROM 45 OR (hi#>>'{schools,0,mean_year_count}')::int IS DISTINCT FROM 4 OR
    (hi#>>'{schools,1,mean_year_count}')::int IS DISTINCT FROM 1 OR (hi#>>'{schools,2,beagu_percentile_mean}')::numeric IS DISTINCT FROM 0 OR
    (hi#>>'{schools,3,mean_year_count}')::int IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'upper rank'; END IF;
 ed:=public.beagu_2026_edited_read_v1(ARRAY['T000001','T000002'],1)->'schools';
 IF ed->'T000001' IS DISTINCT FROM '{"questions":[]}'::jsonb OR ed?'T000002' THEN RAISE EXCEPTION 'lower school projection'; END IF;
 ed:=public.beagu_2026_edited_read_v1(ARRAY['T000001','T000002'],2)->'schools';
 IF ed->'T000001' IS DISTINCT FROM '{"percentile":90,"questions":[],"_indexSourceRow":101}'::jsonb OR ed?'T000002'
 THEN RAISE EXCEPTION 'upper registered provenance'; END IF;
 IF public.beagu_2026_edited_read_v1(ARRAY['__beagu_honor_hall_v12311__','T000001'],2)
    IS DISTINCT FROM '{"scope":"verified_honor_compact_v1"}'::jsonb THEN RAISE EXCEPTION 'honor branch'; END IF;
 IF has_function_privilege('anon','public.beagu_2026_edited_read_v1(text[],integer)','execute') OR
    has_function_privilege('authenticated','public.beagu_school_percentile_rank_v12306(text,text,text,text,text,integer,integer)','execute')
 THEN RAISE EXCEPTION 'direct function grant'; END IF;
END $$;
RESET ROLE;
CREATE TEMP TABLE low_before AS SELECT public.fixture_rank(1) AS payload;
UPDATE public.beagu_edited_school_rows SET display_values=jsonb_set(display_values,'{percentile}','10') WHERE school_id='T000001';
DO $$ BEGIN
 IF (SELECT payload FROM low_before) IS DISTINCT FROM public.fixture_rank(1) THEN RAISE EXCEPTION 'lower output changed'; END IF;
END $$;
DELETE FROM beagu_private.basis;
DO $$ DECLARE hi jsonb:=public.fixture_rank(2); BEGIN
 IF public.fixture_rank(2,'beagu_percentile_2026') IS NOT NULL OR hi->>'indexBasis' IS NOT NULL OR
    (hi#>>'{schools,1,mean_year_count}')::int IS DISTINCT FROM 3 THEN RAISE EXCEPTION 'missing edition gate'; END IF;
END $$;
