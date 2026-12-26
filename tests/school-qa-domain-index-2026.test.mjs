// 2026 「분야별 지수」 8종 — core 단위 + Edge 하네스 통합 테스트 (A안, 2026-12-22)
//   * 정의 8종: beagu_metric_catalog·domain50_packet definitions·beagu-level-api
//     _shared/reviewed-domain26.mjs와 같은 key·라벨·의미·topic·구성문항인지 고정한다.
//   * 규칙 매칭(2026 + 분야 키워드 → domain_index)과 기존 문항 규칙이 충돌하지 않는지 본다.
//   * AI 계획 검증(domain_index 화이트리스트·모르는 domainKey 거절)과 안내 문구 정정.
//   * Edge: Lv.0·공통참여코드·관리자 → level_locked(학교 조회 전, 차감 환불), Lv.1·2 개인
//     참여코드 → beagu_domain50_member_read(p_token_hash, p_school, p_level)로 답, RPC null →
//     clarify, 전송 오류 → 503 + 환불. 실제 DB·AI 호출은 없다(하네스 모의).
// 실행: node --test tests/school-qa-domain-index-2026.test.mjs
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  DOMAIN_INDEX_2026,
  DOMAIN_INDEX_2026_META,
  domainIndex2026ByKey,
  FULL_QUESTION_CATALOG,
  INTERPRETATION_NOTICES,
  matchRuleQuery,
  planContextFromQuery,
  prefersAiPlan,
  sanitizePlanContext,
  SERVICE_FAQ,
  validateAiPlan,
} from "../js/school-qa-core.mjs";
import {
  askEdge,
  getAnswerPrompts,
  getCalls,
  getPrompt,
  getUsage,
  initEdgeHarness,
  resetEdgeHarness,
  setAdminEnabled,
  setAiOutput,
  setAnswerText,
  setDomainRpcStatus,
  setSessionAuthKind,
  setSessionLevel,
  setUsage,
} from "./helpers/school-qa-edge-harness.mjs";

before(initEdgeHarness);
beforeEach(resetEdgeHarness);

const catalog = FULL_QUESTION_CATALOG;
const v = (input) => validateAiPlan(input, { catalog });
const TOKEN = "a".repeat(64); // 하네스가 보내는 X-Beagu-Session 토큰
const TOKEN_HASH = createHash("sha256").update(TOKEN).digest("hex");
const rpcCalls = () => getCalls().filter((c) => c.url.includes("beagu_domain50_member_read"));
const schoolLookupCalls = () => getCalls().filter((c) => c.url.includes("/rest/v1/schools?"));

/* ------------------------------------------------------------------ *
 * core 단위
 * ------------------------------------------------------------------ */

test("정의: 2026 분야별 지수 8종 — reviewed-domain26 정의와 같은 key·라벨·의미·topic·구성문항", () => {
  const expected = [
    ["D26R4_01", "교직관행", "기존 관행을 따르라는 압력", "교육활동", ["Q05"]],
    ["D26R4_02", "교직원 문화", "참여·발언·비공식 업무 압력", "조직문화", ["Q01", "Q04", "Q13"]],
    ["D26R4_03", "복무관행", "휴가 사용과 근무 배정의 제약", "복무", ["Q02", "Q03", "Q12", "Q22"]],
    ["D26R4_04", "업무부하", "근무 외 연락·담임 업무·휴식 제약", "업무", ["Q21", "Q23", "Q24", "Q38"]],
    ["D26R4_05", "조직운영", "업무 배정의 불공정과 이의 제기 제약", "조직문화", ["Q06", "Q07", "Q08", "Q09"]],
    ["D26R4_06", "체험학습 관행", "횟수·숙박체험·수련활동 부담", "교육활동", ["Q34", "Q35"]],
    ["D26R4_07", "학교환경", "시설 부족과 급식 부담", "시설", ["Q39", "Q40", "Q41", "Q42"]],
    ["D26R4_08", "학생·학부모 문화", "민원·학생지도 시 공동 지원 부족", "교육활동", ["Q10", "Q11"]],
  ];
  assert.equal(DOMAIN_INDEX_2026.length, 8);
  assert.deepEqual(
    DOMAIN_INDEX_2026.map((d) => [d.key, d.label, d.meaning, d.topic, [...d.items]]),
    expected,
  );
  assert.equal(DOMAIN_INDEX_2026_META.year, 2026);
  assert.equal(DOMAIN_INDEX_2026_META.formula, "2026-DOMAIN-Q50-BURDEN-R4");
  assert.equal(DOMAIN_INDEX_2026_META.edition, "2026:3847:1188");
  assert.equal(DOMAIN_INDEX_2026_META.direction, "높을수록 해당 항목의 교사 부담 증가");
  assert.deepEqual({ ...DOMAIN_INDEX_2026_META.scale }, { min: 0, max: 100 });
  assert.equal(DOMAIN_INDEX_2026_META.minLevel, 1);
  assert.equal(DOMAIN_INDEX_2026_META.authKind, "personal");
  assert.equal(domainIndex2026ByKey("D26R4_08").label, "학생·학부모 문화");
  assert.equal(domainIndex2026ByKey("교직관행"), null); // 라벨이 아니라 key만 받는다
  assert.equal(domainIndex2026ByKey("D26R4_09"), null);
});

