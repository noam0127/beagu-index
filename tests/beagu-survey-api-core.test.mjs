import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../supabase/functions/_shared/questionnaire-2026.mjs";
import {
  SURVEY_STAGES,
  validateQuestionAnswer,
  validateStagePayload,
  computeSurveyProgress,
} from "../supabase/functions/beagu-survey-api/core.mjs";

test("1스테이지(학교 + Q01~Q13) 필수 검증: 누락 시 거부, 모두 채우면 100pt 통과", () => {
  const stage1Answers = {};
  for (const q of SURVEY_STAGES[0].questions) {
    stage1Answers[q] = catalog[q].options[0];
  }
  assert.equal(validateStagePayload(1, stage1Answers, "").error, "SCHOOL_REQUIRED_IN_STAGE_1");
  const missing = { ...stage1Answers };
  delete missing.Q13;
  const missRes = validateStagePayload(1, missing, "7021083");
  assert.equal(missRes.ok, false);
  assert.equal(missRes.question, "Q13");

  const okRes = validateStagePayload(1, stage1Answers, "7021083");
  assert.equal(okRes.ok, true);
  assert.equal(okRes.points, 100);
});

test("2스테이지(time·grid·multi) 및 4스테이지 Q51 선택 자유서술 검증", () => {
  assert.equal(validateQuestionAnswer("Q19", "08:30").ok, true);
  assert.equal(validateQuestionAnswer("Q19", "25:99").ok, false);
  assert.equal(validateQuestionAnswer("Q26", ["교과서 구입", "정보공시"]).ok, true);
  assert.equal(validateQuestionAnswer("Q26", []).ok, false);

  const stage4Answers = {};
  for (const q of SURVEY_STAGES[3].questions) {
    if (q === "Q51") continue;
    const spec = catalog[q];
    if (spec.kind === "choice") stage4Answers[q] = spec.options[0];
    else if (spec.kind === "multi") stage4Answers[q] = [spec.options[0]];
    else if (spec.kind === "grid") {
      stage4Answers[q] = Object.fromEntries(spec.rows.map((r) => [r, spec.columns[0]]));
    }
  }
  const withoutQ51 = validateStagePayload(4, stage4Answers, "7021083");
  assert.equal(withoutQ51.ok, true);
  assert.equal(withoutQ51.points, 35);
  assert.equal("Q51" in withoutQ51.answers, false);

  const withQ51 = validateStagePayload(4, { ...stage4Answers, Q51: "  비공개 자유서술 의견  " }, "7021083");
  assert.equal(withQ51.ok, true);
  assert.equal(withQ51.answers.Q51, "비공개 자유서술 의견");
});

test("진행률·포인트 합산: 1스테이지 완료 시 100pt, 다음 스테이지 2 반환", () => {
  const saved = { Q01: "전혀 그렇지 않다", Q02: "그렇지 않다" };
  const prog = computeSurveyProgress(saved, [1]);
  assert.equal(prog.totalPoints, 100);
  assert.equal(prog.nextStage, 2);
  assert.equal(prog.stages[0].answered, 2);
  assert.equal(prog.stages[0].completed, true);
});
