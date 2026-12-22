// 2026-12-22 실사용 버그 3건 회귀 테스트 — 동명 학교 선택지·시도+학교명 규칙·AI 안내문 검증
// 실행: node --test tests/school-qa-school-clarify-fixes.test.mjs
//   * (a) sigunguFromAddress가 「시」를 시군구로 잡는다(강원특별자치도 춘천시 …).
//   * (b) 「강원 남산초등학교」·「강원 춘천시 남산초등학교」가 school_info 규칙으로 매칭된다.
//   * (c) 동명 학교 선택지가 정렬·중복 제거되고 최대 10곳만 나온다.
//   * (d) AI 안내문이 「안녕하세요」 같은 인사말뿐이면 같은 제공자에 재요청(총 2회)하고, 두 번 다 저품질일 때만 고정 대체 문구(reply_source fallback)로 떨어진다.
// 합성 스냅샷·모의 AI만 사용한다(운영 DB·네트워크 없음).
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  FULL_QUESTION_CATALOG,
  matchRuleQuery,
  prefersAiPlan,
} from "../js/school-qa-core.mjs";
import {
  askEdge,
  initEdgeHarness,
  resetEdgeHarness,
  setAssistantReply,
  setAiOutput,
  getUsage,
  getAssistantPrompts,
  getAssistantSystems,
  getCalls,
  snapshotState,
} from "./helpers/school-qa-edge-harness.mjs";

const src = readFileSync(
  new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url),
  "utf8",
);

before(initEdgeHarness);
beforeEach(resetEdgeHarness);

const ask = async (q, opts = {}) => (await askEdge(q, { level: 0, ...opts })).data;
const rule = (q) => matchRuleQuery(q, { catalog: FULL_QUESTION_CATALOG, resolveAliases: true });

/* ------------------------------------------------------------------ *
 * core 규칙 매칭 (b)
 * ------------------------------------------------------------------ */

test("시도+학교명: 「강원 남산초등학교」·「강원 춘천시 남산초등학교」가 school_info 규칙이 된다", () => {
  const gangwon = rule("강원 남산초등학교");
  assert.equal(gangwon.ok, true);
  assert.equal(gangwon.source, "rule");
  assert.equal(gangwon.query.intent, "school_info");
  assert.equal(gangwon.query.sido, "강원특별자치도");
  assert.equal(gangwon.query.sigungu, null);
  assert.equal(gangwon.query.schoolQuery, "남산초등학교");
  assert.equal(gangwon.query.questionKey, null);

  // 두 번째 질문(선택지 칩)은 시군구까지 잡혀 1곳으로 좁혀진다
  const chuncheon = rule("강원 춘천시 남산초등학교");
  assert.equal(chuncheon.ok, true);
  assert.equal(chuncheon.query.intent, "school_info");
  assert.equal(chuncheon.query.sido, "강원특별자치도");
  assert.equal(chuncheon.query.sigungu, "춘천시");
  assert.equal(chuncheon.query.schoolQuery, "남산초등학교");

  const gangneung = rule("강원도 강릉시 남산초등학교");
  assert.equal(gangneung.query.sigungu, "강릉시");
  assert.equal(gangneung.query.sido, "강원특별자치도");

  // 시도만 덧붙인 다른 지역도 같다
  for (const [q, sido] of [["부산 해강초", "부산광역시"], ["제주 한라초", "제주특별자치도"]]) {
    const m = rule(q);
    assert.equal(m.ok, true, q);
    assert.equal(m.query.intent, "school_info", q);
    assert.equal(m.query.sido, sido, q);
  }
});

