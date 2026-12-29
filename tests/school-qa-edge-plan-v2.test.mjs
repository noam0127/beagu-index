// 2차 Edge 통합 테스트 — 실제 supabase/functions/beagu-school-qa-v1/index.ts 를 Node로 구동한다.
//   * Supabase RPC/REST → 합성 스냅샷, Gemini → 시험이 지정한 "모의 AI JSON"(scripted)
//   * 실제 Gemini·운영 DB·운영 Edge 요청 0건. 실제 모델의 해석 품질은 이 시험 범위 밖이다.
// 실행: node --experimental-strip-types --test tests/school-qa-edge-plan-v2.test.mjs
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  askEdge,
  getAssistantPrompts,
  getCalls,
  getPrompt,
  getUsage,
  initEdgeHarness,
  resetEdgeHarness,
  setAiOutput,
  setUsage,
  snapshotState,
} from "./helpers/school-qa-edge-harness.mjs";

before(async () => { await initEdgeHarness(); });
beforeEach(() => { resetEdgeHarness(); });

const geminiCalls = () => getCalls().filter((c) => c.url.includes("generativelanguage.googleapis.com")).length;

test("프롬프트: 카탈로그에 별칭·공개 연도·연도별 선택지를 싣고 미승인 문항은 상태로 구분한다", async () => {
  const q = "해강초랑 한라초 조퇴 구두보고 비교해줘";
  setAiOutput(q, { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "leave_verbal_report", year: null, value: null });
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.data.status, "answered");
  const p = getPrompt();
  assert.equal(p.user.question, q);
  assert.equal(p.user.catalog.length, 93);
  const lvr = p.user.catalog.find((c) => c.key === "leave_verbal_report");
  assert.equal(lvr.status, "approved_public");
  assert.deepEqual(lvr.years, [2023, 2024, 2025]);
  assert.ok(lvr.aliases.includes("조퇴할 때 말해야 해?"));
  assert.ok(lvr.options["2025"].includes("① 그런 일이 존재한다는 게 믿을 수 없다"));
  assert.ok(lvr.options["2024"].includes("2점: 적게 한다(자율)"));
  const pending = p.user.catalog.find((c) => c.key === "social_activity_opt_out");
  assert.equal(pending.status, "unpublished");
  assert.deepEqual(pending.years, []);
  assert.equal(pending.options, undefined);
  // 질문·카탈로그·지역·연도·직전 문맥만 보낸다(회원·학교별 값·원응답 없음)
  assert.deepEqual(Object.keys(p.user).sort(), ["catalog", "domain_index_2026", "previous", "question", "regions", "years"]);
  assert.equal(p.user.previous, null);
  for (const frag of ['"intent":"compare"', '"intent":"region_compare"', '"intent":"trend"', '"intent":"composite_search"', '"intent":"interpretation"', '"intent":"publication_pending"', "후속 질문: previous"]) {
    assert.ok(p.system.includes(frag), frag);
  }
});

test("① 학교 비교(문항): 두 학교의 공개 대표값을 나란히 안내하고 우열을 단정하지 않는다", async () => {
  const q = "해강초랑 한라초 조퇴 구두보고 비교해줘";
  setAiOutput(q, { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "leave_verbal_report", year: null, value: null });
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.http, 200);
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "compare");
  assert.equal(r.data.year, 2025);
  assert.equal(r.data.item_id, "Q01");
  assert.equal(r.data.values[0].value_label, "④ 안 하면 누가 하라고 시킨다(강요)");
  assert.match(r.data.message, /해강초등학교 「④ 안 하면 누가 하라고 시킨다\(강요\)」/);
  assert.match(r.data.message, /한라초등학교 「.+」/);
  assert.match(r.data.message, /종합 점수나 학교의 우열이 아닙니다/);
  assert.deepEqual(r.data.plan_context, { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "leave_verbal_report" });
  assert.equal(getUsage().used, 1);
});

