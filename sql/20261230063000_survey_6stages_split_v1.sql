-- v2.02.37c 로컬 배치 40차 (2026-12-30) — 2026 자체설문 4단계 분할: 총 6단계(STAGE 1~6)
--   석담님 지시(2026-12-30 06:21 KST) "4단계를 쪼개"
--   1단계 Q01~Q13 (+100) · 2단계 Q14~Q27 (+30) · 3단계 Q28~Q37 (+35)
--   4단계 Q38~Q44 (+15) · 5단계 Q45~Q50 (+20) · 6단계 Q51 주관식 (+30/+70/+120)   → 총점 320 동일
--   ※ 운영 DB 미적용 후보. 정오 통합 배포 창(12:00~13:29 KST)에서 SQL → Edge(beagu-survey-api 6단계) → 웹 순서로 적용한다.
--   ※ 되돌리기 정의는 work/v202237/live_fn_defs.json(적용 전 라이브 함수 원문)과 파일 끝 주석 참고.
begin;

-- 1) survey_sessions_v1: stage6_completed_at 추가 · stage CHECK 1..6
alter table beagu_private.survey_sessions_v1 add column if not exists stage6_completed_at timestamptz;
alter table beagu_private.survey_sessions_v1 drop constraint if exists survey_sessions_v1_current_stage_check;
alter table beagu_private.survey_sessions_v1 add constraint survey_sessions_v1_current_stage_check check (current_stage >= 1 and current_stage <= 6);
alter table beagu_private.survey_sessions_v1 drop constraint if exists survey_sessions_v1_highest_stage_completed_check;
alter table beagu_private.survey_sessions_v1 add constraint survey_sessions_v1_highest_stage_completed_check check (highest_stage_completed >= 0 and highest_stage_completed <= 6);

-- 2) 단계 기록·판정·신호 테이블 stage CHECK 1..6
alter table beagu_private.survey_stage_completions_v1 drop constraint if exists survey_stage_completions_v1_stage_check;
alter table beagu_private.survey_stage_completions_v1 add constraint survey_stage_completions_v1_stage_check check (stage >= 1 and stage <= 6);
alter table beagu_private.survey_integrity_verdicts_v1 drop constraint if exists survey_integrity_verdicts_v1_stage_check;
alter table beagu_private.survey_integrity_verdicts_v1 add constraint survey_integrity_verdicts_v1_stage_check check (stage >= 1 and stage <= 6);
alter table beagu_private.survey_integrity_signals_v1 drop constraint if exists survey_integrity_signals_v1_stage_check;
alter table beagu_private.survey_integrity_signals_v1 add constraint survey_integrity_signals_v1_stage_check check (stage >= 1 and stage <= 6);

-- 3) 문항 카탈로그: 2026학년도 행의 단계를 6단계로 다시 나눈다(Q45~Q50 → 5단계, Q51 → 6단계)
--    survey_stage_answers_v1 이 (survey_year, question_id, stage) FK 로 카탈로그를 참조하므로 FK 를 잠시 떼고 저장된 응답의 stage 도 함께 옮긴다.
alter table beagu_private.survey_question_catalog_v1 drop constraint if exists survey_question_catalog_stage_range;
alter table beagu_private.survey_question_catalog_v1 drop constraint if exists survey_question_catalog_v1_stage_check;
alter table beagu_private.survey_stage_answers_v1 drop constraint if exists survey_stage_answers_catalog_fk;
alter table beagu_private.survey_stage_answers_v1 drop constraint if exists survey_stage_answers_v1_stage_check;
update beagu_private.survey_question_catalog_v1
   set stage = 5
 where survey_year = 2026 and question_id in ('Q45','Q46','Q47','Q48','Q49','Q50') and stage = 4;
update beagu_private.survey_question_catalog_v1
   set stage = 6
 where survey_year = 2026 and question_id = 'Q51' and stage = 5;
update beagu_private.survey_stage_answers_v1
   set stage = 5
 where survey_year = 2026 and question_id in ('Q45','Q46','Q47','Q48','Q49','Q50') and stage = 4;
update beagu_private.survey_stage_answers_v1
   set stage = 6
 where survey_year = 2026 and question_id = 'Q51' and stage = 5;