test("시도+학교명: 문항 키워드·다른 낱말·기존 규칙과 충돌하지 않는다", () => {
  // 문항 키워드가 있으면 school_item이 먼저다
  const item = rule("강원 남산초등학교 친목회 있어?");
  assert.equal(item.ok, true);
  assert.equal(item.query.intent, "school_item");
  assert.equal(item.query.questionKey, "social_club");
  assert.equal(item.query.sido, "강원특별자치도");

  // 학교 이름·지역 말고 다른 낱말이 남으면 기본정보로 단정하지 않는다
  assert.equal(rule("강원 남산초등학교 알지?").reason, "question_missing");
  assert.equal(rule("해강초 알지?").reason, "question_missing");

  // 기존 규칙 회귀
  const sat = rule("강원 해강초 2024년 토요일 근무 알려줘");
  assert.equal(sat.query.intent, "school_item");
  assert.equal(sat.query.year, 2024);
  assert.equal(sat.query.questionKey, "saturday_work");
  assert.equal(rule("강원도의 학교들").query.intent, "region_schools");
  assert.equal(rule("부산 해운대구 초등학교 친목회 목록 알려줘").query.intent, "list");
  const domain = rule("2026년 해강초 교직관행 지수 알려줘");
  assert.equal(domain.query.intent, "domain_index");
  assert.equal(domain.query.domainKey, "D26R4_01");
  assert.equal(rule("강원도 학교들의 수직성 지수 알려줘").reason, "ai_plan_preferred");
  assert.equal(rule("해강초랑 한라초 조퇴 구두보고 비교해줘").reason, "school_ambiguous");

  // AI 우선 신호(비교·지수)와 시도+학교명 질문은 겹치지 않는다
  assert.equal(prefersAiPlan("강원 남산초등학교"), false);
  assert.equal(prefersAiPlan("강원 춘천시 남산초등학교"), false);
  assert.equal(prefersAiPlan("해강초랑 한라초 조퇴 구두보고 비교해줘"), true);
});

/* ------------------------------------------------------------------ *
 * 동명 학교 선택지·목록 (a)(c)
 * ------------------------------------------------------------------ */

test("Edge: 「남산초」는 시군구 라벨이 서로 다른 선택지 4개로 되묻고 한도를 차감하지 않는다", async () => {
  const d = await ask("남산초");
  assert.equal(d.status, "clarify");
  assert.equal(d.reply_source, undefined); // schoolClarify: AI 안내문을 쓰지 않는다
  assert.match(d.message, /^같은 이름의 학교가 여러 곳입니다\. 지역명을 함께 적어 다시 물어봐 주세요: /);
  // 시도·학교명·지원청 순 정렬, 시군구(시 포함) 라벨
  assert.deepEqual(d.clarify_options, [
    "강원 강릉시 남산초등학교",
    "강원 춘천시 남산초등학교",
    "강원 홍천군 남산초등학교",
    "부산 금정구 남산초등학교",
  ]);
  assert.equal(new Set(d.clarify_options).size, d.clarify_options.length);
  assert.equal(getUsage().used, 0);
  assert.equal(getAssistantPrompts().length, 0);
});

test("Edge: 「강원 남산초등학교」는 규칙 school_info로 3곳을 되묻고(강원 지역 안내) 칩을 누르면 그 학교로 답한다", async () => {
  const d = await ask("강원 남산초등학교");
  assert.equal(d.status, "clarify");
  assert.match(d.message, /^강원 지역에 같은 이름의 학교가 여러 곳입니다\./);
  assert.deepEqual(d.clarify_options, [
    "강원 강릉시 남산초등학교",
    "강원 춘천시 남산초등학교",
    "강원 홍천군 남산초등학교",
  ]);
  // 규칙 경로 — AI 해석·안내문 호출 없음, 한도 차감 없음
  assert.equal(getAssistantPrompts().length, 0);
  assert.equal(getUsage().used, 0);

  // 선택지 칩(시군구 포함)을 그대로 다시 묻는다 — 1곳으로 좁혀져 기본정보로 답한다
  for (const [option, addressPart] of [
    ["강원 춘천시 남산초등학교", "춘천시 남산로 1"],
    ["강원 강릉시 남산초등학교", "강릉시 남산로 2"],
    ["강원 홍천군 남산초등학교", "홍천군 남산로 3"],
  ]) {
    resetEdgeHarness();
    const r = await ask(option);
    assert.equal(r.status, "answered", option);
    assert.equal(r.intent, "school_info", option);
    assert.equal(r.school_name, "남산초등학교", option);
    assert.ok(r.address.includes(addressPart), option);
    assert.equal(getUsage().used, 0, option);
    assert.equal(getAssistantPrompts().length, 0, option);
  }
});