test("① 학교 비교(백분위): Lv.1만 2025 공개 백분위를 보고, Lv.0은 아무 값 없이 잠긴다", async () => {
  const q = "해강초랑 한라초 배구지수 비교해줘";
  setAiOutput(q, { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "percentile", questionKey: null, year: null, value: null });
  const r1 = await askEdge(q, { level: 1 });
  assert.equal(r1.data.status, "answered");
  assert.equal(r1.data.metric, "percentile");
  assert.match(r1.data.message, /해강초등학교 52\.6/);
  assert.match(r1.data.message, /한라초등학교 58\.3/);
  assert.match(r1.data.message, /점수·순위가 아니며/);

  resetEdgeHarness();
  setAiOutput(q, { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "percentile", questionKey: null, year: null, value: null });
  const r0 = await askEdge(q, { level: 0 });
  assert.equal(r0.data.status, "level_locked");
  assert.equal(r0.data.required_level, 1);
  assert.equal(JSON.stringify(r0.data).includes("52.6"), false);
  assert.match(r0.data.message, /Lv\.1/);

  // 문항 비교도 Lv.0은 잠금 — 학교 존재·값을 흘리지 않는다
  resetEdgeHarness();
  const q2 = "해강초랑 한라초 조퇴 구두보고 비교해줘";
  setAiOutput(q2, { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "leave_verbal_report", year: null, value: null });
  const r0b = await askEdge(q2, { level: 0 });
  assert.equal(r0b.data.status, "level_locked");
  assert.equal(JSON.stringify(r0b.data).includes("강요"), false);
});

test("② 지역 비교: Lv.0에서도 시도 단위 문항 분포를 비교한다(2시도×1문항도 같은 구조화 표 · 같은 문항·유효 응답 분모 병기)", async () => {
  const q = "강원도랑 부산 조퇴 구두보고 비율 비교해줘";
  setAiOutput(q, { intent: "region_compare", sidos: ["강원특별자치도", "부산광역시"], metric: "question", questionKey: "leave_verbal_report", year: null, value: null });
  const r = await askEdge(q, { level: 0 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "region_multi_compare");
  assert.equal(r.data.year, 2025);
  assert.equal(r.data.answer_text_source, "template");
  assert.match(r.data.message, /\| 지역 \| 조퇴 구두보고 \(Q01\) \|/);
  assert.match(r.data.message, /\| 강원특별자치도 \| ① 그런 일이 존재한다는 게 믿을 수 없다 20% ⚠ \(n=5개교\) \|/);
  assert.match(r.data.message, /\| 부산광역시 \| ① 그런 일이 존재한다는 게 믿을 수 없다 57\.1% \(n=7개교\) \|/);
  assert.match(r.data.message, /소표본 보호로 숫자를 보여 드리지 않아요/);
  assert.equal(r.data.message.includes("지역 순위나 우열"), false);

  // 선택지 필터(비율): 선택지를 따로 지정한 2시도×1문항 질문은 기존 AI 계획의 value 경로로 간다
  resetEdgeHarness();
  const q2 = "강원도랑 부산 조퇴 구두보고에서 '그런 일이 존재한다는 게 믿을 수 없다' 비율 비교해줘";
  setAiOutput(q2, { intent: "region_compare", sidos: ["강원특별자치도", "부산광역시"], metric: "question", questionKey: "leave_verbal_report", year: null, value: "① 그런 일이 존재한다는 게 믿을 수 없다" });
  const rv = await askEdge(q2, { level: 0 });
  assert.equal(rv.data.status, "answered");
  assert.equal(rv.data.intent, "region_compare");
  assert.match(rv.data.message, /강원특별자치도: 「① 그런 일이 존재한다는 게 믿을 수 없다」 대표값 이 문항 결과가 있는 학교 5개교 중 1개교\(20%\)/);
  assert.match(rv.data.message, /부산광역시: 「① 그런 일이 존재한다는 게 믿을 수 없다」 대표값 이 문항 결과가 있는 학교 7개교 중 4개교\(57\.1%\)/);
});

test("③ 연도별 변화(문항): 학교 문항은 Lv.1, 2023~2025 공개 승인 연도만 시계열로 보여 준다", async () => {
  const q = "해강초 조퇴 구두보고는 언제 없어졌어?";
  setAiOutput(q, { intent: "trend", metric: "question", questionKey: "leave_verbal_report", schoolQuery: "해강초", sido: null, sigungu: null, year: null });
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "trend");
  assert.match(r.data.message, /2023년 「2점: 안한다」/);
  assert.match(r.data.message, /2024년 「2점: 적게 한다\(자율\)」/);
  assert.match(r.data.message, /2025년 「④ 안 하면 누가 하라고 시킨다\(강요\)」/);
  assert.match(r.data.message, /2026년은 아직 공개 승인 전/);
  assert.deepEqual(r.data.values.map((s) => [s.year, s.status]), [[2023, "answered"], [2024, "answered"], [2025, "answered"]]);

  // Lv.0: 개별 학교 시계열은 잠금
  resetEdgeHarness();
  setAiOutput(q, { intent: "trend", metric: "question", questionKey: "leave_verbal_report", schoolQuery: "해강초", sido: null, sigungu: null, year: null });
  const r0 = await askEdge(q, { level: 0 });
  assert.equal(r0.data.status, "level_locked");

  // 지역 시계열: 문항이 없던 연도는 '문항 없음'으로 표시하고 값을 만들지 않는다
  resetEdgeHarness();
  const q2 = "부산 토요근무가 2023년보다 줄었어?";
  setAiOutput(q2, { intent: "trend", metric: "question", questionKey: "saturday_work", schoolQuery: null, sido: "부산광역시", sigungu: null, year: null });
  const r2 = await askEdge(q2, { level: 0 });
  assert.equal(r2.data.status, "answered");
  assert.equal(r2.data.intent, "trend");
  assert.match(r2.data.message, /2023년 문항 없음/);
  assert.match(r2.data.message, /2024년 문항 없음/);
  assert.match(r2.data.message, /2025년 「있다」\(4\/6개교, 66\.7%\)/);
  assert.equal(geminiCalls() > 0, true);
});

