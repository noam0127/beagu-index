-- Operator-only, read-only census of stored 2026 school-code cohorts.
-- Run as one SELECT in a read-only transaction with a short statement timeout.
-- Outputs aggregate counts/timestamps only, never school IDs, answers or keys.
-- Exact stored codes are compared; no trimming, padding, aliasing or repair.
-- These stores have different timestamps and meanings. Membership overlap is
-- not evidence of a common source revision, publication eligibility or access.
-- Coverage repeats a school for each question/subitem: repeated rows there are
-- expected and must not be reported as duplicate schools or duplicate responses.
-- Invariants below check count accounting only; even empty sets can satisfy them.
WITH sources(source) AS (
 VALUES ('qa_staging'),('question_snapshot'),('question_coverage'),
        ('vi13_sheet'),('registered_edition')
), vi13_envelopes AS (
 SELECT generated_at,
   CASE WHEN jsonb_typeof(values_json)='array' THEN values_json
        ELSE '[]'::jsonb END AS cells,
   coalesce(jsonb_typeof(values_json)='array',false) AS is_array
 FROM beagu_private.beagu_2026_vi13_sheet_snapshot_v1
), vi13_shape AS (
 SELECT *,
   coalesce(is_array AND jsonb_array_length(cells)>=2
     AND cells->0->>0='VI13_SYNC_V1'
     AND cells->1='["school_id","school_name","region","percentile","rank","observations","sum_units","flags"]'::jsonb,
     false) AS header_valid,
   CASE WHEN cells->0->>2 ~ '^[0-9]{1,5}$'
     THEN (cells->0->>2)::integer END AS declared_schools
 FROM vi13_envelopes
), vi13_rows AS (
 -- Only the two documented metadata/header positions are excluded.
 -- Invalid data codes remain in the census instead of being filtered away.
 SELECT s.generated_at,a.cell,
   CASE WHEN jsonb_typeof(a.cell)='array' THEN a.cell->>0 END AS school_id
 FROM vi13_shape s
 CROSS JOIN LATERAL jsonb_array_elements(s.cells) WITH ORDINALITY a(cell,position)
 WHERE a.position>2
), raw_codes AS (
 SELECT 'qa_staging'::text AS source,school_id::text,updated_at AS observed_at
 FROM public.beagu_2026_qa_ingest_staging WHERE survey_year=2026
 UNION ALL
 -- This table is year-specific and has no survey_year column.
 SELECT 'question_snapshot',school_id::text,source_snapshot_at
 FROM public.beagu_2026_results_snapshot
 UNION ALL
 SELECT 'question_coverage',school_id::text,updated_at
 FROM beagu_private.beagu_2026_question_coverage WHERE survey_year=2026
 UNION ALL
 SELECT 'vi13_sheet',school_id,generated_at FROM vi13_rows
 UNION ALL
 SELECT 'registered_edition',school_id::text,imported_at
 FROM public.beagu_edited_school_rows
 WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED'
), assessed AS (
 SELECT r.*,coalesce(r.school_id ~ '^[A-Z0-9]{7}$',false) AS valid_code,
   EXISTS (SELECT 1 FROM public.schools d WHERE d.school_id=r.school_id) AS in_directory
 FROM raw_codes r
), source_stats AS (
 SELECT s.source,count(a.source) AS stored_rows,
   count(a.source) FILTER (WHERE a.valid_code) AS valid_code_rows,
   count(a.source) FILTER (WHERE NOT a.valid_code) AS invalid_code_rows,
   count(DISTINCT a.school_id) FILTER (WHERE a.valid_code) AS distinct_valid_codes,
   count(DISTINCT a.school_id) FILTER (WHERE a.valid_code AND NOT a.in_directory) AS codes_absent_from_directory,
   min(a.observed_at) AS oldest_row_at,max(a.observed_at) AS newest_row_at
 FROM sources s LEFT JOIN assessed a USING(source) GROUP BY s.source
), membership AS (
 SELECT school_id,
   bool_or(source='qa_staging') AS in_qa,
   bool_or(source='question_snapshot') AS in_question_snapshot,
   bool_or(source='question_coverage') AS in_coverage,
   bool_or(source='vi13_sheet') AS in_vi13,
   bool_or(source='registered_edition') AS in_registered,
   bool_or(in_directory) AS in_directory
 FROM assessed WHERE valid_code GROUP BY school_id
), patterns AS (
 SELECT in_qa,in_question_snapshot,in_coverage,in_vi13,in_registered,in_directory,
   count(*) AS schools
 FROM membership
 GROUP BY in_qa,in_question_snapshot,in_coverage,in_vi13,in_registered,in_directory
), differences AS (
 SELECT count(*) FILTER (WHERE in_qa AND NOT in_registered) AS qa_without_registered,
   count(*) FILTER (WHERE in_registered AND NOT in_qa) AS registered_without_qa,
   count(*) FILTER (WHERE in_qa AND NOT in_question_snapshot) AS qa_without_question_snapshot,
   count(*) FILTER (WHERE in_question_snapshot AND NOT in_qa) AS question_snapshot_without_qa,
   count(*) FILTER (WHERE in_qa AND NOT in_coverage) AS qa_without_coverage,
   count(*) FILTER (WHERE in_coverage AND NOT in_qa) AS coverage_without_qa,
   count(*) FILTER (WHERE in_qa AND NOT in_vi13) AS qa_without_vi13,
   count(*) FILTER (WHERE in_vi13 AND NOT in_qa) AS vi13_without_qa
 FROM membership
)
SELECT now() AS checked_at,
 (SELECT count(*) FROM public.schools) AS directory_rows,
 -- Unchanged rows may retain old timestamps. Consult the successful full-sync
 -- watermark separately; neither timestamp by itself proves source freshness.
 (SELECT max(snapshot_at) FROM beagu_private.beagu_2026_results_sync WHERE singleton) AS question_snapshot_sync_at,
 (SELECT jsonb_agg(to_jsonb(s) ORDER BY s.source) FROM source_stats s) AS sources,
 (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY in_qa,in_question_snapshot,in_coverage,in_vi13,in_registered,in_directory),'[]'::jsonb)
   FROM patterns p) AS membership_patterns,
 (SELECT to_jsonb(d) FROM differences d) AS differences,
 jsonb_build_object(
   'snapshots',(SELECT count(*) FROM vi13_shape),
   'invalid_headers',(SELECT count(*) FROM vi13_shape WHERE NOT header_valid),
   'declared_count_mismatches',(SELECT count(*) FROM vi13_shape
      WHERE declared_schools IS DISTINCT FROM greatest(jsonb_array_length(cells)-2,0)),
   'invalid_data_rows',(SELECT count(*) FROM vi13_rows WHERE
      CASE WHEN jsonb_typeof(cell)='array' THEN jsonb_array_length(cell)<>8 ELSE true END),
   'expected_single_snapshot',(SELECT count(*)=1 FROM vi13_shape)
 ) AS vi13_shape,
 jsonb_build_object(
   'source_row_counts_balance',(SELECT bool_and(stored_rows=valid_code_rows+invalid_code_rows) FROM source_stats),
   'patterns_cover_distinct_codes',coalesce((SELECT sum(schools) FROM patterns),0)=(SELECT count(*) FROM membership),
   'qa_registered_partition',
     (SELECT count(*) FROM membership WHERE in_qa)=
       (SELECT count(*) FROM membership WHERE in_qa AND in_registered)+(SELECT qa_without_registered FROM differences)
     AND (SELECT count(*) FROM membership WHERE in_registered)=
       (SELECT count(*) FROM membership WHERE in_qa AND in_registered)+(SELECT registered_without_qa FROM differences)
 ) AS invariants,
 'STORED_CODE_CENSUS_ONLY_NOT_SOURCE_REVISION_OR_PUBLICATION_PROOF'::text AS evidence_scope;
