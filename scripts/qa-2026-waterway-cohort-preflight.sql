-- Read-only operator preflight. No school IDs, raw responses, credentials, or writes.
-- VI13 eligibility cohort is not the full question-source cohort.
with v as (
 select distinct e.value->>0 as school_id
 from beagu_private.beagu_2026_vi13_sheet_snapshot_v1 s
 cross join lateral jsonb_array_elements(s.values_json) with ordinality e(value,n)
 where s.singleton and n>2
), p as (
 select distinct school_id from public.beagu_edited_school_rows
 where survey_year=2026 and source_tab='2026 최종 편집본' and release_status='APPROVED'
), q as (
 select school_id from public.beagu_2026_results_snapshot
), h as (
 select distinct school_id from beagu_private.beagu_2026_civic_publication_hold where active
)
select (select count(*) from v) collected,
 (select count(*) from p) published,
 (select count(*) from v join p using(school_id)) common,
 (select count(*) from v where not exists(select 1 from p where p.school_id=v.school_id)) collected_only,
 (select count(*) from p where not exists(select 1 from v where v.school_id=p.school_id)) published_only,
 (select count(*) from v join q using(school_id)) collected_with_legacy_questions,
 (select count(*) from v join h using(school_id)) held_collected,
 (select max(generated_at) from beagu_private.beagu_2026_vi13_sheet_snapshot_v1) vi13_generated_at,
 (select max(snapshot_at) from beagu_private.beagu_2026_results_sync) legacy_question_snapshot_at,
 to_regclass('beagu_private.beagu_2026_waterway_runs_v1') is not null as heartbeat_table_present,
 to_regprocedure('public.beagu_2026_waterway_record_run_v1(jsonb)') is not null as heartbeat_rpc_present,
 to_regprocedure('public.beagu_2026_edited_publish_mbti_r6f(uuid,uuid,jsonb,jsonb,jsonb,jsonb)') is not null as publisher_rpc_present;