test("규칙 매칭: 2026 분야별 지수 질문 → domain_index(개별 학교·분야 key), 기존 문항 규칙과 충돌 없음", () => {
  const cases = [
    ["2026년 해강초 교직관행 지수 알려줘", "D26R4_01", "해강초"],
    ["2026년 해강초 교직원 문화 지수", "D26R4_02", "해강초"],
    ["2026년 해강초 복무관행 점수 알려줘", "D26R4_03", "해강초"],
    ["2026년 해강초 업무부하 지수 알려줘", "D26R4_04", "해강초"],
    ["2026년 해강초 조직운영 지수 알려줘", "D26R4_05", "해강초"],
    ["2026년 해강초 체험학습 관행 지수 알려줘", "D26R4_06", "해강초"],
    ["2026년 해강초 학교환경 지수 알려줘", "D26R4_07", "해강초"],
    ["2026년 해강초 학생·학부모 문화 지수 알려줘", "D26R4_08", "해강초"],
  ];
  for (const [q, key, school] of cases) {
    const r = matchRuleQuery(q, { catalog, resolveAliases: true });
    assert.equal(r.ok, true, q);
    assert.equal(r.query.intent, "domain_index", q);
    assert.equal(r.query.domainKey, key, q);
    assert.equal(r.query.schoolQuery, school, q);
    assert.equal(r.query.year, 2026, q);
    assert.equal(prefersAiPlan(q), false, q); // 규칙이 바로 답한다
  }
  // 분야를 특정하지 않은 「분야별 지수」 → domainKey null
  const summary = matchRuleQuery("2026년 해강초 분야별 지수 알려줘", { catalog, resolveAliases: true });
  assert.equal(summary.ok, true);
  assert.equal(summary.query.intent, "domain_index");
  assert.equal(summary.query.domainKey, null);
  assert.equal(summary.query.schoolQuery, "해강초");
  // 학교 없는 지역 질문 → schoolQuery null(Edge가 개별 학교 단위 안내)
  const region = matchRuleQuery("2026년 부산 분야별 지수 알려줘", { catalog, resolveAliases: true });
  assert.equal(region.ok, true);
  assert.equal(region.query.intent, "domain_index");
  assert.equal(region.query.schoolQuery, null);
  assert.equal(region.query.sido, "부산광역시");
  assert.equal(region.query.domainKey, null);
  // 여러 분야가 함께 잡히면 단정하지 않고 domainKey null(8개 요약)
  const multi = matchRuleQuery("2026년 해강초 교직관행·복무관행 지수 알려줘", { catalog, resolveAliases: true });
  assert.equal(multi.query.intent, "domain_index");
  assert.equal(multi.query.domainKey, null);

  // 기존 문항·미승인 문항 규칙은 그대로다
  const trip = matchRuleQuery("2026년 해강초 체험학습 횟수 알려줘", { catalog, resolveAliases: true });
  assert.equal(trip.query.intent, "school_item");
  assert.equal(trip.query.questionKey, "field_trip_count");
  const sat = matchRuleQuery("2025년 해강초 토요근무 알려줘", { catalog, resolveAliases: true });
  assert.equal(sat.query.intent, "school_item");
  assert.equal(sat.query.questionKey, "saturday_work");
  // 2026 Q37 「업무·복무 관행」 문항(미승인)과 이름이 겹치는 질문은 복무관행 지수로 단정하지 않는다
  const workPractice = matchRuleQuery("2026년 해강초 업무·복무 관행 알려줘", { catalog, resolveAliases: true });
  assert.equal(workPractice.ok, false);
  assert.equal(workPractice.reason, "publication_pending_candidate");
  // 배구지수·수직성 지수 규칙(INDEX_LOOKUP_PATTERN)도 그대로다
  const index = matchRuleQuery("2026년 강원도는 배구지수 몇 위야?", { catalog, resolveAliases: true });
  assert.equal(index.ok, false);
});

