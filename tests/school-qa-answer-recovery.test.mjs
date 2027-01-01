// 실제 Edge 핸들러에 합성 학교 자료·빈 모델 응답을 넣어 검증한다. 운영 API 호출 없음.
import { before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  askEdge, initEdgeHarness, resetEdgeHarness, getCalls, setAiOutput,
  getUsage, getAssistantPrompts, snapshotState,
} from "./helpers/school-qa-edge-harness.mjs";

before(initEdgeHarness);
beforeEach(resetEdgeHarness);
const ask = async (q, opts = {}) => (await askEdge(q, { level: 1, ...opts })).data;
const factCalls = () => getCalls().filter(c => c.url.includes("/beagu_school_report_official_facts?"));

for (const [q, key, value] of [
  ["제주 한라초 학생 몇 명이야?", "students", 548],
  ["해강초 교사 몇 명이야?", "teachers", 38],
  ["해강초 몇 학급이야?", "classes", 24],
  ["해강초등학교의 학급 수를 알려주세요.", "classes", 24],
  ["해강초 2급 정교사 비율은?", "junior_teacher_ratio", 21.1],
  ["한라초 남자 선생님 몇 명이야?", "male_teacher_ratio", 15.2],
  ["부산 해강초 학생 수 알려줘", "students", 612],
]) {
  test("빈 JSON 복구 · " + q, async () => {
    setAiOutput(q, {});
    const d = await ask(q);
    assert.equal(d.status, "answered");
    assert.equal(d.intent, "official_fact");
    assert.equal(d.fact_key, key);
    assert.equal(d.value, value);
    assert.equal(d.reference_year, 2024);
    assert.match(d.message, /2024년 공시/);
    if (key === "male_teacher_ratio") assert.match(d.message, /명수 자체는 공개되지 않습니다/);
    assert.equal(getUsage().used, 1);
    assert.equal(getAssistantPrompts().length, 0);
    assert.equal(factCalls().length, 1);
    assert.equal(new URL(factCalls()[0].url).searchParams.get("review_status"), "eq.APPROVED");
  });
}

test("범위 안내로 잘못 분류한 단일 공식정보만 복구한다", async () => {
  const q = "한라초 남자 선생님 몇 명이야?";
  setAiOutput(q, {intent: "interpretation", topic: "index_not_provided"});
  assert.equal((await ask(q)).fact_key, "male_teacher_ratio");
  const other = "해강초 배구지수 순위는?";
  setAiOutput(other, {intent: "interpretation", topic: "index_not_provided"});
  assert.equal((await ask(other)).topic, "index_not_provided");
});

test("기존 권한·한도 적용 후 복구하고 Lv.0에서는 조회 전 잠근다", async () => {
  const d = await ask("해강초 교사 몇 명이야?", { level: 0 });
  assert.equal(d.status, "level_locked");
  assert.equal(d.required_level, 1);
  assert.equal("value" in d, false);
  assert.equal(factCalls().length, 0);
  assert.equal(getCalls().some(c => c.url.includes("/schools?")), false);
});

test("해석 오류·범위 밖 응답에는 복구 경로를 쓰지 않고 환불한다", async () => {
  for (const output of ["{", "[]", {unknown:true}, {intent:"official_fact", schoolQuery:"해강초",fact:"not_allowed"}]) {
    resetEdgeHarness();
    const q = "해강초 교사 몇 명이야?";
    setAiOutput(q, output);
    assert.equal((await ask(q)).status, "clarify");
    assert.equal(factCalls().length, 0);
    assert.equal(getUsage().used, 0);
  }
});

test("복수 학교·복합 지표·다른 범위는 단일 수치로 축소하지 않는다", async () => {
  for (const q of ["해강초랑 한라초 학생 수 비교해줘", "해강초 교사 수와 학급 수 알려줘", "해강초 1학년 학생 수는?", "해강초 특수학급 수 알려줘", "해강초 학급당 학생 수 알려줘"]) {
    resetEdgeHarness();
    assert.notEqual((await ask(q)).intent, "official_fact", q);
    assert.equal(factCalls().length, 0);
  }
});

