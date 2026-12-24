import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../supabase/functions/_shared/questionnaire-2026.mjs";
import { SURVEY_STAGES } from "../supabase/functions/beagu-survey-api/core.mjs";

import {
  SURVEY_ACTIONS,
  isSurveyAction,
  createSurveyHandler,
} from "../supabase/functions/beagu-survey-api/handler.mjs";

const fakeHash = async (s) => `h_${s}`;
const tok = "a".repeat(64);

const FAITHFUL_TEXT =
  "우리 학교는 선생님들 사이의 분위기가 화목하고 서로 배려하는 문화가 잘 갖춰져 있습니다. 관리자인 교장 선생님과 교감 선생님도 업무와 복무에 대해 자율성을 존중해 주셔서 부담이 적습니다. 다만 학부모 민원이 생겼을 때 담임교사가 혼자 대응해야 하는 경우가 있어 조금 아쉽습니다. 그래도 동료 선생님들과 함께 업무를 나누며 서로 도움을 주고 있어 전반적으로 근무하기 좋은 학교입니다.";

function completeObjectiveStage(stageNum) {
  const stage = SURVEY_STAGES.find((s) => s.stage === stageNum);
  const answers = {};
  for (const q of stage.questions) {
    const spec = catalog[q];
    if (spec.kind === "choice") answers[q] = spec.options[0];
    else if (spec.kind === "time") answers[q] = "08:30";
    else if (spec.kind === "multi") answers[q] = [spec.options[0]];
    else if (spec.kind === "grid") answers[q] = Object.fromEntries(spec.rows.map((r) => [r, spec.columns[0]]));
  }
  return answers;
}

function dbState(extra = {}) {
  return {
    ok: true,
    session: {
      session_id: "s1",
      status: "in_progress",
      current_stage: 1,
      highest_stage_completed: 0,
      school_id: null,
      member_id: "m-1",
      personal_code: "ABCD234567",
      answers: {},
      stage_completions: [],
      ...(extra.session || {}),
    },
    points: { total: 0, level: 0, ...(extra.points || {}) },
    ...(extra.top || {}),
  };
}

test("설문 액션 판별", () => {
  assert.deepEqual(SURVEY_ACTIONS, ["start", "resume_session", "set_school", "save_answer", "submit_stage"]);
  assert.equal(isSurveyAction("start"), true);
  assert.equal(isSurveyAction("submit_stage"), true);
  assert.equal(isSurveyAction("drop_table"), false);
});

test("start · resume_session · set_school · save_answer 흐름 (DB 상태 JSON 언래핑)", async () => {
  const calls = [];
  const handler = createSurveyHandler({
    hash: fakeHash,
    admin: {
      rpc: async (fn, params) => {
        calls.push({ fn, params });
        if (fn === "beagu_survey_start_v1") {
          return { data: dbState(), error: null };
        }
        if (fn === "beagu_survey_state_v1") {
          return {
            data: dbState({
              session: {
                current_stage: 2,
                highest_stage_completed: 1,
                school_id: "B100001",
                answers: { Q01: "보통이다" },
                stage_completions: [{ stage: 1, points_awarded: 100 }],
              },
              points: { total: 100, level: 1 },
            }),
            error: null,
          };
        }
        if (fn === "beagu_survey_set_school_v1") {
          return { data: dbState(), error: null };
        }
        if (fn === "beagu_survey_save_answer_v1") {
          return { data: { ok: true, saved: true }, error: null };
        }
        return { data: null, error: null };
      },
    },
  });

  const s = await handler({ action: "start", invite_code: "ab34cd78" }, { sessionToken: tok });
  assert.equal(s.status, 200);
  assert.equal(s.body.session_id, "s1");
  assert.equal(s.body.stages.length, 5);
  const startCall = calls.find((c) => c.fn === "beagu_survey_start_v1");
  assert.equal(startCall.params.p_invite_code, "AB34CD78");
  assert.equal(startCall.params.p_level_token_hash, null);

  const r = await handler({ action: "resume_session" }, { sessionToken: tok });
  assert.equal(r.status, 200);
  assert.equal(r.body.current_stage, 2);
  assert.deepEqual(r.body.completed_stages, [1]);
  assert.equal(r.body.progress.totalPoints, 100);

  const badSchool = await handler({ action: "set_school", school_id: "bad" }, { sessionToken: tok });
  assert.equal(badSchool.status, 400);

  const okSchool = await handler({ action: "set_school", school_id: "b100001" }, { sessionToken: tok });
  assert.equal(okSchool.status, 200);
  assert.equal(okSchool.body.school_id, "B100001");

  const sv = await handler({ action: "save_answer", question_key: "Q51", value: FAITHFUL_TEXT }, { sessionToken: tok });
  assert.equal(sv.status, 200);
  assert.equal(sv.body.subjective.points, 70);
  const saveCall = calls.filter((c) => c.fn === "beagu_survey_save_answer_v1").at(-1);
  assert.equal(saveCall.params.p_question_id, "Q51");
  assert.equal(saveCall.params.p_answer, FAITHFUL_TEXT);

  const bad = await handler({ action: "save_answer", question_key: "Q51", value: "가".repeat(2001) }, { sessionToken: tok });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.reason, "Q51_TOO_LONG");
});

