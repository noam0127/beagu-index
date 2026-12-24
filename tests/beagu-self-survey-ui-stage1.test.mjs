import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  STAGE1_QUESTIONS,
  STAGE2_QUESTIONS,
  STAGE3_QUESTIONS,
  STAGE4_QUESTIONS,
  STAGE5_QUESTIONS,
  STAGE_DEFS,
  LAST_STAGE,
  isQuestionAnswered,
  computeEarnedPoints,
  getQuestionSpec,
  scoreSubjectiveAnswer,
  buildSubjectiveFeedback,
  SUBJECTIVE_TIERS,
} from "../js/beagu-self-survey-v1.js";
import { SURVEY_CATALOG } from "../js/beagu-survey-catalog-v1.js";
import { SURVEY_STAGES } from "../supabase/functions/beagu-survey-api/core.mjs";

const BASIC_TEXT = "우리 학교는 전체적으로 분위기가 편안하고 서로 배려하는 문화가 있어서 근무하기 좋습니다.";
const FAITHFUL_TEXT =
  "우리 학교는 선생님들 사이의 분위기가 화목하고 서로 배려하는 문화가 잘 갖춰져 있습니다. 관리자인 교장 선생님과 교감 선생님도 업무와 복무에 대해 자율성을 존중해 주셔서 부담이 적습니다. 다만 학부모 민원이 생겼을 때 담임교사가 혼자 대응해야 하는 경우가 있어 조금 아쉽습니다. 그래도 동료 선생님들과 함께 업무를 나누며 서로 도움을 주고 있어 전반적으로 근무하기 좋은 학교입니다.";

test("Stage 1 카드형 UI 카탈로그가 Q01~Q13 단일 선택 스키마와 일치한다", () => {
  assert.deepEqual(STAGE1_QUESTIONS, SURVEY_STAGES[0].questions);
  for (const q of STAGE1_QUESTIONS) {
    assert.ok(SURVEY_CATALOG[q], `${q} 존재`);
    assert.equal(SURVEY_CATALOG[q].kind, "choice");
    assert.ok(SURVEY_CATALOG[q].options.length >= 2);
  }
});

test("survey.html·js가 5스테이지 자체 설문과 Stage 5 주관식 고포인트 안내를 담고 있으며 금지 학교명은 없다", () => {
  const html = fs.readFileSync("survey.html", "utf8");
  const js = fs.readFileSync("js/beagu-self-survey-v1.js", "utf8");
  const css = fs.readFileSync("styles/beagu-self-survey-v1.css", "utf8");
  assert.match(html, /id="beaguSelfSurveyStart"/);
  assert.match(html, /id="beagu-self-survey-app"/);
  assert.match(html, /beagu-self-survey-v1\.css\?v=20261224-stage5-r4/);
  assert.match(html, /beagu-self-survey-v1\.js\?v=20261224-stage5-r4/);
  assert.match(html, /5스테이지/);
  assert.match(html, /설문 시작/);
  assert.match(html, /포인트·단계 안내 보기/);
  assert.match(html, /기존 구글 폼 \(포인트 미적립\)/);
  assert.match(html, /5스테이지 「현장의 목소리」 주관식/);
  assert.match(html, /0 \/ \+30 \/ \+70 \/ \+120pt/);
  assert.doesNotMatch(html, /명주초|유천초/);
  assert.doesNotMatch(js, /명주초|유천초/);
  assert.match(js, /X-Beagu-Survey-Token/);
  assert.match(js, /bss-subjective-feedback/);
  assert.match(js, /조금만 더 구체적으로 적어 주시면 \+70pt \/ \+120pt/);
  assert.match(css, /\.bss-subjective-feedback/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test("Stage 2~5 문항 정의: Q51이 Stage 5로 분리되고 time/multi/grid/주관식 검증이 정확하다", () => {
  assert.deepEqual(STAGE2_QUESTIONS, SURVEY_STAGES[1].questions);
  assert.deepEqual(STAGE3_QUESTIONS, SURVEY_STAGES[2].questions);
  assert.deepEqual(STAGE4_QUESTIONS, SURVEY_STAGES[3].questions);
  assert.deepEqual(STAGE5_QUESTIONS, SURVEY_STAGES[4].questions);
  assert.equal(STAGE4_QUESTIONS.includes("Q51"), false);
  assert.equal(LAST_STAGE, 5);
  assert.equal(
    STAGE_DEFS[1].points + STAGE_DEFS[2].points + STAGE_DEFS[3].points + STAGE_DEFS[4].points,
    200,
  );
  assert.equal(STAGE_DEFS[4].questions.length, 13);
  assert.equal(STAGE_DEFS[5].pointsMode, "subjective");
  assert.equal(STAGE_DEFS[5].points, 120);
  assert.deepEqual(STAGE_DEFS[5].questions, ["Q51"]);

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

  // Q51 (5스테이지 선택 주관식)
  const q51 = getQuestionSpec("Q51");
  assert.equal(q51.kind, "textarea");
  assert.equal(q51.optional, true);
  assert.equal(SURVEY_CATALOG.Q51.kind, "textarea");
  assert.equal(SURVEY_CATALOG.Q51.optional, true);
  assert.equal(isQuestionAnswered("Q51", ""), true);
  assert.equal(isQuestionAnswered("Q51", undefined), true);

  // 누적 포인트: 1~4스테이지 200pt, 5스테이지는 실제 적립 포인트를 더한다
  assert.equal(computeEarnedPoints([1]), 100);
  assert.equal(computeEarnedPoints([1, 2]), 130);
  assert.equal(computeEarnedPoints([1, 2, 3]), 165);
  assert.equal(computeEarnedPoints([1, 2, 3, 4]), 200);
  assert.equal(computeEarnedPoints([1, 2, 3, 4, 5], { 5: 0 }), 200);
  assert.equal(computeEarnedPoints([1, 2, 3, 4, 5], { 5: 70 }), 270);
  assert.equal(computeEarnedPoints([1, 2, 3, 4, 5], { 5: 120 }), 320);
});

test("Stage 5 실시간 피드백: 글자 수와 예상 등급, 다음 등급까지의 안내를 만든다", () => {
  assert.deepEqual(SUBJECTIVE_TIERS.map((t) => t.points), [0, 30, 70, 120]);

  const empty = buildSubjectiveFeedback("");
  assert.equal(empty.points, 0);
  assert.equal(empty.tierKey, "invalid");
  assert.match(empty.hint, /최대 \+120pt/);

  const short = buildSubjectiveFeedback("너무 좋아요");
  assert.equal(short.points, 0);
  assert.equal(short.reason, "TOO_SHORT");
  assert.match(short.hint, /30자 이상/);

  const spam = buildSubjectiveFeedback("ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ");
  assert.equal(spam.points, 0);
  assert.match(spam.warn, /0pt/);

  const basic = buildSubjectiveFeedback(BASIC_TEXT);
  assert.equal(basic.points, 30);
  assert.equal(basic.tierKey, "basic");
  assert.match(basic.hint, /\+70pt/);
  assert.match(basic.hint, /\+120pt/);

  const faithful = buildSubjectiveFeedback(FAITHFUL_TEXT);
  assert.equal(faithful.points, 70);
  assert.equal(faithful.tierKey, "faithful");
  assert.match(faithful.hint, /\+120pt/);

  assert.equal(scoreSubjectiveAnswer(FAITHFUL_TEXT).points, 70);
});
