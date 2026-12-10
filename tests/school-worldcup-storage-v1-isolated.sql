-- Isolated, disposable PostgreSQL only. Run AFTER candidate schema; not a production migration.
-- Roll back all synthetic fixture rows. No real school or user identifiers.
BEGIN;
DO $test$
DECLARE v text:='fixture-wc-v1';
  g uuid:='00000000-0000-4000-8000-000000000001';
  a uuid:='00000000-0000-4000-8000-000000000002';
  b uuid:='00000000-0000-4000-8000-000000000003';
  n integer;
BEGIN
  INSERT INTO beagu_private.worldcup_catalogs_v1(version) VALUES(v);
  BEGIN
    UPDATE beagu_private.worldcup_catalogs_v1 SET status='approved',approved_at=now() WHERE version=v;
    RAISE EXCEPTION 'TEST incomplete catalog approved';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'WORLD_CUP_INVALID_CATALOG' THEN RAISE; END IF;
  END;
  INSERT INTO beagu_private.worldcup_types_v1(version,type_id,name,culture)
    SELECT v,'t'||i,'fixture '||i,'synthetic' FROM generate_series(1,64) i;
  UPDATE beagu_private.worldcup_types_v1 SET strength_codes=ARRAY['small_classes'],concern_codes=ARRAY['rat_sightings','snake_sightings','water_leaks'],photo_key=repeat('a',64) WHERE version=v AND type_id='t1';
  UPDATE beagu_private.worldcup_types_v1 SET strength_codes=ARRAY['head_support','admin_office_cooperation','student_support_team'],concern_codes=ARRAY['management_abuse','admin_office_work_shifting','support_staff_work_shifting'] WHERE version=v AND type_id='t2';
  UPDATE beagu_private.worldcup_types_v1 SET strength_codes=ARRAY['studyroom_massage_chair','ample_parking','studyroom_ice_dispenser'],concern_codes=ARRAY['nonparticipant_trip_fee','teachers_day_leave_restriction','external_document_manual_review'] WHERE version=v AND type_id='t3';
  UPDATE beagu_private.worldcup_types_v1 SET concern_codes=ARRAY['senior_personal_navigation_request','junior_unwanted_informal_speech'] WHERE version=v AND type_id='t4';
  BEGIN
    UPDATE beagu_private.worldcup_types_v1 SET concern_codes=ARRAY['빌런동료'] WHERE version=v AND type_id='t2';
    RAISE EXCEPTION 'TEST raw slang accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    UPDATE beagu_private.worldcup_types_v1 SET concern_codes=ARRAY['rat_sightings','water_leaks','rat_sightings'] WHERE version=v AND type_id='t1';
    RAISE EXCEPTION 'TEST duplicate concern accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    UPDATE beagu_private.worldcup_types_v1 SET strength_codes=ARRAY['small_classes','small_classes'] WHERE version=v AND type_id='t1';
    RAISE EXCEPTION 'TEST duplicate strength accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  BEGIN
    UPDATE beagu_private.worldcup_types_v1 SET photo_key='https://example.invalid/a.webp' WHERE version=v AND type_id='t1';
    RAISE EXCEPTION 'TEST external photo URL accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  INSERT INTO beagu_private.worldcup_members_v1(version,type_id,school_id)
    SELECT v,'t'||i,'Z'||lpad(i::text,6,'0') FROM generate_series(1,64) i;
  INSERT INTO beagu_private.worldcup_members_v1 VALUES(v,'t1','Z000101'),(v,'t1','Z000102');
  BEGIN
    INSERT INTO beagu_private.worldcup_members_v1 VALUES(v,'t2','Z000001');
    RAISE EXCEPTION 'TEST duplicate school accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  UPDATE beagu_private.worldcup_catalogs_v1 SET status='approved',approved_at=now() WHERE version=v;
  BEGIN
    UPDATE beagu_private.worldcup_types_v1 SET name='edited' WHERE version=v AND type_id='t1';
    RAISE EXCEPTION 'TEST approved content edited';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'WORLD_CUP_CATALOG_IMMUTABLE' THEN RAISE; END IF;
  END;
  BEGIN
    UPDATE beagu_private.worldcup_types_v1 SET photo_key=repeat('b',64) WHERE version=v AND type_id='t1';
    RAISE EXCEPTION 'TEST approved photo edited';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'WORLD_CUP_CATALOG_IMMUTABLE' THEN RAISE; END IF;
  END;
  INSERT INTO beagu_private.worldcup_games_v1(game_id,owner_visitor_id,version,draw)
    VALUES(g,a,v,ARRAY(SELECT 't'||i FROM generate_series(1,64) i));
  BEGIN
    INSERT INTO beagu_private.worldcup_current_games_v1 VALUES(b,g);
    RAISE EXCEPTION 'TEST foreign actor pointer accepted';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  INSERT INTO beagu_private.worldcup_current_games_v1 VALUES(a,g);
  -- Test ledger constraints directly; this is NOT proof of authorized completed play.
  INSERT INTO beagu_private.worldcup_award_events_v1(game_id,version,winner_type_id,school_count)
    VALUES(g,v,'t1',3);
  INSERT INTO beagu_private.worldcup_school_awards_v1(game_id,version,winner_type_id,school_id)
    SELECT g,v,'t1',school_id FROM beagu_private.worldcup_members_v1 WHERE version=v AND type_id='t1';
  BEGIN
    INSERT INTO beagu_private.worldcup_school_awards_v1(game_id,version,winner_type_id,school_id)
      VALUES(g,v,'t1','Z000002');
    RAISE EXCEPTION 'TEST losing school awarded';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO beagu_private.worldcup_school_awards_v1(game_id,version,winner_type_id,school_id)
      VALUES(g,v,'t1','Z000001');
    RAISE EXCEPTION 'TEST duplicate award accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  BEGIN
    UPDATE beagu_private.worldcup_school_awards_v1 SET delta=2 WHERE game_id=g;
    RAISE EXCEPTION 'TEST delta != 1 accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  SELECT count(*) INTO n FROM beagu_private.worldcup_school_awards_v1 WHERE game_id=g;
  IF n<>3 THEN RAISE EXCEPTION 'TEST unexpected award rows'; END IF;
  UPDATE beagu_private.worldcup_catalogs_v1 SET status='withdrawn' WHERE version=v;
  BEGIN
    UPDATE beagu_private.worldcup_catalogs_v1 SET status='approved' WHERE version=v;
    RAISE EXCEPTION 'TEST withdrawn version reapproved';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'WORLD_CUP_INVALID_CATALOG_TRANSITION' THEN RAISE; END IF;
  END;
END $test$;
ROLLBACK;
