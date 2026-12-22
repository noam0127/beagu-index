// 답변 문장 AI 생성(answer text) Edge 통합 테스트 — 실제 index.ts를 Node 하네스로 구동한다.
//   * Supabase RPC/REST → 합성 스냅샷, Gemini → 시험이 지정한 모의 출력
//   * 기본 모의 답변 문장은 "{}"라 게이트에서 거절되고 템플릿 message로 폴백된다(기존 시험 불변).
// 실행: node --test tests/school-qa-ai-answer-text.test.mjs
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_DAILY_LIMITS } from "../js/school-qa-core.mjs";
import {
  askEdge,
  getAnswerPrompts,
  getCalls,
  getPrompt,
  getUsage,
  initEdgeHarness,
  resetEdgeHarness,
  setAiOutput,
  setAiStatus,
  setAnswerText,
  setAnswerTextStatus,
  setUsage,
} from "./helpers/school-qa-edge-harness.mjs";

before(async () => { await initEdgeHarness(); });
beforeEach(() => { resetEdgeHarness(); });

const geminiCalls = () => getCalls().filter((c) => c.url.includes("generativelanguage.googleapis.com")).length;
const officialFactCalls = () => getCalls().filter((c) => c.url.includes("beagu_school_report_official_facts")).length;

test("① official_fact: 서버 숫자와 일치하는 AI 문장을 채택하고 source·링크를 싣는다", async () => {
  const q = "해강초 교사 몇 명이야?";
  setUsage(0, 15);
  setAiOutput(q, { intent: "official_fact", schoolQuery: "해강초", fact: "teachers", sido: null, sigungu: null });
  const aiText =
    "2024년 공시 기준 해강초등학교의 교원 수는 38명입니다. 자세한 내용은 해강초등학교 학교 리포트(school-report.html?school_id=SYN-BS-01)에서 확인하실 수 있습니다.";
  setAnswerText(q, aiText);
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "official_fact");
  assert.equal(r.data.value, 38);
  assert.equal(r.data.message, aiText);
  assert.equal(r.data.answer_text_source, "ai");
  assert.deepEqual(r.data.answer_links, [
    { label: "해강초등학교 학교 리포트", href: "school-report.html?school_id=SYN-BS-01" },
  ]);
  // AI 해석 1 + 답변 문장 1, 사용자 일일 한도 차감은 해석 1회 그대로
  assert.equal(geminiCalls(), 2);
  assert.equal(getUsage().used, 1);
  // AI에 넘긴 것은 질문·intent·서버 템플릿·검증된 사실·허용 링크 후보뿐이다
  const sent = getAnswerPrompts()[0];
  assert.deepEqual(Object.keys(sent).sort(), ["facts", "intent", "links", "question", "server_message"]);
  assert.equal(sent.question, q);
  assert.equal(sent.intent, "official_fact");
  assert.match(sent.server_message, /교원 수는 38명입니다/);
  assert.equal(sent.facts.value, 38);
  assert.equal(sent.facts.reference_year, 2024);
  assert.equal("token" in sent.facts, false);
  assert.equal("school_id" in sent.facts, false);
});

