-- DEV-WC-01 / v1.35.00 (tentative) — development-only candidate, NOT a migration.
-- Never execute against production before approval, verified catalog and transactional API.
-- Existing arcade receipt/total tables are not modified. Counts come from the award ledger.
BEGIN;

CREATE TABLE beagu_private.worldcup_catalogs_v1 (
  version text PRIMARY KEY CHECK (version ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_at timestamptz,
  CHECK (status <> 'approved' OR approved_at IS NOT NULL)
);
CREATE UNIQUE INDEX worldcup_one_approved_catalog_v1
  ON beagu_private.worldcup_catalogs_v1 ((status)) WHERE status = 'approved';

CREATE TABLE beagu_private.worldcup_types_v1 (
  version text NOT NULL REFERENCES beagu_private.worldcup_catalogs_v1(version),
  type_id text NOT NULL CHECK (type_id ~ '^[A-Za-z0-9][A-Za-z0-9_.-]{0,95}$'),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 48),
  culture text NOT NULL CHECK (char_length(btrim(culture)) BETWEEN 1 AND 160),
  work text CHECK (work IS NULL OR char_length(btrim(work)) BETWEEN 1 AND 160),
  life text CHECK (life IS NULL OR char_length(btrim(life)) BETWEEN 1 AND 160),
  strength_codes text[] CHECK (strength_codes IS NULL OR (cardinality(strength_codes) BETWEEN 1 AND 3 AND array_ndims(strength_codes)=1 AND array_lower(strength_codes,1)=1 AND array_position(strength_codes,NULL) IS NULL AND strength_codes <@ ARRAY['teacher_autonomy','collegial_support','fair_work','low_admin','small_classes','parent_support','rights_support','comfortable_facilities','good_equipment','convenient_commute','predictable_hours','rest_space','head_support','respectful_management','safe_dissent','colleague_responsibility','admin_office_cooperation','support_staff_cooperation','student_support_team','student_separation_support','parent_complaint_support','leave_respect','work_life_boundary','studyroom_massage_chair','studyroom_ice_dispenser','studyroom_coffee_machine','ample_parking','individual_dual_monitor','usable_teacher_restroom','classroom_temperature_control','toilet_hot_water','optional_social_trip','participant_only_trip_fee','voluntary_volleyball','electronic_document_only','leave_without_inperson_report','complaint_first_response_team','admin_facility_support','voluntary_vacation_attendance','grade_leader_handles_duties','protected_teacher_contact']::text[])),
  concern_codes text[] CHECK (concern_codes IS NULL OR (cardinality(concern_codes) BETWEEN 1 AND 3 AND array_ndims(concern_codes)=1 AND array_lower(concern_codes,1)=1 AND array_position(concern_codes,NULL) IS NULL AND concern_codes <@ ARRAY['rat_sightings','snake_sightings','water_leaks','aging_facilities','pest_problems','heavy_admin','heavy_parent_complaints','large_classes','long_commute','poor_rights_support','heavy_student_guidance','unfair_work','poor_rest_space','limited_equipment','poor_heating_cooling','staff_conflict','head_role_imbalance','head_duty_avoidance','management_abuse','management_micromanagement','retaliation_pressure','colleague_noncooperation','colleague_bullying','admin_office_work_shifting','support_staff_work_shifting','student_classroom_disruption','student_separation_gap','student_safety_incidents','parent_complaint_response_gap','after_hours_contact','leave_pressure','discriminatory_duties','forced_social_participation','studyroom_storage','double_parking_moves','overnight_social_trip_pressure','nonparticipant_trip_fee','teachers_day_leave_restriction','teachers_day_pizza_pressure','external_document_manual_review','inperson_leave_report','teacher_cctv_management','teacher_toner_purchase','compulsory_weekly_volleyball','vacation_duty_rotation','central_cooling_restriction','no_toilet_hot_water','concentrated_school_events','late_parent_contact','student_guidance_alone','senior_personal_navigation_request','junior_unwanted_informal_speech']::text[])),
  photo_key text CHECK (photo_key IS NULL OR photo_key ~ '^[a-f0-9]{64}

CREATE TABLE beagu_private.worldcup_members_v1 (
  version text NOT NULL,
  type_id text NOT NULL,
  school_id text NOT NULL CHECK (school_id ~ '^[A-Z0-9]{7}$'),
  PRIMARY KEY (version,school_id),
  UNIQUE (version,type_id,school_id),
  FOREIGN KEY (version,type_id)
    REFERENCES beagu_private.worldcup_types_v1(version,type_id)
);
-- The same school belongs to at most one type per version.

CREATE TABLE beagu_private.worldcup_games_v1 (
  game_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Stable verified 2026 challenge identity, not raw bearer token or browser UUID.
  -- Legacy/provisional Lv2 compatibility must be resolved before enabling play.
  owner_visitor_id uuid NOT NULL,
  version text NOT NULL REFERENCES beagu_private.worldcup_catalogs_v1(version),
  draw text[] NOT NULL CHECK (
    array_ndims(draw)=1 AND array_lower(draw,1)=1 AND cardinality(draw)=64
    AND array_position(draw,NULL::text) IS NULL
  ),
  choices text[] NOT NULL DEFAULT ARRAY[]::text[] CHECK (
    cardinality(choices) BETWEEN 0 AND 63
    AND (cardinality(choices)=0 OR (array_ndims(choices)=1 AND array_lower(choices,1)=1))
    AND array_position(choices,NULL::text) IS NULL
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id,version)
);
-- Not a lifetime reward cap: one CURRENT resume pointer per verified actor.
-- A later explicit replay policy may change the pointer, never overwrite old history.
CREATE TABLE beagu_private.worldcup_current_games_v1 (
  owner_visitor_id uuid PRIMARY KEY,
  game_id uuid NOT NULL UNIQUE REFERENCES beagu_private.worldcup_games_v1(game_id)
);

CREATE TABLE beagu_private.worldcup_award_events_v1 (
  game_id uuid PRIMARY KEY,
  version text NOT NULL,
  winner_type_id text NOT NULL,
  school_count integer NOT NULL CHECK (school_count BETWEEN 1 AND 10000),
  awarded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (game_id,version)
    REFERENCES beagu_private.worldcup_games_v1(game_id,version),
  FOREIGN KEY (version,winner_type_id)
    REFERENCES beagu_private.worldcup_types_v1(version,type_id),
  UNIQUE (game_id,version,winner_type_id)
);
CREATE TABLE beagu_private.worldcup_school_awards_v1 (
  game_id uuid NOT NULL,
  version text NOT NULL,
  winner_type_id text NOT NULL,
  school_id text NOT NULL,
  delta smallint NOT NULL DEFAULT 1 CHECK (delta=1),
  PRIMARY KEY (game_id,school_id),
  FOREIGN KEY (game_id,version,winner_type_id)
    REFERENCES beagu_private.worldcup_award_events_v1(game_id,version,winner_type_id),
  FOREIGN KEY (version,winner_type_id,school_id)
    REFERENCES beagu_private.worldcup_members_v1(version,type_id,school_id)
);
CREATE INDEX worldcup_awards_school_v1
  ON beagu_private.worldcup_school_awards_v1(school_id);
-- This composite FK makes a receipt for a losing/nonmember school impossible.
-- A single DB transaction must replay the final choice and insert event + ALL
-- winning members. No separate mutable counter, no personal point awards.

-- No Data API or browser table access. No policies are intentionally defined.
-- Service role is not granted write access by this candidate. A later audited
-- server-only transaction entry point must explicitly grant only its required access.
ALTER TABLE beagu_private.worldcup_catalogs_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_types_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_members_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_games_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_current_games_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_award_events_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_school_awards_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE
  beagu_private.worldcup_catalogs_v1, beagu_private.worldcup_types_v1,
  beagu_private.worldcup_members_v1, beagu_private.worldcup_games_v1,
  beagu_private.worldcup_current_games_v1, beagu_private.worldcup_award_events_v1,
  beagu_private.worldcup_school_awards_v1
FROM PUBLIC, anon, authenticated, service_role;

-- Validate pointer ownership declaratively (the pair must be the same game actor).
ALTER TABLE beagu_private.worldcup_games_v1
  ADD CONSTRAINT worldcup_game_owner_pair_v1 UNIQUE (owner_visitor_id,game_id);
ALTER TABLE beagu_private.worldcup_current_games_v1
  ADD CONSTRAINT worldcup_current_game_owner_v1 FOREIGN KEY (owner_visitor_id,game_id)
  REFERENCES beagu_private.worldcup_games_v1(owner_visitor_id,game_id);

-- Do not edit a type/member set after its version has been approved/withdrawn.
-- Lock the parent so catalog approval and membership edits cannot interleave.
CREATE FUNCTION beagu_private.worldcup_guard_catalog_content_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE v text; s text;
BEGIN
  IF TG_OP='UPDATE' AND NEW.version IS DISTINCT FROM OLD.version THEN
    RAISE EXCEPTION 'WORLD_CUP_VERSION_IMMUTABLE';
  END IF;
  IF TG_OP='DELETE' THEN v:=OLD.version; ELSE v:=NEW.version; END IF;
  SELECT c.status INTO s FROM beagu_private.worldcup_catalogs_v1 c
    WHERE c.version=v FOR UPDATE;
  IF s IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'WORLD_CUP_CATALOG_IMMUTABLE';
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
REVOKE ALL ON FUNCTION beagu_private.worldcup_guard_catalog_content_v1()
  FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER worldcup_guard_types_v1 BEFORE INSERT OR UPDATE OR DELETE
  ON beagu_private.worldcup_types_v1 FOR EACH ROW
  EXECUTE FUNCTION beagu_private.worldcup_guard_catalog_content_v1();
CREATE TRIGGER worldcup_guard_members_v1 BEFORE INSERT OR UPDATE OR DELETE
  ON beagu_private.worldcup_members_v1 FOR EACH ROW
  EXECUTE FUNCTION beagu_private.worldcup_guard_catalog_content_v1();

CREATE FUNCTION beagu_private.worldcup_guard_catalog_state_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE n integer; m integer;
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.status<>'draft' THEN RAISE EXCEPTION 'WORLD_CUP_DRAFT_REQUIRED'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.version IS DISTINCT FROM OLD.version OR
     (OLD.status='approved' AND NEW.status NOT IN ('approved','withdrawn')) OR
     (OLD.status='withdrawn' AND NEW.status<>'withdrawn') THEN
    RAISE EXCEPTION 'WORLD_CUP_INVALID_CATALOG_TRANSITION';
  END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
    SELECT count(*) INTO n FROM beagu_private.worldcup_types_v1 t WHERE t.version=NEW.version;
    SELECT count(*) INTO m FROM beagu_private.worldcup_members_v1 x WHERE x.version=NEW.version;
    IF n<>64 OR m NOT BETWEEN 64 AND 10000 OR EXISTS (
      SELECT 1 FROM beagu_private.worldcup_types_v1 t WHERE t.version=NEW.version
        AND NOT EXISTS (SELECT 1 FROM beagu_private.worldcup_members_v1 x
          WHERE x.version=t.version AND x.type_id=t.type_id)
    ) THEN RAISE EXCEPTION 'WORLD_CUP_INVALID_CATALOG'; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION beagu_private.worldcup_guard_catalog_state_v1()
  FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER worldcup_guard_catalog_state_v1 BEFORE INSERT OR UPDATE
  ON beagu_private.worldcup_catalogs_v1 FOR EACH ROW
  EXECUTE FUNCTION beagu_private.worldcup_guard_catalog_state_v1();

COMMIT;
-- RELEASE BLOCKERS: no production rows, no approved real catalog, no game RPC.
-- Structural checks above are necessary but NOT sufficient for scientific approval,
-- current release eligibility, authorization, replay validation, or full payout.
),
  CHECK (strength_codes IS NULL OR ((cardinality(strength_codes)<2 OR strength_codes[1]<>strength_codes[2]) AND (cardinality(strength_codes)<3 OR (strength_codes[1]<>strength_codes[3] AND strength_codes[2]<>strength_codes[3])))),
  CHECK (concern_codes IS NULL OR ((cardinality(concern_codes)<2 OR concern_codes[1]<>concern_codes[2]) AND (cardinality(concern_codes)<3 OR (concern_codes[1]<>concern_codes[3] AND concern_codes[2]<>concern_codes[3])))),
  PRIMARY KEY (version,type_id)
);