test("Edge: 기존 시군구(구) 라벨은 그대로 나온다 — 부산 금정구·대구 중구·울산 남구", async () => {
  const snap = snapshotState();
  const base = snap.schools.find((s) => s.school_id === "SYN-BS-08");
  snap.schools.push(
    { ...base, school_id: "SYN-DG-01", school_name: "대구남산초등학교", sido_standard: "대구", sido_name: "대구광역시", sigungu: "중구", support_office: "대구동부교육지원청", address: "대구광역시 중구 국채보상로 1" },
    { ...base, school_id: "SYN-UL-01", school_name: "남산초등학교", sido_standard: "울산", sido_name: "울산광역시", sigungu: "남구", support_office: "강남교육지원청", address: "울산광역시 남구 삼산로 1" },
  );
  const d = await ask("남산초");
  assert.equal(d.status, "clarify");
  assert.equal(new Set(d.clarify_options).size, d.clarify_options.length);
  for (const label of [
    "대구 중구 대구남산초등학교",
    "울산 남구 남산초등학교",
    "부산 금정구 남산초등학교",
    "강원 춘천시 남산초등학교",
  ]) {
    assert.ok(d.clarify_options.includes(label), label);
  }
  assert.equal(d.clarify_options.length, 6);

  resetEdgeHarness();
  const center = await ask("중앙초");
  assert.deepEqual(center.clarify_options, [
    "부산 동래구 중앙초등학교",
    "서울 종로구 중앙초등학교",
  ]);
});

test("Edge: 선택지가 정렬되고 최대 10곳만 나오며 조회는 order·limit 30을 보낸다", async () => {
  const snap = snapshotState();
  const base = snap.schools.find((s) => s.school_id === "SYN-BS-01");
  const rows = [];
  for (let i = 0; i < 12; i += 1) {
    const sido = i % 3 === 0 ? "부산" : i % 3 === 1 ? "서울" : "경기";
    const sidoName = i % 3 === 0 ? "부산광역시" : i % 3 === 1 ? "서울특별시" : "경기도";
    const sigungu = i % 3 === 0 ? "연제구" : i % 3 === 1 ? "강남구" : "성남시";
    rows.push({
      ...base,
      school_id: `SYN-SORT-${String(i).padStart(2, "0")}`,
      school_name: "새길초등학교",
      sido_standard: sido, sido_name: sidoName, sigungu,
      support_office: `${sigungu}교육지원청`,
      address: `${sidoName} ${sigungu} 새길로 ${100 - i}`,
    });
  }
  // 뒤섞인 순서로 넣는다(서버 order가 없어도 클라이언트가 정렬하는지)
  snap.schools.push(...rows.reverse());

  const d = await ask("새길초");
  assert.equal(d.status, "clarify");
  assert.equal(d.clarify_options.length, 10);
  assert.equal(new Set(d.clarify_options).size, 10);
  const sorted = [...d.clarify_options].sort();
  assert.deepEqual(d.clarify_options, sorted);
  // 경기 → 부산 → 서울 (시도 코드 순), 12곳 중 앞 10곳
  assert.equal(d.clarify_options.filter((o) => o.startsWith("경기 ")).length, 4);
  assert.equal(d.clarify_options.filter((o) => o.startsWith("부산 ")).length, 4);
  assert.equal(d.clarify_options.filter((o) => o.startsWith("서울 ")).length, 2);

  const call = getCalls().find((c) => c.url.includes("/rest/v1/schools?"));
  const params = new URL(call.url).searchParams;
  assert.equal(params.get("limit"), "30");
  assert.equal(params.get("order"), "sido_standard.asc,school_name.asc,support_office.asc,address.asc");
  assert.equal(params.get("school_name"), "ilike.*새길초*");
});