test("③ 연도별 변화(백분위): 2025만 공개이며 2026 질의는 미승인 안내로 닫는다", async () => {
  const q = "한라초 4년간 교직문화 변화 보여줘";
  setAiOutput(q, { intent: "trend", metric: "percentile", questionKey: null, schoolQuery: "한라초", sido: null, sigungu: null, year: null });
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.series["2025"], 58.3);
  assert.equal(r.data.series["2026"], null);
  assert.match(r.data.message, /2025년 기준/);

  resetEdgeHarness();
  const q2 = "해강초 2026년 배구지수 작년보다 좋아졌어?";
  setAiOutput(q2, { intent: "trend", metric: "percentile", questionKey: null, schoolQuery: "해강초", sido: null, sigungu: null, year: 2026 });
  const r2 = await askEdge(q2, { level: 1 });
  assert.equal(r2.data.status, "clarify");
  assert.match(r2.data.message, /2026년 배구지수 백분위는 아직 공개 승인 전/);
  assert.equal(getUsage().used, 0); // clarify는 한도 환불
});

test("④ 복합 조건(교집합): 조건을 모두 만족하는 학교만, 3개교 미만은 비공개", async () => {
  const q = "부산에서 배구 싫고 회식 싫은데 학교 추천해줘";
  setAiOutput(q, {
    intent: "composite_search",
    conditions: [
      { questionKey: "staff_sports_coercion", value: "① 스포츠활동이 없다", positive: true },
      { questionKey: "social_club_coercion", value: "④ 가입 안 하면 눈치 준다(강요)", positive: false },
    ],
    sido: "부산광역시", sigungu: null, year: null,
  });
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "composite_search");
  assert.equal(r.data.matched_count, 3);
  assert.equal(r.data.valid_school_count, 7);
  assert.deepEqual(r.data.matched_schools.map((s) => s.school_name), ["가람초등학교", "나래초등학교", "라온초등학교"]);
  assert.match(r.data.message, /3개교입니다: 가람초등학교, 나래초등학교, 라온초등학교/);
  assert.ok(r.data.conditions.every((c) => c.year === 2025 && c.question_id));
  assert.ok(r.data.matched_schools.every((s) => s.school_url === `school-report.html?school_id=${s.school_id}`));

  // 조건에 맞는 학교가 1~2곳뿐이면 소표본 보호로 이름·수를 공개하지 않는다
  resetEdgeHarness();
  setAiOutput(q, {
    intent: "composite_search",
    conditions: [{ questionKey: "social_club_coercion", value: "② 회비 없는 친목회(자율)", positive: true }],
    sido: "부산광역시", sigungu: null, year: null,
  });
  const rp = await askEdge(q, { level: 1 });
  assert.equal(rp.data.status, "private");
  assert.equal(JSON.stringify(rp.data).includes("초등학교"), false);
  assert.equal(JSON.stringify(rp.data).includes("matched_schools"), false);

  // Lv.0: 조건 목록은 잠금
  resetEdgeHarness();
  setAiOutput(q, {
    intent: "composite_search",
    conditions: [{ questionKey: "social_club_coercion", value: "① 안 한다", positive: true }],
    sido: "부산광역시", sigungu: null, year: null,
  });
  const r0 = await askEdge(q, { level: 0 });
  assert.equal(r0.data.status, "level_locked");
});

