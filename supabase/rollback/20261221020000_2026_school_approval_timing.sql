-- 2026 school results only. Restore the previous 24-hour policy.
-- Preserve installed withdrawal checks missing from the historical CREATE scripts.
-- One atomic statement, no writes to results, grants, holds or approval records.
DO $timing$
DECLARE
  change record;
  fn regprocedure;
  definition text;
  original_acl aclitem[];
  original_owner oid;
BEGIN
  PERFORM set_config('lock_timeout', '3s', true);
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='beagu_school_report_yearly'
      AND policyname='Lv0 manually released annual percentiles only' AND cmd='SELECT'
      AND roles='{anon,authenticated}'::name[] AND permissive='PERMISSIVE'
      AND md5(qual)='4c4dfe40589223e6e78c588ec7b7e588'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='beagu_school_report_yearly'
      AND policyname='beagu_2026_lv0_final_tier_gate' AND cmd='SELECT' AND permissive='RESTRICTIVE'
      AND roles='{anon,authenticated}'::name[]
      AND qual='((survey_year <> 2026) OR beagu_private.beagu_2026_lv0_read_gate(school_id))'
  ) OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.beagu_school_report_yearly'::regclass)
  THEN RAISE EXCEPTION 'School release policy baseline changed'; END IF;

  FOR change IN SELECT * FROM (VALUES
    ('public.beagu_2026_level_release_status()', '6f1ab5c4ebc0e4c01158c18a288ed03b', '2a4a25cdb5d404cc1ccf7ba19d396b74',
     $old$AND (v.level=2 OR e.approved_at<=now()))$old$, $new$AND (v.level=2 OR e.approved_at<=now()-interval '24 hours'))$new$),
    ('public.beagu_2026_level_school_published(text,integer)', '0fca61fc6a72006ded89b90ce180b6e6', 'bc1577cfe594096297a9b3dbbe59c3b1',
     $old$AND (p_level=2 OR r.approved_at<=now())$old$, $new$AND (p_level=2 OR r.approved_at<=now()-interval '24 hours')$new$),
    ('public.beagu_2026_percentile_v13_values(text[],integer)', 'da69728c0d15e0ec2962752eba922ce7', 'c24c95a850db7338fd55e8cc4df1c3ce',
     $old$where d.decision='APPROVE' and d.decided_at<=now()$old$, $new$where d.decision='APPROVE' and d.decided_at<=now()
 and (p_level=2 or d.decided_at<=now()-interval '24 hours')$new$),
    ('public.beagu_2026_released_question_results(text)', 'f5d3150a54c248fc131423a05e313b72', '3b8d103da79fe47d3f9a06a8e716194c',
     $old$and r.approved_at <= now()$old$, $new$and r.approved_at <= now()-interval '24 hours'$new$)
  ) AS v(signature, before_hash, after_hash, old_part, new_part)
  LOOP
    fn := change.signature::regprocedure;
    SELECT pg_get_functiondef(oid), proacl, proowner
      INTO STRICT definition, original_acl, original_owner FROM pg_proc
      WHERE oid=fn AND md5(prosrc)=change.before_hash AND prolang=(SELECT oid FROM pg_language WHERE lanname='sql');
    IF has_function_privilege('anon',fn,'execute') OR has_function_privilege('authenticated',fn,'execute')
       OR NOT has_function_privilege('service_role',fn,'execute') THEN
      RAISE EXCEPTION 'Unexpected release RPC privileges for %',fn;
    END IF;
    EXECUTE replace(definition, change.old_part, change.new_part);
    IF NOT EXISTS (SELECT 1 FROM pg_proc WHERE oid=fn AND md5(prosrc)=change.after_hash
          AND proacl IS NOT DISTINCT FROM original_acl AND proowner=original_owner)
    THEN RAISE EXCEPTION 'Unexpected release RPC change for %',fn; END IF;
  END LOOP;
  ALTER POLICY "Lv0 manually released annual percentiles only"
ON public.beagu_school_report_yearly
USING (
  publication_status = 'PUBLISHED'
  AND privacy_reviewed IS TRUE
  AND (
    (survey_year BETWEEN 2023 AND 2025)
    OR (
      survey_year = 2026
      AND valid_observation_count >= 1
      AND unique_respondents_reviewed IS TRUE
      AND school_identity_reviewed IS TRUE
      AND small_cell_reviewed IS TRUE
      AND differencing_reviewed IS TRUE
      AND manual_release_approved IS TRUE
      AND manual_release_at IS NOT NULL
      AND manual_release_by IS NOT NULL
      AND release_evidence IS NOT NULL
      AND source_status = 'VETTED_2026_RELEASE'
      AND manual_release_at <= now() - interval '24 hours'
      AND updated_at <= now() - interval '24 hours'
    )
  )
);

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='beagu_school_report_yearly'
    AND policyname='Lv0 manually released annual percentiles only' AND md5(qual)='f781f72941176ad619b9bafc4d9536f5')
  THEN RAISE EXCEPTION 'Unexpected annual policy change'; END IF;
END
$timing$;
