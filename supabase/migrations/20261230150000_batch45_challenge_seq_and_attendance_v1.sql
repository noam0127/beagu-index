-- =====================================================================
-- 2026-12-30 v2.02.38p 로컬 배치 45차 (자정 통합 배포 대기 후보)
--   ① 신규 개인회원 챌린지 참여 순번 발급 (949번~)
--      - 배치 34차 브리지 이후 레거시 identity(challenge_identity_codes)가 없는 신규 개인회원은
--        challenge.html 에서 「순번 없음」으로 표시됐다.
--      - 자체설문 1스테이지 완료(Lv.1) 개인회원에게 다음 참여 순번(레거시 1~948 다음 = 949번~)을
--        자동 발급한다. 기존 레거시 참여자 순번과 충돌하지 않는다(participants·challenge_identity_codes
--        의 (campaign, participant_no) UNIQUE + advisory lock 2026,2601 + max+1).
--      - 1인 1순번 멱등: member_legacy_identities_v2 에 이미 레거시 순번이 있으면 그것을 돌려주고,
--        개인회원 기준 순번(challenge_identity_codes.visitor_id = member_id)이 있으면 그대로 돌려준다.
--      - 비회원·Lv.0(설문 1단계 미완료)·비활성 회원에게는 발급하지 않는다.
--      - 자동 발급: beagu_survey_submit_stage_v1 1스테이지 제출 시.
--        조회 시 발급: Edge beagu-challenge-identity → public.beagu_issue_member_challenge_identity_v1(p_digest).
--      - 새 순번의 고유번호는 레거시와 같은 10자리 Base32(0·1·I·O 제외)이며
--        challenge_identity_codes.member_bound = true 로 표시해 레거시 로그인 코드(beagu_participation_auth_v2
--        의 identity_code 로그인)로 오인되지 않게 한다(beagu_issued_challenge_code_level_v1 이 member_bound 제외).
--   ② 1일 1회 출석 체크 배구공 +5개 (KST · EXP 0)
--   ③ 배치 33차 3개 테이블(피드카드 꾸미기·비교 칸·질문권) member_id FK 를 members_v1 → point_accounts_v1 로 교체(꾸미기 503 수정)
--      - public.beagu_daily_attendance_v1(p_member_id, p_visitor_id) — 회원당 KST 하루 1회.
--      - point_ledger_v1 에 reason_code 'ATTENDANCE', source_type 'attendance', source_id 'YYYY-MM-DD:<member_id>'.
--        (reason_code, source_type, source_id) UNIQUE(point_ledger_source_once) 로 중복 지급 차단.
--      - point_award_v1 의 v_is_exp 목록에는 넣지 않는다 → 배구공 +5, exp_points 0(레벨 불변).
--      - 비회원·공유 세션(회원 없음)은 MEMBER_NOT_FOUND → Edge 403 MEMBER_REQUIRED.
--
--  ⚠ 운영 DB 미적용 후보. 적용 순서: SQL(이 파일) → Edge beagu-level-api · beagu-challenge-identity → 웹 v2.02.38p.
--  되돌리기(아래 주석 참고):
--    · point_ledger_v1 의 ATTENDANCE 행은 append-only 트리거를 잠시 끄고 지운 뒤 reason/source CHECK 원복.
--    · 새 함수 4종·컬럼 member_bound·point_policy attendance_daily_points 삭제,
--      beagu_survey_submit_stage_v1 · beagu_issued_challenge_code_level_v1 은 직전 본문으로 재적용
--      (work/v202228/batch45/fn_submit_stage.json · fn_member_legacy.json 원문 보관).
-- =====================================================================
begin;

-- 0) point_ledger_v1 CHECK 확장 — ATTENDANCE / attendance ---------------------------
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_reason_code_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_reason_code_check
  check (reason_code = any (array[
    'SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5','SURVEY_STAGE6',
    'INVITE_VALID','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE','ADMIN_ADJUST','COUPON_LV1',
    'GAME_BALL','STORE_SPEND','REISSUE_LV2','SITE_INVITE','ARCADE_PLAY','STAY_CATCH',
    'SUBJECTIVE_COMMENT','ATTENDANCE'
  ]::text[]));
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_source_type_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_source_type_check
  check (source_type = any (array[
    'survey_stage','invite_attribution','legacy_backfill','admin','coupon','game','store','member_reissue',
    'stay','legacy_referral_backfill','school_note','attendance'
  ]::text[]));

