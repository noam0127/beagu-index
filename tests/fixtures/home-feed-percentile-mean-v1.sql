-- Isolated synthetic fixture for in-memory PostgreSQL. No production values.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA beagu_private;
CREATE TABLE public.schools(school_id text PRIMARY KEY,school_name text,sido_standard text,support_office text,school_kind text,status text);
CREATE TABLE public.beagu_school_report_yearly(school_id text,survey_year integer,percentile numeric,publication_status text,privacy_reviewed boolean);
CREATE TABLE public.beagu_edited_school_rows(school_id text,survey_year integer,source_tab text,release_status text,display_values jsonb);
CREATE TABLE beagu_private.beagu_2026_civic_publication_hold(school_id text,active boolean);
CREATE TABLE beagu_private.beagu_2026_percentile_v13_decisions(id bigint,school_id text,access_level integer,decision text,decided_at timestamptz);
INSERT INTO public.schools VALUES
 ('A000001','가상 가학교','부산','해운대교육지원청','초등학교','운영'),
 ('A000002','가상 나학교','부산','해운대교육지원청','초등학교','운영'),
 ('A000003','가상 다학교','경남','창원교육지원청(마산센터)','초등학교','운영'),
 ('A000004','가상 라학교','경남','창원교육지원청(진해센터)','초등학교','운영'),
 ('A000005','가상 마학교','경남','창원교육지원청(진해센터)','초등학교','운영'),
 ('A000006','가상 바학교','강원','강릉교육지원청','초등학교','운영'),
 ('A000007','가상 사학교','강원','강릉교육지원청','초등학교','운영'),
 ('A000008','가상 해외학교','해외','해외교육지원청','초등학교','운영'),
 ('A000009','가상 폐교','부산','해운대교육지원청','초등학교','폐교'),
 ('A000010','가상 중학교','부산','해운대교육지원청','중학교','운영');
INSERT INTO public.beagu_school_report_yearly VALUES
 ('A000001',2023,10,'PUBLISHED',true),('A000001',2024,20,'PUBLISHED',true),('A000001',2025,0,'PUBLISHED',true),
 ('A000002',2023,100,'PUBLISHED',true),('A000002',2024,90,'PUBLISHED',false),('A000002',2025,90,'WITHHELD',true),
 ('A000004',2025,90,'PUBLISHED',false),('A000005',2025,40,'PUBLISHED',true),
 ('A000006',2025,20,'PUBLISHED',true),('A000008',2025,100,'PUBLISHED',true),
 ('A000009',2025,100,'PUBLISHED',true),('A000010',2025,100,'PUBLISHED',true);
INSERT INTO public.beagu_edited_school_rows VALUES
 ('A000001',2026,'2026 최종 편집본','APPROVED','{"percentile":90,"questions":[{"sensitive":"fixture"}]}'),
 ('A000002',2026,'2026 최종 편집본','APPROVED','{"percentile":null}'),
 ('A000003',2026,'2026 최종 편집본','APPROVED','{"percentile":0}'),
 ('A000004',2026,'2026 최종 편집본','REJECTED','{"percentile":90}'),
 ('A000005',2026,'2026 최종 편집본','APPROVED','{"percentile":100}'),
 ('A000006',2026,'2026 최종 편집본','APPROVED','{"percentile":90}'),
 ('A000007',2026,'2026 최종 편집본','APPROVED','{"percentile":80}');
INSERT INTO beagu_private.beagu_2026_civic_publication_hold VALUES('A000005',true);
INSERT INTO beagu_private.beagu_2026_percentile_v13_decisions VALUES
 (1,'A000006',2,'REVOKE','2026-01-01T00:00:00Z'),
 (2,'A000007',2,'REVOKE','2026-01-01T00:00:00Z'),
 (3,'A000007',2,'APPROVE','2026-01-02T00:00:00Z');
GRANT USAGE ON SCHEMA public,beagu_private TO service_role;
GRANT SELECT ON ALL TABLES IN SCHEMA public,beagu_private TO service_role;
