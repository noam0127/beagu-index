-- Operator-only read-only audit. No school identifiers or response content in output.
-- Run in authenticated operations SQL console, not as a migration or public endpoint.
-- APPROVED edited rows are a registration proxy, not proof of end-user visibility.
-- A source timestamp may be old because there were no new submissions.
-- A selected edition alone does not prove its contents or authorized web access.
WITH collected AS (
 SELECT DISTINCT school_id FROM public.beagu_2026_qa_ingest_staging
 WHERE survey_year=2026 AND school_id IS NOT NULL
), registered AS (
 SELECT DISTINCT school_id FROM public.beagu_edited_school_rows
 WHERE survey_year=2026 AND source_tab='2026 최종 편집본'
 AND release_status='APPROVED' AND school_id IS NOT NULL
), counts AS (
 SELECT count(*) FILTER (WHERE c.school_id IS NOT NULL) AS collected,
 count(*) FILTER (WHERE r.school_id IS NOT NULL) AS registered,
 count(*) FILTER (WHERE c.school_id IS NOT NULL AND r.school_id IS NOT NULL) AS common,
 count(*) FILTER (WHERE c.school_id IS NOT NULL AND r.school_id IS NULL) AS collected_only,
 count(*) FILTER (WHERE c.school_id IS NULL AND r.school_id IS NOT NULL) AS registered_only
 FROM collected c FULL JOIN registered r USING(school_id)
), times AS (
 SELECT
 (SELECT max(updated_at) FROM public.beagu_2026_qa_ingest_staging WHERE survey_year=2026) AS source_at,
 (SELECT max(updated_at) FROM beagu_private.beagu_2026_question_coverage WHERE survey_year=2026) AS coverage_at,
 (SELECT max(generated_at) FROM beagu_private.beagu_2026_vi13_sheet_snapshot_v1) AS vi13_at,
 (SELECT max(imported_at) FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED') AS registered_at,
 (SELECT count(*) FROM beagu_private.beagu_2026_edition_archive_v1) AS edition_archive_count,
 (SELECT count(*) FROM beagu_private.beagu_2026_edition_selection_log_v1) AS edition_selection_events,
 (SELECT max(selected_at) FROM beagu_private.beagu_2026_edition_selection_v1) AS edition_selected_at
)
SELECT now() AS checked_at, counts.*, times.*,
 collected=common+collected_only AND registered=common+registered_only AS count_invariant_ok,
 round(extract(epoch FROM (now()-source_at))/60,1) AS source_age_minutes,
 round(extract(epoch FROM (now()-vi13_at))/60,1) AS vi13_age_minutes,
 round(extract(epoch FROM (source_at-registered_at))/60,1) AS source_to_registered_gap_minutes,
 CASE WHEN source_at IS NULL OR coverage_at IS NULL OR vi13_at IS NULL THEN 'SOURCE_MISSING'
 WHEN source_at>now()+interval '1 minute' OR coverage_at>now()+interval '1 minute' OR vi13_at>now()+interval '1 minute' THEN 'SOURCE_CLOCK_INVALID'
 WHEN now()-vi13_at>interval '2 hours' OR now()-coverage_at>interval '2 hours' OR now()-source_at>interval '2 hours' THEN 'SOURCE_STALE_OR_IDLE'
 ELSE 'SOURCE_TIMES_RECENT' END AS source_state,
 CASE WHEN edition_selected_at IS NULL THEN 'NO_SELECTED_EDITION_RECORDED'
 WHEN edition_selected_at<source_at THEN 'EDITION_OLDER_THAN_SOURCE'
 ELSE 'CHECK_EDITION_CONTENT_AND_AUTHORIZED_READ' END AS edition_state
FROM counts CROSS JOIN times;
