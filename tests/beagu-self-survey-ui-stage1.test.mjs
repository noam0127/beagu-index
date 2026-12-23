import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { STAGE1_QUESTIONS } from "../js/beagu-self-survey-v1.js";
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