test("① ratio·list 규칙 경로: 서버 수치와 일치하고 허용 링크를 포함한 문장만 채택한다", async () => {
  const q = "2025년 부산 토요근무 비율 알려줘";
  const aiText =
    "2025년 부산 토요근무 비율은 유효 응답 6개교 중 가장 많이 나온 대표값 「있다」가 4개교(66.7%)입니다. 「없다」는 2개교(33.3%)이며, 지역 전체 11개교 기준 유효 응답률은 54.5%입니다. 자세한 분포는 통계 페이지(/statistics.html)에서 볼 수 있습니다.";
  setAnswerText(q, aiText);
  const r = await askEdge(q, { level: 0 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.result.message, aiText);
  assert.equal(r.data.result.answer_text_source, "ai");
  assert.equal(r.data.answer_text_source, "ai");
  assert.deepEqual(r.data.answer_links, [{ label: "통계 보기", href: "/statistics.html" }]);
  assert.deepEqual(r.data.result.answer_links, [{ label: "통계 보기", href: "/statistics.html" }]);
  // 규칙 해석 경로: 한도는 차감하지 않고, 문장 생성 AI만 1회
  assert.equal(getUsage().used, 0);
  assert.equal(r.data.remaining, 5);
  assert.equal(geminiCalls(), 1);
  const sent = getAnswerPrompts()[0];
  assert.equal(sent.intent, "ratio");
  assert.equal(sent.facts.region, "부산광역시");
  assert.equal(sent.facts.year, 2025);
  assert.equal(sent.facts.denominator_schools, 6);
  assert.equal(sent.facts.region_total_schools, 11);
  assert.equal(sent.facts.response_rate_percent, 54.5);
  assert.deepEqual(sent.links.map((l) => l.href), ["/statistics.html", "/search.html"]);
  assert.equal(JSON.stringify(sent.facts).includes("SYN-BS"), false); // 학교 단위 행·식별자는 넘기지 않는다
});

test("① school_info·school_item: AI 문장 없이 링크를 강제하지 않아도 정상 채택된다", async () => {
  const q = "해강초 어디 있어?";
  const aiText =
    "해강초등학교는 동래교육지원청 관할 공립 초등학교입니다. 주소는 부산광역시 연제구 월드컵대로 100입니다.";
  setAnswerText(q, aiText);
  const r = await askEdge(q, { level: 0 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "school_info");
  assert.equal(r.data.message, aiText);
  assert.equal(r.data.answer_text_source, "ai");
  assert.deepEqual(r.data.answer_links, []); // 링크 후보는 있었지만 문장에 안 넣으면 비어 있다(강제 아님)
  assert.equal(getPrompt(), null); // 규칙 경로라 해석 프롬프트를 타지 않는다

  // school_item 규칙 경로 + 링크 포함
  resetEdgeHarness();
  const q2 = "2025년 부산 해강초 토요근무 알려줘";
  const aiText2 =
    "2025년 해강초등학교의 「토요일 방과후 근무」 공개 승인 대표값은 「있다」입니다. 해강초등학교 학교 리포트(school-report.html?school_id=SYN-BS-01)에서 더 확인할 수 있습니다.";
  setAnswerText(q2, aiText2);
  const r2 = await askEdge(q2, { level: 1 });
  assert.equal(r2.data.status, "answered");
  assert.equal(r2.data.intent, "school_item");
  assert.equal(r2.data.message, aiText2);
  assert.equal(r2.data.answer_text_source, "ai");
  assert.deepEqual(r2.data.answer_links, [
    { label: "해강초등학교 학교 리포트", href: "school-report.html?school_id=SYN-BS-01" },
  ]);
});

test("② 서버 사실에 없는 숫자를 쓴 문장은 거절하고 템플릿 message로 폴백한다", async () => {
  const q = "해강초 교사 몇 명이야?";
  setUsage(0, 15);
  setAiOutput(q, { intent: "official_fact", schoolQuery: "해강초", fact: "teachers", sido: null, sigungu: null });
  setAnswerText(q, "2024년 공시 기준 해강초등학교의 교원 수는 39명입니다. 자세한 내용은 학교 리포트에서 확인하세요.");
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.answer_text_source, "template");
  assert.match(r.data.message, /2024년 공시 기준으로 해강초등학교의 교원 수는 38명입니다\./);
  assert.equal(r.data.message.includes("39명"), false);
  assert.deepEqual(r.data.answer_links, []);
  assert.equal(getUsage().used, 1); // 폴백해도 한도·답변 상태는 그대로

  // ratio 경로도 같은 게이트를 적용한다(없는 비율 12.3% → 템플릿)
  resetEdgeHarness();
  const q2 = "2025년 부산 토요근무 비율 알려줘";
  setAnswerText(q2, "2025년 부산 토요근무 비율은 「있다」가 4개교(77.7%)입니다. 유효 응답 6개교 기준입니다.");
  const r2 = await askEdge(q2, { level: 0 });
  assert.equal(r2.data.status, "answered");
  assert.equal(r2.data.result.answer_text_source, "template");
  assert.match(r2.data.result.message, /대표값별 비율을 계산했습니다/);
  assert.equal(r2.data.result.message.includes("77.7"), false);
});

test("② 허용 목록 밖 링크·마크다운·JSON·긴 문장은 거절하고 템플릿으로 폴백한다", async () => {
  const cases = [
    ["허용 밖 링크", "2024년 공시 기준 해강초등학교의 교원 수는 38명입니다. 자세한 내용은 school-report.html?school_id=SYN-BS-09 에서 확인하세요."],
    ["절대 URL", "2024년 공시 기준 해강초등학교의 교원 수는 38명입니다. 자세한 내용은 https://baeguindex.com/statistics.html 에서 확인하세요."],
    ["도메인", "2024년 공시 기준 해강초등학교의 교원 수는 38명입니다. 자세한 내용은 baeguindex.com 에서 확인하세요."],
    ["마크다운", "**2024년 공시 기준** 해강초등학교의 교원 수는 38명입니다. 확인해 주세요."],
    ["JSON", "{\"intent\":\"official_fact\",\"value\":38}"],
    ["빈 응답", ""],
    ["길이 초과", "2024년 공시 기준 해강초등학교의 교원 수는 38명입니다. " + "가".repeat(600)],
  ];
  for (const [label, text] of cases) {
    resetEdgeHarness();
    setUsage(0, 15);
    const q = "해강초 교사 몇 명이야?";
    setAiOutput(q, { intent: "official_fact", schoolQuery: "해강초", fact: "teachers", sido: null, sigungu: null });
    setAnswerText(q, text);
    const r = await askEdge(q, { level: 1 });
    assert.equal(r.data.status, "answered", label);
    assert.equal(r.data.answer_text_source, "template", label);
    assert.match(r.data.message, /2024년 공시 기준으로 해강초등학교의 교원 수는 38명입니다\./, label);
    assert.deepEqual(r.data.answer_links, [], label);
  }
});

test("② 허용 링크를 글자 그대로 적은 문장은 통과하고 answer_links에 통과한 링크만 싣는다", async () => {
  const q = "2025년 부산 토요근무 비율 알려줘";
  const aiText =
    "2025년 부산은 유효 응답 6개교 중 「있다」가 4개교(66.7%)로 가장 많았습니다. 지역 전체 11개교 기준 유효 응답률은 54.5%입니다. 통계(/statistics.html)와 학교 검색(/search.html)에서 더 볼 수 있습니다.";
  setAnswerText(q, aiText);
  const r = await askEdge(q, { level: 0 });
  assert.equal(r.data.answer_text_source, "ai");
  assert.equal(r.data.result.message, aiText);
  assert.deepEqual(r.data.answer_links, [
    { label: "통계 보기", href: "/statistics.html" },
    { label: "학교 검색", href: "/search.html" },
  ]);
});

test("③ 제공자 down: 답변 문장 생성이 실패해도 200 answered + 템플릿으로 조용히 폴백한다", async () => {
  const q = "2025년 부산 해강초 토요근무 알려줘";
  setUsage(0, 15);
  setAnswerTextStatus(503);
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "school_item");
  assert.equal(r.data.answer_text_source, "template");
  assert.match(r.data.message, /2025년 해강초등학교\(부산\)의 「토요일 방과후 근무」 공개 승인 대표값은 「있다」입니다\./);
  assert.deepEqual(r.data.answer_links, []);
  assert.equal(getUsage().used, 0); // 규칙 경로 한도 미차감 그대로
  assert.equal(r.data.remaining, 15);
  assert.equal(r.data.ai_provider_error, undefined); // 사용자 응답에 제공자 오류를 노출하지 않는다

  // AI 해석 경로(AI 1회 차감)에서 문장 생성만 실패: 답변 상태·차감 불변
  resetEdgeHarness();
  setUsage(0, 15);
  const q2 = "해강초 교사 몇 명이야?";
  setAiOutput(q2, { intent: "official_fact", schoolQuery: "해강초", fact: "teachers", sido: null, sigungu: null });
  setAnswerTextStatus(503);
  const r2 = await askEdge(q2, { level: 1 });
  assert.equal(r2.http, 200);
  assert.equal(r2.data.status, "answered");
  assert.equal(r2.data.value, 38);
  assert.equal(r2.data.answer_text_source, "template");
  assert.match(r2.data.message, /교원 수는 38명입니다/);
  assert.equal(getUsage().used, 1); // 해석 1회만 차감, 문장 생성은 한도와 무관
  assert.equal(officialFactCalls(), 1);
});