CREATE TABLE beagu_private.worldcup_members_v1 (
  version text NOT NULL,
  type_id text NOT NULL,
  school_id text NOT NULL CHECK (school_id ~ '^[A-Z0-9]{7}$'),
  PRIMARY KEY (version,school_id),
  UNIQUE (version,type_id,school_id),
  FOREIGN KEY (version,type_id)
    REFERENCES beagu_private.worldcup_types_v1(version,type_id)
);
-- The same school belongs to at most one type per version.

CREATE TABLE beagu_private.worldcup_games_v1 (
  game_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Stable verified 2026 challenge identity, not raw bearer token or browser UUID.
  -- Legacy/provisional Lv2 compatibility must be resolved before enabling play.
  owner_visitor_id uuid NOT NULL,
  version text NOT NULL REFERENCES beagu_private.worldcup_catalogs_v1(version),
  draw text[] NOT NULL CHECK (
    array_ndims(draw)=1 AND array_lower(draw,1)=1 AND cardinality(draw)=64
    AND array_position(draw,NULL::text) IS NULL
  ),
  choices text[] NOT NULL DEFAULT ARRAY[]::text[] CHECK (
    cardinality(choices) BETWEEN 0 AND 63
    AND (cardinality(choices)=0 OR (array_ndims(choices)=1 AND array_lower(choices,1)=1))
    AND array_position(choices,NULL::text) IS NULL
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_id,version)
);
-- Not a lifetime reward cap: one CURRENT resume pointer per verified actor.
-- A later explicit replay policy may change the pointer, never overwrite old history.
CREATE TABLE beagu_private.worldcup_current_games_v1 (
  owner_visitor_id uuid PRIMARY KEY,
  game_id uuid NOT NULL UNIQUE REFERENCES beagu_private.worldcup_games_v1(game_id)
);

