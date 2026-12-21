-- =====================================================================
-- 배구지수 자연어 학교정보 Q&A — 로그인 회원 대화 기록
--   qa_chat_threads · qa_chat_messages
--
-- 이 마이그레이션이 만드는 것
--   1) public.qa_chat_threads — 로그인 회원(Supabase Auth)의 대화 스레드
--      (제목·생성 시각·최근 갱신 시각)
--   2) public.qa_chat_messages — 스레드에 쌓이는 사용자 질문과 도우미 응답
--      (역할·본문·응답 payload JSON·AI 수준)
--   3) 최근 대화 목록용 (user_id, updated_at desc) 인덱스,
--      스레드 메시지 순서용 (thread_id, id asc) 인덱스
--
-- 절대 규칙
--   * service_role 전용이다. anon/authenticated에 직접 접근을 열지 않는다
--     (RLS 켬, 정책 없음 = 전면 차단). 접근은 Edge Function
--     (beagu-school-qa-v1)이 service_role 키로만 하고, 모든 조회·삭제는
--     user_id = authUser.id로 좁힌다.
--   * 스레드를 지우면 그 안의 메시지도 함께 지워진다(on delete cascade).
--   * updated_at은 Edge가 메시지를 덧붙일 때마다 갱신한다.
--   * 설문 원응답·공개 집계와는 별개다. 대화 기록은 사용자의 화면 표시용이며
--     통계의 근거가 아니다.
-- =====================================================================

create table if not exists public.qa_chat_threads (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null,
  title      text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.qa_chat_threads is
  '학교정보 Q&A 로그인 회원 대화 스레드. service_role 전용, Edge가 user_id = 인증 회원 id로만 조회·삭제한다.';

create table if not exists public.qa_chat_messages (
  id         bigint      generated always as identity primary key,
  thread_id  uuid        not null references public.qa_chat_threads(id) on delete cascade,
  user_id    uuid        not null,
  role       text        not null check (role in ('user', 'assistant')),
  content    text        not null,
  payload    jsonb,
  ai_level   text,
  created_at timestamptz not null default now()
);

comment on table public.qa_chat_messages is
  '학교정보 Q&A 로그인 회원 대화 메시지(질문·도우미 응답). service_role 전용, 스레드 삭제 시 함께 삭제.';

create index if not exists qa_chat_threads_user_updated_idx
  on public.qa_chat_threads (user_id, updated_at desc);

create index if not exists qa_chat_messages_thread_id_idx
  on public.qa_chat_messages (thread_id, id asc);

alter table public.qa_chat_threads enable row level security;
alter table public.qa_chat_messages enable row level security;
-- 정책을 만들지 않는다: anon/authenticated는 RLS로 전면 차단되고,
-- 접근은 service_role(Edge)만 한다.
revoke all on table public.qa_chat_threads from public, anon, authenticated;
revoke all on table public.qa_chat_messages from public, anon, authenticated;
grant select, insert, delete on table public.qa_chat_threads, public.qa_chat_messages to service_role;
-- 스레드에 메시지를 덧붙일 때 updated_at을 갱신하므로 update만 따로 더 준다.
grant update on table public.qa_chat_threads to service_role;
grant usage, select on sequence public.qa_chat_messages_id_seq to service_role;
