-- =====================================================================
-- 배구지수 포인트 기반 레벨업 + 자체 5스테이지 설문 v1 (2026-12-24 확정 정책 반영)
-- =====================================================================
-- 2026-12-24 석담님 최종 확정: ① 초대 포인트 일·연 상한 제거(무결성·어뷰징 차단만 유지)
--   ② 연도 무관 누적, Lv.1 후에만 초대 코드 발급 ③ 기존 Lv.1 전원 Lv.2(200pt) 일괄 승급 소급
--   ④ 원응답 영구 보존 ⑤ 공용 레벨코드 신규 발급 중단·기존 코드는 만료일까지 유지
--
-- 이 초안이 만드는 것 (모두 신규. 기존 테이블·함수·제약을 변경하지 않는다)
--   beagu_private.point_policy_v1                 포인트·레벨 정책 상수
--   beagu_private.survey_question_catalog_v1      2026 문항 카탈로그(스테이지·유형·보기) + Q01~Q51 시드(5스테이지 주관식 Q51 포함)
--   beagu_private.point_accounts_v1               포인트 소유자(member_id) 등록
--   beagu_private.point_ledger_v1                 append-only 포인트 원장(멱등 키 포함)
--   beagu_private.survey_sessions_v1              응답자·연도별 설문 세션(상태 머신·이어하기)
--   beagu_private.survey_stage_answers_v1         문항별 응답(개인 원응답, 비공개)
--   beagu_private.survey_stage_completions_v1     스테이지 완료 기록(중복 적립 차단)
--   beagu_private.survey_invite_codes_v1          개인 초대 코드(발급/비활성)
--   beagu_private.survey_invite_attributions_v1   초대 유입 판정 기록(어뷰징·품질 큐)
--   beagu_private.v_point_totals_v1               포인트 합계·레벨 뷰
--   beagu_private.v_survey_answer_analytics_v1    반출용 비식별 응답 뷰(회원·토큰·기기 제외)
--   beagu_private.* 내부 함수 (point_level_from_total_v1, point_total_v1,
--     point_award_v1, survey_validate_answer_v1, survey_subjective_score_v1, survey_state_json_v1,
--     survey_ensure_member_v1, survey_session_for_token_v1,
--     member_for_level_session_v1, survey_credit_invite_v1)
--   public.beagu_survey_start_v1                  세션 시작·이어하기(로그인 세션 결속 포함)
--   public.beagu_survey_state_v1                  현재 상태·응답 재개 조회
--   public.beagu_survey_set_school_v1             학교 선택
--   public.beagu_survey_save_answer_v1            문항 응답 자동 저장
--   public.beagu_survey_submit_stage_v1           스테이지 제출(+포인트 적립·초대 판정)
--   public.beagu_survey_invite_issue_v1           초대 코드 발급(Lv1 이상)
--   public.beagu_survey_invite_status_v1          초대 현황 조회
--   public.beagu_member_level_v1                  회원 레벨(0/1/2) 판정 — 인증 연동용
--   public.beagu_member_points_v1                 회원 포인트·레벨·원장 요약
--   public.beagu_points_ledger_v1                 회원 원장 목록(관리·검증용)
--   public.beagu_points_summary_v1                포인트 화면 요약(beagu-level-api points_summary)
--   public.beagu_referral_code_v1                 레벨 세션 기반 초대 코드 발급/조회(beagu-level-api referral_code)
--   public.beagu_points_backfill_legacy_v1        기존 Lv.1 전원 Lv.2 일괄 승급 소급(드라이런/적용)
--   public.beagu_point_admin_adjust_v1            관리자 포인트 조정(음수 포함, 사유 필수)
--   public.beagu_survey_admin_stats_v1            운영 모니터링 집계
--
-- 절대 규칙
--   * 원응답(개인 응답)은 beagu_private에만 둔다. anon/authenticated 직접 접근 금지,
--     공개 RPC·공개 뷰·집계에 원응답을 내보내지 않는다. Q51 자유서술은 is_private=true.
--   * 포인트는 서버(security definer 함수)만 적립한다. 클라이언트가 보낸 점수·레벨은 받지 않는다.
--   * 포인트 원장은 append-only. 수정·삭제 대신 ADMIN_ADJUST(음수)로 보정한다.
--   * 기존 인증 함수(beagu_participation_auth_v2, beagu_level_sessions 등)와 제약
--     (member_short_codes_v2.account_level 0/1/3)은 이 초안에서 건드리지 않는다.
--     Lv2 반영에 필요한 패치는 design.md 5.4절의 Day 3 작업 목록을 따른다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) 정책 상수 (문서화 + 코드에서 참조)
-- ---------------------------------------------------------------------
create table if not exists beagu_private.point_policy_v1 (
  policy_key   text primary key,
  int_value    integer not null check (int_value >= 0),
  description  text not null default '',
  updated_at   timestamptz not null default now()
);

insert into beagu_private.point_policy_v1 (policy_key, int_value, description) values
  ('lv1_threshold',       100, 'Lv.1 달성 누적 포인트'),
  ('lv2_threshold',       200, 'Lv.2 달성 누적 포인트'),
  ('stage1_points',       100, '1스테이지(필수: 학교+Q01~Q13) 완료 포인트'),
  ('stage2_points',        30, '2스테이지(선택: Q14~Q27) 완료 포인트'),
  ('stage3_points',        35, '3스테이지(선택: Q28~Q37) 완료 포인트'),
  ('stage4_points',        35, '4스테이지(선택: Q38~Q50) 완료 포인트'),
  ('stage5_points_max',   120, '5스테이지(주관식: Q51 현장의 목소리) 최고 포인트'),
  ('stage5_min_chars',     20, '5스테이지 주관식 평가 최소 글자 수(공백 제외) — 미만이면 0pt'),
  ('stage5_basic_chars',   30, '5스테이지 기본 참여 최소 글자 수(공백 제외)'),
  ('stage5_basic_points',  30, '5스테이지 기본 참여 포인트(의미 있는 문장)'),
  ('stage5_faithful_chars', 100, '5스테이지 충실 서술 최소 글자 수(공백 제외)'),
  ('stage5_faithful_points', 70, '5스테이지 충실 서술 포인트(구체적 맥락 2범주 이상 또는 키워드 3개 이상)'),
  ('stage5_deep_chars',   250, '5스테이지 심층·고품질 최소 글자 수(공백 제외)'),
  ('stage5_deep_points',  120, '5스테이지 심층·고품질 포인트(맥락 3범주 이상 + 질 지표 2범주 이상)'),
  ('invite_valid_points', 100, '유효 초대 1명당 포인트(1명 유효→Lv.1 100+100=200 Lv.2). 2026-12-24 확정: 일·연 상한 없이 누적')
on conflict (policy_key) do nothing;

comment on table beagu_private.point_policy_v1 is
  '포인트·레벨·초대 정책 상수 (Day 1 확정안). 변경은 새 행이 아니라 int_value update로 하고 감사 기록을 남긴다.';

-- 소급 기준 시각: 이 시점 이전에 만들어진 members_v1 계정만 기존 Lv.1 소급 대상이다.
-- (이후 자체설문으로 Lv.1에 오른 회원에게 소급 포인트가 중복 지급되는 것을 막는다.)
create table if not exists beagu_private.point_legacy_cutoff_v1 (
  singleton  boolean primary key default true check (singleton),
  cutoff_at  timestamptz not null default now()
);
insert into beagu_private.point_legacy_cutoff_v1 (singleton, cutoff_at)
values (true, now()) on conflict (singleton) do nothing;
comment on table beagu_private.point_legacy_cutoff_v1 is
  '소급 마이그레이션 기준 시각(마이그레이션 적용 시점). members_v1.created_at < cutoff_at 인 기존 계정만 소급한다.';

-- ---------------------------------------------------------------------
-- 1) 2026 문항 카탈로그 (스테이지·유형·보기) — questionnaire-2026.mjs에서 생성
--    * Q01~Q50: 공개 문항 카탈로그(2026 survey 수정5 v1.2) 원문 그대로
--    * Q51: 5스테이지 '현장의 목소리' 주관식(비공개 문항). required=false,
--           is_private=true 로 등록하고, 입력량·질에 따른 차등 포인트(0/30/70/120)를 지급한다.
--    * Q45는 체크박스 그리드(행마다 여러 열 선택) → grid_multiple=true
--      (scripts/beagu-2026-results-core.js 의 multiple: meta.kind==='multi'||id==='Q45' 와 동일)
-- ---------------------------------------------------------------------
create table if not exists beagu_private.survey_question_catalog_v1 (
  survey_year   smallint not null check (survey_year between 2023 and 2100),
  question_id   text not null check (question_id ~ '^Q([0-4][0-9]|5[01])$'),
  stage         smallint not null check (stage between 1 and 5),
  sort_order    smallint not null check (sort_order between 1 and 99),
  kind          text not null check (kind in ('choice','multi','grid','time','text')),
  required      boolean not null default true,
  grid_multiple boolean not null default false,
  title         text not null,
  description   text not null default '',
  options       jsonb not null default '[]'::jsonb,
  grid_rows     jsonb not null default '[]'::jsonb,
  grid_columns  jsonb not null default '[]'::jsonb,
  is_private    boolean not null default false,
  primary key (survey_year, question_id),
  constraint survey_question_catalog_stage_unq unique (survey_year, question_id, stage),
  constraint survey_question_catalog_stage_range check (
    (stage = 1 and question_id between 'Q01' and 'Q13') or
    (stage = 2 and question_id between 'Q14' and 'Q27') or
    (stage = 3 and question_id between 'Q28' and 'Q37') or
    (stage = 4 and question_id between 'Q38' and 'Q50') or
    (stage = 5 and question_id = 'Q51')
  )
);

comment on table beagu_private.survey_question_catalog_v1 is
  '자체설문 문항 카탈로그(2026, 5스테이지). 공개 문항 원문은 questionnaire-2026.mjs와 동일. Q51은 5스테이지 비공개 주관식.';

-- 2026 시드 (51행)
insert into beagu_private.survey_question_catalog_v1
  (survey_year, question_id, stage, sort_order, kind, required, grid_multiple, title, description, options, grid_rows, grid_columns, is_private)
