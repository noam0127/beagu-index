-- =====================================================================
-- 배구지수 자연어 학교정보 Q&A — 레벨 공개용 주체(subject_key) 한도 + 시군구 보정
-- (마이그레이션 초안, 미적용)
--
-- 상태 전제: #713 배구지수 3.0 HOLD. 이 파일은 검토용 초안이며 운영 DB에
-- 적용하지 않는다. 실제 적용 시 타임스탬프를 다시 매기고, 백업·격리 DB 검증·
-- 별도 승인을 거친다. 앞선 초안 20261221000000_beagu_school_qa_v1.sql 이
-- 만든 관리자(account_id) 카운터는 그대로 두고, 레벨 공개(Lv.1·Lv.2 참여코드
-- 세션)용 카운터를 주체 키 기준으로 따로 추가한다.
--
-- 이 초안이 만드는 것
--   1) public.qa_subject_daily_usage        — 세션 주체별 일일 질문 카운터
--   2) public.qa_consume_subject_daily_usage — 원자 증가(한도 강제)
--   3) public.qa_get_subject_daily_usage     — 남은 횟수 조회 (차감 없음)
--   4) public.qa_refund_subject_daily_usage  — 제공자 장애·집계 실패 시 환불
--   5) public.qa_subject_burst_usage         — 세션 주체별 분당 버스트 카운터
--   6) public.qa_consume_subject_burst       — 버스트 원자 증가
--   7) public.qa_public_school_rows          — 시군구 보정판으로 교체
--      (시 아래 '구' 주소 세 번째 토큰으로도 검색, '시'로 물으면 시 전체)
--
-- 절대 규칙
--   * subject_key는 참여코드 세션 토큰의 해시의 해시(SHA-256) 같은 비가역
--     식별자다. 참여코드 원문·세션 토큰·토큰 해시는 카운터 키에 넣지 않는다.
--     Edge Function만 계산해 넘기고, clients는 이 값에 접근하지 못한다.
--   * 카운터 테이블과 함수는 service_role 전용이다(RLS 켬, 정책 없음,
--     select·insert·update만 grant). anon/authenticated에 열지 않는다.
--   * 한도 날짜·분 버킷은 서버 시계 기준(KST 날짜, 1분 버킷)으로 판정한다.
--     클라이언트가 보낸 날짜·레벨·횟수는 어디에서도 받지 않는다.
--   * qa_public_school_rows의 반환 형태와 공개 승인 소스 제한(2026 제외 등)은
--     기존 초안과 같다. 바뀌는 것은 시군구 주소 매칭 한 줄뿐이다.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) 세션 주체별 일일 사용량 카운터
--    키: (subject_key, usage_date_kst). subject_key는 64자리 hex만 받는다.
--    한도는 저장하지 않고 호출 시 서버가 넘긴 p_limit으로 판정한다.
-- ---------------------------------------------------------------------
create table if not exists public.qa_subject_daily_usage (
  subject_key    text        not null check (subject_key ~ '^[a-f0-9]{64}$'),
  usage_date_kst date        not null,
  used_count     integer     not null default 0 check (used_count >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (subject_key, usage_date_kst)
);

comment on table public.qa_subject_daily_usage is
  '자연어 학교정보 Q&A 세션 주체(subject_key)별 일일 질문 카운터 (KST 날짜 기준). service_role 전용.';

alter table public.qa_subject_daily_usage enable row level security;
revoke all on table public.qa_subject_daily_usage from public, anon, authenticated;
grant select, insert, update on table public.qa_subject_daily_usage to service_role;

-- TODO(retention): 지난 날짜 행의 보존 기간·정리 방식은 일일 카운터와 함께 결정한다.

-- ---------------------------------------------------------------------
-- 2) 한도 원자 증가 — 조건부 원자 증가 하나로 예약·차감한다.
-- ---------------------------------------------------------------------
create or replace function public.qa_consume_subject_daily_usage(
  p_subject_key text,
  p_limit       integer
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
  if p_subject_key is null or p_subject_key !~ '^[a-f0-9]{64}$' then
    raise exception 'p_subject_key is invalid' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'p_limit out of range' using errcode = '22023';
  end if;

  insert into public.qa_subject_daily_usage as u (subject_key, usage_date_kst, used_count)
  values (p_subject_key, v_today_kst, 1)
  on conflict (subject_key, usage_date_kst) do update
    set used_count = u.used_count + 1,
        updated_at = now()
    where u.used_count < p_limit
  returning u.used_count into v_used;

  if v_used is null then
    select u.used_count into v_used
    from public.qa_subject_daily_usage as u
    where u.subject_key = p_subject_key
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

comment on function public.qa_consume_subject_daily_usage(text, integer) is
  'Q&A 세션 주체별 일일 한도 원자 증가. KST 자정 기준. service_role 전용.';

revoke all on function public.qa_consume_subject_daily_usage(text, integer)
  from public, anon, authenticated;
grant execute on function public.qa_consume_subject_daily_usage(text, integer)
  to service_role;

-- ---------------------------------------------------------------------
-- 3) 남은 횟수 조회 — 세션 확인 화면용. 차감하지 않는다.
-- ---------------------------------------------------------------------
create or replace function public.qa_get_subject_daily_usage(
  p_subject_key text,
  p_limit       integer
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
  if p_subject_key is null or p_subject_key !~ '^[a-f0-9]{64}$' then
    raise exception 'p_subject_key is invalid' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'p_limit out of range' using errcode = '22023';
  end if;

  select u.used_count into v_used
  from public.qa_subject_daily_usage as u
  where u.subject_key = p_subject_key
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

comment on function public.qa_get_subject_daily_usage(text, integer) is
  'Q&A 세션 주체별 일일 남은 횟수 조회 (차감 없음). service_role 전용.';

revoke all on function public.qa_get_subject_daily_usage(text, integer)
  from public, anon, authenticated;
grant execute on function public.qa_get_subject_daily_usage(text, integer)
  to service_role;

-- ---------------------------------------------------------------------
-- 4) 한도 환불 — 오늘(KST) 행만, 0 아래로 내려가지 않는다.
-- ---------------------------------------------------------------------
create or replace function public.qa_refund_subject_daily_usage(
  p_subject_key text,
  p_limit       integer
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
  if p_subject_key is null or p_subject_key !~ '^[a-f0-9]{64}$' then
    raise exception 'p_subject_key is invalid' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'p_limit out of range' using errcode = '22023';
  end if;

  update public.qa_subject_daily_usage as u
     set used_count = greatest(u.used_count - 1, 0),
         updated_at = now()
   where u.subject_key = p_subject_key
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

comment on function public.qa_refund_subject_daily_usage(text, integer) is
  'Q&A 세션 주체별 일일 한도 환불 1회 (제공자 장애·집계 실패 시). service_role 전용.';

revoke all on function public.qa_refund_subject_daily_usage(text, integer)
  from public, anon, authenticated;
grant execute on function public.qa_refund_subject_daily_usage(text, integer)
  to service_role;

-- ---------------------------------------------------------------------
-- 5) 세션 주체별 분당 버스트 카운터 — 1분 버킷, 규칙 질의에도 적용한다.
-- ---------------------------------------------------------------------
create table if not exists public.qa_subject_burst_usage (
  subject_key   text        not null check (subject_key ~ '^[a-f0-9]{64}$'),
  minute_bucket timestamptz not null,
  used_count    integer     not null default 0 check (used_count >= 0),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (subject_key, minute_bucket)
);

