-- v1.28.05 열린 코트 R3. Independent SQL candidate; NOT an applied migration.
-- Apply only with R4 trusted source/projection integration and scope verification.
-- One-time verified survey scope revision in the authenticated server configuration; the service-role boundary is retained.
-- Existing three RPC signatures/ownership/ACL retained; no new RPC or table.
BEGIN;
DO $r3_guard$
BEGIN
 IF md5((SELECT prosrc FROM pg_proc WHERE oid='public.beagu_2026_edited_publish_v1(uuid,uuid,jsonb)'::regprocedure)) IS DISTINCT FROM '8e70d93f3bcb47f6a937bbfa4baa027a'
 OR md5((SELECT prosrc FROM pg_proc WHERE oid='public.beagu_2026_edited_publish_mbti_r6e(uuid,uuid,jsonb,jsonb,jsonb)'::regprocedure)) IS DISTINCT FROM 'b0133b41260a9b9a424a325aa046e2b9'
 OR md5((SELECT prosrc FROM pg_proc WHERE oid='public.beagu_2026_edited_publish_mbti_r6f(uuid,uuid,jsonb,jsonb,jsonb,jsonb)'::regprocedure)) IS DISTINCT FROM '19da2405ed604134d6f2ebbe72ab5312'
 THEN RAISE EXCEPTION 'R3 live function baseline changed'; END IF;