CREATE TABLE beagu_private.worldcup_award_events_v1 (
  game_id uuid PRIMARY KEY,
  version text NOT NULL,
  winner_type_id text NOT NULL,
  school_count integer NOT NULL CHECK (school_count BETWEEN 1 AND 10000),
  awarded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (game_id,version)
    REFERENCES beagu_private.worldcup_games_v1(game_id,version),
  FOREIGN KEY (version,winner_type_id)
    REFERENCES beagu_private.worldcup_types_v1(version,type_id),
  UNIQUE (game_id,version,winner_type_id)
);
CREATE TABLE beagu_private.worldcup_school_awards_v1 (
  game_id uuid NOT NULL,
  version text NOT NULL,
  winner_type_id text NOT NULL,
  school_id text NOT NULL,
  delta smallint NOT NULL DEFAULT 1 CHECK (delta=1),
  PRIMARY KEY (game_id,school_id),
  FOREIGN KEY (game_id,version,winner_type_id)
    REFERENCES beagu_private.worldcup_award_events_v1(game_id,version,winner_type_id),
  FOREIGN KEY (version,winner_type_id,school_id)
    REFERENCES beagu_private.worldcup_members_v1(version,type_id,school_id)
);
CREATE INDEX worldcup_awards_school_v1
  ON beagu_private.worldcup_school_awards_v1(school_id);
