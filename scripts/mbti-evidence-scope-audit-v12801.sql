-- Administrator-only read-only audit. No school IDs or aggregate values returned.
-- Baseline gate is supported only when the optional automatic gate is genuinely absent.
WITH gate AS (
 SELECT NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname='beagu_2026_auto_hidden_ids') AS baseline_supported
), active AS MATERIALIZED (
 SELECT school_id,source_row FROM public.beagu_edited_school_rows
 WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED'
), extent AS (
 SELECT min(source_row) start_id,max(source_row) end_id,count(*) n,
 count(DISTINCT source_row) row_n,count(DISTINCT school_id) id_n,
 coalesce(bool_and(school_id ~ '^[A-Z0-9]{7}$'),false) valid_ids FROM active
), edition AS MATERIALIZED (
 SELECT m.payload FROM extent a JOIN beagu_private.beagu_2026_edition_mbti_r6e m
 ON m.edition_start=a.start_id AND m.edition_schools=a.n
 WHERE a.n>0 AND a.end_id-a.start_id+1=a.n AND a.row_n=a.n AND a.id_n=a.n AND a.valid_ids
 AND m.payload->>'edition'='2026:'||a.start_id||':'||a.n
), eligible AS MATERIALIZED (
 SELECT a.school_id FROM active a CROSS JOIN gate g
 WHERE g.baseline_supported AND NOT EXISTS (
 SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=a.school_id AND h.active
 ) AND NOT EXISTS (
 SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d
 WHERE d.school_id=a.school_id AND d.access_level IN (1,2) AND d.id=(
 SELECT d2.id FROM beagu_private.beagu_2026_percentile_v13_decisions d2
 WHERE d2.school_id=a.school_id AND d2.access_level=d.access_level
 ORDER BY d2.decided_at DESC,d2.id DESC LIMIT 1) AND d.decision='REVOKE'
 )
), registered_scope AS MATERIALIZED (
 SELECT s.id FROM edition e CROSS JOIN LATERAL jsonb_array_elements_text(
 CASE WHEN jsonb_typeof(e.payload->'privateAggregate'->'scope')='array'
 THEN e.payload->'privateAggregate'->'scope' ELSE '[]'::jsonb END) s(id)
), checks AS (
 SELECT g.baseline_supported, (SELECT count(*) FROM edition)=1 AS edition_unique,
 (SELECT n FROM extent) AS registered_schools,
 (SELECT count(*) FROM eligible) AS eligible_schools,
 (SELECT count(*) FROM registered_scope) AS aggregate_scope_schools,
 (SELECT count(*) FROM active WHERE school_id NOT IN (SELECT school_id FROM eligible)) AS excluded_schools,
 (SELECT count(*) FROM registered_scope WHERE id IS NULL OR id !~ '^[A-Z0-9]{7}$')=0
 AND (SELECT count(*) FROM registered_scope)=(SELECT count(DISTINCT id) FROM registered_scope)
 AND EXISTS (SELECT 1 FROM edition e WHERE jsonb_typeof(e.payload->'privateAggregate'->'scope')='array'
 AND e.payload->'privateAggregate'->>'edition'=e.payload->>'edition'
 AND e.payload->'privateAggregate'->>'source'='registered_2026_edited_sheet') AS scope_valid,
 NOT EXISTS (SELECT id FROM registered_scope EXCEPT SELECT school_id FROM eligible)
 AND NOT EXISTS (SELECT school_id FROM eligible EXCEPT SELECT id FROM registered_scope) AS set_equal
 FROM gate g
)
SELECT baseline_supported,edition_unique,registered_schools,
 CASE WHEN baseline_supported AND edition_unique THEN eligible_schools END AS eligible_schools,
 CASE WHEN edition_unique THEN aggregate_scope_schools END AS aggregate_scope_schools,
 CASE WHEN baseline_supported AND edition_unique THEN excluded_schools END AS excluded_schools,
 CASE WHEN baseline_supported AND edition_unique AND scope_valid THEN set_equal ELSE false END AS scope_matches,
 CASE WHEN NOT baseline_supported THEN 'AUTOMATIC_GATE_REQUIRES_REVIEW'
 WHEN NOT edition_unique OR NOT scope_valid THEN 'INVALID_REGISTERED_SCOPE'
 WHEN NOT set_equal THEN 'SCOPE_CHANGED_REBUILD_REQUIRED'
 ELSE 'SCOPE_MATCH_REVIEW_ONLY' END AS review_status,
 false AS publication_allowed
 FROM checks;
