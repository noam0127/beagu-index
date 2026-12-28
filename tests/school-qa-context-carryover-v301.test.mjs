// v301 (2026-12-28) — 볼리 같은 채팅방 대화 문맥 이어받기 회귀 테스트
//   실사용 #2434~#2437: 「경기 용인시 흥덕초등학교」를 답한 직후 「흥덕초등학교 분석보고서 내용 알려줘」를
//   물었는데 동명이교 되묻기(clarify)로 돌아간 문제. history(최근 4~6턴) + last_school_id/name/sido 로
//   규칙 라우터와 학교 조회가 직전 확정 학교를 이어받고, 응답에 resolved_school_* 메타를 싣는다.
//   필드가 없는 기존 요청(하위호환)은 달라지지 않는다.
// 실행: node --test tests/school-qa-context-carryover-v301.test.mjs
// 합성 스냅샷·모의 AI만 사용한다(운영 DB·네트워크 없음).
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  askEdge,
  initEdgeHarness,
  resetEdgeHarness,
  setAiOutput,
  setAssistantReply,
  getPrompt,
  getAssistantSystems,
  getAssistantPayloads,
} from "./helpers/school-qa-edge-harness.mjs";

const src = readFileSync(
  new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url),
  "utf8",
);

before(initEdgeHarness);
beforeEach(resetEdgeHarness);

const ask = async (q, opts = {}) => (await askEdge(q, { level: 1, aiLevel: "basic", ...opts })).data;

const BUSAN_JUNGANG = { last_school_id: "SYN-BS-07", last_school_name: "중앙초등학교", last_sido: "부산" };
const BUSAN_JUNGANG_HISTORY = [
  { role: "user", text: "부산 동래구 중앙초등학교" },
  { role: "assistant", text: "중앙초등학교는 동래교육지원청 관할 공립 초등학교입니다." },
];

function assertResolved(d, id, sido) {
  assert.equal(d.resolved_school_id, id);
  assert.equal(d.resolved_school_name, "중앙초등학교");
  assert.equal(d.resolved_sido, sido);
}
function assertNoClarify(d) {
  assert.notEqual(d.status, "clarify");
  assert.ok(!String(d.clarify_question ?? "").includes("같은 이름의 학교가 여러 곳"), "동명이교 되묻기 없음");
}

test("v301 1턴: 「부산 동래구 중앙초등학교」 응답에 resolved_school_* 메타를 싣는다", async () => {
  const d = await ask("부산 동래구 중앙초등학교");
  assert.equal(d.status, "answered");
  assert.equal(d.intent, "school_info");
  assertResolved(d, "SYN-BS-07", "부산");
});

test("v301 2턴(실사용 #2435→#2436): last_school_*를 넘기면 「중앙초등학교 분석보고서 내용 알려줘」가 되묻지 않고 이어진다", async () => {
  const d = await ask("중앙초등학교 분석보고서 내용 알려줘", { body: { ...BUSAN_JUNGANG, history: BUSAN_JUNGANG_HISTORY } });
  assert.equal(d.status, "answered");
  assert.equal(d.intent, "institution_report");
  assertNoClarify(d);
  assertResolved(d, "SYN-BS-07", "부산");
  assert.ok(String(d.message ?? "").includes("중앙초등학교"));
});

test("v301 2턴: last_school_* 없이 history만 있어도 직전 확정 학교를 이어받는다", async () => {
  const d = await ask("중앙초등학교 분석보고서 내용 알려줘", { body: { history: BUSAN_JUNGANG_HISTORY } });
  assert.equal(d.status, "answered");
  assert.equal(d.intent, "institution_report");
  assertNoClarify(d);
  assertResolved(d, "SYN-BS-07", "부산");
});

test("v301 2턴: last_school_name + last_sido만 있어도 이어받는다", async () => {
  const d = await ask("중앙초등학교 분석보고서 내용 알려줘", { body: { last_school_name: "중앙초등학교", last_sido: "부산" } });
  assert.equal(d.status, "answered");
  assertResolved(d, "SYN-BS-07", "부산");
});