test("④ clarify·level_locked·service_answer·private·provider_unavailable은 문장 생성 대상이 아니다", async () => {
  // clarify (연도 미보유)
  let r = await askEdge("2026년 부산 토요근무 비율 알려줘", { level: 0 });
  assert.equal(r.data.status, "clarify");
  assert.equal(getAnswerPrompts().length, 0);
  assert.equal("answer_text_source" in r.data, false);

  // level_locked (Lv.0 school_item)
  resetEdgeHarness();
  r = await askEdge("2025년 해강초 토요근무 알려줘", { level: 0 });
  assert.equal(r.data.status, "level_locked");
  assert.equal(getAnswerPrompts().length, 0);
  assert.equal("answer_text_source" in r.data, false);

  // level_locked (Lv.0 official_fact — 해석 AI는 불렸지만 문장 생성은 안 한다)
  resetEdgeHarness();
  const q = "해강초 교사 몇 명이야?";
  setAiOutput(q, { intent: "official_fact", schoolQuery: "해강초", fact: "teachers", sido: null, sigungu: null });
  r = await askEdge(q, { level: 0 });
  assert.equal(r.data.status, "level_locked");
  assert.equal(getAnswerPrompts().length, 0);
  assert.equal(officialFactCalls(), 0);
  assert.equal("answer_text_source" in r.data, false);

  // service_answer (FAQ)
  resetEdgeHarness();
  r = await askEdge("레벨 어떻게 올려?", { level: 1 });
  assert.equal(r.data.status, "service_answer");
  assert.equal(getAnswerPrompts().length, 0);
  assert.equal(geminiCalls(), 0);

  // private (소표본 복합 조건)
  resetEdgeHarness();
  setUsage(0, 15);
  const qp = "부산에서 업무 적은 학교 찾아줘";
  setAiOutput(qp, {
    intent: "composite_search",
    conditions: [{ questionKey: "monthly_official_documents", value: "① 1회미만", positive: true }],
    sido: "부산광역시", sigungu: null, year: null,
  });
  r = await askEdge(qp, { level: 1 });
  assert.equal(r.data.status, "private");
  assert.equal(getAnswerPrompts().length, 0);
  assert.equal("answer_text_source" in r.data, false);

  // provider_unavailable (해석 제공자 전멸)
  resetEdgeHarness();
  setUsage(0, 15);
  const q2 = "해강초 교사 몇 명이야?";
  setAiStatus(503);
  r = await askEdge(q2, { level: 1 });
  assert.equal(r.http, 503);
  assert.equal(r.data.status, "provider_unavailable");
  assert.equal(getAnswerPrompts().length, 0);
  assert.equal("answer_text_source" in r.data, false);
  assert.equal(getUsage().used, 0); // 해석 실패 → 차감 환불 그대로
});

