-- =====================================================================
-- 2026-12-26 v2.02.28c · 웹 자체설문 5단계 완주 → 참여통계 자동 연동 (후보 SQL)
-- =====================================================================
-- 백로그 37 (2026-12-26 08:48 KST 석담님 승인).
--
--  ⚠️ 운영 DB 미적용 후보 파일. 자정 통합 배포 회차에 라이브 스키마·권한을 대조한 뒤 적용한다.
--
--  무엇을 하나
--   · beagu_private.survey_sessions_v1 이 무결성 판정 normal 로 5단계 완주(status='completed',
--     highest_stage_completed=5)하면 public.beagu_home_cumulative_stats 의
--       총 조사 건수(total_responses) +1,
--       그 학교가 기존 참여 학교에 없으면 참여 학교 수(total_schools) +1
--     을 자동으로 올린다.
--   · 시·도별 추가 집계를 공개 뷰 public.beagu_survey_participation_additions_v1 로 내려준다
--     (survey.html 지도가 정적 스냅샷에 안전하게 합산한다 — 익명 SELECT, 학교 식별 정보 없음).
--   · 매시 :56 `beagu-2026-public-count-ingest` 가 total_responses=18797+official 로 덮어쓰지 않도록
--     같은 계산을 SQL 한 문장으로 하는 public.beagu_home_cumulative_stats_sync_v1 을 추가한다.
--     (Edge 후보 패치는 work/v202228/server/beagu-2026-public-count-ingest-additions-v1.md)
--
--  판정 규칙 (석담님 승인 문구: “무결성 판정이 normal 로 5단계 완주가 끝나면”)
--   ① survey_sessions_v1.status = 'completed' and highest_stage_completed = 5 (survey_year = 2026)
--   ② 5단계 판정 verdict 의 risk_level = 'normal' and gate_action = 'award'
--   ③ 1~5단계 verdict 가운데 hold_review · suspect_manipulation · suspect_non_teacher 가 없다
--      (caution 은 award_logged 로 통과 — 포인트 정책과 같다. 더 엄격히 “5단계 모두 normal”로 바꾸려면
--       아래 apply 함수의 ③ 블록을 `v.risk_level <> 'normal'` 로 바꾸면 된다.)
--   ※ 새 테이블·함수만 추가한다. 기존 테이블·함수 정의는 바꾸지 않는다.
--   ※ 판정이 나중에 바뀌어도(관리자 재검토 등) 원장에 한 번 들어간 건은 자동으로 빼지 않는다.
--      (한도: 원장 한마디. 필요하면 ledger 행을 지우고 같은 트리거를 다시 돌리면 된다 —
--       아래 “수동 되돌리기” 주석 참조.)
--
--  기존 참여 학교(참여 학교 수 +1 판정) 기준
--    ① 2026 공개 참여 명부: public.beagu_home_cumulative_stats.survey_detail_v1->'participation2026'->'schoolIds'
--    ② 2023~2025 공개·편집 원장: public.beagu_edited_school_rows(2023~2025) ∪ public.beagu_historical_public_v2
--    ③ 이 원장에 이미 school_counted=true 로 들어간 학교
--    위 어디에도 없을 때만 school_counted = true (= total_schools +1).
--
--  ⚠️ 적용 전에 라이브에서 확인할 것
--    (1) beagu_private.survey_sessions_v1 / survey_integrity_verdicts_v1 컬럼이 20261224 마이그레이션과 같은지
--    (2) public.beagu_home_cumulative_stats.id=1 행이 있고 total_responses = 18797 + (2026 official) 인지
--    (3) 기존 트리거(survey_verdict_trg, survey_session_trg)가 없는지(이 파일이 만드는 이름)
--    (4) 적용 직후 backfill 이 기존 완주 세션을 센다 — 2026-12-26 16:30 KST 기준 5단계 normal 2건(모두 기존
--        참여 학교라 school +0). 새 학교가 섞여 있으면 학교 수가 늘어난다.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1) 비공개 집계 원장 (세션 1건 = 1행 · 원응답/개인정보 없음)
-- ---------------------------------------------------------------------
create table if not exists beagu_private.survey_public_count_v1 (
  session_id        uuid primary key references beagu_private.survey_sessions_v1(session_id) on delete restrict,
  survey_year       smallint not null check (survey_year between 2023 and 2100),
  school_id         text not null,
  sido              text not null check (sido in ('서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주')),
  response_counted  boolean not null default true,
  school_counted    boolean not null default false,
  verdict_id        uuid,
  counted_at        timestamptz not null default now()
);

create index if not exists survey_public_count_year_sido_idx
  on beagu_private.survey_public_count_v1 (survey_year, sido);
create index if not exists survey_public_count_school_idx
  on beagu_private.survey_public_count_v1 (survey_year, school_id) where school_counted;

