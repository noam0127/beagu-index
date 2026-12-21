-- =====================================================================
-- 배구지수 자연어 학교정보 Q&A — 질문 수집(qa_questions) 마이그레이션 초안
--
-- 상태 전제: #713 배구지수 3.0 HOLD. 이 파일은 검토용 초안이며
-- 운영 DB에 적용하지 않는다. 실제 적용 시 파일명 타임스탬프를 적용
-- 시점 기준으로 다시 매기고, 백업·격리 DB 검증·별도 승인을 거친다.
--
-- 이 초안이 만드는 것
--   1) public.qa_questions — 선생님들이 Q&A에 실제로 입력한 질문 기록
--      (질문 원문·결과 상태·해석된 지역/연도/문항·고른 AI 수준)
--   2) asked_at 인덱스
--
-- 절대 규칙
--   * 질문 원문은 Edge가 이메일·전화번호·주민등록번호 패턴을 가린 뒤
--     넣는다. 계정 식별자·세션 토큰·IP는 저장하지 않는다.
--   * service_role 전용이다. anon/authenticated에 직접 접근을 열지
--     않는다 (RLS 정책 없음 = 전면 차단, select/insert만 grant).
--   * 설문 원응답·공개 집계와는 별개다. 이 테이블은 통계의 근거가
--     아니라 질문 수요를 보려는 수집 원장이다.
-- =====================================================================

create table if not exists public.qa_questions (
  id            bigint generated always as identity primary key,
  asked_at      timestamptz not null default now(),
  question_text text        not null check (char_length(question_text) between 1 and 500),
  outcome       text        not null,
  matched_by    text,
  question_key  text,
  question_year integer,
  sido          text,
  sigungu       text,
  value_label   text,
  ai_level      text,
  constraint qa_questions_matched_by_check
    check (matched_by is null or matched_by in ('rule', 'ai')),
  constraint qa_questions_ai_level_check
    check (ai_level is null or ai_level in ('basic', 'smart', 'deep'))
);

comment on table public.qa_questions is
  '자연어 학교정보 Q&A 질문 수집 기록. 질문 원문(개인정보 패턴 가림)·결과 상태·해석 슬롯. service_role 전용, 통계 근거 아님.';

create index if not exists qa_questions_asked_at_idx
  on public.qa_questions (asked_at desc);

alter table public.qa_questions enable row level security;
-- 정책을 만들지 않는다: anon/authenticated는 RLS로 전면 차단되고,
-- 접근은 service_role(Edge)만 한다.
revoke all on table public.qa_questions from public, anon, authenticated;
grant select, insert on table public.qa_questions to service_role;
grant usage, select on sequence public.qa_questions_id_seq to service_role;

-- TODO(retention): 보존 기간·비식별화 정책은 결정 후 별도 작업으로.
