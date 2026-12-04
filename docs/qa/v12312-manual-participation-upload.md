# v1.23.12 — manual edited-sheet registration participation roster (REVIEW ONLY)

Status: code candidate, not a migration, not applied. Existing R6f definition, registration adapter and live metadata inspected read-only. The operator requested one public school-year badge, updated only on successful manual registration. No extra trigger, table, column, RPC, library, or automatic deployment.

## Source and atomicity
Use ONLY school_id from the validated registered edition, not the live raw sheet, MBTI classification, percentile, submission count or the level-2 batch. Existing public.beagu_2026_edited_publish_mbti_r6f has owner MFA, the R6e publisher's transaction lock, exact n rows and edition verification, and a private aggregate update before RETURN result. The structural spreadsheet validator requires matched_response_count > 0 for each registered row. A school may have no VI13 score; participation is the approved registered school row, not a score. Existing valid rows and publication/withdrawal policy must be verified at approval. No real IDs are included here.

Existing public.beagu_home_cumulative_stats row id=1 has survey_detail_v1 JSONB; observed NULL. anon/authenticated SELECT granted, UPDATE not granted. No Storage buckets observed. Reuse this JSONB with separate participation2026 member; do not change totals or overwrite daily survey data.

## Proposed insertion (not executable as standalone SQL)
Insert immediately AFTER the existing successful privateAggregate update and IF NOT FOUND guard, BEFORE the final RETURN result in the existing R6f definition. Re-fetch the complete definition and check exact ancestry before applying. Preserve SECURITY DEFINER, owner MFA, search_path, statement timeout and all existing checks/grants.

```sql
IF EXISTS (
 SELECT 1 FROM jsonb_array_elements(p_rows) r
 WHERE jsonb_typeof(r->'school_id') IS DISTINCT FROM 'string'
    OR (r->>'school_id') !~ '^[A-Z0-9]{7}$'
) OR (SELECT count(DISTINCT r->>'school_id') FROM jsonb_array_elements(p_rows) r) <> n
THEN RAISE EXCEPTION 'participation scope invalid'; END IF;

IF EXISTS (
 (SELECT r->>'school_id' FROM jsonb_array_elements(p_rows) r
  EXCEPT SELECT school_id::text FROM public.beagu_edited_school_rows
  WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED')
 UNION ALL
 (SELECT school_id::text FROM public.beagu_edited_school_rows
  WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED'
  EXCEPT SELECT r->>'school_id' FROM jsonb_array_elements(p_rows) r)
) THEN RAISE EXCEPTION 'participation edition mismatch'; END IF;

UPDATE public.beagu_home_cumulative_stats
SET survey_detail_v1=jsonb_set(
 coalesce(survey_detail_v1,'{}'::jsonb),'{participation2026}',
 jsonb_build_object('scope','public_valid_school_participation_v1',
  'year',2026,'status','complete','revision',md5(edition),
  'schoolIds',(SELECT jsonb_agg(id ORDER BY id) FROM
    (SELECT DISTINCT r->>'school_id' AS id FROM jsonb_array_elements(p_rows) r) ids)),
 true)
WHERE id=1 AND (survey_detail_v1 IS NULL OR jsonb_typeof(survey_detail_v1)='object');
IF NOT FOUND THEN RAISE EXCEPTION 'participation snapshot save failed'; END IF;
```

The existing transaction lock serializes manual editions. The roster write is in the same transaction; failure leaves the prior registered edition and roster intact. The opaque revision identifies the edition, not individual responses. Historical years remain the existing static file. On any authorized edition withdrawal, explicitly decide whether the public participation roster must also be withdrawn; do not infer participation from a protected endpoint.

## Coexistence and activation gate
Before applying the R6f insertion, the existing public-count-ingest detail receiver must preserve participation2026 when replacing its own schema/as_of/years. Its incoming validator remains exact. It must compare both prior as_of and prior participation revision (including absence) in the existing conditional update, to prevent a concurrent manual registration being overwritten. The survey page must validate only its three existing detail keys; the optional roster is not a detail snapshot. Keep the disabled detailed-statistics feature disabled. No changes to the existing 15-minute national counts or daily detail schedule.

The public UI candidate reads the existing aggregate row once per document with only the public project key, no session, and accepts only a complete exact roster; absence/error means 2026 unconfirmed. No background retry, local token cache or private projection. Reload/new page gets the last committed manual edition. All levels use the same public record. Server source and read adapter require coordinated approval, real permission and rollback checks before any live application. The old registration path is not changed by this document.

## Verification gates
Use synthetic examples for empty/missing/invalid/duplicate IDs and valid revisions. Validate existing public read role, one request per document, registration success/failure atomicity and concurrent daily-detail update with a non-production fixture before activation. No raw response rows or real roster in this branch. Existing CI and release checks remain mandatory; no merge or deployment.