test("숫자 0과 결측·음수·범위 오류를 구분한다", async () => {
  for (const [fact, val] of [["students",null],["students"," "],["students",-1],["students","2.2"],["students",false],["junior_teacher_ratio",105]]) {
    resetEdgeHarness();
    snapshotState().schools.find(s => s.school_name === "해강초등학교").official_facts[fact] = val;
    const d = await ask(fact === "students" ? "해강초 학생 수는?" : "해강초 2급 정교사 비율은?");
    assert.equal(d.status, "clarify");
    assert.equal("value" in d, false);
    assert.equal(getUsage().used, 0);
  }
  resetEdgeHarness();
  snapshotState().schools.find(s => s.school_name === "해강초등학교").official_facts.junior_teacher_ratio = "0.00";
  assert.equal((await ask("해강초 2급 정교사 비율은?")).value, 0);
});

test("지정 공시연도에 값이 없으면 다른 연도 수치로 대체하지 않는다", async () => {
  const d = await ask("2025년 해강초 교원 수 알려줘");
  assert.equal(d.status, "clarify");
  assert.match(d.message, /2025년.*공시연도는 2024년/);
  assert.equal("value" in d, false);
  assert.equal(getUsage().used, 0);
});

test("공시연도로 대조하고 같은 공시연도에 기록된 두 값이 다르면 보류한다", async (t) => {
  const mock = globalThis.fetch;
  const a = {source_year:2024, survey_year:2024, fact_key:"students", fact_value:612, unit:"명"};
  const b = {...a, survey_year:2025, fact_value:"613"};
  const c = {...a, source_year:2023, fact_value:588};
  t.mock.method(globalThis, "fetch", async (url, init) =>
    String(url).includes("/beagu_school_report_official_facts?")
      ? Response.json([b,a,c]) : mock(url,init));
  const d = await ask("해강초 학생 수 알려줘");
  assert.equal(d.status, "clarify");
  assert.match(d.message, /2024년.*서로 달라/);
  assert.doesNotMatch(JSON.stringify(d), /612|613/);
  assert.equal(getUsage().used, 0);
  assert.equal((await ask("2023년 해강초 학생 수 알려줘")).value, 588);
  b.fact_value = "612.00";
  assert.equal((await ask("해강초 학생 수 알려줘")).value, 612);
});

test("미공개 문항 뒤에 연도만 바꿔 되묻는 로그인 대화를 이어간다", async () => {
  const first = await ask("2026년 해강초 친목회 알려줘", {body:{save_history:true}});
  assert.equal(first.status, "clarify");
  const second = await ask("그러면 2025년에는?", {body:{save_history:true, thread_id:first.thread_id}});
  assert.equal(second.status, "answered");
  assert.equal(second.school_name, "해강초등학교");
  assert.equal(second.item_id, "Q44");
  assert.equal(second.year, 2025);
  assert.equal(second.thread_id, first.thread_id);
  assert.equal(getUsage().used, 1);
});

test("문맥이 없는 연도 질문에 학교를 임의로 붙이지 않는다", async () => {
  const d = await ask("그럼 작년에는?");
  assert.equal(d.status, "clarify");
  assert.equal(getCalls().some(c => c.url.includes("/schools?")), false);
  assert.equal(getUsage().used, 0);
});

test("회식 불참은 별개 문항으로 안내하고 대안 질문은 실제로 같은 지역 Q13을 조회한다", async () => {
  const d = await ask("부산에서 회식에 빠져도 눈치 안 보는 학교는?");
  assert.equal(d.question_key, "social_activity_opt_out");
  assert.equal(d.status, "clarify");
  assert.match(d.message, /판단할 수는 없습니다/);
  assert.equal(getUsage().used, 0);
  assert.equal(getCalls().some(c => c.url.includes("qa_public_school_rows")), false);
  const alt = await ask(d.clarify_options[0]);
  assert.equal(alt.result.item_id, "Q13");
  assert.equal(alt.result.region, "부산광역시");
  assert.equal(alt.result.year, 2025);
});

test("교권보호와 교권침해 관련 병가·퇴직 기록을 구분한다", async () => {
  const q = "부산에서 교권보호 잘되는 학교 찾아줘";
  setAiOutput(q, {intent:"composite_search", sido:"부산광역시",
    conditions:[{questionKey:"sick_leave_teacher_rights_violation",value:"② 없다", positive:true}]});
  const d = await ask(q);
  assert.match(d.message, /^교권침해 관련 병가·퇴직.*판단할 수 없습니다/);
  assert.equal(d.conditions[0].questionKey, "sick_leave_teacher_rights_violation");
});