values
  (2026, 'Q01', 1, 1, 'choice', true, false, '교직원 친목·체육·회식에 참여하지 않겠다는 선택이 자연스럽게 받아들여진다.', '관련 활동이 없거나 활동별 차이가 커서 판단하기 어려우면 ‘판단하기 어렵다’를 선택해 주세요.',
   $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q02', 1, 2, 'choice', true, false, '연가·조퇴를 사용할 때 관리자에게 직접 찾아가 보고해야 한다.', '',
   $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q03', 1, 3, 'choice', true, false, '병가 사용 시 정해진 복무 절차 외의 허락을 받거나 사용 자제를 요구받는다.', '',
   $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q04', 1, 4, 'choice', true, false, '관리자나 다수와 다른 의견을 말하면 불이익이나 관계상의 압박이 걱정된다.', '',
   $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q05', 1, 5, 'choice', true, false, '수업·평가·학급 운영에서 전문적 판단보다 기존 관행을 따르도록 요구받는다.', '',
   $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q06', 1, 6, 'choice', true, false, '업무·보직 배정 기준이 구성원에게 공유되어 있다.', '',
   $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q07', 1, 7, 'choice', true, false, '업무·보직 배정 기준이 사람에 따라 달라지지 않고 일관되게 적용된다.', '배정 기준을 모르거나 적용 사례를 알 수 없으면 ‘판단하기 어렵다’를 선택해 주세요.',
   $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q08', 1, 8, 'choice', true, false, '신규·전입·저연차라는 이유만으로 특정 업무(학년·교과 교육과정 계획 포함)를 우선 맡긴다.', '',
   $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q09', 1, 9, 'choice', true, false, '업무 배정이나 학교 운영 결정에 이의를 제기하면 조정·재검토를 받을 수 있다.', '',
   $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q10', 1, 10, 'choice', true, false, '심각한 학부모 민원·갈등이 생기면 관리자 등 학교 차원에서 함께 대응한다.', '대응 사례를 알 수 없으면 ‘판단하기 어렵다’를 선택해 주세요.',
   $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q11', 1, 11, 'choice', true, false, '교사 혼자 감당하기 어려운 학생지도 문제가 생기면 관리자 등이 함께 대응한다.', '대응 사례를 알 수 없으면 ‘판단하기 어렵다’를 선택해 주세요.',
   $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q12', 1, 12, 'choice', true, false, '방학 중 교사 근무조·당번을 어떻게 운영합니까?', '새학년 준비일, 개인 업무, 수업·연수 참여는 제외합니다. 2026 교직존중·수직성 지수 13문항에 포함됩니다.',
   $q$["운영하지 않는다", "희망자만 참여한다", "희망과 관계없이 배정하지만 조정할 수 있다", "희망과 관계없이 배정하고 조정하기 어렵다", "잘 모르겠다", "기타"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q13', 1, 13, 'choice', true, false, '성별·나이를 이유로 비공식 업무를 맡기는 일이 있습니까?', '행사 보조, 의자 정리, 제설, 다과 준비, 친목회 역할 등 정식 업무분장 외의 일입니다. 2026 교직존중·수직성 지수 13문항에 포함됩니다.',
   $q$["그런 일이 없다", "요청은 있지만 자유롭게 거절할 수 있다", "거절하면 눈치나 부담을 준다", "사실상 거절하기 어렵다", "판단하기 어렵다", "기타"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q14', 2, 14, 'choice', true, false, '관계의 범위는 어느 쪽에 가깝습니까?', 'A: 업무시간 안의 업무적 관계 중심 / B: 업무 밖의 친교까지 이어지는 관계',
   $q$["A에 매우 가깝다", "A에 조금 가깝다", "두 모습이 비슷하게 나타난다", "B에 조금 가깝다", "B에 매우 가깝다", "해당하지 않거나 판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q15', 2, 15, 'choice', true, false, '의사결정은 어느 쪽에 가깝습니까?', 'A: 구성원 간 합의를 충분히 만든 뒤 결정 / B: 관리자에게 판단 권한을 맡김. 사례마다 다르면 학교의 일반적인 방식으로 답해 주세요.',
   $q$["A에 매우 가깝다", "A에 조금 가깝다", "두 모습이 비슷하게 나타난다", "B에 조금 가깝다", "B에 매우 가깝다", "해당하지 않거나 판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q16', 2, 16, 'choice', true, false, '새로운 방식을 도입할 때 어느 쪽에 가깝습니까?', 'A: 먼저 시도하면서 조정 / B: 충분히 검토한 뒤 도입',
   $q$["A에 매우 가깝다", "A에 조금 가깝다", "두 모습이 비슷하게 나타난다", "B에 조금 가깝다", "B에 매우 가깝다", "해당하지 않거나 판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q17', 2, 17, 'choice', true, false, '수업·학급 운영 방식은 어느 쪽에 가깝습니까?', 'A: 학년·학교가 공동으로 맞춤 / B: 교사마다 다르게 운영',
   $q$["A에 매우 가깝다", "A에 조금 가깝다", "두 모습이 비슷하게 나타난다", "B에 조금 가깝다", "B에 매우 가깝다", "해당하지 않거나 판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q18', 2, 18, 'choice', true, false, '새학년 준비를 위해 지정된 출근일은 며칠입니까?', '2026년 3월 1일 이전, 현재 학교가 본인에게 출근하도록 정한 날입니다. 회의 유무와 관계없이 세고 자율 출근은 제외합니다. 반일 출근도 1일입니다.',
   $q$["1일 이하", "2~3일", "4~5일", "6~7일", "8일 이상", "잘 모르거나 당시 참여하지 않았다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q19', 2, 19, 'time', true, false, '학교가 정한 통상적인 출근 시각을 알려 주세요.', '예: 08:30. 본인이 실제 도착한 시각이나 통근 소요 시간이 아닙니다.',
   $q$[]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q20', 2, 20, 'time', true, false, '학교가 정한 통상적인 퇴근 시각을 알려 주세요.', '예: 16:30. 본인이 실제 퇴근한 시각이나 통근 소요 시간이 아닙니다.',
   $q$[]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q21', 2, 21, 'choice', true, false, '올해, 퇴근 후 또는 휴일 중에 업무연락을 받은 날은 며칠입니까?', '2026년 현재 학교에서 실제 근무한 기간을 기준으로 답해 주세요. 학교 내부 전화·메신저 연락이며 같은 날 여러 번 받아도 1일입니다. 휴직 중 연락은 제외합니다.',
   $q$["0일", "1일", "2~3일", "4~7일", "8일 이상", "잘 모르겠다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q22', 2, 22, 'grid', true, false, '현재 학교의 장기재직휴가 사용·승인 분위기는 어떻습니까?', '2026학년도 현재 학교에서 직접 관찰하거나 공식적으로 확인한 사실을 기준으로 답해 주세요. 동료 사용 사례가 보이지 않더라도 대상자가 없거나 신청하지 않았다면 ‘판단하기 어렵다’를 선택합니다. 법령·교육청 지침에 따른 학사일정 조정이나 대체인력 확보를 위한 협의는 부당한 거부와 구분합니다. 행마다 판단이 어려우면 마지막 보기를 선택해 주세요.',
   $q$[]$q$::jsonb, $q$["자격을 갖춘 동료교사가 장기재직휴가를 실제로 사용한 사례가 있다", "자격을 갖춘 교사는 주변의 눈치를 보지 않고 장기재직휴가를 신청할 수 있다", "관리자는 정당한 운영상 사유가 없다면 장기재직휴가 신청을 승인한다"]$q$::jsonb, $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, false),
  (2026, 'Q23', 2, 23, 'choice', true, false, '담임교사인 본인의 주당 정규 수업 시수는 얼마입니까?', '시간표상 수업 시수이며 보결·방과후 수업은 제외합니다.',
   $q$["19시간 이하", "20~21시간", "22시간", "23시간 이상", "담임교사가 아니다", "잘 모르겠다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q24', 2, 24, 'choice', true, false, '담임교사인 본인이 한 달에 작성하는 공문은 몇 건입니까?', '2026학년도 근무한 달의 평균입니다. 내부결재·대외발송 기안 포함, 단순 열람·결재·자료 입력·제출 제외.',
   $q$["월평균 1건 미만", "월평균 1~2건", "월평균 3~5건", "월평균 6건 이상", "담임교사가 아니다", "잘 모르겠다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q25', 2, 25, 'choice', true, false, '담임 학급의 정기 성적표 안내는 연간 몇 회입니까?', '학교가 정한 정기적인 평가 결과 안내·통지 횟수입니다. 시험지 반환이나 수시 상담·연락은 제외합니다.',
   $q$["0~1회", "2회", "3회", "4회 이상", "담임교사가 아니다", "잘 모르겠다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q26', 2, 26, 'multi', true, false, '현재 학교에서 교사가 담당하는 행정업무를 모두 선택해 주세요.', '본인이 맡지 않더라도 교사 중 누군가 실제 담당하면 선택하세요. 행정실·교육공무직·외부업체만 맡는 업무는 제외. 해당 없음·잘 모르겠다는 다른 항목과 함께 선택하지 마세요.',
   $q$["교과서 구입", "물품 구입", "예산 품의", "강사 채용", "강사 급여 관리", "방과후 자유수강권 관리", "학생 통신비 지원", "학교운영위원회 운영", "정보공시", "평생교육", "민방위훈련", "유무선 네트워크 관리", "전산실 관리", "하드디스크 파기", "업무 메신저 관리", "학교 홈페이지 관리", "CCTV 관리", "정보기기 관리·불용처리(프린터 제외)", "프린터 관리", "위 업무 중 교사가 담당하는 업무가 없다", "잘 모르겠다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q27', 2, 27, 'grid', true, false, '다음 업무·복무 관행이 있습니까?', '토요일 근무는 정기·비정기 포함, 자율 출근 제외. 주간학습안내를 작성하지 않으면 관리자 결재도 ‘없다’로 답하세요. 특정 행이 수직성의 구조적 단서를 제공해도 그리드 전체를 수직성 점수에 합산하지 않습니다.',
   $q$[]$q$::jsonb, $q$["주간학습안내를 정기적으로 작성한다", "주간학습안내에 관리자 결재를 받는다", "조퇴 결재선에 학년부장이 포함된다", "학교가 정한 토요일 근무가 있다", "교사가 교문 교통지도·주차지도를 맡는다"]$q$::jsonb, $q$["있다", "없다", "잘 모르겠다"]$q$::jsonb, false),
  (2026, 'Q28', 3, 28, 'choice', true, false, '학부모 민원은 주로 누가 처음 대응합니까?', '학부모가 교사나 학교에 불만·문제를 제기했을 때 최초 대응 주체입니다.',
   $q$["담임교사", "담임교사와 부장교사 등", "관리자나 별도 담당팀", "사안에 따라 크게 다르다", "잘 모르겠다", "기타"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q29', 3, 29, 'choice', true, false, '현재 학교에서 하이톡을 교사들이 사용하는 방식은 어느 쪽에 가깝습니까?', '하이톡은 하이클래스의 교사·학부모 1:1 채팅 기능을 뜻합니다. 학교 차원의 공식 운영 여부와 동료교사의 자발적인 이용을 구분해 주세요. 다른 소통 앱을 이용하는 학교는 첫 번째 보기를 선택합니다. 공식 소통수단 지정 자체를 부당한 강요로 해석하지 않습니다.',
   $q$["하이톡을 사용하지 않거나 학교에 도입되어 있지 않다", "일부 교사가 자발적으로 사용하고, 다른 교사는 다른 방식으로 소통한다", "대부분의 교사가 자발적으로 사용하며, 사용하지 않아도 불이익이 없다", "많은 교사가 사용하며, 사용하지 않으면 동료 사이에 눈치나 부담이 있다", "학교·관리자의 권고로 사용하며, 원하지 않을 때 거절하기 어렵다", "학교에서 공식 소통수단으로 지정하여 사용하고 있다(개인별 자율성은 판단하기 어렵다)", "동료교사들의 사용 현황을 잘 모르겠다", "기타"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q30', 3, 30, 'choice', true, false, '수업 중 학생 분리가 필요하면 어떻게 대응합니까?', '수업을 계속하기 어려울 정도의 학생지도 상황에서 실제로 이루어진 대응을 기준으로 답해 주세요.',
   $q$["다른 담당자가 맡아 교사는 수업을 계속한다", "다른 담당자가 맡지만 일관되지는 않다", "분리해도 수업하는 교사가 함께 맡아야 한다", "분리할 여건이 없어 수업 교사가 교실에서 대응한다", "경험이 없거나 판단하기 어렵다", "기타"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q31', 3, 31, 'choice', true, false, '올해 교권침해와 관련해 병가를 쓰거나 퇴직한 교사가 있습니까?', '2026학년도 현재 학교에서 직접 확인한 범위만 답해 주세요. 소문으로 판단하지 마세요. 이 응답은 학교별로 공개하거나 존중지수에 합산하지 않습니다.',
   $q$["있는 것으로 알고 있다", "없는 것으로 알고 있다", "잘 모르겠다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q32', 3, 32, 'grid', true, false, '다음 학교 조직·운영 체계 및 사업이 있습니까?', '조직과 공식 운영 절차, IB 등 공모·지정 사업의 현재 운영 여부를 확인합니다. 판단하기 어려운 항목은 ‘잘 모르겠다’를 선택해 주세요.',
   $q$[]$q$::jsonb, $q$["학부모 민원 1차 대응팀", "수업이 적거나 없는 교사로 구성된 업무전담팀", "학교 대표번호에 응대하는 담당자·체계", "늘봄실장", "외부인 출입 통제", "학부모 등 방문예약제", "IB 등 공모·지정 사업을 현재 운영한다"]$q$::jsonb, $q$["있다", "없다", "잘 모르겠다"]$q$::jsonb, false),
  (2026, 'Q33', 3, 33, 'grid', true, false, '학생을 지원하는 조직·인력·프로그램이 있습니까?', '교사 개인의 일상적 지도만 있으면 ‘없다’입니다. 대상 학생이 없어도 지원 체계가 있으면 ‘있다’입니다.',
   $q$[]$q$::jsonb, $q$["위기학생 지원", "특수교육 대상 학생 지원", "다문화학생 지원"]$q$::jsonb, $q$["있다", "없다", "대상 학생이 없다", "잘 모르겠다"]$q$::jsonb, false),
  (2026, 'Q34', 3, 34, 'choice', true, false, '담임 학급의 올해 교외 체험학습은 몇 회입니까?', '2026학년도 실시 또는 일정 확정된 교외 체험학습입니다. 수학여행·숙박체험 포함, 연속 일정은 1회입니다. 정기적 교외 수업은 제외합니다.',
   $q$["0회", "1회", "2회", "3회 이상", "담임교사가 아니다", "잘 모르겠다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q35', 3, 35, 'multi', true, false, '올해 학교에서 운영한 학생·학부모 대상 행사·활동·단체를 모두 선택해 주세요.', '2026학년도 실시했거나 일정 확정된 행사, 실제 운영 중인 단체·활동 중 확인한 항목을 모두 선택해 주세요. ‘운영’ 항목은 단체가 존재하고 실제 활동하는 경우 선택합니다. 해당 없음·잘 모르겠다는 다른 항목과 함께 선택하지 마세요.',
   $q$["교장 훈화가 있는 전교생 방송조회", "교장 훈화가 있는 전교생 집합조회", "학교 운동회·체육대회", "학예 발표회·학교축제", "공개 수업", "교내 대회", "당일 현장체험학습", "수학여행·기타 숙박체험", "당일 수련활동", "숙박 수련활동", "교외 생존수영", "교내 생존수영", "바자회", "학생 자치회", "학생회 선거", "학생 동아리", "청소년단체(스카우트, 아람단)", "상담 주간", "학부모 총회", "그 밖의 학부모 초청 행사", "학부모회 운영", "녹색학부모회 운영", "학생 운동부 운영", "위 항목에 해당하는 행사·활동이 없다", "잘 모르겠다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q36', 3, 36, 'multi', true, false, '올해 학교에서 운영한 교직원 대상 행사·모임·단체를 모두 선택해 주세요.', '2026학년도 실시했거나 일정이 확정된 행사 및 실제 운영된 교직원 모임·단체 중 확인한 항목을 선택하세요. 친목회 운영 여부와 친목회 행사 개최 여부는 구분합니다. 스포츠 종목은 다음 문항에서 별도로 조사합니다. 해당 없음·잘 모르겠다는 다른 항목과 함께 선택하지 마세요.',
   $q$["교직원 친목회 운영", "친목회 행사", "그 밖의 교직원 동아리", "교직원 친목 목적 숙박여행", "교육과정 워크숍", "숙박을 포함한 업무 워크숍·연수", "상조회", "위 항목에 해당하는 행사·활동이 없다", "잘 모르겠다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q37', 3, 37, 'multi', true, false, '올해 학교에서 운영한 교직원 스포츠활동의 종목을 모두 선택해 주세요.', '2026학년도 학교에서 실시한 스포츠 모임·동아리·교직원 대상 행사 중 아는 종목을 모두 선택하세요. 근무시간 안팎, 학교 주최 및 교직원 자율 모임을 포함하고 개인적으로만 하는 운동은 제외합니다. 1회성이라도 실제 운영했다면 포함합니다. ‘운영하지 않는다’와 ‘잘 모르겠다’는 다른 종목과 함께 선택하지 마세요. 스포츠 종목의 존재와 참여 강제성은 별개의 문제이며, 참여의 자유는 필수 Q01에서 조사합니다.',
   $q$["배구", "피클볼", "탁구", "배드민턴", "등산·트레킹", "걷기·러닝", "축구·풋살", "족구", "농구", "테니스", "볼링", "요가·필라테스", "그 밖의 스포츠 종목", "교직원 스포츠활동을 운영하지 않는다", "잘 모르겠다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q38', 4, 38, 'choice', true, false, '근무 중 업무에서 벗어나 잠시 쉴 수 있습니까?', '휴게실 유무와 별개로 실제 잠시 쉴 수 있는 여건을 묻습니다. 시설·환경 및 근무여건 분석 항목이며 수직성 점수에는 넣지 않습니다.',
   $q$["필요할 때 잠시 쉴 수 있다", "공간은 있지만 업무 때문에 쉬기 어렵다", "업무 여유는 있지만 쉴 공간이 부족하다", "업무와 공간 문제로 쉬기 어렵다", "다른 이유로 쉬기 어렵다", "판단하기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q39', 4, 39, 'choice', true, false, '출근할 때 주차 공간은 어떻습니까?', '시설·환경 항목입니다. 자동차로 출근하지 않으면 별도의 보기를 선택하세요.',
   $q$["거의 부족하지 않다", "가끔 부족하다", "자주 부족하다", "교내에 주차할 수 없다", "자동차로 출근하지 않는다", "잘 모르겠다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q40', 4, 40, 'grid', true, false, '다음 급식·복지·관행이 있습니까?', '자유 참여하는 공동 구매는 의무 부담에서 제외합니다. 예산 지원과 의무 부담이 함께 있으면 두 행 모두 ‘있다’로 답하세요.',
   $q$[]$q$::jsonb, $q$["우유급식", "교실급식", "학교 예산으로 교직원 다과·간식을 지원한다", "교직원이 다과비·간식비를 의무적으로 부담한다", "졸업앨범에 교사 사진을 싣는다"]$q$::jsonb, $q$["있다", "없다", "잘 모르겠다"]$q$::jsonb, false),
  (2026, 'Q41', 4, 41, 'grid', true, false, '학교가 제공하는 개인 업무용 물품은 어떻습니까?', '학교 제공 물품만 답해 주세요. 듀얼 모니터는 본인 컴퓨터에 동시에 쓰는 두 화면이며 노트북 화면 포함. 수업용 TV·전자칠판 제외. 시설·환경 항목입니다.',
   $q$[]$q$::jsonb, $q$["교사용 데스크톱 PC", "듀얼 모니터 환경", "교사용 노트북", "개인 사물함"]$q$::jsonb, $q$["개인별로 제공", "공동으로 제공", "제공하지 않음", "잘 모르겠다"]$q$::jsonb, false),
  (2026, 'Q42', 4, 42, 'grid', true, false, '학교의 교직원 공간·복지시설 이용 현황은 어떻습니까?', '현재 주로 근무하는 건물·캠퍼스 기준. ‘전용’은 해당 기능을 위한 독립 공간입니다. 학부모 상담실에는 민원상담 공간을 포함합니다. 학생 상담실과 Wee클래스는 별도 조사합니다.',
   $q$[]$q$::jsonb, $q$["교사 휴게실", "학년 연구실", "전담 연구실", "교직원 화장실", "탕비 공간", "학습준비물실", "샤워 공간", "수유 공간", "체력단련실", "교직원 식당", "학부모 상담실", "학생 상담실(Wee클래스 제외)", "Wee클래스", "교직원이 이용할 수 있는 전기차 충전시설", "엘리베이터"]$q$::jsonb, $q$["전용 공간으로 이용 가능", "다른 용도와 함께 쓰지만 이용 가능", "공간은 있으나 이용하기 어려움", "공간 없음", "잘 모르겠다"]$q$::jsonb, false),
  (2026, 'Q43', 4, 43, 'multi', true, false, '교실에 배치된 기기는 무엇입니까?', '현재 주로 수업하는 교실 기준, 개인 소유 기기 제외. 빈칸은 기기가 없다는 뜻이 아닌 ‘미확인’으로 처리합니다.',
   $q$["TV", "전자칠판", "공기청정기", "냉난방기", "선풍기", "에어컨바람막이"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q44', 4, 44, 'multi', true, false, '냉난방과 화장실 온수 사용은 어떻습니까?', '주요 근무 공간의 냉방·난방과 자주 이용하는 화장실 온수 중 실제 사용 가능한 항목을 모두 선택하세요. 빈칸은 ‘미확인’으로 처리합니다.',
   $q$["냉방", "난방", "온수"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q45', 4, 45, 'grid', true, true, '교직원이 학교의 비품·통신시설을 이용할 수 있는 공간은 어디입니까?', '각 행에 대해 실제 이용 가능한 위치를 모두 선택해 주세요. 개인 소유 비품·휴대전화는 제외합니다. 교사용 와이파이는 연결이 안정적인 공간과 불안정한 공간을 구분하여 답합니다. 학교 제공 업무용 전화는 통화 녹음 기능이 실제로 제공되는 경우에만 위치를 선택합니다. 녹음 가능한 전화가 있지만 접근하기 어렵다면 ‘이용 가능한 비품·통신시설 없음’을 선택하고, 확인하지 못했다면 ‘잘 모르겠다’를 선택해 주세요. ‘이용 가능한 비품·통신시설 없음’과 ‘잘 모르겠다’는 같은 행의 다른 위치 보기와 함께 고르지 마세요. 시설·통신환경을 한 번에 응답하므로 수정4 Q28·Q29의 응답 보기와 직접 등치시키지 않습니다.',
   $q$[]$q$::jsonb, $q$["일반 정수기(얼음 기능 없음)", "얼음정수기", "냉장고", "전자레인지", "커피머신", "안마의자", "운동 기구", "흑백 전용 프린터(복합기 제외)", "컬러프린터(복합기 제외)", "복합기", "교사용 와이파이(안정적으로 연결되는 공간)", "교사용 와이파이(연결이 자주 끊기거나 불안정한 공간)", "녹음 가능한 학교 제공 업무용 전화"]$q$::jsonb, $q$["교무실·행정실", "학년 연구실", "교실", "그 밖의 교내 공간", "이용 가능한 비품·통신시설 없음", "잘 모르겠다"]$q$::jsonb, false),
  (2026, 'Q46', 4, 46, 'grid', true, false, '다음 학년도에 예정된 변경이 있습니까?', '2027학년도 공식 안내·확인된 계획만 답해 주세요. 업무분장 개편은 단순 담당자 교체를 제외합니다.',
   $q$[]$q$::jsonb, $q$["교장 변경", "교감 변경", "학교 이전", "건물 공사", "시설 개선", "업무분장 체계 개편", "조직·팀 구성 개편"]$q$::jsonb, $q$["변경 예정", "변경 없음으로 확인", "미정·잘 모르겠다", "해당 없음"]$q$::jsonb, false),
  (2026, 'Q47', 4, 47, 'grid', true, false, '다음 학년도 규모는 어떻게 바뀔 예정입니까?', '학급 증설·감축은 학급 수 증가·감소에 포함합니다.',
   $q$[]$q$::jsonb, $q$["학급 수", "학생 수", "교원 수"]$q$::jsonb, $q$["증가 예정", "유지 예정", "감소 예정", "잘 모르겠다"]$q$::jsonb, false),
  (2026, 'Q48', 4, 48, 'grid', true, false, '다음 학년도 지정·운영 사업 계획은 무엇입니까?', 'IB 관심·후보·인증 단계 변화는 계속 운영에 포함합니다. 기타 사업은 학교가 공식 지정·운영하는 별도 사업을 뜻합니다. ‘IB 등 공모·지정 사업’의 운영 여부는 이 문항의 연구학교·혁신학교·IB·기타 사업 행에서 통합 확인합니다.',
   $q$[]$q$::jsonb, $q$["연구학교", "혁신학교", "IB 운영", "기타 사업 진행 학교"]$q$::jsonb, $q$["새로 시작", "계속 운영(단계 변경 포함)", "운영 종료", "현재도 없고 도입 계획도 없음", "미정·잘 모르겠다"]$q$::jsonb, false),
  (2026, 'Q49', 4, 49, 'grid', true, false, '현재 학교에 대한 종합평가를 알려 주세요.', '두 문장은 각각 독립적으로 평가해 주세요. 두 번째 문장은 거주지·가족·통근·의무전보 등 개인적인 이동 사정을 제외하고 답해 주세요. 해당 학교에서 실제 근무한 경험을 기준으로 답합니다.',
   $q$[]$q$::jsonb, $q$["전반적으로 현재 학교에서 근무하는 데 만족한다", "개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다"]$q$::jsonb, $q$["전혀 그렇지 않다", "그렇지 않다", "보통이다", "그렇다", "매우 그렇다", "판단하기 어렵다"]$q$::jsonb, false),
  (2026, 'Q50', 4, 50, 'choice', true, false, '현재 학교에 대한 만족도나 계속 근무할 의사를 판단할 때 가장 중요하게 고려하는 요소는 무엇입니까?', '마지막 객관식 질문입니다. 좋거나 나쁜 방향에 관계없이, 현재 학교에 대한 평가나 계속 근무할지의 판단에 가장 크게 작용하는 한 가지를 선택해 주세요. 비슷한 요소가 여럿이라도 가장 크게 영향을 주는 것 하나만 골라 주세요. 학교의 실제 상태와 개인의 중요도는 다를 수 있습니다.',
   $q$["교직문화(복무 자율성·업무분장·학교 관행)", "관리자(교장·교감의 리더십과 교사 지원)", "동료교사(협력·관계·갈등)", "거주지·가족·통근 여건", "승진가산점·인사상 이익", "학생(생활지도·수업 여건)", "학부모(소통·민원·협력)", "업무량·업무 강도·수업 시수", "시설·복지·휴식 환경", "그 밖의 요인", "가장 중요한 한 가지를 고르기 어렵다"]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, false),
  (2026, 'Q51', 5, 51, 'text', false, false, '학교 교직문화에 관해 자유롭게 남기고 싶은 이야기가 있으신가요?', '5스테이지 「현장의 목소리」 주관식(비공개). 공백 제외 30자 이상 의미 있는 문장 +30pt, 100자 이상 구체적 맥락 +70pt, 250자 이상 사례·원인·조언 +120pt. 무효·성의 없음은 0pt. 건너뛰기 가능.',
   $q$[]$q$::jsonb, $q$[]$q$::jsonb, $q$[]$q$::jsonb, true)
on conflict (survey_year, question_id) do nothing;

-- ---------------------------------------------------------------------
-- 2) 포인트 계정·원장
--    소유자 키는 기존에 이미 쓰이는 member_id(uuid) 하나로 통일한다.
--      - members_v1.member_id              (신규 개인 계정)
--      - member_legacy_identities_v2.member_id (2026 챌린지 참여자 948명)
--    두 풀이 섞여 있어 members_v1에 FK를 걸 수 없으므로 point_accounts_v1을
--    소유자 레지스트리로 둔다. (member_legacy_identities_v2도 members_v1 FK 없음)
-- ---------------------------------------------------------------------
create table if not exists beagu_private.point_accounts_v1 (
  member_id   uuid primary key,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table beagu_private.point_accounts_v1 is
  '포인트 소유자(member_id) 레지스트리. members_v1 또는 member_legacy_identities_v2의 member_id를 담는다.';

create table if not exists beagu_private.point_ledger_v1 (
  id           uuid primary key default gen_random_uuid(),
  member_id    uuid not null references beagu_private.point_accounts_v1(member_id),
  points       integer not null check (points <> 0 and points between -1000 and 1000),
  reason_code  text not null check (reason_code in (
                 'SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5',
                 'INVITE_VALID','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE','ADMIN_ADJUST')),
  survey_year  smallint check (survey_year is null or survey_year between 2023 and 2100),
  source_type  text not null check (source_type in ('survey_stage','invite_attribution','legacy_backfill','admin')),
  source_id    text not null check (length(source_id) between 1 and 200),
  note         text not null default '',
  created_at   timestamptz not null default now(),
  created_by   text not null default 'system',
  constraint point_ledger_source_once unique (reason_code, source_type, source_id)
);

create index if not exists point_ledger_member_year_idx
  on beagu_private.point_ledger_v1 (member_id, survey_year);

-- 한 회원의 같은 설문연도 1스테이지 보상은 1회뿐 (소급 LEGACY* 는 별도 reason 이라 영향 없음)
create unique index if not exists point_ledger_one_stage1_per_year
  on beagu_private.point_ledger_v1 (member_id, survey_year)
  where reason_code = 'SURVEY_STAGE1';

comment on table beagu_private.point_ledger_v1 is
  'append-only 포인트 원장. (reason_code,source_type,source_id) 고유키로 적립 멱등 보장. 수정·삭제 불가, 보정은 ADMIN_ADJUST.';

-- append-only 가드
create or replace function beagu_private.point_ledger_immutable_v1()
returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'point_ledger_v1 is append-only' using errcode = '42501';
end $$;

drop trigger if exists point_ledger_no_update_delete on beagu_private.point_ledger_v1;
create trigger point_ledger_no_update_delete
  before update or delete on beagu_private.point_ledger_v1
  for each row execute function beagu_private.point_ledger_immutable_v1();

-- ---------------------------------------------------------------------
-- 3) 설문 세션·응답·완료
-- ---------------------------------------------------------------------
create table if not exists beagu_private.survey_sessions_v1 (
  session_id              uuid primary key default gen_random_uuid(),
  survey_year             smallint not null check (survey_year between 2023 and 2100),
  member_id               uuid references beagu_private.point_accounts_v1(member_id),
  respondent_token_sha256 text not null check (respondent_token_sha256 ~ '^[a-f0-9]{64}$'),
  device_hash             text check (device_hash is null or device_hash ~ '^[a-f0-9]{64}$'),
  invite_id               uuid,
  school_id               text references public.schools(school_id),
  status                  text not null default 'in_progress'
                            check (status in ('in_progress','completed','abandoned')),
  current_stage           smallint not null default 1 check (current_stage between 1 and 5),
  highest_stage_completed smallint not null default 0 check (highest_stage_completed between 0 and 5),
  consent_version         text not null default '2026-v1',
  consented_at            timestamptz not null default now(),
  started_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  stage1_completed_at     timestamptz,
  stage2_completed_at     timestamptz,
  stage3_completed_at     timestamptz,
  stage4_completed_at     timestamptz,
  stage5_completed_at     timestamptz,
  completed_at            timestamptz,
  constraint survey_sessions_token_year_key unique (survey_year, respondent_token_sha256)
);

-- 회원 1명·연도 1세션 (로그인 식별이 있으면 토큰보다 우선)
create unique index if not exists survey_sessions_member_year_key
  on beagu_private.survey_sessions_v1 (survey_year, member_id)
  where member_id is not null;

create index if not exists survey_sessions_school_idx
  on beagu_private.survey_sessions_v1 (survey_year, school_id)
  where school_id is not null;

comment on table beagu_private.survey_sessions_v1 is
  '설문 세션(연도·응답자). 상태머신: in_progress(current_stage 1..5) → completed(5스테이지 제출 시). 4스테이지까지 200pt=Lv.2, 5스테이지는 주관식 차등 보상(최대 +120pt).';

create table if not exists beagu_private.survey_stage_answers_v1 (
  session_id   uuid not null references beagu_private.survey_sessions_v1(session_id) on delete restrict,
  survey_year  smallint not null,
  stage        smallint not null check (stage between 1 and 5),
  question_id  text not null,
  answer       jsonb not null check (pg_column_size(answer) <= 8192),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (session_id, question_id),
  constraint survey_stage_answers_catalog_fk
    foreign key (survey_year, question_id, stage)
    references beagu_private.survey_question_catalog_v1 (survey_year, question_id, stage)
);

comment on table beagu_private.survey_stage_answers_v1 is
  '개인 원응답(비공개). 문항 유형별 answer 형식: choice=문자열 또는 {"value":"기타","text":"..."}, multi=문자열 배열, grid={"행": 열 | [열...]}(Q45만 배열), time="HH:MM", text=문자열(Q51).';

create table if not exists beagu_private.survey_stage_completions_v1 (
  session_id      uuid not null references beagu_private.survey_sessions_v1(session_id) on delete restrict,
  survey_year     smallint not null,
  stage           smallint not null check (stage between 1 and 5),
  answered_count  integer not null check (answered_count between 0 and 60),
  answers_sha256  text not null check (answers_sha256 ~ '^[a-f0-9]{64}$'),
  points_awarded  integer not null check (points_awarded between 0 and 1000),
  ledger_id       uuid references beagu_private.point_ledger_v1(id),
  completed_at    timestamptz not null default now(),
  primary key (session_id, stage)
);

comment on table beagu_private.survey_stage_completions_v1 is
  '스테이지 완료 기록. (session_id, stage) PK로 중복 제출·중복 적립을 막는다. 제출된 스테이지 응답은 잠긴다.';

-- ---------------------------------------------------------------------
-- 4) 초대 코드·유입 판정
-- ---------------------------------------------------------------------
create table if not exists beagu_private.survey_invite_codes_v1 (
  invite_id            uuid primary key default gen_random_uuid(),
  member_id            uuid not null unique references beagu_private.point_accounts_v1(member_id),
  code                 text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  code_sha256          text not null unique check (code_sha256 ~ '^[a-f0-9]{64}$'),
  issuer_device_hash   text check (issuer_device_hash is null or issuer_device_hash ~ '^[a-f0-9]{64}$'),
  active               boolean not null default true,
  created_at           timestamptz not null default now(),
  disabled_at          timestamptz
);

comment on table beagu_private.survey_invite_codes_v1 is
  '회원 개인 초대 코드(10자리, I/O/0/1 제외). Lv.1(100pt) 이상만 발급. 회원당 1개(재발급 시 기존 재사용).';

create table if not exists beagu_private.survey_invite_attributions_v1 (
  id                    uuid primary key default gen_random_uuid(),
  survey_year           smallint not null check (survey_year between 2023 and 2100),
  invite_id             uuid not null references beagu_private.survey_invite_codes_v1(invite_id),
  inviter_member_id     uuid not null references beagu_private.point_accounts_v1(member_id),
  invitee_session_id    uuid not null references beagu_private.survey_sessions_v1(session_id),
  invitee_member_id     uuid,
  invitee_identity_hash text not null check (invitee_identity_hash ~ '^[a-f0-9]{64}$'),
  invitee_device_hash   text,
  decision              text not null check (decision in (
                          'credited','self_referral','same_device','duplicate_invitee',
                          'duplicate_session','rate_limited','incomplete_stage1','invalid_code',
                          'pending_review','rejected_quality')),
  evidence              jsonb not null default '{}'::jsonb,
  created_at            timestamptz not null default now(),
  decided_at            timestamptz
);

-- 같은 세션은 1회만, 같은 초대대상(신원 해시)은 전체에서 1회만 'credited'
create unique index if not exists survey_invite_credited_session_key
  on beagu_private.survey_invite_attributions_v1 (invitee_session_id)
  where decision = 'credited';
create unique index if not exists survey_invite_credited_identity_key
  on beagu_private.survey_invite_attributions_v1 (invitee_identity_hash)
  where decision = 'credited';
create index if not exists survey_invite_attributions_inviter_idx
  on beagu_private.survey_invite_attributions_v1 (inviter_member_id, created_at);

comment on table beagu_private.survey_invite_attributions_v1 is
  '초대 유입 판정 원장. decision=credited 일 때만 포인트 적립(INVITE_VALID). 같은 세션/같은 신원 1회 한도, 일·연 상한, pending_review 품질 큐.';

-- survey_sessions.invite_id FK는 초대 테이블 생성 후 연결한다 (순환 참조 회피)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'survey_sessions_invite_id_fkey'
      and conrelid = 'beagu_private.survey_sessions_v1'::regclass
  ) then
    alter table beagu_private.survey_sessions_v1
      add constraint survey_sessions_invite_id_fkey
      foreign key (invite_id) references beagu_private.survey_invite_codes_v1(invite_id);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 5) 권한: 비공개 표는 전면 차단 (security definer 함수로만 접근)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'point_policy_v1','point_legacy_cutoff_v1','survey_question_catalog_v1','point_accounts_v1','point_ledger_v1',
    'survey_sessions_v1','survey_stage_answers_v1','survey_stage_completions_v1',
    'survey_invite_codes_v1','survey_invite_attributions_v1']
  loop
    execute format('alter table beagu_private.%I enable row level security', t);
    execute format('revoke all on table beagu_private.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 6) 레벨 판정·합계 헬퍼
-- ---------------------------------------------------------------------
create or replace function beagu_private.point_policy_int_v1(p_key text)
returns integer
language sql stable security definer set search_path = '' as $$
  select int_value from beagu_private.point_policy_v1 where policy_key = p_key
$$;

create or replace function beagu_private.point_level_from_total_v1(p_total integer)
returns smallint
language sql stable security definer set search_path = '' as $$
  select case
    when coalesce(p_total, 0) >= coalesce(beagu_private.point_policy_int_v1('lv2_threshold'), 200) then 2::smallint
    when coalesce(p_total, 0) >= coalesce(beagu_private.point_policy_int_v1('lv1_threshold'), 100) then 1::smallint
    else 0::smallint
  end
$$;

create or replace function beagu_private.point_total_v1(p_member uuid)
returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(points), 0)::int
  from beagu_private.point_ledger_v1
  where member_id = p_member
$$;

create or replace view beagu_private.v_point_totals_v1 as
  select
    a.member_id,
    coalesce(sum(l.points), 0)::int as total_points,
    beagu_private.point_level_from_total_v1(coalesce(sum(l.points), 0)::int) as level,
    max(l.created_at) as last_ledger_at
  from beagu_private.point_accounts_v1 a
  left join beagu_private.point_ledger_v1 l on l.member_id = a.member_id
  group by a.member_id;

comment on view beagu_private.v_point_totals_v1 is
  '포인트 합계와 레벨(0/1/2) 파생 뷰. 저장하지 않고 원장에서 계산한다.';

-- 비식별 분석용 뷰: member_id·토큰·기기·초대정보 제외, 분석용 의사키만 남김
create or replace view beagu_private.v_survey_answer_analytics_v1 as
  select
    s.survey_year,
    s.school_id,
    encode(extensions.digest(s.session_id::text || ':beagu-analytics-2026', 'sha256'), 'hex') as response_key,
    a.stage,
    a.question_id,
    a.answer
  from beagu_private.survey_stage_answers_v1 a
  join beagu_private.survey_sessions_v1 s using (session_id)
  where s.status = 'completed' or a.stage <= s.highest_stage_completed;

comment on view beagu_private.v_survey_answer_analytics_v1 is
  '집계·연구용 비식별 응답 뷰. 회원·토큰·기기·초대 정보 제외. 공개 API에 그대로 노출 금지(학교별 n>=3 등 기존 공개 정책 게이트 통과 후 집계만 공개).';

-- ---------------------------------------------------------------------
-- 7) 문항 응답 검증 (카탈로그 기반, 서버 전용)
-- ---------------------------------------------------------------------
create or replace function beagu_private.survey_validate_answer_v1(
  p_survey_year integer,
  p_question_id text,
  p_answer      jsonb
) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  q beagu_private.survey_question_catalog_v1%rowtype;
  v text;
  r record;
begin
  if p_answer is null then return false; end if;
  select * into q from beagu_private.survey_question_catalog_v1
    where survey_year = p_survey_year and question_id = p_question_id;
  if not found then return false; end if;

  if q.kind = 'choice' then
    if jsonb_typeof(p_answer) = 'string' then
      v := p_answer #>> '{}';
      return exists (select 1 from jsonb_array_elements_text(q.options) o where o = v);
    end if;
    -- 기타 보기 + 선택적 직접입력: {"value":"기타","text":"..."}
    if jsonb_typeof(p_answer) = 'object' then
      if q.options ? '기타' and p_answer ? 'value'
         and jsonb_typeof(p_answer -> 'value') = 'string' then
        v := p_answer ->> 'value';
        if not exists (select 1 from jsonb_array_elements_text(q.options) o where o = v) then return false; end if;
        if p_answer ? 'text' then
          if v <> '기타' then return false; end if;
          if jsonb_typeof(p_answer -> 'text') <> 'string' then return false; end if;
          if length(p_answer ->> 'text') > 300 then return false; end if;
        end if;
        return true;
      end if;
    end if;
    return false;

  elsif q.kind = 'multi' then
    if jsonb_typeof(p_answer) <> 'array' then return false; end if;
    if jsonb_array_length(p_answer) < 1 or jsonb_array_length(p_answer) > 40 then return false; end if;
    if exists (select 1 from jsonb_array_elements(p_answer) e where jsonb_typeof(e) <> 'string') then return false; end if;
    if (select count(distinct x) from jsonb_array_elements_text(p_answer) x) <> jsonb_array_length(p_answer) then return false; end if;
    if exists (
      select 1 from jsonb_array_elements_text(p_answer) x
      where not exists (select 1 from jsonb_array_elements_text(q.options) o where o = x)
    ) then return false; end if;
    return true;

  elsif q.kind = 'grid' then
    if jsonb_typeof(p_answer) <> 'object' then return false; end if;
    if jsonb_array_length(q.grid_rows) < 1 then return false; end if;
    -- 모든 행이 정확히 한 번씩 있어야 한다
    if (select count(*) from jsonb_object_keys(p_answer)) <> jsonb_array_length(q.grid_rows) then return false; end if;
    if exists (
      select 1 from jsonb_object_keys(p_answer) k
      where not exists (select 1 from jsonb_array_elements_text(q.grid_rows) r0 where r0 = k)
    ) then return false; end if;
    for r in select * from jsonb_each(p_answer) loop
      if q.grid_multiple then
        if jsonb_typeof(r.value) <> 'array' then return false; end if;
        if jsonb_array_length(r.value) < 1 or jsonb_array_length(r.value) > 20 then return false; end if;
        if exists (select 1 from jsonb_array_elements(r.value) e where jsonb_typeof(e) <> 'string') then return false; end if;
        if (select count(distinct x) from jsonb_array_elements_text(r.value) x) <> jsonb_array_length(r.value) then return false; end if;
        if exists (
          select 1 from jsonb_array_elements_text(r.value) x
          where not exists (select 1 from jsonb_array_elements_text(q.grid_columns) c where c = x)
        ) then return false; end if;
      else
        if jsonb_typeof(r.value) <> 'string' then return false; end if;
        if not exists (select 1 from jsonb_array_elements_text(q.grid_columns) c where c = r.value #>> '{}') then return false; end if;
      end if;
    end loop;
    return true;

  elsif q.kind = 'time' then
    if jsonb_typeof(p_answer) <> 'string' then return false; end if;
    return (p_answer #>> '{}') ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$';

  elsif q.kind = 'text' then
    if jsonb_typeof(p_answer) <> 'string' then return false; end if;
    return length(p_answer #>> '{}') <= 2000;

  end if;
  return false;
end $$;

-- ---------------------------------------------------------------------
-- 7-2) 5스테이지 주관식 점수 (프론트 beagu-self-survey-v1.js · Edge core.mjs · points-system-v1.mjs와 동일 규칙)
--   * 무효/성의 없음: 0pt (공백 제외 20자 미만, 같은 글자·단어·문장 반복, 의미 없는 자모·숫자 나열,
--     문장 형태 아님, 질문 문구 복사)
--   * 기본 참여: 공백 제외 30자 이상 의미 있는 문장 → +30pt
--   * 충실 서술: 공백 제외 100자 이상 + 구체적 맥락 2범주 이상(또는 키워드 3개 이상) → +70pt
--   * 심층·고품질: 공백 제외 250자 이상 + 맥락 3범주 이상 + 질 지표 2범주 이상 → +120pt
--   점수는 클라이언트가 보내지 않는다. 저장된 원문에서 이 함수가 다시 계산한다.
-- ---------------------------------------------------------------------
create or replace function beagu_private.survey_subjective_score_v1(p_text text)
returns integer
language plpgsql stable security definer set search_path = '' as $$
declare
  v_text text := coalesce(p_text, '');
  v_trim text := btrim(coalesce(p_text, ''));
  v_compact text;
  v_chars integer;
  v_unique integer;
  v_tokens text[];
  v_token_count integer;
  v_uniq_tokens integer;
  v_good_tokens integer;
  v_letters integer;
  v_sentences text[];
  v_sent_count integer;
  v_uniq_sent integer;
  v_has_ending boolean;
  v_has_punct boolean;
  v_categories integer := 0;
  v_hits integer := 0;
  v_markers integer := 0;
  v_prompt text;
  v_prompt_compact text;
  v_head text;
  v_pts_basic integer := coalesce(beagu_private.point_policy_int_v1('stage5_basic_points'), 30);
  v_pts_faithful integer := coalesce(beagu_private.point_policy_int_v1('stage5_faithful_points'), 70);
  v_pts_deep integer := coalesce(beagu_private.point_policy_int_v1('stage5_deep_points'), 120);
  v_min_chars integer := coalesce(beagu_private.point_policy_int_v1('stage5_min_chars'), 20);
  v_basic_chars integer := coalesce(beagu_private.point_policy_int_v1('stage5_basic_chars'), 30);
  v_faithful_chars integer := coalesce(beagu_private.point_policy_int_v1('stage5_faithful_chars'), 100);
  v_deep_chars integer := coalesce(beagu_private.point_policy_int_v1('stage5_deep_chars'), 250);
begin
  if v_trim = '' then return 0; end if;
  v_compact := regexp_replace(v_text, '\s+', '', 'g');
  v_chars := char_length(v_compact);
  if v_chars < v_min_chars then return 0; end if;

  -- 질문 문구 복사 차단 (카탈로그 Q51 제목과 비교)
  select title into v_prompt from beagu_private.survey_question_catalog_v1
    where survey_year = 2026 and question_id = 'Q51';
  if v_prompt is not null then
    v_prompt_compact := regexp_replace(v_prompt, '\s+', '', 'g');
    v_head := left(v_prompt_compact, least(16, char_length(v_prompt_compact)));
    if v_compact = v_prompt_compact
       or (char_length(v_head) >= 8 and position(v_head in v_compact) > 0
           and char_length(v_compact) <= char_length(v_prompt_compact) + 20) then
      return 0;
    end if;
  end if;

  -- 같은 글자 반복: 고유 글자 비율 < 0.12, 5회 이상 연속, 6자 이하 패턴 4회 이상 반복
  select count(distinct ch) into v_unique from unnest(string_to_array(v_compact, null)) ch;
  if v_unique::numeric / v_chars < 0.12 then return 0; end if;
  if v_compact ~ '(.)\1{4,}' then return 0; end if;
  if v_compact ~ '^(.{1,6})\1{3,}$' then return 0; end if;

  v_tokens := regexp_split_to_array(v_trim, '\s+');
  v_token_count := coalesce(array_length(v_tokens, 1), 0);
  if v_token_count >= 6 then
    select count(distinct regexp_replace(t, '[^가-힣A-Za-z0-9]', '', 'g'))
      into v_uniq_tokens from unnest(v_tokens) t;
    if v_uniq_tokens::numeric / v_token_count < 0.3 then return 0; end if;
  end if;

  -- 같은 문장 반복: 5자 이상 문장 2개 이상에서 고유 문장 비율 < 0.6
  select array_agg(x) into v_sentences from (
    select regexp_replace(s, '\s+', '', 'g') as x
    from regexp_split_to_table(v_trim, '[.!?。？！\n]+') s
  ) q where char_length(x) >= 5;
  v_sent_count := coalesce(array_length(v_sentences, 1), 0);
  if v_sent_count >= 2 then
    select count(distinct x) into v_uniq_sent from unnest(v_sentences) x;
    if v_uniq_sent::numeric / v_sent_count < 0.6 then return 0; end if;
  end if;

  -- 의미 있는 내용(한글 음절·영문) 비율과 문장 형태
  v_letters := char_length(regexp_replace(v_text, '[^가-힣A-Za-z]', '', 'g'));
  if v_letters < greatest(10, floor(v_chars * 0.4)::int) then return 0; end if;

  select count(*) into v_good_tokens from unnest(v_tokens) t
    where char_length(regexp_replace(t, '[^가-힣A-Za-z0-9]', '', 'g')) >= 2;
  v_has_ending := v_trim ~ '(요|다|음|함|죠|네|지|까|면|고|며|서|든|니까|습니다|ㅂ니다|니다)[.!?…~)]?$';
  v_has_punct := v_trim ~ '[.!?。？！]';
  if not (v_good_tokens >= 3 and (v_has_ending or v_has_punct or v_good_tokens >= 5)) then
    return 0;
  end if;

  -- 구체적 맥락 6범주 (분위기·문화 / 업무·복무 / 관리자 / 동료·관계 / 시설·환경 / 학생·학부모)
  if v_text ~ '분위기|문화|관행|소통|회식|친목|화목|경직|딱딱|자유롭|편안|어색|배려|존중|눈치|갈등|관계|팀워크' then v_categories := v_categories + 1; end if;
  if v_text ~ '업무|일과|수업|시수|잡무|행정|업무량|분장|행사|야근|초과|복무|연가|조퇴|출장|공문|결재|당번|방학' then v_categories := v_categories + 1; end if;
  if v_text ~ '교장|교감|관리자|리더|부장|행정실|교무실|권위|위계|지시|승인' then v_categories := v_categories + 1; end if;
  if v_text ~ '동료|선생님|교사|후배|선배|학년|동학년|신규|전입|저경력|초임|함께|서로' then v_categories := v_categories + 1; end if;
  if v_text ~ '시설|공간|주차|화장실|급식|냉난방|에어컨|난방|복지|휴게|연구실|컴퓨터|환경|장비|물품' then v_categories := v_categories + 1; end if;
  if v_text ~ '학생|학급|아이들|학부모|민원|상담|생활지도' then v_categories := v_categories + 1; end if;

  -- 키워드 적중 수(서로 다른 키워드)
  select count(distinct m[1]) into v_hits from regexp_matches(v_text,
    '(분위기|문화|관행|소통|회식|친목|화목|경직|딱딱|자유롭|편안|어색|배려|존중|눈치|갈등|관계|팀워크|업무|일과|수업|시수|잡무|행정|업무량|분장|행사|야근|초과|복무|연가|조퇴|출장|공문|결재|당번|방학|교장|교감|관리자|리더|부장|행정실|교무실|권위|위계|지시|승인|동료|선생님|교사|후배|선배|학년|동학년|신규|전입|저경력|초임|함께|서로|시설|공간|주차|화장실|급식|냉난방|에어컨|난방|복지|휴게|연구실|컴퓨터|환경|장비|물품|학생|학급|아이들|학부모|민원|상담|생활지도)', 'g') m;

  -- 질 지표 4범주 (원인·이유 / 장단점·비교 / 구체 사례 / 조언·제안)
  if v_text ~ '때문|왜냐|원인|덕분|탓|그래서|따라서|그런데|그러나|하지만|그래도|덕에|경향|영향' then v_markers := v_markers + 1; end if;
  if v_text ~ '장점|단점|좋은 점|나쁜 점|좋은점|나쁜점|반면|다만|한편|문제는|문제점|개선|아쉽|불편|편리|혜택|효과|위험|부담' then v_markers := v_markers + 1; end if;
  if v_text ~ '예를 들어|예컨대|사례|실제로|당시|하루|아침|출근|예:|[0-9]+년|[0-9]+개월|[0-9]+월|[0-9]+학기|[0-9]+명' then v_markers := v_markers + 1; end if;
  if v_text ~ '조언|추천|팁|해 주고 싶|해주고 싶|알려 주|알려주|도움|적응|준비하면|처음 오|처음오|새로 오|새로오|신규 선생|전입 선생|초임|저경력|제안|바란다|바래요' then v_markers := v_markers + 1; end if;

  if v_chars >= v_deep_chars and v_categories >= 3 and v_markers >= 2 then
    return v_pts_deep;
  elsif v_chars >= v_faithful_chars and (v_categories >= 2 or v_hits >= 3) then
    return v_pts_faithful;
  elsif v_chars >= v_basic_chars then
    return v_pts_basic;
  end if;
  return 0;
end $$;

-- ---------------------------------------------------------------------
-- 8) 포인트 적립 (유일한 적립 창구)
-- ---------------------------------------------------------------------
create or replace function beagu_private.point_award_v1(
  p_member      uuid,
  p_reason      text,
  p_points      integer,
  p_source_type text,
  p_source_id   text,
  p_survey_year integer default null,
  p_note        text default '',
  p_created_by  text default 'system'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_existing uuid;
  v_id uuid;
  v_total integer;
  v_level smallint;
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
                              'level', beagu_private.point_level_from_total_v1(beagu_private.point_total_v1(p_member)));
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
                                'level', beagu_private.point_level_from_total_v1(beagu_private.point_total_v1(p_member)));
    end if;
  end if;

  begin
    insert into beagu_private.point_ledger_v1
      (member_id, points, reason_code, survey_year, source_type, source_id, note, created_by)
    values
      (p_member, p_points, p_reason, p_survey_year, p_source_type, p_source_id, coalesce(p_note, ''), coalesce(p_created_by, 'system'))
    returning id into v_id;
  exception when unique_violation then
    select id into v_existing from beagu_private.point_ledger_v1
      where reason_code = p_reason and source_type = p_source_type and source_id = p_source_id;
    return jsonb_build_object('awarded', false, 'outcome', 'already_awarded', 'ledger_id', v_existing);
  end;

  v_total := beagu_private.point_total_v1(p_member);
  v_level := beagu_private.point_level_from_total_v1(v_total);

  -- Day 1 호환 동기화: 계정 등급은 0→1 만 올린다.
  -- account_level=2 허용 및 세션 access_level=2 반영은 Day 3 인증 함수 패치와 함께 확장한다.
  if v_level >= 1 then
    update beagu_private.member_short_codes_v2
      set account_level = 1
      where member_id = p_member and not disabled and account_level = 0;
  end if;

  return jsonb_build_object('awarded', true, 'outcome', 'awarded', 'ledger_id', v_id, 'delta', p_points,
                            'total_points', v_total, 'level', v_level);
end $$;

-- ---------------------------------------------------------------------
-- 9) 레벨 세션 → 포인트 소유자(member_id) 해석
--    beagu_level_sessions 한 행에서 개인을 특정할 수 있으면 member_id를 돌려준다.
--    * member_id 있음                         → members_v1 개인 계정
--    * identity_visitor_id 있음 (Lv2 레거시)  → member_legacy_identities_v2
--    * like_actor_id가 beagu_level_codes가 아님 → 레거시 Lv1 방문자
--    * 공용 레벨코드 세션                        → null (개인 귀속 불가)
-- ---------------------------------------------------------------------
create or replace function beagu_private.member_for_level_session_v1(p_token_hash text)
returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  s public.beagu_level_sessions%rowtype;
  v_member uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then return null; end if;
  select * into s from public.beagu_level_sessions
    where token_sha256 = p_token_hash and expires_at > now();
  if not found then return null; end if;
  if s.member_id is not null then return s.member_id; end if;
  if s.identity_visitor_id is not null then
    select li.member_id into v_member from beagu_private.member_legacy_identities_v2 li
      where li.campaign = '2026' and li.visitor_id = s.identity_visitor_id;
    return v_member;
  end if;
  if s.like_actor_id is not null
     and not exists (select 1 from public.beagu_level_codes c where c.id = s.like_actor_id) then
    select li.member_id into v_member from beagu_private.member_legacy_identities_v2 li
      where li.campaign = '2026' and li.visitor_id = s.like_actor_id;
    return v_member;
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- 10) 세션 상태 JSON (이어하기 응답)
-- ---------------------------------------------------------------------
create or replace function beagu_private.survey_state_json_v1(p_session_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
        jsonb_build_object('stage', 5, 'points', beagu_private.point_policy_int_v1('stage5_points_max'),
          'points_mode', 'subjective',
          'required_questions', (select count(*) from beagu_private.survey_question_catalog_v1
                                 where survey_year = s.survey_year and stage = 5 and required))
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
end $$;

create or replace function beagu_private.survey_session_for_token_v1(p_token_hash text, p_survey_year integer)
returns beagu_private.survey_sessions_v1
language sql stable security definer set search_path = '' as $$
  select * from beagu_private.survey_sessions_v1
  where survey_year = p_survey_year and respondent_token_sha256 = p_token_hash
$$;

-- ---------------------------------------------------------------------
-- 11) 회원(members_v1) 확보 — 1스테이지 제출 시 익명 응답자에게 개인 계정·코드 발급
--     * 이미 member_id가 있으면 그대로(레거시면 기존 고유번호를 personal_code로 반환)
--     * 없으면 members_v1 + member_short_codes_v2(10자리 코드) 생성, credential_hash=설문 토큰 해시
-- ---------------------------------------------------------------------
create or replace function beagu_private.survey_ensure_member_v1(p_session_id uuid, p_token_hash text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s beagu_private.survey_sessions_v1%rowtype;
  v_member uuid;
  v_code text;
  v_created boolean := false;
begin
  select * into s from beagu_private.survey_sessions_v1 where session_id = p_session_id for update;
  if not found then raise exception 'survey session not found' using errcode = 'P0002'; end if;

  if s.member_id is not null then
    insert into beagu_private.point_accounts_v1(member_id) values (s.member_id)
    on conflict (member_id) do nothing;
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
    return jsonb_build_object('member_id', s.member_id, 'personal_code', v_code, 'created', false);
  end if;

  begin
    insert into beagu_private.members_v1(participation_code, credential_hash)
    values ('M0-' || upper(encode(extensions.gen_random_bytes(16), 'hex')), p_token_hash)
    returning member_id into v_member;
    v_created := true;
  exception when unique_violation then
    select member_id into v_member from beagu_private.members_v1 where credential_hash = p_token_hash;
  end;
  if v_member is null then
    raise exception 'member allocation failed' using errcode = 'P0001';
  end if;

  v_code := beagu_private.member_short_code_v2(v_member);
  insert into beagu_private.point_accounts_v1(member_id) values (v_member)
  on conflict (member_id) do nothing;
  update beagu_private.survey_sessions_v1
    set member_id = v_member, updated_at = now()
    where session_id = p_session_id and member_id is null;

  return jsonb_build_object('member_id', v_member, 'personal_code', v_code, 'created', v_created);
end $$;

-- ---------------------------------------------------------------------
-- 12) 초대 판정 (1스테이지 완료 시 내부 호출)
--     decision='credited' → 초대자에게 INVITE_VALID +100pt (원장 멱등키=attribution id)
-- ---------------------------------------------------------------------
create or replace function beagu_private.survey_credit_invite_v1(p_session_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s beagu_private.survey_sessions_v1%rowtype;
  inv beagu_private.survey_invite_codes_v1%rowtype;
  prev beagu_private.survey_invite_attributions_v1%rowtype;
  v_decision text;
  v_att_id uuid;
  v_identity text;
  v_quality jsonb := '{}'::jsonb;
begin
  select * into s from beagu_private.survey_sessions_v1 where session_id = p_session_id for update;
  if not found then return jsonb_build_object('decision', 'session_not_found'); end if;
  if s.invite_id is null then return jsonb_build_object('decision', 'no_invite'); end if;

  -- 이미 판정된 유효 결과가 있으면 그대로 반환(재제출 멱등)
  select * into prev from beagu_private.survey_invite_attributions_v1
    where invitee_session_id = p_session_id and decision in ('credited','pending_review')
    order by created_at desc limit 1;
  if found then
    return jsonb_build_object('decision', prev.decision, 'attribution_id', prev.id);
  end if;

  select * into inv from beagu_private.survey_invite_codes_v1 where invite_id = s.invite_id;
  if not found then return jsonb_build_object('decision', 'invalid_code'); end if;

  -- 초대자 단위 직렬화
  perform pg_advisory_xact_lock(hashtextextended(inv.member_id::text, 2613));

  v_identity := encode(extensions.digest(
    coalesce('m:' || s.member_id::text, 't:' || s.respondent_token_sha256), 'sha256'), 'hex');

  -- 1스테이지 직선응답(문자열 응답 13건이 모두 같은 보기, '판단하기 어렵다' 계열 제외)은 수동 검토 큐로
  if (select count(*) from beagu_private.survey_stage_answers_v1 a
      join beagu_private.survey_question_catalog_v1 q
        on q.survey_year = a.survey_year and q.question_id = a.question_id
      where a.session_id = s.session_id and q.stage = 1) >= 13
     and (select count(*) from beagu_private.survey_stage_answers_v1 a
          join beagu_private.survey_question_catalog_v1 q
            on q.survey_year = a.survey_year and q.question_id = a.question_id
          where a.session_id = s.session_id and q.stage = 1
            and jsonb_typeof(a.answer) <> 'string') = 0
     and (select count(distinct a.answer #>> '{}') from beagu_private.survey_stage_answers_v1 a
          join beagu_private.survey_question_catalog_v1 q
            on q.survey_year = a.survey_year and q.question_id = a.question_id
          where a.session_id = s.session_id and q.stage = 1) = 1
     and not exists (
          select 1 from beagu_private.survey_stage_answers_v1 a
          join beagu_private.survey_question_catalog_v1 q
            on q.survey_year = a.survey_year and q.question_id = a.question_id
          where a.session_id = s.session_id and q.stage = 1
            and a.answer #>> '{}' in ('판단하기 어렵다','잘 모르겠다','기타')
     ) then
    v_quality := jsonb_build_object('straightline_stage1', true);
  end if;

  -- 2026-12-24 확정: 초대 포인트 상한(일 3명·연 5명) 제거 — 유효 초대는 제한 없이 누적한다.
  -- 무결성·어뷰징 차단(자기 초대·같은 기기·중복 초대대상·중복 세션·직선응답 검토)은 그대로 유지한다.
  if not inv.active or inv.disabled_at is not null then
    v_decision := 'invalid_code';
  elsif s.highest_stage_completed < 1 then
    v_decision := 'incomplete_stage1';
  elsif s.member_id is not null and s.member_id = inv.member_id then
    v_decision := 'self_referral';
  elsif s.device_hash is not null and inv.issuer_device_hash is not null
        and s.device_hash = inv.issuer_device_hash then
    v_decision := 'same_device';
  elsif exists (select 1 from beagu_private.survey_invite_attributions_v1 a
                where a.invitee_identity_hash = v_identity and a.decision = 'credited') then
    v_decision := 'duplicate_invitee';
  elsif exists (select 1 from beagu_private.survey_invite_attributions_v1 a
                where a.invitee_session_id = s.session_id and a.decision = 'credited') then
    v_decision := 'duplicate_session';
  elsif v_quality ? 'straightline_stage1' then
    v_decision := 'pending_review';
  else
    v_decision := 'credited';
  end if;

  insert into beagu_private.survey_invite_attributions_v1
    (survey_year, invite_id, inviter_member_id, invitee_session_id, invitee_member_id,
     invitee_identity_hash, invitee_device_hash, decision, evidence, decided_at)
  values
    (s.survey_year, inv.invite_id, inv.member_id, s.session_id, s.member_id,
     v_identity, s.device_hash, v_decision, v_quality,
     case when v_decision in ('credited','pending_review') then null else now() end)
  returning id into v_att_id;

  if v_decision = 'credited' then
    perform beagu_private.point_award_v1(
      inv.member_id, 'INVITE_VALID', beagu_private.point_policy_int_v1('invite_valid_points'),
      'invite_attribution', v_att_id::text, s.survey_year, '유효 초대 1명', 'system');
    update beagu_private.survey_invite_attributions_v1 set decided_at = now() where id = v_att_id;
  end if;

  return jsonb_build_object('decision', v_decision, 'attribution_id', v_att_id);
end $$;

-- =====================================================================
-- 13) 공개 RPC (service_role 전용 실행)
-- =====================================================================

-- 13-1) 세션 시작·이어하기
create or replace function public.beagu_survey_start_v1(
  p_token_hash        text,
  p_device_hash       text default null,
  p_level_token_hash  text default null,
  p_invite_code       text default null,
  p_survey_year       integer default 2026
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_session beagu_private.survey_sessions_v1%rowtype;
  v_session_id uuid;
  v_invite_id uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_TOKEN');
  end if;
  if p_device_hash is not null and p_device_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_DEVICE');
  end if;
  if p_level_token_hash is not null and p_level_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_LEVEL_TOKEN');
  end if;
  if p_survey_year is null or p_survey_year < 2026 or p_survey_year > 2100 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_YEAR');
  end if;

  perform pg_advisory_xact_lock(hashtext('survey_start:' || p_survey_year || ':' || p_token_hash), 2611);

  v_member := beagu_private.member_for_level_session_v1(p_level_token_hash);
  if v_member is not null then
    insert into beagu_private.point_accounts_v1(member_id) values (v_member)
    on conflict (member_id) do nothing;
  end if;

  -- (1) 로그인 회원의 기존 세션 우선
  if v_member is not null then
    select * into v_session from beagu_private.survey_sessions_v1
      where survey_year = p_survey_year and member_id = v_member;
    if found then
      if v_session.device_hash is null and p_device_hash is not null then
        update beagu_private.survey_sessions_v1
          set device_hash = p_device_hash, updated_at = now()
          where session_id = v_session.session_id;
      end if;
      return beagu_private.survey_state_json_v1(v_session.session_id);
    end if;
  end if;

  -- (2) 익명 토큰으로 기존 세션
  select * into v_session from beagu_private.survey_sessions_v1
    where survey_year = p_survey_year and respondent_token_sha256 = p_token_hash
    for update;
  if found then
    -- 토큰 세션이 다른 회원의 것이면 섞지 않는다
    if v_session.member_id is not null and v_member is not null and v_session.member_id <> v_member then
      return jsonb_build_object('ok', false, 'error', 'SESSION_TOKEN_CONFLICT');
    end if;
    -- 로그인 회원이 아직 자기 세션이 없으면 익명 세션을 클레임(결속)
    -- 단, 이 익명 세션이 이미 로그인 회원 본인에게 유효 초대를 적립시킨 세션이면 클레임하지 않는다(사후 자기초대 차단).
    if v_member is not null and v_session.member_id is null
       and not exists (
         select 1 from beagu_private.survey_invite_attributions_v1 a
         where a.invitee_session_id = v_session.session_id
           and a.decision = 'credited' and a.inviter_member_id = v_member
       ) then
      update beagu_private.survey_sessions_v1
        set member_id = v_member, updated_at = now()
        where session_id = v_session.session_id and member_id is null;
    end if;
    if p_device_hash is not null then
      update beagu_private.survey_sessions_v1
        set device_hash = coalesce(device_hash, p_device_hash), updated_at = now()
        where session_id = v_session.session_id;
    end if;
    return beagu_private.survey_state_json_v1(v_session.session_id);
  end if;

  -- (3) 초대 코드 해석(유효하지 않으면 무시하고 세션은 만든다)
  if p_invite_code is not null and p_invite_code ~ '^[A-Za-z0-9_-]{8,12}$' then
    select i.invite_id into v_invite_id from beagu_private.survey_invite_codes_v1 i
      where i.code_sha256 = encode(extensions.digest(upper(p_invite_code), 'sha256'), 'hex')
        and i.active and i.disabled_at is null;
  end if;

  -- (4) 새 세션
  begin
    insert into beagu_private.survey_sessions_v1
      (survey_year, member_id, respondent_token_sha256, device_hash, invite_id)
    values
      (p_survey_year, v_member, p_token_hash, p_device_hash, v_invite_id)
    returning session_id into v_session_id;
  exception when unique_violation then
    select session_id into v_session_id from beagu_private.survey_sessions_v1
      where survey_year = p_survey_year
        and (respondent_token_sha256 = p_token_hash or (v_member is not null and member_id = v_member))
      order by started_at limit 1;
    if v_session_id is null then
      return jsonb_build_object('ok', false, 'error', 'SESSION_CREATE_CONFLICT');
    end if;
  end;

  return beagu_private.survey_state_json_v1(v_session_id);
end $$;

-- 13-2) 상태·이어하기 조회
create or replace function public.beagu_survey_state_v1(
  p_token_hash       text,
  p_survey_year      integer default 2026,
  p_level_token_hash text default null
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_session_id uuid;
  v_member uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_TOKEN');
  end if;
  select session_id into v_session_id from beagu_private.survey_sessions_v1
    where survey_year = p_survey_year and respondent_token_sha256 = p_token_hash;
  if v_session_id is null and p_level_token_hash is not null then
    v_member := beagu_private.member_for_level_session_v1(p_level_token_hash);
    if v_member is not null then
      select session_id into v_session_id from beagu_private.survey_sessions_v1
        where survey_year = p_survey_year and member_id = v_member;
    end if;
  end if;
  if v_session_id is null then
    return jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND');
  end if;
  return beagu_private.survey_state_json_v1(v_session_id);
end $$;

-- 13-3) 학교 선택 (1스테이지 제출 전까지만 변경 가능)
create or replace function public.beagu_survey_set_school_v1(
  p_token_hash  text,
  p_school_id   text,
  p_survey_year integer default 2026
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s beagu_private.survey_sessions_v1%rowtype;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_TOKEN');
  end if;
  if p_school_id is null or p_school_id !~ '^[A-Z0-9]{7}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SCHOOL');
  end if;
  perform pg_advisory_xact_lock(hashtext('survey_submit:' || p_token_hash), 2612);
  select * into s from beagu_private.survey_sessions_v1
    where survey_year = p_survey_year and respondent_token_sha256 = p_token_hash for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND'); end if;
  if s.status = 'completed' or s.highest_stage_completed >= 1 then
    return jsonb_build_object('ok', false, 'error', 'STAGE_LOCKED');
  end if;
  if not exists (select 1 from public.schools
                 where school_id = p_school_id and status in ('운영','개교예정')) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_SCHOOL');
  end if;
  update beagu_private.survey_sessions_v1
    set school_id = p_school_id, updated_at = now()
    where session_id = s.session_id;
  return beagu_private.survey_state_json_v1(s.session_id);
end $$;

-- 13-4) 문항 응답 저장(자동 저장). p_answer = null 이면 해당 응답 삭제.
create or replace function public.beagu_survey_save_answer_v1(
  p_token_hash  text,
  p_question_id text,
  p_answer      jsonb,
  p_survey_year integer default 2026
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s beagu_private.survey_sessions_v1%rowtype;
  q beagu_private.survey_question_catalog_v1%rowtype;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_TOKEN');
  end if;
  perform pg_advisory_xact_lock(hashtext('survey_submit:' || p_token_hash), 2612);
  select * into s from beagu_private.survey_sessions_v1
    where survey_year = p_survey_year and respondent_token_sha256 = p_token_hash for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND'); end if;
  if s.status = 'completed' then return jsonb_build_object('ok', false, 'error', 'SESSION_COMPLETED'); end if;

  select * into q from beagu_private.survey_question_catalog_v1
    where survey_year = p_survey_year and question_id = p_question_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'INVALID_QUESTION'); end if;
  if q.stage <> s.current_stage then
    return jsonb_build_object('ok', false, 'error', 'STAGE_NOT_OPEN', 'current_stage', s.current_stage);
  end if;
  if q.stage = 1 and s.school_id is null then
    return jsonb_build_object('ok', false, 'error', 'SCHOOL_REQUIRED');
  end if;
  -- 이미 완료된 스테이지 방어(정상 흐름에선 current_stage가 이미 다음 단계)
  if exists (select 1 from beagu_private.survey_stage_completions_v1
             where session_id = s.session_id and stage = q.stage) then
    return jsonb_build_object('ok', false, 'error', 'STAGE_LOCKED');
  end if;

  if p_answer is null or jsonb_typeof(p_answer) = 'null' then
    delete from beagu_private.survey_stage_answers_v1
      where session_id = s.session_id and question_id = p_question_id;
    update beagu_private.survey_sessions_v1 set updated_at = now() where session_id = s.session_id;
    return jsonb_build_object('ok', true, 'saved', false, 'cleared', true, 'question_id', p_question_id);
  end if;

  if not beagu_private.survey_validate_answer_v1(p_survey_year, p_question_id, p_answer) then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ANSWER');
  end if;

  insert into beagu_private.survey_stage_answers_v1
    (session_id, survey_year, stage, question_id, answer, updated_at)
  values
    (s.session_id, p_survey_year, q.stage, p_question_id, p_answer, now())
  on conflict (session_id, question_id) do update
    set answer = excluded.answer, updated_at = now();
  update beagu_private.survey_sessions_v1 set updated_at = now() where session_id = s.session_id;
  return jsonb_build_object('ok', true, 'saved', true, 'question_id', p_question_id, 'stage', q.stage);
end $$;

-- 13-5) 스테이지 제출 (+포인트, 1스테이지면 초대 판정, 5스테이지는 주관식 차등 점수)
create or replace function public.beagu_survey_submit_stage_v1(
  p_token_hash  text,
  p_stage       integer,
  p_survey_year integer default 2026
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
           'invite', v_invite
         );
end $$;

-- 13-6) 초대 코드 발급 (Lv.1 이상, 회원당 1개 유지)
create or replace function public.beagu_survey_invite_issue_v1(
  p_token_hash  text,
  p_device_hash text default null,
  p_survey_year integer default 2026
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s beagu_private.survey_sessions_v1%rowtype;
  inv beagu_private.survey_invite_codes_v1%rowtype;
  v_total integer;
  v_code text;
  v_bytes bytea;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i integer;
  attempt integer;
begin
  if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_TOKEN');
  end if;
  if p_device_hash is not null and p_device_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'error', 'INVALID_DEVICE');
  end if;
  select * into s from beagu_private.survey_sessions_v1
    where survey_year = p_survey_year and respondent_token_sha256 = p_token_hash for update;
  if not found or s.member_id is null then
    return jsonb_build_object('ok', false, 'error', 'LEVEL1_REQUIRED');
  end if;
  v_total := beagu_private.point_total_v1(s.member_id);
  if v_total < beagu_private.point_policy_int_v1('lv1_threshold') then
    return jsonb_build_object('ok', false, 'error', 'LEVEL1_REQUIRED', 'points', v_total);
  end if;

  perform pg_advisory_xact_lock(hashtextextended(s.member_id::text, 2613));
  select * into inv from beagu_private.survey_invite_codes_v1 where member_id = s.member_id;
  if found then
    return jsonb_build_object('ok', true, 'code', inv.code, 'invite_id', inv.invite_id,
                              'active', inv.active, 'existing', true);
  end if;

  for attempt in 1..10 loop
    v_bytes := extensions.gen_random_bytes(10);
    v_code := '';
    for i in 0..9 loop
      v_code := v_code || substr(v_alphabet, 1 + (get_byte(v_bytes, i) & 31), 1);
    end loop;
    begin
      insert into beagu_private.survey_invite_codes_v1(member_id, code, code_sha256, issuer_device_hash)
      values (s.member_id, v_code, encode(extensions.digest(v_code, 'sha256'), 'hex'), p_device_hash)
      returning * into inv;
      return jsonb_build_object('ok', true, 'code', inv.code, 'invite_id', inv.invite_id,
                                'active', true, 'existing', false);
    exception when unique_violation then
      null; -- 코드 충돌: 재시도 (member_id 충돌이면 아래에서 기존 재조회)
    end;
  end loop;
  select * into inv from beagu_private.survey_invite_codes_v1 where member_id = s.member_id;
  if found then
    return jsonb_build_object('ok', true, 'code', inv.code, 'invite_id', inv.invite_id,
                              'active', inv.active, 'existing', true);
  end if;
  return jsonb_build_object('ok', false, 'error', 'INVITE_CODE_UNAVAILABLE');
end $$;

-- 13-7) 초대 현황
create or replace function public.beagu_survey_invite_status_v1(
  p_token_hash  text,
  p_survey_year integer default 2026
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s beagu_private.survey_sessions_v1%rowtype;
  inv beagu_private.survey_invite_codes_v1%rowtype;
  v_credited integer := 0;
  v_pending integer := 0;
begin
  select * into s from beagu_private.survey_sessions_v1
    where survey_year = p_survey_year and respondent_token_sha256 = p_token_hash;
  if not found or s.member_id is null then
    return jsonb_build_object('ok', false, 'error', 'SESSION_NOT_FOUND');
  end if;
  select * into inv from beagu_private.survey_invite_codes_v1 where member_id = s.member_id;
  select count(*) filter (where decision = 'credited'),
         count(*) filter (where decision = 'pending_review')
    into v_credited, v_pending
    from beagu_private.survey_invite_attributions_v1
    where inviter_member_id = s.member_id and survey_year = p_survey_year;
  return jsonb_build_object('ok', true,
    'code', case when inv.invite_id is null then null else inv.code end,
    'invite_id', inv.invite_id,
    'active', coalesce(inv.active, false),
    'credited_count', v_credited,
    'pending_review_count', v_pending,
    'daily_limit', null,
    'yearly_limit', null,
    'unlimited', true,
    'points_per_valid', beagu_private.point_policy_int_v1('invite_valid_points'));
end $$;

-- 13-8) 회원 레벨·포인트 조회
create or replace function public.beagu_member_level_v1(p_member uuid)
returns smallint
language sql stable security definer set search_path = '' as $$
  select beagu_private.point_level_from_total_v1(beagu_private.point_total_v1(p_member))
$$;

create or replace function public.beagu_member_points_v1(p_member uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_total integer;
  v_level smallint;
  v_lv1 integer := beagu_private.point_policy_int_v1('lv1_threshold');
  v_lv2 integer := beagu_private.point_policy_int_v1('lv2_threshold');
  v_next integer;
begin
  if p_member is null then return jsonb_build_object('ok', false, 'error', 'INVALID_MEMBER'); end if;
  v_total := beagu_private.point_total_v1(p_member);
  v_level := beagu_private.point_level_from_total_v1(v_total);
  v_next := case v_level when 0 then v_lv1 when 1 then v_lv2 else null end;
  return jsonb_build_object(
    'ok', true,
    'member_id', p_member,
    'total_points', v_total,
    'level', v_level,
    'lv1_threshold', v_lv1,
    'lv2_threshold', v_lv2,
    'next_threshold', v_next,
    'points_to_next', case when v_next is null then 0 else greatest(v_next - v_total, 0) end,
    'breakdown', (select coalesce(jsonb_object_agg(reason_code, total), '{}'::jsonb)
                  from (select reason_code, sum(points)::int as total
                        from beagu_private.point_ledger_v1 where member_id = p_member
                        group by reason_code) x),
    'ledger', (select coalesce(jsonb_agg(jsonb_build_object(
                    'id', id, 'points', points, 'reason_code', reason_code,
                    'survey_year', survey_year, 'note', note, 'created_at', created_at) order by created_at desc), '[]'::jsonb)
               from (select * from beagu_private.point_ledger_v1
                     where member_id = p_member order by created_at desc limit 50) y)
  );
end $$;

create or replace function public.beagu_points_ledger_v1(p_member uuid, p_limit integer default 100)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ok', true, 'member_id', p_member,
    'entries', coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb))
  from (select id, member_id, points, reason_code, survey_year, source_type, source_id, note, created_at, created_by
        from beagu_private.point_ledger_v1
        where member_id = p_member
        order by created_at desc
        limit least(greatest(coalesce(p_limit, 100), 1), 500)) x
$$;

-- 13-9) 기존 Lv1/Lv2 소급 마이그레이션 (드라이런 기본)
create or replace function public.beagu_points_backfill_legacy_v1(p_apply boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_lv1_pts integer := beagu_private.point_policy_int_v1('lv1_threshold');
  v_lv2_upgrade_pts integer := beagu_private.point_policy_int_v1('lv2_threshold') - beagu_private.point_policy_int_v1('lv1_threshold');
  v_lv1_grants integer := 0; v_lv1_skips integer := 0;
  v_lv2_upgrades integer := 0; v_lv2_skips integer := 0;
  v_member_grants integer := 0; v_member_skips integer := 0;
  v_member_lv2_upgrades integer := 0; v_member_lv2_skips integer := 0;
  v_legacy_total integer := 0;
begin
  -- 2026-12-24 확정(석담님): 기존 Lv.1 회원 전원을 Lv.2(200pt 이상)로 일괄 승급한다.
  --   * 레거시 챌린지 신원 948명: 전원 LEGACY_LV1_GRANT +100pt
  --     + LEGACY_LV2_UPGRADE +100pt(기존 Lv.2 포함 전원 → 누적 200pt)
  --   * members_v1 기존 Lv.1 계정: LEGACY_LV1_GRANT +100pt + LEGACY_LV2_UPGRADE +100pt
  for r in
    select li.member_id, li.visitor_id
    from beagu_private.member_legacy_identities_v2 li
    join beagu_private.challenge_identity_codes c
      on c.campaign = li.campaign and c.visitor_id = li.visitor_id
    where li.campaign = '2026'
      and public.beagu_issued_challenge_code_level_v1(c.identity_code) = 1
  loop
    v_legacy_total := v_legacy_total + 1;
    if exists (select 1 from beagu_private.point_ledger_v1
               where reason_code = 'LEGACY_LV1_GRANT' and source_type = 'legacy_backfill'
                 and source_id = 'legacy:2026:lv1:' || r.member_id::text)
       or exists (select 1 from beagu_private.point_ledger_v1
                  where member_id = r.member_id and survey_year = 2026
                    and reason_code = 'SURVEY_STAGE1') then
      -- 이미 소급됐거나, 소급 전에 자체설문 1스테이지로 100pt를 받은 회원
      v_lv1_skips := v_lv1_skips + 1;
    else
      v_lv1_grants := v_lv1_grants + 1;
      if p_apply then
        insert into beagu_private.point_accounts_v1(member_id) values (r.member_id)
        on conflict (member_id) do nothing;
        insert into beagu_private.point_ledger_v1
          (member_id, points, reason_code, survey_year, source_type, source_id, note, created_by)
        values
          (r.member_id, v_lv1_pts, 'LEGACY_LV1_GRANT', 2026, 'legacy_backfill',
           'legacy:2026:lv1:' || r.member_id::text, '2026 챌린지 개인 고유번호 보유자 Lv.1 소급', 'backfill:legacy_v1')
        on conflict do nothing;
      end if;
    end if;

    -- 기존 Lv.1 전원 Lv.2 일괄 승급: 레거시 신원은 기존 Lv.1·Lv.2 모두 +100pt 상향
    if exists (select 1 from beagu_private.point_ledger_v1
               where reason_code = 'LEGACY_LV2_UPGRADE' and source_type = 'legacy_backfill'
                 and source_id = 'legacy:2026:lv2up:' || r.member_id::text) then
      v_lv2_skips := v_lv2_skips + 1;
    else
      v_lv2_upgrades := v_lv2_upgrades + 1;
      if p_apply then
        insert into beagu_private.point_accounts_v1(member_id) values (r.member_id)
        on conflict (member_id) do nothing;
        insert into beagu_private.point_ledger_v1
          (member_id, points, reason_code, survey_year, source_type, source_id, note, created_by)
        values
          (r.member_id, v_lv2_upgrade_pts, 'LEGACY_LV2_UPGRADE', 2026, 'legacy_backfill',
           'legacy:2026:lv2up:' || r.member_id::text, '2026 챌린지 Lv.1 회원 Lv.2 일괄 승급 소급(상향분)', 'backfill:legacy_v1')
        on conflict do nothing;
      end if;
    end if;
  end loop;

  -- members_v1 개인 계정 중 기존 Lv.1 (account_level=1, 미비활성·미폐기)
  -- 단, 소급 기준 시각 이전에 생성된 계정만(자체설문으로 새로 Lv.1이 된 계정 제외)
  for r in
    select m.member_id
    from beagu_private.members_v1 m
    join beagu_private.member_short_codes_v2 s using (member_id)
    where s.account_level = 1 and not s.disabled and m.revoked_at is null
      and m.created_at < (select cutoff_at from beagu_private.point_legacy_cutoff_v1 where singleton)
  loop
    if exists (select 1 from beagu_private.point_ledger_v1
               where reason_code = 'LEGACY_LV1_GRANT' and source_type = 'legacy_backfill'
                 and source_id = 'legacy:2026:lv1:' || r.member_id::text)
       or exists (select 1 from beagu_private.point_ledger_v1
                  where member_id = r.member_id and survey_year = 2026
                    and reason_code = 'SURVEY_STAGE1') then
      v_member_skips := v_member_skips + 1;
    else
      v_member_grants := v_member_grants + 1;
      if p_apply then
        insert into beagu_private.point_accounts_v1(member_id) values (r.member_id)
        on conflict (member_id) do nothing;
        insert into beagu_private.point_ledger_v1
          (member_id, points, reason_code, survey_year, source_type, source_id, note, created_by)
        values
          (r.member_id, v_lv1_pts, 'LEGACY_LV1_GRANT', 2026, 'legacy_backfill',
           'legacy:2026:lv1:' || r.member_id::text, '기존 개인 계정 Lv.1 소급', 'backfill:legacy_v1')
        on conflict do nothing;
      end if;
    end if;

    -- 기존 개인 계정 Lv.1 전원 Lv.2 일괄 승급
    if exists (select 1 from beagu_private.point_ledger_v1
               where reason_code = 'LEGACY_LV2_UPGRADE' and source_type = 'legacy_backfill'
                 and source_id = 'legacy:2026:lv2up:' || r.member_id::text) then
      v_member_lv2_skips := v_member_lv2_skips + 1;
    else
      v_member_lv2_upgrades := v_member_lv2_upgrades + 1;
      if p_apply then
        insert into beagu_private.point_accounts_v1(member_id) values (r.member_id)
        on conflict (member_id) do nothing;
        insert into beagu_private.point_ledger_v1
          (member_id, points, reason_code, survey_year, source_type, source_id, note, created_by)
        values
          (r.member_id, v_lv2_upgrade_pts, 'LEGACY_LV2_UPGRADE', 2026, 'legacy_backfill',
           'legacy:2026:lv2up:' || r.member_id::text, '기존 개인 계정 Lv.1 회원 Lv.2 일괄 승급 소급(상향분)', 'backfill:legacy_v1')
        on conflict do nothing;
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'applied', p_apply,
    'cutoff_at', (select cutoff_at from beagu_private.point_legacy_cutoff_v1 where singleton),
    'legacy_identities_total', v_legacy_total,
    'legacy_lv1_grants', v_lv1_grants, 'legacy_lv1_skips', v_lv1_skips,
    'legacy_lv2_upgrades', v_lv2_upgrades, 'legacy_lv2_skips', v_lv2_skips,
    'member_lv1_grants', v_member_grants, 'member_lv1_skips', v_member_skips,
    'member_lv2_upgrades', v_member_lv2_upgrades, 'member_lv2_skips', v_member_lv2_skips,
    'shared_level_codes_total', (select count(*) from public.beagu_level_codes),
    'shared_level_codes_active_excluded', (select count(*) from public.beagu_level_codes where active),
    'policy', '2026-12-24 확정: 기존 Lv.1 전원 Lv.2(200pt) 일괄 승급. shared_code 는 개인 귀속 불가로 제외.'
  );
end $$;

-- 13-9-1) 포인트 화면용 요약(beagu-level-api points_summary 액션)
--   * 회원 세션(member_id) 또는 레거시 챌린지 방문자(identity_visitor_id → 2026 member_legacy_identities_v2)
--   * 프론트(beagu-points-widget-v1.js)와 공유 모듈(points-system-v1.mjs)이 읽는 모양으로 반환한다.
create or replace function beagu_private.member_for_point_identity_v1(
  p_member_id  uuid,
  p_visitor_id text
) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  v_member uuid;
begin
  if p_member_id is not null then return p_member_id; end if;
  if p_visitor_id is null or p_visitor_id !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then return null; end if;
  select li.member_id into v_member
    from beagu_private.member_legacy_identities_v2 li
   where li.campaign = '2026' and li.visitor_id = p_visitor_id::uuid
   limit 1;
  return v_member;
end $$;

create or replace function public.beagu_points_summary_v1(
  p_member_id  uuid default null,
  p_visitor_id text default null
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_member uuid;
  v_total integer := 0;
  v_level smallint := 0;
  v_code text;
  v_valid integer := 0;
  v_pending integer := 0;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  v_total := beagu_private.point_total_v1(v_member);
  v_level := beagu_private.point_level_from_total_v1(v_total);
  select i.code into v_code from beagu_private.survey_invite_codes_v1 i
    where i.member_id = v_member and i.active and i.disabled_at is null;
  select count(*) filter (where decision = 'credited'),
         count(*) filter (where decision = 'pending_review')
    into v_valid, v_pending
    from beagu_private.survey_invite_attributions_v1
    where inviter_member_id = v_member and survey_year = 2026;
  return jsonb_build_object(
    'ok', true,
    'member_id', v_member,
    'total_points', v_total,
    'level', v_level,
    'effective_level', v_level,
    'policy', jsonb_build_object(
      'lv1_threshold', beagu_private.point_policy_int_v1('lv1_threshold'),
      'lv2_threshold', beagu_private.point_policy_int_v1('lv2_threshold')),
    'ledger', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select id, points, reason_code, reason_code as reason, survey_year, note, created_at
        from beagu_private.point_ledger_v1
        where member_id = v_member
        order by created_at desc, id
        limit 50) x),
    'referral_code', v_code,
    'referrals', jsonb_build_object(
      'code', v_code,
      'valid_count', v_valid,
      'pending_review_count', v_pending,
      'daily_remaining', null,
      'yearly_remaining', null,
      'unlimited', true,
      'points_per_valid', beagu_private.point_policy_int_v1('invite_valid_points'))
  );
end $$;

-- 13-9-2) 레벨 세션 기반 초대 코드 발급/조회 (beagu-level-api referral_code 액션)
--   * Lv.1(100pt) 이상만 발급(1-2 확정). 회원당 1개(재발급 시 기존 재사용).
--   * p_issue=false 면 조회만 한다(없으면 code=null).
create or replace function public.beagu_referral_code_v1(
  p_member_id  uuid default null,
  p_visitor_id text default null,
  p_issue      boolean default false
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_total integer;
  inv beagu_private.survey_invite_codes_v1%rowtype;
  v_code text;
  v_bytes bytea;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i integer;
  attempt integer;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'AUTH_REQUIRED');
  end if;
  v_total := beagu_private.point_total_v1(v_member);
  if v_total < beagu_private.point_policy_int_v1('lv1_threshold') then
    return jsonb_build_object('ok', false, 'error', 'LEVEL1_REQUIRED', 'points', v_total);
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_member::text, 2613));
  select * into inv from beagu_private.survey_invite_codes_v1 where member_id = v_member;
  if found then
    return jsonb_build_object('ok', true, 'code', inv.code, 'invite_id', inv.invite_id,
                              'active', inv.active, 'existing', true);
  end if;
  if not coalesce(p_issue, false) then
    return jsonb_build_object('ok', true, 'code', null, 'invite_id', null,
                              'active', false, 'existing', false);
  end if;

  for attempt in 1..10 loop
    v_bytes := extensions.gen_random_bytes(10);
    v_code := '';
    for i in 0..9 loop
      v_code := v_code || substr(v_alphabet, 1 + (get_byte(v_bytes, i) & 31), 1);
    end loop;
    begin
      insert into beagu_private.survey_invite_codes_v1(member_id, code, code_sha256)
      values (v_member, v_code, encode(extensions.digest(v_code, 'sha256'), 'hex'))
      returning * into inv;
      return jsonb_build_object('ok', true, 'code', inv.code, 'invite_id', inv.invite_id,
                                'active', true, 'existing', false);
    exception when unique_violation then
      null; -- 코드 충돌: 재시도(회원 충돌이면 아래에서 기존 재조회)
    end;
  end loop;
  select * into inv from beagu_private.survey_invite_codes_v1 where member_id = v_member;
  if found then
    return jsonb_build_object('ok', true, 'code', inv.code, 'invite_id', inv.invite_id,
                              'active', inv.active, 'existing', true);
  end if;
  return jsonb_build_object('ok', false, 'error', 'INVITE_CODE_UNAVAILABLE');
end $$;

-- 13-10) 관리자 포인트 조정(음수 보정 포함)
create or replace function public.beagu_point_admin_adjust_v1(
  p_member uuid,
  p_points integer,
  p_note   text,
  p_actor  text default 'admin'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_total integer;
  v_level smallint;
begin
  if p_member is null then return jsonb_build_object('ok', false, 'error', 'INVALID_MEMBER'); end if;
  if p_points is null or p_points = 0 or p_points < -1000 or p_points > 1000 then
    return jsonb_build_object('ok', false, 'error', 'INVALID_POINTS');
  end if;
  if p_note is null or length(p_note) < 8 then
    return jsonb_build_object('ok', false, 'error', 'NOTE_REQUIRED');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_member::text, 2614));
  insert into beagu_private.point_accounts_v1(member_id) values (p_member)
  on conflict (member_id) do nothing;
  insert into beagu_private.point_ledger_v1
    (member_id, points, reason_code, survey_year, source_type, source_id, note, created_by)
  values
    (p_member, p_points, 'ADMIN_ADJUST', null, 'admin', gen_random_uuid()::text, p_note, coalesce(p_actor, 'admin'))
  returning id into v_id;
  v_total := beagu_private.point_total_v1(p_member);
  v_level := beagu_private.point_level_from_total_v1(v_total);
  return jsonb_build_object('ok', true, 'ledger_id', v_id, 'total_points', v_total, 'level', v_level);
end $$;

-- 13-11) 운영 집계(모니터링용)
create or replace function public.beagu_survey_admin_stats_v1()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'sessions_total', (select count(*) from beagu_private.survey_sessions_v1),
    'sessions_by_status', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb)
                           from (select status, count(*) n from beagu_private.survey_sessions_v1 group by 1) x),
    'stage_completions', (select coalesce(jsonb_object_agg(stage, n), '{}'::jsonb)
                          from (select stage::text, count(*) n from beagu_private.survey_stage_completions_v1 group by 1) y),
    'answers_total', (select count(*) from beagu_private.survey_stage_answers_v1),
    'point_accounts', (select count(*) from beagu_private.point_accounts_v1),
    'ledger_total_points', (select coalesce(sum(points), 0) from beagu_private.point_ledger_v1),
    'ledger_by_reason', (select coalesce(jsonb_object_agg(reason_code, n), '{}'::jsonb)
                         from (select reason_code, count(*) n from beagu_private.point_ledger_v1 group by 1) z),
    'levels', (select coalesce(jsonb_object_agg(level::text, n), '{}'::jsonb)
               from (select level, count(*) n from beagu_private.v_point_totals_v1 group by 1) w),
    'invites_issued', (select count(*) from beagu_private.survey_invite_codes_v1),
    'invite_decisions', (select coalesce(jsonb_object_agg(decision, n), '{}'::jsonb)
                         from (select decision, count(*) n from beagu_private.survey_invite_attributions_v1 group by 1) v)
  )