comment on table beagu_private.survey_public_count_v1 is
  '웹 자체설문 5단계 완주(무결성 normal) 공개 참여 집계 원장. 세션당 1행, 원응답·자유서술·개인 식별정보 없음. total_responses(+1)/total_schools(+1, 새 학교일 때)/시도별 추가 집계의 원천.';

do $$
begin
  execute 'alter table beagu_private.survey_public_count_v1 enable row level security';
  execute 'revoke all on table beagu_private.survey_public_count_v1 from public, anon, authenticated';
end $$;

-- ---------------------------------------------------------------------
-- 2) 적용 함수 — 세션 1건을 원장에 넣고 공개 누적 수치를 +1 한다 (멱등)
-- ---------------------------------------------------------------------
create or replace function beagu_private.survey_public_count_apply_v1(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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

  -- 5단계 판정: normal(award) 이어야 한다.
  select * into v_verdict
    from beagu_private.survey_integrity_verdicts_v1
   where session_id = p_session_id and stage = 5
   order by updated_at desc, created_at desc
   limit 1;
  if not found then
    return jsonb_build_object('ok', true, 'skipped', 'no_verdict');
  end if;
  if v_verdict.risk_level <> 'normal' or v_verdict.gate_action <> 'award' then
    return jsonb_build_object('ok', true, 'skipped', 'verdict_' || v_verdict.risk_level);
  end if;
  -- 1~5단계 가운데 검토 대기(hold_review)·조작/비교사 의심(suspect_*)이 있으면 싣지 않는다.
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
end $$;

revoke all on function beagu_private.survey_public_count_apply_v1(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) 트리거 — 5단계 판정 기록 직후 + 세션 완료 전이 시 (둘 다 멱등·fail-open)
--    ※ 제출 순서: submit_stage(세션 completed) → integrity_record(판정 upsert).
--      그래서 verdict 쪽 트리거가 실제로 세고, 세션 트리거는 반대 순서를 대비한 안전망.
-- ---------------------------------------------------------------------
create or replace function beagu_private.survey_public_count_on_verdict_v1()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.stage = 5 and new.survey_year = 2026 then
    begin
      perform beagu_private.survey_public_count_apply_v1(new.session_id);
    exception when others then
      -- 공개 참여 집계 실패가 설문 제출·판정 기록을 막지 않는다.
      raise warning 'survey_public_count_apply skipped (verdict trigger): %', sqlerrm;
    end;
  end if;
  return new;
end $$;

create or replace function beagu_private.survey_public_count_on_session_v1()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.survey_year = 2026
     and new.status = 'completed'
     and new.highest_stage_completed >= 5
     and (old.status is distinct from 'completed' or old.completed_at is null) then
    begin
      perform beagu_private.survey_public_count_apply_v1(new.session_id);
    exception when others then
      raise warning 'survey_public_count_apply skipped (session trigger): %', sqlerrm;
    end;
  end if;
  return new;
end $$;

drop trigger if exists survey_verdict_public_count_trg on beagu_private.survey_integrity_verdicts_v1;
create trigger survey_verdict_public_count_trg
  after insert or update of risk_level, gate_action on beagu_private.survey_integrity_verdicts_v1
  for each row execute function beagu_private.survey_public_count_on_verdict_v1();

drop trigger if exists survey_session_public_count_trg on beagu_private.survey_sessions_v1;
create trigger survey_session_public_count_trg
  after update of status, highest_stage_completed, completed_at on beagu_private.survey_sessions_v1
  for each row execute function beagu_private.survey_public_count_on_session_v1();

revoke all on function beagu_private.survey_public_count_on_verdict_v1() from public, anon, authenticated;
revoke all on function beagu_private.survey_public_count_on_session_v1() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 4) 공개 시·도별 추가 집계 뷰 (anon/authenticated SELECT, 학교 식별 정보 없음)
--    scope: 'national' | 'sido' · sido: '' | 17개 시도 · responses_added · schools_added · updated_at
-- ---------------------------------------------------------------------
create or replace view public.beagu_survey_participation_additions_v1
with (security_barrier = true) as
with base as (
  select sido,
         count(*) filter (where response_counted)::int as responses_added,
         count(*) filter (where school_counted)::int as schools_added,
         max(counted_at) as updated_at
    from beagu_private.survey_public_count_v1
   where survey_year = 2026
     and response_counted
   group by sido
)
select 'national'::text as scope,
       ''::text as sido,
       coalesce(sum(responses_added), 0)::int as responses_added,
       coalesce(sum(schools_added), 0)::int as schools_added,
       max(updated_at) as updated_at
  from base
union all
select 'sido'::text as scope,
       b.sido,
       b.responses_added,
       b.schools_added,
       b.updated_at
  from base b;

