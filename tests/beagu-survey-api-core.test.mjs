import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../supabase/functions/_shared/questionnaire-2026.mjs";
import {
  SURVEY_STAGES,
  SUBJECTIVE_TIERS,
  SUBJECTIVE_MAX_POINTS,
  stageOfQuestion,
  scoreSubjectiveAnswer,
  validateQuestionAnswer,
  validateStagePayload,
  computeSurveyProgress,
} from "../supabase/functions/beagu-survey-api/core.mjs";

const BASIC_TEXT = "우리 학교는 전체적으로 분위기가 편안하고 서로 배려하는 문화가 있어서 근무하기 좋습니다.";
const FAITHFUL_TEXT =
  "우리 학교는 선생님들 사이의 분위기가 화목하고 서로 배려하는 문화가 잘 갖춰져 있습니다. 관리자인 교장 선생님과 교감 선생님도 업무와 복무에 대해 자율성을 존중해 주셔서 부담이 적습니다. 다만 학부모 민원이 생겼을 때 담임교사가 혼자 대응해야 하는 경우가 있어 조금 아쉽습니다. 그래도 동료 선생님들과 함께 업무를 나누며 서로 도움을 주고 있어 전반적으로 근무하기 좋은 학교입니다.";
const DEEP_TEXT =
  "우리 학교는 선생님들 사이의 분위기가 화목하고 서로 배려하는 문화가 잘 갖춰져 있습니다. 관리자인 교장 선생님과 교감 선생님도 업무와 복무에 대해 자율성을 존중해 주셔서 부담이 적습니다. 예를 들어 연가를 사용할 때도 이유를 길게 설명하지 않아도 되고, 방학 중 당번도 희망자 중심으로 운영됩니다. 다만 학부모 민원이 생겼을 때는 담임교사가 혼자 대응해야 하는 경우가 있어 조금 아쉽습니다. 그래도 동료 선생님들과 함께 학년 업무를 나누며 서로 도움을 주고 있어 전반적으로 근무하기 좋은 학교입니다. 새로 전입 오시는 선생님께는 첫 학기에 학년 선생님들과 자주 이야기를 나누고, 어려운 일이 있을 때 부장 선생님께 먼저 상의하라고 조언해 주고 싶습니다. 시설 면에서도 교사 휴게실과 학년 연구실이 잘 갖춰져 있어 잠시 쉬기에 편리하고, 주차 공간도 크게 부족하지 않습니다. 이런 환경 덕분에 힘든 날에도 동료들과 이야기를 나누며 다시 힘을 낼 수 있습니다.";

test("5스테이지 구조: 4스테이지는 Q38~Q50(13), 5스테이지는 주관식 Q51로 완전히 분리된다", () => {
  assert.equal(SURVEY_STAGES.length, 5);
  assert.deepEqual(SURVEY_STAGES[3].questions, [
    "Q38","Q39","Q40","Q41","Q42","Q43","Q44","Q45","Q46","Q47","Q48","Q49","Q50",
  ]);
  assert.equal(SURVEY_STAGES[3].questions.includes("Q51"), false);
  assert.deepEqual(SURVEY_STAGES[4].questions, ["Q51"]);
  assert.equal(SURVEY_STAGES[4].points_mode, "subjective");
  assert.equal(SURVEY_STAGES[4].points, SUBJECTIVE_MAX_POINTS);
  assert.equal(stageOfQuestion("Q50"), 4);
  assert.equal(stageOfQuestion("Q51"), 5);
  const fixed = SURVEY_STAGES.slice(0, 4).reduce((acc, s) => acc + s.points, 0);
  assert.equal(fixed, 200);
  assert.equal(catalog.Q51, undefined);
});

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
  assert.deepEqual(missRes.missing, ["Q13"]);

  const okRes = validateStagePayload(1, stage1Answers, "7021083");
  assert.equal(okRes.ok, true);
  assert.equal(okRes.points, 100);
  assert.equal(okRes.max_points, 100);
});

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

test("2~4스테이지 검증과 4스테이지(객관식 Q38~Q50)는 Q51 없이 35pt로 완료된다", () => {
  assert.equal(validateQuestionAnswer("Q19", "08:30").ok, true);
  assert.equal(validateQuestionAnswer("Q19", "25:99").ok, false);
  assert.equal(validateQuestionAnswer("Q26", ["교과서 구입", "정보공시"]).ok, true);
  assert.equal(validateQuestionAnswer("Q26", []).ok, false);

  for (const stageNum of [2, 3, 4]) {
    const res = validateStagePayload(stageNum, completeObjectiveStage(stageNum), "7021083");
    assert.equal(res.ok, true, `${stageNum}스테이지 통과`);
    assert.equal(res.points, SURVEY_STAGES[stageNum - 1].points);
  }
  const stage4WithQ51 = validateStagePayload(
    4,
    { ...completeObjectiveStage(4), Q51: "4스테이지에 섞여 들어온 주관식" },
    "7021083",
  );
  assert.equal(stage4WithQ51.ok, true);
  assert.equal("Q51" in stage4WithQ51.answers, false);
});