$$;

-- ---------------------------------------------------------------------
-- 14) 실행 권한: 공개 RPC는 service_role만 실행
-- ---------------------------------------------------------------------
revoke all on function public.beagu_survey_start_v1(text,text,text,text,integer) from public, anon, authenticated;
revoke all on function public.beagu_survey_state_v1(text,integer,text) from public, anon, authenticated;
revoke all on function public.beagu_survey_set_school_v1(text,text,integer) from public, anon, authenticated;
revoke all on function public.beagu_survey_save_answer_v1(text,text,jsonb,integer) from public, anon, authenticated;
revoke all on function public.beagu_survey_submit_stage_v1(text,integer,integer) from public, anon, authenticated;
revoke all on function public.beagu_survey_invite_issue_v1(text,text,integer) from public, anon, authenticated;
revoke all on function public.beagu_survey_invite_status_v1(text,integer) from public, anon, authenticated;
revoke all on function public.beagu_member_level_v1(uuid) from public, anon, authenticated;
revoke all on function public.beagu_member_points_v1(uuid) from public, anon, authenticated;
revoke all on function public.beagu_points_ledger_v1(uuid,integer) from public, anon, authenticated;
revoke all on function public.beagu_points_backfill_legacy_v1(boolean) from public, anon, authenticated;
revoke all on function public.beagu_point_admin_adjust_v1(uuid,integer,text,text) from public, anon, authenticated;
revoke all on function public.beagu_survey_admin_stats_v1() from public, anon, authenticated;
revoke all on function public.beagu_points_summary_v1(uuid,text) from public, anon, authenticated;
revoke all on function public.beagu_referral_code_v1(uuid,text,boolean) from public, anon, authenticated;