alter table beagu_private.survey_stage_answers_v1 add constraint survey_stage_answers_v1_stage_check check (stage >= 1 and stage <= 6);
alter table beagu_private.survey_stage_answers_v1 add constraint survey_stage_answers_catalog_fk foreign key (survey_year, question_id, stage) references beagu_private.survey_question_catalog_v1(survey_year, question_id, stage);
alter table beagu_private.survey_question_catalog_v1 add constraint survey_question_catalog_v1_stage_check check (stage >= 1 and stage <= 6);
alter table beagu_private.survey_question_catalog_v1 add constraint survey_question_catalog_stage_range check (
  (stage = 1 and question_id >= 'Q01' and question_id <= 'Q13') or
  (stage = 2 and question_id >= 'Q14' and question_id <= 'Q27') or
  (stage = 3 and question_id >= 'Q28' and question_id <= 'Q37') or
  (stage = 4 and question_id >= 'Q38' and question_id <= 'Q44') or
  (stage = 5 and question_id >= 'Q45' and question_id <= 'Q50') or
  (stage = 6 and question_id = 'Q51')
);

-- 4) 포인트 정책: 4단계 35→15, 5단계 신설 20 (총점 320 동일). 6단계 주관식은 기존 stage5_* 주관식 키(stage5_points_max 등)를 그대로 쓴다.
insert into beagu_private.point_policy_v1(policy_key, int_value, description, updated_at)
values
  ('stage4_points', 15, '4스테이지(선택: Q38~Q44, 학교문화 1) 완료 포인트', now()),
  ('stage5_points', 20, '5스테이지(선택: Q45~Q50, 학교문화 종합 2) 완료 포인트', now())
on conflict (policy_key) do update set int_value = excluded.int_value, description = excluded.description, updated_at = now();
update beagu_private.point_policy_v1
   set description = replace(description, '5스테이지', '6스테이지'), updated_at = now()
 where policy_key like 'stage5_%' and policy_key <> 'stage5_points' and description like '%5스테이지%';

-- 5) 포인트 원장: SURVEY_STAGE6 사유 코드 허용
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_reason_code_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_reason_code_check check (reason_code = any (array[
  'SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5','SURVEY_STAGE6',
  'INVITE_VALID','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE','ADMIN_ADJUST','COUPON_LV1','GAME_BALL',
  'STORE_SPEND','REISSUE_LV2','SITE_INVITE','ARCADE_PLAY','STAY_CATCH','SUBJECTIVE_COMMENT'
]));

-- 6) 함수 갱신 (라이브 원문 + 6단계 패치)
;