-- 0-1) 출석 체크 정책 값 -------------------------------------------------------------
insert into beagu_private.point_policy_v1(policy_key, int_value, description) values
  ('attendance_daily_points', 5, 'v2.02.38p 1일 1회 출석 체크 배구공(+5개, EXP 0, KST 하루 1회)')
on conflict (policy_key) do update
  set int_value = excluded.int_value, description = excluded.description, updated_at = now();

-- 0-2) 배치 33차 3개 테이블 member_id FK → point_accounts_v1 기준으로 교체 ---------------------
--   2026-12-30 석담님 제보(피드카드 꾸미기 적용 503): store_owned_items_v1 은 point_accounts_v1(member_id) 를
--   참조하는데, 20261228150000_batch33_store3_v1.sql 이 만든 이 3개 테이블만 members_v1(member_id) 를 참조해
--   members_v1 행이 없는 기존/레거시 회원(c72f32fd-…)이 꾸미기 적용·질문권 사용·비교 칸 확장을 쓰면
--   FK 위반(23503)으로 503 이 났다. 세 테이블 모두 현재 0행이라 즉시 교체가 안전하다.
--   (롤백: 아래 파일 끝 주석 — 각 FK 를 members_v1(member_id) 로 되돌린다. 단 members_v1 행이 없는 회원의
--    행이 생긴 뒤에는 되돌리기 전에 그 행을 정리해야 한다.)
alter table beagu_private.feed_card_deco_placements_v1 drop constraint if exists feed_card_deco_placements_v1_member_id_fkey;
alter table beagu_private.feed_card_deco_placements_v1 add constraint feed_card_deco_placements_v1_member_id_fkey
  foreign key (member_id) references beagu_private.point_accounts_v1(member_id) on delete cascade;
alter table beagu_private.member_compare_slots_v1 drop constraint if exists member_compare_slots_v1_member_id_fkey;
alter table beagu_private.member_compare_slots_v1 add constraint member_compare_slots_v1_member_id_fkey
  foreign key (member_id) references beagu_private.point_accounts_v1(member_id) on delete cascade;
alter table beagu_private.member_question_tickets_v1 drop constraint if exists member_question_tickets_v1_member_id_fkey;
alter table beagu_private.member_question_tickets_v1 add constraint member_question_tickets_v1_member_id_fkey
  foreign key (member_id) references beagu_private.point_accounts_v1(member_id) on delete cascade;

-- 1) 1일 1회 출석 체크 — 배구공 +5 (EXP 0) -------------------------------------------
create or replace function public.beagu_daily_attendance_v1(
  p_member_id uuid default null,
  p_visitor_id text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_day text;
  v_source text;
  v_points integer;
  v_existing uuid;
  v_award jsonb;
  v_awarded boolean;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_member::text, 2614));
  v_day := to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD');
  v_source := v_day || ':' || v_member::text;
  v_points := coalesce(beagu_private.point_policy_int_v1('attendance_daily_points'), 5);
  if v_points <= 0 then v_points := 5; end if;

  select id into v_existing from beagu_private.point_ledger_v1
   where reason_code = 'ATTENDANCE' and source_type = 'attendance' and source_id = v_source;
  if found then
    return jsonb_build_object(
      'ok', true, 'awarded', false, 'outcome', 'already_attended', 'day', v_day, 'delta', 0,
      'points_per_day', v_points, 'exp', 0, 'ledger_id', v_existing,
      'total_points', beagu_private.point_total_v1(v_member),
      'exp_points', beagu_private.point_exp_v1(v_member),
      'earned_points', beagu_private.point_earned_v1(v_member),
      'level', beagu_private.point_level_for_member_v1(v_member));
  end if;

  -- point_award_v1 의 EXP 지급 사유(v_is_exp)에 ATTENDANCE 가 없으므로 exp_points = 0 이다.
  v_award := beagu_private.point_award_v1(
    v_member, 'ATTENDANCE', v_points, 'attendance', v_source, null, '1일 1회 출석 체크 (KST)', 'system');
  v_awarded := coalesce((v_award ->> 'awarded')::boolean, false);
  return jsonb_build_object(
    'ok', true,
    'awarded', v_awarded,
    'outcome', coalesce(v_award ->> 'outcome', 'unknown'),
    'day', v_day,
    'delta', case when v_awarded then coalesce((v_award ->> 'delta')::int, v_points) else 0 end,
    'points_per_day', v_points,
    'exp', 0,
    'ledger_id', v_award ->> 'ledger_id',
    'total_points', coalesce((v_award ->> 'total_points')::int, beagu_private.point_total_v1(v_member)),
    'exp_points', coalesce((v_award ->> 'exp_points')::int, beagu_private.point_exp_v1(v_member)),
    'earned_points', coalesce((v_award ->> 'earned_points')::int, beagu_private.point_earned_v1(v_member)),
    'level', coalesce((v_award ->> 'level')::int, beagu_private.point_level_for_member_v1(v_member)));