test("수치 질문을 주소로 오인하거나 학교·항목을 바꾼 유효 모델 출력도 교정한다", async () => {
  const q = "제주 한라초 학생 몇 명이야?";
  for (const output of [
    { intent: "school_info", schoolQuery: "한라초" },
    { intent: "official_fact", schoolQuery: "해강초", fact: "teachers", sido: "부산광역시" },
  ]) {
    resetEdgeHarness();
    setAiOutput(q, output);
    const d = await ask(q);
    assert.equal(d.school_name, "한라초등학교");
    assert.equal(d.fact_key, "students");
    assert.equal(d.value, 548);
    assert.ok(getCalls().some(c => c.url.includes("/schools?") && new URL(c.url).searchParams.get("sido_standard") === "eq.제주"));
  }
});

test("명부의 부분 일치 한 건으로 다른 학교의 공식 통계를 대신 답하지 않는다", async () => {
  snapshotState().schools.find(s => s.school_name === "해강초등학교").school_name = "새해강초등학교";
  const d = await ask("해강초 학생 수 알려줘");
  assert.equal(d.status, "clarify");
  assert.match(d.message, /정확히 일치/);
  assert.equal(factCalls().length, 0);
  assert.equal(getUsage().used, 0);
});

test("정식 이름 앞에 그 학교의 시도명이 붙은 학교는 짧은 이름으로도 답한다", async () => {
  snapshotState().schools.find(s => s.school_name === "해강초등학교").school_name = "부산해강초등학교";
  const d = await ask("해강초 학생 수 알려줘");
  assert.equal(d.status, "answered");
  assert.equal(d.school_name, "부산해강초등학교");
  assert.equal(d.fact_key, "students");
  assert.equal(factCalls().length, 1);
});

test("다른 시도의 이름이 앞에 붙은 학교는 여전히 되묻는다", async () => {
  snapshotState().schools.find(s => s.school_name === "해강초등학교").school_name = "서울해강초등학교";
  const d = await ask("해강초 학생 수 알려줘");
  assert.equal(d.status, "clarify");
  assert.equal(factCalls().length, 0);
});

test("제공자 장애여도 학교명+공식 수치가 분명한 질문은 규칙으로 복구하고, 아니면 장애로 닫고 환불한다", async t => {
  const mock = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url, init) =>
    String(url).includes("generativelanguage.googleapis.com")
      ? Response.json({}, {status:503}) : mock(url,init));
  // 「해강초 학생 수 알려줘」는 학교명과 공시 항목이 한 문장으로 분명해 AI 없이 답한다(2026-12-23).
  const rescued = await ask("해강초 학생 수 알려줘");
  assert.equal(rescued.status, "answered");
  assert.equal(rescued.intent, "official_fact");
  assert.equal(rescued.fact_key, "students");
  assert.equal(rescued.value, 612);
  assert.equal(getUsage().used, 0); // 해석 차감분은 돌려준다(규칙 경로)
  assert.equal(factCalls().length, 1);
  // 복구 규칙에 맞지 않는 질문은 그대로 제공자 장애로 닫고 차감분을 돌려준다.
  resetEdgeHarness();
  const d = await ask("해강초 배구지수 순위는?");
  assert.equal(d.status, "provider_unavailable");
  assert.equal(getUsage().used, 0);
  // 150회차 #1559 — 원인·복구 시간·한도 차감·저장 여부를 단정하지 않는 실패 문구, 재시도 칩 1개, 한도 안내로 바꾸지 않음.
  assert.equal(d.message, "지금 AI 답변을 불러오지 못했어요. 잠시 후 다시 시도해 주세요. 확인하지 못한 내용을 대신 지어내지는 않을게요.");
  assert.equal(/질문 횟수는 줄지|한도|공급자|점검|초$/.test(d.message), false);
  assert.equal(Array.isArray(d.follow_ups) && d.follow_ups.length, 1);
  assert.equal(d.follow_ups[0].label, "같은 질문 다시 보내기");
  assert.equal(d.follow_ups[0].question, "해강초 배구지수 순위는?");
});
