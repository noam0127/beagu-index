-- Operator-only read-only diagnostic. Aggregate counts; not eligibility or permission to publish.
with collected as (select distinct school_id from public.beagu_2026_qa_ingest_staging where survey_year=2026 and school_id is not null),
registered as (select distinct school_id from public.beagu_edited_school_rows where survey_year=2026 and source_tab='2026 최종 편집본' and release_status='APPROVED'),
missing as (select school_id from collected except select school_id from registered),
coverage as (select distinct school_id from beagu_private.beagu_2026_question_coverage where survey_year=2026),
vi13 as (select distinct v->>0 school_id from beagu_private.beagu_2026_vi13_sheet_snapshot_v1 s cross join lateral jsonb_array_elements(s.values_json) v where v->>0 ~ '^[A-Z0-9]{7}$'),
classified as (select case when exists(select 1 from beagu_private.beagu_2026_civic_publication_hold h where h.school_id=m.school_id and h.active) then 'ACTIVE_HOLD'
when not exists(select 1 from public.schools s where s.school_id=m.school_id) then 'DIRECTORY_MISSING'
when not exists(select 1 from coverage c where c.school_id=m.school_id) then 'COVERAGE_NOT_RECORDED'
when not exists(select 1 from vi13 v where v.school_id=m.school_id) then 'VI13_NOT_RECORDED'
else 'COVERAGE_AND_VI13_RECORDED_CAUSE_UNCONFIRMED' end as category from missing m),
counts as (select category,count(*) schools from classified group by category)
select now() at time zone 'Asia/Seoul' checked_kst,(select count(*) from missing) missing_schools,coalesce((select jsonb_object_agg(category,schools) from counts),'{}'::jsonb) categories,coalesce((select sum(schools) from counts),0)=(select count(*) from missing) count_invariant_ok;
