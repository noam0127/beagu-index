-- DEV-AICOPY: reuse public.school_search_events and the existing telemetry RPC.
-- Install through the authorized backend migration path BEFORE publishing the UI.
-- No new table, no new API/Edge function, no visitor/AI conversation payload.
-- Existing search_selected/detail_viewed counters retain their separate semantics.
BEGIN;
DO $guard$
DECLARE current_check text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO current_check FROM pg_constraint
  WHERE conrelid='public.school_search_events'::regclass
    AND conname='school_search_events_event_type_check';
  IF current_check IS DISTINCT FROM 'CHECK ((event_type = ANY (ARRAY[''search_confirmed''::text, ''school_selected''::text, ''detail_viewed''::text])))' THEN
    RAISE EXCEPTION 'unexpected existing event type constraint; review concurrent changes';
  END IF;
END
$guard$;
ALTER TABLE public.school_search_events
  DROP CONSTRAINT school_search_events_event_type_check;
ALTER TABLE public.school_search_events
  ADD CONSTRAINT school_search_events_event_type_check
  CHECK (event_type IN ('search_confirmed','school_selected','detail_viewed','ai_prompt_copied'));
CREATE OR REPLACE FUNCTION public.beagu_log_school_search(p_school_id text, p_event_type text, p_viewer_level smallint, p_source_page text, p_action_id uuid, p_visitor uuid)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$WITH request AS (
 SELECT p_school_id AS school_id, p_event_type AS event_type,
        p_viewer_level AS viewer_level, p_source_page AS source_page,
        p_action_id AS action_id, p_visitor AS visitor,
        pg_catalog.date_trunc('hour',pg_catalog.clock_timestamp()) AS bucket
 WHERE p_school_id ~ '^[A-Z0-9]{7}$'
   AND p_event_type IN ('search_confirmed','school_selected','detail_viewed','ai_prompt_copied')
   AND p_source_page IN ('search','search-lv1','search-lv2','school-report')
   AND p_viewer_level = CASE p_source_page
       WHEN 'search-lv1' THEN 1 WHEN 'search-lv2' THEN 2 ELSE 0 END
   AND p_action_id IS NOT NULL AND p_visitor IS NOT NULL
   AND EXISTS(SELECT 1 FROM public.schools
              WHERE school_id=p_school_id AND status='운영')
   AND NOT EXISTS(SELECT 1 FROM public.school_search_events
                  WHERE action_id=p_action_id
                  AND (school_id<>p_school_id OR source_page<>p_source_page))
),
existing AS (
 SELECT 1 AS found
 FROM public.school_search_events e JOIN request r
   ON e.action_id=r.action_id AND e.school_id=r.school_id
   AND e.source_page=r.source_page AND e.event_type=r.event_type
),
quota AS (
 INSERT INTO beagu_private.school_search_limits(bucket,visitor_hash,used)
 SELECT r.bucket,
        pg_catalog.md5(r.visitor::text||s.salt::text||r.bucket::text),1
 FROM request r JOIN beagu_private.school_search_settings s ON s.name='salt'
 WHERE NOT EXISTS(SELECT 1 FROM existing)
 ON CONFLICT(bucket,visitor_hash) DO UPDATE
   SET used=beagu_private.school_search_limits.used+1
 RETURNING used
),
saved AS (
 INSERT INTO public.school_search_events
   (action_id,school_id,event_type,viewer_level,source_page)
 SELECT action_id,school_id,event_type,viewer_level,source_page FROM request
 WHERE EXISTS(SELECT 1 FROM quota WHERE used<=90)
 ON CONFLICT(action_id,event_type) DO NOTHING
 RETURNING true AS success
)
SELECT EXISTS(SELECT 1 FROM existing) OR EXISTS(SELECT 1 FROM saved)$function$
;
COMMIT;
-- Post-install READ-ONLY checks:
-- SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.school_search_events'::regclass AND conname='school_search_events_event_type_check';
-- SELECT pg_get_functiondef('public.beagu_log_school_search(text,text,smallint,text,uuid,uuid)'::regprocedure);
-- Existing beagu_admin_dashboard_v1 search.all_events counts all four allowed types;
-- search.searches, school_selections and detail_entries count their own types only.
-- ai_prompt_copied = all_events - searches - school_selections - detail_entries.