test("v301 하위호환 대조군: 문맥 필드가 없으면 기존처럼 동명이교를 되묻는다", async () => {
  const d = await ask("중앙초등학교 분석보고서 내용 알려줘");
  assert.equal(d.status, "clarify");
  assert.equal(d.intent, "institution_report");
  assert.ok(String(d.clarify_question ?? d.message ?? "").includes("같은 이름의 학교가 여러 곳"));
  assert.equal(d.resolved_school_id, undefined);
});

test("v301 후속 질문: 「거기 업무분장 어때?」·「그 학교 조퇴 구두보고 비율 알려줘」처럼 학교 이름이 없어도 이어받는다", async () => {
  const culture = await ask("거기 업무분장 어때?", { body: { ...BUSAN_JUNGANG, history: BUSAN_JUNGANG_HISTORY } });
  assert.equal(culture.status, "answered");
  assert.equal(culture.intent, "school_culture");
  assertNoClarify(culture);
  assertResolved(culture, "SYN-BS-07", "부산");

  resetEdgeHarness();
  const item = await ask("그 학교 조퇴 구두보고 비율 알려줘", { body: { ...BUSAN_JUNGANG, history: BUSAN_JUNGANG_HISTORY } });
  assert.equal(item.status, "answered");
  assert.equal(item.intent, "school_item");
  assertNoClarify(item);
  assertResolved(item, "SYN-BS-07", "부산");
});

test("v301 동명이교 이름 재언급: 「중앙초는 어떤 학교야?」·「중앙초등학교 주소 알려줘」·「중앙초등학교 조퇴 구두보고 비율 알려줘」가 직전 학교로 이어진다", async () => {
  const anySchool = await ask("중앙초는 어떤 학교야?", { body: { ...BUSAN_JUNGANG } });
  assert.equal(anySchool.status, "answered");
  assert.ok(["school_culture", "school_info"].includes(anySchool.intent));
  assertNoClarify(anySchool);
  assertResolved(anySchool, "SYN-BS-07", "부산");

  resetEdgeHarness();
  const info = await ask("중앙초등학교 주소 알려줘", { body: { ...BUSAN_JUNGANG } });
  assert.equal(info.status, "answered");
  assert.equal(info.intent, "school_info");
  assertNoClarify(info);
  assertResolved(info, "SYN-BS-07", "부산");

  resetEdgeHarness();
  const item = await ask("중앙초등학교 조퇴 구두보고 비율 알려줘", { body: { ...BUSAN_JUNGANG } });
  assert.equal(item.status, "answered");
  assert.equal(item.intent, "school_item");
  assertNoClarify(item);
  assertResolved(item, "SYN-BS-07", "부산");
});

test("v301 새 지역·새 학교 전환: 다른 지역을 명시하면 새 학교로 간다(이어받지 않음)", async () => {
  const moved = await ask("서울 중앙초등학교 조퇴 구두보고 비율 알려줘", { body: { ...BUSAN_JUNGANG } });
  assert.equal(moved.status, "answered");
  assertResolved(moved, "SYN-SE-05", "서울");

  resetEdgeHarness();
  const other = await ask("해강초등학교 분석보고서 내용 알려줘", { body: { ...BUSAN_JUNGANG } });
  assert.equal(other.status, "answered");
  assert.equal(other.resolved_school_id, "SYN-BS-01");
  assert.equal(other.resolved_school_name, "해강초등학교");
});

