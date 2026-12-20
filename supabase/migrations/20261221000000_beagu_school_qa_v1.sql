-- =====================================================================
-- 배구지수 자연어 학교정보 Q&A v1 — 마이그레이션 초안 (PR 후보, 미적용)
--
-- 상태 전제: #713 배구지수 3.0 HOLD. 이 파일은 검토용 초안이며
-- 운영 DB에 적용하지 않는다. 실제 적용 시 파일명 타임스탬프를 적용
-- 시점 기준으로 다시 매기고, 백업·격리 DB 검증·별도 승인을 거친다.
--
-- 이 초안이 만드는 것
--   1) public.qa_daily_usage          — 계정별 일일 질문 카운터
--   2) public.qa_consume_daily_usage  — 원자 증가(한도 강제) 함수
--   3) public.qa_get_daily_usage      — 남은 횟수 조회 함수 (차감 없음)
--   4) public.qa_public_aggregate     — 공개 집계 RPC 자리 (스텁, 아래 참조)
--
-- 절대 규칙
--   * 비공개 원응답(설문 원자료 행, 자유서술 원문, 계정·학생 정보)에
--     접근하는 뷰·함수를 만들지 않는다. Q&A 경로는 승인·공개된
--     집계 소스만 읽는다. 2026년 자료도 예외가 아니다.
--   * 카운터 테이블과 함수들은 service_role 전용이다. anon/authenticated
--     에게 직접 접근을 열지 않는다 (RLS 정책 없음 = 전면 차단).
--   * 한도 날짜는 서버 시계 기준 Asia/Seoul(KST) 날짜로 판정한다.
--     클라이언트가 보낸 날짜·등급·횟수는 어디에서도 받지 않는다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) 계정별 일일 사용량 카운터
--    키: (account_id, usage_date_kst). IP·기기 지문·localStorage는
--    주 카운터가 될 수 없으므로 키에 넣지 않는다.
--    등급/한도는 테이블에 복사하지 않고 호출 시 서버가 넘긴 p_limit으로
--    판정한다 (등급 변경 즉시 반영, 클라이언트 주장 불가).
-- ---------------------------------------------------------------------
create table if not exists public.qa_daily_usage (
  account_id     uuid        not null references auth.users (id) on delete cascade,
  usage_date_kst date        not null,
  used_count     integer     not null default 0 check (used_count >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (account_id, usage_date_kst)
);

comment on table public.qa_daily_usage is
  '자연어 학교정보 Q&A 계정별 일일 질문 카운터 (KST 날짜 기준). service_role 전용.';

alter table public.qa_daily_usage enable row level security;
-- 정책을 만들지 않는다: anon/authenticated는 RLS로 전면 차단되고,
-- 접근은 아래 security definer 함수(service_role 실행)만으로 이뤄진다.
revoke all on table public.qa_daily_usage from public, anon, authenticated;
grant select, insert, update on table public.qa_daily_usage to service_role;

-- TODO(retention): 지난 날짜 행의 보존 기간·정리 방식은 결정 후 별도 작업으로.
--   (메타데이터 최소 보존 원칙. 지금은 자동 삭제 장치를 넣지 않는다.)

-- ---------------------------------------------------------------------
-- 2) 한도 원자 증가 — 「확인 후 증가」가 아니라 조건부 원자 증가 하나로
--    예약·차감한다. 동시 요청이 몰려도 한도를 넘지 않는다.
--    반환: allowed=false이면 한도 초과 (used_count는 증가하지 않음).
-- ---------------------------------------------------------------------
create or replace function public.qa_consume_daily_usage(
  p_account_id uuid,
  p_limit      integer
)
returns table (
  allowed        boolean,
  used_count     integer,
  remaining      integer,
  usage_date_kst date,
  resets_at      timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_today_kst date := (now() at time zone 'Asia/Seoul')::date;
  v_used      integer;
begin
  if p_account_id is null then
    raise exception 'p_account_id is required' using errcode = '22004';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'p_limit out of range' using errcode = '22023';
  end if;

  -- 행이 없으면 1로 시작해 삽입하고, 있으면 한도 미만일 때만 1 올린다.
  -- 조건(p_limit 미만)을 만족하지 못하면 아무 행도 반환되지 않는다.
  insert into public.qa_daily_usage as u (account_id, usage_date_kst, used_count)
  values (p_account_id, v_today_kst, 1)
  on conflict (account_id, usage_date_kst) do update
    set used_count = u.used_count + 1,
        updated_at = now()
    where u.used_count < p_limit
  returning u.used_count into v_used;

  if v_used is null then
    -- 한도 도달로 증가하지 못한 경우. 현재 사용량을 읽어 보고만 한다.
    select u.used_count into v_used
    from public.qa_daily_usage as u
    where u.account_id = p_account_id
      and u.usage_date_kst = v_today_kst;

    return query select
      false,
      coalesce(v_used, p_limit),
      0,
      v_today_kst,
      ((v_today_kst + 1)::timestamp at time zone 'Asia/Seoul');
    return;
  end if;

  return query select
    true,
    v_used,
    greatest(p_limit - v_used, 0),
    v_today_kst,
    ((v_today_kst + 1)::timestamp at time zone 'Asia/Seoul');
end;
$$;

comment on function public.qa_consume_daily_usage(uuid, integer) is
  'Q&A 일일 한도 원자 증가. KST 자정 기준. service_role 전용.';

revoke all on function public.qa_consume_daily_usage(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.qa_consume_daily_usage(uuid, integer)
  to service_role;

-- ---------------------------------------------------------------------
-- 3) 남은 횟수 조회 — 세션 확인 화면용. 차감하지 않는다.
-- ---------------------------------------------------------------------
create or replace function public.qa_get_daily_usage(
  p_account_id uuid,
  p_limit      integer
)
returns table (
  allowed        boolean,
  used_count     integer,
  remaining      integer,
  usage_date_kst date,
  resets_at      timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_today_kst date := (now() at time zone 'Asia/Seoul')::date;
  v_used      integer;
begin
  if p_account_id is null then
    raise exception 'p_account_id is required' using errcode = '22004';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'p_limit out of range' using errcode = '22023';
  end if;

  select u.used_count into v_used
  from public.qa_daily_usage as u
  where u.account_id = p_account_id
    and u.usage_date_kst = v_today_kst;

  v_used := coalesce(v_used, 0);

  return query select
    v_used < p_limit,
    v_used,
    greatest(p_limit - v_used, 0),
    v_today_kst,
    ((v_today_kst + 1)::timestamp at time zone 'Asia/Seoul');
end;
$$;

comment on function public.qa_get_daily_usage(uuid, integer) is
  'Q&A 일일 남은 횟수 조회 (차감 없음). service_role 전용.';

revoke all on function public.qa_get_daily_usage(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.qa_get_daily_usage(uuid, integer)
  to service_role;

-- ---------------------------------------------------------------------
-- 4) 공개 집계 뷰/RPC 자리 — 비공개 원응답 접근 금지
--
--    아래 스텁은 일부러 예외를 던진다. 승인된 공개 집계 소스가
--    연결되기 전에는 집계 질문이 닫힌 실패(503)로 끝나며, 가짜
--    숫자가 만들어지지 않는다.
--
--    연결 시 지켜야 할 계약 (명세 v2):
--    * 소스는 승인·공개된 집계뿐이다. 설문 원응답 행·자유서술 원문·
--      교사 계정 정보·학생 식별자료를 읽는 뷰/함수 금지.
--      2026년은 공개 승인된 집계 스냅샷만 읽는다.
--    * 동일 학교·연도·문항의 복수 응답은 최빈값 다수결로 학교 단위
--      값을 정하고, 동률 학교는 분자·유효 응답 학교 수에서 제외하며
--      excluded_tie_schools로 제외 학교 수만 표기한다.
--      (이 계산은 공개 집계 생산 단계에서 끝나 있어야 하며, Q&A
--       경로가 원응답을 다시 집계하는 구조로 만들지 않는다.)
--    * 비율의 주 분모는 유효 응답 학교 수(denominator_schools)이고,
--      지역 전체 초등학교 수(region_total_schools)와 응답률
--      (response_rate_percent)을 함께 돌려준다.
--    * 유효 응답 학교가 3개교 미만이면 status='private'로 하고
--      모든 숫자 필드를 null로 돌려준다 (목록·비율·분모 비노출).
--    * 선택지별 득표 분포·소수 선택지·동률 상대는 반환하지 않는다
--      (참여자 유추 정보 금지).
--
--    뷰로 구현할 경우의 자리 (주석 — 실제 소스 확정 전 실행 금지):
--
--    -- create view public.qa_public_aggregate_v as
--    -- select
--    --   year, region, item_id, status, value_label,
--    --   numerator_schools, denominator_schools,
--    --   excluded_tie_schools, region_total_schools,
--    --   response_rate_percent
--    -- from <승인된_공개_집계_소스>;   -- 원응답 테이블 금지
--    -- revoke all on public.qa_public_aggregate_v
--    --   from public, anon, authenticated;
-- ---------------------------------------------------------------------
create or replace function public.qa_public_aggregate(
  p_year    integer,
  p_region  text,
  p_item_id text
)
returns table (
  status                text,
  value_label           text,
  numerator_schools     integer,
  denominator_schools   integer,
  excluded_tie_schools  integer,
  region_total_schools  integer,
  response_rate_percent numeric
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- TODO(aggregate): 승인된 공개 집계 소스 연결 후 본체를 교체한다.
  -- 그전까지는 어떤 숫자도 돌려주지 않는다 (fail-closed).
  raise exception 'qa_public_aggregate is not connected to an approved public aggregate source'
    using errcode = '0A000';
end;
$$;

comment on function public.qa_public_aggregate(integer, text, text) is
  'Q&A 공개 집계 RPC 자리. 승인된 공개 집계만 읽어야 하며 비공개 원응답 접근 금지. 현재 스텁(예외).';

revoke all on function public.qa_public_aggregate(integer, text, text)
  from public, anon, authenticated;
grant execute on function public.qa_public_aggregate(integer, text, text)
  to service_role;

-- ---------------------------------------------------------------------
-- 롤백 (필요 시 수동 실행 — 자동 실행 아님)
--   drop function if exists public.qa_public_aggregate(integer, text, text);
--   drop function if exists public.qa_get_daily_usage(uuid, integer);
--   drop function if exists public.qa_consume_daily_usage(uuid, integer);
--   drop table if exists public.qa_daily_usage;
-- ---------------------------------------------------------------------