end $$;
revoke all on function public.beagu_daily_attendance_v1(uuid, text) from public, anon, authenticated;
grant execute on function public.beagu_daily_attendance_v1(uuid, text) to service_role;
comment on function public.beagu_daily_attendance_v1(uuid, text) is
  'v2.02.38p 1일 1회 출석 체크(KST) — 배구공 +5(EXP 0, ATTENDANCE). source_id = YYYY-MM-DD:<member_id> 멱등.';

-- 2) challenge_identity_codes — 개인회원 기준 순번 표시 컬럼 ---------------------------
alter table beagu_private.challenge_identity_codes
  add column if not exists member_bound boolean not null default false;
comment on column beagu_private.challenge_identity_codes.member_bound is
  'v2.02.38p(배치 45차) 신규 개인회원(member_id 기준) 순번이면 true. 레거시 참여 순번(1~948)은 false.';

-- 레거시 identity_code 로그인 판정에서 개인회원 기준 순번은 제외한다(회원번호는 member_short_codes_v2 가 유일).
create or replace function public.beagu_issued_challenge_code_level_v1(p_code text)
 returns integer
 language sql
 stable security definer
 set search_path to ''
as $function$
SELECT CASE WHEN EXISTS (
 SELECT 1 FROM beagu_private.challenge_identity_codes c
 WHERE c.campaign='2026' AND c.identity_code=p_code
 AND c.member_bound = false
 AND (NOT EXISTS (
   SELECT 1 FROM beagu_private.challenge_referral_profiles p
   WHERE p.campaign=c.campaign AND p.visitor_id=c.visitor_id AND p.disabled=true
 ))
) THEN 1 ELSE 0 END
$function$;