test("Edge: 라벨이 겹치면 지원청·주소를 덧붙여 선택지가 서로 달라지고, 세종특별자치시는 시군구로 오인하지 않는다", async () => {
  const snap = snapshotState();
  const base = snap.schools.find((s) => s.school_id === "SYN-GW-06");
  // 같은 사도·같은 주소의 동명 학교 2곳(라벨이 같아짐) → 지원청을 덧붙인다
  snap.schools.push(
    { ...base, school_id: "SYN-DUP-01", support_office: "춘천교육지원청", address: "강원특별자치도 춘천시 같은골 1" },
    { ...base, school_id: "SYN-DUP-02", support_office: "원주교육지원청", address: "강원특별자치도 춘천시 같은골 1" },
  );
  // remove the original 춘천 남산초 so only the duplicated pair remains
  snap.schools = snap.schools.filter((s) => s.school_id !== "SYN-GW-06");
  const dup = await ask("강원 춘천시 남산초등학교");
  assert.equal(dup.status, "clarify");
  assert.equal(dup.clarify_options.length, 2);
  assert.equal(new Set(dup.clarify_options).size, 2);
  assert.ok(dup.clarify_options.some((o) => o.includes("춘천교육지원청")), "office label 1");
  assert.ok(dup.clarify_options.some((o) => o.includes("원주교육지원청")), "office label 2");

  // 세종특별자치시 주소 — 「세종특별자치시」를 시군구 라벨로 붙이지 않는다
  resetEdgeHarness();
  const snap2 = snapshotState();
  const base2 = snap2.schools.find((s) => s.school_id === "SYN-SE-01");
  snap2.schools.push(
    { ...base2, school_id: "SYN-SJ-01", school_name: "누리초등학교", sido_standard: "세종", sido_name: "세종특별자치시", sigungu: null, support_office: "세종특별자치시교육청", address: "세종특별자치시 한누리대로 2130" },
    { ...base2, school_id: "SYN-SJ-02", school_name: "누리초등학교", sido_standard: "세종", sido_name: "세종특별자치시", sigungu: null, support_office: "세종특별자치시교육청", address: "세종특별자치시 한누리대로 2132" },
  );
  const sj = await ask("누리초");
  assert.equal(sj.status, "clarify");
  assert.equal(sj.clarify_options.length, 2);
  assert.equal(new Set(sj.clarify_options).size, 2);
  for (const opt of sj.clarify_options) {
    assert.ok(opt.startsWith("세종 누리초등학교"), opt);
    assert.equal(opt.includes("세종특별자치시 누리초"), false, opt);
  }
});

/* ------------------------------------------------------------------ *
 * AI 안내문 검증 (d)
 * ------------------------------------------------------------------ */

const ASSISTANT_RETRY_NOTE_PART = "이전 응답은 인사말뿐이거나 너무 짧았습니다";
const FALLBACK_TEXT_RE = /(질문|문항|자료|연도|예시)/;

function assertFallbackReply(d, label = "") {
  assert.equal(d.reply_source, "fallback", label);
  assert.equal(d.clarify_question, d.assistant_reply, label);
  assert.ok(Array.from(d.assistant_reply).length >= 15, label);
  assert.match(d.assistant_reply, FALLBACK_TEXT_RE, label);
  assert.equal(d.assistant_reply.includes("안녕하세요"), false, label);
}