-- This composite FK makes a receipt for a losing/nonmember school impossible.
-- A single DB transaction must replay the final choice and insert event + ALL
-- winning members. No separate mutable counter, no personal point awards.

-- No Data API or browser table access. No policies are intentionally defined.
-- Service role is not granted write access by this candidate. A later audited
-- server-only transaction entry point must explicitly grant only its required access.
ALTER TABLE beagu_private.worldcup_catalogs_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_types_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_members_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_games_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_current_games_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_award_events_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE beagu_private.worldcup_school_awards_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE
  beagu_private.worldcup_catalogs_v1, beagu_private.worldcup_types_v1,
  beagu_private.worldcup_members_v1, beagu_private.worldcup_games_v1,
  beagu_private.worldcup_current_games_v1, beagu_private.worldcup_award_events_v1,
  beagu_private.worldcup_school_awards_v1
FROM PUBLIC, anon, authenticated, service_role;

-- Validate pointer ownership declaratively (the pair must be the same game actor).
ALTER TABLE beagu_private.worldcup_games_v1
  ADD CONSTRAINT worldcup_game_owner_pair_v1 UNIQUE (owner_visitor_id,game_id);
ALTER TABLE beagu_private.worldcup_current_games_v1
  ADD CONSTRAINT worldcup_current_game_owner_v1 FOREIGN KEY (owner_visitor_id,game_id)
  REFERENCES beagu_private.worldcup_games_v1(owner_visitor_id,game_id);

