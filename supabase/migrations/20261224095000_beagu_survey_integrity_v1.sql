-- =====================================================================
-- 배구지수 자체설문 무결성 탐지 v1 + submit_stage 포인트 게이트
-- =====================================================================
-- 선행: 20261224090000_beagu_points_and_survey_v1.sql (survey_sessions_v1 등)
--   survey-integrity-v1 엔진(work/survey-integrity)을 DB에 연결한다.
--
-- 이 마이그레이션이 만드는 것
--   beagu_private.survey_integrity_verdicts_v1   세션·스테이지별 판정 스냅숏(원응답 문구 없음)
--   beagu_private.survey_integrity_signals_v1    문항별 체류시간·변경 횟수 원신호
--   public.beagu_survey_integrity_record_v1      판정·신호 기록(service_role 전용)
--   public.beagu_survey_integrity_signal_v1      save_answer마다 신호 1건 기록(service_role 전용)
--   public.beagu_survey_integrity_peers_v1       같은 학교 최근 응답 벡터 조회(service_role 전용)
--   beagu_private.v_survey_integrity_review_v1   관리자 검토용 뷰(non-normal만)
--   public.beagu_survey_submit_stage_v1(...)     4번째 인자 p_integrity_gate 추가(기본 'award')
--                                               withhold_points이면 스테이지 완료는 저장, 포인트 적립만 0
--
-- 절대 규칙
--   * 판정에는 원응답·자유서술 원문을 저장하지 않는다(reasons/flags만).
--   * 공개 롤(anon, authenticated)에는 일절 권한을 주지 않는다. service_role만 실행.
--   * 스테이지 완료·응답 저장은 그대로 진행하고, "포인트 적립"만 게이트로 보류한다.
-- =====================================================================

-- =====================================================================
-- 배구지수 자체설문 무결성 탐지 v1 — DB 초안 (신규 테이블·RPC만 추가)
-- =====================================================================
-- 상태: 검토용 초안. 운영 DB에 적용하지 않는다.
-- 전제: work/wt-points-20261224 의 20261224090000_beagu_points_and_survey_v1.sql
--       (beagu_private.survey_sessions_v1 / survey_stage_answers_v1 /
--        survey_stage_completions_v1)이 먼저 적용되어 있어야 한다.
--
-- 이 초안이 만드는 것 (모두 신규. 기존 테이블·함수를 변경하지 않는다)
--   beagu_private.survey_integrity_verdicts_v1   세션·스테이지별 판정 스냅숏(원응답 문구 없음)
--   beagu_private.survey_integrity_signals_v1    문항별 체류시간·정답 변경 횟수 원신호
--   public.beagu_survey_integrity_record_v1      판정·신호 기록(service_role 전용)
--   public.beagu_survey_integrity_signal_v1      save_answer마다 신호 1건 기록(service_role 전용)
--   public.beagu_survey_integrity_peers_v1       같은 학교 최근 응답 벡터 조회(service_role 전용)
--   beagu_private.v_survey_integrity_review_v1   관리자 검토용 뷰(non-normal만)
--
-- 절대 규칙
--   * 판정에는 원응답·자유서술 원문을 저장하지 않는다(reasons/flags만).
--   * 공개 롤(anon, authenticated)에는 일절 권한을 주지 않는다. service_role만 실행.
--   * 스테이지 완료·응답 저장은 그대로 진행하고, "포인트 적립"만 게이트로 보류한다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) 판정·신호 테이블
-- ---------------------------------------------------------------------
create table if not exists beagu_private.survey_integrity_verdicts_v1 (
  verdict_id        uuid primary key default gen_random_uuid(),
  survey_year       smallint not null check (survey_year between 2023 and 2100),
  session_id        uuid not null references beagu_private.survey_sessions_v1(session_id) on delete restrict,
  stage             smallint not null check (stage between 1 and 5),
  engine_version    text not null default 'survey-integrity-v1.0.0',
  integrity_score   smallint not null check (integrity_score between 0 and 100),
  risk_level        text not null check (risk_level in (
                       'normal','caution','hold_review','suspect_manipulation','suspect_non_teacher')),
  axis_low_effort   smallint not null default 0 check (axis_low_effort between 0 and 100),
  axis_manipulation smallint not null default 0 check (axis_manipulation between 0 and 100),
  axis_non_teacher  smallint not null default 0 check (axis_non_teacher between 0 and 100),
  gate_action       text not null check (gate_action in (
                       'award','award_logged','award_pending_review','withhold_points')),
  reasons           jsonb not null default '[]'::jsonb,
  flags             jsonb not null default '[]'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  reviewed_at       timestamptz,
  reviewed_by       text,
  review_decision   text check (review_decision in ('cleared','upheld','adjusted')),
  constraint survey_integrity_verdicts_session_stage_key unique (session_id, stage),
  constraint survey_integrity_verdicts_jsonb_size check (
    pg_column_size(reasons) <= 16384 and pg_column_size(flags) <= 32768
  )
);