test("Edge: AI 안내문이 인사말뿐이면 같은 제공자에 재요청하고, 두 번 다 저품질이면 고정 대체 문구(reply_source fallback)로 바꿔 안내한다", async () => {
  for (const bad of ["안녕하세요", "네", "죄송합니다", "네, 알겠습니다.", "안녕하세요. 죄송합니다. 네.", "ㅎㅎ..."]) {
    resetEdgeHarness();
    setAssistantReply(bad);
    const d = await ask("해강초 알지?");
    assert.equal(d.status, "clarify", bad);
    assertFallbackReply(d, bad);
    // 안내가 대체돼도 예시 선택지는 정상이고 차감한 한도는 환불된다
    assert.equal(d.clarify_options.length, 4, bad);
    assert.equal(getUsage().used, 0, bad);
    // 첫 응답(저품질) 1회 + 같은 제공자 재요청 1회 = 총 2회
    assert.equal(getAssistantPrompts().length, 2, bad);
    const systems = getAssistantSystems();
    assert.equal(systems[0].includes(ASSISTANT_RETRY_NOTE_PART), false, bad);
    assert.equal(systems[1].startsWith(systems[0]), true, bad);
    assert.equal(systems[1].includes(ASSISTANT_RETRY_NOTE_PART), true, bad);
  }
});

test("Edge: 첫 안내문이 저품질이면 같은 제공자 재요청에서 정상 안내문을 받아 채택한다(reply_source ai)", async () => {
  const good = "질문을 정확히 이해하지 못했어요. 지역과 궁금한 항목을 나눠 다시 적어 주세요.";
  setAssistantReply(["안녕하세요", good]);
  const d = await ask("해강초 알지?");
  assert.equal(d.status, "clarify");
  assert.equal(d.reply_source, "ai");
  assert.equal(d.assistant_reply, good);
  assert.equal(d.clarify_question, good);
  assert.equal(d.clarify_options.length, 4);
  assert.equal(getUsage().used, 0);
  // 같은 제공자(Gemini)에 같은 질문·같은 사용자 프롬프트로 2회 요청(시스템 프롬프트만 보강)
  assert.equal(getAssistantPrompts().length, 2);
  assert.equal(getAssistantPrompts()[0], "해강초 알지?");
  assert.equal(getAssistantPrompts()[1], "해강초 알지?");
  const systems = getAssistantSystems();
  assert.equal(systems[1], `${systems[0]}\n- ${ASSISTANT_RETRY_NOTE_PART}. 질문에 맞는 안내 문장을 2~4문장으로 다시 써 주세요.`);
});

test("Edge: 두 번 다 저품질이면 실패 코드를 남기고 고정 대체 문구로 내려간다", async () => {
  const good = "질문을 정확히 이해하지 못했어요. 지역과 궁금한 항목을 나눠 다시 적어 주세요.";
  setAssistantReply(["안녕하세요", "네, 알겠습니다.", good]);
  const d = await ask("해강초 알지?");
  assert.equal(d.status, "clarify");
  assertFallbackReply(d);
  assert.equal(getUsage().used, 0);
  // 재요청은 1회뿐 — 세 번째 배열 값(정상 문장)은 쓰이지 않는다
  assert.equal(getAssistantPrompts().length, 2);
  const geminiCalls = getCalls().filter((c) => c.url.includes("generativelanguage.googleapis.com"));
  // 의도 해석 1회 + 안내문 요청 2회(첫 요청 + 재요청 1회)
  assert.equal(geminiCalls.length, 3);
  const assistantBodies = geminiCalls.filter((c) => String(c.body ?? "").includes("allowedYears"));
  assert.equal(assistantBodies.length, 2);
});

test("Edge: 충분한 안내 문장은 그대로 AI 문장(reply_source ai)으로 나간다", async () => {
  const good = "질문을 정확히 이해하지 못했어요. 지역과 궁금한 항목을 나눠 다시 적어 주세요.";
  setAssistantReply(good);
  const d = await ask("해강초 알지?");
  assert.equal(d.status, "clarify");
  assert.equal(d.reply_source, "ai");
  assert.equal(d.assistant_reply, good);
  assert.equal(getUsage().used, 0);
});

