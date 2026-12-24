import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  SUBJECTIVE_TIERS,
  SUBJECTIVE_MAX_POINTS,
  scoreSubjectiveAnswer,
  computeStageReward,
  buildPointsSummaryView,
} from "../supabase/functions/_shared/points-system-v1.mjs";

const ROOT = process.cwd();

const BASIC_TEXT = "우리 학교는 전체적으로 분위기가 편안하고 서로 배려하는 문화가 있어서 근무하기 좋습니다.";
const FAITHFUL_TEXT =
  "우리 학교는 선생님들 사이의 분위기가 화목하고 서로 배려하는 문화가 잘 갖춰져 있습니다. 관리자인 교장 선생님과 교감 선생님도 업무와 복무에 대해 자율성을 존중해 주셔서 부담이 적습니다. 다만 학부모 민원이 생겼을 때 담임교사가 혼자 대응해야 하는 경우가 있어 조금 아쉽습니다. 그래도 동료 선생님들과 함께 업무를 나누며 서로 도움을 주고 있어 전반적으로 근무하기 좋은 학교입니다.";
const DEEP_TEXT =
  "우리 학교는 선생님들 사이의 분위기가 화목하고 서로 배려하는 문화가 잘 갖춰져 있습니다. 관리자인 교장 선생님과 교감 선생님도 업무와 복무에 대해 자율성을 존중해 주셔서 부담이 적습니다. 예를 들어 연가를 사용할 때도 이유를 길게 설명하지 않아도 되고, 방학 중 당번도 희망자 중심으로 운영됩니다. 다만 학부모 민원이 생겼을 때는 담임교사가 혼자 대응해야 하는 경우가 있어 조금 아쉽습니다. 그래도 동료 선생님들과 함께 학년 업무를 나누며 서로 도움을 주고 있어 전반적으로 근무하기 좋은 학교입니다. 새로 전입 오시는 선생님께는 첫 학기에 학년 선생님들과 자주 이야기를 나누고, 어려운 일이 있을 때 부장 선생님께 먼저 상의하라고 조언해 주고 싶습니다. 시설 면에서도 교사 휴게실과 학년 연구실이 잘 갖춰져 있어 잠시 쉬기에 편리하고, 주차 공간도 크게 부족하지 않습니다. 이런 환경 덕분에 힘든 날에도 동료들과 이야기를 나누며 다시 힘을 낼 수 있습니다.";

test("Stage 5 차등 포인트 기준표: 무효 0 / 기본 +30 / 충실 +70 / 심층 +120", () => {
  assert.equal(SUBJECTIVE_MAX_POINTS, 120);
  assert.deepEqual(SUBJECTIVE_TIERS.map((t) => [t.key, t.points, t.min_chars]), [
    ["invalid", 0, 0],
    ["basic", 30, 30],
    ["faithful", 70, 100],
    ["deep", 120, 250],
  ]);
});

test("scoreSubjectiveAnswer: 길이·구체성·질에 따라 등급이 갈리고 무성의 응답은 0pt", () => {
  const expected = [
    ["", 0, "invalid"],
    ["너무 좋아요", 0, "invalid"],
    ["우리 학교는 분위기가 좋고 선생님들이 친절합니다", 0, "invalid"],
    [BASIC_TEXT, 30, "basic"],
    [FAITHFUL_TEXT, 70, "faithful"],
    [DEEP_TEXT, 120, "deep"],
    ["ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ", 0, "invalid"],
    ["ㅁㄴㅇㄹㅁㄴㅇㄹㅁㄴㅇㄹㅁㄴㅇㄹㅁㄴㅇㄹ", 0, "invalid"],
    ["123456789012345678901234567890", 0, "invalid"],
    ["가나다라마바사아자차카타파하가나다라마바사아자차카타파하", 0, "invalid"],
    ["우리 학교는 분위기가 좋고 선생님들이 친절합니다. 우리 학교는 분위기가 좋고 선생님들이 친절합니다.", 0, "invalid"],
    ["학교 교직문화에 관해 자유롭게 남기고 싶은 이야기가 있으신가요?", 0, "invalid"],
  ];
  for (const [text, points, tier] of expected) {
    const s = scoreSubjectiveAnswer(text);
    assert.equal(s.points, points, `points: ${text.slice(0, 24)}`);
    assert.equal(s.tierKey, tier, `tier: ${text.slice(0, 24)}`);
  }
  assert.equal(scoreSubjectiveAnswer(FAITHFUL_TEXT).categories.length >= 2, true);
  assert.equal(scoreSubjectiveAnswer(DEEP_TEXT).qualityMarkers >= 2, true);
  assert.equal(scoreSubjectiveAnswer("가".repeat(2001)).reason, "TOO_LONG");
});

