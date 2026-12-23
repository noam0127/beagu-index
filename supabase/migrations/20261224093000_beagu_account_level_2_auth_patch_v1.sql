-- Day 3 Auth Patch: allow account_level = 2 and resolve effective member level
BEGIN;

ALTER TABLE IF EXISTS beagu_private.member_short_codes_v2
  DROP CONSTRAINT IF EXISTS member_short_codes_v2_account_level_check;

ALTER TABLE IF EXISTS beagu_private.member_short_codes_v2
  ADD CONSTRAINT member_short_codes_v2_account_level_check
  CHECK (account_level IN (0, 1, 2, 3));

ALTER TABLE IF EXISTS beagu_private.member_login_sessions_v2
  DROP CONSTRAINT IF EXISTS member_login_sessions_v2_account_level_check;

ALTER TABLE IF EXISTS beagu_private.member_login_sessions_v2
  ADD CONSTRAINT member_login_sessions_v2_account_level_check
  CHECK (account_level IN (0, 1, 2, 3));

CREATE OR REPLACE FUNCTION beagu_private.resolve_member_effective_level_v1(
  p_member_id uuid,
  p_session_level integer DEFAULT 0
)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = beagu_private, public
AS $$
  SELECT GREATEST(
    COALESCE(p_session_level, 0),
    COALESCE(public.beagu_member_level_v1(p_member_id), 0)
  );
$$;

COMMIT;