END $r3_guard$;
CREATE OR REPLACE FUNCTION public.beagu_2026_edited_publish_v1(p_actor uuid, p_session uuid, p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer; first_row integer;
begin
 IF NOT coalesce(((p_actor IS NULL AND p_session IS NULL AND current_setting('role',true)='service_role' AND coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role','')='service_role') AND current_setting('beagu.open_court_auto_transaction',true)='v2'),false) THEN
 if not exists(select 1 from public.beagu_admin_accounts where user_id=p_actor and enabled and role='owner') or not coalesce(public.beagu_admin_active_mfa_session(p_actor,p_session),false) then raise exception 'owner MFA required'; end if;
 END IF;
 if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'invalid file';end if;
 n:=jsonb_array_length(p_rows);
 if n not between 1 and 7000 then raise exception 'invalid size';end if;
 if exists(select 1 from jsonb_array_elements(p_rows) r where jsonb_typeof(r)<>'object' or not(r ?& array['school_id','percentile','questions']) or (r-array['school_id','percentile','questions'])<>'{}'::jsonb or coalesce(r->>'school_id','') !~ '^[A-Z0-9]{7}$' or jsonb_typeof(r->'percentile') not in ('number','null') or (jsonb_typeof(r->'percentile')='number' and (r->>'percentile')::numeric not between 0 and 100) or jsonb_typeof(r->'questions')<>'array') then raise exception 'invalid school row';end if;
 if (select count(distinct r->>'school_id') from jsonb_array_elements(p_rows) r)<>n then raise exception 'duplicate school';end if;
 if exists(select 1 from jsonb_array_elements(p_rows) r where not exists(select 1 from public.schools s where s.school_id=r->>'school_id' and s.school_kind='초등학교' and s.status='운영')) then raise exception 'unknown school';end if;
 if exists(select 1 from jsonb_array_elements(p_rows) r cross join lateral jsonb_array_elements(r->'questions') q where jsonb_typeof(q)<>'object' or not(q ?& array['questionId','row','values']) or (q-array['questionId','row','values'])<>'{}'::jsonb or coalesce(q->>'questionId','') !~ '^Q(0[1-9]|[1-4][0-9]|50)$' or q->>'questionId' in ('Q31','Q50') or jsonb_typeof(q->'row')<>'number' or jsonb_typeof(q->'values')<>'array' or jsonb_array_length(q->'values') not between 1 and 25) then raise exception 'invalid question';end if;
 perform pg_advisory_xact_lock(2026,2026);
 select coalesce(max(source_row),1)+1 into first_row from public.beagu_edited_school_rows where survey_year=2026;
 -- Full replacement of visible 2026 edited edition only. Previous rows retained, not deleted.
 update public.beagu_edited_school_rows set release_status='REJECTED' where survey_year=2026 and source_tab='2026 최종 편집본' and release_status='APPROVED';
 insert into public.beagu_edited_school_rows(survey_year,source_row,school_id,original_school_name,original_sido,original_support_office,source_tab,display_values,release_status,reviewed_by,reviewed_at)
 select 2026,first_row+row_number() over(order by s.school_id)-1,s.school_id,s.school_name,s.sido_standard,s.support_office,'2026 최종 편집본',jsonb_build_object('percentile',r->'percentile','questions',r->'questions'),'APPROVED',CASE WHEN coalesce(((p_actor IS NULL AND p_session IS NULL AND current_setting('role',true)='service_role' AND coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role','')='service_role') AND current_setting('beagu.open_court_auto_transaction',true)='v2'),false) THEN 'AUTO:PUBLICATION_POLICY_V2' ELSE p_actor::text END,clock_timestamp()
 from jsonb_array_elements(p_rows) r join public.schools s on s.school_id=r->>'school_id';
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
    AND e.school_id ~ '^[A-Z0-9]{7}
    AND NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold w WHERE w.school_id=e.school_id AND w.active)
    AND NOT EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (d.access_level) d.decision FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.school_id=e.school_id ORDER BY d.access_level,d.decided_at DESC,d.id DESC) latest WHERE latest.decision='REVOKE')
    AND NOT EXISTS (SELECT 1 FROM (SELECT a.action,a.evidence FROM beagu_private.beagu_2026_results_approval_audit a WHERE a.school_id=e.school_id ORDER BY a.recorded_at DESC,a.id DESC LIMIT 1) latest WHERE latest.action='WITHHELD' AND latest.evidence->>'decision'='HOLD')
 ) s
) roster
WHERE h.id=1;
IF NOT FOUND THEN RAISE EXCEPTION 'public participation row missing'; END IF;
 return jsonb_build_object('ok',true,'schools',n);
end $function$;

CREATE OR REPLACE FUNCTION public.beagu_2026_edited_publish_mbti_r6e(p_actor uuid, p_session uuid, p_rows jsonb, p_comparisons jsonb, p_draft jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb; start_id bigint; n integer; edition text; bound jsonb;
BEGIN
 IF NOT coalesce(((p_actor IS NULL AND p_session IS NULL AND current_setting('role',true)='service_role' AND coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role','')='service_role') AND current_setting('beagu.open_court_auto_transaction',true)='v2'),false) THEN
 IF NOT EXISTS(SELECT 1 FROM public.beagu_admin_accounts WHERE user_id=p_actor AND enabled AND role='owner') OR NOT coalesce(public.beagu_admin_active_mfa_session(p_actor,p_session),false) THEN RAISE EXCEPTION 'owner MFA required'; END IF;
 END IF;
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_typeof(p_draft) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid input'; END IF;
 n:=jsonb_array_length(p_rows);
 IF n NOT BETWEEN 1 AND 7000 OR p_draft->>'source' IS DISTINCT FROM 'registered_2026_edited_sheet' OR p_draft->'year' IS DISTINCT FROM '2026'::jsonb OR p_draft->'pending' IS DISTINCT FROM 'true'::jsonb OR p_draft->'edition' IS DISTINCT FROM 'null'::jsonb OR p_draft->'schoolCount' IS DISTINCT FROM to_jsonb(n) OR jsonb_typeof(p_draft->'schools') IS DISTINCT FROM 'object' OR p_draft->'policy'->'aggregateEnabled' IS DISTINCT FROM 'false'::jsonb OR p_draft->'aggregates' IS DISTINCT FROM '{}'::jsonb OR coalesce(p_draft->>'asOf','') !~ '^2026-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'invalid MBTI draft'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_draft->'schools'))<>n OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows) r WHERE NOT (p_draft->'schools' ? (r->>'school_id'))) THEN RAISE EXCEPTION 'MBTI scope mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_draft->'schools') s WHERE jsonb_typeof(s.value)<>'object' OR NOT(s.value ? 'status') OR (coalesce(s.value->>'status','') NOT IN ('published','not_published')) OR (s.value->>'status'='not_published' AND s.value<>'{"status":"not_published"}'::jsonb) OR (s.value->>'status'='published' AND (coalesce(s.value->>'type','') !~ '^[EI][SN][TF][JP]$' OR jsonb_typeof(s.value->'axes') IS DISTINCT FROM 'array' OR (s.value-ARRAY['status','type','axes'])<>'{}'::jsonb))) THEN RAISE EXCEPTION 'invalid school type'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_draft->'schools') s WHERE s.value->>'status'='published' AND jsonb_array_length(s.value->'axes')<>4) THEN RAISE EXCEPTION 'invalid axes length'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_draft->'schools') s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN s.value->>'status'='published' THEN s.value->'axes' ELSE '[]'::jsonb END) WITH ORDINALITY a(v,i) WHERE jsonb_typeof(a.v)<>'object' OR (a.v-ARRAY['key','value'])<>'{}'::jsonb OR a.v->>'key' IS DISTINCT FROM ('Q'||(13+a.i)::text) OR jsonb_typeof(a.v->'value') IS DISTINCT FROM 'number') THEN RAISE EXCEPTION 'invalid axes shape'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_draft->'schools') s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN s.value->>'status'='published' THEN s.value->'axes' ELSE '[]'::jsonb END) WITH ORDINALITY a(v,i) WHERE abs((a.v->>'value')::numeric) NOT BETWEEN 0.5 AND 2 OR substring(s.value->>'type',CASE a.i WHEN 1 THEN 1 WHEN 2 THEN 3 WHEN 3 THEN 2 ELSE 4 END,1) IS DISTINCT FROM CASE a.i WHEN 1 THEN CASE WHEN (a.v->>'value')::numeric>0 THEN 'E' ELSE 'I' END WHEN 2 THEN CASE WHEN (a.v->>'value')::numeric>0 THEN 'T' ELSE 'F' END WHEN 3 THEN CASE WHEN (a.v->>'value')::numeric>0 THEN 'S' ELSE 'N' END ELSE CASE WHEN (a.v->>'value')::numeric>0 THEN 'P' ELSE 'J' END END) THEN RAISE EXCEPTION 'invalid axes direction'; END IF;
 -- Same transaction and lock as existing publication. Exceptions roll back both operations.
 PERFORM pg_advisory_xact_lock(2026,2026);
 IF p_comparisons IS NULL THEN result:=public.beagu_2026_edited_publish_v1(p_actor,p_session,p_rows); ELSE result:=public.beagu_2026_edited_publish_geography_v1(p_actor,p_session,p_rows,p_comparisons); END IF;
 IF result->>'ok' IS DISTINCT FROM 'true' OR result->'schools' IS DISTINCT FROM to_jsonb(n) THEN RAISE EXCEPTION 'edition rejected'; END IF;
 SELECT min(source_row) INTO start_id FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED';
 IF start_id IS NULL OR (SELECT count(*) FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED')<>n THEN RAISE EXCEPTION 'edition mismatch'; END IF;
 edition:='2026:'||start_id||':'||n;
 bound:=jsonb_build_object('edition',edition,'asOf',p_draft->'asOf','schools',p_draft->'schools');
 INSERT INTO beagu_private.beagu_2026_edition_mbti_r6e(edition_start,edition_schools,payload) VALUES(start_id,n,bound);
 RETURN result||jsonb_build_object('edition',edition);
END $function$;

CREATE OR REPLACE FUNCTION public.beagu_2026_edited_publish_mbti_r6f(p_actor uuid, p_session uuid, p_rows jsonb, p_comparisons jsonb, p_draft jsonb, p_private jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET work_mem TO '16MB'
 SET statement_timeout TO '30s'
AS $function$
DECLARE result jsonb; start_id bigint; n integer; edition text; bound jsonb; classified integer; auto_source jsonb; live_start bigint; live_count bigint; live_edition text; automatic boolean:=false;
BEGIN
 automatic:=coalesce((p_actor IS NULL AND p_session IS NULL AND current_setting('role',true)='service_role' AND coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role','')='service_role'),false);
 IF NOT automatic THEN
 IF NOT EXISTS(SELECT 1 FROM public.beagu_admin_accounts WHERE user_id=p_actor AND enabled AND role='owner') OR NOT coalesce(public.beagu_admin_active_mfa_session(p_actor,p_session),false) THEN RAISE EXCEPTION 'owner MFA required'; END IF;
 ELSE
  auto_source:=p_draft->'automaticSource';
  IF jsonb_typeof(auto_source) IS DISTINCT FROM 'object'
    OR NOT (auto_source ?& ARRAY['policyVersion','scopeRevision','sourceRevision','expectedEdition'])
    OR (auto_source-ARRAY['policyVersion','scopeRevision','sourceRevision','expectedEdition'])<>'{}'::jsonb
    OR auto_source->>'policyVersion' IS DISTINCT FROM '2.0'
    OR coalesce(auto_source->>'scopeRevision','') !~ '^[A-Za-z0-9._:-]{1,100}$'
     OR coalesce(auto_source->>'sourceRevision','') !~ '^[a-f0-9]{64}$'
    OR jsonb_typeof(auto_source->'expectedEdition') NOT IN ('string','null')
    OR (jsonb_typeof(auto_source->'expectedEdition')='string' AND auto_source->>'expectedEdition' !~ '^2026:[1-9][0-9]*:[1-9][0-9]*$')
   THEN RAISE EXCEPTION 'automatic source or verified scope contract invalid'; END IF;
  PERFORM pg_advisory_xact_lock(2026,2026);
  SELECT min(source_row),count(*) INTO live_start,live_count FROM public.beagu_edited_school_rows
    WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED';
  live_edition:=CASE WHEN live_count=0 THEN NULL ELSE '2026:'||live_start||':'||live_count END;
  IF live_edition IS DISTINCT FROM auto_source->>'expectedEdition' THEN RAISE EXCEPTION 'automatic edition conflict'; END IF;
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
 IF automatic THEN
  IF EXISTS(SELECT 1 FROM public.beagu_edited_school_rows old
    WHERE old.survey_year=2026 AND old.source_tab='2026 최종 편집본' AND old.release_status='APPROVED'
      AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows) nr WHERE nr->>'school_id'=old.school_id)
      AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=old.school_id AND h.active))
    THEN RAISE EXCEPTION 'automatic edition missing existing school'; END IF;
  PERFORM set_config('beagu.open_court_auto_transaction','v2',true);
 END IF;
 result:=public.beagu_2026_edited_publish_mbti_r6e(p_actor,p_session,p_rows,p_comparisons,p_draft);
 edition:=result->>'edition';
 IF result->>'ok' IS DISTINCT FROM 'true' OR edition IS NULL OR edition !~ '^2026:[1-9][0-9]*:[1-9][0-9]*$' OR result->'schools' IS DISTINCT FROM to_jsonb(n) OR split_part(edition,':',3)::integer<>n THEN RAISE EXCEPTION 'aggregate bind failed'; END IF;
 start_id:=split_part(edition,':',2)::bigint;
 SELECT coalesce(jsonb_object_agg(a.key,jsonb_set(a.value,'{edition}',to_jsonb(edition))), '{}'::jsonb) INTO bound FROM jsonb_each(p_private->'aggregates') a;
 bound:=jsonb_set(jsonb_set(p_private,'{edition}',to_jsonb(edition)),'{aggregates}',bound);
 UPDATE beagu_private.beagu_2026_edition_mbti_r6e SET payload=jsonb_set(payload,'{privateAggregate}',bound,true) WHERE edition_start=start_id AND edition_schools=n AND payload->>'edition'=edition AND NOT(payload ? 'privateAggregate');
 IF NOT FOUND THEN RAISE EXCEPTION 'aggregate save failed'; END IF;
 IF automatic THEN PERFORM set_config('beagu.open_court_auto_transaction','',true); END IF;
 RETURN result;
END $function$;
-- Existing release_requires_review accepts a truthful automated audit actor.
-- Do not alter manual/legacy approval evidence or public read/revocation guards.
COMMIT;


    AND NOT EXISTS (SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold w WHERE w.school_id=e.school_id AND w.active)
    AND NOT EXISTS (SELECT 1 FROM (SELECT DISTINCT ON (d.access_level) d.decision FROM beagu_private.beagu_2026_percentile_v13_decisions d WHERE d.school_id=e.school_id ORDER BY d.access_level,d.decided_at DESC,d.id DESC) latest WHERE latest.decision='REVOKE')
    AND NOT EXISTS (SELECT 1 FROM (SELECT a.action,a.evidence FROM beagu_private.beagu_2026_results_approval_audit a WHERE a.school_id=e.school_id ORDER BY a.recorded_at DESC,a.id DESC LIMIT 1) latest WHERE latest.action='WITHHELD' AND latest.evidence->>'decision'='HOLD')
 ) s
) roster
WHERE h.id=1;
IF NOT FOUND THEN RAISE EXCEPTION 'public participation row missing'; END IF;
 return jsonb_build_object('ok',true,'schools',n);
