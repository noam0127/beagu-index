-- Disposable database only; synthetic rows and mock registered readers.
CREATE SCHEMA beagu_private;
CREATE TABLE public.schools(school_id text PRIMARY KEY,school_name text,sido_standard text,sido text,status text);
CREATE TABLE public.beagu_level_sessions(token_sha256 text PRIMARY KEY,access_level int,identity_visitor_id uuid,expires_at timestamptz);
CREATE TABLE public.beagu_edited_school_rows(school_id text,source_row int,survey_year int,source_tab text,release_status text,display_values jsonb);
CREATE TABLE beagu_private.beagu_2026_civic_publication_hold(school_id text,active boolean);
CREATE TABLE beagu_private.beagu_2026_percentile_v13_decisions(id serial PRIMARY KEY,school_id text,access_level int,decided_at timestamptz,decision text);
CREATE TABLE beagu_private.beagu_2026_edition_mbti_r6e(edition_start int,edition_schools int,payload jsonb);
CREATE TABLE beagu_private.school_view_daily(school_id text,visitor_digest text,view_day date);
INSERT INTO public.schools SELECT (1000000+i)::text,'Fixture '||i,CASE WHEN i<5 THEN 'A' ELSE 'B' END,'A',CASE WHEN i=11 THEN '폐교' ELSE '운영' END FROM generate_series(0,11) i;
INSERT INTO public.beagu_edited_school_rows SELECT school_id,school_id::int-999999,2026,'2026 최종 편집본','APPROVED',jsonb_build_object('percentile',50+school_id::int-1000000) FROM public.schools;
INSERT INTO public.beagu_level_sessions VALUES(repeat('a',64),2,'00000000-0000-4000-8000-000000000001',now()+interval '1 hour'),(repeat('b',64),1,'00000000-0000-4000-8000-000000000002',now()+interval '1 hour'),(repeat('c',64),2,'00000000-0000-4000-8000-000000000003',now()-interval '1 hour'),(repeat('d',64),2,NULL,now()+interval '1 hour');
INSERT INTO beagu_private.beagu_2026_civic_publication_hold VALUES('1000001',true);
INSERT INTO beagu_private.beagu_2026_percentile_v13_decisions(school_id,access_level,decided_at,decision) VALUES('1000002',2,now(),'REVOKE');
INSERT INTO beagu_private.beagu_2026_edition_mbti_r6e SELECT 1,12,jsonb_build_object('edition','2026:1:12','schools',jsonb_object_agg(school_id,jsonb_build_object('status','published','type',CASE WHEN school_id='1000009' THEN 'INTJ' ELSE 'ENFJ' END))) FROM public.schools;
CREATE FUNCTION public.beagu_2026_edited_read_v1(p_ids text[],p_level integer) RETURNS jsonb LANGUAGE sql STABLE AS $f$
SELECT jsonb_build_object('active',true,'schools',coalesce(jsonb_object_agg(r.school_id,r.display_values),'{}'::jsonb))
FROM public.beagu_edited_school_rows r WHERE p_level=2 AND r.school_id=ANY(p_ids) AND r.release_status='APPROVED'
AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=r.school_id AND h.active)
AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.school_id=r.school_id AND d.access_level=2 AND d.decision='REVOKE');
$f$;
CREATE FUNCTION public.beagu_2026_edited_mbti_read_r6e(p_token_sha256 text,p_ids text[]) RETURNS jsonb LANGUAGE sql STABLE AS $f$
SELECT jsonb_build_object('status','ready','level',2,'edition',m.payload->>'edition','values',coalesce((SELECT jsonb_object_agg(id,m.payload->'schools'->id) FROM unnest(p_ids) id),'{}'::jsonb)) FROM beagu_private.beagu_2026_edition_mbti_r6e m LIMIT 1;
$f$;