comment on view public.beagu_survey_participation_additions_v1 is
  '웹 자체설문 5단계 완주(무결성 normal) 참여 추가 집계 v1 — 전국 1행 + 시도별 행. survey.html 참여 지도가 정적 스냅샷(2026-12-06)에 더하는 값. 개별 학교·세션 식별 정보 없음.';

revoke all on public.beagu_survey_participation_additions_v1 from public, anon, authenticated;
grant select on public.beagu_survey_participation_additions_v1 to anon, authenticated;
grant select on public.beagu_survey_participation_additions_v1 to service_role;

-- ---------------------------------------------------------------------
-- 5) 매시 ingest 용 동기화 RPC (service_role 전용)
--    기존 Edge upsert: total_responses=18797+official, total_schools=4177+new_unique_schools
--    → 여기서는 같은 값에 웹 자체설문 추가분(원장 합계)을 더해 한 SQL 로 다시 쓴다.
-- ---------------------------------------------------------------------
create or replace function public.beagu_home_cumulative_stats_sync_v1(
  p_official_submission_rows integer,
  p_new_unique_schools integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_responses integer;
  v_schools integer;
  v_updated integer;
begin
  if p_official_submission_rows is null or p_official_submission_rows < 0 or p_official_submission_rows > 50000
     or p_new_unique_schools is null or p_new_unique_schools < 0 or p_new_unique_schools > 50000
     or p_new_unique_schools > p_official_submission_rows then
    return jsonb_build_object('ok', false, 'error', 'INVALID_COUNT');
  end if;

  -- apply 트리거와 같은 잠금: 원장 읽기·누적 쓰기가 서로 끼어들지 않게 직렬화한다.
  perform pg_advisory_xact_lock(hashtext('beagu_survey_public_count_v1'), 2612);

  select coalesce(count(*) filter (where response_counted), 0)::int,
         coalesce(count(*) filter (where school_counted), 0)::int
    into v_responses, v_schools
    from beagu_private.survey_public_count_v1
   where survey_year = 2026;

  update public.beagu_home_cumulative_stats
     set total_responses = 18797 + p_official_submission_rows + v_responses,
         total_schools = 4177 + p_new_unique_schools + v_schools,
         updated_at = now()
   where id = 1;
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then
    return jsonb_build_object('ok', false, 'error', 'ROW_MISSING');
  end if;

  return jsonb_build_object('ok', true, 'survey_responses_added', v_responses, 'survey_schools_added', v_schools);
end $$;

revoke all on function public.beagu_home_cumulative_stats_sync_v1(integer, integer) from public, anon, authenticated;
grant execute on function public.beagu_home_cumulative_stats_sync_v1(integer, integer) to service_role;

-- ---------------------------------------------------------------------
-- 6) 일회성 backfill — 이미 5단계를 normal 로 마친 세션을 원장에 넣는다 (멱등)
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select s.session_id
      from beagu_private.survey_sessions_v1 s
      join beagu_private.survey_integrity_verdicts_v1 v
        on v.session_id = s.session_id and v.stage = 5
     where s.survey_year = 2026
       and s.status = 'completed'
       and s.highest_stage_completed = 5
       and v.risk_level = 'normal'
       and v.gate_action = 'award'
       and not exists (select 1 from beagu_private.survey_public_count_v1 p where p.session_id = s.session_id)
  loop
    perform beagu_private.survey_public_count_apply_v1(r.session_id);
  end loop;
end $$;

commit;

-- =====================================================================
-- 적용 후 검산 (주석 — 따로 실행해 확인)
--   -- 1) 원장 합계
--   select survey_year, count(*) n, count(*) filter (where school_counted) schools_added,
--          count(*) filter (where sido = '부산') busan
--     from beagu_private.survey_public_count_v1 group by 1;
--   -- 2) 공개 뷰
--   select scope, sido, responses_added, schools_added, updated_at
--     from public.beagu_survey_participation_additions_v1 order by scope desc, schools_added desc, sido;
--   -- 3) 누적 수치: total_responses - 18797 이 2026 공식 응답 수 + 원장 responses 합과 같은지
--   select total_responses, total_schools, updated_at from public.beagu_home_cumulative_stats where id = 1;
--   -- 4) anon REST 확인 (라이브): GET /rest/v1/beagu_survey_participation_additions_v1?select=* → 200
--
-- 수동 되돌리기 (원장 한 건을 빼야 할 때 — 예: 관리자 재검토로 제외)
--   begin;
--   delete from beagu_private.survey_public_count_v1 where session_id = '<uuid>' returning *;
--   update public.beagu_home_cumulative_stats
--      set total_responses = total_responses - 1,
--          total_schools = total_schools - <school_counted ? 1 : 0>,
--          updated_at = now()
--    where id = 1;
--   commit;
--   (다음 :56 ingest 도 beagu_home_cumulative_stats_sync_v1 로 원장 합계를 다시 계산한다.)
-- =====================================================================
