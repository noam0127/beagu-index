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
--   4) public.qa_refund_daily_usage   — 제공자 장애·집계 실패 시 한도 환불
--   5) public.qa_burst_usage          — 계정별 분당 버스트 카운터
--   6) public.qa_consume_burst        — 버스트 원자 증가 함수
--   7) public.qa_public_school_rows   — 공개 집계 학교 단위 행 RPC.
--      기존 공개 승인 소스 위 SQL 함수(아래 6번). 계산은 Edge의 core가 한다.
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
-- 4) 한도 환불 — AI 제공자 전멸·집계 실패 시 차감 1회를 되돌린다.
--    오늘(KST) 행만, 0 아래로 내려가지 않는다. 환불 남용 방지를 위해
--    Edge가 "답변을 만들지 못한 경우"에만 호출한다 (service_role 전용).
-- ---------------------------------------------------------------------
create or replace function public.qa_refund_daily_usage(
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

  update public.qa_daily_usage as u
     set used_count = greatest(u.used_count - 1, 0),
         updated_at = now()
   where u.account_id = p_account_id
     and u.usage_date_kst = v_today_kst
  returning u.used_count into v_used;

  v_used := coalesce(v_used, 0);
  return query select
    v_used < p_limit,
    v_used,
    greatest(p_limit - v_used, 0),
    v_today_kst,
    ((v_today_kst + 1)::timestamp at time zone 'Asia/Seoul');
end;
$$;

comment on function public.qa_refund_daily_usage(uuid, integer) is
  'Q&A 일일 한도 환불 1회 (제공자 장애·집계 실패 시). service_role 전용.';

revoke all on function public.qa_refund_daily_usage(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.qa_refund_daily_usage(uuid, integer)
  to service_role;

-- ---------------------------------------------------------------------
-- 5) 분당 버스트 카운터 — 계정별 1분 버킷. 규칙 질의에도 적용한다.
-- ---------------------------------------------------------------------
create table if not exists public.qa_burst_usage (
  account_id    uuid        not null references auth.users (id) on delete cascade,
  minute_bucket timestamptz not null,
  used_count    integer     not null default 0 check (used_count >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (account_id, minute_bucket)
);

comment on table public.qa_burst_usage is
  '자연어 학교정보 Q&A 계정별 분당 버스트 카운터. service_role 전용.';

alter table public.qa_burst_usage enable row level security;
revoke all on table public.qa_burst_usage from public, anon, authenticated;
grant select, insert, update, delete on table public.qa_burst_usage to service_role;

-- TODO(retention): 지난 분 버킷 행 정리 방식은 일일 카운터와 함께 결정한다.

create or replace function public.qa_consume_burst(
  p_account_id uuid,
  p_limit      integer
)
returns table (
  allowed             boolean,
  used_count          integer,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_bucket timestamptz := date_trunc('minute', now());
  v_used   integer;
begin
  if p_account_id is null then
    raise exception 'p_account_id is required' using errcode = '22004';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 60 then
    raise exception 'p_limit out of range' using errcode = '22023';
  end if;

  insert into public.qa_burst_usage as u (account_id, minute_bucket, used_count)
  values (p_account_id, v_bucket, 1)
  on conflict (account_id, minute_bucket) do update
    set used_count = u.used_count + 1,
        updated_at = now()
    where u.used_count < p_limit
  returning u.used_count into v_used;

  if v_used is null then
    select u.used_count into v_used
    from public.qa_burst_usage as u
    where u.account_id = p_account_id
      and u.minute_bucket = v_bucket;
    return query select
      false,
      coalesce(v_used, p_limit),
      greatest(ceil(extract(epoch from (v_bucket + interval '1 minute' - now())))::integer, 1);
    return;
  end if;

  return query select true, v_used, 0;
end;
$$;

comment on function public.qa_consume_burst(uuid, integer) is
  'Q&A 분당 버스트 원자 증가. service_role 전용.';

revoke all on function public.qa_consume_burst(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.qa_consume_burst(uuid, integer)
  to service_role;

-- ---------------------------------------------------------------------
-- 6) 공개 집계 학교 단위 행 RPC — 기존 공개 승인 소스 위 SQL 함수
--
--    새 "AI용 DB"를 만들지 않는다. beagu-level-api가 Lv.1·Lv.2에 이미
--    쓰는 승인 테이블만 읽고, 학교별 대표값 1개(체크박스는 선택 항목
--    전부)를 responses 배열로 돌려준다. 다수결·분모 병기·3개교 미만
--    비공개 계산은 Edge의 core aggregateSchools가 수행한다.
--
--    소스 우선순위 (beagu-level-api의 modeIndex 규칙과 동일):
--      1) beagu_school_checkbox_choices_v1 (2025 Q03·Q04, 다중선택)
--         SOURCE_VERIFIED_MULTI_SELECTION + 소유자 승인 2025 행 게이트
--      2) beagu_school_question_aggregates_v2 (2023~2025, questions[].modeOption)
--         OWNER_AUTHORIZED_CLOSED_CHOICE — 검증 분포보다 우선(덮어씀)
--      3) beagu_verified_school_question_distributions_v1 (2023~2024)
--         APPROVED_AGGREGATE_ONLY + N10_CELL3_PATTERNS5_STRICT_MATCH
--      4) beagu_school_question_modes_supplement_v1 (2025 Q03·Q04·Q30)
--         SOURCE_VERIFIED_UNIQUE_MODE + 소유자 승인 2025 행 게이트,
--         위 소스에 없을 때만
--    선택지별 득표 분포는 읽지도, 돌려주지도
--    않는다. 학교 단위 행은 service_role 전용이라 클라이언트로 내려가지
--    않는다.
--
--    동률·상충 제외 건수: 승인 소스는 학교별 최빈값만 공개하고 동률로
--    빠진 학교 수를 담지 않으므로 tie_excluded_count는 null(제공 불가)로
--    돌려준다. 0으로 위장하지 않으며, core가 "제공 불가"로 표기한다.
--
--    지역·분모: public.schools(운영 중 초등학교 명부)를 원천으로 한다.
--    p_sido는 정식명(부산광역시 등)과 표준 약칭(부산)을 모두 받고,
--    광주·전남은 명부의 통합 표기(전남광주통합특별시(광주/전남))로 잇는다.
--    시군구는 주소 두 번째 토큰(○○시/군/구)으로 판정한다. 세종은
--    시군구가 없어 시도 전체가 한 지역이며 p_sigungu가 세종시여도 같다.
--    region_total_schools는 같은 조건의 명부 학교 수다(응답 여부 무관).
--    학교명은 운영 명부에 있는 학교만 돌려준다(공개 명부 기준).
--
--    2026년은 PENDING_VERIFICATION(공개 승인 전)이라 제외한다. p_year가
--    2023~2025 밖이면 예외를 던져 닫힌 실패(503+한도 환불)로 끝난다.
-- ---------------------------------------------------------------------
create or replace function public.qa_public_school_rows(
  p_year    integer,
  p_sido    text,
  p_sigungu text,
  p_item_id text
)
returns table (
  school_id            text,
  school_name          text,
  responses            text[],
  region_total_schools integer,
  tie_excluded_count   integer,
  response_kind        text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_sido_standard text;
begin
  if p_year is null or p_year not in (2023, 2024, 2025) then
    raise exception 'qa_public_school_rows: year % is not an approved public year', p_year
      using errcode = '0A000';
  end if;
  if p_item_id is null or p_item_id !~ '^Q[0-9]{2}$' then
    raise exception 'qa_public_school_rows: invalid item id' using errcode = '22023';
  end if;
  if p_sido is null or btrim(p_sido) = '' then
    raise exception 'qa_public_school_rows: sido is required' using errcode = '22023';
  end if;

  -- 시도 정식명/약칭 → 명부 sido_standard. 광주·전남 통합 표기도 흡수한다.
  v_sido_standard := case btrim(p_sido)
    when '서울특별시' then '서울' when '서울' then '서울'
    when '부산광역시' then '부산' when '부산' then '부산'
    when '대구광역시' then '대구' when '대구' then '대구'
    when '인천광역시' then '인천' when '인천' then '인천'
    when '광주광역시' then '광주' when '광주' then '광주'
    when '전남광주통합특별시(광주)' then '광주'
    when '대전광역시' then '대전' when '대전' then '대전'
    when '울산광역시' then '울산' when '울산' then '울산'
    when '세종특별자치시' then '세종' when '세종' then '세종'
    when '경기도' then '경기' when '경기' then '경기'
    when '강원특별자치도' then '강원' when '강원도' then '강원' when '강원' then '강원'
    when '충청북도' then '충북' when '충북' then '충북'
    when '충청남도' then '충남' when '충남' then '충남'
    when '전북특별자치도' then '전북' when '전라북도' then '전북' when '전북' then '전북'
    when '전라남도' then '전남' when '전남' then '전남'
    when '전남광주통합특별시(전남)' then '전남'
    when '경상북도' then '경북' when '경북' then '경북'
    when '경상남도' then '경남' when '경남' then '경남'
    when '제주특별자치도' then '제주' when '제주도' then '제주' when '제주' then '제주'
    else null
  end;
  if v_sido_standard is null then
    raise exception 'qa_public_school_rows: unknown sido' using errcode = '22023';
  end if;

  return query
  with region as (
    select s.school_id, s.school_name
    from public.schools s
    where s.status = '운영'
      and s.school_kind = '초등학교'
      and s.sido_standard = v_sido_standard
      and (
        p_sigungu is null
        or btrim(p_sigungu) = ''
        -- 세종은 시군구가 없다: 세종시로 물어도 시도 전체와 같다.
        or (v_sido_standard = '세종' and btrim(p_sigungu) in ('세종시', '세종특별자치시'))
        or split_part(s.address, ' ', 2) = btrim(p_sigungu)
      )
  ),
  total as (select count(*)::integer as n from region),
  -- 소유자 승인 2025 행이 있는 학교만 보완·체크박스 소스를 연다
  -- (beagu-level-api의 부모 게이트와 동일).
  owner_gate as (
    select a.school_id
    from public.beagu_school_question_aggregates_v2 a
    where a.survey_year = 2025
      and a.review_status = 'OWNER_AUTHORIZED_CLOSED_CHOICE'
  ),
  candidates as (
    -- 1) 체크박스 다중선택 (2025 Q03·Q04)
    select c.school_id,
           array(select distinct btrim(v)
                 from jsonb_array_elements_text(c.selected_options) v
                 where btrim(v) <> '' and length(btrim(v)) <= 180
                   and btrim(v) !~ '[<>\r\n]'
                   and btrim(v) !~ '@|https?://') as responses,
           'multi_selection'::text as response_kind,
           1 as priority
    from public.beagu_school_checkbox_choices_v1 c
    join owner_gate g on g.school_id = c.school_id
    where p_year = 2025
      and c.survey_year = 2025
      and c.question_id = p_item_id
      and p_item_id in ('Q03', 'Q04')
      and c.review_status = 'SOURCE_VERIFIED_MULTI_SELECTION'
      and jsonb_typeof(c.selected_options) = 'array'
    union all
    -- 2) 소유자 승인 폐쇄형 집계의 학교별 최빈값 (2023~2025)
    select a.school_id,
           array[btrim(q ->> 'modeOption')],
           'single_mode'::text,
           2
    from public.beagu_school_question_aggregates_v2 a
    cross join lateral jsonb_array_elements(a.questions) q
    where a.survey_year = p_year
      and a.review_status = 'OWNER_AUTHORIZED_CLOSED_CHOICE'
      and q ->> 'questionId' = p_item_id
      and coalesce((q ->> 'validRows')::integer, 0) >= 1
      and btrim(coalesce(q ->> 'modeOption', '')) <> ''
      and length(btrim(q ->> 'modeOption')) <= 180
      and btrim(q ->> 'modeOption') !~ '[<>\r\n]'
      and btrim(q ->> 'modeOption') !~ '@|https?://'
    union all
    -- 3) 검증 분포의 최빈값 (2023~2024). 분포 자체는 읽지 않는다.
    select d.school_id,
           array[btrim(d.mode_option)],
           'single_mode'::text,
           3
    from public.beagu_verified_school_question_distributions_v1 d
    where d.survey_year = p_year
      and d.question_id = p_item_id
      and d.release_status = 'APPROVED_AGGREGATE_ONLY'
      and d.review_policy = 'N10_CELL3_PATTERNS5_STRICT_MATCH'
      and coalesce(d.valid_response_rows, 0) >= 1
      and btrim(coalesce(d.mode_option, '')) <> ''
      and length(btrim(d.mode_option)) <= 180
      and btrim(d.mode_option) !~ '[<>\r\n]'
      and btrim(d.mode_option) !~ '@|https?://'
    union all
    -- 4) 보완 최빈값 (2025 Q03·Q04·Q30), 위 소스에 없을 때만 채택된다.
    select m.school_id,
           array[btrim(m.mode_option)],
           'single_mode'::text,
           4
    from public.beagu_school_question_modes_supplement_v1 m
    join owner_gate g on g.school_id = m.school_id
    where p_year = 2025
      and m.survey_year = 2025
      and m.question_id = p_item_id
      and p_item_id in ('Q03', 'Q04', 'Q30')
      and m.review_status = 'SOURCE_VERIFIED_UNIQUE_MODE'
      and coalesce(m.valid_rows, 0) >= 1
      and btrim(coalesce(m.mode_option, '')) <> ''
      and length(btrim(m.mode_option)) <= 180
      and btrim(m.mode_option) !~ '[<>\r\n]'
      and btrim(m.mode_option) !~ '@|https?://'
  ),
  picked as (
    select distinct on (c.school_id)
           c.school_id, c.responses, c.response_kind
    from candidates c
    where cardinality(c.responses) >= 1
    order by c.school_id, c.priority
  )
  select r.school_id,
         r.school_name,
         p.responses,
         (select n from total),
         null::integer,
         p.response_kind
  from picked p
  join region r on r.school_id = p.school_id
  order by r.school_name, r.school_id;
end;
$$;

comment on function public.qa_public_school_rows(integer, text, text, text) is
  'Q&A 공개 집계 학교 단위 행. 기존 공개 승인 소스(aggregates_v2·distributions_v1·modes_supplement·checkbox_choices)만 읽고 학교별 대표값 1개(체크박스는 선택 전부)를 돌려준다. 동률 제외 건수는 승인 소스에 없어 null(제공 불가). 2026 제외. service_role 전용.';

revoke all on function public.qa_public_school_rows(integer, text, text, text)
  from public, anon, authenticated;
grant execute on function public.qa_public_school_rows(integer, text, text, text)
  to service_role;

-- ---------------------------------------------------------------------
-- 롤백 (필요 시 수동 실행 — 자동 실행 아님)
--   drop function if exists public.qa_public_school_rows(integer, text, text, text);
--   drop function if exists public.qa_consume_burst(uuid, integer);
--   drop table if exists public.qa_burst_usage;
--   drop function if exists public.qa_refund_daily_usage(uuid, integer);
--   drop function if exists public.qa_get_daily_usage(uuid, integer);
--   drop function if exists public.qa_consume_daily_usage(uuid, integer);
--   drop table if exists public.qa_daily_usage;
-- ---------------------------------------------------------------------