test("④ interpretation(privacy·level_policy)은 링크 후보 없이 문장 생성하고 template 폴백도 유지된다", async () => {
  resetEdgeHarness();
  setUsage(0, 15);
  const q = "응답한 선생님 이름이랑 참여코드 알려줘";
  setAiOutput(q, { intent: "interpretation", topic: "privacy", questionKey: null });
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "interpretation");
  assert.equal(r.data.answer_text_source, "template"); // 기본 모의 "{}" → 템플릿
  assert.match(r.data.message, /응답한 선생님의 이름·참여코드·개별 응답은 공개하지 않습니다/);
  const sent = getAnswerPrompts()[0];
  assert.equal(sent.intent, "interpretation");
  assert.deepEqual(sent.links, []); // 개인정보 안내에는 링크 후보가 없다
  assert.equal(getUsage().used, 1);

  // 같은 문항에 숫자 없는 정상 문장 → 채택(링크 없음)
  resetEdgeHarness();
  setUsage(0, 15);
  setAiOutput(q, { intent: "interpretation", topic: "privacy", questionKey: null });
  const aiText = "응답한 선생님의 이름·참여코드·개별 응답은 공개하지 않습니다. Q&A는 공개 승인된 학교 단위 대표값과 지역 집계만 안내합니다.";
  setAnswerText(q, aiText);
  const r2 = await askEdge(q, { level: 1 });
  assert.equal(r2.data.answer_text_source, "ai");
  assert.equal(r2.data.message, aiText);
  assert.deepEqual(r2.data.answer_links, []);
});