-- 3) 개인회원 챌린지 참여 순번 발급 (private · service_role) --------------------------
create or replace function beagu_private.beagu_issue_member_challenge_identity_v1(p_member uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_account integer;
  v_level smallint;
  v_exp integer;
  v_legacy record;
  v_ident beagu_private.challenge_identity_codes%rowtype;
  v_no bigint;
  v_code text;
  v_candidate text;
  v_bytes bytea;
  v_tries smallint := 0;
  v_i integer;
  v_symbols constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if p_member is null then
    return jsonb_build_object('ok', false, 'error', 'MISSING_MEMBER');
  end if;

  -- 0) 이미 레거시 참여 순번(1~948)이 있는 개인회원이면 그 순번을 그대로 돌려준다(1인 1순번).
  select c.participant_no, c.identity_code, c.visitor_id
    into v_legacy
    from beagu_private.member_legacy_identities_v2 li
    join beagu_private.challenge_identity_codes c
      on c.campaign = li.campaign and c.visitor_id = li.visitor_id
   where li.campaign = '2026' and li.member_id = p_member
   order by c.participant_no
   limit 1;
  if found then
    return jsonb_build_object('ok', true, 'issued', false, 'existing', true, 'member_bound', false,
      'participant_no', v_legacy.participant_no, 'identity_code', v_legacy.identity_code,
      'visitor_id', v_legacy.visitor_id);
  end if;

  -- 1) 개인회원(Lv.1 이상)만 발급 — 비회원·Lv.0(설문 1단계 미완료)·비활성 회원은 거절.
  select max(account_level) into v_account
    from beagu_private.member_short_codes_v2
   where member_id = p_member and not disabled;
  if v_account is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  v_level := beagu_private.point_level_for_member_v1(p_member);
  v_exp := coalesce(beagu_private.point_exp_v1(p_member), 0);
  -- Lv.1 이상: 공통 레벨(1 이상) 또는 재발급 Lv.2(account_level>=1 & EXP 100 이상).
  --  (재발급 Lv.2 회원은 EXP 200 이지만 stage gate 밖이라 공통 레벨이 0으로 보이므로 함께 허용한다.)
  if v_level < 1 and not (v_account >= 1 and v_exp >= 100) then
    return jsonb_build_object('ok', false, 'error', 'LV1_REQUIRED');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(2026, 2601);

  -- 2) 같은 회원에게 이미 순번이 있으면 그대로(재시도·동시 호출 멱등).
  select * into v_ident from beagu_private.challenge_identity_codes
   where campaign = '2026' and visitor_id = p_member;
  if found then
    return jsonb_build_object('ok', true, 'issued', false, 'existing', true, 'member_bound', v_ident.member_bound,
      'participant_no', v_ident.participant_no, 'identity_code', v_ident.identity_code, 'visitor_id', v_ident.visitor_id);
  end if;

  -- 3) 다음 참여 순번 — 기존 참여 순번(레거시 1~948) 다음 번호부터, 겹치지 않게.
  select participant_no into v_no from beagu_private.participants
   where campaign = '2026' and visitor_id = p_member;
  if v_no is null then
    select greatest(coalesce(max(participant_no), 0), 948) + 1 into v_no
      from beagu_private.participants where campaign = '2026';
    if v_no < 949 then v_no := 949; end if;
    insert into beagu_private.participants(campaign, visitor_id, participant_no)
    values ('2026', p_member, v_no);
  end if;

  -- 4) 10자리 Base32 고유번호(0·1·I·O 제외) — 레거시와 같은 형식·같은 유일 제약.
  loop
    v_tries := v_tries + 1;
    if v_tries > 5 then raise exception 'Unique code issuance failed'; end if;
    v_bytes := extensions.gen_random_bytes(10);
    v_candidate := '';
    for v_i in 0..9 loop
      v_candidate := v_candidate || pg_catalog.substr(v_symbols, (pg_catalog.get_byte(v_bytes, v_i) % 32) + 1, 1);
    end loop;
    begin
      insert into beagu_private.challenge_identity_codes(campaign, visitor_id, participant_no, identity_code, member_bound)
      values ('2026', p_member, v_no, v_candidate, true);
      v_code := v_candidate;
      exit;
    exception when unique_violation then
      null;
    end;
  end loop;

  return jsonb_build_object('ok', true, 'issued', true, 'existing', false, 'member_bound', true,
    'participant_no', v_no, 'identity_code', v_code, 'visitor_id', p_member);
end $$;
revoke all on function beagu_private.beagu_issue_member_challenge_identity_v1(uuid) from public, anon, authenticated;
grant execute on function beagu_private.beagu_issue_member_challenge_identity_v1(uuid) to service_role;
comment on function beagu_private.beagu_issue_member_challenge_identity_v1(uuid) is
  'v2.02.38p(배치 45차) 신규 개인회원(Lv.1 이상) 챌린지 참여 순번 발급 — 레거시 1~948 다음 번호부터, 1인 1순번 멱등.';

