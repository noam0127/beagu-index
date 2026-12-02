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
COMMIT;
-- Rollback after reverting Edge Function: DROP FUNCTION public.beagu_admin_founding_candidates_v1(uuid,uuid);
-- DROP FUNCTION beagu_private.beagu_founding_candidates_internal_v1(uuid,uuid);