CREATE OR REPLACE FUNCTION beagu_private.point_award_v1(p_member uuid, p_reason text, p_points integer, p_source_type text, p_source_id text, p_survey_year integer DEFAULT NULL::integer, p_note text DEFAULT ''::text, p_created_by text DEFAULT 'system'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_existing uuid;
  v_id uuid;
  v_total integer;
  v_earned integer;
  v_grant integer;
  v_level smallint;
  v_exp integer;
  v_is_exp boolean;
begin
  if p_member is null then
    return jsonb_build_object('awarded', false, 'outcome', 'missing_member');
  end if;
  if p_points <= 0 then
    return jsonb_build_object('awarded', false, 'outcome', 'non_positive_points');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_member::text, 2614));

  insert into beagu_private.point_accounts_v1(member_id) values (p_member)
  on conflict (member_id) do nothing;

  select id into v_existing from beagu_private.point_ledger_v1
    where reason_code = p_reason and source_type = p_source_type and source_id = p_source_id;
  if found then
    return jsonb_build_object('awarded', false, 'outcome', 'already_awarded', 'ledger_id', v_existing,
                              'total_points', beagu_private.point_total_v1(p_member),
                              'exp_points', beagu_private.point_exp_v1(p_member), 'earned_points', beagu_private.point_earned_v1(p_member),
                              'level', beagu_private.point_level_for_member_v1(p_member));
  end if;

  -- 소급 회원의 같은 연도 1스테이지 중복 적립 금지:
  -- 같은 설문연도에 LEGACY_LV1_GRANT / LEGACY_LV2_UPGRADE 가 있으면 1스테이지 보상은 건너뛴다.
  -- (1스테이지 응답 자체는 계속 가능하고 2~4스테이지 포인트는 정상 적립된다.)
  if p_reason = 'SURVEY_STAGE1' and p_survey_year is not null then
    if exists (
      select 1 from beagu_private.point_ledger_v1 l
      where l.member_id = p_member and l.survey_year = p_survey_year
        and l.reason_code in ('SURVEY_STAGE1', 'LEGACY_LV1_GRANT', 'LEGACY_LV2_UPGRADE')
    ) then
      return jsonb_build_object('awarded', false, 'outcome', 'stage1_already_credited',
                                'total_points', beagu_private.point_total_v1(p_member),
                                'exp_points', beagu_private.point_exp_v1(p_member), 'earned_points', beagu_private.point_earned_v1(p_member),
                                'level', beagu_private.point_level_for_member_v1(p_member));
    end if;
  end if;

  -- v2.02.28p 이원화: 배구공(재화)과 경험치(EXP, 레벨 기준)를 분리한다.
  --   EXP 지급 사유 = 설문 1~6단계 · 적립코드 · 동료 초대(INVITE_VALID·SITE_INVITE) · 소급(LEGACY_*) · 관리자 보정 · 재발급(REISSUE_LV2) · 주관식 댓글(SUBJECTIVE_COMMENT).
  --   게임(ARCADE_PLAY·GAME_BALL) · 체류 배구공(STAY_CATCH)은 배구공만 지급하고 EXP = 0.
  --   기존 Lv.0 상한 99개는 게임·체류 적립이 EXP를 올리지 않게 되어 더이상 필요 없다(배구공만 쌓인다).
  v_grant := p_points;
  v_is_exp := p_reason in ('SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5','SURVEY_STAGE6',
                           'SUBJECTIVE_COMMENT',
                           'COUPON_LV1','INVITE_VALID','SITE_INVITE','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE',
                           'ADMIN_ADJUST','REISSUE_LV2');
  v_exp := case when v_is_exp then v_grant else 0 end;

  begin
    insert into beagu_private.point_ledger_v1
      (member_id, points, exp_points, reason_code, survey_year, source_type, source_id, note, created_by)
    values
      (p_member, v_grant, v_exp, p_reason, p_survey_year, p_source_type, p_source_id,
       coalesce(p_note, ''),
       coalesce(p_created_by, 'system'))
    returning id into v_id;
  exception when unique_violation then
    select id into v_existing from beagu_private.point_ledger_v1
      where reason_code = p_reason and source_type = p_source_type and source_id = p_source_id;
    return jsonb_build_object('awarded', false, 'outcome', 'already_awarded', 'ledger_id', v_existing);
  end;

  v_total := beagu_private.point_total_v1(p_member);
  v_earned := beagu_private.point_earned_v1(p_member);
  v_level := beagu_private.point_level_for_member_v1(p_member);

  -- v2.02.28o: 레벨은 point_level_for_member_v1(설문 1스테이지/적립코드/레거시 게이트) 결과 — 게이트 없이 누적만 쌓이면 0.
  -- 계정 등급(account_level)은 0→1 만 올린다(게이트 통과 시 v_level>=1일 때만).
  -- account_level=2 허용 및 세션 access_level=2 반영은 Day 3 인증 함수 패치와 함께 확장한다.
  if v_level >= 1 then
    update beagu_private.member_short_codes_v2
      set account_level = 1
      where member_id = p_member and not disabled and account_level = 0;
  end if;

  return jsonb_build_object('awarded', true, 'outcome', 'awarded', 'ledger_id', v_id, 'delta', v_grant,
                            'total_points', v_total, 'exp_points', v_exp, 'earned_points', v_earned, 'level', v_level);
end $function$
;

