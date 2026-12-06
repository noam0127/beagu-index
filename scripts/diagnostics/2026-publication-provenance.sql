-- Operator-only provenance audit. Existing automatic publisher stamps AUTO:PUBLICATION_POLICY_V2.
-- Counts retained database evidence, not browser access, trigger invocations or all-time history.
-- Do not count a cached client ACK, selection log, or unchanged run as a new publication.
WITH editions AS (
 SELECT m.edition_start,m.edition_schools,m.registered_at,
 m.payload ? 'privateAggregate' AS private_aggregate_bound,
 count(e.school_id) AS retained_rows,count(DISTINCT e.school_id) AS retained_schools,
 count(e.school_id) FILTER (WHERE e.reviewed_by='AUTO:PUBLICATION_POLICY_V2') AS automatic_rows
 FROM beagu_private.beagu_2026_edition_mbti_r6e m
 LEFT JOIN public.beagu_edited_school_rows e
 ON e.survey_year=2026 AND e.source_tab='2026 최종 편집본'
 AND e.source_row>=m.edition_start AND e.source_row<m.edition_start+m.edition_schools
 GROUP BY m.edition_start,m.edition_schools,m.registered_at,m.payload ? 'privateAggregate'
), evidence AS (
 SELECT *, edition_schools>0 AND retained_rows=edition_schools
 AND retained_schools=edition_schools AND automatic_rows=edition_schools
 AND private_aggregate_bound AS complete_automatic_edition FROM editions
)
SELECT now() AT TIME ZONE 'Asia/Seoul' AS checked_kst,
 (SELECT count(*) FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND reviewed_by='AUTO:PUBLICATION_POLICY_V2') AS retained_automatic_rows,
 (SELECT count(DISTINCT school_id) FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED' AND reviewed_by='AUTO:PUBLICATION_POLICY_V2') AS active_automatic_schools,
 count(*) FILTER (WHERE complete_automatic_edition) AS retained_complete_automatic_editions,
 max(registered_at) FILTER (WHERE complete_automatic_edition) AT TIME ZONE 'Asia/Seoul' AS latest_complete_automatic_edition_kst,
 count(*) FILTER (WHERE automatic_rows>0 AND NOT complete_automatic_edition) AS incomplete_automatic_evidence_editions
FROM evidence;
