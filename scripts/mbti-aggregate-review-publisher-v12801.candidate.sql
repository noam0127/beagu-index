-- R7 ISOLATED REVIEW CANDIDATE ONLY. DO NOT APPLY TO PRODUCTION.
-- Existing signature; ACL must be verified before any authorized application.
-- Reserved review path never changes privateAggregate.publication or enables the reader.
-- SQL runtime validation and atomic reader integration are pending.
CREATE OR REPLACE FUNCTION public.beagu_2026_edited_publish_mbti_r6f(p_actor uuid, p_session uuid, p_rows jsonb, p_comparisons jsonb, p_draft jsonb, p_private jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET work_mem TO '16MB'
 SET statement_timeout TO '30s'
AS $function$
DECLARE result jsonb; start_id bigint; n integer; edition text; bound jsonb; classified integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.beagu_admin_accounts WHERE user_id=p_actor AND enabled AND role='owner') OR NOT coalesce(public.beagu_admin_active_mfa_session(p_actor,p_session),false) THEN RAISE EXCEPTION 'owner MFA required'; END IF;
 -- R7 isolated candidate. SQL NULL registration inputs reserve a review-only action.
 IF p_rows IS NULL AND p_comparisons IS NULL AND p_draft IS NULL AND p_private->>'action'='mbti_aggregate_review_v12801' THEN
  DECLARE
   op text:=p_private->>'operation'; requested text:=p_private->>'edition';
   target jsonb; a jsonb; manifest jsonb; next_manifest jsonb; history jsonb;
   current_digest text; current_revision bigint;
   active_start bigint; active_end bigint; active_n bigint; distinct_ids bigint; valid_ids boolean;
   live_ids text[]; registered_ids text[]; allowed jsonb; entry record; f jsonb; found_count bigint;
  BEGIN
   IF jsonb_typeof(p_private) IS DISTINCT FROM 'object' OR op IS NULL OR op NOT IN ('inspect','approve','revoke')
      OR requested IS NULL OR requested !~ '^2026:[1-9][0-9]*:[1-9][0-9]*$'
      OR octet_length(p_private::text)>65536 THEN RAISE EXCEPTION 'invalid MBTI review request'; END IF;
   IF (op='inspect' AND (p_private-ARRAY['action','operation','edition'])<>'{}'::jsonb)
      OR (op='revoke' AND (p_private-ARRAY['action','operation','edition','expectedRevision','reason'])<>'{}'::jsonb)
      OR (op='approve' AND (p_private-ARRAY['action','operation','edition','expectedRevision','expectedDigest','reason','allowedTypes','consentReviewed','smallCellReviewed','differencingReviewed'])<>'{}'::jsonb)
      THEN RAISE EXCEPTION 'unexpected MBTI review fields'; END IF;
   PERFORM pg_advisory_xact_lock(2026,2026);
   IF NOT EXISTS(SELECT 1 FROM public.beagu_admin_accounts WHERE user_id=p_actor AND enabled AND role='owner')
      OR NOT coalesce(public.beagu_admin_active_mfa_session(p_actor,p_session),false)
      THEN RAISE EXCEPTION 'owner MFA required'; END IF;
   SELECT min(source_row),max(source_row),count(*),count(DISTINCT school_id),coalesce(bool_and(school_id ~ '^[A-Z0-9]{7}$'),false)
   INTO active_start,active_end,active_n,distinct_ids,valid_ids
   FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED';
   IF active_n NOT BETWEEN 1 AND 7000 OR active_end-active_start+1<>active_n OR distinct_ids<>active_n OR NOT valid_ids
      OR requested IS DISTINCT FROM ('2026:'||active_start||':'||active_n) THEN RAISE EXCEPTION 'current edition mismatch'; END IF;
   SELECT payload INTO STRICT target FROM beagu_private.beagu_2026_edition_mbti_r6e
      WHERE edition_start=active_start AND edition_schools=active_n FOR UPDATE;
   a:=target->'privateAggregate';
   IF target->>'edition' IS DISTINCT FROM requested OR a->>'edition' IS DISTINCT FROM requested
      OR a->>'source' IS DISTINCT FROM 'registered_2026_edited_sheet'
      OR a->>'publication' IS DISTINCT FROM 'BLOCKED_PENDING_REVIEW'
      OR jsonb_typeof(a->'scope') IS DISTINCT FROM 'array'
      OR jsonb_typeof(a->'aggregates') IS DISTINCT FROM 'object'
      OR jsonb_typeof(target->'schools') IS DISTINCT FROM 'object'
      THEN RAISE EXCEPTION 'invalid current aggregate'; END IF;
   -- Canonical database JSONB text; same algorithm must be used in the future reader.
   current_digest:=encode(sha256(convert_to(jsonb_build_object('edition',target->'edition','asOf',target->'asOf','schools',target->'schools','privateAggregate',a)::text,'UTF8')),'hex');
   manifest:=target->'aggregateReviewV12801';
   history:=coalesce(target->'aggregateReviewHistoryV12801','[]'::jsonb);
   IF jsonb_typeof(history) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid review history'; END IF;
   IF manifest IS NULL THEN
      IF jsonb_array_length(history)<>0 THEN RAISE EXCEPTION 'missing review manifest'; END IF;
      current_revision:=0;
   ELSE
      IF jsonb_typeof(manifest) IS DISTINCT FROM 'object' OR coalesce(manifest->>'revision','') !~ '^[1-9][0-9]{0,8}$'
         OR manifest->>'edition' IS DISTINCT FROM requested OR coalesce(manifest->>'decision','') NOT IN ('APPROVED','REVOKED')
         THEN RAISE EXCEPTION 'invalid review manifest'; END IF;
      current_revision:=(manifest->>'revision')::bigint;
      IF jsonb_array_length(history)<>current_revision OR history->-1 IS DISTINCT FROM manifest
         THEN RAISE EXCEPTION 'review history mismatch'; END IF;
   END IF;
   IF op='inspect' THEN RETURN jsonb_build_object('ok',true,'edition',requested,'revision',current_revision,'contentDigest',current_digest,'decision',coalesce(manifest->>'decision','PENDING'),'publicationEnabled',false); END IF;
   IF jsonb_typeof(p_private->'expectedRevision') IS DISTINCT FROM 'number'
      OR coalesce(p_private->>'expectedRevision','') !~ '^(0|[1-9][0-9]{0,8})$'
      OR (p_private->>'expectedRevision')::bigint<>current_revision
      OR jsonb_typeof(p_private->'reason') IS DISTINCT FROM 'string'
      OR length(trim(p_private->>'reason')) NOT BETWEEN 12 AND 500 OR (p_private->>'reason') ~ '[<>]'
      THEN RAISE EXCEPTION 'stale or invalid review'; END IF;
   IF op='approve' THEN
     IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace WHERE ns.nspname='public' AND p.proname='beagu_2026_auto_hidden_ids')
        THEN RAISE EXCEPTION 'automatic hold gate review required'; END IF;
     IF current_revision>=1000 OR p_private->>'expectedDigest' IS DISTINCT FROM current_digest
        OR p_private->'consentReviewed' IS DISTINCT FROM 'true'::jsonb
        OR p_private->'smallCellReviewed' IS DISTINCT FROM 'true'::jsonb
        OR p_private->'differencingReviewed' IS DISTINCT FROM 'true'::jsonb
        THEN RAISE EXCEPTION 'review incomplete'; END IF;
     SELECT array_agg(s.school_id ORDER BY s.school_id) INTO live_ids
     FROM public.beagu_edited_school_rows s
     WHERE s.survey_year=2026 AND s.source_tab='2026 최종 편집본' AND s.release_status='APPROVED'
       AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=s.school_id AND h.active)
       AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_percentile_v13_decisions d
          WHERE d.school_id=s.school_id AND d.access_level IN (1,2) AND d.id=(SELECT d2.id FROM beagu_private.beagu_2026_percentile_v13_decisions d2 WHERE d2.school_id=d.school_id AND d2.access_level=d.access_level ORDER BY d2.decided_at DESC,d2.id DESC LIMIT 1) AND d.decision='REVOKE');
     SELECT array_agg(v ORDER BY v) INTO registered_ids FROM jsonb_array_elements_text(a->'scope') v;
     IF live_ids IS NULL OR registered_ids IS DISTINCT FROM live_ids OR cardinality(registered_ids)<>active_n
        OR EXISTS(SELECT 1 FROM unnest(registered_ids) id WHERE id IS NULL OR id !~ '^[A-Z0-9]{7}$' OR NOT (target->'schools' ? id))
        THEN RAISE EXCEPTION 'aggregate scope changed'; END IF;
     allowed:=p_private->'allowedTypes';
     IF jsonb_typeof(allowed) IS DISTINCT FROM 'object' OR allowed='{}'::jsonb
        OR (SELECT count(*) FROM jsonb_object_keys(allowed))>16 THEN RAISE EXCEPTION 'invalid allowed types'; END IF;
     FOR entry IN SELECT key,value FROM jsonb_each(allowed) LOOP
       IF entry.key !~ '^[EI][SN][TF][JP]$' OR NOT (a->'aggregates' ? entry.key)
          OR jsonb_typeof(entry.value) IS DISTINCT FROM 'object'
          OR NOT(entry.value ?& ARRAY['satisfaction','retention','features'])
          OR (entry.value-ARRAY['satisfaction','retention','features'])<>'{}'::jsonb
          OR jsonb_typeof(entry.value->'satisfaction') IS DISTINCT FROM 'boolean'
          OR jsonb_typeof(entry.value->'retention') IS DISTINCT FROM 'boolean'
          OR jsonb_typeof(entry.value->'features') IS DISTINCT FROM 'array'
          THEN RAISE EXCEPTION 'invalid permitted fields'; END IF;
       IF jsonb_array_length(entry.value->'features')>12
          OR (entry.value->'satisfaction'='true'::jsonb AND NOT coalesce(a->'aggregates'->entry.key->'metrics' ? 'Q49_1',false))
          OR (entry.value->'retention'='true'::jsonb AND NOT coalesce(a->'aggregates'->entry.key->'metrics' ? 'Q49_2',false))
          THEN RAISE EXCEPTION 'unavailable permitted metric'; END IF;
       IF (SELECT count(DISTINCT v) FROM jsonb_array_elements(entry.value->'features') v)<>jsonb_array_length(entry.value->'features') THEN RAISE EXCEPTION 'duplicate permitted feature'; END IF;
       FOR f IN SELECT value FROM jsonb_array_elements(entry.value->'features') LOOP
         IF jsonb_typeof(f) IS DISTINCT FROM 'object' OR NOT(f ?& ARRAY['questionId','row','choice'])
            OR (f-ARRAY['questionId','row','choice'])<>'{}'::jsonb
            OR coalesce(f->>'questionId','') !~ '^Q(0[1-9]|[1-4][0-9])$'
            OR f->>'questionId' IN ('Q19','Q20','Q31','Q50','Q51')
            OR jsonb_typeof(f->'row') IS DISTINCT FROM 'number' OR coalesce(f->>'row','') !~ '^(-1|0|[1-9][0-9]?|100)$'
            OR jsonb_typeof(f->'choice') IS DISTINCT FROM 'string' OR length(f->>'choice') NOT BETWEEN 1 AND 200
            OR f->>'choice' ~ '(^기타($|[[:space:]:(])|[<>])'
            THEN RAISE EXCEPTION 'invalid permitted feature'; END IF;
         SELECT count(*) INTO found_count FROM jsonb_array_elements(a->'aggregates'->entry.key->'questions') q
            CROSS JOIN LATERAL jsonb_array_elements(q->'choices') c
            WHERE q->>'questionId'=f->>'questionId' AND q->'row'=f->'row' AND c->>'label'=f->>'choice';
         IF found_count<>1 THEN RAISE EXCEPTION 'unavailable permitted feature'; END IF;
       END LOOP;
     END LOOP;
   ELSE
     IF manifest->>'decision' IS DISTINCT FROM 'APPROVED' THEN RAISE EXCEPTION 'no active review to revoke'; END IF;
     allowed:='{}'::jsonb;
   END IF;
   next_manifest:=jsonb_build_object('revision',current_revision+1,'decision',CASE op WHEN 'approve' THEN 'APPROVED' ELSE 'REVOKED' END,
     'edition',requested,'contentDigest',current_digest,'digestVersion','pg-jsonb-sha256-v1','level',2,
     'actor',p_actor,'reviewedAt',clock_timestamp(),'ownerMfaVerified',true,'reason',trim(p_private->>'reason'),
     'consentReviewed',op='approve','smallCellReviewed',op='approve','differencingReviewed',op='approve','allowedTypes',allowed);
   UPDATE beagu_private.beagu_2026_edition_mbti_r6e
     SET payload=jsonb_set(jsonb_set(payload,'{aggregateReviewV12801}',next_manifest,true),'{aggregateReviewHistoryV12801}',history||jsonb_build_array(next_manifest),true)
     WHERE edition_start=active_start AND edition_schools=active_n AND payload=target;
   IF NOT FOUND THEN RAISE EXCEPTION 'review write conflict'; END IF;
   RETURN jsonb_build_object('ok',true,'edition',requested,'revision',current_revision+1,'decision',next_manifest->>'decision','publicationEnabled',false);
  END;
 END IF;
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_typeof(p_private) IS DISTINCT FROM 'object' OR jsonb_typeof(p_draft->'schools') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid aggregate draft'; END IF;
 n:=jsonb_array_length(p_rows);
 IF n NOT BETWEEN 1 AND 7000 OR octet_length(p_private::text)>20000000 OR NOT(p_private ?& ARRAY['source','year','edition','asOf','schoolCount','scope','publication','aggregates']) OR (p_private-ARRAY['source','year','edition','asOf','schoolCount','scope','publication','aggregates'])<>'{}'::jsonb OR p_private->>'source' IS DISTINCT FROM 'registered_2026_edited_sheet' OR p_private->'year' IS DISTINCT FROM '2026'::jsonb OR p_private->'edition' IS DISTINCT FROM 'null'::jsonb OR p_private->'asOf' IS DISTINCT FROM p_draft->'asOf' OR p_private->'schoolCount' IS DISTINCT FROM to_jsonb(n) OR p_private->>'publication' IS DISTINCT FROM 'BLOCKED_PENDING_REVIEW' OR jsonb_typeof(p_private->'scope') IS DISTINCT FROM 'array' OR jsonb_typeof(p_private->'aggregates') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid aggregate draft'; END IF;
 IF jsonb_array_length(p_private->'scope')<>n OR (SELECT count(DISTINCT v) FROM jsonb_array_elements_text(p_private->'scope') v)<>n OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(p_private->'scope') v WHERE v !~ '^[A-Z0-9]{7}$' OR NOT (p_draft->'schools' ? v)) THEN RAISE EXCEPTION 'aggregate scope mismatch'; END IF;
 SELECT count(*) INTO classified FROM jsonb_each(p_draft->'schools') s WHERE s.value->>'status'='published';
 IF EXISTS(SELECT 1 FROM jsonb_each(p_private->'aggregates') a WHERE a.key !~ '^[EI][SN][TF][JP]$' OR jsonb_typeof(a.value) IS DISTINCT FROM 'object' OR NOT(a.value ?& ARRAY['status','year','edition','asOf','type','schools','classifiedSchools','metrics','questions']) OR (a.value-ARRAY['status','year','edition','asOf','type','schools','classifiedSchools','metrics','questions'])<>'{}'::jsonb OR a.value->>'status' IS DISTINCT FROM 'published' OR a.value->>'type' IS DISTINCT FROM a.key OR a.value->'year' IS DISTINCT FROM '2026'::jsonb OR a.value->'edition' IS DISTINCT FROM 'null'::jsonb OR a.value->'asOf' IS DISTINCT FROM p_draft->'asOf' OR a.value->'classifiedSchools' IS DISTINCT FROM to_jsonb(classified) OR a.value->'schools' IS DISTINCT FROM (SELECT to_jsonb(count(*)) FROM jsonb_each(p_draft->'schools') s WHERE s.value->>'type'=a.key) OR jsonb_typeof(a.value->'metrics') IS DISTINCT FROM 'object' OR jsonb_typeof(a.value->'questions') IS DISTINCT FROM 'array') THEN RAISE EXCEPTION 'invalid aggregate type'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_private->'aggregates') a WHERE (a.value->>'schools')::numeric<10 OR (a.value->>'schools')::numeric>n-10) THEN RAISE EXCEPTION 'small aggregate group'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_private->'aggregates') a CROSS JOIN LATERAL jsonb_each(a.value->'metrics') m WHERE m.key NOT IN ('Q01','Q04','Q05','Q06','Q07','Q10','Q11','Q49_1','Q49_2') OR jsonb_typeof(m.value) IS DISTINCT FROM 'object' OR NOT(m.value ?& ARRAY['schools','mean','overall']) OR (m.value-ARRAY['schools','mean','overall'])<>'{}'::jsonb OR jsonb_typeof(m.value->'schools') IS DISTINCT FROM 'number' OR jsonb_typeof(m.value->'mean') IS DISTINCT FROM 'number' OR jsonb_typeof(m.value->'overall') IS DISTINCT FROM 'number') THEN RAISE EXCEPTION 'invalid aggregate metric'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_private->'aggregates') a CROSS JOIN LATERAL jsonb_each(a.value->'metrics') m WHERE (m.value->>'schools')::numeric NOT BETWEEN 10 AND (a.value->>'schools')::numeric OR (m.value->>'schools')::numeric<>trunc((m.value->>'schools')::numeric) OR (m.value->>'mean')::numeric NOT BETWEEN 1 AND 5 OR (m.value->>'overall')::numeric NOT BETWEEN 1 AND 5) THEN RAISE EXCEPTION 'invalid aggregate metric range'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_private->'aggregates') a CROSS JOIN LATERAL jsonb_array_elements(a.value->'questions') q WHERE jsonb_typeof(q) IS DISTINCT FROM 'object' OR NOT(q ?& ARRAY['questionId','row','kind','schools','choices']) OR (q-ARRAY['questionId','row','kind','schools','choices'])<>'{}'::jsonb OR coalesce(q->>'questionId','') !~ '^Q(0[1-9]|[1-4][0-9])$' OR q->>'questionId' IN ('Q19','Q20','Q31','Q50','Q51') OR coalesce(q->>'kind','') NOT IN ('school_weighted_choice_rate','school_weighted_selection_rate') OR jsonb_typeof(q->'row') IS DISTINCT FROM 'number' OR jsonb_typeof(q->'schools') IS DISTINCT FROM 'number' OR jsonb_typeof(q->'choices') IS DISTINCT FROM 'array') THEN RAISE EXCEPTION 'invalid aggregate question'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_private->'aggregates') a CROSS JOIN LATERAL jsonb_array_elements(a.value->'questions') q WHERE (q->>'schools')::numeric NOT BETWEEN 10 AND (a.value->>'schools')::numeric OR (q->>'schools')::numeric<>trunc((q->>'schools')::numeric) OR (q->>'row')::numeric<>trunc((q->>'row')::numeric) OR (q->>'row')::numeric NOT BETWEEN -1 AND 100 OR jsonb_array_length(q->'choices') NOT BETWEEN 1 AND 100) THEN RAISE EXCEPTION 'invalid aggregate question range'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_private->'aggregates') a CROSS JOIN LATERAL jsonb_array_elements(a.value->'questions') q CROSS JOIN LATERAL jsonb_array_elements(q->'choices') c WHERE jsonb_typeof(c) IS DISTINCT FROM 'object' OR NOT(c ?& ARRAY['label','mean','overall']) OR (c-ARRAY['label','mean','overall'])<>'{}'::jsonb OR jsonb_typeof(c->'label') IS DISTINCT FROM 'string' OR length(c->>'label') NOT BETWEEN 1 AND 200 OR c->>'label' ~ '(^기타($|[[:space:]:(])|[<>\r\n])' OR jsonb_typeof(c->'mean') IS DISTINCT FROM 'number' OR jsonb_typeof(c->'overall') IS DISTINCT FROM 'number') THEN RAISE EXCEPTION 'invalid aggregate choice'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_private->'aggregates') a CROSS JOIN LATERAL jsonb_array_elements(a.value->'questions') q CROSS JOIN LATERAL jsonb_array_elements(q->'choices') c WHERE (c->>'mean')::numeric NOT BETWEEN 0 AND 100 OR (c->>'overall')::numeric NOT BETWEEN 0 AND 100) THEN RAISE EXCEPTION 'invalid aggregate choice range'; END IF;
 -- The R6e function acquires the same transaction lock and enforces existing publisher rules.
 -- This is one SQL statement / transaction, not two independently committed API calls.
 result:=public.beagu_2026_edited_publish_mbti_r6e(p_actor,p_session,p_rows,p_comparisons,p_draft);
 edition:=result->>'edition';
 IF result->>'ok' IS DISTINCT FROM 'true' OR edition IS NULL OR edition !~ '^2026:[1-9][0-9]*:[1-9][0-9]*$' OR result->'schools' IS DISTINCT FROM to_jsonb(n) OR split_part(edition,':',3)::integer<>n THEN RAISE EXCEPTION 'aggregate bind failed'; END IF;
 start_id:=split_part(edition,':',2)::bigint;
 SELECT coalesce(jsonb_object_agg(a.key,jsonb_set(a.value,'{edition}',to_jsonb(edition))), '{}'::jsonb) INTO bound FROM jsonb_each(p_private->'aggregates') a;
 bound:=jsonb_set(jsonb_set(p_private,'{edition}',to_jsonb(edition)),'{aggregates}',bound);
 UPDATE beagu_private.beagu_2026_edition_mbti_r6e SET payload=jsonb_set(payload,'{privateAggregate}',bound,true) WHERE edition_start=start_id AND edition_schools=n AND payload->>'edition'=edition AND NOT(payload ? 'privateAggregate');
 IF NOT FOUND THEN RAISE EXCEPTION 'aggregate save failed'; END IF;
 RETURN result;
END $function$;