-- Do not edit a type/member set after its version has been approved/withdrawn.
-- Lock the parent so catalog approval and membership edits cannot interleave.
CREATE FUNCTION beagu_private.worldcup_guard_catalog_content_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE v text; s text;
BEGIN
  IF TG_OP='UPDATE' AND NEW.version IS DISTINCT FROM OLD.version THEN
    RAISE EXCEPTION 'WORLD_CUP_VERSION_IMMUTABLE';
  END IF;
  IF TG_OP='DELETE' THEN v:=OLD.version; ELSE v:=NEW.version; END IF;
  SELECT c.status INTO s FROM beagu_private.worldcup_catalogs_v1 c
    WHERE c.version=v FOR UPDATE;
  IF s IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'WORLD_CUP_CATALOG_IMMUTABLE';
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
REVOKE ALL ON FUNCTION beagu_private.worldcup_guard_catalog_content_v1()
  FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER worldcup_guard_types_v1 BEFORE INSERT OR UPDATE OR DELETE
  ON beagu_private.worldcup_types_v1 FOR EACH ROW
  EXECUTE FUNCTION beagu_private.worldcup_guard_catalog_content_v1();
CREATE TRIGGER worldcup_guard_members_v1 BEFORE INSERT OR UPDATE OR DELETE
  ON beagu_private.worldcup_members_v1 FOR EACH ROW
  EXECUTE FUNCTION beagu_private.worldcup_guard_catalog_content_v1();

CREATE FUNCTION beagu_private.worldcup_guard_catalog_state_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE n integer; m integer;
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.status<>'draft' THEN RAISE EXCEPTION 'WORLD_CUP_DRAFT_REQUIRED'; END IF;
    RETURN NEW;
  END IF;
  IF NEW.version IS DISTINCT FROM OLD.version OR
     (OLD.status='approved' AND NEW.status NOT IN ('approved','withdrawn')) OR
     (OLD.status='withdrawn' AND NEW.status<>'withdrawn') THEN
    RAISE EXCEPTION 'WORLD_CUP_INVALID_CATALOG_TRANSITION';
  END IF;
  IF OLD.status='draft' AND NEW.status='approved' THEN
    SELECT count(*) INTO n FROM beagu_private.worldcup_types_v1 t WHERE t.version=NEW.version;
    SELECT count(*) INTO m FROM beagu_private.worldcup_members_v1 x WHERE x.version=NEW.version;
    IF n<>64 OR m NOT BETWEEN 64 AND 10000 OR EXISTS (
      SELECT 1 FROM beagu_private.worldcup_types_v1 t WHERE t.version=NEW.version
        AND NOT EXISTS (SELECT 1 FROM beagu_private.worldcup_members_v1 x
          WHERE x.version=t.version AND x.type_id=t.type_id)
    ) THEN RAISE EXCEPTION 'WORLD_CUP_INVALID_CATALOG'; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION beagu_private.worldcup_guard_catalog_state_v1()
  FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER worldcup_guard_catalog_state_v1 BEFORE INSERT OR UPDATE
  ON beagu_private.worldcup_catalogs_v1 FOR EACH ROW
  EXECUTE FUNCTION beagu_private.worldcup_guard_catalog_state_v1();

COMMIT;
-- RELEASE BLOCKERS: no production rows, no approved real catalog, no game RPC.
-- Structural checks above are necessary but NOT sufficient for scientific approval,
-- current release eligibility, authorization, replay validation, or full payout.