test("computeStageReward: 1~4스테이지 고정 포인트(합 200), 5스테이지만 응답에서 차등 계산", () => {
  assert.equal(computeStageReward(1, {}).points, 100);
  assert.equal(computeStageReward(2, {}).points, 30);
  assert.equal(computeStageReward(3, {}).points, 35);
  assert.equal(computeStageReward(4, {}).points, 35);
  assert.equal(
    [1, 2, 3, 4].reduce((acc, s) => acc + computeStageReward(s, {}).points, 0),
    200,
  );
  const basic = computeStageReward(5, { Q51: BASIC_TEXT });
  assert.equal(basic.points, 30);
  assert.equal(basic.points_mode, "subjective");
  assert.equal(basic.max_points, 120);
  assert.equal(basic.tier, "basic");
  assert.equal(computeStageReward(5, { Q51: FAITHFUL_TEXT }).points, 70);
  assert.equal(computeStageReward(5, { Q51: DEEP_TEXT }).points, 120);
  assert.equal(computeStageReward(5, { Q51: "ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ" }).points, 0);
  assert.equal(computeStageReward(5, {}).points, 0);
});

test("buildPointsSummaryView가 Stage 5 주관식 정책(최대 120pt·4등급)을 포함한다", () => {
  const view = buildPointsSummaryView({ total_points: 270, policy: { lv1_threshold: 100, lv2_threshold: 200 } });
  assert.equal(view.level, 2);
  assert.equal(view.subjective.max_points, 120);
  assert.deepEqual(view.subjective.tiers.map((t) => t.points), [0, 30, 70, 120]);
});

test("DB 마이그레이션이 5스테이지 구조와 서버 주관식 점수 함수를 담고 있다", () => {
  const sql = fs.readFileSync(
    path.join(ROOT, "supabase/migrations/20261224090000_beagu_points_and_survey_v1.sql"),
    "utf8",
  );
  assert.match(sql, /stage\s+smallint not null check \(stage between 1 and 5\)/);
  assert.match(sql, /\(stage = 5 and question_id = 'Q51'\)/);
  assert.match(sql, /\(stage = 4 and question_id between 'Q38' and 'Q50'\)/);
  assert.doesNotMatch(sql, /stage = 4 and question_id between 'Q38' and 'Q51'/);
  assert.match(sql, /'SURVEY_STAGE5'/);
  assert.match(sql, /'stage5_points_max',\s+120/);
  assert.match(sql, /create or replace function beagu_private\.survey_subjective_score_v1\(p_text text\)/);
  assert.match(sql, /current_stage\s+smallint not null default 1 check \(current_stage between 1 and 5\)/);
  assert.match(sql, /stage5_completed_at/);
  assert.match(sql, /if p_stage is null or p_stage < 1 or p_stage > 5 then/);
  assert.match(sql, /p_stage < 5 then p_stage \+ 1/);
  assert.match(sql, /status = case when p_stage = 5 then 'completed' else status end/);
  assert.match(sql, /v_points := beagu_private\.survey_subjective_score_v1\(coalesce\(v_answer_text, ''\)\)/);
  assert.match(sql, /'subjective_tiers'/);
});