grant execute on function public.beagu_survey_start_v1(text,text,text,text,integer) to service_role;
grant execute on function public.beagu_survey_state_v1(text,integer,text) to service_role;
grant execute on function public.beagu_survey_set_school_v1(text,text,integer) to service_role;
grant execute on function public.beagu_survey_save_answer_v1(text,text,jsonb,integer) to service_role;
grant execute on function public.beagu_survey_submit_stage_v1(text,integer,integer) to service_role;
grant execute on function public.beagu_survey_invite_issue_v1(text,text,integer) to service_role;
grant execute on function public.beagu_survey_invite_status_v1(text,integer) to service_role;
grant execute on function public.beagu_member_level_v1(uuid) to service_role;
grant execute on function public.beagu_member_points_v1(uuid) to service_role;
grant execute on function public.beagu_points_ledger_v1(uuid,integer) to service_role;
grant execute on function public.beagu_points_backfill_legacy_v1(boolean) to service_role;
grant execute on function public.beagu_point_admin_adjust_v1(uuid,integer,text,text) to service_role;
grant execute on function public.beagu_survey_admin_stats_v1() to service_role;
grant execute on function public.beagu_points_summary_v1(uuid,text) to service_role;
grant execute on function public.beagu_referral_code_v1(uuid,text,boolean) to service_role;