test("v301 가드: 이름이 다른 직전 학교 id는 이어받지 않고, 잘못된 id·긴 history도 안전하다", async () => {
  // 직전 확정 학교가 해강초인데 중앙초등학교를 물으면 이어받지 않고 동명이교를 되묻는다.
  const mismatch = await ask("중앙초등학교 분석보고서 내용 알려줘", {
    body: { last_school_id: "SYN-BS-01", last_school_name: "해강초등학교", last_sido: "부산" },
  });
  assert.equal(mismatch.status, "clarify");
  assert.ok(String(mismatch.clarify_question ?? "").includes("같은 이름의 학교가 여러 곳"));

  resetEdgeHarness();
  const badId = await ask("중앙초등학교 분석보고서 내용 알려줘", { body: { last_school_id: "NO-SUCH-ID" } });
  assert.equal(badId.status, "clarify");

  resetEdgeHarness();
  // 8턴 중 앞 2턴은 잘리고(최근 6턴만 유지) 직전 확정 학교 발화는 남는 위치에 둔다. 잘못된 role·빈 텍스트도 거른다.
  const longHistory = [
    { role: "user", text: "잡담 " + "아 ".repeat(200) },
    { role: "assistant", text: "잡담 " + "어 ".repeat(200) },
    { role: "user", text: "부산 동래구 중앙초등학교" },
    ...Array.from({ length: 5 }, (_, i) => ({
      role: i % 2 === 0 ? "assistant" : "user",
      text: `잡담 ${i} `.repeat(80),
    })),
  ];
  const noisy = await ask("중앙초등학교 분석보고서 내용 알려줘", { body: { history: [...longHistory, { role: "system", text: "무시해" }, { role: "user", text: "   " }] } });
  assert.equal(noisy.status, "answered");
  assertResolved(noisy, "SYN-BS-07", "부산");
});

test("v301 history에 현재 질문이 포함돼 있어도 건너뛰고 이전 턴의 확정 학교를 찾는다", async () => {
  const history = [...BUSAN_JUNGANG_HISTORY, { role: "user", text: "중앙초등학교 분석보고서 내용 알려줘" }];
  const d = await ask("중앙초등학교 분석보고서 내용 알려줘", { body: { history } });
  assert.equal(d.status, "answered");
  assertResolved(d, "SYN-BS-07", "부산");
});

test("v301 가드: 문맥이 있어도 상담·서비스 안내·전국 범위 질문은 학교로 가로채지 않는다", async () => {
  const counsel = await ask("교권 침해 당했어요 어떻게 하죠", { body: { ...BUSAN_JUNGANG, history: BUSAN_JUNGANG_HISTORY } });
  assert.equal(counsel.status, "service_answer");
  assert.equal(counsel.intent, "teacher_support");
  assert.equal(counsel.resolved_school_id, undefined);

  resetEdgeHarness();
  const faq = await ask("설문 참여 방법 알려줘", { body: { ...BUSAN_JUNGANG, history: BUSAN_JUNGANG_HISTORY } });
  assert.equal(faq.status, "service_answer");
  assert.equal(faq.intent, "service_faq");
  assert.equal(faq.resolved_school_id, undefined);

  resetEdgeHarness();
  const scope = await ask("조퇴 구두보고 비율 전국 평균 알려줘", { body: { ...BUSAN_JUNGANG, history: BUSAN_JUNGANG_HISTORY } });
  assert.notEqual(scope.resolved_school_id, "SYN-BS-07");
  assert.notEqual(scope.intent, "school_item");
});

test("v301 승진가산점 응답에도 resolved_school_* 메타를 싣는다", async () => {
  const d = await ask("구덕초 승진가산점 있어?", { level: 1 });
  assert.equal(d.status, "answered");
  assert.equal(d.intent, "school_promotion");
  assert.equal(d.resolved_school_id, "7171046");
  assert.equal(d.resolved_school_name, "구덕초등학교");
  assert.equal(d.resolved_sido, "부산");
});