create index if not exists survey_integrity_verdicts_year_risk_idx
  on beagu_private.survey_integrity_verdicts_v1 (survey_year, risk_level, created_at desc);

comment on table beagu_private.survey_integrity_verdicts_v1 is
  '자체설문 무결성 판정 스냅숏. 원응답·자유서술 원문은 넣지 않는다(reasons/flags 코드·수치만).';

create table if not exists beagu_private.survey_integrity_signals_v1 (
  session_id           uuid not null references beagu_private.survey_sessions_v1(session_id) on delete restrict,
  survey_year          smallint not null check (survey_year between 2023 and 2100),
  stage                smallint check (stage between 1 and 5),
  question_key         text not null check (question_key ~ '^(Q[0-5][0-9](#[0-9]+)?)$'),
  dwell_ms             integer not null default 0 check (dwell_ms between 0 and 86400000),
  answer_changed_count smallint not null default 0 check (answer_changed_count between 0 and 100),
  client_reported      boolean not null default true,
  answered_at          timestamptz not null default now(),
  primary key (session_id, question_key)
);

create index if not exists survey_integrity_signals_answered_idx
  on beagu_private.survey_integrity_signals_v1 (answered_at desc);

comment on table beagu_private.survey_integrity_signals_v1 is
  '문항별 응답 체류시간·변경 횟수(보조 신호). 신뢰의 기준은 서버 시각(answered_at)의 연속 차분이다.';

-- 신규 비공개 테이블 권한 차단(기존 마이그레이션과 같은 방식: RLS + 공개 롤 회수)
do $$
declare t text;
begin
  foreach t in array array['survey_integrity_verdicts_v1','survey_integrity_signals_v1']
  loop
    execute format('alter table beagu_private.%I enable row level security', t);
    execute format('revoke all on table beagu_private.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 2) 판정·신호 기록 RPC (service_role 전용)
-- ---------------------------------------------------------------------
create or replace function public.beagu_survey_integrity_record_v1(
  p_token_hash  text,
  p_stage       integer,
  p_verdict     jsonb,
  p_gate_action text,
  p_signals     jsonb default '[]'::jsonb,
  p_survey_year integer default 2026
) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
  if p_stage is null or p_stage < 1 or p_stage > 5 then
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
end $$;

-- save_answer마다 1문항 신호 기록용(선택)
create or replace function public.beagu_survey_integrity_signal_v1(
  p_token_hash  text,
  p_stage       integer,
  p_question_key text,
  p_dwell_ms    integer default 0,
  p_changed_count integer default 0,
  p_client_reported boolean default true,
  p_survey_year integer default 2026
) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
    case when p_stage between 1 and 5 then p_stage::smallint else null end,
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
end $$;

-- ---------------------------------------------------------------------
-- 3) 같은 학교 최근 응답 조회 RPC (service_role 전용)
--    반환: [{session_id, timestamp, device_hash, answers:{Q01:..., Q22:{행:열}}}]
-- ---------------------------------------------------------------------
create or replace function public.beagu_survey_integrity_peers_v1(
  p_survey_year integer,
  p_school_id   text,
  p_since       timestamptz,
  p_limit       integer default 200,
  p_exclude_token_hash text default null
) returns jsonb
language sql stable security definer set search_path = '' as $$
  with recent as (
    select s.session_id, s.started_at, s.updated_at, s.device_hash
      from beagu_private.survey_sessions_v1 s
     where s.survey_year = p_survey_year
       and s.school_id = p_school_id
       and s.updated_at >= p_since
       and (p_exclude_token_hash is null or s.respondent_token_sha256 <> p_exclude_token_hash)
     order by s.updated_at desc
     limit greatest(1, least(coalesce(p_limit, 200), 500))
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'session_id', r.session_id,
    'timestamp', to_char(r.updated_at at time zone 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI:SS"+09:00"'),
    'started_at', to_char(r.started_at at time zone 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI:SS"+09:00"'),
    'device_hash', r.device_hash,
    'answers', coalesce((
      select jsonb_object_agg(a.question_id, a.answer)
        from beagu_private.survey_stage_answers_v1 a
       where a.session_id = r.session_id
    ), '{}'::jsonb)
  )), '[]'::jsonb)
  from recent r;
$$;