-- 내부(beagu_private) 함수도 anon/authenticated 실행 회수
revoke all on function beagu_private.point_policy_int_v1(text) from public, anon, authenticated;
revoke all on function beagu_private.point_level_from_total_v1(integer) from public, anon, authenticated;
revoke all on function beagu_private.point_total_v1(uuid) from public, anon, authenticated;
revoke all on function beagu_private.survey_validate_answer_v1(integer,text,jsonb) from public, anon, authenticated;
revoke all on function beagu_private.survey_subjective_score_v1(text) from public, anon, authenticated;
revoke all on function beagu_private.point_award_v1(uuid,text,integer,text,text,integer,text,text) from public, anon, authenticated;
revoke all on function beagu_private.member_for_level_session_v1(text) from public, anon, authenticated;
revoke all on function beagu_private.survey_state_json_v1(uuid) from public, anon, authenticated;
revoke all on function beagu_private.survey_session_for_token_v1(text,integer) from public, anon, authenticated;
revoke all on function beagu_private.survey_ensure_member_v1(uuid,text) from public, anon, authenticated;
revoke all on function beagu_private.survey_credit_invite_v1(uuid) from public, anon, authenticated;
revoke all on function beagu_private.point_ledger_immutable_v1() from public, anon, authenticated;
revoke all on function beagu_private.member_for_point_identity_v1(uuid,text) from public, anon, authenticated;

