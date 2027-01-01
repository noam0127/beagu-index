-- v2.02.06 통계 왜곡 방지: 실제 이용자 질문과 운영자 기기·자동화(AI 테스트) 질문 분리 기록
-- 기존 행과 기존 Edge INSERT는 모두 기본값(is_test=false, source_kind='user')으로 안전하게 남는다.
alter table public.qa_questions add column if not exists is_test boolean not null default false;
alter table public.qa_questions add column if not exists source_kind text not null default 'user';

comment on column public.qa_questions.is_test is
  'v2.02.06: 운영자 기기(beagu-owner-device-v1=1) 또는 자동화 브라우저(navigator.webdriver)가 보낸 시험 질문이면 true. 기존 행은 false.';
comment on column public.qa_questions.source_kind is
  'v2.02.06: user(실제 이용자·기본값) | owner(운영자 기기) | ai_test(자동화/AI 시험).';

create index if not exists qa_questions_is_test_asked_at_idx
  on public.qa_questions (is_test, asked_at desc);
