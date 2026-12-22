-- Read-only. Does not access respondent data, session tokens, or protected answers.
with registry as (
 select school_id,school_kind,status
 from public.schools
), eligible as (
 select school_id from registry where status='운영' and school_id ~ '^[A-Z0-9]{7}$'
), approved_years as (
 select distinct school_id,survey_year from public.beagu_school_report_yearly
 where publication_status='PUBLISHED' and privacy_reviewed is true
 and percentile is not null and survey_year between 2023 and 2025
)
select jsonb_build_object(
 'registered',(select count(*) from registry),
 'eligible',(select count(*) from eligible),
 'published_legacy_school_count',(select count(distinct e.school_id) from eligible e join approved_years y using(school_id)),
 'registry_groups',(select jsonb_agg(t) from (select status,school_kind,count(*) as schools from registry group by 1,2 order by 1,2)t),
 'official_profile_2026',(select count(distinct school_id) from public.beagu_2026_official_school_profiles where source_year=2026),
 'approved_official_fact_coverage',(select count(distinct school_id) from public.beagu_school_report_official_facts where review_status='APPROVED')
) as coverage;
-- 2026 questionnaire release must use the current authenticated release pipeline, not the legacy annual table.
