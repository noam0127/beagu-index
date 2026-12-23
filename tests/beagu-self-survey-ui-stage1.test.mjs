import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  STAGE1_QUESTIONS,
  STAGE2_QUESTIONS,
  STAGE3_QUESTIONS,
  STAGE4_QUESTIONS,
  STAGE_DEFS,
  isQuestionAnswered,
  computeEarnedPoints,
  getQuestionSpec,
} from "../js/beagu-self-survey-v1.js";
import { SURVEY_CATALOG } from "../js/beagu-survey-catalog-v1.js";
import { SURVEY_STAGES } from "../supabase/functions/beagu-survey-api/core.mjs";

test("Stage 1 카드형 UI 카탈로그가 Q01~Q13 단일 선택 스키마와 일치한다", () => {
  assert.deepEqual(STAGE1_QUESTIONS, SURVEY_STAGES[0].questions);
  for (const q of STAGE1_QUESTIONS) {
    assert.ok(SURVEY_CATALOG[q], `${q} 존재`);
    assert.equal(SURVEY_CATALOG[q].kind, "choice");
    assert.ok(SURVEY_CATALOG[q].options.length >= 2);
  }
});

test("survey.html에 자체 설문 Stage 1 컨테이너·스크립트·금지어 미노출이 반영되었다", () => {
  const html = fs.readFileSync("survey.html", "utf8");
  const js = fs.readFileSync("js/beagu-self-survey-v1.js", "utf8");
  assert.match(html, /id="beaguSelfSurveyStart"/);
  assert.match(html, /id="beagu-self-survey-app"/);
  assert.match(html, /beagu-self-survey-v1\.css/);
  assert.match(html, /beagu-self-survey-v1\.js/);
  assert.doesNotMatch(js, /명주초|유천초/);
});

test("Stage 2~4 문항 정의·time/multi/grid/Q51 검증·누적 포인트(100→200pt)가 정확하다", () => {
  assert.deepEqual(STAGE2_QUESTIONS, SURVEY_STAGES[1].questions);
  assert.deepEqual(STAGE3_QUESTIONS, SURVEY_STAGES[2].questions);
  assert.deepEqual(STAGE4_QUESTIONS, SURVEY_STAGES[3].questions);
  assert.equal(STAGE_DEFS[1].points + STAGE_DEFS[2].points + STAGE_DEFS[3].points + STAGE_DEFS[4].points, 200);

  // time (Q19)
  assert.equal(isQuestionAnswered("Q19", ""), false);
  assert.equal(isQuestionAnswered("Q19", "08:30"), true);

  // multi (Q26)
  assert.equal(isQuestionAnswered("Q26", []), false);
  assert.equal(isQuestionAnswered("Q26", [SURVEY_CATALOG.Q26.options[0]]), true);

  // grid (Q22)
  const q22 = getQuestionSpec("Q22");
  const partialGrid = { [q22.rows[0]]: q22.columns[0] };
  assert.equal(isQuestionAnswered("Q22", partialGrid), false);
  const fullGrid = Object.fromEntries(q22.rows.map((r) => [r, q22.columns[0]]));
  assert.equal(isQuestionAnswered("Q22", fullGrid), true);

  // Q51 (선택 자유서술)
  assert.equal(isQuestionAnswered("Q51", ""), true);

  // 누적 포인트
  assert.equal(computeEarnedPoints([1]), 100);
  assert.equal(computeEarnedPoints([1, 2]), 130);
  assert.equal(computeEarnedPoints([1, 2, 3]), 165);
  assert.equal(computeEarnedPoints([1, 2, 3, 4]), 200);
});
