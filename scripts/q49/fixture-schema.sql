create role anon;
create role authenticated;
create role service_role;
create schema beagu_private;
create table public.beagu_admin_accounts(user_id uuid primary key,enabled boolean,role text);
create table public.mock_session(actor uuid,sid uuid,active boolean);
create function public.beagu_admin_active_mfa_session(uuid,uuid) returns boolean language sql as
$$select exists(select from public.mock_session where actor=$1 and sid=$2 and active)$$;
create table public.beagu_edited_school_rows(school_id text,source_row int,imported_at timestamptz,reviewed_at timestamptz,reviewed_by uuid,survey_year int,source_tab text,release_status text);
create table public.schools(school_id text primary key);
create table beagu_private.beagu_2026_civic_publication_hold(school_id text,active boolean);
create table beagu_private.beagu_2026_percentile_v13_decisions(school_id text,access_level int,decision text,decided_at timestamptz,id bigint);
create table public.beagu_metric_catalog(survey_year int,question_id text,label text,meaning text,interpretation text,direction text,unit text,spatial_scope text,source_ref text,scoring jsonb,value_type text,minimum int,maximum int,access_level int,verified boolean,primary key(survey_year,question_id));
create table public.beagu_release_metrics_v2(school_id text,survey_year int,question_id text,access_level int,n_valid int,teacher_count int,label text,value text,topic text,source_ref text,quality_status text,release_version text,approval_status text,privacy_status text,payload_sha256 text,identity_reviewed boolean,question_reviewed boolean,small_cell_reviewed boolean,differencing_reviewed boolean,approved_at timestamptz,primary key(school_id,survey_year,question_id));
insert into public.beagu_edited_school_rows select 'Z'||lpad(i::text,6,'0'),i+3846,'2026-01-01Z','2026-01-02Z','10000000-0000-4000-8000-000000000001',2026,'2026 최종 편집본','APPROVED' from generate_series(1,1188) s(i);
insert into public.schools select school_id from public.beagu_edited_school_rows;