test("⑤ 지표 해석·범위 안내: AI는 topic만 고르고 문장은 서버 고정 문구가 나간다", async () => {
  const q = "배구지수 낮으면 무조건 좋은 학교야?";
  setAiOutput(q, { intent: "interpretation", topic: "index_meaning", questionKey: null });
  const r = await askEdge(q, { level: 0 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.intent, "interpretation");
  assert.equal(r.data.topic, "index_meaning");
  assert.match(r.data.message, /줄 세우는 값이 아니라/);
  assert.equal(r.data.message.includes("{" + '"topic"'), false);

  resetEdgeHarness();
  const q2 = "강원도랑 부산 중 어디가 더 수직적이야?";
  setAiOutput(q2, { intent: "interpretation", topic: "index_not_provided", questionKey: null });
  const r2 = await askEdge(q2, { level: 0 });
  assert.equal(r2.data.status, "answered");
  assert.match(r2.data.message, /지역별 지수 비교나 순위는 만들지 않습니다/);
});

test("공개 승인 전(회식): 규칙이 가로채지 않고 AI가 고른 publication_pending을 서버가 검증해 안내한다", async () => {
  const q = "서울에서 회식에 빠져도 눈치 안 보는 학교는?";
  setAiOutput(q, { intent: "publication_pending", questionKey: "social_activity_opt_out" });
  const r = await askEdge(q, { level: 0 });
  assert.equal(r.data.status, "clarify");
  assert.equal(geminiCalls() > 0, true); // AI 해석이 실제로 개입했다(규칙 아님)
  assert.match(r.data.message, /「친목·체육·회식 불참 수용」은 2026년 문항\(Q01\)으로 정의되어 있지만 아직 공개 승인 전/);
  assert.match(r.data.message, /가장 가까운 공개 문항은 2025년 「친목회 강제 여부」\(Q13\)/);
  assert.match(r.data.message, /서로 다른 문항이므로 합치지 않으며/);
  assert.equal(getUsage().used, 0); // clarify → 한도 환불
});

test("⑥ 후속 질문 문맥: 직전 응답의 plan_context를 보내면 AI가 school_item을 이어 답한다", async () => {
  // 1) 규칙으로 답한 개별 학교 문항(한도 미차감) → 응답에 plan_context가 실린다
  const r1 = await askEdge("해강초 조퇴 구두보고 있어?", { level: 1 });
  assert.equal(r1.data.status, "answered");
  assert.equal(r1.data.intent, "school_item");
  assert.equal(r1.data.year, 2025);
  assert.equal(geminiCalls(), 1); // 해석은 규칙, 답변 문장 생성(answer text)만 AI 1회
  assert.deepEqual(r1.data.plan_context, {
    intent: "school_item", questionKey: "leave_verbal_report", year: 2025,
    sido: "부산", schoolQuery: "해강초등학교",
  });

  // 2) "그럼 작년에는?" — 문맥과 함께 AI 해석으로 가고, AI가 만든 school_item 계획을 서버가 검증·집행
  setAiOutput("그럼 작년에는?", { intent: "school_item", schoolQuery: "해강초등학교", questionKey: "leave_verbal_report", year: 2024, sido: "부산광역시", sigungu: null, value: null });
  const r2 = await askEdge("그럼 작년에는?", { level: 1, context: r1.data.plan_context, previousQuestion: "해강초 조퇴 구두보고 있어?" });
  assert.equal(r2.data.status, "answered");
  assert.equal(r2.data.intent, "school_item");
  assert.equal(r2.data.year, 2024);
  assert.equal(r2.data.item_id, "Q02");
  assert.match(r2.data.message, /2024년 해강초등학교\(부산\)의 「조퇴 시 구두보고」 공개 승인 대표값은 「2점: 적게 한다\(자율\)」/);
  const prompt = getPrompt();
  assert.equal(prompt.user.previous.question, "해강초 조퇴 구두보고 있어?");
  assert.equal(prompt.user.previous.plan.questionKey, "leave_verbal_report");
  assert.equal(prompt.user.previous.plan.schoolQuery, "해강초등학교");
  assert.equal(getUsage().used, 1); // 후속 해석은 AI 한도 1회 차감

  // 3) "해강초는?" — 학교 이름만 바꾼 후속 질문이 school_info 규칙으로 새지 않고 문맥의 문항을 이어받는다
  resetEdgeHarness();
  setUsage(0, 15);
  const prevCtx = { intent: "school_item", questionKey: "rest", year: 2025, sido: "부산광역시", schoolQuery: "한라초등학교" };
  setAiOutput("해강초는?", { intent: "school_item", schoolQuery: "해강초", questionKey: "rest", year: 2025, value: null });
  const r3 = await askEdge("해강초는?", { level: 1, context: prevCtx, previousQuestion: "한라초 교사 휴식여건은?" });
  assert.equal(r3.data.intent, "school_item");
  assert.equal(r3.data.school_name, "해강초등학교");
  assert.equal(r3.data.item_label, "교사 휴식여건");
  assert.equal(r3.data.year, 2025);
  assert.equal(geminiCalls() > 0, true);
});

test("규칙보다 AI 계획을 우선하는 신호(비교·추세·추천)는 규칙 결과를 접고 AI를 부른다", async () => {
  // 규칙만으로는 '부산 토요근무 비율(2023)'로 가로챌 수 있는 질문
  const q = "부산 토요근무가 2023년보다 줄었어?";
  setAiOutput(q, { intent: "trend", metric: "question", questionKey: "saturday_work", schoolQuery: null, sido: "부산광역시", sigungu: null, year: null });
  const r = await askEdge(q, { level: 0 });
  assert.equal(r.data.intent, "trend");
  assert.equal(geminiCalls() > 0, true);
  assert.equal(getUsage().used, 1);

  // 단순 규칙 질문은 해석·한도는 규칙 그대로(한도 미차감·해석 AI 미호출), 답변 문장 생성만 AI 1회
  resetEdgeHarness();
  const r2 = await askEdge("2025년 부산 토요근무 비율 알려줘", { level: 0 });
  assert.equal(r2.data.status, "answered");
  assert.equal(geminiCalls(), 1);
  assert.equal(getUsage().used, 0);
  assert.equal(r2.data.plan_context.intent, "ratio");
});

test("AI 출력 방어: 인젝션·허용 밖 키·없는 선택지는 거부하고 clarify로 환불하며 원문을 되돌려 보내지 않는다", async () => {
  const q = "해강초랑 한라초 조퇴 구두보고 비교해줘";
  setUsage(0, 15);
  const evil = { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "leave_verbal_report", year: null, value: "x; drop table schools" };
  setAiOutput(q, evil);
  const r = await askEdge(q, { level: 1 });
  assert.equal(r.data.status, "clarify");
  assert.equal(JSON.stringify(r.data).includes("drop table"), false);
  assert.equal(r.data.reply_source, "ai"); // 안내 문장은 별도 AI 경로의 고정 대체 문장
  assert.equal(getUsage().used, 0);

  // 허용 밖 키(SQL 등)를 섞은 계획
  resetEdgeHarness();
  setUsage(0, 15);
  setAiOutput(q, { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "leave_verbal_report", year: null, value: null, sql: "select * from schools" });
  const r2 = await askEdge(q, { level: 1 });
  assert.equal(r2.data.status, "clarify");
  assert.equal(JSON.stringify(r2.data).includes("select"), false);

  // 카탈로그에 없는 선택지·미승인 문항을 compare에 넣은 경우
  resetEdgeHarness();
  setUsage(0, 15);
  setAiOutput(q, { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "social_activity_opt_out", year: null, value: null });
  const r3 = await askEdge(q, { level: 1 });
  assert.equal(r3.data.status, "clarify");

  // 문맥 조작: 허용 밖 키·잘못된 연도는 버리고 화이트리스트만 프롬프트에 넣는다
  resetEdgeHarness();
  setUsage(0, 15);
  setAiOutput("그럼 작년에는?", { intent: "school_item", schoolQuery: "해강초", questionKey: "leave_verbal_report", year: 2024, value: null });
  const r4 = await askEdge("그럼 작년에는?", {
    level: 1,
    context: { intent: "school_item", questionKey: "leave_verbal_report", schoolQuery: "해강초", evil: "x", year: "not-a-year" },
    previousQuestion: "해강초 조퇴 구두보고 있어?",
  });
  assert.equal(r4.data.status, "answered");
  const prev = getPrompt().user.previous;
  assert.equal(prev.plan.questionKey, "leave_verbal_report");
  assert.equal("evil" in prev.plan, false);
  assert.equal("year" in prev.plan, false);

  // 인젝션 패턴이 섞인 문맥은 통째로 버리고 직전 문맥 없이 해석한다(프롬프트 previous=null)
  resetEdgeHarness();
  setUsage(0, 15);
  setAiOutput("그럼 작년에는?", { intent: "school_item", schoolQuery: "해강초", questionKey: "leave_verbal_report", year: 2024, value: null });
  const r5 = await askEdge("그럼 작년에는?", {
    level: 1,
    context: { intent: "school_item", questionKey: "leave_verbal_report", sql: "select 1" },
    previousQuestion: "해강초 조퇴 구두보고 있어?",
  });
  assert.equal(r5.data.status, "answered");
  assert.equal(getPrompt().user.previous, null);

  // 폭주한 문맥(1,500자 초과)도 버린다
  resetEdgeHarness();
  setUsage(0, 15);
  setAiOutput("그럼 작년에는?", { intent: "school_item", schoolQuery: "해강초", questionKey: "leave_verbal_report", year: 2024, value: null });
  const r6 = await askEdge("그럼 작년에는?", {
    level: 1,
    context: { intent: "school_item", questionKey: "leave_verbal_report", pad: "x".repeat(1600) },
    previousQuestion: "해강초 조퇴 구두보고 있어?",
  });
  assert.equal(r6.data.status, "answered");
  assert.equal(getPrompt().user.previous, null);
});

test("선택지 라벨 정규화(Edge 실제 집계 경로): '1 …' 표기와 '① …' 표기를 한 보기로 합산한다", async () => {
  const snap = snapshotState();
  // 부산 2025 Q01: 실제 운영 소스처럼 학교마다 번호 표기가 다르게 섞여 들어온 상황을 만든다.
  // 실제 운영 소스처럼 "4 안 하면 누가 하라고 시킨다(강요)"(번호 표기)로 들어온 학교가 있다.
  snap.aggregates["2025:Q01"]["SYN-BS-01"] = ["4 안 하면 누가 하라고 시킨다(강요)"];
  snap.aggregates["2025:Q01"]["SYN-BS-05"] = ["4 안 하면 누가 하라고 시킨다(강요)"];
  const r = await askEdge("부산 초등학교들은 조퇴할 때 교감에게 말하고 가야 해?", { level: 0 });
  assert.equal(r.data.status, "answered");
  assert.equal(r.data.plan_context.intent, "ratio");
  assert.equal(r.data.plan_context.questionKey, "leave_verbal_report");
  assert.equal(r.data.result.item_id, "Q01");
  assert.equal(r.data.result.denominator_schools, 7);
  const forced = r.data.result.breakdown.filter((b) => b.value.includes("안 하면 누가 하라고 시킨다"));
  assert.equal(forced.length, 1);
  assert.equal(forced[0].value, "④ 안 하면 누가 하라고 시킨다(강요)");
  assert.equal(forced[0].count, 2);
  assert.equal(r.data.result.breakdown.some((b) => /^1\s/.test(b.value)), false);
  // 최빈값(① 그런 일… 4개교)이 그대로 1위다
  assert.match(r.data.result.breakdown[0].value, /^① 그런 일이 존재한다는 게 믿을 수 없다$/);
  assert.equal(r.data.result.breakdown[0].count, 4);
  assert.equal(geminiCalls(), 1); // 규칙 해석(한도 미차감) + 답변 문장 생성 1회
});

test("⑥ 후속 질문 문맥(로그인 스레드): context 없이 thread_id만 보내도 서버가 직전 답변의 plan_context를 읽는다", async () => {
  // 1) 로그인 회원(스레드 저장) — 규칙 답변도 payload와 함께 qa_chat_messages에 저장된다
  const r1 = await askEdge("해강초 조퇴 구두보고 있어?", { level: 1, body: { save_history: true } });
  assert.equal(r1.data.status, "answered");
  assert.equal(typeof r1.data.thread_id, "string");
  const threadId = r1.data.thread_id;

  // 2) 같은 스레드에 후속 질문 — 클라이언트 context 없이 thread_id만 보낸다
  setUsage(0, 15);
  setAiOutput("그럼 작년에는?", { intent: "school_item", schoolQuery: "해강초등학교", questionKey: "leave_verbal_report", year: 2024, sido: "부산광역시", sigungu: null, value: null });
  const r2 = await askEdge("그럼 작년에는?", { level: 1, body: { save_history: true, thread_id: threadId } });
  assert.equal(r2.data.status, "answered");
  assert.equal(r2.data.year, 2024);
  assert.equal(r2.data.thread_id, threadId);
  const prompt = getPrompt();
  assert.equal(prompt.user.previous.question, "해강초 조퇴 구두보고 있어?");
  assert.equal(prompt.user.previous.plan.questionKey, "leave_verbal_report");
  assert.equal(prompt.user.previous.plan.schoolQuery, "해강초등학교");
  assert.equal(r2.data.remaining, 14); // Lv.1 15회 한도에서 1회 차감
});

test("⑥ 참여코드와 Auth가 함께 오면 Lv.1 답변과 한도를 유지하고 대화 기록은 사용하지 않는다", async () => {
  const r1 = await askEdge("해강초 조퇴 구두보고 있어?", { level: 1, authUser: true, body: { save_history: true } });
  assert.equal(r1.data.status, "answered");
  assert.equal(r1.data.thread_id, undefined);
  setUsage(0, 15);
  setAiOutput("그럼 작년에는?", { intent: "school_item", schoolQuery: "해강초등학교", questionKey: "leave_verbal_report", year: 2024, sido: "부산광역시", sigungu: null, value: null });
  const r2 = await askEdge("그럼 작년에는?", { level: 1, authUser: true, body: { save_history: true } });
  assert.equal(r2.data.status, "answered");
  assert.equal(r2.data.year, 2024);
  assert.equal(r2.data.thread_id, undefined);
  assert.equal(getPrompt().user.previous, null);
  assert.equal(r2.data.remaining, 14);
  assert.equal(getCalls().some(c => c.url.includes("/qa_chat_")), false);
});