-- =====================================================================
-- 15) 적용 후 검증 쿼리 (수동 실행 참고)
-- =====================================================================
-- (1) 카탈로그: 스테이지별 문항 수
--   select stage, count(*) filter (where required) required_cnt, count(*) total_cnt
--   from beagu_private.survey_question_catalog_v1 where survey_year=2026 group by 1 order by 1;
--   -- 기대: 1:13/13, 2:14/14, 3:10/10, 4:13/13, 5:0/1
-- (2) 소급 드라이런
--   select public.beagu_points_backfill_legacy_v1(false);
--   -- 2026-12-24 확정 정책 기대값(적용 직전 재조회): legacy_identities_total=948,
--   --   legacy_lv1_grants=948(전원 100pt), legacy_lv2_upgrades=948(전원 +100pt → 누적 200pt Lv.2),
--   --   member_lv1_grants=1, member_lv2_upgrades=1, shared_level_codes_total=11
--   --   (적용 후 레벨 분포: 기존 회원 전원 Lv2)
-- (3) 소급 적용(승인 후)
--   select public.beagu_points_backfill_legacy_v1(true);
-- (4) 레벨 분포
--   select level, count(*) from beagu_private.v_point_totals_v1 group by 1 order by 1;
-- (5) 원장 불변성 확인 (실패해야 정상)
--   update beagu_private.point_ledger_v1 set points=1 where true;
-- =====================================================================
