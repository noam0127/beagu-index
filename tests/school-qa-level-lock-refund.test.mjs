// 레벨 잠금(level_locked·level_required) 응답의 한도 환불 회귀 테스트 — 실제 Edge index.ts를 하네스로 구동한다.
//   * Lv.0이 AI 해석 경로(AI 해석 1회 차감)로 들어갔다가 레벨 잠금으로 닫히면, 차감 전 remaining으로 돌아와야 한다.
//   * 규칙 경로처럼 애초에 차감이 없는 요청은 환불하지 않는다(정책: 이번 요청에서 차감한 경우만 환불).
// 실행: node --test tests/school-qa-level-lock-refund.test.mjs
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  askEdge,
  getUsage,
  initEdgeHarness,
  resetEdgeHarness,
  setAiOutput,
  setUsage,
} from "./helpers/school-qa-edge-harness.mjs";

before(initEdgeHarness);
beforeEach(resetEdgeHarness);

test("Lv.0 official_fact(AI 해석 경로)은 level_locked로 닫히고 차감한 한도를 돌려준다", async () => {
  setUsage(0, 5);
  const q = "해강초 학생 수 알려줘";
  setAiOutput(q, { intent: "official_fact", schoolQuery: "해강초", fact: "students", sido: null, sigungu: null });
  const r = await askEdge(q, { level: 0 });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "level_locked");
  assert.equal(r.data.intent, "official_fact");
  assert.equal(r.data.required_level, 1);
  // AI 해석에서 1회 차감됐다가 환불 → 차감 전과 같은 used 0, remaining 5
  assert.equal(getUsage().used, 0);
  assert.equal(r.data.remaining, 5);
  assert.equal(r.data.limit, 5);
  // 답변 숫자·학교명은 흘리지 않는다
  const body = JSON.stringify(r.data);
  assert.equal(body.includes("548"), false);
});

test("Lv.0 official_fact: 이미 사용한 이력이 있어도 차감 전 remaining으로 돌아온다", async () => {
  setUsage(2, 5); // 차감 전 remaining 3
  const q = "한라초 교사 몇 명이야?";
  setAiOutput(q, { intent: "official_fact", schoolQuery: "한라초", fact: "teachers", sido: "제주특별자치도", sigungu: null });
  const r = await askEdge(q, { level: 0 });
  assert.equal(r.data.status, "level_locked");
  assert.equal(getUsage().used, 2);
  assert.equal(r.data.remaining, 3);
});

test("Lv.0 school_item(AI 해석 경로) 잠금도 차감 한도를 돌려준다", async () => {
  setUsage(0, 5);
  const q = "해강초는?";
  const context = { intent: "school_item", questionKey: "saturday_work", year: 2025, schoolQuery: "해강초", sido: "부산광역시" };
  setAiOutput(q, { intent: "school_item", schoolQuery: "해강초", questionKey: "saturday_work", year: 2025, value: null, sido: "부산광역시" });
  const r = await askEdge(q, { level: 0, context, previousQuestion: "2025년 해강초 토요근무 알려줘" });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "level_locked");
  assert.equal(r.data.required_level, 1);
  assert.equal(getUsage().used, 0);
  assert.equal(r.data.remaining, 5);
  assert.equal("value_label" in r.data, false);
});

test("Lv.0 확장 계획(finishLocked: compare)도 차감 한도를 돌려준다", async () => {
  setUsage(0, 5);
  const q = "해강초랑 한라초 친목회 비교해줘";
  setAiOutput(q, {
    intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question",
    questionKey: "social_club", year: 2025, value: null,
  });
  const r = await askEdge(q, { level: 0 });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "level_locked");
  assert.equal(r.data.intent, "compare");
  assert.equal(getUsage().used, 0);
  assert.equal(r.data.remaining, 5);
});

test("규칙 경로의 Lv.0 school_item 잠금은 차감이 없으므로 환불해도 수치가 그대로다", async () => {
  setUsage(0, 5);
  const r = await askEdge("2025년 해강초 토요근무 알려줘", { level: 0 });
  assert.equal(r.data.status, "level_locked");
  assert.equal(getUsage().used, 0);
  assert.equal(r.data.remaining, 5);
});

test("소스 계약: 레벨 잠금 분기 모두 환불 경로를 갖는다", () => {
  const src = readFileSync(
    new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url),
    "utf8",
  );
  // answerSchoolQuery Lv.0 school_item 잠금
  const gateAt = src.indexOf("if (isItem && userLevel < 1)");
  assert.ok(gateAt > 0);
  const gate = src.slice(gateAt, src.indexOf("// 2) 연도·문항 확정", gateAt));
  assert.match(gate, /await refundIfCharged\(input\.caller, input\.dailyLimit, input\.charged, input\.usageFields\);/);
  // answerExtendedPlan.finishLocked
  const lockedAt = src.indexOf("const finishLocked = async");
  assert.ok(lockedAt > 0);
  const locked = src.slice(lockedAt, src.indexOf("const finishAnswered = async", lockedAt));
  assert.match(locked, /await refundIfCharged\(input\.caller, input\.dailyLimit, input\.charged, usageFields\);/);
  // level_required 403 두 곳(학교 질의·최상위 ask)
  let from = 0;
  let count = 0;
  for (;;) {
    const at = src.indexOf('logEvent("level_required")', from);
    if (at < 0) break;
    count += 1;
    assert.match(src.slice(at, at + 900), /await refundIfCharged\(/);
    from = at + 1;
  }
  assert.equal(count, 2);
  // 집계 투영의 level_locked(Lv.0 목록)
  assert.match(src, /if \(projected\.status === "level_locked"\) \{\s*await refundIfCharged\(caller, dailyLimit, charged, usageFields\);/);
});