-- ---------------------------------------------------------------------
-- 4) 관리자 검토 뷰 (정상 제외)
-- ---------------------------------------------------------------------
create or replace view beagu_private.v_survey_integrity_review_v1 as
select v.verdict_id, v.survey_year, v.session_id, v.stage, v.integrity_score, v.risk_level,
       v.axis_low_effort, v.axis_manipulation, v.axis_non_teacher, v.gate_action,
       v.reasons, v.flags, v.created_at, v.reviewed_at, v.review_decision,
       s.school_id, s.device_hash, s.invite_id
  from beagu_private.survey_integrity_verdicts_v1 v
  join beagu_private.survey_sessions_v1 s on s.session_id = v.session_id
 where v.risk_level <> 'normal'
 order by v.integrity_score desc, v.created_at desc;

revoke all on beagu_private.v_survey_integrity_review_v1 from public, anon, authenticated;
grant select on beagu_private.v_survey_integrity_review_v1 to service_role;

-- ---------------------------------------------------------------------
-- 5) 함수 권한: service_role 전용
-- ---------------------------------------------------------------------
revoke all on function public.beagu_survey_integrity_record_v1(text, integer, jsonb, text, jsonb, integer)
  from public, anon, authenticated;
revoke all on function public.beagu_survey_integrity_signal_v1(text, integer, text, integer, integer, boolean, integer)
  from public, anon, authenticated;
revoke all on function public.beagu_survey_integrity_peers_v1(integer, text, timestamptz, integer, text)
  from public, anon, authenticated;

grant execute on function public.beagu_survey_integrity_record_v1(text, integer, jsonb, text, jsonb, integer) to service_role;
grant execute on function public.beagu_survey_integrity_signal_v1(text, integer, text, integer, integer, boolean, integer) to service_role;
grant execute on function public.beagu_survey_integrity_peers_v1(integer, text, timestamptz, integer, text) to service_role;


-- ---------------------------------------------------------------------
-- 7) beagu_survey_submit_stage_v1 — p_integrity_gate 분기 (시그니처 변경: drop 후 재생성)
-- ---------------------------------------------------------------------
-- 인자 목록이 바뀌므로 기존 3인자 함수를 제거하고 4인자 함수(기본값 'award')로 재생성한다.
-- 3인자 호출(구 클라이언트/검증 스크립트)도 기본값 'award'로 그대로 동작한다.
drop function if exists public.beagu_survey_submit_stage_v1(text, integer, integer);

create or replace function public.beagu_survey_submit_stage_v1(
  p_token_hash    text,
  p_stage         integer,
  p_survey_year   integer default 2026,
  p_integrity_gate text default 'award'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
  if p_stage is null or p_stage < 1 or p_stage > 5 then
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
  if p_stage = 5 then
    -- 5스테이지 주관식: 저장된 Q51 원문에서 서버가 직접 점수를 계산한다(차등 0/30/70/120).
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
    current_stage = case when p_stage < 5 then p_stage + 1 else current_stage end,
    status = case when p_stage = 5 then 'completed' else status end,
    stage1_completed_at = case when p_stage = 1 then coalesce(stage1_completed_at, now()) else stage1_completed_at end,
    stage2_completed_at = case when p_stage = 2 then coalesce(stage2_completed_at, now()) else stage2_completed_at end,
    stage3_completed_at = case when p_stage = 3 then coalesce(stage3_completed_at, now()) else stage3_completed_at end,
    stage4_completed_at = case when p_stage = 4 then coalesce(stage4_completed_at, now()) else stage4_completed_at end,
    stage5_completed_at = case when p_stage = 5 then coalesce(stage5_completed_at, now()) else stage5_completed_at end,
    completed_at = case when p_stage = 5 then coalesce(completed_at, now()) else completed_at end,
    updated_at = now()
  where session_id = s.session_id;

  if p_stage = 1 then
    v_invite := beagu_private.survey_credit_invite_v1(s.session_id);
  end if;

  return beagu_private.survey_state_json_v1(s.session_id) ||
         jsonb_build_object(
           'completed_stage', p_stage,
           'next_stage', case when p_stage < 5 then p_stage + 1 else null end,
           'awarded_points', v_points,
           'award_outcome', v_award ->> 'outcome',
           'delta_total_points', coalesce((v_award ->> 'delta')::int, 0),
           'level_up', v_level > v_before,
           'invite', v_invite,
           'integrity_gate', p_integrity_gate
         );
end $$;


revoke all on function public.beagu_survey_submit_stage_v1(text, integer, integer, text) from public, anon, authenticated;
grant execute on function public.beagu_survey_submit_stage_v1(text, integer, integer, text) to service_role;