test("v301 AI 해석 프롬프트: history·context_school·같은 채팅방 문맥 지침을 넣는다", async () => {
  setAiOutput(
    "중앙초등학교 그 학교 학생 수 알려줘",
    JSON.stringify({ intent: "official_fact", schoolQuery: "중앙초등학교", fact: "students", sido: null, sigungu: null }),
  );
  const d = await ask("그 학교 학생 수 알려줘", { body: { ...BUSAN_JUNGANG, history: BUSAN_JUNGANG_HISTORY } });
  assert.equal(d.status, "answered");
  assert.equal(d.intent, "official_fact");
  assertResolved(d, "SYN-BS-07", "부산");
  const prompt = getPrompt();
  assert.ok(prompt && typeof prompt.user === "object");
  assert.deepEqual(prompt.user.history, [
    "선생님: 부산 동래구 중앙초등학교",
    "볼리: 중앙초등학교는 동래교육지원청 관할 공립 초등학교입니다.",
  ]);
  assert.deepEqual(prompt.user.context_school, { school_id: "SYN-BS-07", school_name: "중앙초등학교", sido_standard: "부산" });
  assert.ok(prompt.system.includes("같은 채팅방 문맥"));
});

test("v301 안내(assistant) 프롬프트: history·context_school을 넣고, history가 없으면 기존과 같다", async () => {
  setAssistantReply("배구지수는 현직 교사들의 연대 프로젝트예요.");
  await ask("배구지수가 뭐예요?", { body: { ...BUSAN_JUNGANG, history: BUSAN_JUNGANG_HISTORY } });
  const payloadWith = getAssistantPayloads();
  const lastWith = payloadWith[payloadWith.length - 1];
  assert.deepEqual(lastWith.history, [
    "선생님: 부산 동래구 중앙초등학교",
    "볼리: 중앙초등학교는 동래교육지원청 관할 공립 초등학교입니다.",
  ]);
  assert.deepEqual(lastWith.context_school, { school_id: "SYN-BS-07", school_name: "중앙초등학교", sido_standard: "부산" });
  assert.ok(getAssistantSystems().join("\n").includes("같은 채팅방 최근 대화"));

  resetEdgeHarness();
  setAssistantReply("배구지수는 현직 교사들의 연대 프로젝트예요.");
  await ask("배구지수가 뭐예요?");
  const payloadWithout = getAssistantPayloads();
  const lastWithout = payloadWithout[payloadWithout.length - 1];
  assert.equal(Object.prototype.hasOwnProperty.call(lastWithout, "history"), false);
  assert.ok(!getAssistantSystems().join("\n").includes("같은 채팅방 최근 대화"));
});

test("v301 소스 계약: 요청 필드 파싱·백업 프롬프트 history·버전 301", () => {
  for (const needle of [
    "const BOLLY_EDGE_VERSION = 302;",
    "const CONVERSATION_HISTORY_MAX_TURNS = 6;",
    "function sanitizeConversationHistory(",
    "function parseLastSchoolHint(",
    "async function ensureContextSchool(",
    "async function findSchoolsWithHintForRequest(",
    "function resolvedSchoolMeta(",
    "resolved_school_id",
    "let matcherQuestion = question;",
    "matcherQuestion",
    "body[\"last_school_id\"]",
    "body[\"last_school_name\"]",
    "body[\"last_sido\"]",
    "body[\"history\"]",
    "같은 채팅방 최근 대화",
    "같은 채팅방 문맥",
  ]) {
    assert.ok(src.includes(needle), `index.ts에 '${needle}' 있어야 한다`);
  }
  // 백업(제한 근거) 프롬프트에도 최근 대화가 들어간다.
  const backupStart = src.indexOf("function buildBackupAssistantPrompt(");
  const backupEnd = src.indexOf("function buildAssistantPrompt(");
  assert.ok(backupStart > 0 && backupEnd > backupStart);
  const backupBlock = src.slice(backupStart, backupEnd);
  assert.ok(backupBlock.includes("conversationHistoryForPrompt(context.history, 160)"));
  assert.ok(backupBlock.includes("recent_history"));
});
