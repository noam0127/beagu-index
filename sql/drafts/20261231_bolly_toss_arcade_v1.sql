-- =====================================================================
-- 2026-12-31 v2.02.43 · 볼리 토스 풀세트(학교 선택 · 난이도 · 학교 순위표) — 서버 연동 후보 (미적용 초안)
--
--  * 운영 DB에 적용하지 말 것. 검토와 승인 뒤 별도 배포 창에서만 적용한다.
--  * 같은 배포 창에서 Edge arcade-leaderboard 패치(docs/bolly-toss-arcade-edge-draft.md)를 함께 올려야 동작한다.
--  * 이 파일이 없어도 프런트엔드(teacher-bolly-toss.html)는 이 기기 기록으로 완전히 동작한다.
--
--  1) game_key 'bolly_toss' 허용 — arcade_game_sessions · arcade_game_scores 의 game CHECK
--  2) public.beagu_bolly_toss_school_rank_v1(p_difficulty text) — 학교별 최고 토스·참여 판 수 TOP 30
--  3) (선택) 학교 순위 스냅샷 RPC(beagu_school_game_rank_snapshot_v12304)에 categories.bollyToss 추가
--     → 프런트엔드 js/beagu-bolly-toss-full-v1.js 는 GET arcade-leaderboard?school_rank_snapshot=1 응답의
--       categories.bollyToss 가 있을 때만 서버 기록을 요청한다(그 전에는 400 요청도 보내지 않는다).
-- =====================================================================

-- 1) game_key 허용 -----------------------------------------------------------------
--  먼저 운영 DB에서 실제 제약 이름을 확인한다(이름이 다를 수 있다):
--    select conrelid::regclass, conname, pg_get_constraintdef(oid)
--      from pg_constraint
--     where conrelid in ('public.arcade_game_sessions'::regclass, 'public.arcade_game_scores'::regclass)
--       and contype = 'c' and pg_get_constraintdef(oid) like '%game%';
--  아래 do 블록은 그 game CHECK 들을 찾아 지운 뒤, 다섯 game_key 를 허용하는 CHECK 로 다시 건다.
do $$
declare c record;
begin
  for c in
    select conrelid::regclass as tbl, conname
      from pg_constraint
     where conrelid in ('public.arcade_game_sessions'::regclass, 'public.arcade_game_scores'::regclass)
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%game%'
  loop
    execute format('alter table %s drop constraint if exists %I', c.tbl, c.conname);
  end loop;
end $$;

alter table public.arcade_game_sessions add constraint arcade_game_sessions_game_check
  check (game = any (array['volleyball','teacher_run','volleyball_25','teacher_run_retirement','bolly_toss']::text[]));
alter table public.arcade_game_scores add constraint arcade_game_scores_game_check
  check (game = any (array['volleyball','teacher_run','volleyball_25','teacher_run_retirement','bolly_toss']::text[]));

-- 볼리 토스의 난이도는 쉬움·보통·어려움(easy·normal·hard) 세 값만 쓴다.
-- 기존 difficulty CHECK(easy·normal·hard·very_hard·extreme)가 그대로 있어도 세 값은 모두 통과한다(변경 없음).

-- 2) 학교별 볼리 토스 순위 RPC — Edge 가 service_role 로 읽어 공개 GET 응답에 담는다 ------------
create or replace function public.beagu_bolly_toss_school_rank_v1(p_difficulty text default null)
returns table (rank int, school_id text, school_name text, difficulty text, best_hits int, plays int)
language sql
stable
security invoker
set search_path to ''
as $$
  with filtered as (
    select s.school_id, s.school_name, s.difficulty, s.score as hits
      from public.arcade_game_scores s
     where s.game = 'bolly_toss'
       and (p_difficulty is null or s.difficulty = p_difficulty)
  ), agg as (
    select school_id,
           max(school_name) as school_name,
           (array_agg(difficulty order by hits desc))[1] as difficulty,
           max(hits)::int as best_hits,
           count(*)::int as plays
      from filtered
     group by school_id
  )
  select (row_number() over (order by best_hits desc, plays desc, school_name asc, school_id asc))::int,
         school_id, school_name, difficulty, best_hits, plays
    from agg
   order by 1
   limit 30;
$$;
revoke all on function public.beagu_bolly_toss_school_rank_v1(text) from public, anon, authenticated;
grant execute on function public.beagu_bolly_toss_school_rank_v1(text) to service_role;

-- 3) (선택) 학교 순위 스냅샷에 bollyToss 카테고리 추가 ------------------------------------------
--  기존 public.beagu_school_game_rank_snapshot_v12304 의 본문을 운영 DB에서 꺼내( pg_get_functiondef )
--  categories jsonb 에 'bollyToss' 키를 같은 모양으로 더한다: [{schoolId, schoolName, rank, value}] (상위 10개교).
--    value = 학교별 최고 토스(hits), 정렬 = hits desc, rank = 1..10
--  이 키가 생기면 프런트엔드가 자동으로 공식 기록(공식 기록 · 익명)을 보여 준다.
--  (그 전까지 화면에는 「이 기기 기록」만 나온다 — 오류나 빈 화면 없음)
--
--  예) 기존 함수가 categories 를 jsonb_build_object('total', ..., 'volleyFastest', ..., 'volleyScore', ..., 'runScore', ...)
--      로 조립한다면 그에 'bollyToss', v_bolly_toss_top10 을 더한다.
--      v_bolly_toss_top10 은 위 2) RPC 결과에서 best_hits 를 value 로 옮겨 만든다.

-- 4) 배구공 적립(선택) --------------------------------------------------------------------------
--  볼리 토스는 이미 10초 생존마다 beagu-level-api action=toss_award 로 배구공을 따로 지급한다.
--  따라서 arcade_award(1,000점당 1개) 는 bolly_toss 에 대해 열지 않는다(이중 지급 금지).
--  Edge 의 award 분기(payload.game === 'bolly_toss')는 그대로 거절한다.

-- 5) 적용 뒤 확인 --------------------------------------------------------------------------------
--  select beagu_bolly_toss_school_rank_v1(null);
--  select count(*) from public.arcade_game_scores where game = 'bolly_toss';
--  되돌리기: RPC drop function public.beagu_bolly_toss_school_rank_v1(text); game CHECK 를 옛 네 값으로 되돌림
--            (bolly_toss 행이 이미 있으면 먼저 지워야 한다).