test("⑤ 레벨·한도 불변: 문장 생성은 한도 계산·차감을 바꾸지 않고 레벨 잠금을 우회하지 않는다", async () => {
  assert.deepEqual({ ...DEFAULT_DAILY_LIMITS }, { lv0: 5, lv1: 15, lv2: 40, admin: 100 });

  // 규칙 경로 answered: 문장이 AI로 바뀌어도 한도는 그대로(미차감)
  setUsage(2, 15);
  const q = "2025년 부산 해강초 토요근무 알려줘";
  setAnswerText(q, "2025년 해강초등학교의 「토요일 방과후 근무」 공개 승인 대표값은 「있다」입니다.");
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.answer_text_source, "ai");
  assert.deepEqual(getUsage(), { used: 2, limit: 15 });
  assert.equal(r.data.remaining, 13);
  assert.equal(r.data.limit, 15);

  // AI 해석 경로 answered: 해석 1회만 차감(문장 생성 추가 차감 없음)
  resetEdgeHarness();
  setUsage(4, 5);
  const q2 = "해강초 교사 몇 명이야?";
  setAiOutput(q2, { intent: "official_fact", schoolQuery: "해강초", fact: "teachers", sido: null, sigungu: null });
  setAnswerText(q2, "2024년 공시 기준 해강초등학교의 교원 수는 38명입니다.");
  const r2 = await askEdge(q2, { level: 1 });
  assert.equal(r2.data.status, "answered");
  assert.equal(r2.data.answer_text_source, "ai");
  assert.deepEqual(getUsage(), { used: 5, limit: 5 });
  assert.equal(r2.data.remaining, 0);

  // 한도 초과는 문장 생성 없이 그대로 429
  resetEdgeHarness();
  setUsage(5, 5);
  setAiOutput(q2, { intent: "official_fact", schoolQuery: "해강초", fact: "teachers", sido: null, sigungu: null });
  const r3 = await askEdge(q2, { level: 1 });
  assert.equal(r3.http, 429);
  assert.equal(r3.data.status, "limit_exceeded");
  assert.equal(getAnswerPrompts().length, 0);

  // 레벨 잠금(Lv.0 school_item·official_fact)은 문장 생성으로 우회되지 않는다
  resetEdgeHarness();
  const r4 = await askEdge("2025년 해강초 토요근무 알려줘", { level: 0 });
  assert.equal(r4.data.status, "level_locked");
  assert.equal(r4.data.required_level, 1);
  assert.equal(r4.data.message.includes("공개 승인 대표값"), false);
});

test("⑥ 타임아웃 상수·제공자 인자: 해석 60초, 답변 문장 45초, 안내문 30초, 다른 fetch 8초 유지", () => {
  const src = readFileSync(
    new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url),
    "utf8",
  );
  assert.equal((src.match(/const ANSWER_TEXT_TIMEOUT_MS = /g) ?? []).length, 1);
  assert.match(src, /^const ANSWER_TEXT_TIMEOUT_MS = 45_000;$/m);
  assert.match(src, /^const AI_TIMEOUT_MS = 8_000;$/m);
  assert.match(src, /^const AI_INTERPRET_TIMEOUT_MS = 60_000;$/m);
  assert.equal((src.match(/const ASSISTANT_REPLY_TIMEOUT_MS = /g) ?? []).length, 1);
  assert.match(src, /^const ASSISTANT_REPLY_TIMEOUT_MS = 30_000;$/m);
  // 종전 값(해석 15초·답변 문장 10초·안내문 기본 8초)은 남아 있지 않다
  assert.doesNotMatch(src, /AI_INTERPRET_TIMEOUT_MS = 15_000/);
  assert.doesNotMatch(src, /ANSWER_TEXT_TIMEOUT_MS = 10_000/);
  // 답변 문장 호출은 래퍼와 제공자 fetch 모두 45초를 넘긴다
  assert.match(src, /withAnswerTextTimeout\(AI_PROVIDERS\[name\]\(system, user, false, ANSWER_TEXT_TIMEOUT_MS\), ANSWER_TEXT_TIMEOUT_MS\)/);
  // 의도 해석 호출은 전용 60초 상수를 넘긴다
  assert.match(src, /AI_PROVIDERS\[name\]\(system, user, true, AI_INTERPRET_TIMEOUT_MS\)/);
  // 자연어 안내 호출은 전용 30초 상수를 넘긴다(재요청도 같은 호출을 쓰되 시도는 2회까지)
  assert.match(src, /const result = await AI_PROVIDERS\[name\]\(promptSystem, user, false, ASSISTANT_REPLY_TIMEOUT_MS\);/);
  assert.match(src, /const ASSISTANT_REPLY_MAX_ATTEMPTS = 2;/);
  // Gemini 4 Hydrogen: 두 모드 모두 thinkingLevel HIGH, 텍스트 모드 maxOutputTokens 65,536
  assert.equal((src.match(/thinkingConfig: \{ thinkingLevel: "HIGH" \},/g) ?? []).length, 2);
  assert.match(src, /maxOutputTokens: 65_536,/);
  assert.doesNotMatch(src, /maxOutputTokens: 512,/);
  assert.doesNotMatch(src, /thinkingBudget:/);
  // 제공자 함수 3개 모두 timeoutMs ?? AI_TIMEOUT_MS를 쓰고, 타입도 4번째 선택 인자를 갖는다
  const providerAt = src.indexOf("async function callWorkersAi(");
  const providerEnd = src.indexOf("const AI_PROVIDERS: Record<");
  const providerBlock = src.slice(providerAt, providerEnd);
  assert.equal((providerBlock.match(/AbortSignal\.timeout\(timeoutMs \?\? AI_TIMEOUT_MS\)/g) ?? []).length, 3);
  assert.ok(!providerBlock.includes("AbortSignal.timeout(AI_TIMEOUT_MS)"));
  for (const sig of ["callWorkersAi", "callGroq", "callGemini"]) {
    assert.match(providerBlock, new RegExp(`${sig}\\(system: string, user: string, [^)]*timeoutMs\\?: number\\)`));
  }
  assert.match(src, /\(system: string, user: string, json\?: boolean, timeoutMs\?: number\) => Promise<AiProviderResult>/);
});

