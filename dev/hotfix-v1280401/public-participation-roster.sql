-- Owner-directed publication of the existence of registered 2026 school data.
-- Keep existing MFA, result access restrictions, archival and withdrawal protections.
DO $patch$
DECLARE def text; target regprocedure; marker text; lock_marker text;
BEGIN
 PERFORM pg_catalog.pg_advisory_xact_lock(2026,2026);
 FOR target,marker,lock_marker IN SELECT * FROM (VALUES
 ('public.beagu_2026_edited_publish_v1(uuid,uuid,jsonb)'::regprocedure,$mark$ return jsonb_build_object('ok',true,'schools',n);$mark$,NULL::text),
 ('public.beagu_2026_civic_hold_school(uuid,uuid,uuid,text,text)'::regprocedure,$mark$ RETURN jsonb_build_object('ok',true,'school_id',f.school_id,'status','HELD');$mark$,NULL::text),
 ('public.beagu_2026_civic_resume_school(uuid,uuid,uuid,text,text)'::regprocedure,$mark$ RETURN jsonb_build_object('ok',true,'status','REVIEWED','school_id',h.school_id);$mark$,NULL::text),
 ('public.beagu_2026_admin_hold_result(text,text,uuid,text)'::regprocedure,$mark$end $function$$mark$,$mark$ select * into strict r from public.beagu_2026_results_snapshot$mark$),
 ('public.beagu_2026_percentile_v13_decide(text,text,numeric,integer,integer,uuid,uuid,text,text)'::regprocedure,$mark$ return jsonb_build_object('ok',true,'scope','PERCENTILE_ONLY','level',p_level,'decision',p_action);$mark$,$mark$ perform pg_advisory_xact_lock(2026,hashtext(p_school||':'||p_level::text));$mark$)
 ) t LOOP
  SELECT pg_catalog.pg_get_functiondef(target) INTO STRICT def;
  IF position('public school presence only' in def)>0 THEN RAISE EXCEPTION 'patch already present: %',target; END IF;
  IF (length(def)-length(replace(def,marker,'')))<>length(marker) THEN RAISE EXCEPTION 'unexpected return anchor: %',target; END IF;
  IF lock_marker IS NOT NULL THEN
   IF (length(def)-length(replace(def,lock_marker,'')))<>length(lock_marker) THEN RAISE EXCEPTION 'unexpected lock anchor: %',target; END IF;
   def:=replace(def,lock_marker,' PERFORM pg_catalog.pg_advisory_xact_lock(2026,2026);'||chr(10)||lock_marker);
  END IF;
  def:=replace(def,marker,$refresh$-- v1.28.04.01: public school presence only; no scores, answers, counts or personal data.
UPDATE public.beagu_home_cumulative_stats h
SET survey_detail_v1 = jsonb_set(coalesce(h.survey_detail_v1,'{}'::jsonb),'{participation2026}',
  jsonb_build_object('scope','public_valid_school_participation_v1','year',2026,'status','complete','revision',md5(roster.ids::text),'schoolIds',roster.ids),true)
FROM (
 SELECT coalesce(jsonb_agg(s.school_id ORDER BY s.school_id),'[]'::jsonb) AS ids
 FROM (
  SELECT DISTINCT e.school_id
  FROM public.beagu_edited_school_rows e
  JOIN public.schools s ON s.school_id=e.school_id AND s.school_kind='초등학교' AND s.status='운영'
  WHERE e.survey_year=2026 AND e.source_tab='2026 최종 편집본' AND e.release_status='APPROVED'
    AND e.school_id ~ '^[A-Z0-9]{7}$'
    AND NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold w WHERE w.school_id=e.school_id AND w.active)
    AND NOT EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (d.access_level) d.decision FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.school_id=e.school_id ORDER BY d.access_level,d.decided_at DESC,d.id DESC) latest WHERE latest.decision='REVOKE')
    AND NOT EXISTS (SELECT 1 FROM (SELECT a.action,a.evidence FROM beagu_private.beagu_2026_results_approval_audit a WHERE a.school_id=e.school_id ORDER BY a.recorded_at DESC,a.id DESC LIMIT 1) latest WHERE latest.action='WITHHELD' AND latest.evidence->>'decision'='HOLD')
 ) s
) roster
WHERE h.id=1;
IF NOT FOUND THEN RAISE EXCEPTION 'public participation row missing'; END IF;$refresh$||chr(10)||marker);
  EXECUTE def;
 END LOOP;
 -- v1.28.04.01: public school presence only; no scores, answers, counts or personal data.
UPDATE public.beagu_home_cumulative_stats h
SET survey_detail_v1 = jsonb_set(coalesce(h.survey_detail_v1,'{}'::jsonb),'{participation2026}',
  jsonb_build_object('scope','public_valid_school_participation_v1','year',2026,'status','complete','revision',md5(roster.ids::text),'schoolIds',roster.ids),true)
FROM (
 SELECT coalesce(jsonb_agg(s.school_id ORDER BY s.school_id),'[]'::jsonb) AS ids
 FROM (
  SELECT DISTINCT e.school_id
  FROM public.beagu_edited_school_rows e
  JOIN public.schools s ON s.school_id=e.school_id AND s.school_kind='초등학교' AND s.status='운영'
  WHERE e.survey_year=2026 AND e.source_tab='2026 최종 편집본' AND e.release_status='APPROVED'
    AND e.school_id ~ '^[A-Z0-9]{7}$'
    AND NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold w WHERE w.school_id=e.school_id AND w.active)
    AND NOT EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (d.access_level) d.decision FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.school_id=e.school_id ORDER BY d.access_level,d.decided_at DESC,d.id DESC) latest WHERE latest.decision='REVOKE')
    AND NOT EXISTS (SELECT 1 FROM (SELECT a.action,a.evidence FROM beagu_private.beagu_2026_results_approval_audit a WHERE a.school_id=e.school_id ORDER BY a.recorded_at DESC,a.id DESC LIMIT 1) latest WHERE latest.action='WITHHELD' AND latest.evidence->>'decision'='HOLD')
 ) s
) roster
WHERE h.id=1;
IF NOT FOUND THEN RAISE EXCEPTION 'public participation row missing'; END IF;
END $patch$;