test("Stage 5 주관식 차등 점수: 무효 0 / 기본 +30 / 충실 +70 / 심층 +120", () => {
  assert.equal(SUBJECTIVE_TIERS.map((t) => t.points).join(","), "0,30,70,120");

  // 1) 무효·성의 없음 → 0pt
  for (const bad of [
    "",
    "너무 좋아요",
    "ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ",
    "ㅁㄴㅇㄹㅁㄴㅇㄹㅁㄴㅇㄹㅁㄴㅇㄹㅁㄴㅇㄹ",
    "123456789012345678901234567890",
    "가나다라마바사아자차카타파하가나다라마바사아자차카타파하",
    "우리 학교는 분위기가 좋고 선생님들이 친절합니다. 우리 학교는 분위기가 좋고 선생님들이 친절합니다.",
    "학교 교직문화에 관해 자유롭게 남기고 싶은 이야기가 있으신가요?",
  ]) {
    const s = scoreSubjectiveAnswer(bad);
    assert.equal(s.points, 0, `0pt: ${bad.slice(0, 20)}`);
    assert.equal(s.tierKey, "invalid");
  }
  // 20~29자 의미 있는 문장은 무효는 아니지만 기본 참여 미달로 0pt
  const below = scoreSubjectiveAnswer("우리 학교는 분위기가 좋고 선생님들이 친절합니다");
  assert.equal(below.chars, 21);
  assert.equal(below.points, 0);
  assert.equal(below.reason, "BELOW_BASIC");

  // 2) 기본 참여 +30pt (30자 이상 의미 있는 문장)
  const basic = scoreSubjectiveAnswer(BASIC_TEXT);
  assert.equal(basic.tierKey, "basic");
  assert.equal(basic.points, 30);
  assert.ok(basic.chars >= 30 && basic.chars < 100);

  // 3) 충실 서술 +70pt (100자 이상 + 구체적 맥락)
  const faithful = scoreSubjectiveAnswer(FAITHFUL_TEXT);
  assert.equal(faithful.tierKey, "faithful");
  assert.equal(faithful.points, 70);
  assert.ok(faithful.chars >= 100 && faithful.chars < 250);
  assert.ok(faithful.categories.length >= 2);
  assert.ok(faithful.next.charsNeeded > 0);

  // 4) 심층·고품질 +120pt (250자 이상 + 맥락 3범주 + 질 지표 2범주)
  const deep = scoreSubjectiveAnswer(DEEP_TEXT);
  assert.equal(deep.tierKey, "deep");
  assert.equal(deep.points, 120);
  assert.ok(deep.chars >= 250);
  assert.ok(deep.categories.length >= 3);
  assert.ok(deep.qualityMarkers >= 2);
  assert.equal(deep.next, null);

  // 길이만 길고 맥락·질이 부족하면 상위 등급을 주지 않는다
  const longButVague = scoreSubjectiveAnswer(
    "오늘 하루도 무사히 지나갔습니다. 아침에 일어나서 커피를 마셨습니다. 점심에는 간단하게 샐러드를 먹었습니다. 저녁에는 산책을 하면서 음악을 들었습니다. 주말에는 집에서 책을 읽고 영화를 보았습니다. 날씨가 추워져서 따뜻한 옷을 꺼내 입었습니다. 이런 평범한 일상이 반복되는 하루였습니다. 내일은 조금 더 일찍 일어나 보려고 합니다. 창밖으로 보이는 풍경이 참 조용했습니다. 주변 사람들과 짧게 인사를 나누었습니다. 오랜만에 연락이 온 친구와 통화를 했습니다. 하루를 마무리하며 내일 계획을 적어 보았습니다.",
  );
  assert.ok(longButVague.chars >= 100);
  assert.equal(longButVague.tierKey, "basic");
  assert.equal(longButVague.points, 30);
});

test("Stage 5 페이로드 검증: 빈 응답 0pt, 점수는 서버가 글에서 계산하며 길이 상한이 있다", () => {
  assert.equal(validateQuestionAnswer("Q51", null).ok, true);
  assert.equal(validateQuestionAnswer("Q51", 123).ok, false);
  assert.equal(validateQuestionAnswer("Q51", "가".repeat(2001)).ok, false);

  const empty = validateStagePayload(5, {}, "7021083");
  assert.equal(empty.ok, true);
  assert.equal(empty.points, 0);
  assert.equal(empty.max_points, 120);
  assert.deepEqual(empty.answers, {});

  const basic = validateStagePayload(5, { Q51: `  ${BASIC_TEXT}  ` }, "7021083");
  assert.equal(basic.ok, true);
  assert.equal(basic.points, 30);
  assert.equal(basic.answers.Q51, BASIC_TEXT);
  assert.equal(basic.subjective.tierKey, "basic");

  assert.equal(validateStagePayload(5, { Q51: FAITHFUL_TEXT }, "7021083").points, 70);
  assert.equal(validateStagePayload(5, { Q51: DEEP_TEXT }, "7021083").points, 120);
  assert.equal(validateStagePayload(5, { Q51: "ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ" }, "7021083").points, 0);
});

test("진행률·포인트 합산: 1스테이지 100pt, 4스테이지까지 200pt, 5스테이지는 실제 적립 포인트로 합산", () => {
  const saved = { Q01: "전혀 그렇지 않다", Q02: "그렇지 않다", Q51: FAITHFUL_TEXT };
  const prog = computeSurveyProgress(saved, [1], {});
  assert.equal(prog.totalPoints, 100);
  assert.equal(prog.nextStage, 2);
  assert.equal(prog.stages[0].answered, 2);
  assert.equal(prog.stages[0].completed, true);

  const after4 = computeSurveyProgress(saved, [1, 2, 3, 4], {});
  assert.equal(after4.totalPoints, 200);
  assert.equal(after4.nextStage, 5);

  const after5 = computeSurveyProgress(saved, [1, 2, 3, 4, 5], { 5: 70 });
  assert.equal(after5.totalPoints, 270);
  assert.equal(after5.nextStage, null);
  assert.equal(after5.stages[4].awarded_points, 70);
  assert.equal(after5.stages[4].answered, 1);
});