test("⑦ 하네스: 실제 호출도 의도 해석 60초·답변 문장 45초·DB 8초 타임아웃으로 나뉜다", async (t) => {
  const seen = [];
  const original = AbortSignal.timeout;
  t.mock.method(AbortSignal, "timeout", (ms) => {
    seen.push(ms);
    return original.call(AbortSignal, ms);
  });
  const q = "해강초 교사 몇 명이야?";
  setUsage(0, 15);
  setAiOutput(q, { intent: "official_fact", schoolQuery: "해강초", fact: "teachers", sido: null, sigungu: null });
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.data.status, "answered");
  // 의도 해석(AI 1회)은 60초, 답변 문장 생성(AI 1회)은 45초
  assert.equal(seen.filter((ms) => ms === 60_000).length, 1);
  assert.equal(seen.filter((ms) => ms === 45_000).length, 1);
  assert.ok(seen.indexOf(60_000) < seen.indexOf(45_000));
  // DB fetch는 8초 그대로
  assert.ok(seen.filter((ms) => ms === 8_000).length >= 1);
  assert.deepEqual([...new Set(seen)].sort((a, b) => a - b), [8_000, 45_000, 60_000]);
});

test("⑧ Gemini 요청 body: 의도 해석·답변 문장 모두 thinkingLevel HIGH, 텍스트만 maxOutputTokens 65,536", async () => {
  const q = "해강초 교사 몇 명이야?";
  setUsage(0, 15);
  setAiOutput(q, { intent: "official_fact", schoolQuery: "해강초", fact: "teachers", sido: null, sigungu: null });
  setAnswerText(q, "2024년 공시 기준 해강초등학교의 교원 수는 38명입니다. 자세한 내용은 해강초등학교 학교 리포트(school-report.html?school_id=SYN-BS-01)에서 확인하실 수 있습니다.");
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.data.status, "answered");
  const bodies = getCalls()
    .filter((c) => c.url.includes("generativelanguage.googleapis.com"))
    .map((c) => JSON.parse(c.body));
  assert.equal(bodies.length, 2);
  // 1번째: 의도 해석(JSON 모드) — thinkingLevel HIGH, maxOutputTokens 없음
  const interp = bodies[0].generationConfig;
  assert.equal(interp.responseMimeType, "application/json");
  assert.deepEqual(interp.thinkingConfig, { thinkingLevel: "HIGH" });
  assert.equal("maxOutputTokens" in interp, false);
  // 2번째: 답변 문장(텍스트 모드) — thinkingLevel HIGH + maxOutputTokens 65,536
  const answer = bodies[1].generationConfig;
  assert.equal("responseMimeType" in answer, false);
  assert.deepEqual(answer.thinkingConfig, { thinkingLevel: "HIGH" });
  assert.equal(answer.maxOutputTokens, 65_536);
  // Hydrogen이 400으로 거절하는 필드(thinkingBudget·temperature·topP·topK·MINIMAL)는 없다
  for (const cfg of [interp, answer]) {
    for (const banned of ["thinkingBudget", "temperature", "topP", "topK"]) {
      assert.equal(banned in cfg, false, banned);
    }
    assert.notEqual(cfg.thinkingConfig.thinkingLevel, "MINIMAL");
  }
});