-- 4) 세션 토큰 해시로 호출하는 RPC (Edge beagu-challenge-identity 전용 · service_role) -----------
create or replace function public.beagu_issue_member_challenge_identity_v1(p_digest text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.beagu_level_sessions%rowtype;
  r jsonb;
begin
  if p_digest is null or p_digest !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  end if;
  select * into s from public.beagu_level_sessions
   where token_sha256 = p_digest and expires_at > now();
  if not found or s.access_level < 1 or s.member_id is null then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  end if;
  r := beagu_private.beagu_issue_member_challenge_identity_v1(s.member_id);
  if coalesce((r ->> 'ok')::boolean, false) then
    return r || jsonb_build_object('level', 1, 'member_id', s.member_id);
  end if;
  return r;
end $$;
revoke all on function public.beagu_issue_member_challenge_identity_v1(text) from public, anon, authenticated;
grant execute on function public.beagu_issue_member_challenge_identity_v1(text) to service_role;
comment on function public.beagu_issue_member_challenge_identity_v1(text) is
  'v2.02.38p(배치 45차) Edge beagu-challenge-identity 가 개인회원 세션(Lv.1 이상)으로 챌린지 참여 순번을 받는 RPC.';

-- 5) 자체설문 1스테이지 완료 시 자동 발급 — beagu_survey_submit_stage_v1 --------------------------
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
    -- v2.02.38p(로컬 배치 45차): 자체설문 1스테이지 완료(Lv.1 달성) 시 개인회원 챌린지 참여 순번을 자동 발급한다(멱등).
    --  Lv.0(포인트 보류 등)·비활성 회원은 함수가 LV1_REQUIRED 로 거절하므로 순번이 늘지 않는다.
    perform beagu_private.beagu_issue_member_challenge_identity_v1(v_member);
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
end $function$;

commit;
-- 2026-12-30 끝: 로컬 배치 45차 (개인회원 챌린지 순번 949번~ · 1일 1회 출석 배구공 +5) — 운영 미적용 후보
-- 되돌리기 예시:
--   begin;
--   alter table beagu_private.point_ledger_v1 disable trigger point_ledger_no_update_delete;
--   delete from beagu_private.challenge_identity_codes where member_bound = true;
--   delete from beagu_private.participants p where p.campaign='2026' and exists (select 1 from beagu_private.member_short_codes_v2 m where m.member_id=p.visitor_id);
--   delete from beagu_private.point_ledger_v1 where reason_code = 'ATTENDANCE';
--   alter table beagu_private.point_ledger_v1 enable trigger point_ledger_no_update_delete;
--   -- 배치 33차 3개 테이블 FK 되돌리기(행이 남아 있으면 먼저 정리):
--   -- alter table beagu_private.feed_card_deco_placements_v1 drop constraint if exists feed_card_deco_placements_v1_member_id_fkey;
--   -- alter table beagu_private.feed_card_deco_placements_v1 add constraint feed_card_deco_placements_v1_member_id_fkey foreign key (member_id) references beagu_private.members_v1(member_id) on delete cascade;
--   -- alter table beagu_private.member_compare_slots_v1 drop constraint if exists member_compare_slots_v1_member_id_fkey;
--   -- alter table beagu_private.member_compare_slots_v1 add constraint member_compare_slots_v1_member_id_fkey foreign key (member_id) references beagu_private.members_v1(member_id) on delete cascade;
--   -- alter table beagu_private.member_question_tickets_v1 drop constraint if exists member_question_tickets_v1_member_id_fkey;
--   -- alter table beagu_private.member_question_tickets_v1 add constraint member_question_tickets_v1_member_id_fkey foreign key (member_id) references beagu_private.members_v1(member_id) on delete cascade;
--   alter table beagu_private.challenge_identity_codes drop column if exists member_bound;
--   delete from beagu_private.point_policy_v1 where policy_key = 'attendance_daily_points';
--   drop function if exists public.beagu_issue_member_challenge_identity_v1(text);
--   drop function if exists beagu_private.beagu_issue_member_challenge_identity_v1(uuid);
--   drop function if exists public.beagu_daily_attendance_v1(uuid, text);
--   (그 뒤 beagu_issued_challenge_code_level_v1 · beagu_survey_submit_stage_v1 을 직전 본문으로 재적용,
--    point_ledger_v1 reason_code_check · source_type_check 에서 ATTENDANCE · attendance 제거)
--   rollback/commit;
