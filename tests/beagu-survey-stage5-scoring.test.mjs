import test from "node:test";
import assert from "node:assert/strict";
import { scoreSubjectiveAnswer as scoreServer } from "../supabase/functions/beagu-survey-api/core.mjs";
import {
  scoreSubjectiveAnswer as scoreClient,
  SUBJECTIVE_TIERS as CLIENT_TIERS,
} from "../js/beagu-self-survey-v1.js";
import { SUBJECTIVE_TIERS as SERVER_TIERS } from "../supabase/functions/beagu-survey-api/core.mjs";

const FIXTURES = [
  "",
  "너무 좋아요",
  "우리 학교는 분위기가 좋고 선생님들이 친절합니다",
  "우리 학교는 전체적으로 분위기가 편안하고 서로 배려하는 문화가 있어서 근무하기 좋습니다.",
  "우리 학교는 선생님들 사이의 분위기가 화목하고 서로 배려하는 문화가 잘 갖춰져 있습니다. 관리자인 교장 선생님과 교감 선생님도 업무와 복무에 대해 자율성을 존중해 주셔서 부담이 적습니다. 다만 학부모 민원이 생겼을 때 담임교사가 혼자 대응해야 하는 경우가 있어 조금 아쉽습니다. 그래도 동료 선생님들과 함께 업무를 나누며 서로 도움을 주고 있어 전반적으로 근무하기 좋은 학교입니다.",
  "우리 학교는 선생님들 사이의 분위기가 화목하고 서로 배려하는 문화가 잘 갖춰져 있습니다. 관리자인 교장 선생님과 교감 선생님도 업무와 복무에 대해 자율성을 존중해 주셔서 부담이 적습니다. 예를 들어 연가를 사용할 때도 이유를 길게 설명하지 않아도 되고, 방학 중 당번도 희망자 중심으로 운영됩니다. 다만 학부모 민원이 생겼을 때는 담임교사가 혼자 대응해야 하는 경우가 있어 조금 아쉽습니다. 그래도 동료 선생님들과 함께 학년 업무를 나누며 서로 도움을 주고 있어 전반적으로 근무하기 좋은 학교입니다. 새로 전입 오시는 선생님께는 첫 학기에 학년 선생님들과 자주 이야기를 나누고, 어려운 일이 있을 때 부장 선생님께 먼저 상의하라고 조언해 주고 싶습니다. 시설 면에서도 교사 휴게실과 학년 연구실이 잘 갖춰져 있어 잠시 쉬기에 편리하고, 주차 공간도 크게 부족하지 않습니다. 이런 환경 덕분에 힘든 날에도 동료들과 이야기를 나누며 다시 힘을 낼 수 있습니다.",
  "ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ",
  "ㅁㄴㅇㄹㅁㄴㅇㄹㅁㄴㅇㄹㅁㄴㅇㄹㅁㄴㅇㄹ",
  "123456789012345678901234567890",
  "가나다라마바사아자차카타파하가나다라마바사아자차카타파하",
  "우리 학교는 분위기가 좋고 선생님들이 친절합니다. 우리 학교는 분위기가 좋고 선생님들이 친절합니다.",
  "학교 교직문화에 관해 자유롭게 남기고 싶은 이야기가 있으신가요?",
];

test("프론트엔드와 서버(beagu-survey-api core)의 Stage 5 점수 계산이 모든 픽스처에서 일치한다", () => {
  assert.deepEqual(CLIENT_TIERS.map((t) => t.points), SERVER_TIERS.map((t) => t.points));
  for (const text of FIXTURES) {
    const c = scoreClient(text);
    const s = scoreServer(text);
    assert.equal(c.points, s.points, `points mismatch: ${text.slice(0, 24)}`);
    assert.equal(c.tierKey, s.tierKey, `tier mismatch: ${text.slice(0, 24)}`);
    assert.equal(c.chars, s.chars, `chars mismatch: ${text.slice(0, 24)}`);
    assert.equal(c.reason, s.reason, `reason mismatch: ${text.slice(0, 24)}`);
    assert.deepEqual(c.categories, s.categories);
    assert.equal(c.qualityMarkers, s.qualityMarkers);
  }
});

test("픽스처별 기대 등급: 0 / 0 / 0 / +30 / +70 / +120", () => {
  const expected = [0, 0, 0, 30, 70, 120, 0, 0, 0, 0, 0, 0];
  FIXTURES.forEach((text, i) => {
    assert.equal(scoreServer(text).points, expected[i], `fixture ${i}`);
  });
});