end $function$;

CREATE OR REPLACE FUNCTION public.beagu_2026_edited_publish_mbti_r6e(p_actor uuid, p_session uuid, p_rows jsonb, p_comparisons jsonb, p_draft jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result jsonb; start_id bigint; n integer; edition text; bound jsonb;
BEGIN
 IF NOT coalesce(((p_actor IS NULL AND p_session IS NULL AND current_setting('role',true)='service_role' AND coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role','')='service_role') AND current_setting('beagu.open_court_auto_transaction',true)='v2'),false) THEN
 IF NOT EXISTS(SELECT 1 FROM public.beagu_admin_accounts WHERE user_id=p_actor AND enabled AND role='owner') OR NOT coalesce(public.beagu_admin_active_mfa_session(p_actor,p_session),false) THEN RAISE EXCEPTION 'owner MFA required'; END IF;
 END IF;
 IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_typeof(p_draft) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid input'; END IF;
 n:=jsonb_array_length(p_rows);
 IF n NOT BETWEEN 1 AND 7000 OR p_draft->>'source' IS DISTINCT FROM 'registered_2026_edited_sheet' OR p_draft->'year' IS DISTINCT FROM '2026'::jsonb OR p_draft->'pending' IS DISTINCT FROM 'true'::jsonb OR p_draft->'edition' IS DISTINCT FROM 'null'::jsonb OR p_draft->'schoolCount' IS DISTINCT FROM to_jsonb(n) OR jsonb_typeof(p_draft->'schools') IS DISTINCT FROM 'object' OR p_draft->'policy'->'aggregateEnabled' IS DISTINCT FROM 'false'::jsonb OR p_draft->'aggregates' IS DISTINCT FROM '{}'::jsonb OR coalesce(p_draft->>'asOf','') !~ '^2026-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'invalid MBTI draft'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_draft->'schools'))<>n OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows) r WHERE NOT (p_draft->'schools' ? (r->>'school_id'))) THEN RAISE EXCEPTION 'MBTI scope mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_draft->'schools') s WHERE jsonb_typeof(s.value)<>'object' OR NOT(s.value ? 'status') OR (coalesce(s.value->>'status','') NOT IN ('published','not_published')) OR (s.value->>'status'='not_published' AND s.value<>'{"status":"not_published"}'::jsonb) OR (s.value->>'status'='published' AND (coalesce(s.value->>'type','') !~ '^[EI][SN][TF][JP]$' OR jsonb_typeof(s.value->'axes') IS DISTINCT FROM 'array' OR (s.value-ARRAY['status','type','axes'])<>'{}'::jsonb))) THEN RAISE EXCEPTION 'invalid school type'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_draft->'schools') s WHERE s.value->>'status'='published' AND jsonb_array_length(s.value->'axes')<>4) THEN RAISE EXCEPTION 'invalid axes length'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_draft->'schools') s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN s.value->>'status'='published' THEN s.value->'axes' ELSE '[]'::jsonb END) WITH ORDINALITY a(v,i) WHERE jsonb_typeof(a.v)<>'object' OR (a.v-ARRAY['key','value'])<>'{}'::jsonb OR a.v->>'key' IS DISTINCT FROM ('Q'||(13+a.i)::text) OR jsonb_typeof(a.v->'value') IS DISTINCT FROM 'number') THEN RAISE EXCEPTION 'invalid axes shape'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_draft->'schools') s CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN s.value->>'status'='published' THEN s.value->'axes' ELSE '[]'::jsonb END) WITH ORDINALITY a(v,i) WHERE abs((a.v->>'value')::numeric) NOT BETWEEN 0.5 AND 2 OR substring(s.value->>'type',CASE a.i WHEN 1 THEN 1 WHEN 2 THEN 3 WHEN 3 THEN 2 ELSE 4 END,1) IS DISTINCT FROM CASE a.i WHEN 1 THEN CASE WHEN (a.v->>'value')::numeric>0 THEN 'E' ELSE 'I' END WHEN 2 THEN CASE WHEN (a.v->>'value')::numeric>0 THEN 'T' ELSE 'F' END WHEN 3 THEN CASE WHEN (a.v->>'value')::numeric>0 THEN 'S' ELSE 'N' END ELSE CASE WHEN (a.v->>'value')::numeric>0 THEN 'P' ELSE 'J' END END) THEN RAISE EXCEPTION 'invalid axes direction'; END IF;
 -- Same transaction and lock as existing publication. Exceptions roll back both operations.
 PERFORM pg_advisory_xact_lock(2026,2026);
 IF p_comparisons IS NULL THEN result:=public.beagu_2026_edited_publish_v1(p_actor,p_session,p_rows); ELSE result:=public.beagu_2026_edited_publish_geography_v1(p_actor,p_session,p_rows,p_comparisons); END IF;
 IF result->>'ok' IS DISTINCT FROM 'true' OR result->'schools' IS DISTINCT FROM to_jsonb(n) THEN RAISE EXCEPTION 'edition rejected'; END IF;
 SELECT min(source_row) INTO start_id FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED';
 IF start_id IS NULL OR (SELECT count(*) FROM public.beagu_edited_school_rows WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED')<>n THEN RAISE EXCEPTION 'edition mismatch'; END IF;
 edition:='2026:'||start_id||':'||n;
 bound:=jsonb_build_object('edition',edition,'asOf',p_draft->'asOf','schools',p_draft->'schools');
 INSERT INTO beagu_private.beagu_2026_edition_mbti_r6e(edition_start,edition_schools,payload) VALUES(start_id,n,bound);
 RETURN result||jsonb_build_object('edition',edition);
END $function$;

CREATE OR REPLACE FUNCTION public.beagu_2026_edited_publish_mbti_r6f(p_actor uuid, p_session uuid, p_rows jsonb, p_comparisons jsonb, p_draft jsonb, p_private jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET work_mem TO '16MB'
 SET statement_timeout TO '30s'
AS $function$
DECLARE result jsonb; start_id bigint; n integer; edition text; bound jsonb; classified integer; auto_source jsonb; live_start bigint; live_count bigint; live_edition text; automatic boolean:=false;
BEGIN
 automatic:=coalesce((p_actor IS NULL AND p_session IS NULL AND current_setting('role',true)='service_role' AND coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role','')='service_role'),false);
 IF NOT automatic THEN
 IF NOT EXISTS(SELECT 1 FROM public.beagu_admin_accounts WHERE user_id=p_actor AND enabled AND role='owner') OR NOT coalesce(public.beagu_admin_active_mfa_session(p_actor,p_session),false) THEN RAISE EXCEPTION 'owner MFA required'; END IF;
 ELSE
  auto_source:=p_draft->'automaticSource';
  IF jsonb_typeof(auto_source) IS DISTINCT FROM 'object'
    OR NOT (auto_source ?& ARRAY['policyVersion','scopeRevision','sourceRevision','expectedEdition'])
    OR (auto_source-ARRAY['policyVersion','scopeRevision','sourceRevision','expectedEdition'])<>'{}'::jsonb
    OR auto_source->>'policyVersion' IS DISTINCT FROM '2.0'
    OR coalesce(auto_source->>'scopeRevision','') !~ '^[A-Za-z0-9._:-]{1,100}$'
     OR coalesce(auto_source->>'sourceRevision','') !~ '^[a-f0-9]{64}$'
    OR jsonb_typeof(auto_source->'expectedEdition') NOT IN ('string','null')
    OR (jsonb_typeof(auto_source->'expectedEdition')='string' AND auto_source->>'expectedEdition' !~ '^2026:[1-9][0-9]*:[1-9][0-9]*$')
   THEN RAISE EXCEPTION 'automatic source or verified scope contract invalid'; END IF;
  PERFORM pg_advisory_xact_lock(2026,2026);
  SELECT min(source_row),count(*) INTO live_start,live_count FROM public.beagu_edited_school_rows
    WHERE survey_year=2026 AND source_tab='2026 최종 편집본' AND release_status='APPROVED';
  live_edition:=CASE WHEN live_count=0 THEN NULL ELSE '2026:'||live_start||':'||live_count END;
  IF live_edition IS DISTINCT FROM auto_source->>'expectedEdition' THEN RAISE EXCEPTION 'automatic edition conflict'; END IF;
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
 IF automatic THEN
  IF EXISTS(SELECT 1 FROM public.beagu_edited_school_rows old
    WHERE old.survey_year=2026 AND old.source_tab='2026 최종 편집본' AND old.release_status='APPROVED'
      AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_rows) nr WHERE nr->>'school_id'=old.school_id)
      AND NOT EXISTS(SELECT 1 FROM beagu_private.beagu_2026_civic_publication_hold h WHERE h.school_id=old.school_id AND h.active))
    THEN RAISE EXCEPTION 'automatic edition missing existing school'; END IF;
  PERFORM set_config('beagu.open_court_auto_transaction','v2',true);
 END IF;
 result:=public.beagu_2026_edited_publish_mbti_r6e(p_actor,p_session,p_rows,p_comparisons,p_draft);
 edition:=result->>'edition';
 IF result->>'ok' IS DISTINCT FROM 'true' OR edition IS NULL OR edition !~ '^2026:[1-9][0-9]*:[1-9][0-9]*$' OR result->'schools' IS DISTINCT FROM to_jsonb(n) OR split_part(edition,':',3)::integer<>n THEN RAISE EXCEPTION 'aggregate bind failed'; END IF;
 start_id:=split_part(edition,':',2)::bigint;
 SELECT coalesce(jsonb_object_agg(a.key,jsonb_set(a.value,'{edition}',to_jsonb(edition))), '{}'::jsonb) INTO bound FROM jsonb_each(p_private->'aggregates') a;
 bound:=jsonb_set(jsonb_set(p_private,'{edition}',to_jsonb(edition)),'{aggregates}',bound);
 UPDATE beagu_private.beagu_2026_edition_mbti_r6e SET payload=jsonb_set(payload,'{privateAggregate}',bound,true) WHERE edition_start=start_id AND edition_schools=n AND payload->>'edition'=edition AND NOT(payload ? 'privateAggregate');
 IF NOT FOUND THEN RAISE EXCEPTION 'aggregate save failed'; END IF;
 IF automatic THEN PERFORM set_config('beagu.open_court_auto_transaction','',true); END IF;
 RETURN result;
END $function$;
-- Existing release_requires_review accepts a truthful automated audit actor.
-- Do not alter manual/legacy approval evidence or public read/revocation guards.
COMMIT;
