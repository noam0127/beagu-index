-- =====================================================================
-- 2026-12-26 v2.02.28 · 플레이 게임(선생님배구·험난한 교직생활) 배구공 적립
--   - 두 게임 종료 시 로그인 회원에게 floor(score / 5000)개 배구공을 제한 없이 적립(5000점 미만 0개).
--   - 점수의 권위는 서버가 이미 검증해 저장한 public.arcade_game_scores 행이다.
--     클라이언트가 보낸 점수·게임은 그 행과 정확히 같을 때만 인정한다(추가 검증·위조 불가).
--   - 원장: point_ledger_v1 reason_code='ARCADE_PLAY', source_type='game',
--     source_id='arcade:<member_id>:<arcade_session_id>' (같은 경기 1회 · 멱등).
--   - 미적용 후보 파일. 운영 DB에 먼저 적용하지 말 것(테스트 포인트 금지).
-- =====================================================================

-- 1) 원장 reason_code 허용에 ARCADE_PLAY 추가 ------------------------------------
alter table beagu_private.point_ledger_v1 drop constraint if exists point_ledger_v1_reason_code_check;
alter table beagu_private.point_ledger_v1 add constraint point_ledger_v1_reason_code_check
  check (reason_code = any (array[
    'SURVEY_STAGE1','SURVEY_STAGE2','SURVEY_STAGE3','SURVEY_STAGE4','SURVEY_STAGE5',
    'INVITE_VALID','LEGACY_LV1_GRANT','LEGACY_LV2_UPGRADE','ADMIN_ADJUST','COUPON_LV1',
    'GAME_BALL','STORE_SPEND','REISSUE_LV2','ARCADE_PLAY'
  ]::text[]));

-- 2) 정책 값(보기용 · 적립은 고정식 floor(score/5000)) ------------------------------
insert into beagu_private.point_policy_v1(policy_key, int_value, description)
values ('arcade_points_per_ball', 5000, 'v2.02.28 플레이 게임 5,000점당 배구공 1개(제한 없음)')
on conflict (policy_key) do update
  set int_value = excluded.int_value, description = excluded.description, updated_at = now();

-- 3) 적립 함수 -------------------------------------------------------------------
create or replace function public.beagu_arcade_award_v1(
  p_member_id uuid default null,
  p_visitor_id text default null,
  p_arcade_session uuid default null,
  p_game text default null,
  p_score integer default null
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_member uuid;
  v_per_ball integer;
  v_row public.arcade_game_scores%rowtype;
  v_balls integer;
  v_award jsonb;
  v_awarded boolean;
begin
  v_member := beagu_private.member_for_point_identity_v1(p_member_id, p_visitor_id);
  if v_member is null then
    return jsonb_build_object('ok', false, 'error', 'MEMBER_NOT_FOUND');
  end if;
  if p_arcade_session is null or p_game is null or p_game not in ('volleyball_25', 'teacher_run_retirement') then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ROUND');
  end if;

  select * into v_row from public.arcade_game_scores s
   where s.session_id = p_arcade_session and s.game = p_game
   limit 1;
  if not found or p_score is null or v_row.score <> p_score then
    return jsonb_build_object('ok', false, 'error', 'INVALID_ROUND');
  end if;

  v_per_ball := coalesce(beagu_private.point_policy_int_v1('arcade_points_per_ball'), 5000);
  if v_per_ball <= 0 then v_per_ball := 5000; end if;
  v_balls := floor(v_row.score::numeric / v_per_ball)::integer;
  if v_balls <= 0 then
    return jsonb_build_object('ok', true, 'awarded', false, 'outcome', 'below_threshold', 'delta', 0, 'balls', 0,
      'score', v_row.score, 'total_points', beagu_private.point_total_v1(v_member),
      'earned_points', beagu_private.point_earned_v1(v_member),
      'level', beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(v_member)));
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_member::text, 2614));
  -- 한 번에 최대 1000개까지만 한 원장 행으로 (CHECK points <= 1000). 그 이상은 1000개씩 나눠 적립.
  v_award := beagu_private.point_award_v1(
    v_member, 'ARCADE_PLAY', least(v_balls, 1000), 'game',
    'arcade:' || v_member::text || ':' || p_arcade_session::text,
    null, case when p_game = 'volleyball_25' then '선생님배구 게임 적립' else '험난한 교직생활 게임 적립' end, 'system'
  );
  v_awarded := coalesce((v_award->>'awarded')::boolean, false);
  if v_awarded and v_balls > 1000 then
    declare v_chunk integer := 1001; v_left integer := v_balls - 1000;
    begin
      while v_left > 0 loop
        v_award := beagu_private.point_award_v1(
          v_member, 'ARCADE_PLAY', least(v_left, 1000), 'game',
          'arcade:' || v_member::text || ':' || p_arcade_session::text || ':' || v_chunk::text,
          null, '플레이 게임 적립', 'system'
        );
        v_left := v_left - least(v_left, 1000);
        v_chunk := v_chunk + 1;
      end loop;
    end;
  end if;
  return jsonb_build_object(
    'ok', true, 'awarded', v_awarded, 'outcome', coalesce(v_award->>'outcome', 'unknown'),
    'delta', case when v_awarded then v_balls else 0 end, 'balls', v_balls, 'score', v_row.score,
    'total_points', coalesce((v_award->>'total_points')::int, beagu_private.point_total_v1(v_member)),
    'earned_points', coalesce((v_award->>'earned_points')::int, beagu_private.point_earned_v1(v_member)),
    'level', coalesce((v_award->>'level')::int, beagu_private.point_level_from_total_v1(beagu_private.point_earned_v1(v_member)))
  );
end $$;

revoke all on function public.beagu_arcade_award_v1(uuid, text, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.beagu_arcade_award_v1(uuid, text, uuid, text, integer) to service_role;

comment on function public.beagu_arcade_award_v1(uuid, text, uuid, text, integer) is
  'v2.02.28 플레이 게임 종료 점수(서버 검증 저장분)로 floor(score/5000) 배구공 적립. 같은 경기 1회 멱등.';

-- 2026-12-26 끝: 플레이 게임 배구공 적립 v1 (미적용 후보)