test("AI 계획 검증: domain_index — 화이트리스트 key·모르는 domainKey 거절·지역·연도 검증", () => {
  const ok = v({ intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01", sido: null, sigungu: null, year: 2026 });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.plan, {
    intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01", sido: null, sigungu: null, year: 2026,
  });
  const summary = v({ intent: "domain_index", schoolQuery: "해강초", domainKey: null });
  assert.equal(summary.ok, true);
  assert.equal(summary.plan.domainKey, null);
  assert.equal(summary.plan.year, null);
  const noSchool = v({ intent: "domain_index" });
  assert.equal(noSchool.ok, true);
  assert.equal(noSchool.plan.schoolQuery, null);
  assert.equal(noSchool.plan.domainKey, null);
  const withRegion = v({ intent: "domain_index", schoolQuery: "한라초", domainKey: "D26R4_04", sido: "제주특별자치도", sigungu: "제주시", year: 2026 });
  assert.equal(withRegion.ok, true);

  // 모르는 domainKey — key만 받고 라벨·임의 문자열은 거절한다
  assert.equal(v({ intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_09" }).reason, "domain_key_not_allowed");
  assert.equal(v({ intent: "domain_index", schoolQuery: "해강초", domainKey: "교직관행" }).reason, "domain_key_not_allowed");
  assert.equal(v({ intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01; drop table" }).ok, false);
  // 화이트리스트 밖 키·잘못된 학교/지역/연도
  assert.equal(v({ intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01", sql: "select 1" }).reason, "unexpected_key");
  assert.equal(v({ intent: "domain_index", schoolQuery: "2025학년도", domainKey: "D26R4_01" }).reason, "school_query_invalid");
  assert.equal(v({ intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01", sido: "평양" }).reason, "sido_not_allowed");
  assert.equal(v({ intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01", sigungu: "연제구" }).reason, "sido_not_allowed");
  assert.equal(v({ intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01", sido: "부산광역시", sigungu: "강남" }).reason, "sigungu_invalid");
  assert.equal(v({ intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01", year: 2026.5 }).reason, "year_invalid");
  // null 여분 키는 무시한다
  assert.equal(v({ intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01", questionKey: null }).ok, true);
});

test("문맥(plan_context)은 domainKey를 보존·검증하고, domain_index 후속 질문은 AI 계획을 우선한다", () => {
  const ctx = planContextFromQuery({
    intent: "domain_index", schoolQuery: "해강초등학교", domainKey: "D26R4_01", sido: "부산광역시", year: 2026, evil: "x",
  });
  assert.deepEqual(ctx, {
    intent: "domain_index", year: 2026, sido: "부산광역시", schoolQuery: "해강초등학교", domainKey: "D26R4_01",
  });
  const clean = sanitizePlanContext({ intent: "domain_index", domainKey: "D26R4_01", evil: "x" }, { catalog });
  assert.deepEqual(clean, { intent: "domain_index", domainKey: "D26R4_01" });
  const bad = sanitizePlanContext({ intent: "domain_index", domainKey: "D26R4_99" }, { catalog });
  assert.equal(bad.domainKey, undefined);
  assert.equal(bad.intent, "domain_index");
  // 후속 질문(분야만 바꿈·전체 요약)은 문맥을 이어 AI 해석으로 간다
  const context = { intent: "domain_index", schoolQuery: "해강초등학교", domainKey: "D26R4_01", sido: "부산" };
  assert.equal(prefersAiPlan("그럼 복무관행은?", context), true);
  assert.equal(prefersAiPlan("분야별 지수는?", context), true);
  assert.equal(prefersAiPlan("그럼 작년에는?", context), true);
});

test("안내 문구 정정: 2026은 분야별 지수 8종만 개인 참여코드 Lv.1 이상 공개, 문항별 결과는 아직 공개 전", () => {
  assert.match(INTERPRETATION_NOTICES.service_scope, /2026년 분야별 지수 8종\(개인 참여코드 Lv\.1 이상, 개별 학교 단위\)/);
  assert.match(INTERPRETATION_NOTICES.service_scope, /2026년 문항별 결과는 아직 공개 전입니다/);
  assert.match(INTERPRETATION_NOTICES.index_not_provided, /2026년 분야별 지수 8종/);
  assert.match(INTERPRETATION_NOTICES.index_not_provided, /지역별 지수 비교나 순위는 만들지 않습니다/);
  assert.match(INTERPRETATION_NOTICES.index_not_provided, /순위·등급이 아니며 높을수록/);
  assert.match(INTERPRETATION_NOTICES.level_policy, /2026년 분야별 지수 8종은 개인 참여코드 Lv\.1 이상에서만/);
  // 필드 FAQ 추가(2026-12-23): 줄 세우기 우려·배구 안 하는 학교·소표본·자료 오류·지역 분석 안내
  assert.ok(SERVICE_FAQ.length >= 16);
  for (const id of ["not-a-ranking", "volleyball-name", "small-sample", "wrong-data", "region-analysis"]) {
    assert.ok(SERVICE_FAQ.some((f) => f.id === id), id);
  }
  const locked = SERVICE_FAQ.find((f) => f.id === "locked-data");
  assert.match(locked.answer, /2026년은 분야별 지수 8종/);
  assert.match(locked.answer, /2026년 문항별 결과는 아직 공개 전/);
  assert.match(SERVICE_FAQ.find((f) => f.id === "levels").answer, /2026년 분야별 지수 8종은 개인 참여코드로 인증한 Lv\.1 이상/);

  // 문항 카탈로그의 2026 항목은 그대로 unpublished — 지수 공개를 이유로 문항을 승격하지 않는다
  const y2026 = FULL_QUESTION_CATALOG.filter((q) => q.yearIds?.[2026]).map((q) => q.yearIds[2026]);
  assert.ok(y2026.length >= 50);
  assert.equal(y2026.every((e) => e.publicationStatus === "unpublished"), true);
});

/* ------------------------------------------------------------------ *
 * Edge 하네스 (실제 index.ts 구동, 합성 스냅샷 + 모의 AI)
 * ------------------------------------------------------------------ */

test("Edge Lv.0: 규칙 경로 2026 분야별 지수는 level_locked(required_level 1), 학교·RPC 조회 없음·차감 없음", async () => {
  setUsage(0, 5);
  const r = await askEdge("2026년 해강초 교직관행 지수 알려줘", { level: 0 });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "level_locked");
  assert.equal(r.data.intent, "domain_index");
  assert.equal(r.data.required_level, 1);
  assert.match(r.data.message, /개인 참여코드/);
  assert.match(r.data.message, /Lv\.1/);
  assert.equal(getUsage().used, 0);
  assert.equal(r.data.remaining, 5);
  assert.equal(r.data.limit, 5);
  assert.equal(schoolLookupCalls().length, 0);
  assert.equal(rpcCalls().length, 0);
  const body = JSON.stringify(r.data);
  for (const leak of ["해강초", "37.5", "D26R4_01"]) assert.equal(body.includes(leak), false, leak);
});

test("Edge Lv.0: AI 해석 경로(domain_index 계획)로 들어가도 level_locked로 닫고 차감한 한도를 돌려준다", async () => {
  setUsage(0, 5);
  const q = "2026년 해강초 교직관행 지수가 작년보다 올랐어?";
  setAiOutput(q, { intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01", sido: null, sigungu: null, year: 2026 });
  const r = await askEdge(q, { level: 0 });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "level_locked");
  assert.equal(r.data.intent, "domain_index");
  assert.equal(r.data.required_level, 1);
  assert.equal(getUsage().used, 0); // AI 해석에서 1회 차감됐다가 환불
  assert.equal(r.data.remaining, 5);
  assert.equal(rpcCalls().length, 0);
  assert.equal(schoolLookupCalls().length, 0);
});

test("Edge Lv.1 개인참여코드: 2026 분야별 지수 한 분야를 beagu_domain50_member_read로 읽어 답한다", async () => {
  setUsage(0, 15);
  const q = "2026년 해강초 교직관행 지수 알려줘";
  setAnswerText(q, "2026년 해강초등학교의 「교직관행」 분야별 지수는 37.5점입니다. 0~100 참고값이며 높을수록 교사 부담이 크고, 순위·등급이 아닙니다. school-report.html?school_id=SYN-BS-01 에서 확인할 수 있습니다.");
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "domain_index");
  assert.equal(r.data.year, 2026);
  assert.equal(r.data.domain_key, "D26R4_01");
  assert.equal(r.data.domain_label, "교직관행");
  assert.equal(r.data.domain_meaning, "기존 관행을 따르라는 압력");
  assert.equal(r.data.domain_topic, "교육활동");
  assert.equal(r.data.value, 37.5);
  assert.equal(r.data.unit, "점");
  assert.deepEqual(r.data.scale, { min: 0, max: 100 });
  assert.equal(r.data.direction, "높을수록 해당 항목의 교사 부담 증가");
  assert.equal(r.data.school_id, "SYN-BS-01");
  assert.equal(r.data.school_name, "해강초등학교");
  assert.equal(r.data.region, "부산");
  assert.equal(r.data.school_url, "school-report.html?school_id=SYN-BS-01");
  assert.deepEqual(r.data.evidence, {
    source: "beagu_domain50_member_read(APPROVED)", year: 2026,
    formula: "2026-DOMAIN-Q50-BURDEN-R4", edition: "2026:3847:1188",
  });
  assert.equal(r.data.answer_text_source, "ai");
  assert.deepEqual(r.data.answer_links, [
    { label: "해강초등학교 학교 리포트", href: "school-report.html?school_id=SYN-BS-01" },
  ]);
  assert.ok(r.data.message.includes("37.5점"));

  // 템플릿 문장(답변 문장 AI가 없을 때)에도 해석 경계 문구가 모두 들어간다
  resetEdgeHarness();
  setUsage(0, 15);
  const rt = await askEdge(q, { level: 1 });
  assert.equal(rt.data.answer_text_source, "template");
  for (const frag of ["해강초등학교", "「교직관행」", "37.5점", "0~100 참고값", "높을수록", "순위·등급이 아니고", "연도 간 직접 비교할 수 없으며", "2023~2025년 문항별 결과와는 다른 지수"]) {
    assert.ok(rt.data.message.includes(frag), frag);
  }
  assert.equal(getUsage().used, 0); // 규칙 경로는 한도를 차감하지 않는다

  // RPC 이름·인자(p_token_hash=세션 토큰 sha256, p_school, p_level)와 비노출
  const rpc = rpcCalls();
  assert.equal(rpc.length, 1);
  assert.deepEqual(JSON.parse(rpc[0].body), {
    p_token_hash: TOKEN_HASH, p_school: "SYN-BS-01", p_level: 1,
  });
  // 학교 조회가 RPC보다 먼저
  const lookupIdx = getCalls().findIndex((c) => c.url.includes("/rest/v1/schools?"));
  const rpcIdx = getCalls().findIndex((c) => c.url.includes("beagu_domain50_member_read"));
  assert.ok(lookupIdx >= 0 && lookupIdx < rpcIdx);
  // 토큰 해시는 응답·AI 프롬프트·질문 기록에 남지 않는다
  assert.equal(JSON.stringify(r.data).includes(TOKEN_HASH), false);
  assert.equal(JSON.stringify(getAnswerPrompts()).includes(TOKEN_HASH), false);
  const questionLog = getCalls().find((c) => c.url.includes("/rest/v1/qa_questions"));
  assert.ok(questionLog);
  assert.equal(String(questionLog.body).includes(TOKEN_HASH), false);
  assert.equal(String(questionLog.body).includes(TOKEN), false);
});

test("Edge Lv.1: 값 0·100 경계와 분야 생략 요약(공개 승인 분야만), 승인 안 된 분야는 수치 없이 안내", async () => {
  setUsage(0, 15);
  const zero = await askEdge("2026년 해강초 학교환경 지수 알려줘", { level: 1 });
  assert.equal(zero.data.status, "answered");
  assert.equal(zero.data.value, 0);
  assert.ok(zero.data.message.includes("0점"));
  assert.equal(JSON.stringify(zero.data).includes("null점"), false);

  const hundred = await askEdge("2026년 해강초 학생·학부모 문화 지수 알려줘", { level: 1 });
  assert.equal(hundred.data.status, "answered");
  assert.equal(hundred.data.value, 100);
  assert.ok(hundred.data.message.includes("100점"));

  const summary = await askEdge("2026년 해강초 분야별 지수 알려줘", { level: 1 });
  assert.equal(summary.data.status, "answered");
  assert.equal(summary.data.intent, "domain_index");
  assert.deepEqual(summary.data.domains.map((d) => d.key), [
    "D26R4_01", "D26R4_02", "D26R4_03", "D26R4_05", "D26R4_06", "D26R4_07", "D26R4_08",
  ]); // 해강초 합성값에는 D26R4_04(업무부하)가 없다
  const byKey = Object.fromEntries(summary.data.domains.map((d) => [d.key, d.value]));
  assert.equal(byKey.D26R4_01, 37.5);
  assert.equal(byKey.D26R4_07, 0);
  assert.equal(byKey.D26R4_08, 100);
  assert.match(summary.data.message, /교직관행 37\.5점/);
  assert.match(summary.data.message, /학교환경 0점/);
  assert.match(summary.data.message, /학생·학부모 문화 100점/);
  assert.equal(summary.data.message.includes("업무부하"), false);
  assert.equal("domain_key" in summary.data, false);

  // 그 학교에 공개 승인되지 않은 분야 — 수치 없이 공개 분야를 알려 준다
  const missing = await askEdge("2026년 해강초 업무부하 지수 알려줘", { level: 1 });
  assert.equal(missing.data.status, "clarify");
  assert.equal(missing.data.intent, "domain_index");
  assert.match(missing.data.message, /「업무부하」 분야별 지수는 공개 승인된 값이 없습니다/);
  assert.match(missing.data.message, /교직관행/);
  assert.equal(missing.data.available_domains.length, 7);
  assert.equal("value" in missing.data, false);
  assert.equal("domains" in missing.data, false);
});

test("Edge: 학교 없는 질문·없는 학교·동명이교는 수치 없이 clarify, AI 경로였다면 환불한다", async () => {
  setUsage(0, 15);
  const region = await askEdge("2026년 부산 분야별 지수 알려줘", { level: 1 });
  assert.equal(region.data.status, "clarify");
  assert.equal(region.data.intent, "domain_index");
  assert.match(region.data.message, /개별 학교 단위로만 제공합니다/);
  assert.equal(schoolLookupCalls().length, 0);
  assert.equal(rpcCalls().length, 0);

  const none = await askEdge("2026년 없는초등학교 교직관행 지수 알려줘", { level: 1 });
  assert.equal(none.data.status, "clarify");
  assert.match(none.data.message, /찾지 못했습니다/);
  assert.equal(rpcCalls().length, 0);

  const multiple = await askEdge("2026년 중앙초 교직관행 지수 알려줘", { level: 1 });
  assert.equal(multiple.data.status, "clarify");
  assert.match(multiple.data.message, /같은 이름의 학교가 여러 곳입니다/);
  assert.equal(multiple.data.clarify_options.length, 2);
  assert.equal(rpcCalls().length, 0);

  // AI 해석 경로로 차감된 뒤 clarify가 되면 환불된다
  resetEdgeHarness();
  setUsage(0, 15);
  const q = "2026년 없는초등학교 교직관행 지수가 작년보다 올랐어?";
  setAiOutput(q, { intent: "domain_index", schoolQuery: "없는초등학교", domainKey: "D26R4_01", sido: null, sigungu: null, year: 2026 });
  const aiClarify = await askEdge(q, { level: 1 });
  assert.equal(aiClarify.data.status, "clarify");
  assert.equal(getUsage().used, 0);
  assert.equal(aiClarify.data.remaining, 15);
});

test("Edge: 공통참여코드 Lv.1과 관리자 Bearer는 2026 분야별 지수를 학교 조회 전에 차단한다", async () => {
  setSessionAuthKind("shared");
  setUsage(0, 15);
  const shared = await askEdge("2026년 해강초 교직관행 지수 알려줘", { level: 1 });
  assert.equal(shared.http, 200);
  assert.equal(shared.data.status, "level_locked");
  assert.equal(shared.data.intent, "domain_index");
  assert.equal(shared.data.required_level, 1);
  assert.match(shared.data.message, /개인 참여코드/);
  assert.equal(getUsage().used, 0);
  assert.equal(schoolLookupCalls().length, 0);
  assert.equal(rpcCalls().length, 0);
  assert.equal(JSON.stringify(shared.data).includes("해강초"), false);

  // 관리자 JWT(Lv.2)는 개인 참여코드 세션 토큰이 없어 같은 RPC를 못 부른다 → 같은 잠금 안내
  resetEdgeHarness();
  setAdminEnabled(true);
  setUsage(0, 100);
  const admin = await askEdge("2026년 해강초 교직관행 지수 알려줘", { level: 0, authUser: true });
  assert.equal(admin.data.auth_kind, "admin");
  assert.equal(admin.data.status, "level_locked");
  assert.equal(admin.data.intent, "domain_index");
  assert.equal(admin.data.required_level, 1);
  assert.match(admin.data.message, /개인 참여코드/);
  assert.equal(getUsage().used, 0);
  assert.equal(schoolLookupCalls().length, 0);
  assert.equal(rpcCalls().length, 0);
});

test("Edge: RPC null은 공개 승인값 없음 안내(clarify), 전송 오류는 503과 환불, 2026년이 아닌 연도는 기준 안내", async () => {
  setUsage(0, 15);
  // 가람초(SYN-BS-02)는 합성 분야별 지수가 없다 → RPC null
  const none = await askEdge("2026년 가람초 교직관행 지수 알려줘", { level: 1 });
  assert.equal(none.http, 200);
  assert.equal(none.data.status, "clarify");
  assert.equal(none.data.intent, "domain_index");
  assert.match(none.data.message, /공개 승인값을 확인할 수 없습니다/);
  assert.match(none.data.message, /개인 참여코드 Lv\.1 이상/);
  assert.equal("value" in none.data, false);
  assert.equal(getUsage().used, 0);

  // 전송 오류 — AI 경로에서 차감한 1회를 환불한다
  resetEdgeHarness();
  setUsage(0, 15);
  setDomainRpcStatus(503);
  const q = "2026년 해강초 교직관행 지수가 작년보다 올랐어?";
  setAiOutput(q, { intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01", sido: null, sigungu: null, year: 2026 });
  const err = await askEdge(q, { level: 1 });
  assert.equal(err.http, 503);
  assert.equal(err.data.status, "error");
  assert.match(err.data.message, /불러오지 못했/);
  assert.equal(getUsage().used, 0);
  assert.equal(err.data.remaining, 15);

  // 2026년이 아닌 연도
  resetEdgeHarness();
  setUsage(0, 15);
  const wrongYear = await askEdge("2025년 해강초 교직관행 지수 알려줘", { level: 1 });
  assert.equal(wrongYear.data.status, "clarify");
  assert.match(wrongYear.data.message, /2026년 기준으로만 제공합니다/);
  assert.equal(rpcCalls().length, 0);
});

test("Edge AI 계획: 검증 통과한 domain_index는 답하고(한도 1회 차감), 모르는 domainKey는 clarify로 환불한다", async () => {
  setUsage(0, 15);
  const q = "2026년 해강초 교직관행 지수가 작년보다 올랐어?";
  setAiOutput(q, { intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_01", sido: null, sigungu: null, year: 2026 });
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "domain_index");
  assert.equal(r.data.value, 37.5);
  assert.equal(getUsage().used, 1);
  assert.deepEqual(JSON.parse(rpcCalls()[0].body), { p_token_hash: TOKEN_HASH, p_school: "SYN-BS-01", p_level: 1 });
  // 해석 프롬프트에 2026 분야별 지수 8종 목록·의도 안내가 실린다
  const prompt = getPrompt();
  assert.equal(prompt.user.domain_index_2026.length, 8);
  assert.equal(prompt.user.domain_index_2026[0].key, "D26R4_01");
  assert.equal(prompt.user.domain_index_2026[0].label, "교직관행");
  assert.equal(prompt.user.domain_index_2026[0].year, 2026);
  assert.match(prompt.system, /domain_index\(2026년 분야별 지수 8종/);
  assert.match(prompt.system, /D26R4_01 교직관행/);
  assert.equal(JSON.stringify(prompt.user).includes(TOKEN_HASH), false);

  // 모르는 domainKey → validateAiPlan 거절 → clarify + 차감 환불, RPC 호출 없음
  resetEdgeHarness();
  setUsage(0, 15);
  setAiOutput(q, { intent: "domain_index", schoolQuery: "해강초", domainKey: "D26R4_99", sido: null, sigungu: null, year: 2026 });
  const bad = await askEdge(q, { level: 1 });
  assert.equal(bad.http, 200);
  assert.equal(bad.data.status, "clarify");
  assert.equal(getUsage().used, 0);
  assert.equal(bad.data.remaining, 15);
  assert.equal(rpcCalls().length, 0);
  assert.equal(JSON.stringify(bad.data).includes("D26R4_99"), false);

  // Lv.2 개인참여코드 세션은 같은 RPC를 p_level 2로 부른다
  resetEdgeHarness();
  setSessionLevel(2);
  setUsage(0, 40);
  const r2 = await askEdge("2026년 한라초 업무부하 지수 알려줘", { level: 2 });
  assert.equal(r2.data.status, "answered");
  assert.equal(r2.data.value, 75.5);
  assert.equal(r2.data.domain_key, "D26R4_04");
  assert.equal(JSON.parse(rpcCalls()[0].body).p_level, 2);
  assert.equal(JSON.parse(rpcCalls()[0].body).p_school, "SYN-JJ-01");
  assert.equal(getUsage().used, 0); // 규칙 경로
});

test("소스 계약: 2026 분야별 지수 경로 — RPC 이름·인자, 개인 참여코드 세션 게이트, 토큰 해시 비기록, 잠금·환불", () => {
  const src = readFileSync(
    new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url),
    "utf8",
  );
  // RPC 이름과 명명 인자
  assert.match(src, /callRpcChecked<unknown>\("beagu_domain50_member_read", \{\s*p_token_hash: caller\.tokenSha256,\s*p_school: school\.school_id,\s*p_level: userLevel,\s*\}\)/);
  // 개인 참여코드(personal) 세션만 — 공통참여코드·관리자·Lv.0 제외
  const gateAt = src.indexOf("function hasPersonalDomainSession(caller: Caller): boolean {");
  assert.ok(gateAt > 0);
  const gate = src.slice(gateAt, src.indexOf("function validatedDomain50Items", gateAt));
  assert.match(gate, /caller\.kind === "session" && caller\.authKind === "personal"/);
  assert.match(gate, /\^\[0-9a-f\]\{64\}\$/);
  // 레벨·세션 잠금이 학교 조회·RPC보다 먼저다
  const lockAt = src.indexOf("if (userLevel < 1 || !hasPersonalDomainSession(caller)) return await finishLocked();");
  const lookupAt = src.indexOf("const lookup = await findSchools(schoolQuery, query.sido ?? null, query.sigungu ?? null);");
  const rpcAt = src.indexOf("const rpc = await callRpcChecked<unknown>(\"beagu_domain50_member_read\"");
  assert.ok(lockAt > 0 && lookupAt > lockAt && rpcAt > lookupAt);
  // 잠금·안내·오류 모든 분기에 환불 경로
  for (const fn of ["finishClarify", "finishError", "finishLocked"]) {
    const at = src.indexOf("const " + fn + " = async");
    assert.ok(at > 0, fn);
    assert.match(src.slice(at, at + 900), /await refundIfCharged\(caller, input\.dailyLimit, input\.charged, usageFields\);/);
  }
  // 세션 토큰 해시는 질문 기록(recordQuestion)에 들어가지 않는다
  const recAt = src.indexOf("async function recordQuestion(");
  const rec = src.slice(recAt, src.indexOf("/* ------", recAt));
  assert.equal(rec.includes("tokenSha256"), false);
  assert.equal(rec.includes("token_hash"), false);
  // 해석 경로도 domain_index를 받아 같은 처리로 보낸다
  assert.match(src, /if \(intent === "domain_index"\) \{\s*return await answerDomainIndex\(/);
  assert.match(src, /if \(query\.intent === "domain_index"\) \{\s*return await answerDomainIndex\(/);
  // 2026 문항을 승격하지 않고 분야별 지수만 공개한다는 안내가 프롬프트에 있다
  assert.match(src, /2026년은 분야별 지수 8종\(\$\{domainLabels\}\)만 개인 참여코드 Lv\.1 이상에서 개별 학교 단위로 공개되어 있고, 2026년 문항별 결과는 아직 공개 전/);
  // core 사본 동기화
  const copy = readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/core.mjs", import.meta.url), "utf8");
  const source = readFileSync(new URL("../js/school-qa-core.mjs", import.meta.url), "utf8");
  assert.equal(copy, source);
});