CREATE OR REPLACE FUNCTION public.beagu_survey_submit_stage_v1(p_token_hash text, p_stage integer, p_survey_year integer DEFAULT 2026, p_integrity_gate text DEFAULT 'award'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s beagu_private.survey_sessions_v1%rowtype;
  v_missing text[];
  v_answered integer;
  v_hash text;
  v_ensure jsonb;
  v_member uuid;
  v_before smallint;
  v_points integer;
  v_answer_text text;
  v_award jsonb;
  v_total integer;
  v_level smallint;
  v_completion_id uuid;
  v_invite jsonb := null;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_TOKEN');
  end if;
  if p_stage is null or p_stage < 1 or p_stage > 6 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_STAGE');
  end if;
  -- 무결성 게이트(허용값 외에는 안전하게 기본 적립)
  if p_integrity_gate is null
     or p_integrity_gate not in ('award','award_logged','award_pending_review','withhold_points') then
    p_integrity_gate := 'award';
  end if;

  perform pg_advisory_xact_lock(hashtext('survey_submit:' || p_token_hash), 2612);
  select * into s from beagu_private.survey_sessions_v1
    where survey_year = p_survey_year and respondent_token_sha256 = p_token_hash for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND'); end if;

  -- 이미 이 스테이지가 완료됐으면 멱등 반환
  if exists (select 1 from beagu_private.survey_stage_completions_v1
             where session_id = s.session_id and stage = p_stage) then
    return beagu_private.survey_state_json_v1(s.session_id) ||
           jsonb_build_object('already_completed', true, 'completed_stage', p_stage);
  end if;
  if s.status = 'completed' or s.status = 'abandoned' then
    return jsonb_build_object('ok', false, 'error', 'SESSION_COMPLETED', 'status', s.status);
  end if;
  if p_stage <> s.current_stage then
    return jsonb_build_object('ok', false, 'error', 'STAGE_MISMATCH', 'current_stage', s.current_stage);
  end if;
  if p_stage = 1 and s.school_id is null then
    return jsonb_build_object('ok', false, 'error', 'SCHOOL_REQUIRED');
  end if;

  -- 필수 문항 누락 확인
  select coalesce(array_agg(q.question_id order by q.sort_order), '{}')
    into v_missing
    from beagu_private.survey_question_catalog_v1 q
    where q.survey_year = p_survey_year and q.stage = p_stage and q.required
      and not exists (
        select 1 from beagu_private.survey_stage_answers_v1 a
        where a.session_id = s.session_id and a.question_id = q.question_id
      );
  if coalesce(array_length(v_missing, 1), 0) > 0 then
    return jsonb_build_object('ok', false, 'error', 'ANSWERS_INCOMPLETE', 'missing', to_jsonb(v_missing));
  end if;

  -- 저장된 응답 전수 재검증
  if exists (
    select 1 from beagu_private.survey_stage_answers_v1 a
    join beagu_private.survey_question_catalog_v1 q
      on q.survey_year = a.survey_year and q.question_id = a.question_id
    where a.session_id = s.session_id and q.stage = p_stage
      and not beagu_private.survey_validate_answer_v1(a.survey_year, a.question_id, a.answer)
  ) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ANSWER_PRESENT');
  end if;

  select count(*), encode(extensions.digest(coalesce(string_agg(a.question_id || '=' || a.answer::text, '|' order by a.question_id), ''), 'sha256'), 'hex')
    into v_answered, v_hash
    from beagu_private.survey_stage_answers_v1 a
    join beagu_private.survey_question_catalog_v1 q
      on q.survey_year = a.survey_year and q.question_id = a.question_id
    where a.session_id = s.session_id and q.stage = p_stage;

  -- 포인트 소유자 확보(익명이면 여기서 개인 계정·코드가 생긴다)
  v_ensure := beagu_private.survey_ensure_member_v1(s.session_id, p_token_hash);
  v_member := (v_ensure ->> 'member_id')::uuid;

  v_before := beagu_private.point_level_from_total_v1(beagu_private.point_total_v1(v_member));
  if p_stage = 6 then
    -- 6스테이지 주관식: 저장된 Q51 원문에서 서버가 직접 점수를 계산한다(차등 0/30/70/120).
    select a.answer #>> '{}' into v_answer_text
      from beagu_private.survey_stage_answers_v1 a
      where a.session_id = s.session_id and a.question_id = 'Q51';
    v_points := beagu_private.survey_subjective_score_v1(coalesce(v_answer_text, ''));
  else
    v_points := beagu_private.point_policy_int_v1('stage' || p_stage || '_points');
  end if;

  -- 무결성 게이트: 조작·비교사 의심(withhold_points)이면 응답·완료기록은 저장하되 포인트만 보류한다.
  if p_integrity_gate = 'withhold_points' then
    v_points := 0;
  end if;

  insert into beagu_private.survey_stage_completions_v1
    (session_id, survey_year, stage, answered_count, answers_sha256, points_awarded)
  values
    (s.session_id, p_survey_year, p_stage, v_answered, v_hash, v_points)
  on conflict (session_id, stage) do nothing
  returning session_id into v_completion_id;

  v_award := beagu_private.point_award_v1(
    v_member, 'SURVEY_STAGE' || p_stage, v_points, 'survey_stage',
    s.session_id::text || ':' || p_stage, p_survey_year, '', 'system');

  v_total := beagu_private.point_total_v1(v_member);
  v_level := beagu_private.point_level_from_total_v1(v_total);

  update beagu_private.survey_sessions_v1 set
    highest_stage_completed = greatest(highest_stage_completed, p_stage),
    current_stage = case when p_stage < 6 then p_stage + 1 else current_stage end,
    status = case when p_stage = 6 then 'completed' else status end,
    stage1_completed_at = case when p_stage = 1 then coalesce(stage1_completed_at, now()) else stage1_completed_at end,
    stage2_completed_at = case when p_stage = 2 then coalesce(stage2_completed_at, now()) else stage2_completed_at end,
    stage3_completed_at = case when p_stage = 3 then coalesce(stage3_completed_at, now()) else stage3_completed_at end,
    stage4_completed_at = case when p_stage = 4 then coalesce(stage4_completed_at, now()) else stage4_completed_at end,
    stage5_completed_at = case when p_stage = 5 then coalesce(stage5_completed_at, now()) else stage5_completed_at end,
    stage6_completed_at = case when p_stage = 6 then coalesce(stage6_completed_at, now()) else stage6_completed_at end,
    completed_at = case when p_stage = 6 then coalesce(completed_at, now()) else completed_at end,
    updated_at = now()
  where session_id = s.session_id;

  if p_stage = 1 then
    v_invite := beagu_private.survey_credit_invite_v1(s.session_id);
  end if;

  return beagu_private.survey_state_json_v1(s.session_id) ||
         jsonb_build_object(
           'completed_stage', p_stage,
           'next_stage', case when p_stage < 6 then p_stage + 1 else null end,
           'awarded_points', v_points,
           'award_outcome', v_award ->> 'outcome',
           'delta_total_points', coalesce((v_award ->> 'delta')::int, 0),
           'level_up', v_level > v_before,
           'invite', v_invite,
           'integrity_gate', p_integrity_gate
         );
end $function$
;

CREATE OR REPLACE FUNCTION public.beagu_survey_integrity_record_v1(p_token_hash text, p_stage integer, p_verdict jsonb, p_gate_action text, p_signals jsonb DEFAULT '[]'::jsonb, p_survey_year integer DEFAULT 2026)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_session_id uuid;
  v_verdict_id uuid;
  v_sig        jsonb;
  v_risk       text;
  v_score      integer;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_TOKEN');
  end if;
  if p_stage is null or p_stage < 1 or p_stage > 6 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_STAGE');
  end if;
  if p_gate_action not in ('award','award_logged','award_pending_review','withhold_points') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_GATE_ACTION');
  end if;
  if p_verdict is null or jsonb_typeof(p_verdict) <> 'object' then
    return jsonb_build_object('ok', false, 'error', 'VERDICT_REQUIRED');
  end if;

  select s.session_id into v_session_id
    from beagu_private.survey_sessions_v1 s
   where s.survey_year = p_survey_year and s.respondent_token_sha256 = p_token_hash
   for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND');
  end if;

  v_score := least(100, greatest(0, coalesce((p_verdict ->> 'integrity_score')::int, 0)));
  v_risk  := coalesce(p_verdict ->> 'risk_level', 'normal');
  if v_risk not in ('normal','caution','hold_review','suspect_manipulation','suspect_non_teacher') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_RISK_LEVEL');
  end if;

  insert into beagu_private.survey_integrity_verdicts_v1 (
    survey_year, session_id, stage, engine_version, integrity_score, risk_level,
    axis_low_effort, axis_manipulation, axis_non_teacher, gate_action, reasons, flags
  ) values (
    p_survey_year, v_session_id, p_stage,
    coalesce(p_verdict ->> 'engine_version', 'survey-integrity-v1.0.0'),
    v_score, v_risk,
    least(100, greatest(0, coalesce((p_verdict -> 'axis_scores' ->> 'low_effort')::int, 0))),
    least(100, greatest(0, coalesce((p_verdict -> 'axis_scores' ->> 'manipulation')::int, 0))),
    least(100, greatest(0, coalesce((p_verdict -> 'axis_scores' ->> 'non_teacher')::int, 0))),
    p_gate_action,
    coalesce(p_verdict -> 'reasons', '[]'::jsonb),
    coalesce(p_verdict -> 'flags', '[]'::jsonb)
  )
  on conflict (session_id, stage) do update set
    engine_version    = excluded.engine_version,
    integrity_score   = excluded.integrity_score,
    risk_level        = excluded.risk_level,
    axis_low_effort   = excluded.axis_low_effort,
    axis_manipulation = excluded.axis_manipulation,
    axis_non_teacher  = excluded.axis_non_teacher,
    gate_action       = excluded.gate_action,
    reasons           = excluded.reasons,
    flags             = excluded.flags,
    updated_at        = now()
  returning verdict_id into v_verdict_id;

  -- 신호 배열: [{question_key, dwell_ms, answer_changed_count, client_reported, stage?}]
  if p_signals is not null and jsonb_typeof(p_signals) = 'array' then
    for v_sig in select value from jsonb_array_elements(p_signals) loop
      if (v_sig ->> 'question_key') ~ '^Q[0-5][0-9](#[0-9]+)?$' then
        insert into beagu_private.survey_integrity_signals_v1
          (session_id, survey_year, stage, question_key, dwell_ms, answer_changed_count, client_reported, answered_at)
        values (
          v_session_id, p_survey_year,
          coalesce((v_sig ->> 'stage')::smallint, p_stage::smallint),
          v_sig ->> 'question_key',
          least(86400000, greatest(0, coalesce((v_sig ->> 'dwell_ms')::int, 0))),
          least(100, greatest(0, coalesce((v_sig ->> 'answer_changed_count')::int, 0))),
          coalesce((v_sig ->> 'client_reported')::boolean, true),
          now()
        )
        on conflict (session_id, question_key) do update set
          dwell_ms = greatest(beagu_private.survey_integrity_signals_v1.dwell_ms, excluded.dwell_ms),
          answer_changed_count = greatest(beagu_private.survey_integrity_signals_v1.answer_changed_count, excluded.answer_changed_count),
          answered_at = now();
      end if;
    end loop;
  end if;

  return jsonb_build_object('ok', true, 'verdict_id', v_verdict_id, 'session_id', v_session_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.beagu_survey_integrity_signal_v1(p_token_hash text, p_stage integer, p_question_key text, p_dwell_ms integer DEFAULT 0, p_changed_count integer DEFAULT 0, p_client_reported boolean DEFAULT true, p_survey_year integer DEFAULT 2026)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_session_id uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_TOKEN');
  end if;
  if p_question_key is null or p_question_key !~ '^Q[0-5][0-9](#[0-9]+)?$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_QUESTION_KEY');
  end if;
  select s.session_id into v_session_id
    from beagu_private.survey_sessions_v1 s
   where s.survey_year = p_survey_year and s.respondent_token_sha256 = p_token_hash;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND');
  end if;
  insert into beagu_private.survey_integrity_signals_v1
    (session_id, survey_year, stage, question_key, dwell_ms, answer_changed_count, client_reported, answered_at)
  values (
    v_session_id, p_survey_year,
    case when p_stage between 1 and 6 then p_stage::smallint else null end,
    p_question_key,
    least(86400000, greatest(0, coalesce(p_dwell_ms, 0))),
    least(100, greatest(0, coalesce(p_changed_count, 0))),
    coalesce(p_client_reported, true),
    now()
  )
  on conflict (session_id, question_key) do update set
    dwell_ms = greatest(beagu_private.survey_integrity_signals_v1.dwell_ms, excluded.dwell_ms),
    answer_changed_count = greatest(beagu_private.survey_integrity_signals_v1.answer_changed_count, excluded.answer_changed_count),
    answered_at = now();
  return jsonb_build_object('ok', true);
end $function$
;

CREATE OR REPLACE FUNCTION beagu_private.survey_state_json_v1(p_session_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s beagu_private.survey_sessions_v1%rowtype;
  v_answers jsonb;
  v_completions jsonb;
  v_code text;
  v_total integer := 0;
  v_level smallint := 0;
begin
  select * into s from beagu_private.survey_sessions_v1 where session_id = p_session_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND'); end if;

  select coalesce(jsonb_object_agg(question_id, answer), '{}'::jsonb) into v_answers
    from beagu_private.survey_stage_answers_v1 where session_id = p_session_id;
  select coalesce(jsonb_agg(jsonb_build_object('stage', stage, 'completed_at', completed_at,
                                                'points_awarded', points_awarded) order by stage), '[]'::jsonb)
    into v_completions
    from beagu_private.survey_stage_completions_v1 where session_id = p_session_id;

  if s.member_id is not null then
    v_total := beagu_private.point_total_v1(s.member_id);
    v_level := beagu_private.point_level_from_total_v1(v_total);
    select participation_code into v_code from beagu_private.member_short_codes_v2
      where member_id = s.member_id and not disabled;
    if v_code is null then
      select c.identity_code into v_code
        from beagu_private.member_legacy_identities_v2 li
        join beagu_private.challenge_identity_codes c
          on c.campaign = li.campaign and c.visitor_id = li.visitor_id
        where li.campaign = '2026' and li.member_id = s.member_id
        limit 1;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'session', jsonb_build_object(
      'session_id', s.session_id,
      'survey_year', s.survey_year,
      'status', s.status,
      'current_stage', s.current_stage,
      'highest_stage_completed', s.highest_stage_completed,
      'school_id', s.school_id,
      'member_id', s.member_id,
      'personal_code', v_code,
      'invite_attached', s.invite_id is not null,
      'answers', v_answers,
      'stage_completions', v_completions,
      'started_at', s.started_at,
      'updated_at', s.updated_at,
      'completed_at', s.completed_at
    ),
    'points', jsonb_build_object('total', v_total, 'level', v_level),
    'policy', jsonb_build_object(
      'lv1_threshold', beagu_private.point_policy_int_v1('lv1_threshold'),
      'lv2_threshold', beagu_private.point_policy_int_v1('lv2_threshold'),
      'stages', jsonb_build_array(
        jsonb_build_object('stage', 1, 'points', beagu_private.point_policy_int_v1('stage1_points'),
          'required_questions', (select count(*) from beagu_private.survey_question_catalog_v1
                                 where survey_year = s.survey_year and stage = 1 and required)),
        jsonb_build_object('stage', 2, 'points', beagu_private.point_policy_int_v1('stage2_points'),
          'required_questions', (select count(*) from beagu_private.survey_question_catalog_v1
                                 where survey_year = s.survey_year and stage = 2 and required)),
        jsonb_build_object('stage', 3, 'points', beagu_private.point_policy_int_v1('stage3_points'),
          'required_questions', (select count(*) from beagu_private.survey_question_catalog_v1
                                 where survey_year = s.survey_year and stage = 3 and required)),
        jsonb_build_object('stage', 4, 'points', beagu_private.point_policy_int_v1('stage4_points'),
          'required_questions', (select count(*) from beagu_private.survey_question_catalog_v1
                                 where survey_year = s.survey_year and stage = 4 and required)),
        jsonb_build_object('stage', 5, 'points', beagu_private.point_policy_int_v1('stage5_points'),
          'required_questions', (select count(*) from beagu_private.survey_question_catalog_v1
                                 where survey_year = s.survey_year and stage = 5 and required)),
        jsonb_build_object('stage', 6, 'points', beagu_private.point_policy_int_v1('stage5_points_max'),
          'points_mode', 'subjective',
          'required_questions', (select count(*) from beagu_private.survey_question_catalog_v1
                                 where survey_year = s.survey_year and stage = 6 and required))
      ),
      'subjective_tiers', jsonb_build_array(
        jsonb_build_object('tier', 'invalid', 'label', '무효·성의 없음', 'points', 0, 'min_chars', 0),
        jsonb_build_object('tier', 'basic', 'label', '기본 참여',
          'points', beagu_private.point_policy_int_v1('stage5_basic_points'),
          'min_chars', beagu_private.point_policy_int_v1('stage5_basic_chars')),
        jsonb_build_object('tier', 'faithful', 'label', '충실 서술',
          'points', beagu_private.point_policy_int_v1('stage5_faithful_points'),
          'min_chars', beagu_private.point_policy_int_v1('stage5_faithful_chars')),
        jsonb_build_object('tier', 'deep', 'label', '심층·고품질',
          'points', beagu_private.point_policy_int_v1('stage5_deep_points'),
          'min_chars', beagu_private.point_policy_int_v1('stage5_deep_chars'))
      )
    )
  );
end $function$
;

CREATE OR REPLACE FUNCTION beagu_private.survey_public_count_apply_v1(p_session_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  s beagu_private.survey_sessions_v1%rowtype;
  v_verdict beagu_private.survey_integrity_verdicts_v1%rowtype;
  v_sido text;
  v_school_counted boolean;
  v_inserted integer;
begin
  if p_session_id is null then
    return jsonb_build_object('ok', false, 'error', 'SESSION_REQUIRED');
  end if;

  select * into s from beagu_private.survey_sessions_v1 where session_id = p_session_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND');
  end if;
  if s.survey_year <> 2026 then
    return jsonb_build_object('ok', true, 'skipped', 'year');
  end if;
  -- 기존 5단계 완주(최고 5)와 새 6단계 완주(최고 6) 모두 완주로 본다(status=completed 가 최종 판정).
  if s.status <> 'completed' or s.highest_stage_completed < 5 or s.completed_at is null then
    return jsonb_build_object('ok', true, 'skipped', 'incomplete');
  end if;
  if s.school_id is null then
    return jsonb_build_object('ok', true, 'skipped', 'no_school');
  end if;

  -- 세션당 1회만: 이미 원장에 있으면 끝.
  if exists (select 1 from beagu_private.survey_public_count_v1 where session_id = p_session_id) then
    return jsonb_build_object('ok', true, 'already_counted', true);
  end if;

  -- 최종 단계 판정: normal(award) 이어야 한다. (새 6단계 완주는 6단계 판정, 기존 5단계 완주는 5단계 판정)
  select * into v_verdict
    from beagu_private.survey_integrity_verdicts_v1
   where session_id = p_session_id and stage in (5, 6)
   order by stage desc, updated_at desc, created_at desc
   limit 1;
  if not found then
    return jsonb_build_object('ok', true, 'skipped', 'no_verdict');
  end if;
  if v_verdict.risk_level <> 'normal' or v_verdict.gate_action <> 'award' then
    return jsonb_build_object('ok', true, 'skipped', 'verdict_' || v_verdict.risk_level);
  end if;
  -- 1~6단계 가운데 검토 대기(hold_review)·조작/비교사 의심(suspect_*)이 있으면 싣지 않는다.
  if exists (
    select 1 from beagu_private.survey_integrity_verdicts_v1 v
     where v.session_id = p_session_id
       and v.risk_level in ('hold_review','suspect_manipulation','suspect_non_teacher')
  ) then
    return jsonb_build_object('ok', true, 'skipped', 'held_stage');
  end if;

  select sc.sido_standard into v_sido
    from public.schools sc
   where sc.school_id = s.school_id and sc.school_kind = '초등학교' and sc.status = '운영';
  if v_sido is null
     or v_sido not in ('서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주') then
    return jsonb_build_object('ok', true, 'skipped', 'sido');
  end if;

  -- 같은 학교의 동시 완주가 school_counted 를 두 번 세지 않게 직렬화한다.
  perform pg_advisory_xact_lock(hashtext('beagu_survey_public_count_v1'), 2612);

  if exists (select 1 from beagu_private.survey_public_count_v1 where session_id = p_session_id) then
    return jsonb_build_object('ok', true, 'already_counted', true);
  end if;

  -- 기존 참여 학교인가? (2026 공개 명부 ∪ 2023~2025 공개 원장 ∪ 이 원장에 이미 새 학교로 셈)
  v_school_counted := not (
    exists (
      select 1 from public.beagu_home_cumulative_stats c
       where c.id = 1
         and exists (
           select 1
             from jsonb_array_elements_text(coalesce(c.survey_detail_v1 -> 'participation2026' -> 'schoolIds', '[]'::jsonb)) x
            where x = s.school_id
         )
    )
    or exists (select 1 from public.beagu_edited_school_rows h where h.survey_year between 2023 and 2025 and h.school_id = s.school_id)
    or exists (select 1 from public.beagu_historical_public_v2 h where h.school_id = s.school_id)
    or exists (select 1 from beagu_private.survey_public_count_v1 p where p.survey_year = 2026 and p.school_id = s.school_id and p.school_counted)
  );

  insert into beagu_private.survey_public_count_v1
    (session_id, survey_year, school_id, sido, response_counted, school_counted, verdict_id)
  values
    (s.session_id, s.survey_year, s.school_id, v_sido, true, v_school_counted, v_verdict.verdict_id)
  on conflict (session_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return jsonb_build_object('ok', true, 'already_counted', true);
  end if;

  -- 공개 누적 수치에 바로 반영한다. 매시 ingest 는 beagu_home_cumulative_stats_sync_v1 로
  -- 18797 + official + (이 원장 합계) 를 다시 계산하므로 덮어쓰여도 유지된다.
  update public.beagu_home_cumulative_stats
     set total_responses = total_responses + 1,
         total_schools = total_schools + case when v_school_counted then 1 else 0 end,
         updated_at = now()
   where id = 1;

  return jsonb_build_object('ok', true, 'counted', true, 'school_counted', v_school_counted, 'sido', v_sido);
end $function$
;

CREATE OR REPLACE FUNCTION beagu_private.survey_public_count_on_verdict_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.stage in (5, 6) and new.survey_year = 2026 then
    begin
      perform beagu_private.survey_public_count_apply_v1(new.session_id);
    exception when others then
      -- 공개 참여 집계 실패가 설문 제출·판정 기록을 막지 않는다.
      raise warning 'survey_public_count_apply skipped (verdict trigger): %', sqlerrm;
    end;
  end if;
  return new;
end $function$;

commit;

-- ── 되돌리기 (정오 배포 전 문제 시 --------------------------------------------------------------
--  1) 함수: work/v202237/live_fn_defs.json 의 적용 전 정의를 그대로 다시 실행한다.
--  2) 카탈로그: update beagu_private.survey_question_catalog_v1 set stage=4 where survey_year=2026 and question_id in ('Q45'..'Q50');
--               update beagu_private.survey_question_catalog_v1 set stage=5 where survey_year=2026 and question_id='Q51';
--     (제약을 먼저 drop 한 뒤 되돌리고 다시 add)
--  3) 정책: update beagu_private.point_policy_v1 set int_value=35 where policy_key='stage4_points';
--           delete from beagu_private.point_policy_v1 where policy_key='stage5_points';
--  4) 원장 제약: point_ledger_v1_reason_code_check 에서 'SURVEY_STAGE6' 제거(6단계 적립 행이 없을 때만).
--  5) stage6_completed_at 컬럼은 남겨도 무해함(지우려면 6단계 적립이 없을 때만 drop).
--  6) 웹·Edge 는 이전 판으로 되돌리기(admin-updates 「전 버전으로 되돌리기」 / 직전 beagu-survey-api 재배포).
-- -------------------------------------------------------------------------------------------------
