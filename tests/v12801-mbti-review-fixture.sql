-- R13 synthetic cases only. Run exclusively inside the existing disposable geography fixture.
-- Transaction rolls back fixture records and candidate function definitions.
\set ON_ERROR_STOP on
BEGIN;
CREATE TABLE beagu_private.beagu_2026_edition_mbti_r6e(edition_start bigint,edition_schools integer,payload jsonb,registered_at timestamptz default now(),primary key(edition_start,edition_schools));
CREATE TABLE public.beagu_level_sessions(token_sha256 text primary key,access_level integer,identity_visitor_id uuid,expires_at timestamptz);
INSERT INTO public.beagu_level_sessions VALUES
(repeat('a',64),2,'11111111-1111-1111-1111-111111111111',now()+interval '1 hour'),
(repeat('b',64),1,'11111111-1111-1111-1111-111111111111',now()+interval '1 hour'),
(repeat('c',64),2,'11111111-1111-1111-1111-111111111111',now()-interval '1 hour'),
(repeat('d',64),2,null,now()+interval '1 hour');
UPDATE public.beagu_edited_school_rows SET release_status='REJECTED' WHERE survey_year=2026;
INSERT INTO public.schools(school_id,school_name,sido_standard,support_office,school_kind,status)
SELECT 'X'||lpad(i::text,6,'0'),'fixture','부산','동래','초등학교','운영' FROM generate_series(1,30) i;
INSERT INTO public.beagu_edited_school_rows(survey_year,source_row,school_id,source_tab,display_values,release_status)
SELECT 2026,1000+i,'X'||lpad(i::text,6,'0'),'2026 최종 편집본','{}','APPROVED' FROM generate_series(1,30) i;
WITH seed AS (
 SELECT jsonb_object_agg('X'||lpad(i::text,6,'0'),jsonb_build_object('status','published','type',CASE WHEN i<=15 THEN 'ISFP' ELSE 'INTP' END,'axes','[]'::jsonb)) schools,
 jsonb_agg('X'||lpad(i::text,6,'0') ORDER BY i) scope FROM generate_series(1,30) i
)
INSERT INTO beagu_private.beagu_2026_edition_mbti_r6e(edition_start,edition_schools,payload)
SELECT 1001,30,jsonb_build_object('edition','2026:1001:30','asOf','2026-01-01','schools',schools,'privateAggregate',
 jsonb_build_object('edition','2026:1001:30','asOf','2026-01-01','source','registered_2026_edited_sheet','year',2026,'schoolCount',30,'scope',scope,'publication','BLOCKED_PENDING_REVIEW','aggregates',
 jsonb_build_object('ISFP',jsonb_build_object('status','published','type','ISFP','year',2026,'edition','2026:1001:30','asOf','2026-01-01','schools',15,'classifiedSchools',30,
 'metrics','{"Q49_1":{"schools":12,"mean":4,"overall":3},"Q49_2":{"schools":12,"mean":3,"overall":3}}'::jsonb,
 'questions','[{"questionId":"Q01","row":-1,"kind":"school_weighted_choice_rate","schools":12,"choices":[{"label":"그렇다","mean":60,"overall":50}]}]'::jsonb)))) FROM seed;
-- Candidate definitions are concatenated by the runner between setup and assertions.
