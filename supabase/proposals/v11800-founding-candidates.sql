-- APPROVAL PROPOSAL ONLY. Do not run on production without explicit approval.
-- No member assignments, consent changes, table writes or level changes.
BEGIN;
CREATE FUNCTION beagu_private.beagu_founding_candidates_internal_v1(p_actor uuid, p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
  IF p_actor IS NULL OR p_session IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.beagu_admin_accounts a
    WHERE a.user_id=p_actor AND a.enabled IS TRUE AND a.role='owner'
  ) OR public.beagu_admin_active_mfa_session(p_actor,p_session) IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'access_denied' USING ERRCODE='42501';
  END IF;
  WITH eligible AS (
    SELECT u.id, lower(btrim(u.email)) email_key, u.email_confirmed_at,
           i.registered_at, i.identity_count
    FROM auth.users u
    LEFT JOIN LATERAL (
      SELECT min(x.created_at) registered_at,count(*) identity_count
      FROM auth.identities x WHERE x.user_id=u.id AND x.provider='email'
    ) i ON TRUE
    WHERE nullif(btrim(u.email),'') IS NOT NULL
      AND u.email_confirmed_at IS NOT NULL
      AND NOT coalesce(u.is_anonymous,false) AND u.deleted_at IS NULL
      AND NOT EXISTS(SELECT 1 FROM public.beagu_admin_accounts a WHERE a.user_id=u.id)
      AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_admin_owner_approvals_v1 a
                     WHERE lower(btrim(a.email))=lower(btrim(u.email)))
      AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_admin_signup_invites_v1 a
                     WHERE lower(btrim(a.email))=lower(btrim(u.email)))
  ), ranked AS (
    SELECT *,row_number() OVER(ORDER BY registered_at NULLS LAST,id) ordinal,
           count(*) OVER(PARTITION BY registered_at) timestamp_count,
           count(*) OVER(PARTITION BY email_key) email_count
    FROM eligible
  )
  SELECT CASE WHEN count(*)<2
    OR count(*) FILTER(WHERE identity_count<>1 OR registered_at IS NULL OR email_count<>1)>0
    OR count(*) FILTER(WHERE ordinal<=2 AND timestamp_count<>1)>0
  THEN jsonb_build_object('state','unresolved','candidates','[]'::jsonb)
  ELSE jsonb_build_object('state','review_required','candidates',
    jsonb_agg(jsonb_build_object('ordinal',ordinal,'id',id,'registered_at',registered_at)
      ORDER BY ordinal) FILTER(WHERE ordinal<=2))
  END INTO result FROM ranked;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION beagu_private.beagu_founding_candidates_internal_v1(uuid,uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION beagu_private.beagu_founding_candidates_internal_v1(uuid,uuid) TO service_role;
CREATE FUNCTION public.beagu_admin_founding_candidates_v1(p_actor uuid,p_session uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT beagu_private.beagu_founding_candidates_internal_v1(p_actor,p_session);
$$;
REVOKE ALL ON FUNCTION public.beagu_admin_founding_candidates_v1(uuid,uuid)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_admin_founding_candidates_v1(uuid,uuid) TO service_role;
-- Separate read-only participation snapshot. No raw codes or link tokens returned.
CREATE FUNCTION beagu_private.beagu_participation_snapshot_internal_v1(p_actor uuid,p_session uuid,p_page integer,p_participant_no bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb; page_no integer := greatest(1,least(100000,coalesce(p_page,1)));
BEGIN
  IF p_actor IS NULL OR p_session IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.beagu_admin_accounts a
    WHERE a.user_id=p_actor AND a.enabled IS TRUE AND a.role='owner'
  ) OR public.beagu_admin_active_mfa_session(p_actor,p_session) IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'access_denied' USING ERRCODE='42501';
  END IF;
  WITH codes AS (
    SELECT c.participant_no,c.issued_at,
      (SELECT min(d.claimed_at) FROM beagu_private.challenge_device_claims d WHERE d.campaign=c.campaign AND d.visitor_id=c.visitor_id) AS device_claimed_at,
      (SELECT count(*) FROM public.beagu_level_sessions s WHERE s.identity_campaign=c.campaign AND s.identity_visitor_id=c.visitor_id) AS retained_session_count,
      (SELECT min(s.created_at) FROM public.beagu_level_sessions s WHERE s.identity_campaign=c.campaign AND s.identity_visitor_id=c.visitor_id) AS first_retained_session_at,
      (SELECT max(s.created_at) FROM public.beagu_level_sessions s WHERE s.identity_campaign=c.campaign AND s.identity_visitor_id=c.visitor_id) AS last_retained_session_at,
      (SELECT count(*) FROM public.beagu_level_sessions s WHERE s.identity_campaign=c.campaign AND s.identity_visitor_id=c.visitor_id AND s.expires_at>statement_timestamp()) AS unexpired_session_count,
      (SELECT min(p.issued_at) FROM beagu_private.challenge_referral_profiles p WHERE p.campaign=c.campaign AND p.visitor_id=c.visitor_id) AS referral_issued_at,
      (SELECT min(p.upgraded_at) FROM beagu_private.challenge_referral_profiles p WHERE p.campaign=c.campaign AND p.visitor_id=c.visitor_id) AS upgraded_at,
      EXISTS(SELECT 1 FROM beagu_private.challenge_referral_profiles p WHERE p.campaign=c.campaign AND p.visitor_id=c.visitor_id) AS linked,
      EXISTS(SELECT 1 FROM public.beagu_level_sessions s WHERE s.identity_campaign=c.campaign AND s.identity_visitor_id=c.visitor_id) AS retained_session,
      EXISTS(SELECT 1 FROM beagu_private.challenge_device_claims d WHERE d.campaign=c.campaign AND d.visitor_id=c.visitor_id) AS device_claim
    FROM beagu_private.challenge_identity_codes c WHERE c.campaign='2026'
  ), profiles AS (
    SELECT access_level,disabled,upgraded_at,valid_referrals
    FROM beagu_private.challenge_referral_profiles WHERE campaign='2026'
  ), events AS (
    SELECT decision FROM beagu_private.challenge_referral_events WHERE campaign='2026'
  ), funnel AS (
    SELECT stage FROM beagu_private.challenge_referral_funnel_events WHERE campaign='2026'
  ), filtered AS (
    SELECT * FROM codes WHERE p_participant_no IS NULL OR participant_no=p_participant_no
  ), paged AS (
    SELECT * FROM filtered ORDER BY participant_no LIMIT 25 OFFSET ((page_no-1)*25)
  )
  SELECT jsonb_build_object('as_of',statement_timestamp(),'page',page_no,'page_size',25,
    'issued_codes',(SELECT count(*) FROM codes),
    'matched_codes',(SELECT count(*) FROM filtered),
    'participant_no',p_participant_no,
    'linked_codes',(SELECT count(*) FROM codes WHERE linked),
    'retained_session_codes',(SELECT count(*) FROM codes WHERE retained_session),
    'device_claim_codes',(SELECT count(*) FROM codes WHERE device_claim),
    'issued_links',(SELECT count(*) FROM profiles),
    'disabled_links',(SELECT count(*) FROM profiles WHERE disabled),
    'lv2_profiles',(SELECT count(*) FROM profiles WHERE access_level=2),
    'upgrade_records',(SELECT count(*) FROM profiles WHERE upgraded_at IS NOT NULL),
    'valid_referrals',(SELECT coalesce(sum(valid_referrals),0) FROM profiles),
    'credited_events',(SELECT count(*) FROM events WHERE decision='credited'),
    'already_upgraded_events',(SELECT count(*) FROM events WHERE decision='already_upgraded'),
    'pending_events',(SELECT count(*) FROM events WHERE decision='pending_quality_review'),
    'same_device_events',(SELECT count(*) FROM events WHERE decision='same_device'),
    'open_events',(SELECT count(*) FROM funnel WHERE stage='open'),
    'proof_events',(SELECT count(*) FROM funnel WHERE stage='proof'),
    'handoff_events',(SELECT count(*) FROM funnel WHERE stage='handoff'),
    'rows',coalesce((SELECT jsonb_agg(to_jsonb(paged) ORDER BY participant_no) FROM paged),'[]'::jsonb))
  INTO result;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION beagu_private.beagu_participation_snapshot_internal_v1(uuid,uuid,integer,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION beagu_private.beagu_participation_snapshot_internal_v1(uuid,uuid,integer,bigint) TO service_role;
CREATE FUNCTION public.beagu_admin_participation_snapshot_v1(p_actor uuid,p_session uuid,p_page integer,p_participant_no bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT beagu_private.beagu_participation_snapshot_internal_v1(p_actor,p_session,p_page,p_participant_no);
$$;
REVOKE ALL ON FUNCTION public.beagu_admin_participation_snapshot_v1(uuid,uuid,integer,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.beagu_admin_participation_snapshot_v1(uuid,uuid,integer,bigint) TO service_role;

COMMIT;
-- Rollback after reverting Edge Function: DROP FUNCTION public.beagu_admin_founding_candidates_v1(uuid,uuid);
-- DROP FUNCTION beagu_private.beagu_founding_candidates_internal_v1(uuid,uuid);

-- Additional rollback: DROP FUNCTION public.beagu_admin_participation_snapshot_v1(uuid,uuid,integer,bigint);
-- DROP FUNCTION beagu_private.beagu_participation_snapshot_internal_v1(uuid,uuid,integer,bigint);
