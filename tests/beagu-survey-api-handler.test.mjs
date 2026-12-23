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

test("설문 액션 판별", () => {
  assert.deepEqual(SURVEY_ACTIONS, ["start", "resume_session", "set_school", "save_answer", "submit_stage"]);
  assert.equal(isSurveyAction("start"), true);
  assert.equal(isSurveyAction("submit_stage"), true);
  assert.equal(isSurveyAction("drop_table"), false);
});

test("start · resume_session · set_school · save_answer 흐름", async () => {
  const calls = [];
  const handler = createSurveyHandler({
    hash: fakeHash,
    admin: {
      rpc: async (fn, params) => {
        calls.push({ fn, params });
        if (fn === "beagu_survey_start_v1") {
          return { data: { session_id: "s1", current_stage: 1, highest_completed_stage: 0 }, error: null };
        }
        if (fn === "beagu_survey_resume_v1") {
          return { data: { session_id: "s1", current_stage: 2, highest_completed_stage: 1, school_id: "B100001", answers: { Q01: "1" }, completed_stages: [1] }, error: null };
        }
        if (fn === "beagu_survey_set_school_v1") {
          return { data: { ok: true }, error: null };
        }
        if (fn === "beagu_survey_save_answer_v1") {
          return { data: { ok: true }, error: null };
        }
        return { data: null, error: null };
      },
    },
  });

  const s = await handler({ action: "start", invite_code: "ab34cd78" }, { sessionToken: tok });
  assert.equal(s.status, 200);
  assert.equal(s.body.session_id, "s1");

  const r = await handler({ action: "resume_session" }, { sessionToken: tok });
  assert.equal(r.status, 200);
  assert.equal(r.body.current_stage, 2);

  const badSchool = await handler({ action: "set_school", school_id: "bad" }, { sessionToken: tok });
  assert.equal(badSchool.status, 400);

  const okSchool = await handler({ action: "set_school", school_id: "b100001" }, { sessionToken: tok });
  assert.equal(okSchool.status, 200);
  assert.equal(okSchool.body.school_id, "B100001");

  const sv = await handler({ action: "save_answer", question_key: "Q51", value: "자유서술 테스트" }, { sessionToken: tok });
  assert.equal(sv.status, 200);
});

test("submit_stage: 1스테이지 미완성 시 400 STAGE_INCOMPLETE, 완성 시 200 +100pt", async () => {
  const handler = createSurveyHandler({
    hash: fakeHash,
    admin: {
      rpc: async () => ({
        data: { awarded_points: 100, total_points: 100, level: 1, participation_code: "ABCD234567" },
        error: null,
      }),
    },
  });

  const incomplete = await handler({ action: "submit_stage", stage: 1, school_id: "B100001", answers: { Q01: "1" } }, { sessionToken: tok });
  assert.equal(incomplete.status, 400);
  assert.equal(incomplete.body.error, "STAGE_INCOMPLETE");

  const completeAnswers = {};
  for (const q of SURVEY_STAGES[0].questions) {
    completeAnswers[q] = catalog[q].options[0];
  }
  const ok = await handler({ action: "submit_stage", stage: 1, school_id: "B100001", answers: completeAnswers }, { sessionToken: tok });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.awarded_points, 100);
  assert.equal(ok.body.level, 1);
  assert.equal(ok.body.next_stage, 2);
});