test("Edge: 폴백 안내문은 상황별 문장 풀에서 고르고, 연속 호출에서 같은 문구가 반복되지 않는다", async () => {
  const replies = [];
  for (let i = 0; i < 6; i++) {
    resetEdgeHarness();
    setAssistantReply("안녕하세요");
    const d = await ask("해강초 알지?");
    assertFallbackReply(d);
    replies.push(d.assistant_reply);
  }
  // general 풀 6개가 연속 호출에서 겹치지 않고 하나씩 나온다
  assert.equal(new Set(replies).size, 6, replies.join(" | "));
  for (let i = 1; i < replies.length; i++) assert.notEqual(replies[i], replies[i - 1]);
});

test("Edge: 폴백 문구는 상황(연도 미공개)에 맞는 풀에서 골라 문항과 공개 연도를 안내한다", async () => {
  const replies = [];
  for (let i = 0; i < 2; i++) {
    resetEdgeHarness();
    setAssistantReply("안녕하세요");
    const d = await ask("2026년 부산 토요근무 비율 알려줘");
    assert.equal(d.status, "clarify");
    assertFallbackReply(d);
    assert.ok(d.assistant_reply.includes("토요근무"), d.assistant_reply);
    assert.ok(d.assistant_reply.includes("2025년"), d.assistant_reply);
    replies.push(d.assistant_reply);
  }
  assert.notEqual(replies[0], replies[1]);

  // 공개 승인 연도가 여럿이면 그 연도들을 모두 안내한다
  resetEdgeHarness();
  setAssistantReply("안녕하세요");
  const d2 = await ask("2026년 부산 조퇴 구두보고 비율 알려줘");
  assert.equal(d2.status, "clarify");
  assertFallbackReply(d2);
  assert.ok(d2.assistant_reply.includes("조퇴 구두보고"), d2.assistant_reply);
  assert.ok(d2.assistant_reply.includes("2023·2024·2025년"), d2.assistant_reply);
});

test("Edge: 폴백 문구는 상황(해당 연도 문항 없음)에 맞는 풀에서 골라 문항과 연도를 안내한다", async () => {
  const q = "2024년 부산 휴대전화번호 공개는 어때?";
  resetEdgeHarness();
  setAssistantReply("안녕하세요");
  setAiOutput(q, {
    intent: "ratio", sido: "부산광역시", sigungu: null, questionKey: "teacher_phone_disclosure",
    year: 2024, value: null, schoolQuery: null,
  });
  const d = await ask(q);
  assert.equal(d.status, "clarify");
  assertFallbackReply(d);
  assert.ok(d.assistant_reply.includes("교사 휴대전화번호 공개"), d.assistant_reply);
  assert.ok(d.assistant_reply.includes("2024년"), d.assistant_reply);
});

test("소스 계약: 안내문 품질 검사·로그 코드·상황별 폴백 풀·시군구 시 토큰", () => {
  assert.match(src, /const ASSISTANT_REPLY_MIN_CHARS = 15;/);
  assert.match(src, /function isMeaningfulAssistantReply\(text: string\): boolean/);
  assert.match(src, /if \(text && isMeaningfulAssistantReply\(text\)\) return \{ ok: true, text, provider: name \};/);
  assert.match(src, /logEvent\("assistant_reply_rejected"\);/);
  assert.match(src, /logEvent\("assistant_reply_retry"\);/);
  assert.match(src, /const ASSISTANT_REPLY_MAX_ATTEMPTS = 2;/);
  assert.match(src, /const ASSISTANT_FALLBACK_POOLS: Record</);
  assert.match(src, /function pickAssistantFallback\(/);
  assert.match(src, /failures\.push\(`\$\{name\}:low_quality_reply`\);/);
  // 시(市)까지 시군구 토큰으로 잡고, 시도 이름 자체(세종특별자치시 등)는 제외한다
  assert.match(src, /const SIGUNGU_ADDRESS_TOKEN_RE = \/\^\[가-힣\]\{1,5\}\(\?:구\|군\|시\)\$\/;/);
  assert.match(src, /const SIDO_LIKE_ADDRESS_TOKEN_RE = \/\(\?:특별자치도\|특별자치시\|특별시\|광역시\|도\)\$\/;/);
});