test("submit_stage: 1스테이지 미완성 시 400 STAGE_INCOMPLETE, 완성 시 200 +100pt(다음 2스테이지)", async () => {
  const handler = createSurveyHandler({
    hash: fakeHash,
    admin: {
      rpc: async (fn, params) => {
        if (fn === "beagu_survey_submit_stage_v1") {
          return {
            data: dbState({
              session: {
                highest_stage_completed: 1,
                current_stage: 2,
                stage_completions: [{ stage: 1, points_awarded: 100 }],
              },
              points: { total: 100, level: 1 },
              top: { completed_stage: 1, next_stage: 2, awarded_points: 100, award_outcome: "awarded", level_up: true },
            }),
            error: null,
          };
        }
        return { data: { ok: true }, error: null };
      },
    },
  });

  const incomplete = await handler({ action: "submit_stage", stage: 1, school_id: "B100001", answers: { Q01: "1" } }, { sessionToken: tok });
  assert.equal(incomplete.status, 400);
  assert.equal(incomplete.body.error, "STAGE_INCOMPLETE");
  assert.ok(incomplete.body.missing.includes("Q13"));

  const noSchool = await handler({ action: "submit_stage", stage: 1, answers: completeObjectiveStage(1) }, { sessionToken: tok });
  assert.equal(noSchool.status, 400);
  assert.equal(noSchool.body.error, "SCHOOL_REQUIRED_IN_STAGE_1");

  const ok = await handler(
    { action: "submit_stage", stage: 1, school_id: "B100001", answers: completeObjectiveStage(1) },
    { sessionToken: tok },
  );
  assert.equal(ok.status, 200);
  assert.equal(ok.body.awarded_points, 100);
  assert.equal(ok.body.level, 1);
  assert.equal(ok.body.next_stage, 2);
  assert.equal(ok.body.participation_code, "ABCD234567");
});

test("submit_stage: 4스테이지 완료 시 next_stage=5, 5스테이지 주관식은 서버 계산 점수로 적립된다", async () => {
  let savedQ51 = null;
  const handler = createSurveyHandler({
    hash: fakeHash,
    admin: {
      rpc: async (fn, params) => {
        if (fn === "beagu_survey_save_answer_v1") {
          if (params.p_question_id === "Q51") savedQ51 = params.p_answer;
          return { data: { ok: true, saved: true }, error: null };
        }
        if (fn === "beagu_survey_submit_stage_v1") {
          if (params.p_stage === 4) {
            return {
              data: dbState({
                session: {
                  highest_stage_completed: 4,
                  current_stage: 5,
                  stage_completions: [{ stage: 1, points_awarded: 100 }, { stage: 2, points_awarded: 30 }, { stage: 3, points_awarded: 35 }, { stage: 4, points_awarded: 35 }],
                },
                points: { total: 200, level: 2 },
                top: { completed_stage: 4, next_stage: 5, awarded_points: 35, award_outcome: "awarded", level_up: true },
              }),
              error: null,
            };
          }
          return {
            data: dbState({
              session: {
                status: "completed",
                highest_stage_completed: 5,
                current_stage: 5,
                stage_completions: [...[{ stage: 1, points_awarded: 100 }, { stage: 2, points_awarded: 30 }, { stage: 3, points_awarded: 35 }, { stage: 4, points_awarded: 35 }], { stage: 5, points_awarded: 70 }],
              },
              points: { total: 270, level: 2 },
              top: { completed_stage: 5, next_stage: null, awarded_points: 70, award_outcome: "awarded", level_up: false },
            }),
            error: null,
          };
        }
        return { data: { ok: true }, error: null };
      },
    },
  });

  const stage4 = await handler(
    { action: "submit_stage", stage: 4, answers: completeObjectiveStage(4) },
    { sessionToken: tok },
  );
  assert.equal(stage4.status, 200);
  assert.equal(stage4.body.next_stage, 5);
  assert.equal(stage4.body.awarded_points, 35);

  const stage5 = await handler(
    { action: "submit_stage", stage: 5, answers: { Q51: FAITHFUL_TEXT } },
    { sessionToken: tok },
  );
  assert.equal(stage5.status, 200);
  assert.equal(stage5.body.awarded_points, 70);
  assert.equal(stage5.body.total_points, 270);
  assert.equal(stage5.body.next_stage, null);
  assert.equal(stage5.body.subjective.points, 70);
  assert.equal(savedQ51, FAITHFUL_TEXT);

  const invalidStage = await handler({ action: "submit_stage", stage: 6, answers: {} }, { sessionToken: tok });
  assert.equal(invalidStage.status, 400);
  assert.equal(invalidStage.body.error, "INVALID_STAGE");
});