comment on table public.qa_subject_burst_usage is
  '자연어 학교정보 Q&A 세션 주체별 분당 버스트 카운터. service_role 전용.';

alter table public.qa_subject_burst_usage enable row level security;
revoke all on table public.qa_subject_burst_usage from public, anon, authenticated;
grant select, insert, update, delete on table public.qa_subject_burst_usage to service_role;

create or replace function public.qa_consume_subject_burst(
  p_subject_key text,
  p_limit       integer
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
  if p_subject_key is null or p_subject_key !~ '^[a-f0-9]{64}$' then
    raise exception 'p_subject_key is invalid' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 60 then
    raise exception 'p_limit out of range' using errcode = '22023';
  end if;

  insert into public.qa_subject_burst_usage as u (subject_key, minute_bucket, used_count)
  values (p_subject_key, v_bucket, 1)
  on conflict (subject_key, minute_bucket) do update
    set used_count = u.used_count + 1,
        updated_at = now()
    where u.used_count < p_limit
  returning u.used_count into v_used;

  if v_used is null then
    select u.used_count into v_used
    from public.qa_subject_burst_usage as u
    where u.subject_key = p_subject_key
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

comment on function public.qa_consume_subject_burst(text, integer) is
  'Q&A 세션 주체별 분당 버스트 원자 증가. service_role 전용.';

revoke all on function public.qa_consume_subject_burst(text, integer)
  from public, anon, authenticated;
grant execute on function public.qa_consume_subject_burst(text, integer)
  to service_role;

-- ---------------------------------------------------------------------
-- 6) 공개 집계 학교 단위 행 RPC — 시군구 보정판
--    앞선 초안의 함수를 반환 형태 그대로 교체한다(create or replace).
--    바뀐 곳: 주소 세 번째 토큰이 '○○구'인 학교(성남시 분당구 등)를
--    p_sigungu로 받을 때의 매칭. 기존의 두 번째 토큰 매칭은 그대로다.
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
        -- '시' 아래 '구'가 있는 학교(경기 성남시 분당구, 충남 천안시 서북구 등)는
        -- 주소 세 번째 토큰(○○구)으로 물어도 찾는다. '성남시'로 물으면 시 전체다.
        or (
          btrim(p_sigungu) ~ '^[가-힣]{1,4}구$'
          and split_part(s.address, ' ', 3) = btrim(p_sigungu)
        )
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
  'Q&A 공개 집계 학교 단위 행. 기존 공개 승인 소스만 읽고 학교별 대표값 1개(체크박스는 선택 전부)를 돌려준다. 시 아래 구 주소는 세 번째 토큰(○○구)으로도 찾는다. 동률 제외 건수는 승인 소스에 없어 null(제공 불가). 2026 제외. service_role 전용.';

revoke all on function public.qa_public_school_rows(integer, text, text, text)
  from public, anon, authenticated;
grant execute on function public.qa_public_school_rows(integer, text, text, text)
  to service_role;

-- ---------------------------------------------------------------------
-- 롤백 (필요 시 수동 실행 — 자동 실행 아님)
--   -- qa_public_school_rows는 앞선 초안(20261221000000)의 본문으로 되돌린다.
--   drop function if exists public.qa_consume_subject_burst(text, integer);
--   drop table if exists public.qa_subject_burst_usage;
--   drop function if exists public.qa_refund_subject_daily_usage(text, integer);
--   drop function if exists public.qa_get_subject_daily_usage(text, integer);
--   drop function if exists public.qa_consume_subject_daily_usage(text, integer);
--   drop table if exists public.qa_subject_daily_usage;
-- ---------------------------------------------------------------------
