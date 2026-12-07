-- Read-only operator preflight. Never install a function or enable publication here.
-- A missing optional legacy RPC is not evidence that the automatic route itself failed.
-- Existing ingest token, policy, Apps Script properties and end-user access require separate verification.
WITH expected(label,signature,route) AS (
 VALUES
 ('atomic_publication','public.beagu_2026_edited_publish_mbti_r6f(uuid,uuid,jsonb,jsonb,jsonb,jsonb)','automatic_publication'),
 ('private_question_snapshot','public.beagu_2026_replace_results_snapshot(jsonb)','private_collection'),
 ('vi13_sheet_storage','public.beagu_2026_vi13_sheet_store_v1(jsonb)','vi13_sheet_push'),
 ('vi13_stage','public.beagu_2026_vi13_stage(jsonb)','legacy_vi13_stage'),
 ('vi13_pending','public.beagu_2026_vi13_pending()','legacy_vi13_pending'),
 ('waterway_heartbeat','public.beagu_2026_waterway_record_run_v1(jsonb)','run_monitoring')
), resolved AS (
 SELECT *,to_regprocedure(signature) AS fn FROM expected
)
-- Keep RPC checks and the table check in one result set. Some SQL clients
-- return only the final statement, which previously hid all six RPC checks.
SELECT now() AT TIME ZONE 'Asia/Seoul' AS checked_kst,label,signature,route,
 CASE WHEN fn IS NULL THEN 'MISSING_SIGNATURE'
 WHEN NOT has_function_privilege('service_role',fn,'EXECUTE') THEN 'SERVICE_PERMISSION_MISSING'
 WHEN has_function_privilege('anon',fn,'EXECUTE') OR has_function_privilege('authenticated',fn,'EXECUTE') THEN 'CLIENT_EXECUTE_PRESENT'
 ELSE 'SERVICE_ONLY_EXECUTE_CHECK_PASSED' END AS status,
 to_regclass('beagu_private.beagu_2026_waterway_runs_v1') IS NOT NULL AS heartbeat_table_exists
FROM resolved ORDER BY label;
