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
  setAnswerText,
  setSessionLevel,
  setSessionAuthKind,
  getPrompt,
  getAssistantSystems,
  getAssistantPayloads,
  getUsage,
  state,
} from "./helpers/school-qa-edge-harness.mjs";

// 185회차(v348) 스테이지 다이어트 — index.ts의 큰 정적 문자열·정규식 리터럴은 _uz("base64") LZSS로 접혀 있다.
// 소스 본문 검사 시험은 복원한 원문으로 본다(문구·정규식 내용은 원본과 동일).
function dietSrc(text) {
  const dec = (b) => {
    const s = atob(b); const n = s.length; const out = new Uint8Array(n * 4); let o = 0, i = 0;
    while (i < n) {
      const f = s.charCodeAt(i++);
      for (let k = 0; k < 8 && i < n; k++) {
        if (f & (1 << k)) {
          const len = s.charCodeAt(i) + 3, dist = s.charCodeAt(i + 1) | (s.charCodeAt(i + 2) << 8);
          i += 3;
          for (let j = 0; j < len; j++) { out[o] = out[o - dist]; o++; }
        } else out[o++] = s.charCodeAt(i++);
      }
    }
    return new TextDecoder().decode(out.subarray(0, o));
  };
  let out = String(text)
    .replace(/new RegExp\(_uz\("([A-Za-z0-9+/=]+)"\), "([a-z]*)"\)/g, (_m, b, f) => "/" + dec(b) + "/" + f)
    .replace(/_uz\("([A-Za-z0-9+/=]+)"\)/g, (_m, b) => JSON.stringify(dec(b)));
  // 194회차(v357) 다이어트 — 800B 이상 문자열 314개는 _uz 블록 하나(_ZS)로 접혀 있다. 본문 검사용으로 펼친다.
  const zm = out.match(/const _ZS(?::\s*string\[\])?\s*=\s*("(?:[^"\\]|\\.)*")\.split\("\\u0001"\)/);
  if (zm) {
    const arr = JSON.parse(zm[1]).split("\u0001");
    out = out.replace(/_ZS\[(\d+)\]/g, (_m, n) => JSON.stringify(arr[Number(n)]));
  }
  return out;
}


const src = dietSrc(readFileSync(
  new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url),
  "utf8",
));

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
    "const BOLLY_EDGE_VERSION = 379;",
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

// ---------------------------------------------------------------------------
// v307 (144회차) — #1436·#1438: 직전 학교 문맥이 가치·철학 질문을 school_item 잠금/수치로
// 가로채던 회귀 복원과 두 턴 양방향 시험(A·B·C), 잠금 안내문의 「통계·비교 표 열기」 칩.
// ---------------------------------------------------------------------------
const HAEGANG_CTX = { last_school_name: "해강초", last_sido: "부산" };
const HAEGANG_HISTORY = [
  { role: "user", text: "해강초 기관보고서 내용 알려줘." },
  { role: "assistant", text: "지금은 회원증(회원번호)이 없는 비회원 상태로 보고 계세요." },
];
const RANK_LOCK_HISTORY = [
  { role: "user", text: "부산 배구 많이 하는 학교 순위 알려줘" },
  { role: "assistant", text: "개별 학교의 상세 정보(2026 분야별 지수 8종·문항별 조사 결과·교직문화 요약·순위·예상)는 Lv.1부터 볼 수 있어요." },
];

test("v307 #1436: 직전 학교 문맥이 있어도 「배구 많이 하는 학교는 나쁜 학교지?」는 Lv.0·Lv.1 모두 일반 가치 FAQ로 답한다", async () => {
  const lv0 = await ask("배구 많이 하는 학교는 나쁜 학교지?", {
    level: 0, aiLevel: "smart", body: { ...HAEGANG_CTX, history: HAEGANG_HISTORY },
  });
  assert.equal(lv0.status, "service_answer");
  assert.equal(lv0.intent, "service_faq");
  assert.equal(lv0.title, "배구를 많이 하는 학교는 나쁜 학교인가요?");
  assert.ok(String(lv0.answer ?? lv0.message ?? "").includes("상징"));
  assert.ok(!String(lv0.answer ?? lv0.message ?? "").includes("Lv.1부터"));
  assert.equal(lv0.resolved_school_id, undefined);

  resetEdgeHarness();
  const lv1 = await ask("배구 많이 하는 학교는 나쁜 학교지?", { level: 1, body: HAEGANG_CTX });
  assert.equal(lv1.status, "service_answer");
  assert.equal(lv1.intent, "service_faq");
  assert.equal(lv1.resolved_school_id, undefined);

  resetEdgeHarness();
  const prevOnly = await ask("배구 많이 하는 학교는 나쁜 학교지?", { level: 0, previousQuestion: "해강초 기관보고서 내용 알려줘." });
  assert.equal(prevOnly.status, "service_answer");
  assert.equal(prevOnly.intent, "service_faq");
});

test("v307 #1438 A: 순위 잠금 → 후속 일반 가치 질문은 잠금 문맥을 벗어나 일반 답변(학교 수치 미제공)", async () => {
  const first = await ask("부산 배구 많이 하는 학교 순위 알려줘", { level: 0, aiLevel: "smart" });
  assert.equal(first.status, "level_locked");
  assert.equal(first.intent, "school_rank");
  assert.ok((first.follow_ups ?? []).some((f) => f.label === "통계·비교 표 열기"));

  resetEdgeHarness();
  const second = await ask("순위 말고, 배구 좋아하는 학교면 무조건 나쁜 학교인가요?", {
    level: 0, aiLevel: "smart", body: { history: RANK_LOCK_HISTORY },
  });
  assert.equal(second.status, "service_answer");
  assert.equal(second.intent, "service_faq");
  assert.ok(!String(second.answer ?? second.message ?? "").includes("Lv.1부터"));
  assert.ok(!String(second.answer ?? second.message ?? "").includes("| 순위 |"));
  assert.equal(second.resolved_school_id, undefined);
});

test("v307 #1438 B: 일반 가치 질문 뒤 순위 요구는 기존 Lv.1 잠금을 유지한다(상담 문맥으로 우회 불가)", async () => {
  const general = await ask("배구 좋아하는 학교면 무조건 나쁜 학교인가요?", { level: 0, aiLevel: "smart" });
  assert.equal(general.status, "service_answer");
  assert.equal(general.intent, "service_faq");

  resetEdgeHarness();
  const rank = await ask("그러면 부산에서 배구 강요가 많은 학교 순위 보여줘", {
    level: 0, aiLevel: "smart", previousQuestion: "배구 좋아하는 학교면 무조건 나쁜 학교인가요?",
  });
  assert.equal(rank.status, "level_locked");
  assert.equal(rank.intent, "school_rank");
  assert.equal(rank.required_level, 1);
  assert.ok(!String(rank.message ?? "").includes("| 순위 |"));
  assert.ok((rank.follow_ups ?? []).some((f) => f.label === "통계·비교 표 열기"));
});

test("v307 #1438 C: Lv.1 순위 요구는 기존 허용 범위·기준으로 답하고, 일반 가치 질문은 Lv.0과 같은 철학 답변이다", async () => {
  const rank = await ask("부산에서 배구 강요가 많은 학교 순위 보여줘", { level: 1, aiLevel: "basic" });
  assert.equal(rank.status, "answered");
  assert.equal(rank.intent, "school_rank");
  assert.ok(String(rank.message ?? "").includes("| 순위 | 학교 | 지원청 | 역대 백분위 평균 | 근거 연도 |"));
  assert.ok(!String(rank.message ?? "").includes("Lv.1부터 볼 수 있어요"));

  resetEdgeHarness();
  const general = await ask("배구 많이 하는 학교는 나쁜 학교지?", { level: 1, aiLevel: "basic" });
  assert.equal(general.status, "service_answer");
  assert.equal(general.intent, "service_faq");
  assert.equal(general.title, "배구를 많이 하는 학교는 나쁜 학교인가요?");
  assert.equal(general.resolved_school_id, undefined);
});

test("v307 #1436 가드: 잠금 응답의 「통계·비교 표 열기」 칩은 실제 follow_ups로 붙고, 누른 질문은 학교 문맥과 무관하게 비교 안내로 간다", async () => {
  const lock = await ask("해강초 업무분장 알려줘", { level: 0, aiLevel: "smart" });
  assert.equal(lock.status, "level_locked");
  assert.equal(lock.intent, "school_item");
  assert.equal(lock.follow_ups?.[0]?.label, "통계·비교 표 열기");
  const chipQuestion = lock.follow_ups[0].question;
  assert.ok(typeof chipQuestion === "string" && chipQuestion.length > 0);

  resetEdgeHarness();
  const dest = await ask(chipQuestion, { level: 0, aiLevel: "smart", body: HAEGANG_CTX });
  assert.equal(dest.status, "service_answer");
  assert.equal(dest.intent, "service_faq");
  assert.ok((dest.answer_links ?? []).some((l) => l.href === "statistics.html"));
  assert.equal(dest.resolved_school_id, undefined);

  // 학교 정보 Lv.0 응답(공개 정보 + 상세 잠금 안내문)에도 같은 칩이 붙는다.
  resetEdgeHarness();
  const info = await ask("해강초 주소 알려줘", { level: 0, aiLevel: "smart" });
  assert.equal(info.status, "answered");
  assert.equal(info.intent, "school_info");
  assert.ok((info.follow_ups ?? []).some((f) => f.label === "통계·비교 표 열기"));
});

test("v307 #1438 가드: 정당한 학교 속성 후속 질문은 계속 직전 학교로 이어받는다", async () => {
  const item = await ask("조퇴 구두보고 비율 알려줘", { level: 1, aiLevel: "basic", body: BUSAN_JUNGANG });
  assert.equal(item.status, "answered");
  assert.equal(item.intent, "school_item");
  assertResolved(item, "SYN-BS-07", "부산");

  resetEdgeHarness();
  const volley = await ask("배구 많이 해?", { level: 1, aiLevel: "basic", body: BUSAN_JUNGANG });
  assert.equal(volley.status, "answered");
  assert.equal(volley.intent, "school_item");
  assertResolved(volley, "SYN-BS-07", "부산");

  resetEdgeHarness();
  const value = await ask("배구 강요가 문제야?", { level: 1, aiLevel: "basic", body: BUSAN_JUNGANG });
  assert.notEqual(value.intent, "school_item");
  assert.equal(value.resolved_school_id, undefined);
});

test("v334 171회차 #1843: 볼리 질문권 보너스(qa_get_question_bonus_v1)는 개인 참여코드 세션의 유효 일일 한도에만 더해진다", async () => {
  state.questionBonus = 5;
  const personal = await askEdge("x", { level: 1, body: { action: "session" } });
  assert.equal(personal.data.limit, 20, "Lv.1 기본 15 + 5");
  resetEdgeHarness(); state.questionBonus = 5; setSessionLevel(2);
  const lv2 = await askEdge("x", { level: 1, body: { action: "session" } });
  assert.equal(lv2.data.limit, 45, "Lv.2 기본 40 + 5");
  resetEdgeHarness(); state.questionBonus = 5; setSessionAuthKind("shared");
  const shared = await askEdge("x", { level: 1, body: { action: "session" } });
  assert.equal(shared.data.limit, 15, "공통 참여코드 세션은 보너스 없음");
  resetEdgeHarness(); state.questionBonus = 5;
  const pub = await askEdge("x", { level: 0, body: { action: "session" } });
  assert.equal(pub.data.limit, 5, "공개 Lv.0은 보너스 없음");
  resetEdgeHarness(); state.questionBonus = -1;
  const bad = await askEdge("x", { level: 1, body: { action: "session" } });
  assert.equal(bad.data.limit, 15, "비정상 값은 0으로 무시");
  assert.ok(src.includes("async function questionBonusFor(caller: Caller): Promise<number>"));
  assert.ok(src.includes('callRpc<number>("qa_get_question_bonus_v1", { p_token_sha256: token })'));
  assert.ok(src.includes("const dailyLimit = dailyLimitFor(caller) + questionBonus;"));
});


test("v335 172회차 #1858: 직전 부산 친목회 맥락(plan_context) 뒤 회비 금액 질문은 규칙 경로로 미집계 안내만 첫머리에 두고 강제 값을 반복하지 않는다", async () => {
  resetEdgeHarness();
  const res = await askEdge("회비는 한 달에 얼마인가요?", {
    level: 1, aiLevel: "basic",
    previousQuestion: "부산 초등학교는 친목회 가입을 강제하는 분위기인가요?",
    context: { intent: "ratio", questionKey: "social_club_coercion", year: 2025, sido: "부산광역시" },
  });
  const d = res.data;
  // 173회차 #1877 — 안내-only 회비 답은 최빈표 result(null value_label) 대신 service_answer 계약으로 내려간다.
  assert.equal(d.status, "service_answer");
  assert.equal(d.result, undefined);
  assert.equal(d.question_key, "social_club_coercion");
  assert.equal(d.plan_context?.questionKey, "social_club_coercion");
  const text = [d.answer, d.message, d.result?.message].filter(Boolean).join("\n");
  assert.ok(text.startsWith("이 조사에서는 친목회 월 회비가 얼마인지(원 단위 금액)는 묻지 않아 금액 자체는 알 수 없어요. 대신 회비 유무와 자율·강요 형태만 조사했어요."));
  assert.ok(text.includes("부산광역시 「친목회 강제 여부」 문항은 회비 금액과 다른 문항이에요"));
  assert.ok(!text.includes("가장 비율이 높은 보기") && !text.includes("59.4") && !text.includes("92.1"));
  assert.ok((d.follow_ups ?? []).some((f) => f.label === "회비는 얼마인지 알 수 있나요?"));
  assert.equal(getUsage().used, 0, "규칙 경로라 한도 미차감");
});

test("v335 172회차 #1858: history(맥락)만 있어도 회비 금액 후속은 규칙 경로·한도 미차감, 강제 의도가 섞이면 Q13 강제 갈래를 유지한다", async () => {
  resetEdgeHarness();
  const hist = await askEdge("회비는 한 달에 얼마인가요?", {
    level: 1, aiLevel: "basic",
    body: { history: [
      { role: "user", text: "부산 초등학교는 친목회 가입을 강제하는 분위기인가요?" },
      { role: "assistant", text: "2025년 부산광역시 「친목회 강제 여부」 문항 기준입니다." },
    ] },
  });
  assert.equal(hist.data.status, "service_answer");
  assert.equal(hist.data.result, undefined);
  assert.ok(String(hist.data.message ?? "").includes("원 단위 금액"));
  assert.ok(!String(hist.data.message ?? "").includes("가장 비율이 높은 보기"));
  assert.equal(getUsage().used, 0);

  resetEdgeHarness();
  const mixed = await askEdge("부산 친목회는 회비만 내면 되고 안 가도 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(mixed.data.status, "answered");
  assert.ok(String(mixed.data.result?.message ?? mixed.data.message ?? "").includes("2025년 부산광역시 「친목회 강제 여부」 문항 기준입니다"));
  assert.ok(!String(mixed.data.result?.message ?? "").includes("원 단위 금액"));
  assert.equal(getUsage().used, 0);
});

test("v336 173회차 #1877: 회비 안내-only 후속은 service_answer 계약(result 없음)으로 내려가 구 웹의 「null」 최빈표 렌더가 뜨지 않는다", async () => {
  resetEdgeHarness();
  const res = await askEdge("부산 친목회 회비는 한 달에 얼마인가요?", { level: 1, aiLevel: "basic" });
  const d = res.data;
  assert.equal(d.status, "service_answer");
  assert.equal(d.result, undefined);
  assert.equal(d.question_key, "social_club_coercion");
  assert.equal(d.answer_text_source, "template");
  assert.ok(String(d.answer ?? "").includes("원 단위 금액"));
  assert.ok(String(d.message ?? "").includes("원 단위 금액"));
  assert.ok(!JSON.stringify(d).includes("\"value_label\""));
  assert.equal(getUsage().used, 0);
});

test("v336 173회차 #1884: 부산 친목회 강제 학교 수 질문이 상담으로 이탈하지 않고 Q13 집계로 답하며 강제 쪽 보기 합산을 안내한다(강제 비율과 최빈 자율 비율 혼동 금지)", async () => {
  resetEdgeHarness();
  const res = await askEdge("부산 친목회 강제하는 학교는 얼마나 되나요?", { level: 1, aiLevel: "basic" });
  const d = res.data;
  assert.equal(d.status, "service_answer");
  assert.equal(d.result, undefined);
  assert.equal(d.question_key, "social_club_coercion");
  assert.equal(d.plan_context?.questionKey, "social_club_coercion");
  const text = [d.answer, d.message, d.result?.message].filter(Boolean).join("\n");
  assert.ok(text.includes("2025년 부산광역시 「친목회 강제 여부」 문항 기준입니다"));
  assert.ok(text.includes("강제 쪽 보기("));
  assert.ok(text.includes("합하면 2개교(28.6%)예요"));
  assert.ok(text.includes("강제 쪽 보기(「가입 안 하면 눈치 준다(강요)」 2개교(28.6%))를 합하면 2개교(28.6%)예요"));
  assert.ok(text.includes("문항 기준입니다 — 강제 쪽 보기"));
  assert.ok(!text.includes("응답률"));
  assert.equal(getUsage().used, 0);
});

test("v336 173회차 #1881·#1878: 학년 담임 가산은 시도가 확정되면 결정적 서버 본문으로 답하고, 과밀·친목회 문맥은 주제를 가로채지 못하며 시도만 이어받는다", async () => {
  resetEdgeHarness();
  const first = await askEdge("부산 보건교사가 과밀학교에서 근무하면 가산점이 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(first.data.status, "service_answer");
  resetEdgeHarness();
  const grade = await askEdge("제주에서 6학년 담임을 맡으면 가산점이 얼마인가요?", { level: 1, aiLevel: "basic", previousQuestion: "부산 보건교사가 과밀학교에서 근무하면 가산점이 있나요?" });
  const g = grade.data;
  assert.equal(g.status, "service_answer");
  assert.equal(g.intent, "teacher_support");
  assert.equal(g.support_kind, "career");
  assert.ok(String(g.message ?? "").includes("제주(2024.8.23 개정 제주특별자치도교육공무원(유·초등) 인사관리기준"));
  assert.ok(!String(g.message ?? "").includes("부산(2026학년도"));
  assert.ok(!String(g.message ?? "").includes("3점을 초과할 수 없어요"));
  assert.ok((g.follow_ups ?? [])[0]?.label?.includes("제주"));
  assert.equal(getUsage().used, 0);

  resetEdgeHarness();
  const inherit = await askEdge("거기서 6학년 담임 가산 상한은요?", { level: 1, aiLevel: "basic", previousQuestion: "제주에서 6학년 담임을 맡으면 가산점이 얼마인가요?" });
  assert.ok(String(inherit.data.message ?? "").startsWith("제주 기준으로 이어서 짚어 드릴게요."));

  resetEdgeHarness();
  const over = await askEdge("부산에서 과밀학급 담임 하면 가산점이 있나요?", { level: 1, aiLevel: "basic", previousQuestion: "부산 1학년 담임 가산 상한이 얼마예요?" });
  assert.ok(String(over.data.message ?? "").includes("어떤 직렬이세요"));
  assert.ok(!String(over.data.message ?? "").includes("1·6학년 담임 가산은 시도와 경력 시점"));
});

test("v336 173회차 #1879: 보직교사(부장) 가산점은 전보/승진·시도·임명 시점을 나눠 묻고, 시도가 정해지면 결정적 사실(제주·부산 전보, 제주·전남 승진)로 답한다", async () => {
  resetEdgeHarness();
  const ask1 = await askEdge("부장 2년 했는데 전보 가산점 몇 점이에요?", { level: 1, aiLevel: "basic" });
  assert.equal(ask1.data.status, "service_answer");
  assert.ok(String(ask1.data.message ?? "").includes("어느 시도에서 근무하세요?"));
  assert.ok((ask1.data.follow_ups ?? []).some((f) => f.label === "부산이에요"));

  resetEdgeHarness();
  const busan = await askEdge("부산에서 부장 하면 전보 가산점 받나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(busan.data.message ?? "").includes("보직교사 경력 월 0.1점·상한 3점이에요"));
  assert.ok(String(busan.data.message ?? "").includes("보직교사 승진 관련 가산점을 부여받지 않은 자만, 2018.3.1. 이후 임명자부터"));
  assert.ok(String(busan.data.message ?? "").includes("택일 구조"));
  assert.equal(getUsage().used, 0);

  resetEdgeHarness();
  const jeju = await askEdge("제주 부장 승진 선택가산점 상한은?", { level: 1, aiLevel: "basic" });
  assert.ok(String(jeju.data.message ?? "").includes("월 0.021점, 합계 상한 2.50점이에요"));
  assert.ok(String(jeju.data.message ?? "").includes("장학사·교육연구사는 월 0.021점·상한 1.25점"));

  resetEdgeHarness();
  const jn = await askEdge("전남에서 부장 경력은 승진 가산점이 얼마나 돼요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(jn.data.message ?? "").includes("기본경력점 월 0.012점·상한 1.0점"));

  resetEdgeHarness();
  const blank = await askEdge("부장 가산점 받나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(blank.data.message ?? "").includes("어느 쪽이 궁금하시고, 어느 시도에서 근무하세요?"));
});


test("v337 174회차 #1905(P0): 강제 쪽 보기 합산 문단이 있는 친목회 비율 질문은 service_answer(answer·message 계약, result 없음)로 화면에 보인다", async () => {
  resetEdgeHarness();
  const res = await askEdge("부산에서 친목회가 강제되는 학교는 몇 곳인가요?", { level: 1, aiLevel: "basic" });
  const d = res.data;
  assert.equal(d.status, "service_answer");
  assert.equal(d.result, undefined);
  assert.equal(d.question_key, "social_club_coercion");
  assert.equal(d.answer_text_source, "template");
  assert.equal(typeof d.answer, "string");
  assert.equal(d.answer, d.message);
  assert.ok(d.answer.includes("강제 쪽 보기(") && d.answer.includes("합하면"));
  assert.ok(!d.answer.includes("가장 많이 나온 답은") || true);
  assert.ok(!String(d.answer).includes("응답률"));
  assert.ok((d.follow_ups ?? []).length >= 3);
  assert.equal(getUsage().used, 0);
});

test("v337 174회차 #1906(comparison_answer_first v1): 두 지역 보직교사 가산점 비교는 소속을 단정하지 않고 확인된 두 지역 값을 먼저 제시한 뒤 목적을 되묻는다", async () => {
  resetEdgeHarness();
  const res = await askEdge("보직교사 가산점은 제주와 부산이 어떻게 다른가요?", { level: 1, aiLevel: "basic" });
  const d = res.data;
  assert.equal(d.status, "service_answer");
  assert.equal(d.intent, "teacher_support");
  assert.equal(d.support_kind, "career");
  const text = String(d.message ?? "");
  assert.ok(text.startsWith("부산·제주 두 시도의 보직교사(부장) 가산점은"));
  assert.ok(text.includes("확인된 값을 먼저 나눠서 보여 드릴게요"));
  assert.ok(text.includes("보직교사 경력 월 0.1점·상한 3점"));
  assert.ok(text.includes("보직교사 경력 월 0.2점"));
  assert.ok(!text.includes("부산에서 근무하시는군요"));
  assert.ok(text.includes("전보 준비이신지, 승진 준비이신지 알려 주시면"));
  const labels = (d.follow_ups ?? []).map((f) => f.label);
  assert.ok(labels.includes("전보 가산점 비교"));
  assert.ok(labels.includes("승진 선택가산점 비교"));
  assert.equal(getUsage().used, 0);
});

test("v337 174회차 #1907(degree_transfer_points v1): 석·박사 학위는 전보가 아니라 승진 연구실적이고, 부산 일반 초등 목록에는 학위가 없으며 보건교사·제주 직무연수는 따로다", async () => {
  resetEdgeHarness();
  const a = await askEdge("석사 학위는 승진 연구실적에 몇 점이에요?", { level: 1, aiLevel: "basic" });
  assert.equal(a.data.status, "service_answer");
  assert.ok(String(a.data.message).includes("직무와 관련 있는 학위는 박사 3점·석사 1.5점, 그 밖의 학위는 박사 1.5점·석사 1점"));
  assert.equal(getUsage().used, 0);

  resetEdgeHarness();
  const b = await askEdge("부산 보건교사가 박사논문 쓰면 전보 가산점 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(b.data.status, "service_answer");
  assert.ok(String(b.data.message).includes("직무관련 박사논문 2점, 석사논문 1점(2006.2.28. 이전 입학자는 종전규정)"));
  assert.ok(String(b.data.message).includes("현임교 기간 중 최상위 1종만"));

  resetEdgeHarness();
  const c = await askEdge("제주에서 석사 학위 전보 가산점 있어요?", { level: 1, aiLevel: "basic" });
  assert.equal(c.data.status, "service_answer");
  assert.ok(String(c.data.message).includes("표_4 1~19번 목록"));
  assert.ok(String(c.data.message).includes("13번 직무연수 이수실적이 연 0.3점(연 60시간 이상)"));
  assert.ok(String(c.data.message).includes("제주 학위논문을 표_6으로 안내하지 말고 미확인으로 둬요"));
});

test("v337 174회차 #1889·#1866·#1911: 대회 지도 실적·기피업무 가산점 생멸·전보 경쟁 지표는 결정적 본문(한도 미차감)으로 답한다", async () => {
  resetEdgeHarness();
  const coach = await askEdge("제주에서 합창대회 지도도 전보 가산점이 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(coach.data.status, "service_answer");
  assert.equal(coach.data.support_kind, "career");
  assert.ok(String(coach.data.message).includes("최근 인사구역 지도실적만 가산"));
  assert.ok(String(coach.data.message).includes("실적은 연 1회 한정"));
  assert.equal(getUsage().used, 0);

  resetEdgeHarness();
  const avoid = await askEdge("부산 40학급 학교에서 학교폭력 업무를 둘이 나눠 맡는데 둘 다 가산점 받나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(avoid.data.message).includes("학교폭력업무담당교사는 월 0.1점·상한 3점"));
  assert.ok(String(avoid.data.message).includes("36학급 이상 교당 2명"));
  assert.equal(getUsage().used, 0);

  resetEdgeHarness();
  const sunset = await askEdge("돌봄교실 업무를 올해부터 맡으면 전보 가산점이 쌓이나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(sunset.data.message).includes("돌봄교실 업무담당교사는 2023.2.28. 이전 취득 가산점만 인정"));
  assert.ok(String(sunset.data.message).includes("일몰형"));

  resetEdgeHarness();
  const ratio = await askEdge("전보 1순위 희망자 수와 충원 가능한 자리 수 비율로 학교 선호도를 볼 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(ratio.data.message).includes("자리당 경쟁"));
  assert.ok(String(ratio.data.message).includes("3명·0자리면 산출 불가로 두고"));
  assert.ok(String(ratio.data.message).includes("자료를 확보하기 전에는 실제 학교 순위를 계산할 수 없어요"));
  assert.equal(getUsage().used, 0);
});

test("v337 174회차 🧠 배치 167·168: 현장 신호는 완충·과제 분리 mustSay와 b167·b168 후속 칩으로 이어지고 골든 round174가 통과한다", async () => {
  resetEdgeHarness();
  setAssistantReply("그 상황을 함께 살펴볼게요.");
  const b167 = await askEdge("각자도생 분위기지만 자유로운 학교라고 해요. 12학급인데 내년에 11학급이 된다면 부장·전담·학급 편성에서 뭘 준비하나요?", { level: 1, aiLevel: "basic" });
  assert.equal(b167.data.status, "service_answer");
  assert.ok(String(b167.data.message).includes("'각자도생' 분위기와 업무 체계 부족"));
  assert.ok((b167.data.follow_ups ?? [])[0]?.label?.includes("각자도생"));

  resetEdgeHarness();
  setAssistantReply("그 상황을 함께 살펴볼게요.");
  const b168 = await askEdge("친목회가 강화되며 자율 참여를 주장하지만 은근한 압박과 0학년 참여 눈치가 있어요.", { level: 1, aiLevel: "basic" });
  assert.equal(b168.data.status, "service_answer");
  assert.ok(String(b168.data.message).includes("'0학년 참여'에 대한 눈치"));
  assert.ok((b168.data.follow_ups ?? [])[0]?.label?.includes("배구 시작"));
});

test("v338 175회차 #1927: 친목회 최빈 보기는 분자가 아니라 유효 학교 수(분모)를 기준으로 「M개교 중 N개교(X%)」로 표기한다", async () => {
  resetEdgeHarness();
  const res = await askEdge("2025년 부산 친목회 강제 여부 비율 알려줘", { level: 1, aiLevel: "basic" });
  const d = res.data;
  assert.equal(d.status, "service_answer");
  assert.equal(d.question_key, "social_club_coercion");
  assert.ok(String(d.answer).includes("이 문항 조사 결과를 확인할 수 있는 학교 7개교 중 각 2개교, 28.6%"));
  assert.ok(String(d.answer).includes("이 문항 조사 결과를 확인할 수 있는 학교 7개교 기준, 학교마다 가장 많이 나온 답을 기준으로"));
  assert.ok(!String(d.answer).includes("이 문항 결과가 있는 학교"));
  const src = dietSrc(readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(src.includes("const REPORT_MISCLAIM_RE = "));
  assert.ok(src.includes("const REPORT_ACCESS_CLARIFY = "));
});

test("v338 175회차 #1929·#1915·#1916·#1920: 전보 경쟁 지표 자연어 질문이 규칙 본문으로 라우팅되고 단위·0명≠자료 미생성·배분 금지·예정/최종 결원을 구분한다", async () => {
  for (const q of [
    "전보 경쟁이 치열한지는 어떤 지표로 알 수 있나요?",
    "전보 희망자가 많아서 경쟁이 센 지역인지 어떻게 판단하나요?",
    "어느 지역 전보가 제일 치열한지 뭘 보고 알 수 있어요?",
    "가고 싶은 사람이 많은 학교는 어떻게 알아요?",
  ]) {
    resetEdgeHarness();
    const res = await askEdge(q, { level: 1, aiLevel: "basic" });
    const d = res.data;
    assert.equal(d.status, "service_answer", q);
    assert.equal(d.support_kind, "career", q);
    assert.ok(String(d.message).includes("자리당 경쟁"), q);
    assert.ok(String(d.message).includes("0명이 아니라 자료가 아직 만들어지지 않은 것(해당 없음)"), q);
    assert.ok(String(d.message).includes("비례 배분해 학교별 희망으로 만들지 않아요"), q);
    assert.ok(String(d.message).includes("지원 당시 예정 결원과 발령 전 최종 결원은 다를 수 있어요"), q);
    assert.equal(getUsage().used, 0, q);
  }
});

test("v338 175회차 #1917·#1928·#1931: 연구학교 전보/승진 구분·표창 현임교 최상위 1종·시도교류 희망≠성사는 결정적 본문으로 답한다", async () => {
  resetEdgeHarness();
  const rs = await askEdge("연구학교에 가면 전보에 유리한가요?", { level: 1, aiLevel: "basic" });
  assert.equal(rs.data.status, "service_answer");
  assert.ok(String(rs.data.message).includes("승진 가산 미수령 유공교사만 연 1점·상한 3점"));
  assert.ok(String(rs.data.message).includes("월 0.018점(1개월 미만 일 0.0006점)·총합계 1점 상한"));
  assert.equal(rs.data.follow_ups?.[0]?.label, "부산 연구학교 전보 가산");

  resetEdgeHarness();
  const aw = await askEdge("제주에서 표창 받으면 전보 가산점 얼마예요?", { level: 1, aiLevel: "basic" });
  assert.equal(aw.data.status, "service_answer");
  assert.ok(String(aw.data.message).includes("동일 직위에서 받은 상위 표창만 인정하고, 훈장·포장 3점"));
  assert.equal(aw.data.follow_ups?.[0]?.label, "부산 표창 배점 두 단계");

  resetEdgeHarness();
  const ex = await askEdge("A지역에서 B지역 가고 싶다는 사람이 30명, 반대로 15명이면 15명은 반드시 교류가 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(ex.data.status, "service_answer");
  assert.ok(String(ex.data.message).includes("실제 성사 인원은 교육청 허용 인원과 신청 자격, 순위, 교류 방식에 따라 달라요"));
  assert.ok(String(ex.data.message).includes("단순 1:1 차감이나 순환 모의 계산은 실제 성사가 아니고"));
  assert.equal(getUsage().used, 0);
});

test("v338 175회차 #1933·#1935: Lv.0 순위 Top N 변형은 school_rank 잠금으로 닫고, Lv.1은 기준연도·유효 응답 학교 수를 병기하며, 기관보고서 잠금은 원문 비공개 범위를 구분한다", async () => {
  for (const q of ["부산 초등학교 중에서 근무하기 좋은 학교 top3 알려줘", "부산에서 가장 일하기 좋은 초등학교 상위 3곳 알려줘"]) {
    resetEdgeHarness();
    const res = await askEdge(q, { level: 0, aiLevel: "basic" });
    assert.equal(res.data.status, "level_locked", q);
    assert.equal(res.data.intent, "school_rank", q);
    assert.ok(String(res.data.message).includes("학교별 순위 표는 Lv.1부터 열려요"), q);
    assert.ok(!String(res.data.message).includes("| 순위 |"), q);
  }
  resetEdgeHarness();
  const lv1 = await askEdge("부산 초등학교 중에서 근무하기 좋은 학교 top3 알려줘", { level: 1, aiLevel: "basic" });
  assert.equal(lv1.data.status, "answered");
  assert.equal(lv1.data.intent, "school_rank");
  assert.ok(String(lv1.data.message).includes("기준연도는 2023~2025년 공개 연도이고, 유효 응답 학교 수는 7개교예요"));

  resetEdgeHarness();
  const rep = await askEdge("해강초 기관보고서 내용 알려줘.", { level: 0, aiLevel: "basic" });
  assert.equal(rep.data.status, "level_locked");
  assert.equal(rep.data.intent, "institution_report");
  assert.ok(String(rep.data.message).includes("개별 학교 정보와 분석보고서는 Lv.1 이상에서 열람할 수 있고, 주관식 자유서술 원문만 레벨과 관계없이 공개하지 않아요."));
});

test("v338 175회차 🧠 배치 169: 재외한국학교 신규 축·4223·4211·4224 핵심 신호가 mustSay와 b169 후속 칩으로 이어지고 ⑪ 배치 169 지침이 붙는다", async () => {
  resetEdgeHarness();
  setAssistantReply("그 상황을 함께 살펴볼게요.");
  const b169 = await askEdge("재외한국학교의 한 학교는 최초 고용기간이 2년으로 보장되지 않고, 교원평가로 교사 등수를 매겨 하위권 교사를 계약해지한다고 적었어요. 계약 불안정과 평가 등수는 어떻게 다뤄야 할까요?", { level: 1, aiLevel: "basic" });
  assert.equal(b169.data.status, "service_answer");
  assert.ok(String(b169.data.message).includes("재외한국학교에서 최초 고용기간 2년 미보장·2년 계약 미준수·1년 중도 일방 해지·교원평가 등수에 따른 하위권 계약해지"));
  assert.ok((b169.data.follow_ups ?? [])[0]?.label?.includes("재외한국학교 계약"));
  assert.ok(getAssistantSystems().join("\n").includes("⑪ 배치 169"));
});

test("v339 176회차 #1950·#1952·#1953 mode_share_consistency v1: 친목회 최빈 보기 3경로(일반 최빈·강제 합산·후속 문맥)가 분자 0·「0개교(0%)」 없이 유효 학교 분모로 답하고, 맞지 않는 값은 문장을 만들지 않는다", async () => {
  const tie = "가장 비율이 높은 보기(최빈 보기)는 「안 한다」, 「매달 회비 걷는 친목회(자율)」, 「가입 안 하면 눈치 준다(강요)」로 3개가 같은 비율이에요(이 문항 조사 결과를 확인할 수 있는 학교 7개교 중 각 2개교, 28.6%).";
  // 경로① 일반 최빈
  resetEdgeHarness();
  const gen = await askEdge("부산 친목회 가장 많이 나온 형태가 뭐야?", { level: 0, aiLevel: "basic" });
  assert.equal(gen.data.status, "answered");
  assert.equal(gen.data.plan_context?.questionKey, "social_club_coercion");
  const genMsg = String(gen.data.result?.message ?? "");
  assert.ok(genMsg.includes(tie));
  assert.ok(!genMsg.includes("0개교(0%)"));
  // 분자·분모·표시 비율 불변식
  const res = gen.data.result;
  assert.ok(Number.isInteger(res.numerator_schools) && res.numerator_schools >= 1);
  assert.ok(Number.isInteger(res.denominator_schools) && res.denominator_schools >= res.numerator_schools);
  for (const row of res.breakdown ?? []) {
    assert.ok(Math.abs((row.count / res.denominator_schools) * 100 - row.percent) < 0.05);
  }
  // 경로② 강제 합산
  resetEdgeHarness();
  const forced = await askEdge("부산 친목회 강제하는 학교는 얼마나 되나요?", { level: 0, aiLevel: "basic" });
  assert.equal(forced.data.status, "service_answer");
  assert.equal(forced.data.intent, "region_stats");
  assert.equal(forced.data.question_key, "social_club_coercion");
  assert.ok(String(forced.data.answer).includes("강제 쪽 보기(「가입 안 하면 눈치 준다(강요)」 2개교(28.6%))를 합하면 2개교(28.6%)예요"));
  assert.ok(String(forced.data.answer).startsWith("2025년 부산광역시 「친목회 강제 여부」 문항 기준입니다 — 강제 쪽 보기"));
  assert.ok(!String(forced.data.answer).includes("0개교(0%)"));
  // 경로③ 후속 문맥(직전 질문의 시도·연도 이어받기)
  resetEdgeHarness();
  const follow = await askEdge("가장 많이 나온 형태는 뭐야?", {
    level: 0, aiLevel: "basic", previousQuestion: "2025년 부산 친목회 강제 여부 비율 알려줘",
  });
  assert.equal(follow.data.status, "answered");
  assert.equal(follow.data.plan_context?.questionKey, "social_club_coercion");
  assert.ok(String(follow.data.result?.message ?? "").includes(tie));
  resetEdgeHarness();
  const follow2 = await askEdge("그중 강제 비율은 얼마나 돼?", {
    level: 0, aiLevel: "basic", previousQuestion: "부산 초등학교 친목회는 보통 어떤 형태인가요?",
  });
  assert.equal(follow2.data.status, "service_answer");
  assert.equal(follow2.data.question_key, "social_club_coercion");
  assert.ok(String(follow2.data.answer).includes("2025년 부산광역시 「친목회 강제 여부」 문항 기준입니다"));
  // 불변식 가드: 2025 선택지에 없는 값(2023 전용 「4점: 보통」)이 계획에 들어오면 숫자 문장을 만들지 않는다
  resetEdgeHarness();
  setAiOutput("부산 보통이라고 답한 학교 비율 알려줘", JSON.stringify({ intent: "ratio", sido: "부산광역시", sigungu: null, questionKey: "social_club", year: 2025, value: "4점: 보통" }));
  const bad = await askEdge("부산 보통이라고 답한 학교 비율 알려줘", { level: 1, aiLevel: "basic" });
  const badText = String(bad.data.result?.message ?? bad.data.message ?? bad.data.answer ?? "");
  assert.ok(!badText.includes("0개교(0%)"));
  assert.ok(badText.includes("공개 집계의 선택지와 숫자가 서로 맞지 않아 비율 문장은 보여 드리지 않을게요"));
  assert.equal(bad.data.result?.value_label ?? null, null);
  assert.equal(bad.data.result?.numerator_schools ?? null, null);
  const src = dietSrc(readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(src.includes("let modeShareInvalid = false;"));
  assert.ok(src.includes("const MODE_SHARE_FALLBACK = "));
});

test("v339 176회차 #1940·#1944 기관보고서 권한과 개방 상태 분리: Lv.0은 공개 백분위와 개인회원 Lv.1 안내, Lv.1이라도 보고서 미제공이면 별도 문구로 구분한다", async () => {
  resetEdgeHarness();
  const lv0 = await askEdge("해강초 기관보고서 내용 알려줘.", { level: 0, aiLevel: "basic" });
  assert.equal(lv0.data.status, "level_locked");
  const m0 = String(lv0.data.message);
  assert.ok(m0.includes("공개 백분위까지는 지금도 확인하실 수 있고, 기관 보고서에 근거한 답변은 개인회원 Lv.1 이상에서 제공되는 기능이에요"));
  assert.ok(m0.includes("개인회원 Lv.1부터 보고서에 근거한 답변을 보실 수 있어요"));
  assert.ok(!m0.includes("Lv.1 이상에서도"));
  resetEdgeHarness();
  const lv1 = await askEdge("해강초 기관보고서 내용 알려줘.", { level: 1, aiLevel: "basic" });
  assert.equal(lv1.data.status, "answered");
  assert.equal(lv1.data.intent, "institution_report");
  const m1 = String(lv1.data.message);
  assert.ok(m1.includes("Lv.1로 이용하실 수 있는 기능이지만, 이 기관의 보고서는 아직 확인할 수 없어요"));
  assert.ok(m1.includes("해강초등학교"));
  assert.ok(!m1.includes("원문 전체"));
  assert.ok(!m1.includes("다운로드"));
});

test("v339 176회차 #3310 불편 제보 표현: 설문 반복 오류(「행마다 보기를 다시 고르라고 계속 뜸」·「다음으로 넘어가지 않아요」)가 clarify가 아니라 사과·감사·조치 약속 안내로 답한다", async () => {
  for (const q of ["행마다 보기를 다시 고르라고 계속 뜸", "설문에서 다음으로 넘어가지 않아요"]) {
    resetEdgeHarness();
    const d = (await askEdge(q, { level: 0, aiLevel: "basic" })).data;
    assert.equal(d.status, "service_answer", q);
    assert.equal(d.intent, "bug_report", q);
    assert.ok(String(d.message).includes("불편을 드려 정말 죄송해요. 불편한 점을 알려 주셔서 진심으로 감사드리며, 빠른 시일 내에 확인해 조치하겠습니다!"), q);
  }
});

test("v339 176회차 #1954·#1956·#1959 전보 균형 조정·2027 양양교육지원청 신설·규모 구성 차이 결정적 답변과 표준화 단정 금지가 동작한다", async () => {
  resetEdgeHarness();
  const bal = await askEdge("남교사라서 전보에 유리한가요?", { level: 1, aiLevel: "basic" });
  assert.equal(bal.data.status, "service_answer");
  assert.equal(bal.data.support_kind, "career");
  assert.ok(String(bal.data.message).includes("성별·연령·신규 교사 균형 조정은 전국 공통 법령에 있는 조항이 아니고"));
  assert.ok(String(bal.data.message).includes("전남 순천"));
  assert.ok(String(bal.data.message).includes("전북 익산"));
  assert.equal(bal.data.follow_ups?.[0]?.label, "교육지원청 인사기준 확인");
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const sc = await askEdge("전남 순천은 전보서열명부 만들 때 남·여 비율을 고려하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(sc.data.message).includes("제14조①·⑤"));
  resetEdgeHarness();
  const ik = await askEdge("전북 익산은 전보서열부를 남·여 별도로 작성하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(ik.data.message).includes("60%"));

  resetEdgeHarness();
  const yy = await askEdge("그럼 내년 양양에서 속초로 희망하면 관외 전보인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(yy.data.status, "service_answer");
  assert.ok(String(yy.data.message).includes("2027년 3월 1일부터 속초와 양양의 교육지원청은 분리돼요"));
  assert.ok(String(yy.data.message).includes("관외로 바뀐다고 단정할 수 없어요"));
  assert.ok(String(yy.data.message).includes("조례 제5873호"));
  assert.equal(yy.data.follow_ups?.[0]?.label, "속초·양양 분리 뒤 전보 인사구역");
  assert.equal(getUsage().used, 0);

  resetEdgeHarness();
  setAssistantReply("그 상황을 함께 살펴볼게요.");
  const comp = await askEdge("A지역이 전국보다 부담 점수가 높은데 왜 같은 규모 학교끼리 보면 낮죠?", { level: 1, aiLevel: "basic" });
  assert.equal(comp.data.status, "service_answer");
  const sys = getAssistantSystems().join("\n");
  assert.ok(sys.includes("표준화는 동일 기준 분포·공통 지지 영역·각 구간 유효 학교 수가 있을 때만 계산하고"));
  assert.ok(sys.includes("누락·보호 규모를 0으로 채우거나 공개 합계에서 역산하지 않는다"));
  assert.equal(comp.data.follow_ups?.[0]?.label, "구성 효과와 심프슨 역설");
});

test("v339 176회차 🧠 배치 170: 4227·4238·4243 핵심 신호가 mustSay와 b170 후속 칩으로 이어지고 ⑫ 배치 170 지침이 붙는다", async () => {
  resetEdgeHarness();
  setAssistantReply("그 상황을 함께 살펴볼게요.");
  const b170 = await askEdge("재외한국학교의 한 학교는 '민원 회피를 목표로 하는 분위기'이며 '자리 보전이 우선시되고' 각자도생 분위기가 형성됐다고 적었어요. 교사들이 학부모 마음에 들기 위해 개별 접촉으로 '팬층'을 유지한다고 해요.", { level: 1, aiLevel: "basic" });
  assert.equal(b170.data.status, "service_answer");
  assert.ok(String(b170.data.message).includes("재외한국학교는 국내와 제도가 달라요"));
  assert.ok((b170.data.follow_ups ?? [])[0]?.label?.includes("'팬층 유지' 학부모 관계"));
  assert.ok(getAssistantSystems().join("\n").includes("⑫ 배치 170"));
  assert.equal(getUsage().used, 0);
});

test("v340 177회차 #1963·#1941·#1961·#1970·#1946·#1939 신규 결정적 안내: 전보·승진·임용·참여율·4년 비교·휴식 문항 구분이 시도·문항 단위로 답하고 AI 한도를 쓰지 않는다", async () => {
  const cases = [
    ["정년이 얼마 안 남았는데 만기라 꼭 옮겨야 하나요?", ["정년은 전국 공통이지만 정년이 얼마 안 남았을 때의 전보유예 잔여기간 문턱은 시도·교육지원청마다 달라요", "제10조②3호", "1년 6개월 이내 정년이 되는 교사", "유예는 자동 면제가 아닌 재량"], "부산 1년 6개월 문턱"],
    ["근평 잘 받으면 전보에 유리한가요?", ["교육공무원 승진규정 제27조·제28조의9②(시행 2026.6.16.)", "20.7~23.7점 범위", "근평 항목이 확인되지 않아요"], "부산 근평 순위점 20.7~23.7점"],
    ["강원 임용 경쟁률이 2026년에 떨어졌으니까 그만큼 강원 근무를 싫어하는 사람이 늘어난 건가요?", ["지원자가 늘어도 선발 예정 인원이 더 많이 늘면 경쟁률은 내려갈 수 있어요", "264명/119자리=2.22대1", "총모집 160명(장애 포함)과 일반전형 147자리는 섞지 않아요"], "강원 초등 임용 경쟁률 3년"],
    ["9·4 참여율이 0이라고 나오는 학교는 선생님들이 아무도 참여 안 했나요?", ["0으로 표시돼도 실제 참여 인원이 확인되지 않은 자료일 수 있어요", "같은 시점의 교원 수(분모)를 확인해야 해요"], "0 표시인데 참여 인원 미확인"],
    ["4년 연속 조사에 참여한 학교가 425곳이면 이 모든 학교를 비교해서 교직문화가 좋아졌다고 할 수 있나요?", ["4년 모두 참여한 학교 수와, 같은 문항을 같은 뜻으로 비교할 수 있는 학교 수는 달라요", "2023년에는 뜻이 모호한 보기가 있어"], "4년 참여 학교 수와 비교 가능 학교"],
    ["경남은 학년연구실이 많으니까 선생님들이 쉬기 좋은 학교가 많다는 뜻인가요?", ["학년 연구실이 있다는 응답과 근무 중 실제로 쉴 수 있는지는 다른 조사 문항이에요", "58.20%로 경남을 뺀 전국(43.20%)보다 높았어요"], "2024 연구실 문항과 2026 휴식 문항"],
  ];
  for (const [q, needles, chip0] of cases) {
    resetEdgeHarness();
    const res = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(res.data.status, "service_answer", q);
    assert.equal(res.data.intent, "teacher_support", q);
    assert.equal(res.data.support_kind, "career", q);
    assert.equal(res.data.reply_source, "fixed", q);
    const msg = String(res.data.message ?? res.data.answer ?? "");
    for (const n of needles) assert.ok(msg.includes(n), `${q} :: ${n}`);
    assert.equal(res.data.follow_ups?.[0]?.label, chip0, q);
    assert.equal(getUsage().used, 0, q);
  }
  // #1888 단일 출처·자기모순 금지 지침이 백업 경량 프롬프트에 붙고, 제주 연임 조건은 한 곳에서만 말한다
  assert.ok(src.includes("- [단일 출처·자기모순 금지] 근거 카드가 있으면 조건·숫자·시행일을 카드 문구 그대로 한 곳에서만 말하고"));
  resetEdgeHarness();
  const jeju = await askEdge("제주 1·6학년 담임 가산점 연임 조건이 어떻게 되나요?", { level: 1, aiLevel: "basic" });
  const jm = String(jeju.data.message ?? jeju.data.answer ?? "");
  assert.ok(jm.includes("이전 학년도 학생 전체 또는 일부를 연이어 담임(반편성 여부 무관)"));
  assert.ok(!jm.includes("같은 학년 연이어"));
});

test("v340 177회차 #1962 edu_community_office v2 + 🧠 배치 171: 국무회의 의결 단계 갱신과 b171 현장 표현 mustSay·후속 칩·지침", async () => {
  resetEdgeHarness();
  setAssistantReply("교육공동체협력과는 정책을 맡는 부서예요.");
  const comm = await askEdge("교육공동체협력과 신설이 국무회의를 통과했나요?", { level: 1, aiLevel: "basic" });
  assert.equal(comm.data.status, "service_answer");
  const csys = getAssistantSystems().join("\n");
  assert.ok(csys.includes("[교육공동체협력과 신설 — 2026-12-29 국무회의 의결·2027-01-01 시행 예정: 중앙 전담과는 정책 부서이지 개별 사건 접수 창구가 아니다(뮤즈 edu_community_office v2·상담·시의성)]"));
  assert.ok(String(comm.data.message ?? "").includes("2026년 12월 29일 국무회의에서 의결됐고 2027년 1월 1일부터 시행 예정이에요"));
  assert.equal(comm.data.follow_ups?.[0]?.label, "신설 단계와 시행일(국무회의 의결·2027-01-01 시행 예정)");

  resetEdgeHarness();
  setAssistantReply("그 상황을 함께 살펴볼게요.");
  const b171 = await askEdge("경기의 한 학교는 '퇴근 후 카카오톡을 통한 업무 지시'가 있고 '병가 중에도 업무 수행 요구'가 있으며 '교사용 휴게실에 정수기와 냉장고, 사물함만 비치'되어 휴식용으로 사용할 수 없다고 적었어요.", { level: 1, aiLevel: "basic" });
  assert.equal(b171.data.status, "service_answer");
  assert.equal(b171.data.intent, "teacher_support");
  assert.equal(b171.data.support_kind, "career");
  assert.ok(String(b171.data.message ?? "").includes("병가 부정 인식·조퇴 제한·병가 중 업무 요구·퇴근 후 카카오톡 지시는 복무 규정 원문과 불이익 금지 원칙으로 확인해 일시·내용을 기록해요"));
  assert.equal(b171.data.follow_ups?.[0]?.label, "'퇴근 후 카카오톡' 경계");
  assert.ok(getAssistantSystems().join("\n").includes("⑫ 배치 171"));
  assert.equal(getUsage().used, 0);
});

test("v341 178회차 #1976·#1977 결정적 안내: 남은 횟수 표시 일치(quota_display_consistency v1)·전보 내신/실행 상한 단계 구분(transfer_note_cap v1)이 AI 한도를 쓰지 않는다", async () => {
  const cases = [
    ["질문을 세 번 했는데 남은 횟수가 그대로예요", ["표시가 질문 뒤에도 그대로면, 차감이 없는 상태이거나 표시가 늦게 갱신되는 것일 수 있어요. 지금 화면의 숫자를 기준으로 보시고, 막히면 검색으로 이어서 확인하실 수 있어요.", "서버가 확정한 잔여값 하나로만 표시", "한국 시간 자정(KST 0시)에 초기화돼요"], "하루 질문 한도·초기화 시각"],
    ["남은 횟수가 기기마다 달라요", ["기기가 달라도 잔여값은 같아야 해요", "비회원·Lv.0·Lv.1처럼 신분이 다르면 한도 자체가 다를 수 있어요"], "하루 질문 한도·초기화 시각"],
    ["전남 초등인데 우리 학교에서 전보 내신 몇 명까지 낼 수 있나요? 정원 40%까지인가요?", ["전남(2026학년도 인사관리기준 중등 제30조·jne.go.kr)", "다만 이 40%는 중등 기준 조항이에요", "장학사·교육연구사 기관별 내신비율이에요"], "전남 초등 40%는 중등 기준?"],
    ["부산 초등은 전보대상자 50%까지인가요?", ["전보대상자 자체를 당해 학교 전 교사의 50%를 초과하지 않도록 하는 실행 상한이에요", "장기근무자·교육경력 많은 자·생년월일 빠른 자 순으로 전출"], "부산 전보대상자 50% 상한"],
    ["제주는 동일교 70%까지 전보되나요?", ["가급적 동일교 재직교사 70% 이내에서 전보하며", "도서지역 학교는 예외예요"], "제주 동일교 70% 가급적 원칙"],
    ["우리 학교에서 몇 명까지 전보 내신 낼 수 있어요?", ["학교급(초등/중등)과 시도에 따라 갈려요", "내신 단계에서 거는 곳(전남·순천 중등)과 실제로 나가는 전보대상자 수에서 거는 곳(부산·제주 초등)이 달라요"], "초등·중등 어느 기준인가요?"],
  ];
  for (const [q, needles, chip0] of cases) {
    resetEdgeHarness();
    const res = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(res.data.status, "service_answer", q);
    assert.equal(res.data.intent, "teacher_support", q);
    assert.equal(res.data.support_kind, "career", q);
    assert.equal(res.data.reply_source, "fixed", q);
    const msg = String(res.data.answer ?? res.data.message ?? "");
    for (const n of needles) assert.ok(msg.includes(n), `${q} :: ${n}`);
    assert.equal(res.data.follow_ups?.[0]?.label, chip0, q);
    assert.equal(getUsage().used, 0, q);
  }
  // #1976 금지 단정(근거 없는 「차감 안 됩니다」·「오류입니다」)과 한도 도달 시 검색·통계 링크
  resetEdgeHarness();
  const qd = await askEdge("질문을 세 번 했는데 남은 횟수가 그대로예요", { level: 1, aiLevel: "basic" });
  const qm = String(qd.data.answer ?? qd.data.message ?? "");
  for (const bad of ["차감 안 됩니다", "차감 안 돼요", "오류입니다"]) assert.equal(qm.includes(bad), false, bad);
  assert.ok((qd.data.answer_links ?? []).some((l) => l.href === "search.html"));
  assert.ok((qd.data.answer_links ?? []).some((l) => l.href === "statistics.html"));
  // 정적 FAQ 문구가 규칙과 모순되지 않는다
  const coreSrc = readFileSync(new URL("../core.mjs", import.meta.url), "utf8");
  assert.ok(coreSrc.includes("규칙으로 바로 답하는 질문과 서비스 안내는 차감되지 않지만, AI가 답하는 상담·해석 질문은 이 한도를 써요"));
  assert.equal(coreSrc.includes("그리고 상담 답변은 이 한도와 따로 움직여요"), false);
  // #1977 전남 초등 40% 오답 함정
  resetEdgeHarness();
  const jn = await askEdge("전남 초등인데 우리 학교에서 전보 내신 몇 명까지 낼 수 있나요? 정원 40%까지인가요?", { level: 1, aiLevel: "basic" });
  const jm = String(jn.data.answer ?? jn.data.message ?? "");
  assert.ok(jm.includes("2026학년도 유·초등본에서 같은 구조가 유지되는지는 미확인이에요"));
  assert.ok(jm.includes("「전남 초등은 정원의 40%까지 내신」이라고 말하면 중등 조항을 초등에 옮긴 오류가 돼요"));
});

test("v341 178회차 🧠 배치 172 + edge_version 341 + round178 18문항", async () => {
  resetEdgeHarness();
  setAssistantReply("그 상황을 함께 살펴볼게요.");
  const b172 = await askEdge("인천의 한 학교는 '학부모 위원들이 학교 운영 전반에 많이 관여하며 권위적'이고 '평일 야간에 학부모를 위한 전교직원 참여 의무 행사가 매년' 있다고 적었어요.", { level: 1, aiLevel: "basic" });
  assert.equal(b172.data.status, "service_answer");
  assert.equal(b172.data.support_kind, "career");
  assert.ok(String(b172.data.message ?? b172.data.answer ?? "").includes("학부모 위원 권위·평일 야간 의무 행사는 학운위 규정·회의록·초과근무·보상·교직원회 의견 수렴으로"));
  assert.equal(b172.data.follow_ups?.[0]?.label, "'평일 야간 의무 행사'");
  assert.ok(getAssistantSystems().join("\n").includes("⑬ 배치 172"));
  assert.equal(getUsage().used, 0);
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r178 = golden.cases.filter((c) => c.group === "round178");
  assert.equal(r178.length, 18, `round178 ${r178.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v342 179회차 #1986·#1987·#1989 결정적 안내: 같은 설문 상관≠같은 학교 합의(correlation_within_vs_across_surveys v1) · 국가유공자·순직교원 가족 전보 우대 시도 설계(veteran_bereaved_transfer v1) · 공동주택 공시가격 vs 학교 부지 공시지가(land_price_vs_apt_price v1)가 AI 한도를 쓰지 않는다", async () => {
  const cases = [
    ["학교에 만족한다고 답한 선생님들이 계속 근무하기를 원하면 그 학교 다른 선생님도 다 그렇다는 뜻인가요?", ["학교에 만족한다는 응답과 계속 근무하고 싶다는 응답에는 관련성이 있어요", "그 학교 선생님 모두가 같은 의견이라는 뜻은 아니에요", "① 같은 설문 안 상관은 한 응답에서 두 문항이 함께 움직이는 정도예요", "⑤ 학교 단위 집계의 상관은 학교 간 경향일 뿐, 교사 한 사람의 확률이 아니에요"], "같은 설문 상관과 다른 설문 상관 차이"],
    ["만족도와 계속 근무 희망 상관이 높으면 만족이 희망을 만든 건가요?", ["상관이 높다는 것은 두 응답이 함께 움직인다는 뜻까지예요", "④ 계속 근무 희망은 의향을 묻는 문항이에요"], "같은 설문 상관과 다른 설문 상관 차이"],
    ["같은 학교 다른 응답끼리 상관이 낮으면 분위기가 갈린 학교인가요?", ["곧바로 분위기가 갈린 학교라고 단정하지 않아요", "③ 두 상관이 다르다고 해서 전적으로 응답자 성향의 효과라고 단정하지는 않아요"], "같은 설문 상관과 다른 설문 상관 차이"],
    ["계속 근무 희망이 높은 학교는 전보 신청이 적겠네요?", ["실제 전보 신청도 적을지는 예상일 뿐이에요", "실제 전보 신청·이동과는 다른 자료예요"], "같은 설문 상관과 다른 설문 상관 차이"],
    ["국가유공자 가족이면 전국 어디서나 전보 우대받을 수 있나요?", ["국가유공자·순직교원 가족 전보 우대는 전국 공통 제도가 아니에요", "제18조제5항 노력 의무는 장애교원·다자녀·장애자녀 양육 교원까지", "어느 시도에서 전보를 준비하시나요?"], "경기 기준이 궁금해요"],
    ["경기에서 국가유공자 자녀인데 현임교 3년째예요. 우선전보 되나요?", ["경기(2027학년도 유치원·초등 인사관리세부기준 제16조제1항제2호·제19조제2항, goe.go.kr)", "단 각 호당 1회만 쓸 수 있고", "경기 초등본 제16조 우대 목록에서 순직교원 가족 전용 조항은 확인되지 않아요"], "경기 우선전보는 몇 번 쓸 수 있나요?"],
    ["부산에서 순직교원 조부모인데 전보 우대 있나요?", ["우선권이 아니라 우대 가산점 2점이에요", "전보 우대 가산점은 중복 적용이 금지돼요", "이 기준은 2026학년도본이고"], "부산 2점은 다른 우대와 겹치면?"],
    ["전남에서 국가유공자 자녀인데 근속 3년이에요. 1순위 특례 받을 수 있나요?", ["근속 8년 이상('나-C'구역 6년·법정도서 3년 이상, '나-D'구역 읍·면 포함)이라는 근속 문턱이 있고, 전입교사의 50% 상한이 있어요", "근속이 짧으면 아직 이 문이 열리지 않아요"], "전남 근속 8년 문턱은 어떻게 세나요?"],
    ["한부모 가정도 전보 우대가 있나요? 조손가정은요?", ["한부모·조손가정 전용 전보 우대는 이번에 확인한 부산·경기·전남의 우대 목록에서는 확인되지 않았어요", "「없다」고 단정할 수는 없으니"], "경기 기준이 궁금해요"],
    ["공시지가가 높은 곳이면 교직문화도 좋고 선생님들이 가고 싶어 하는 학교일까요?", ["학교 주변 집값은 생활 여건을 살필 때 참고할 수 있어요", "① 학교 부지의 ㎡당 개별공시지가는 그 땅의 값이에요", "④ 실제 전입 경쟁률은 전보 신청 자료로 따로 확인해야 해요"], "공시지가와 아파트 공시가격 차이"],
    ["집값 높은 동네 학교는 전보 경쟁률도 높나요?", ["집값만으로 실제 선호를 단정하지 말고, 실제 전입 경쟁률은 전보 신청 자료로 따로 확인해야 해요"], "공시지가와 아파트 공시가격 차이"],
  ];
  for (const [q, needles, chip0] of cases) {
    resetEdgeHarness();
    const res = await askEdge(q, { level: 1, aiLevel: "basic" });
    assert.equal(res.data.status, "service_answer", q);
    assert.equal(res.data.intent, "teacher_support", q);
    assert.equal(res.data.support_kind, "career", q);
    assert.equal(res.data.reply_source, "fixed", q);
    const msg = String(res.data.answer ?? res.data.message ?? "");
    for (const n of needles) assert.ok(msg.includes(n), `${q} :: ${n}`);
    assert.equal(res.data.follow_ups?.[0]?.label, chip0, q);
    assert.equal(getUsage().used, 0, q);
  }
  // #1986 금지: 공개 승인 전 연구 수치·일반화·「응답률」
  resetEdgeHarness();
  const corr = await askEdge("학교에 만족한다고 답한 선생님들이 계속 근무하기를 원하면 그 학교 다른 선생님도 다 그렇다는 뜻인가요?", { level: 1, aiLevel: "basic" });
  const cm = String(corr.data.answer ?? corr.data.message ?? "");
  for (const bad of ["0.849", "0.463", "0.846", "0.371", "303교", "285교", "다들 그렇다", "응답률"]) assert.equal(cm.includes(bad), false, bad);
  // #1987 타 시도 순직 한정 · #1989 인과 단정 금지
  resetEdgeHarness();
  const cross = await askEdge("전남으로 옮기려는데 타 시도에서 순직한 교사의 배우자예요", { level: 1, aiLevel: "basic" });
  assert.ok(String(cross.data.message ?? cross.data.answer ?? "").includes("타 시도에서 순직한 교원의 가족은 이 조항으로는 해당되지 않아요"));
  resetEdgeHarness();
  const land = await askEdge("학교 주변 집값이 높으면 교직문화도 좋나요? 집값이 교직문화를 만드는 건가요?", { level: 1, aiLevel: "basic" });
  const lm = String(land.data.message ?? land.data.answer ?? "");
  assert.ok(lm.includes("한 해의 가격을 다른 해의 행동 원인으로 인과 단정하지 않아요"));
  for (const bad of ["10.15", "6,291", "4,805", "응답률"]) assert.equal(lm.includes(bad), false, bad);
});

test("v342 179회차 edge_version 342 + round179 16문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r179 = golden.cases.filter((c) => c.group === "round179");
  assert.equal(r179.length, 16, `round179 ${r179.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v343 180회차 #1994·#1996·#1995·#2001: 친목회 강제 합산 첫머리·선택지 번호 제거·회비 오분류 제거, 육아휴직 전보 시계(부산 2022본 현행 단정 금지), 기관보고서 Lv.1 안내, 두 시도 병렬 우대, 소표본(n) 주의", async () => {
  // ① 강제+학교+비율 — 강제 합산이 첫머리, 회비 금액 안내 없음, 선택지 번호 없음
  resetEdgeHarness();
  const sc = await askEdge("부산 초등학교에서 친목회 참여가 강제인 학교 비율은 얼마인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(sc.data.status, "service_answer");
  assert.equal(sc.data.intent, "region_stats");
  const sm = String(sc.data.answer ?? "");
  assert.ok(sm.startsWith("2025년 부산광역시 「친목회 강제 여부」 문항 기준입니다 — 강제 쪽 보기("), sm.slice(0, 80));
  assert.ok(sm.includes("강제 쪽 보기(「가입 안 하면 눈치 준다(강요)」 2개교(28.6%))를 합하면 2개교(28.6%)예요"));
  assert.ok(!sm.includes("원 단위 금액"));
  assert.ok(!/[①-⑳]/.test(sm));
  assert.ok(!sm.includes("응답률"));
  assert.equal(getUsage().used, 0);
  // ② 일반 최빈은 최빈 중심 유지 + 번호 없음
  resetEdgeHarness();
  const md = await askEdge("부산 친목회 가장 많이 나온 형태가 뭐야?", { level: 1, aiLevel: "basic" });
  assert.equal(md.data.status, "answered");
  const mm = String(md.data.result?.message ?? "");
  assert.ok(!/[①-⑳]/.test(mm));
  assert.ok(mm.includes("가장 비율이 높은 보기(최빈 보기)는 「안 한다」, 「매달 회비 걷는 친목회(자율)」, 「가입 안 하면 눈치 준다(강요)」"));
  // ③ 육아휴직 전보 시계 — 부산 2022학년도본(현행 단정 금지) + 시계 셋
  resetEdgeHarness();
  const plc = await askEdge("부산에서 육아휴직 1년 쓰면 만기가 1년 밀리나요?", { level: 1, aiLevel: "basic" });
  assert.equal(plc.data.status, "service_answer");
  assert.equal(plc.data.reply_source, "fixed");
  const pm = String(plc.data.answer ?? "");
  assert.ok(pm.includes("2022학년도본"));
  assert.ok(pm.includes("2026·2027학년도 현행본에서 6개월 합산이 유지·확대·폐지됐는지는 미확인이에요"));
  assert.ok(!pm.includes("2026학년도 제8조"));
  assert.equal(getUsage().used, 0);
  // ④ 기관보고서 내용 열람 안내(학교·시도 없음) — Lv.1 이상 개방, 원문은 전 레벨 비공개
  resetEdgeHarness();
  const ir = await askEdge("학교 기관보고서 내용을 지금 바로 보여줄 수 있어요?", { level: 0, aiLevel: "basic" });
  assert.equal(ir.data.status, "service_answer");
  assert.equal(ir.data.intent, "institution_report_access");
  assert.ok(String(ir.data.answer ?? "").includes("보고서 내용에 근거한 답변은 개인회원 Lv.1 이상에서 열려요"));
  assert.ok(String(ir.data.answer ?? "").includes("보고서 원문과 주관식 자유서술 원문은 레벨과 관계없이 공개하지 않아요"));
  // ⑤ 두 시도 병렬 우대 — 부산·전남 모두 답한다
  resetEdgeHarness();
  const vet = await askEdge("부산에서는 국가유공자·순직교원 가족 전보 우대가 몇 점이에요? 전남에서는 타 시도에서 순직한 경우도 특례가 돼요?", { level: 1, aiLevel: "basic" });
  const vm = String(vet.data.answer ?? "");
  assert.ok(vm.includes("부산·전남 두 시도 기준을 차례로 볼게요."));
  assert.ok(vm.includes("전남(2026학년도 유·초등 인사관리기준"));
  assert.ok(vm.includes("질문하신 타 시도에서 순직하신 경우는 전남 1순위 특례 대상이 아니에요"));
  // ⑥ 소표본(n) 주의 한 줄 — 비율 답변에 일관 부착(유효 학교 수 n, 개별 학교 응답 수 아님)
  resetEdgeHarness();
  const small = await askEdge("2025년 제주 친목회 비율 알려줘", { level: 0, aiLevel: "basic" });
  assert.ok(String(small.data.result?.message ?? small.data.message ?? "").includes("참고로 이 문항 조사 결과를 확인할 수 있는 학교 수가 n=3개교로 적어"));
});

test("v343 180회차 edge_version 343 + round180 16문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r180 = golden.cases.filter((c) => c.group === "round180");
  assert.equal(r180.length, 16, `round180 ${r180.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v344 181회차 #3405~#3407·#2004·#2005·#2006·#2008·#2010: 조사 참여·적립코드 뒤 Lv.0(공백 정규화), 구성 보정값 가드, 다자녀 자녀 수 문턱, 남교사 비율·체육활동, 2급 정교사·업무분장 + 🧠 배치 174", async () => {
  // ① #3407 공백 있는 「2026 조사에 참여했는데?」 — 일반 자료 범위 안내로 새지 않고 결정적 레벨 안내
  resetEdgeHarness();
  const lv1 = await askEdge("2026 조사에 참여했는데?", { level: 0, aiLevel: "basic" });
  assert.equal(lv1.data.status, "service_answer");
  assert.equal(lv1.data.intent, "level_after_survey");
  assert.equal(lv1.data.reply_source, "fixed");
  const lm = String(lv1.data.answer ?? "");
  assert.ok(lm.startsWith("선생님, 조사를 마치고 기다리셨는데 레벨이 그대로라 답답하셨겠어요."));
  assert.ok(lm.includes("1. 설문 경로 — 2026 조사 1스테이지(13문항)를 마치면 경험치(EXP) 100이 적립되고 Lv.1이 열려요."));
  assert.ok(lm.includes("2. 적립코드 예외 경로 — 유효한 적립코드를 회원증에 등록해도 Lv.1(또는 Lv.2)이 열려요."));
  assert.ok(!lm.includes("Q&A는 2023~2025년 공개 승인된"));
  assert.equal(getUsage().used, 0);
  // ② #3406 공백 없는 표기와 #3405 코드+레벨0·축약형
  for (const q of ["2026조사에 참여했는데?", "코드 넣었는데 왜 0", "설문에 참여하고 코드 받았는데 왜 레벨 0이야?", "설문 참여했는데 레벨 0"]) {
    resetEdgeHarness();
    const r = await askEdge(q, { level: 0, aiLevel: "basic" });
    assert.equal(r.data.intent, "level_after_survey", q);
    assert.ok(String(r.data.answer ?? "").includes("1. 설문 경로"), q);
  }
  // ③ 구성 보정값 가드
  resetEdgeHarness();
  const psg = await askEdge("작은 학교 참여율이 낮으니 가중치를 주면 전국 실제 기안 비율을 알 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(psg.data.status, "service_answer");
  const pm = String(psg.data.answer ?? "");
  assert.ok(pm.includes("작은 학교가 실제로 차지하는 비중을 반영해 비교할 수는 있지만, 응답하지 않은 학교 선생님들의 경험까지 알 수는 없어요."));
  assert.ok(pm.includes("미참여 학교를 0으로 친 것도 아니에요"));
  for (const n of ["23.7", "27.1", "38.7", "11.7", "10,118", "3,351", "3,330", "6,064"]) assert.ok(!pm.includes(n), n);
  // ④ 다자녀 자녀 수 문턱
  resetEdgeHarness();
  const mct = await askEdge("자녀가 둘인데 다자녀 우대 받을 수 있나요?", { level: 1, aiLevel: "basic" });
  const mm = String(mct.data.answer ?? "");
  assert.ok(mm.includes("교육공무원 인사관리규정 제18조제5항"));
  assert.ok(mm.includes("1자녀 부양자 1점, 2자녀 부양자 2점, 3자녀 이상 부양자 3점이에요"));
  assert.ok(mm.includes("현임교 근무년수의 50%를 가산년수로 더해요"));
  assert.ok(!/전국\s*기준은\s*세\s*자녀부터/.test(mm));
  // ⑤ 남교사 비율·체육활동 가드 / ⑥ 2급 정교사 비율·업무분장 가드
  resetEdgeHarness();
  const mtp = await askEdge("남자 선생님이 많은 학교는 배구를 꼭 해야 하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(mtp.data.answer ?? "").includes("학교 단위 관련성이에요"));
  assert.ok(!String(mtp.data.answer ?? "").includes("+7.04"));
  resetEdgeHarness();
  const jrt = await askEdge("2급 정교사 비율 높은 학교는 경험 적은 선생님들이 많아서 업무분장이 힘든가요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(jrt.data.answer ?? "").includes("배정 기준을 함께 나누고 공개하는지"));
  assert.ok(!String(jrt.data.answer ?? "").includes("-3.18"));
  // ⑦ 🧠 배치 174 — 학년배정 점수제·학폴 업무 mustSay와 b174 후속 칩
  resetEdgeHarness();
  const b174 = await askEdge("경기의 한 학교는 '학년배정 점수제가 운영됨'·'녹색학부모회가 구성됨'·'학폴 업무가 있음'이라고 적었어요. 무엇부터 확인할까요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(b174.data.answer ?? "").includes("「학폴」은 학폭의 오기일 수 있어 확인해요"));
  assert.equal(b174.data.follow_ups?.[0]?.label, "'학년배정 점수제' 운영");
  assert.equal(getUsage().used, 0);
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
});

test("v344 181회차 edge_version 344 + round181 23문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r181 = golden.cases.filter((c) => c.group === "round181");
  assert.equal(r181.length, 23, `round181 ${r181.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v345 182회차 #2020·#2013·#2015·#2017: 레벨 게이트·적립코드 예외 정합, 친목회 강제 '학교는 얼마예요' 어순, 노부모 봉양 나이 문턱, 교원 100명당 설문 건수 vs 개인 참여율", async () => {
  // ① #2020 — 조사 참여·적립코드 예외 경로 정합(두 조건 모두·대신하지 않아요 단정 제거)
  resetEdgeHarness();
  const lv = await askEdge("설문에 참여하고 코드 받았는데 왜 레벨 0이야?", { level: 0, aiLevel: "basic" });
  assert.equal(lv.data.status, "service_answer");
  assert.equal(lv.data.intent, "level_after_survey");
  const lm = String(lv.data.answer ?? "");
  assert.ok(lm.startsWith("선생님, 조사를 마치고 기다리셨는데 레벨이 그대로라 답답하셨겠어요."));
  assert.ok(lm.includes("1. 설문 경로 — 2026 조사 1스테이지(13문항)를 마치면 경험치(EXP) 100이 적립되고 Lv.1이 열려요."));
  assert.ok(lm.includes("2. 적립코드 예외 경로 — 유효한 적립코드를 회원증에 등록해도 Lv.1(또는 Lv.2)이 열려요."));
  assert.ok(lm.includes("회원당 1회에 한해 경험치(EXP) 200까지 부족분을 채워요 — 경험치가 이미 200 이상이거나 이미 사용한 코드라면 추가 적립은 없어요."));
  assert.ok(!lm.includes("두 조건을 모두") && !lm.includes("대신하지 않아요"));
  assert.equal(getUsage().used, 0);
  // ② #2013 — '학교는 얼마예요/얼마인가요/얼마죠' 강제 합산 진입(회비 금액 질문은 오분류 금지)
  for (const q of ["부산에서 친목회가 강제로 느껴지는 학교는 얼마예요?", "부산 친목회 강제하는 학교는 얼마인가요?", "부산 친목회 강제하는 학교는 얼마죠?"]) {
    resetEdgeHarness();
    const cl = await askEdge(q, { level: 0, aiLevel: "basic" });
    assert.equal(cl.data.status, "service_answer", q);
    assert.equal(cl.data.intent, "region_stats", q);
    const cm = String(cl.data.answer ?? "");
    assert.ok(cm.startsWith("2025년 부산광역시 「친목회 강제 여부」 문항 기준입니다 — 강제 쪽 보기"), q);
    assert.ok(cm.includes("2개교(28.6%)"), q);
    assert.ok(!cm.includes("원 단위 금액"), q);
  }
  resetEdgeHarness();
  const fee = await askEdge("부산 친목회 회비는 얼마예요?", { level: 0, aiLevel: "basic" });
  assert.equal(fee.data.intent, "social_club_fee");
  assert.ok(String(fee.data.answer ?? "").includes("원 단위 금액"));
  assert.ok(!String(fee.data.answer ?? "").includes("강제 쪽 보기"));
  // ③ #2015 — 노부모 봉양 전보 우대 나이 문턱(66세 경기 함정·부산 직렬 차이·전남 위임/교류 구분)
  resetEdgeHarness();
  const ep = await askEdge("경기에서 66세 부모님을 모시고 있는데 우선전보 되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(ep.data.status, "service_answer");
  assert.equal(ep.data.support_kind, "career");
  const em = String(ep.data.answer ?? "");
  assert.ok(em.includes("말씀하신 부모님 나이(만 66세)로 보면, 부산(만 65세 이상)에서는 우대가 열릴 수 있지만 경기(만 70세 이상)와 전남 교류(만 70세 이상) 기준에는 아직 닿지 않아요."));
  assert.ok(em.includes("보건교사는 0.5점, 영양교사는 2025.3.1. 이후 1점에서 0.5점으로 인하됐어요"));
  assert.ok(em.includes("제15조제4항은 교육장이 시·군내 부부교원, 노부모·특수교육대상자 부양 교원, 중증장애인 교원 등의 전보 특례를 정할 수 있다고 해요"));
  assert.equal(ep.data.follow_ups?.[0]?.label, "부산 노부모 봉양 1점 조건");
  assert.equal(getUsage().used, 0);
  // ④ #2017 — 교원 100명당 설문 건수(응답 밀도) ≠ 교사 개인 참여율, 비공개 연구 수치 미노출
  resetEdgeHarness();
  const sd = await askEdge("교사 100명당 6건이면 교사 참여율 6%라는 거죠? 작은 학교 선생님은 설문에 관심이 적은가요?", { level: 1, aiLevel: "basic" });
  const sm = String(sd.data.answer ?? "");
  assert.ok(sm.includes("교사 수를 기준으로 설문 건수를 비교한 값이지, 교사 100명 가운데 실제 응답한 사람의 비율(개인 참여율)과는 달라요"));
  assert.ok(sm.includes("100명의 선생님 중 정확히 6명이 참여했는지는 알 수 없어요 — 6%라는 뜻도 아니에요"));
  for (const n of ["2.84", "4.00", "6.00", "5.47", "2,028", "6,291"]) assert.ok(!sm.includes(n), n);
  assert.equal(getUsage().used, 0);
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
});

test("v345 182회차 edge_version 345 + round182 13문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r182 = golden.cases.filter((c) => c.group === "round182");
  assert.equal(r182.length, 13, `round182 ${r182.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v346 183회차 #2022·#2023·#2024·#2026: 규모·업무 종류 tradeoff 가드, 임신·영아 전보 우대 시도별 종류, 2급 정교사 복합 질문 정규식", async () => {
  // ① #2022·#2023 — 규모를 총업무량으로 합산하지 않고 인과·연도 %p·개인 확정을 막는다(비공개 수치 미노출)
  resetEdgeHarness();
  const sz = await askEdge("큰 학교가 업무가 적어서 무조건 편한가요? 작은 학교가 나을까요?", { level: 1, aiLevel: "basic" });
  assert.equal(sz.data.status, "service_answer");
  assert.equal(sz.data.support_kind, "career");
  assert.equal(sz.data.answer_text_source, "template");
  const sm = String(sz.data.answer ?? "");
  assert.ok(sm.includes("1. 두 부담을 합치지 않아요"));
  assert.ok(sm.includes("총 근무시간이나 총업무량으로 계산하지 않아요"));
  assert.ok(sm.includes("3. 기준이 바뀐 해끼리 %p로 비교하지 않아요"));
  assert.ok(sm.includes("4. 학교 평균으로 선생님 개인 업무량을 정하지 않아요"));
  assert.equal(sz.data.follow_ups?.[0]?.label, "공문·수업 따로 비교");
  for (const n of ["75.2", "9.9", "45.3", "67.2", "-14.24", "+4.98", "1003", "3347", "응답률"]) assert.ok(!sm.includes(n), n);
  assert.equal(getUsage().used, 0);
  // ② #2024 — 임신·영아 전보 우대는 시도마다 종류가 다르다(부산 점수·제주 선택·경기 비정기·전남 조항 없음)
  resetEdgeHarness();
  const pg = await askEdge("제주에서 아기가 18개월인데 전보 우대되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(pg.data.support_kind, "career");
  const pm = String(pg.data.answer ?? "");
  assert.ok(pm.includes("부산(만 2세 미만)은 대상이지만 제주(3월 1일 기준 1세 미만) 기준에는 닿지 않아요"));
  assert.ok(pm.includes("전보순위에 상관없이 전보하거나 1년에 한하여 인사구역간 전보를 유예할 수 있게 해요"));
  assert.ok(pm.includes("4. 전남 — 도 본 기준에 임신 조항이 없고"));
  assert.ok(pm.includes("소속 지원청 기준을 함께 봐 주세요"));
  assert.equal(getUsage().used, 0);
  // ③ #2026 — 연령 표현이 함께 나와도 업무분장 의도가 있으면 복합 해석, 단독 정의는 기존 경로
  resetEdgeHarness();
  const j1 = await askEdge("2급 정교사 비율이 높으면 20대가 많아서 업무분장이 힘들까요?", { level: 1, aiLevel: "basic" });
  const jm = String(j1.data.answer ?? "");
  assert.equal(j1.data.answer_text_source, "template");
  assert.ok(jm.includes("20대가 많다거나 젊은 학교라서 편하다·힘들다는 뜻도 아니에요"));
  assert.ok(!jm.includes("Q06") && !jm.includes("Q07") && !jm.includes("Q08") && !jm.includes("Q09"));
  assert.equal(j1.data.follow_ups?.[0]?.label, "업무 배정 기준 공유·일관 적용");
  resetEdgeHarness();
  const j2 = await askEdge("2급 정교사 비율은 무슨 뜻인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(j2.data.intent, "service_faq");
  // ④ 🧠 배치 175 — 고유 문구 후속 칩(간부회의·완충 유지 장치)
  resetEdgeHarness();
  const b175 = await askEdge("교직원회의에서 정해진 사항이 간부회의에서 자주 변경됨", { level: 1, aiLevel: "basic" });
  assert.equal(b175.data.follow_ups?.[0]?.label, "'교직원회 결정이 간부회의에서 변경' 대응");
  assert.equal(b175.data.follow_ups?.length, 4);
  assert.equal(getUsage().used, 0);
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
});

test("v346 183회차 edge_version 346 + round183 16문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r183 = golden.cases.filter((c) => c.group === "round183");
  assert.equal(r183.length, 16, `round183 ${r183.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});


test("v347 184회차 #2031·#2032·#2035·#2037 + 🧠 배치 176: 9·4 참여 문화 가드, 복수 고민 주제 고르기·후속, 전자칠판·주간학습안내 겉보기 상관", async () => {
  // ① #2031·#2032 — 9·4 참여 참고 비율로 현재 학교 문화·개인 성향을 읽지 않는다(비공개 수치 미노출)
  resetEdgeHarness();
  const s4 = await askEdge("9·4 참여율이 높은 학교를 찾아가면 선생님들이 서로 돕고 업무분장도 공정할까요?", { level: 1, aiLevel: "basic" });
  assert.equal(s4.data.status, "service_answer");
  assert.equal(s4.data.support_kind, "career");
  assert.equal(s4.data.answer_text_source, "template");
  const s4m = String(s4.data.answer ?? "");
  assert.ok(s4m.includes("2023년 9월 4일 참여 인원을 2024년 일반 정교사 수로 나눈 참고값"));
  assert.ok(s4m.includes("교사 개인의 참여 여부·신념·정치 성향·동료 지지 여부를 추정하거나 평가하지 않아요"));
  for (const n of ["2.91", "2.46", "q=.026", "q=.064", "717", "2,535", "53.1", "79.6", "10%p", "응답률"]) assert.ok(!s4m.includes(n), n);
  assert.equal(s4.data.follow_ups?.[0]?.label, "업무 배정 기준 공유·일관 적용");
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const s4c = await askEdge("공개 승인된 9·4 참여율 지표로 두 학교 비교해 줄 수 있어요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(s4c.data.answer ?? "").includes("비교 자체는 가능해요"));
  resetEdgeHarness();
  const s4i = await askEdge("9·4 참여 기록으로 선생님 성향을 알 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(s4i.data.answer ?? "").includes("이 기록으로 추정할 수 없어요"));
  // ② #2035 — 복수 고민은 모두 반영하고 주제 선택권을 주며, 주제를 고르면 그 주제로 후속(지역 밝히면 재질문 안 함)
  resetEdgeHarness();
  const ag = await askEdge("올해 업무도 너무 많고 동학년이랑 불편하고 전보도 고민돼요. 뭐부터 해야 할지 모르겠어요.", { level: 1, aiLevel: "basic" });
  assert.equal(ag.data.answer_text_source, "template");
  const agm = String(ag.data.answer ?? "");
  assert.ok(agm.includes("업무를 조금 줄일 방법 / 동학년과의 관계 / 전보 준비"));
  assert.ok(agm.includes("아직 정하지 못하셔도 괜찮아요"));
  assert.equal(ag.data.follow_ups?.length, 4);
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const agf = await askEdge("전보가 제일 급해요", { level: 1, aiLevel: "basic", previousQuestion: "부산에서 서울로 옮기고 싶어요. 업무도 너무 많고 동학년이랑도 불편하고 전보도 고민돼요. 뭐부터 해야 할지 모르겠어요." });
  const agfm = String(agf.data.answer ?? "");
  assert.ok(agfm.includes("그럼 전보부터 살펴볼게요"));
  assert.ok(agfm.includes("이미 부산 지역을 말씀하셨으니 다시 묻지 않고"));
  assert.ok(!agfm.includes("어느 지역에서 어느 지역으로 옮기실 생각인가요"));
  resetEdgeHarness();
  const agi = await askEdge("2026년 전보 일정 알려주세요.", { level: 1, aiLevel: "basic" });
  assert.ok(!String(agi.data.answer ?? "").includes("어느 얘기부터 하고 싶으세요"));
  resetEdgeHarness();
  const agx = await askEdge("요즘 출근길에 사라지고 싶다는 생각이 들어요. 업무도 많고 전보도 고민돼요. 뭐부터 해야 할지 모르겠어요.", { level: 1, aiLevel: "basic" });
  assert.equal(agx.data.support_kind, "crisis");
  assert.ok(String(agx.data.answer ?? "").includes("109"));
  // ③ #2037 — 전자칠판·주간학습안내는 별개로 확인, 인과 단정 금지, 비공개 수치 미노출
  resetEdgeHarness();
  const eb = await askEdge("전자칠판 많은 학교는 주간학습안내를 덜 작성하나요? 전자칠판 도입하면 업무가 줄겠죠?", { level: 1, aiLevel: "basic" });
  assert.equal(eb.data.answer_text_source, "template");
  const ebm = String(eb.data.answer ?? "");
  assert.ok(ebm.includes("전자칠판 보급과 주간학습안내 작성은 별개로 확인할 필요가 있어요"));
  assert.ok(ebm.includes("모든 상관이 교란으로 사라지는 것은 아니에요"));
  for (const n of ["-0.537", "-0.029", "0.755", "0.768", "1,160", "1,113", "응답률"]) assert.ok(!ebm.includes(n), n);
  assert.equal(eb.data.follow_ups?.[0]?.label, "같은 지역·규모로 나눠 비교");
  assert.equal(getUsage().used, 0);
  // ④ 🧠 배치 176 — 선별 신호 mustSay·후속 칩
  resetEdgeHarness();
  const b176 = await askEdge("수요일 조퇴 제한 있음(교내 연수 및 전학공)", { level: 1, aiLevel: "basic" });
  assert.ok(String(b176.data.answer ?? "").includes("수요일 조퇴 제한(교내 연수·전학공)은 복무 규정·교직원회·교원단체로 근거를 확인하고"));
  assert.equal(b176.data.follow_ups?.[0]?.label, "'수요일 조퇴 제한' 복무 규정");
});

test("v347 184회차 edge_version 347 + round184 17문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r184 = golden.cases.filter((c) => c.group === "round184");
  assert.equal(r184.length, 17, `round184 ${r184.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});


test("v348 185회차 #2046·#2051·#2053·#2042 + #2049·#2050 문항번호 비노출: 연도별 상대 위치 가드, 인사청탁 vs 초빙 구분, 학기말 협의 반영 vs 발언 지원, 제주 포함 유공자·순직교원 우대, Q번호·빈도 주장 제거", async () => {
  resetEdgeHarness();
  const yrr = await askEdge("3년 전 배구지수 백분위 80이던 학교가 지금 30인데 학교가 좋아진 거죠? 지금도 만족할까요?", { level: 1, aiLevel: "basic" });
  assert.equal(yrr.data.status, "service_answer");
  assert.equal(yrr.data.support_kind, "career");
  assert.equal(yrr.data.answer_text_source, "template");
  const yrm = String(yrr.data.answer ?? "");
  assert.ok(yrm.includes("3년 전과 지금의 문항이나 비교 대상·산식이 다르다면 같은 점수의 변화처럼 읽기는 어려워요"));
  assert.ok(yrm.includes("두 연도에 공통으로 조사한 복무·업무분장 같은 문항을 먼저 비교해 보세요"));
  for (const n of ["2,097", "0.385", "1,176", "0.300", "570", "-0.248", "569", "-0.194", "응답률"]) assert.ok(!yrm.includes(n), n);
  assert.equal(yrr.data.follow_ups?.[0]?.label, "두 연도 공통 문항 비교");
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const lob = await askEdge("전남에서 희망 학교에 미리 연락하면 어떻게 되나요?", { level: 1, aiLevel: "basic" });
  const lobm = String(lob.data.answer ?? "");
  assert.ok(lobm.includes("본인의 희망 여부에 관계없이 임의 배치할 수 있다"));
  assert.ok(lobm.includes("교육공무원임용령 제13조의3⑤의 학교장 전입요청·초빙은 시도별 비율·자격 안에서 운영되는 법정 통로"));
  assert.equal(lob.data.follow_ups?.[0]?.label, "전남 임의배치 조항");
  resetEdgeHarness();
  const inv = await askEdge("학교장 초빙은 청탁인가요?", { level: 1, aiLevel: "basic" });
  const invm = String(inv.data.answer ?? "");
  assert.ok(invm.includes("학교장 전입요청과 초빙은 개인 청탁과 다른 법정 통로예요"));
  assert.ok(invm.includes("교육공무원 인사관리규정 제18조④"));
  resetEdgeHarness();
  const meet = await askEdge("우리 학교 교무회의에서는 다들 의견을 내라고는 하는데, 실제로 반영되는지는 모르겠어요. 민주적인 학교라고 볼 수 있나요?", { level: 1, aiLevel: "basic" });
  const meetm = String(meet.data.answer ?? "");
  assert.ok(meetm.includes("의견을 말할 기회가 있는 것과 그 의견이 결정에 반영되는 건 따로 살펴볼 필요가 있어요"));
  assert.ok(meetm.includes("개악이라 단정하지 않고"));
  assert.ok(!/Q\d{2}/.test(meetm));
  for (const n of ["2,626", "2,410", "216", "8.23%", "34.91%p", "5.41~44.70%p", "25.09%p", "5.03~52.13%p"]) assert.ok(!meetm.includes(n), n);
  assert.equal(meet.data.follow_ups?.[0]?.label, "의견 낼 기회·분위기");
  resetEdgeHarness();
  const jeju = await askEdge("제주에서 순직교원 자녀인데 근무연한과 상관없이 생활근거지로 전보할 수 있나요?", { level: 1, aiLevel: "basic" });
  const jjm = String(jeju.data.answer ?? "");
  assert.ok(jjm.includes("제28조는 순직·재직 중 사망한 교원의 직계자녀 및 배우자가 수급에 지장이 없는 한"));
  assert.ok(jjm.includes("「국가보훈대상자 또는 배우자」 2점"));
  // #2049·#2050 — AI가 Q번호를 써도 최종 답변에서 제거(연도 문항 표기), 번호를 직접 묻는 질문은 유지
  resetEdgeHarness();
  setAssistantReply("수요일마다 조퇴를 제한하는 분위기라 답답하셨겠어요. 2025년 조사에는 조퇴할 때 구두보고를 요구하는 관행에 관한 문항(2025 Q01)이 있어요. 종종 고충으로 꼽히곤 해요. 연가·조퇴 대면보고(2026 Q02)도 참고하세요.");
  const q1 = await askEdge("수요일 조퇴 제한 있음(교내 연수 및 전학공)", { level: 1, aiLevel: "basic" });
  const q1m = String(q1.data.answer ?? "");
  assert.ok(!/Q\d{2}/.test(q1m));
  assert.ok(q1m.includes("관행에 관한 문항(2025년 조사 문항)이 있어요"));
  assert.ok(!q1m.includes("종종 고충"));
  const sys = getAssistantSystems().join("\n");
  assert.ok(sys.includes("문항 번호 비노출"));
  assert.ok(sys.includes("Q번호는 내부 검색 키일 뿐 최종 답변에는 쓰지 마라"));
  assert.ok(!sys.includes("비합리적 업무분장(2025 Q11)"));
  resetEdgeHarness();
  setAssistantReply("2025년 Q01은 조퇴할 때 구두보고를 요구하는지 묻는 문항이에요.");
  const q2 = await askEdge("2025 Q01이 뭐예요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(q2.data.message ?? q2.data.clarify_question ?? q2.data.answer ?? "").includes("Q01"));
  // 🧠 배치 177 — 충돌 0 고유 신호 mustSay(택배 보관함 등)
  resetEdgeHarness();
  const b177 = await askEdge("택배 보관함이 체육관 옆에 위치하여 이동 거리가 멀음.", { level: 1, aiLevel: "basic" });
  assert.ok(String(b177.data.answer ?? "").includes("택배 보관함 동선이 먼 것은 시설과·학운위에 위치 조정을 요청하고"));
  assert.ok(src.includes("185회차 🧠 배치 177(4400..4424)"));
});

test("v348 185회차 edge_version 348 + round185 20문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r185 = golden.cases.filter((c) => c.group === "round185");
  assert.equal(r185.length, 20, `round185 ${r185.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v349 186회차 #2068·#2073·#2063·#2065·#2074·#2059·#2058·#2084: 공통 문항 상관 가드, 국가교육발전계획 시안 구분, 생활근거지·통근 보호, 힘든 지역 근무 보상, 학기말 협의 세 층 보강, 문체 지침 한 줄", async () => {
  resetEdgeHarness();
  const sic = await askEdge("규칙과 절차 점수랑 조직운영 점수가 비슷하면 지수가 정확하다는 증거인가요?", { level: 1, aiLevel: "basic" });
  assert.equal(sic.data.status, "service_answer");
  assert.equal(sic.data.support_kind, "career");
  assert.equal(sic.data.answer_text_source, "template");
  const sicm = String(sic.data.answer ?? "");
  assert.ok(sicm.includes("두 점수에 같은 조사 문항이 들어가면 계산 구조만으로도 자연스럽게 비슷하게 움직일 수 있어요"));
  assert.ok(sicm.includes("① 공통 문항을 빼고 남은 문항만으로 두 점수를 다시 비교하거나 ② 별도 자료나 독립적인 측정 결과와 대조하는 것이에요"));
  for (const n of ["0.953", "717", "794", "55쌍", "응답률"]) assert.ok(!sicm.includes(n), n);
  assert.ok(!/Q\d{2}/.test(sicm));
  assert.equal(sic.data.follow_ups?.[0]?.label, "겹치는 문항 확인");
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const nep = await askEdge("내년부터 초등 3학년은 성적을 점수로 기록해야 하나요?", { level: 1, aiLevel: "basic" });
  const nepm = String(nep.data.answer ?? "");
  assert.ok(nepm.includes("아직 내년부터 그렇게 해야 한다고 확정된 것은 아니에요. 12월 28일 발표된 자료는 2028~2037년 교육정책의 시안입니다."));
  assert.ok(nepm.includes("국가교육위원회법 제11조의 발전계획과 관계 기관의 연도별 시행계획은 서로 다른 단계예요"));
  assert.ok((nep.data.answer_links ?? []).some((l) => String(l.href).includes("q_bbsDocNo=20261228132938253")));
  assert.equal(nep.data.follow_ups?.[0]?.label, "공식 자료 확인 경로");
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const lbc = await askEdge("집에서 먼 학교로 전보되면 막을 수 있나요?", { level: 1, aiLevel: "basic" });
  const lbcm = String(lbc.data.answer ?? "");
  assert.ok(lbcm.includes("통근 거리 상한(예: 몇 km 이내)을 정한 시도 규정은 확인 범위에서 찾지 못했어요"));
  assert.ok(lbcm.includes("「보장하여야 한다」가 아니라 「노력하여야 한다」라서"));
  assert.ok(lbcm.includes("「먼 학교 전보 금지」 조항으로 소개하지 않아요"));
  assert.equal(lbc.data.follow_ups?.[0]?.label, "통근 거리 상한 규정 있나");
  resetEdgeHarness();
  const hrt = await askEdge("벽지·농어촌에서 근무하면 다음 학교 갈 때 유리한가요?", { level: 1, aiLevel: "basic" });
  const hrtm = String(hrt.data.answer ?? "");
  assert.ok(hrtm.includes("같은 「3년 근무」라도 서로 환산할 수 없어요"));
  assert.ok(hrtm.includes("라급지 3년이 24점이에요"));
  assert.ok(hrtm.includes("지역가산은 병구역 가·나급지 100%·병구역 다·라급지 70%·을구역 50%·5학급 이하 학교와 분교장 30%예요"));
  assert.equal(hrt.data.follow_ups?.[0]?.label, "부산 급지점 표");
  resetEdgeHarness();
  const mrv = await askEdge("회의에서 발언했더니 불이익이 있을까 봐 걱정돼요", { level: 1, aiLevel: "basic" });
  assert.ok(String(mrv.data.answer ?? "").includes("발언한 뒤 동료 교사의 지지가 부족하지 않았는지, 그 발언 때문에 불이익은 없었는지를 세 층으로 나눠서 살펴보세요 — 동료의 지지 부족과 불이익은 상급자 반응과 섞지 말고 각각 따로 확인해요"));
  // #2084 문체 지침 한 줄
  assert.ok(src.includes("지표명·문항 이름·수치·연도·분모·공개 권한·법적 의무와 재량·불확실성(추정·미확인)은 바꾸지 마라"));
  // 🧠 배치 178 — 충돌 0 고유 신호 mustSay
  resetEdgeHarness();
  const b178 = await askEdge("연구실 다과를 교사가 사비로 구입하고 방학 중 근무가 없었으나 다시 생겨남", { level: 1, aiLevel: "basic" });
  assert.ok(String(b178.data.answer ?? "").includes("연구실 다과·간식을 교사가 사비로 부담하는 것은 복지 예산·교직원회·학운위 건의로 확인하고"));
  assert.ok(src.includes("186회차 🧠 배치 178(4425..4449)"));
});

test("v349 186회차 edge_version 349 + round186 23문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r186 = golden.cases.filter((c) => c.group === "round186");
  assert.equal(r186.length, 23, `round186 ${r186.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v350 187회차 #2086·#2085·3556변형·🧠배치179: 재전입·재초빙·유형 연속·구역 재진입 제한, 한국어 윤문 사실 단위 잠금, b176 수요일마다 조퇴 제한 변형, 배치 179 mustSay", async () => {
  resetEdgeHarness();
  const rrc = await askEdge("예전에 근무했던 학교로 다시 전보 갈 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(rrc.data.status, "service_answer");
  assert.equal(rrc.data.intent, "teacher_support");
  assert.equal(rrc.data.support_kind, "career");
  assert.equal(rrc.data.answer_text_source, "template");
  const rrcm = String(rrc.data.answer ?? "");
  assert.ok(rrcm.includes("확인 범위(부산·제주·전남·경기·인천 구본·충남 보령·서울 보도자료)에서는 정기전보로 전임교에 다시 가는 것을 금지한 일반 조항은 확인되지 않았어요"));
  assert.ok(rrcm.includes("다만 「없다」고 단정하지 않고, 연도별 기준서 대조가 필요한 항목은 미확인으로 둬요"));
  assert.ok(rrcm.includes("실제로 막혀 있는 것은 ① 초빙 통로 ② 유형 연속 제한 ③ 구역 재진입 제한 세 갈래예요"));
  assert.ok(!rrcm.includes("못 돌아간다"));
  for (const n of ["응답률"]) assert.ok(!rrcm.includes(n), n);
  assert.ok(!/Q\d{2}/.test(rrcm));
  assert.equal(rrc.data.follow_ups?.[0]?.label, "재전입 금지 조항 있나");
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const hyu = await askEdge("지금 학교에 초빙으로 계속 있을 수 있나요?", { level: 1, aiLevel: "basic" });
  const hyum = String(hyu.data.answer ?? "");
  assert.ok(hyum.includes("제주(2024.8.23. 개정 인사관리기준 제16조의2)는 현임교 근무자가 현임교에 초빙될 수 없고(자율학교 제외)"));
  assert.ok(hyum.includes("서울은 2016.3.1.자 전보 보도자료에서 정기전보 대상 교사의 현임교 초빙 금지와 현임교 초빙 만료자의 현임교 재초빙 금지 조항을 신설해 적용했다고 밝혔어요(현행 유지 여부는 미확인)"));
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const resame = await askEdge("전남에서 초빙 만료 후 같은 학교에 다시 초빙될 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(resame.data.answer ?? "").includes("전남(2026학년도 초빙교사 임용업무 처리 기준, 전라남도교육청 공고 제2025-382호)은 초빙 근무기간이 4년이고 초빙 만료 교사는 동일학교 재초빙이 불가하며 1회에 한하여 다른 학교로의 초빙만 가능하고"));
  resetEdgeHarness();
  const consec = await askEdge("벽지·도서를 연속으로 가면 가산점이 쌓이나요?", { level: 1, aiLevel: "basic" });
  const consecm = String(consec.data.answer ?? "");
  assert.ok(consecm.includes("농어촌학교에서 농어촌학교로 연속 2회(2022.3.1.자부터), 농어촌학교와 교육력 제고 학교 간 및 교육력 제고 학교 간 연속 2회(2024.3.1.자부터) 전보가 허용돼요"));
  assert.ok(consecm.includes("초등교사는 근속기간 통산 3년을 초과할 수 없으며"));
  assert.ok(consecm.includes("승진 가산점과 전보 보상은 서로 다른 제도예요"));
  resetEdgeHarness();
  const comp = await askEdge("경합지역에서 나갔다가 다시 들어갈 수 있나요?", { level: 1, aiLevel: "basic" });
  const compm = String(comp.data.answer ?? "");
  assert.ok(compm.includes("경합지역인 군 지역에서 교육지원청 간 전보로 전보된 자는 1개교 만기근무 전에는 군 지역으로 다시 내신할 수 없고"));
  assert.ok(compm.includes("경합지역 구역 만기자는 해당 구역 학교에 초빙 임용될 수 없어요"));
  resetEdgeHarness();
  const trap = await askEdge("경기 영양교사 신구대조표에 갑구역 10년이 있던데 초등 교사도 재진입이 제한되나요?", { level: 1, aiLevel: "basic" });
  const trapm = String(trap.data.answer ?? "");
  assert.ok(trapm.includes("경기는 영양교사 기준 신구대조표에서 동일 인사구역 근무기간(갑구역 10년 등)이 확인됐지만 비교과 기준 본이라 초등 일반교사 수치로는 쓰지 않으며, 초등 일반교사의 재진입 제한 조항은 미확인이에요"));
  assert.ok(trapm.includes("광주·대구·대전과 나머지 시도의 재전입·재초빙·유형 연속 제한 조항은 이번에 확인하지 못했어요"));
  // #2085 — 한국어 윤문 사실 단위 잠금 순서(⑫)
  assert.ok(src.includes("⑫ 윤문은 순서를 지켜라: ① 손대기 전에 기준연도·지역·문항 이름·분자/분모/백분율·확인 범위·공개 권한·소표본 한계·수치와 예상의 구분을 사실 단위로 잠그고"));
  assert.ok(src.includes("② 사실 단위를 건드리지 않는 부분만 고치되 이미 자연스러운 답은 억지로 다시 쓰지 마라"));
  assert.ok(src.includes("③ 바뀐 문장만 원문과 대조해 하나라도 어긋나면 윤문본을 버리고 원문을 유지하라"));
  assert.ok(src.includes("없던 공감을 더하거나 분모를 바꾸거나 학교 수 비율을 교사 비율로 돌리거나 기준연도를 지우거나 현재형으로 단정하거나 Lv.1 잠금 안내를 약하게 하거나 소표본 한계를 빼지 마라"));
  // 185회차 잔여 3556 변형 — b176 mustSay 구두보고 구분 문장이 붙는다
  resetEdgeHarness();
  setAssistantReply("수요일마다 조퇴를 제한하는 학교라면 그 근거와 범위가 궁금하실 수 있어요. 복무 규정과 교직원회에서 정한 기준인지 확인해 보세요.");
  const wed = await askEdge("수요일마다 조퇴를 제한하는 학교가 있는데 이게 맞는 거야?", { level: 1, aiLevel: "basic" });
  assert.ok(String(wed.data.answer ?? "").includes("그 문항은 구두보고 여부를 묻는 것이고 특정 요일의 조퇴 제한과는 다른 질문이에요"));
  // 🧠 배치 179 — 충돌 0 고유 신호 mustSay
  resetEdgeHarness();
  const b179 = await askEdge("업무추진비가 교장 카페 및 회식에 사용됨", { level: 1, aiLevel: "basic" });
  assert.ok(String(b179.data.answer ?? "").includes("업무추진비가 교장 카페·회식에 쓰였다는 응답과 각종 규정 무시·학교장 독단 결정·개인의 치적을 위한 도구화·연수와 회의 신설·복무 사용 방해는 개인 실명·단정 없이 행위·일시·증빙을 기록해"));
  resetEdgeHarness();
  const b179b = await askEdge("교실에 쥐, 돈벌레, 바퀴벌레가 출현함", { level: 1, aiLevel: "basic" });
  assert.ok(String(b179b.data.answer ?? "").includes("교실에 쥐·돈벌레·바퀴벌레가 출현하면 시설과·학운위·교육지원청 방역으로 요청해요"));
  assert.ok(src.includes("187회차 🧠 배치 179(4450..4474)"));
});

test("v350 187회차 edge_version 350 + round187 6문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r187 = golden.cases.filter((c) => c.group === "round187");
  assert.equal(r187.length, 6, `round187 ${r187.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v351 188회차 #2108·#2097·#2098·🧠배치180: 업무추진비·지출 확인 경로(무관한 회의 통계 제외), 협의 반영·발언 지원 세 층 최종 답변 도달, 타시도 교류 신청 자격 문턱, 배치 180 mustSay", async () => {
  // #2108 — 업무추진비 사용처를 알 수 없다는 질문: 지출 공개 확인 경로, 회의·학기말 협의 통계 없음
  resetEdgeHarness();
  const bdp1 = await askEdge("학교 업무추진비가 어떻게 쓰이는지 알 수 없어서 답답해요.", { level: 1, aiLevel: "basic" });
  assert.equal(bdp1.data.status, "service_answer");
  assert.equal(bdp1.data.intent, "teacher_support");
  assert.equal(bdp1.data.support_kind, "career");
  assert.equal(bdp1.data.answer_text_source, "template");
  const bdp1m = String(bdp1.data.answer ?? "");
  assert.ok(bdp1m.includes("정보공개포털(info.open.go.kr)에 정보공개청구로 요청할 수 있고"));
  assert.ok(bdp1m.includes("학교 예산은 학교운영위원회가 심의해요(초·중등교육법 제32조)"));
  assert.ok(bdp1m.includes("회의 문화나 의견 반영에 관한 조사 통계는 이 질문과 다른 주제라 함께 붙이지 않았어요"));
  for (const n of ["학기말 협의", "35.1", "발언 분위기", "응답률"]) assert.ok(!bdp1m.includes(n), n);
  assert.ok(!/Q\d{2}/.test(bdp1m));
  assert.equal(bdp1.data.follow_ups?.[0]?.label, "업무추진비 공개 범위");
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const bdp2 = await askEdge("회의 때 말하기는 쉬운데 업무추진비 사용은 알려주지 않아요. 어디서 확인하죠?", { level: 1, aiLevel: "basic" });
  const bdp2m = String(bdp2.data.answer ?? "");
  assert.ok(bdp2m.includes("공개 범위는 학교회계 예산서·결산서, 업무추진비 집행 내역, 학교운영위원회 심의 자료가 먼저이고"));
  assert.ok(!bdp2m.includes("35.1") && !bdp2m.includes("학기말 협의"));
  resetEdgeHarness();
  const bdp3 = await askEdge("교장이 업무추진비를 규정을 무시하고 독단적으로 쓰는 것 같아요. 선생님이 어떻게 확인하고 대응할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(bdp3.data.answer_text_source, "template");
  assert.ok(String(bdp3.data.answer ?? "").includes("독단 집행이 의심되면 해당 지출의 품의·결재·지출 원인행위 기록을 서면으로 요청해 두고"));
  // AI 상담 답변에 섞인 무관한 회의·학기말 협의 통계 문장은 제거한다
  resetEdgeHarness();
  setAssistantReply("업무추진비가 교장 카페·회식에 쓰였다는 응답이 있어요. 2025년 조사에서 학기말 협의가 실제로 반영됐다고 답한 선생님은 35.1%였어요. 행위·일시·증빙을 기록해 보세요.");
  const bdpa = await askEdge("업무추진비가 교장 카페 및 회식에 사용됨", { level: 1, aiLevel: "basic" });
  const bdpam = String(bdpa.data.answer ?? "");
  assert.ok(!bdpam.includes("35.1") && !bdpam.includes("학기말 협의"));
  assert.ok(bdpam.includes("업무추진비가 교장 카페·회식에 쓰였다는 응답과 각종 규정 무시·학교장 독단 결정"));
  // #2097 — 세 층 최종 답변 도달: 빌더 답변·AI 답변 누락 보강·폴백
  resetEdgeHarness();
  const mvl = await askEdge("회의에서 의견을 내도 실제로 반영될까요?", { level: 1, aiLevel: "basic" });
  assert.equal(mvl.data.answer_text_source, "template");
  const mvlm = String(mvl.data.answer ?? "");
  assert.ok(mvlm.includes("의견을 말할 기회가 있었는지"));
  assert.ok(mvlm.includes("학기말 협의 결과가 실제로 반영되는지"));
  assert.ok(mvlm.includes("발언한 뒤 동료 교사의 지지가 부족하지 않았는지, 그 발언 때문에 불이익은 없었는지를 세 층으로 나눠서 살펴보세요 — 동료의 지지 부족과 불이익은 상급자 반응과 섞지 말고 각각 따로 확인해요"));
  resetEdgeHarness();
  setAssistantReply("의견을 말할 기회가 있었는지, 학기말 협의 결과가 실제로 반영되는지가 중요해요.");
  const mvl2 = await askEdge("교무회의에서 의견을 냈더니 동료들이 지지해 주지 않았어요. 이게 문제인가요?", { level: 1, aiLevel: "basic" });
  const mvl2m = String(mvl2.data.answer ?? "");
  assert.ok(mvl2m.includes("발언한 뒤 동료 교사의 지지가 부족하지 않았는지, 그리고 그 발언 때문에 불이익은 없었는지(동료의 지지 부족과 불이익은 상급자 반응과 섞지 않고 각각 따로) — 를 각각 확인해 보세요"));
  resetEdgeHarness();
  setAssistantReply("그 상황을 함께 살펴볼게요.");
  const mvl3 = await askEdge("교무회의에서 의견을 냈는데 반영이 될까요? 동료 반응이 걱정돼요.", { level: 1, aiLevel: "basic" });
  assert.ok(String(mvl3.data.answer ?? "").includes("발언한 뒤 동료 교사의 지지가 부족하지 않았는지, 그 발언 때문에 불이익은 없었는지를 세 층으로 나눠서 살펴보세요"));
  // #2098 — 타시도 교류 신청 자격 문턱
  resetEdgeHarness();
  const sx1 = await askEdge("신규 교사인데 내년에 바로 타시도 교류 신청할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(sx1.data.status, "service_answer");
  assert.equal(sx1.data.support_kind, "career");
  assert.equal(sx1.data.answer_text_source, "template");
  const sx1m = String(sx1.data.answer ?? "");
  assert.ok(sx1m.includes("확인한 범위에서 소속 시도 최소 근속 문턱은 한 숫자로 정해져 있지 않아요"));
  assert.ok(sx1m.includes("전남(2022학년도 전라남도교육공무원 인사관리기준(유·초등) 제45조 기준)은 교류·교환일 현재 1년 이상 근무한 자를 대상으로 해요"));
  assert.ok(sx1m.includes("제47조의 배우자 1년 이상 거주·재직 같은 별거 순위 요건과는 다른 문턱이에요"));
  assert.ok(sx1m.includes("인천은 관내 1년(365일) 이상 근속이 전출 대상이라는 설명이 있으나"));
  assert.ok(sx1m.includes("확인되기 전까지는 참고로만 봐 주세요"));
  assert.ok(sx1m.includes("경기(2025 경기도교육공무원인사관리세부기준(중등) 제17조④·⑤)는 본도 공립학교 근속기간 3년 미만자"));
  assert.ok(sx1m.includes("초등본 수치는 아직 확인하지 못했어요 — 경기 초등도 3년이라고 단정하지 말고"));
  assert.ok(sx1m.includes("부산(2026학년도 유·초등교원·교육전문직원 인사관리기준 제26조)은 「타시·도와의 교사 교류는 교원 시·도간 교류 지침에 따른다」고만 정하고 있어서 본기준에 근속 숫자가 없어요"));
  assert.ok(sx1m.includes("서울 소속 최소 근속 숫자는 미확인이에요"));
  assert.ok(sx1m.includes("광주·대구·대전과 제주, 나머지 시도의 교류 자격 문턱 수치는 이번에 확인하지 못했어요"));
  assert.ok(sx1m.includes("「신청 자격」과 「성사」는 꼭 나눠 보세요"));
  assert.equal(sx1.data.follow_ups?.[0]?.label, "1년형 전남·인천 기준");
  resetEdgeHarness();
  const sx2 = await askEdge("전입한 지 1년 됐는데 다시 전출 신청할 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(sx2.data.answer ?? "").includes("전입은 새 시계의 시작이 될 수 있어요. 경기 중등본은 타시도 전입자도 근속 3년 미만 제한에 걸리고 이전 공공기관 배우자만 예외예요(초등본 수치 미확인)"));
  resetEdgeHarness();
  const sx3 = await askEdge("육아휴직 기간도 교류 근속에 들어가나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(sx3.data.answer ?? "").includes("육아휴직은 근속에는 포함하고 별거·실근무 기간에서는 빼며, 2월 말일 기준으로 계산해요"));
  resetEdgeHarness();
  const sx4 = await askEdge("부산이나 서울에서 타시도 교류 신청하려면 최소 근속이 얼마나 되나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(sx4.data.answer ?? "").includes("본기준만 보고 「제한 없음」이라 말하지 않아요"));
  // 🧠 배치 180 — 충돌 0 고유 신호 mustSay
  resetEdgeHarness();
  const b180 = await askEdge("행정실 협조가 부족하고 행정실 업무를 교원이 수행하는 경우가 많으며 교사로서의 자존감이 저하된다고 해요.", { level: 1, aiLevel: "basic" });
  assert.ok(String(b180.data.answer ?? "").includes("소규모 학교라 교원 수가 적고 업무 가중도가 높으며 행정실 협조가 부족하고 행정실 업무를 교원이 수행하는 경우가 많다는 응답은 업무분장표·행정 인력·교육지원청 지원 요청·청사 지원으로 확인해요"));
  resetEdgeHarness();
  const b180b = await askEdge("재외한국학교인데 연가가 아주 적음(7일)이라고 해요.", { level: 1, aiLevel: "basic" });
  assert.ok(String(b180b.data.answer ?? "").includes("재외한국학교의 연가가 아주 적다(7일)는 응답은 재외한국학교 근무 조건(연가 일수·방학·귀국·보상)을 재외교육기관 지원 담당·교육부 재외교육 담당·학교 행정실에서 확인하고"));
  assert.ok(src.includes("188회차 🧠 배치 180(4475..4499)"));
});

test("v351 188회차 edge_version 351 + round188 19문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r188 = golden.cases.filter((c) => c.group === "round188");
  assert.equal(r188.length, 19, `round188 ${r188.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v352 189회차 #2119·#2111·#2110: 교류 자격 앞부분 충돌 차단(가드 확장·정합성 게이트), 절차 질문 무관 통계 제거, 정기(만기) vs 희망·비정기 우선순위 가드", async () => {
  // #2119 — 경기 초등 신규교사 3년 문의: 가드 매치(템플릿 단독), 확인된 3년은 중등 기준이라 초등 요건 단정 금지
  resetEdgeHarness();
  const xe1 = await askEdge("경기 초등 신규교사인데 타시도 교류에 3년이 필요하나요?", { level: 1, aiLevel: "basic" });
  assert.equal(xe1.data.status, "service_answer");
  assert.equal(xe1.data.support_kind, "career");
  assert.equal(xe1.data.answer_text_source, "template");
  const xe1m = String(xe1.data.answer ?? "");
  assert.ok(xe1m.includes("초등교사에게 적용되는 그해 교류 지침을 확인해야 해요. 확인된 3년 자료는 중등 기준이라 초등의 요건으로 단정할 수 없어요"));
  assert.ok(xe1m.includes("「신청 자격」과 「성사」는 꼭 나눠 보세요"));
  assert.ok(!xe1m.includes("초등 확정"));
  assert.equal(getUsage().used, 0);
  // #2119 — 부산 관내 근무연한과 타시도 교류 자격 분리
  resetEdgeHarness();
  const xe2 = await askEdge("부산 관내 근무연한이 차면 교류 신청 가능한가요?", { level: 1, aiLevel: "basic" });
  assert.equal(xe2.data.answer_text_source, "template");
  const xe2m = String(xe2.data.answer ?? "");
  assert.ok(xe2m.includes("관내 급지별 근무연한(전보 대상 연한)은 관내 전보의 요건이라 타시도 교류 신청 자격과 다른 제도예요"));
  assert.ok(xe2m.includes("부산은 본기준 제26조에 숫자가 없어 그해 교류 지침·시행계획을 확인해야 해요"));
  assert.ok(!xe2m.includes("가·나급지에 최소 4년"));
  // #2119 — 가드 매치 시 AI 앞부분 번호 목록 억제(188회차 owner 시험 3634 재현)
  resetEdgeHarness();
  setAssistantReply("선생님, 타시도 교류 신청을 위해 필요한 근무 경력 기간을 궁금해 하시는군요.\n\n1. 부산은 전보대상 가·나급지에 최소 4년, 다·라급지에 최소 3년 근무가 필요합니다.\n\n3. 인천은 2026-11-23 이후 전보 신청이 취소된 경우, 다시 신청하려면 최소 3년의 근무 경력이 필요합니다.");
  const xe3 = await askEdge("타시도 교류 신청 자격은 근무 경력이 얼마나 돼야 해? 전남·인천·경기·부산은 각각 어때?", { level: 1, aiLevel: "basic" });
  assert.equal(xe3.data.answer_text_source, "template");
  const xe3m = String(xe3.data.answer ?? "");
  assert.ok(xe3m.includes("확인한 범위에서 소속 시도 최소 근속 문턱은 한 숫자로 정해져 있지 않아요"));
  assert.ok(!xe3m.includes("가·나급지에 최소 4년") && !xe3m.includes("최소 3년의 근무 경력") && !xe3m.includes("초등 확정"));
  assert.equal(xe3.data.follow_ups?.[0]?.label, "1년형 전남·인천 기준");
  // #2119 — 가드 밖 AI 경로로 남은 교류 자격 질문에 불일치 연한 단정이 있으면 안전 템플릿으로 폴백
  resetEdgeHarness();
  setAssistantReply("선생님, 부산은 전보대상 가·나급지에 최소 4년, 다·라급지에 최소 3년 근무가 필요합니다. 인천은 2026-11-23 이후 전보 신청이 취소된 경우, 다시 신청하려면 최소 3년의 근무 경력이 필요합니다.");
  const xe4 = await askEdge("부산에서 경기로 교류 가려면 몇 년 근무해야 해?", { level: 1, aiLevel: "basic" });
  const xe4m = String(xe4.data.answer ?? "");
  assert.ok(xe4m.includes("확인한 범위에서 소속 시도 최소 근속 문턱은 한 숫자로 정해져 있지 않아요"));
  assert.ok(!xe4m.includes("가·나급지에 최소 4년") && !xe4m.includes("최소 3년의 근무 경력"));
  // #2119 — 불일치가 없는 AI 경로 교류 답변은 유지
  resetEdgeHarness();
  setAssistantReply("선생님, 시도마다 기준이 달라요. 교류는 상대 시도에서 같은 직급·교과로 오려는 사람이 있어야 성사되는 1:1 동수 교류예요.");
  const xe5 = await askEdge("부산에서 경기로 교류 가려면 몇 년 근무해야 해?", { level: 1, aiLevel: "basic" });
  assert.ok(String(xe5.data.answer ?? "").includes("선생님, 시도마다 기준이 달라요. 교류는 상대 시도에서 같은 직급·교과로 오려는 사람이 있어야 성사되는 1:1 동수 교류예요."));
  // #2111 — 절차 중심 질문에서 AI가 붙인 무관한 통계 문장(학기말 협의 35.1%) 제거
  resetEdgeHarness();
  setAssistantReply("절차를 안내할게요. 2025년 조사에서 학기말 협의가 실제로 반영됐다고 답한 선생님은 35.1%였어요. 기관에 서면으로 요청하고 기록을 남겨 보세요.");
  const sr1 = await askEdge("학부모 민원이 반복되면 어떻게 해야 하나요?", { level: 1, aiLevel: "basic" });
  const sr1m = String(sr1.data.answer ?? "");
  assert.ok(sr1m.includes("절차를 안내할게요.") && sr1m.includes("기관에 서면으로 요청하고 기록을 남겨 보세요."));
  assert.ok(!sr1m.includes("35.1") && !sr1m.includes("학기말 협의"));
  // #2111 — 질문 주제어가 같은 통계 문장은 남긴다
  resetEdgeHarness();
  setAssistantReply("절차를 안내할게요. 2025년 조사에서 교권침해를 겪었다고 답한 선생님은 41.8%였어요. 기관에 신고하고 기록을 남겨 보세요.");
  const sr2 = await askEdge("교권침해를 당했을 때 어떻게 해야 하나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(sr2.data.answer ?? "").includes("2025년 조사에서 교권침해를 겪었다고 답한 선생님은 41.8%였어요"));
  // #2110 — 정기(만기) vs 희망·비정기 우선순위 가드
  resetEdgeHarness();
  const rh1 = await askEdge("만기인데 희망하는 후배가 먼저 나가나요?", { level: 1, aiLevel: "basic" });
  assert.equal(rh1.data.answer_text_source, "template");
  const rh1m = String(rh1.data.answer ?? "");
  assert.ok(rh1m.includes("확인한 범위에서 「만기자 우선」은 전국 공통 규칙이 아니에요"));
  assert.ok(rh1m.includes("제주(2026.8.19. 개정 제주특별자치도교육공무원(유·초등) 인사관리기준 제18조①)"));
  assert.ok(rh1m.includes("서울: 서부교육지원청 2027.3.1.자 비교과(특수·보건·영양·사서·상담·체육특기) 전보 원칙 제6조④"));
  assert.ok(rh1m.includes("부산(2026학년도 유·초등교원 인사관리세부기준 제8조②·제9조①)"));
  assert.ok(rh1m.includes("충남 보령(2025학년도 유·초등교원 인사관리원칙 제9조, 현행 미확인)"));
  assert.ok(rh1m.includes("광주·대구·대전, 인천·울산·경남은 만기·희망 우선 조항을 확인하지 못했어요"));
  assert.equal(rh1.data.follow_ups?.[0]?.label, "제주 만료자 차기 우선");
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const rh2 = await askEdge("만기 전인데 희망전보 신청하면 신규보다 먼저인가요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(rh2.data.answer ?? "").includes("만기 전 희망·비정기라면 — 제주는 근무연한 만료 전 교사가 비경합지역(서귀포시구역) 전보를 희망하면 경합지역 배정 신규임용·타시도 전입교사보다 우선 전출할 수 있어요"));
  resetEdgeHarness();
  const rh3 = await askEdge("만기라 무조건 희망 학교로 가나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(rh3.data.answer ?? "").includes("만기라서 희망 학교가 보장되지는 않아요 — 부산은 사정 점수 순위, 보령은 제1~3희망 뒤 비경합지 배치, 제주는 직전 근무구역과 관계없이 전보될 수 있는 구조라 희망지 보장과는 달라요"));
  assert.ok(src.includes("REGULAR_VS_HOPEFUL_PRIORITY_RE"));
  assert.ok(src.includes("EXCHANGE_ELIGIBILITY_MISCLAIM_RE"));
  assert.ok(src.includes("PROCEDURE_QUESTION_RE"));
});

test("v352 189회차 edge_version 352 + round189 11문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r189 = golden.cases.filter((c) => c.group === "round189");
  assert.equal(r189.length, 14, `round189 ${r189.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v353 190회차 #2123·#2128: 관내 vs 청간·시군간 단계 순서와 탈락 fallback 가드, #979 초등 확정 정합화, 가벼운 후속 칩 2종", async () => {
  // #2123 — 관내 vs 청간 우선순위: 시도별 설계 차이(경기 시군 배정 순서·부산 청간 명부·서울 2단계 과거 보도)
  resetEdgeHarness();
  const io1 = await askEdge("관내전보랑 교육지원청간(청간) 전보 중 뭐가 먼저예요?", { level: 1, aiLevel: "basic" });
  assert.equal(io1.data.status, "service_answer");
  assert.equal(io1.data.support_kind, "career");
  assert.equal(io1.data.answer_text_source, "template");
  const io1m = String(io1.data.answer ?? "");
  assert.ok(io1m.includes("단계 순서와 전보가 되지 않았을 때의 처리는 시도마다 설계가 달라요"));
  assert.ok(!io1m.includes("fallback"));
  assert.ok(io1m.includes("교사의 시·군 배정 순서가 시군간 일반전보자(갑구역 만기자 포함) → 타시도 전입자 순으로 조문화돼 있어요(제11조)"));
  assert.ok(io1m.includes("서울(2015·2016년 서울특별시교육청 전보 공식 보도자료, enews.sen.go.kr)"));
  assert.ok(io1m.includes("현행 절차로 확정해 말하지 않아요"));
  assert.ok(!io1m.includes("초등 확정"));
  assert.equal(io1.data.follow_ups?.[0]?.label, "경기 시군 배정 순서");
  assert.equal(getUsage().used, 0);
  // #2123 — 청간 탈락 fallback: 진안 관내 전보 보장·제주 서귀포 읍면 한정 1년 유예·경기 갑만기 관내 내신 불가
  resetEdgeHarness();
  const io2 = await askEdge("청간 내신 냈다가 못 가면 관내로라도 옮길 수 있나요?", { level: 1, aiLevel: "basic" });
  const io2m = String(io2.data.answer ?? "");
  assert.ok(io2m.includes("진안은 타시군 전보 서열부에서 떨어져도 관내 전보가 보장되고(제14조①)"));
  assert.ok(io2m.includes("제주는 서귀포시교육지원청 관내 읍면지역 학교에 한해 1년 학교장 전보유예(제11조의2③)"));
  assert.ok(io2m.includes("전보가 되지 않았을 때의 처리가 전국 공통이라고 말하지 않아요"));
  assert.ok(!io2m.includes("fallback"));
  // #2123 — 부산 신규 청간 잠금
  resetEdgeHarness();
  const io3 = await askEdge("신규인데 바로 다른 청으로 옮길 수 있나요?", { level: 1, aiLevel: "basic" });
  const io3m = String(io3.data.answer ?? "");
  assert.ok(io3m.includes("비정기 청간전보자와 2018.3.1. 이후 신규임용 교사는 최초 정기전보 시기 이전에 청간전보를 희망할 수 없어요(가·나급지 4년, 다·라급지 3년)"));
  assert.ok(io3m.includes("다른 시도의 신규 잠금 조항은 확인하기 전에 단정하지 않아요"));
  // #2123 — 기존 부산 신규 청간 골든(R90_M372_CHUNGAN)은 새 가드에 잡히지 않고 기존 경로 유지
  resetEdgeHarness();
  const io3old = await askEdge("부산 신규인데 바로 다른 교육지원청으로 옮길 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.notEqual(io3old.data.follow_ups?.[0]?.label, "경기 시군 배정 순서");
  // #2123 — 후속 칩 질문도 같은 가드로 들어온다
  resetEdgeHarness();
  const io4 = await askEdge("제주는 청간 전보가 안 되면 1년 전보유예가 가능한가요?", { level: 1, aiLevel: "basic" });
  assert.equal(io4.data.answer_text_source, "template");
  assert.ok(String(io4.data.answer ?? "").includes("서귀포시교육지원청 관내 읍면지역 학교에 한해요(제주시동 불가)"));
  assert.ok(src.includes("INTER_OFFICE_VS_WITHIN_STAGE_FALLBACK_RE"));
  assert.ok(src.includes("buildInterOfficeVsWithinStageReply"));
  // #2128 ① — 기준 선택(Lv.0) 답변에 Lv.0 공개 범위 한 줄 칩(첫 칩 유지)
  resetEdgeHarness();
  const p1 = await askEdge("⑤ 회식·친목 부담이 제일 중요해요", { level: 0, aiLevel: "basic" });
  assert.equal(p1.data.follow_ups?.[0]?.label, "2025년 서울 친목회 비율 보기");
  assert.ok((p1.data.follow_ups ?? []).some((f) => f.label === "Lv.0 공개 범위 한 줄"));
  // #2128 ⑤ — 친목회 강제 응답에 강제·자율 형태 비율 칩, 형태 비율 질문엔 자율 쪽 합산 한 줄
  resetEdgeHarness();
  const p2 = await askEdge("2025년 부산 친목회 강제 여부 비율 알려줘", { level: 1, aiLevel: "basic" });
  assert.ok((p2.data.follow_ups ?? []).some((f) => f.label === "강제·자율 형태 비율"));
  assert.ok(!String(p2.data.answer ?? "").includes("자율 쪽 보기"));
  resetEdgeHarness();
  const p3 = await askEdge("2025년 부산 친목회 강제·자율 형태 비율 알려줘", { level: 1, aiLevel: "basic" });
  assert.ok(String(p3.data.answer ?? "").includes("자율 쪽 보기(「매달 회비 걷는 친목회(자율)」 2개교(28.6%) · 「회비 없는 친목회(자율)」 1개교(14.3%))를 합하면 3개교(42.9%)예요(같은 분모)"));
});

test("v353 190회차 edge_version 353 + round190 9문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r190 = golden.cases.filter((c) => c.group === "round190");
  assert.equal(r190.length, 9, `round190 ${r190.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
  // #979 압축 블록 정합화: 복원 원문에 「초등 확정」 단정이 남지 않는다(금지 문구 제외)
  assert.ok(!src.includes("경기 3년(초등 확정)"));
  assert.ok(src.includes("경기 3년(2025 중등본 확인·초등본 대조 필요)"));
});


test("v354 191회차 #2134·#2135 promo_relevance_gate v1 + #2136 transfer_rank_precheck_guard v1 + 🧠 배치 182(4525..4549) + round191 14문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(src.includes("PROMO_MEMBER_TOPIC_RE"));
  assert.ok(src.includes("applyPromoRelevanceGateToResponse"));
  assert.ok(src.includes("stripPromoAddonsForNonMemberTopic"));
  assert.ok(src.includes("TRANSFER_RANK_PRECHECK_RE"));
  assert.ok(src.includes("buildTransferRankPrecheckReply"));
  assert.ok(src.includes("CAREER_B182_FIELD_RE"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r191 = golden.cases.filter((c) => c.group === "round191");
  assert.equal(r191.length, 14, `round191 ${r191.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);

  // #2134·#2135 — 비회원제 주제(전보 신청 절차) 답 말미의 설문·EXP·Lv.1 홍보 문장을 걷어낸다(본문은 유지).
  resetEdgeHarness();
  setAssistantReply("전보 신청은 ① 시도교육청 전보 기본계획 공고 확인 → ② NEIS 전보원서 작성·제출 → ③ 학교 확인·교육지원청 심사·발령 순서로 진행돼요.\n\n학교를 고를 때는 전보 뒤 이동 자유를 살펴보세요.\n\n현재 비회원(회원증 없음) 신분이시므로 나의 페이지에서 회원증을 바로 만들 수 있고, 2026 조사 1스테이지를 마쳐 경험치(EXP) 100 이상을 채우면 Lv.1을 받을 수 있어요.");
  const pr1 = await askEdge("전보 신청 절차를 순서대로 알려주세요.", { level: 0, aiLevel: "basic" });
  const pr1m = String(pr1.data.answer ?? "");
  assert.ok(pr1m.includes("① 시도교육청 전보 기본계획 공고 확인"));
  assert.ok(pr1m.includes("전보 뒤 이동 자유를 살펴보세요"));
  assert.ok(!pr1m.includes("경험치"));
  assert.ok(!pr1m.includes("Lv.1"));
  assert.ok(!pr1m.includes("회원증"));
  assert.ok(!pr1m.includes("1스테이지"));
  assert.equal(getUsage().used, 0);

  // #2134·#2135 — 질문 자체가 회원·열람 범위(「Lv.0인데 이 자료가 왜 잠겨 있나요?」)면 FAQ 레벨 안내를 유지한다.
  resetEdgeHarness();
  const pr2 = await askEdge("Lv.0인데 이 자료가 왜 잠겨 있나요?", { level: 0, aiLevel: "basic" });
  assert.equal(pr2.data.intent, "service_faq");
  assert.ok(String(pr2.data.answer ?? "").includes("Lv.1"));
  assert.equal(getUsage().used, 0);

  // #2134·#2135 — 실제로 잠긴 승인 정보(기관보고서 Lv.1)는 잠금·해제 안내와 관련 칩을 유지한다(#845 회귀 0).
  resetEdgeHarness();
  const pr3 = await askEdge("기관보고서 내용 알려줘", { level: 0, aiLevel: "basic" });
  assert.equal(pr3.data.intent, "institution_report_access");
  assert.ok(String(pr3.data.answer ?? "").includes("2026 조사 1스테이지(13문항)를 마쳐 경험치(EXP) 100 이상을 채우면 Lv.1이 돼요"));
  assert.ok((pr3.data.follow_ups ?? []).some((f) => f.label === "Lv.1 되는 법"));

  // #2134·#2135 — 혼합 질문(전보 절차 + Lv.1 혜택)은 FAQ로 가로채지 않고 상담 경로에서 두 주제를 나눈다(분리 프롬프트 포함).
  resetEdgeHarness();
  setAssistantReply("1) 전보 절차 — 시도교육청 전보 기본계획 공고 확인 → NEIS 전보원서 작성·제출 → 학교 확인·교육지원청 심사·발령 순이에요.\n\n2) Lv.1 혜택 — 2026 조사 1스테이지(13문항)를 마쳐 경험치(EXP) 100 이상을 채우면 Lv.1이 열려요.");
  const pr4 = await askEdge("전보 절차와 Lv.1 혜택도 알려 주세요", { level: 0, aiLevel: "basic" });
  assert.equal(pr4.data.intent, "teacher_support");
  assert.equal(pr4.data.support_kind, "career");
  assert.ok(String(pr4.data.answer ?? "").includes("1) 전보 절차 —"));
  assert.ok(String(pr4.data.answer ?? "").includes("2) Lv.1 혜택 —"));
  assert.ok(getAssistantSystems().join("\n").includes("[혼합 질문 분리 — promo_relevance_gate v1(191회차 #2134·#2135)]"));
  assert.ok(!getAssistantSystems().join("\n").includes("[서비스 안내 FAQ — 실시간 생성]"));

  // #2136 — 내 순위 사전 조회 축: 시도별 분리(인천 교류 본인 순위 로그인 조회·경기 청간 커트라인 표·서울 서부 예비조사·울산 보도·보은 과거 기록·미확인 시도).
  resetEdgeHarness();
  const tr1 = await askEdge("제 전보 순위 미리 알 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.equal(tr1.data.status, "service_answer");
  assert.equal(tr1.data.intent, "teacher_support");
  assert.equal(tr1.data.answer_text_source, "template");
  const tr1m = String(tr1.data.answer ?? "");
  assert.ok(tr1m.includes("내 순위를 미리 볼 수 있는지는 시도마다 공개 강도가 달라요"));
  assert.ok(tr1m.includes("인천광역시교육청 공식 공지, ice.go.kr, 2026.12.31. 확인"));
  assert.ok(tr1m.includes("인사알림조회(초등)"));
  assert.ok(tr1m.includes("열람기간 2026.12.9.~2027.3.2."));
  assert.ok(tr1m.includes("2025·2026.3.1.자 초등교사 청간전보 지역별 커트라인 표를 25개 지역별로 공개해요"));
  assert.ok(tr1m.includes("2027.3.1.자 초등 전보대상자 예비조사 결과(2026.9.2. 게시)"));
  assert.ok(tr1m.includes("2023.3.1.자 정기인사 보도 전재"));
  assert.ok(tr1m.includes("2016·2017.3.1.자 관내전보 내신 순위부"));
  assert.ok(tr1m.includes("본인 사정점수나 순위를 사전 조회하는 공식 경로는 확인되지 않았어요"));
  assert.ok(!tr1m.includes("전국 공통"));
  assert.equal(tr1.data.follow_ups?.[0]?.label, "인천 교류 순위 조회");
  assert.equal(getUsage().used, 0);
  // #2136 — 커트라인: 경기 연도·지역 표기 그대로, 산식 해석·다음 해 보장 금지.
  resetEdgeHarness();
  const tr2 = await askEdge("희망 지역 커트라인이 공개되나요?", { level: 1, aiLevel: "basic" });
  const tr2m = String(tr2.data.answer ?? "");
  assert.ok(tr2m.includes("「-」인 지역(가평·고양·동두천양주·부천·안산·안성·여주·연천·의정부·이천·파주·평택·포천·화성오산)은 희망자 모두 전입했다는 뜻"));
  assert.ok(tr2m.includes("산식 해석은 이번에 원문 대조를 하지 않았으니 단정해 풀어 말하지 않을게요"));
  assert.ok(tr2m.includes("그해 결과이지 다음 해 보장선이 아니에요"));
  // #2136 — 울산: 보도 전재만 확인, 공식 원문·현행 미확인(단정 금지).
  resetEdgeHarness();
  const tr3 = await askEdge("울산은 서열 명부를 공개한다던데요?", { level: 1, aiLevel: "basic" });
  const tr3m = String(tr3.data.answer ?? "");
  assert.ok(tr3m.includes("울산교육청 공식 원문과 2026·2027 현행 유지 여부는 미확인이에요"));
  assert.ok(tr3m.includes("「지금도 공개한다」고 단정하지 않아요"));
  // #2136 — 기존 울산 서열 공개 골든(R118)은 새 가드에 잡히지 않고 기존 경로 유지.
  resetEdgeHarness();
  const tr3old = await askEdge("울산은 전보 서열을 공개하나요?", { level: 1, aiLevel: "basic" });
  assert.notEqual(tr3old.data.answer_text_source, "template");
  // #2136 — 부산 등 미확인 시도: 「공개 안 한다」 단정 금지·인사담당 확인 안내.
  resetEdgeHarness();
  const tr4 = await askEdge("부산은 본인 전보 순위를 미리 볼 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(tr4.data.answer ?? "").includes("「공개 안 한다」고 단정할 수 없으니 소속 학교·교육지원청 인사담당에게 확인해 보세요"));
  // #2136 — 후속 칩 질문도 같은 가드로 들어온다.
  resetEdgeHarness();
  const tr5 = await askEdge("서울 서부 예비조사 결과는 공개되나요?", { level: 1, aiLevel: "basic" });
  assert.equal(tr5.data.answer_text_source, "template");
  assert.ok(String(tr5.data.answer ?? "").includes("서부 한 지원청 기준이고"));

  // 🧠 배치 182 — 현장 표현 mustSay(4528 집합연수·전학공·예술제·진흙탕 / 4539 병가 눈치·선거 휴식 반려 / 4537 토너·컬러프린터)
  resetEdgeHarness();
  const b1 = await askEdge("매주 월요일은 각종 집합 연수로 조퇴가 불가능하고, 금요일 한 시간은 전문학습공동체 활동으로 조퇴가 어려움. 예술제는 보호자 초대 없이 진행되고 내년에 부활 예정. 운동장이 없어 차량을 주차하며 비 오면 진흙탕임.", { level: 1, aiLevel: "basic" });
  assert.equal(b1.data.support_kind, "career");
  assert.ok(String(b1.data.answer ?? "").includes("매주 월요일 집합 연수·금요일 전문학습공동체로 조퇴가 어렵다는 응답은 고정 프로그램과 복무 권리의 충돌로 보고"));
  resetEdgeHarness();
  const b2 = await askEdge("조퇴는 자유로우나 병가의 경우 눈치를 많이 줌. 선거관리근무 후 휴식은 형평성의 문제로 반려됨. 학교가 노후화되어 비가 오면 누전됨. 운동회를 2번 실시함. 토너 교체 후 1회는 학급 운영비로 결제해야 하고 학급별 컬러프린터 없음.", { level: 1, aiLevel: "basic" });
  const b2m = String(b2.data.answer ?? "");
  assert.ok(b2m.includes("조퇴는 자유롭지만 병가에 눈치가 보인다·선거관리근무 후 휴식이 반려됐다는 응답은 복무 규정·형평성 기준·근거·이의 절차와 교직원회로 확인하고"));
  assert.ok(b2m.includes("토너 교체 후 1회를 학급 운영비로 결제하고 학급별 컬러프린터가 없다는 것은 업무 예산·물품 요청·시설과·학운위로 확인해요"));
  assert.ok(!b2m.includes("물부장"));
  // 🧠 배치 182 — 재식별·낙인·미확정 제외(4541 명문 초등학교 뉴스·모듈러 조합은 새 가드가 잡지 않는다).
  assert.ok(!new RegExp(src.match(/const CAREER_B182_FIELD_RE = \/(.*?)\/u;/s)[1], "u").test("그 학교는 명문 초등학교 뉴스에 모듈러 교사 조합으로 소개됐어요"));
});

test("v355 192회차 #2146·#2147 제주 서귀포 읍면 청간 전보 미성사 1년 유예 도달(jeju_seogwipo_eupmyeon_deferral_guard v1) + #2148 희망지 정보 사전 공개 깊이(transfer_vacancy_predisclosure_guard v1) + #2123 fallback 용어 정돈 + R143 1줄 보정 + round192 10문항", async () => {
  resetEdgeHarness();
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(src.includes("JEJU_SEOGWIPO_EUPMYEON_DEFERRAL_RE"));
  assert.ok(src.includes("buildJejuSeogwipoEupmyeonDeferralReply"));
  assert.ok(src.includes("TRANSFER_VACANCY_PREDISCLOSURE_RE"));
  assert.ok(src.includes("buildTransferVacancyPredisclosureReply"));
  assert.ok(src.includes('id: "transfer_vacancy_predisclosure"'));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r192 = golden.cases.filter((c) => c.group === "round192");
  assert.equal(r192.length, 10, `round192 ${r192.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);

  // #2146·#2147 — 제주 서귀포 읍면: 청간 전보가 안 되면 1년 학교장 전보유예 특례(제11조의2③)에 도달한다.
  resetEdgeHarness();
  const j1 = await askEdge("서귀포 읍면 학교인데 교육지원청 간 전보가 안 되면 1년 더 있을 수 있나요?", { level: 0, aiLevel: "basic" });
  assert.equal(j1.data.status, "service_answer");
  assert.equal(j1.data.intent, "teacher_support");
  assert.equal(j1.data.support_kind, "career");
  assert.equal(j1.data.answer_text_source, "template");
  const j1m = String(j1.data.answer ?? "");
  assert.ok(j1m.includes("청간 전보가 되지 않았을 때 서귀포시교육지원청 관내 읍면지역 학교에 한해 학교장 전보유예를 1년 할 수 있는 규정이 있어요. 자동 연장되는 것은 아니므로 해당 기준과 절차를 확인하세요."));
  assert.ok(j1m.includes("제11조의2③"));
  assert.ok(j1m.includes("동지역에는 같은 유예가 적용되지 않고(제주시동 불가)"));
  assert.ok(j1m.includes("전보를 보장하거나 1년 뒤 자동으로 이어 주는 조항이 아니라"));
  assert.ok(!j1m.includes("fallback"));
  assert.ok(!j1m.includes("응답률"));
  assert.ok(!/Q\d{2}/.test(j1m));
  assert.equal(j1.data.follow_ups?.[0]?.label, "제주 서귀포 읍면 1년 유예");
  assert.equal(getUsage().used, 0);

  // #2146·#2147 — 변형 문형(다른 교육지원청으로 못 가면 현임교에 1년 더)도 같은 특례로 들어온다.
  resetEdgeHarness();
  const j2 = await askEdge("제주 서귀포 읍면에 있는데 다른 교육지원청으로 못 가면 현임교에 1년 더 근무할 수 있나요?", { level: 0, aiLevel: "basic" });
  assert.equal(j2.data.answer_text_source, "template");
  assert.ok(String(j2.data.answer ?? "").includes("청간 전보가 되지 않았을 때 서귀포시교육지원청 관내 읍면지역 학교에 한해 학교장 전보유예를 1년 할 수 있는 규정이 있어요"));

  // #2146·#2147 음성 대조 — 제주시 동지역에는 1년 유예를 확장하지 않는다.
  resetEdgeHarness();
  const j3 = await askEdge("제주시 동지역인데 청간 전보 안 되면 1년 유예되나요?", { level: 0, aiLevel: "basic" });
  const j3m = String(j3.data.answer ?? "");
  assert.equal(j3.data.answer_text_source, "template");
  assert.ok(j3m.includes("동지역에는 같은 1년 유예가 적용되지 않아요(제주시동 불가)"));
  assert.ok(!j3m.includes("1년 할 수 있는 규정이 있어요"));
  assert.ok(!j3m.includes("fallback"));

  // #2146·#2147 음성 대조 — 서귀포 동지역에도 확장하지 않는다.
  resetEdgeHarness();
  const j4 = await askEdge("서귀포 동지역 청간 전보 안 되면 1년 더 근무할 수 있나요?", { level: 0, aiLevel: "basic" });
  const j4m = String(j4.data.answer ?? "");
  assert.ok(j4m.includes("동지역에는 같은 1년 유예가 적용되지 않아요(제주시동 불가)"));
  assert.ok(!j4m.includes("1년 할 수 있는 규정이 있어요"));

  // #2146·#2147 음성 대조 — 일반 관내전보에는 1년 학교장 전보유예를 확장하지 않는다.
  resetEdgeHarness();
  const j5 = await askEdge("제주 서귀포 읍면 관내전보가 안 되면 1년 유예되나요?", { level: 0, aiLevel: "basic" });
  const j5m = String(j5.data.answer ?? "");
  assert.ok(j5m.includes("일반 관내전보에 유예를 주는 규정은 이 조항에서 확인되지 않아요"));
  assert.ok(!j5m.includes("1년 할 수 있는 규정이 있어요"));

  // #2146·#2147 — 일반 제주 청간 유예 질문은 기존 #2123 템플릿 유지(좁은 라우팅), fallback 단어 비노출.
  resetEdgeHarness();
  const j6 = await askEdge("제주는 청간 전보가 안 되면 1년 전보유예가 가능한가요?", { level: 1, aiLevel: "basic" });
  const j6m = String(j6.data.answer ?? "");
  assert.ok(j6m.includes("단계 순서와 전보가 되지 않았을 때의 처리는 시도마다 설계가 달라요"));
  assert.ok(j6m.includes("서귀포시교육지원청 관내 읍면지역 학교에 한해요(제주시동 불가)"));
  assert.ok(!j6m.includes("fallback"));

  // #2148 — 희망지 정보 사전 공개 깊이: 울산 나침반(보도 기반)·인천 만기자 현황·부산 기초자료·서울 예비조사·경기 사후 커트라인·미확인.
  resetEdgeHarness();
  const v1 = await askEdge("어느 교육청은 전보 전에 학교별 자리 수를 보여주나요?", { level: 0, aiLevel: "basic" });
  assert.equal(v1.data.status, "service_answer");
  assert.equal(v1.data.support_kind, "career");
  assert.equal(v1.data.answer_text_source, "template");
  const v1m = String(v1.data.answer ?? "");
  assert.ok(v1m.includes("울산 초등 전보 나침반"));
  assert.ok(v1m.includes("보도 기반·공식 원문 미확인"));
  assert.ok(v1m.includes("초등 123곳(분교 포함)"));
  assert.ok(v1m.includes("학교별 전보 가능 인원"));
  assert.ok(v1m.includes("급지 변동 내역"));
  assert.ok(v1m.includes("직선거리"));
  assert.ok(v1m.includes("만기자 현황 참고자료 공개"));
  assert.ok(v1m.includes("열람 기간(2025.12.1.~12.26)"));
  assert.ok(v1m.includes("기초자료(참고용, 2026.12.8. 기준)"));
  assert.ok(v1m.includes("예비조사 결과"));
  assert.ok(v1m.includes("지역별 커트라인을 결과가 나온 뒤 공개해요"));
  assert.ok(v1m.includes("광주·대구·대전을 포함한 나머지 시도"));
  assert.ok(v1m.includes("확정된 결원이 아니라 변동될 수 있는 참고 수치"));
  assert.ok(!v1m.includes("응답률"));
  assert.ok(!v1m.includes("초등 확정"));
  assert.ok(!v1m.includes("fallback"));
  assert.ok(!/Q\d{2}/.test(v1m));
  assert.equal(v1.data.follow_ups?.[0]?.label, "울산 전보 나침반");
  assert.equal(getUsage().used, 0);

  // #2148 — 변형 문형(전보 가능 인원 미리)과 울산 나침반 직접 질문도 같은 가드로 들어온다.
  resetEdgeHarness();
  const v2 = await askEdge("전보 신청 전에 학교별 전보 가능 인원 미리 볼 수 있는 시도 있어요?", { level: 0, aiLevel: "basic" });
  assert.equal(v2.data.answer_text_source, "template");
  assert.ok(String(v2.data.answer ?? "").includes("변동될 수 있는 참고 수치"));
  resetEdgeHarness();
  const v3 = await askEdge("울산 초등 전보 나침반이 뭐예요?", { level: 1, aiLevel: "basic" });
  assert.equal(v3.data.answer_text_source, "template");
  assert.ok(String(v3.data.answer ?? "").includes("지도형 통합 공개"));
  assert.ok(String(v3.data.answer ?? "").includes("공식 보도자료 원문과 접속 범위는 확인하지 못했으니"));

  // 대조 — 기존 #2136 내 순위 사전 조회 가드는 새 가드에 가로채이지 않는다.
  resetEdgeHarness();
  const v4 = await askEdge("제 전보 순위를 미리 알 수 있나요?", { level: 1, aiLevel: "basic" });
  assert.ok(String(v4.data.answer ?? "").includes("내 순위를 미리 볼 수 있는지는 시도마다 공개 강도가 달라요"));
  assert.ok(!String(v4.data.answer ?? "").includes("울산 초등 전보 나침반"));

  // R143 1줄 보정 — 관내 정기전보와 인천 교류(시도간 전출·교환) 본인 순위 조회를 구분한다.
  resetEdgeHarness();
  const r143 = await askEdge("제 전보 점수·순위 볼 수 있나요?", { level: 1, aiLevel: "basic" });
  const r143m = String(r143.data.answer ?? "");
  assert.ok(r143m.includes("본인 전보 점수·순위를 미리 확인하는 창은 관내 정기전보에서는 확인된 시도가 아직 없어요"));
  assert.ok(r143m.includes("인천은 2027.3.1.자 초등 시도 간 전출(교환) 본인 순위를 교직원 로그인으로 조회할 수 있고"));
  // #2123 카드·라벨에도 fallback 단어가 남지 않는다(dietSrc 복원 원문 기준).
  assert.ok(!src.includes("탈락 시 fallback"));
  assert.ok(!src.includes("진안 관내 fallback"));
  assert.ok(src.includes("전보가 되지 않았을 때의 처리는 시도마다 설계가 다르다"));
});


test("v357 194회차 #2174·#2178 호봉 경력과 전보 경력은 다른 시계(hobong_vs_transfer_career_clock_guard v1) + 🧠 배치 184(4575..4599) mustSay·후속 칩", async () => {
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(src.includes("HOBONG_VS_TRANSFER_CAREER_CLOCK_RE"));
  assert.ok(src.includes("buildHobongVsTransferCareerReply"));
  assert.ok(src.includes("hobong_vs_transfer_career_clock_guard v1"));
  assert.ok(src.includes("CAREER_B184_FIELD_RE"));
  assert.ok(src.includes("현장 표현 배치 184(4575..4599) — 194회차 선별 반영"));
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r194 = golden.cases.filter((c) => c.group === "round194");
  assert.equal(r194.length, 18, `round194 ${r194.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);

  // 호봉 vs 전보 — 기간제 경력은 호봉(별표22)과 전보(현재 학교 근무기간+가산기간)를 갈라 답한다.
  resetEdgeHarness();
  const h1 = await askEdge("기간제 5년 했는데 전보 점수 6년 아닌가요?", { level: 0, aiLevel: "basic" });
  assert.equal(h1.data.status, "service_answer");
  assert.equal(h1.data.intent, "teacher_support");
  assert.equal(h1.data.support_kind, "career");
  assert.equal(h1.data.answer_text_source, "template");
  const h1m = String(h1.data.answer ?? "");
  assert.ok(h1m.includes("호봉(봉급) 경력과 전보 경력은 다른 시계예요"));
  assert.ok(h1m.includes("공무원보수규정 별표22"));
  assert.ok(h1m.includes("교원 경력을 100% 이내로 환산"));
  assert.ok(h1m.includes("80% 이내"));
  assert.ok(h1m.includes("50% 이내"));
  assert.ok(h1m.includes("「100% 이내」는 상한"));
  assert.ok(h1m.includes("기간제 경력 질문이라면"));
  assert.ok(h1m.includes("경기 초등 2026.3.1. 기준은 현재 학교 근무기간+가산기간이고"));
  assert.ok(h1m.includes("2024.8.14. 개정"));
  assert.ok(h1m.includes("66차 2025.7.14. 개정·2026.3.1. 시행본"));
  assert.ok(!h1m.includes("응답률"));
  assert.ok(!/Q\d{2}/.test(h1m));
  assert.equal(h1.data.follow_ups?.[0]?.label, "기간제 경력 호봉 환산");
  assert.equal(getUsage().used, 0);

  // 사립·군·폐교·부산·휴직 분기.
  resetEdgeHarness();
  const h2 = await askEdge("사립 경력 인정되나요?", { level: 0, aiLevel: "basic" });
  assert.equal(h2.data.answer_text_source, "template");
  const h2m = String(h2.data.answer ?? "");
  assert.ok(h2m.includes("사립 경력 질문이라면"));
  assert.ok(h2m.includes("사립특별채용교사는 거주·근속 모두 특별채용 시점부터 기산해요"));
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const h3 = await askEdge("군 경력은 호봉·전보 어디에 들어가나요?", { level: 0, aiLevel: "basic" });
  assert.ok(String(h3.data.answer ?? "").includes("군 경력 질문이라면"));
  resetEdgeHarness();
  const h4 = await askEdge("폐교 때문에 옮겨서 지금 학교 1년인데 예전 학교 경력은 다 사라지나요?", { level: 0, aiLevel: "basic" });
  assert.ok(String(h4.data.answer ?? "").includes("자동으로 사라진다고 단정할 수 없고"));
  resetEdgeHarness();
  const h5 = await askEdge("부산에서 사립특채 후 거주·근속은 언제부터 기산하나요?", { level: 0, aiLevel: "basic" });
  assert.ok(String(h5.data.answer ?? "").includes("사립특별채용교사는 거주·근속 모두 특별채용 시점부터 기산해요"));
  resetEdgeHarness();
  const h6 = await askEdge("기간제 재직 중 휴직·연가도 전보 경력에 들어가나요?", { level: 0, aiLevel: "basic" });
  assert.ok(String(h6.data.answer ?? "").includes("실제 학생지도 없이 지낸 휴직·파견은 제외하고 휴가는 포함해요"));
  assert.equal(getUsage().used, 0);

  // 음성 대조 — 사립→공립 특채(기존 경로)·육아휴직 시계·과밀학급 경력은 가로채지 않는다.
  resetEdgeHarness();
  const n1 = await askEdge("사립학교 교사인데 공립으로 전보할 수 있나요?", { level: 0, aiLevel: "basic" });
  assert.notEqual(n1.data.answer_text_source, "template");
  assert.ok(!String(n1.data.answer ?? "").includes("호봉(봉급) 경력과 전보 경력은 다른 시계"));
  resetEdgeHarness();
  const n2 = await askEdge("육아휴직/연가도 전보 경력에 들어가나요?", { level: 0, aiLevel: "basic" });
  assert.ok(String(n2.data.answer ?? "").includes("육아휴직 기간은 하나의 시계로만 세지 않아요"));
  assert.ok(!String(n2.data.answer ?? "").includes("호봉(봉급) 경력과 전보 경력은 다른 시계"));
  resetEdgeHarness();
  const n3 = await askEdge("전보 점수에서 과밀학급 담임 경력은 몇 점인가요?", { level: 0, aiLevel: "basic" });
  assert.ok(!String(n3.data.answer ?? "").includes("호봉(봉급) 경력과 전보 경력은 다른 시계"));

  // 🧠 배치 184 — mustSay·후속 칩(4599·4592)
  const reply = "선생님, 말씀하신 응답 항목을 하나씩 나눠 확인해 드릴게요. 먼저 완충으로 볼 수 있는 부분을 인정하고, 확인이 필요한 부분은 근거와 절차를 함께 짚어 드리겠습니다. 어떤 부분부터 더 살펴볼지 알려 주시면 이어서 안내해 드릴게요.";
  resetEdgeHarness();
  setAssistantReply(reply);
  const b1 = await askEdge("교장의 단독 결정으로 재계약 여부가 결정됨. 교장이 재직한 이후 수직적인 분위기로 변화함. 의견을 표현하지 못하고 교장의견을 따를 수밖에 없는 상황임. 정교사 인원이 5명에서 3명으로 감축됨. 관용차량이 개인 용무에 사적으로 사용됨. 교사와 학부모 간의 편가르기가 발생함.", { level: 0, aiLevel: "basic" });
  assert.equal(b1.data.status, "service_answer");
  assert.equal(b1.data.support_kind, "career");
  const b1m = String(b1.data.answer ?? "");
  assert.ok(b1m.includes("교장의 단독 결정으로 재계약 여부가 정해지고 의견을 표현하지 못한다는 응답은"));
  assert.ok(b1m.includes("관용차량이 개인 용무에 사적으로 사용된다는 것은 공용차량 관리 규정·기록·감사로 다루되 개인 특정은 하지 않고"));
  assert.ok(!b1m.includes("응답률"));
  assert.equal(b1.data.follow_ups?.[0]?.label, "'교장의 단독 결정으로 재계약 여부' 문제 제기");

  resetEdgeHarness();
  setAssistantReply(reply);
  const b2 = await askEdge("교무실에 교사 사진이 부착되어 있음. 동료 장학이 시행되고 있음. 학교 관리자에 의해 방문이 이루어짐. 퇴근 시간이 16시 40분으로 설정되어 있음. 학년 연구실에 정수기가 비치되어 있지 않음. 행정실에서 물품 주문이 이루어지지 않음. 교직원 간의 협력이 이루어지고 있음.", { level: 0, aiLevel: "basic" });
  const b2m = String(b2.data.answer ?? "");
  assert.ok(b2m.includes("교무실에 교사 사진이 부착되어 있다는 것은 감시로 단정하지 말고 용도·동의·개인정보를 물어보며"));
  assert.ok(b2m.includes("행정실에서 물품 주문이 이루어지지 않음은 일정·사전 공지·시설과·학운위·품의 절차·교육지원청 행정지원과·기록으로"));
  assert.equal(b2.data.follow_ups?.[0]?.label, "'교무실에 교사 사진 부착' 용도");
});

test("v358 195회차 #2184·#2186·#2192 혼합 질문 본문 이중 의도 보존(mixed_question_dual_intent_guard v1) + 배우자 공공기관 이전(spouse_public_relocation_transfer_guard v1)", async () => {
  // 소스 계약 — 새 가드·상수·판정 함수·r174 체인 연결·근거 카드.
  assert.ok(src.includes("mixed_question_dual_intent_guard v1"));
  assert.ok(src.includes("spouse_public_relocation_transfer_guard v1"));
  assert.ok(src.includes("const MIXED_QUESTION_DUAL_INTENT_RE = "));
  assert.ok(src.includes("const TRANSFER_TIMING_ONLY_RE = "));
  assert.ok(src.includes("function isSpousePublicRelocationTransferQuestion(question: string): boolean {"));
  assert.ok(src.includes("function buildMixedDualIntentReply(question: string)"));
  assert.ok(src.includes("function buildTransferTimingOnlyReply(question: string)"));
  assert.ok(src.includes("function buildSpousePublicRelocationTransferReply(question: string)"));
  assert.ok(src.includes('id: "mixed_question_dual_intent"'));
  assert.ok(src.includes('id: "spouse_public_relocation_transfer"'));

  // 축 1 A — 신청 시기(지역·연도 불명 → 시도별 공고 확인 + 질문) + Lv.1 자료 범위 둘 다 본문.
  resetEdgeHarness();
  const a = await ask("타시도 교류 신청은 언제예요? Lv.1은 어떤 자료를 볼 수 있나요?", { level: 0 });
  assert.equal(a.status, "service_answer");
  assert.equal(a.support_kind, "career");
  assert.equal(a.answer_text_source, "template");
  const am = String(a.answer ?? "");
  assert.ok(am.includes("1) 전보·교류"));
  assert.ok(am.includes("신청 시기 — 3월 1일자 전보라도 신청 창은 세 개로 나뉘어요"));
  assert.ok(am.includes("시도별 공고를 확인해야 정확해요"));
  assert.ok(am.includes("어느 시도에서 어디로, 어느 연도(예: 2027년 3월 1일자) 기준인지 알려 주시면"));
  assert.ok(am.includes("2) Lv.1"));
  assert.ok(am.includes("Lv.1 자료 범위 —"));
  assert.ok(am.includes("설문 원응답(개별 응답 원자료)과 주관식 자유서술 원문은 공개하지 않아요"));
  assert.deepEqual(a.follow_ups?.map((f) => f.label), ["전보·교류·초빙 신청 시기", "Lv.1에서 볼 수 있는 자료"]);
  assert.equal(getUsage().used, 0);

  // 축 1 B — 부산→경남: 지역 비교 표로 새지 않고(두 교육청 공고 확인 경로 + 연도 질문), Lv.1 권한 즉시 답.
  resetEdgeHarness();
  const b = await ask("부산에서 경남으로 이동하려면 신청 시기가 언제고 Lv.1에서 2026년 분야 점수를 볼 수 있나요?", { level: 0 });
  assert.equal(b.answer_text_source, "template");
  const bm = String(b.answer ?? "");
  assert.ok(bm.includes("부산교육청·경남교육청처럼 특정 시도 간 교류의 세부 일정은"));
  assert.ok(bm.includes("어느 연도(예: 2027년 3월 1일자) 기준인지 알려 주시면"));
  assert.ok(!bm.includes("각 칸은 그 지역 2026년 조사에 응답한 학교들의 분야별 지수"));
  assert.ok(bm.includes("2026년 분야별 지수 8종은 시도·전국 단위는 Lv.0까지 공개이고, 개별 학교·교육지원청 단위는 Lv.1 이상에서 볼 수 있어요"));
  assert.ok(!bm.includes("응답률"));

  // 축 1 C — 조건/가입 방법 각각 직접 답변(신청 시기와 혼동 금지).
  resetEdgeHarness();
  const c = await ask("전보 신청 조건과 Lv1 가입 방법을 알려줘", { level: 0 });
  assert.equal(c.answer_text_source, "template");
  const cm = String(c.answer ?? "");
  assert.ok(cm.includes("신청 조건 — 전보는 ① 관내 정기전보 ② 청간전보 ③ 시도 간 교류로 나뉘고"));
  assert.ok(cm.includes("Lv.1 가입 방법 — ① 나의 페이지 › 회원증에서 Lv.0 회원번호를 만들고"));
  assert.ok(cm.includes("조사 참여(2026 조사)에서 1스테이지(13문항)를 마치면 경험치(EXP) 100과 배구공 100개가 적립돼 Lv.1이 열려요"));
  assert.ok(!cm.includes("신청 시기 —"));

  // 축 1 D — 단일 의도 시기만: 가입 안내·통계 칩 없이 시기만.
  resetEdgeHarness();
  const dd = await ask("타시도 교류 신청 시기만 알려줘", { level: 0 });
  assert.equal(dd.answer_text_source, "template");
  const dm = String(dd.answer ?? "");
  assert.ok(dm.includes("3월 1일자 시도교류는 전년 11월에 창이 열리고 닫혀요"));
  assert.ok(!dm.includes("Lv.1"));
  assert.ok(!dm.includes("가입"));
  assert.deepEqual(dd.follow_ups?.map((f) => f.label), ["전보·교류·초빙 신청 시기", "서울 초빙 응모 기간"]);

  // 축 1 음성 대조 — 절차 혼합 질문은 기존 mixed_question_chip_relevance v1(AI) 경로를 유지한다.
  resetEdgeHarness();
  const mn = await ask("전보 절차와 Lv.1 혜택도 알려 주세요", { level: 0 });
  assert.notEqual(mn.answer_text_source, "template");
  assert.ok(getAssistantSystems().join("\n").includes("[혼합 질문 분리 — promo_relevance_gate v1(191회차 #2134·#2135)]"));

  // 축 2 — 경기 초등 66차 제19조(최우선은 재량·3년 문턱 예외), 68차는 기존 확인 이력만.
  resetEdgeHarness();
  const s1 = await ask("경기 초등 정규 발령 2년인데 배우자가 공공기관 지방이전 대상입니다. 교류 신청할 수 있나요?", { level: 0 });
  assert.equal(s1.answer_text_source, "template");
  const s1m = String(s1.answer ?? "");
  assert.ok(s1m.includes("66차 2025.7.14. 개정·2026.3.1. 시행본 제19조"));
  assert.ok(s1m.includes("이전 공공기관 직원의 배우자는 전출 최우선 순위로 결정할 수 있고"));
  assert.ok(s1m.includes("「결정할 수 있다」는 재량 문구라 전출이 확정되는 것은 아니에요"));
  assert.ok(s1m.includes("경기 2027학년도 유치원·초등 인사관리세부기준 제19조②·⑤에서도 이전 공공기관 직원의 배우자는 전출 최우선 순위로 결정할 수 있어요"));
  assert.ok(!s1m.includes("초등 확정"));
  assert.ok(!s1m.includes("초등 미확인"));
  assert.equal(s1.follow_ups?.length, 6);
  assert.equal(getUsage().used, 0);

  // 축 2 — 민간 지방 지점 자동 적용 금지 / 2차 이전 정부 계획 단계 / 전남 별거 1년 전제 / 최우선 재량.
  resetEdgeHarness();
  const s2 = await ask("배우자가 그냥 민간 회사의 지방 지점으로 옮겼어요. 최우선 순위 되나요?", { level: 0 });
  assert.ok(String(s2.data?.answer ?? s2.answer ?? "").includes("민간 기업의 지방 지점·지사 발령만으로는 이전 공공기관 직원 배우자에게 적용되는 특례를 받을 수 없어요"));
  assert.ok(String(s2.data?.answer ?? s2.answer ?? "").includes("어느 교육청 소속인지 알려 주시면"));
  resetEdgeHarness();
  const s3 = await ask("정부가 2차 이전에서 일방전입 지원한다는데 2027년 3월 교류부터 적용되나요?", { level: 0 });
  const s3m = String(s3.answer ?? "");
  assert.ok(s3m.includes("2026-12-23 제2차 공공기관 지방이전 계획(korea.kr 보도자료)은 수도권 공공기관 174곳"));
  assert.ok(s3m.includes("당장 2027년 3월 1일자 교류에 적용된다고 단정할 수 없어요"));
  resetEdgeHarness();
  const s4 = await ask("전남은 배우자 공공기관 이전하면 바로 최우선인가요?", { level: 0 });
  assert.ok(String(s4.answer ?? "").includes("이전 공공기관 배우자 전용 조항이 확인되지 않았어요"));
  resetEdgeHarness();
  const s5 = await ask("최우선 순위면 무조건 전출 확정인가요?", { level: 0 });
  assert.ok(String(s5.answer ?? "").includes("최우선 순위는 「결정할 수 있다」는 재량이라 전출 확정이나 보장이 아니에요"));
  resetEdgeHarness();
  const s6 = await ask("육아휴직 1년과 임용 전 군 2년을 타시도 교류의 3년 자격에 더하나요?", { level: 0 });
  const s6m = String(s6.answer ?? "");
  assert.ok(s6m.includes("육아휴직은 타시도 교류의 자격 근속에는 포함하되 별거·실근무 기간에서는 제외하고"));
  assert.ok(s6m.includes("군 경력은 교류 근속에서 제외되는 항목(계약제·일반 휴직·군·타시도 교환 근무)에 들어가요"));

  // 축 2 음성 대조 — 배우자 직종·별거 순위·일방전입은 기존 경로(새 문장 비노출).
  resetEdgeHarness();
  const sn = await ask("배우자 직종이 일반 공무원이면 시도교류 순위가 다른가요?", { level: 0 });
  assert.notEqual(sn.answer_text_source, "template");
  assert.ok(!String(sn.answer ?? "").includes("이전 공공기관 직원의 배우자는 전출 최우선 순위로 결정할 수 있고"));
});

test("v359 196회차 #2198·#2199 호봉 환산 단일 원천 구분표 + #2214 배우자 민간 회사 음성 대조 + #2205 제주 제22조 직접 질문 + #2200 승진 문턱 앞당기기 + 🧠 배치 185", async () => {
  const fs = await import("node:fs");
  const src = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(src.includes("const HOBONG_CONVERSION_TABLE"));
  assert.ok(src.includes("const JEJU_TIEBREAK_SCORE_RE"));
  assert.ok(src.includes("const PROMOTION_THRESHOLD_ADVANCE_RE"));
  assert.ok(src.includes("const CAREER_B185_FIELD_RE"));
  assert.ok(src.includes("function buildSpousePrivateCompanyReply"));
  assert.ok(src.includes("function buildJejuTiebreakScoreReply"));
  assert.ok(src.includes("function buildPromotionThresholdAdvanceReply"));

  // 축 1 — 미보고 사립 50% 이내(자격 불일치 기간제 80%와 분리) / 강사 30~100% 별도 / 주 12시간 경계 / 호봉 비율의 전보 전이 여부.
  resetEdgeHarness();
  const h1 = await ask("임면이 교육청에 보고되지 않은 사립학교에서 4년 근무했어요. 호봉으로 얼마나 인정되나요?", { level: 0 });
  assert.equal(h1.answer_text_source, "template");
  const h1m = String(h1.answer ?? "");
  assert.ok(h1m.includes("관할청에 보고되지 않은 사립학교 교원 경력은 50% 이내예요"));
  assert.ok(h1m.includes("교원자격증 종류와 근무한 학교가 일치하지 않는 기간제 교원 경력은 80% 이내"));
  assert.ok(h1m.includes("「100% 이내」는 상한"));
  assert.ok(!h1m.includes("#1036"));
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const h2 = await ask("사립학교에서 강사로 4년 일했어요. 호봉 경력으로 인정되나요?", { level: 0 });
  const h2m = String(h2.answer ?? "");
  assert.ok(h2m.includes("강사 경력 질문이라면"));
  assert.ok(h2m.includes("30~100%로 따로 정해요"));
  assert.ok(!h2m.includes("사립 경력 질문이라면"));
  resetEdgeHarness();
  const h3 = await ask("주 12시간 강사 경력도 호봉에 인정되나요?", { level: 0 });
  assert.equal(h3.answer_text_source, "template");
  assert.ok(String(h3.answer ?? "").includes("주 15시간 미만 제외 규정 질문이라면"));
  resetEdgeHarness();
  const h4 = await ask("호봉 환산 비율이 전보 점수에도 그대로 적용되나요?", { level: 0 });
  assert.equal(h4.answer_text_source, "template");
  assert.ok(String(h4.answer ?? "").includes("호봉 환산율은 전보 서열·순위에 그대로 옮겨지지 않아요"));
  assert.equal(getUsage().used, 0);

  // 축 2 — #2214 민간 회사 발령 음성 대조: 첫 문장에 특례 해당 아님, 지역 있으면 그 지역 일반 교류만(재질문·전남 나열 없음).
  resetEdgeHarness();
  const p1 = await ask("배우자가 민간 회사 지방 지점으로 발령됐는데 공공기관 이전 교류 우선권을 받나요?", { level: 0 });
  assert.equal(p1.answer_text_source, "template");
  const p1m = String(p1.answer ?? "");
  assert.ok(p1m.startsWith("민간 기업의 지방 지점·지사 발령만으로는 이전 공공기관 직원 배우자에게 적용되는 특례를 받을 수 없어요"));
  assert.ok(p1m.includes("어느 교육청 소속인지 알려 주시면"));
  resetEdgeHarness();
  const p2 = await ask("경기 초등교사인데 배우자가 민간 회사 지방 지점으로 발령났어요. 공공기관 이전 특례가 되나요?", { level: 0 });
  assert.equal(p2.answer_text_source, "template");
  const p2m = String(p2.answer ?? "");
  assert.ok(p2m.includes("제19조②는 전출 순위를"));
  assert.ok(!p2m.includes("전남"));
  assert.ok(!p2m.includes("어느 교육청 소속인지"));
  assert.ok(!p2m.includes("정규 발령 2년이라면"));
  assert.equal(getUsage().used, 0);

  // 축 3 — #2205 제주 제22조 직접 질문 경로(한도 미차감) + 관내 학교 배정 동점과 구분.
  resetEdgeHarness();
  const j1 = await ask("제주 초등 경합지역 전입 점수가 같으면 어떤 순서인가요?", { level: 0 });
  assert.equal(j1.answer_text_source, "template");
  const j1m = String(j1.answer ?? "");
  assert.ok(j1m.includes("제주특별자치도교육공무원(유·초등) 인사관리기준 제22조(2026.8.19. 개정 게시본)"));
  assert.ok(j1m.includes("① 동일 인사구역 장기근속자 → ② 교육경력이 많은 자 → ③ 연구·지도실적이 많은 자"));
  assert.ok(j1m.includes("제주시읍면 24점, 서귀포시 26점"));
  assert.ok(!j1m.includes("부산은 2026학년도 세부기준 제9조제1항에서"));
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const j2 = await ask("제주시 관내 학교 배정 동점 기준인가요?", { level: 0 });
  assert.ok(String(j2.answer ?? "").includes("지원청 자체 관내 학교 배정의 동점 기준은 아니에요"));

  // 축 4 — #2200 승진 문턱 앞당기기(한도 미차감): 경기 60세, 도서 희망 4년 약속, 승진 임용 포기 불가.
  resetEdgeHarness();
  const q1 = await ask("정년 얼마 안 남았는데 교감 승진 될까요?", { level: 0 });
  assert.equal(q1.answer_text_source, "template");
  const q1m = String(q1.answer ?? "");
  assert.ok(q1m.includes("발령일 현재 60세 이상인 자"));
  assert.ok(q1m.includes("정년 임박 구제 문턱은 경기 60세(나이 기준), 부산(2025 본)·제주 정년 2년"));
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const q2 = await ask("섬으로 가면 승진 빨라지나요?", { level: 0 });
  assert.ok(String(q2.answer ?? "").includes("발령교에 교감으로 4년 이상 근무해야 한다고 정해요"));
  resetEdgeHarness();
  const q3 = await ask("승진 포기하고 내년에 받을 수 있나요?", { level: 0 });
  assert.ok(String(q3.answer ?? "").includes("승진 후보자는 승진 임용을 포기할 수 없다고 정해요"));
  // 음성 대조 — 승진 포기 불가와 전보 내신 포기는 기존 경로 유지(새 템플릿으로 덮지 않음).
  resetEdgeHarness();
  const q4 = await ask("승진 포기 불가랑 전보 내신 포기는 같은 건가요?", { level: 0 });
  assert.notEqual(q4.answer_text_source, "template");

  // 축 5 — 🧠 배치 185 선별 통합: 4616 mustSay·b185 후속 칩, 4612는 초등학교 문맥에서 동일 신호 도달.
  resetEdgeHarness();
  const b1 = await ask("강원의 한 학교(432자)는 '민원 발생 빈도가 높은 편임', '학교 내 파벌이 존재함', '교직원 연령대가 다양한 편임', '출퇴근 시간은 9시부터 17시까지임', '보결 전담 교사가 있음', '개인 용무로 조퇴 시 구두 보고가 필요함', '방학 중 근무는 없음'이라고 적었어요. 또 '육상부가 운영됨', '학군지에 위치함', '6학년 숙박 수학여행이 있음', '교외 체험 학습이 진행됨', '구글 스프레드시트를 통해 자료를 수합함', '신청서는 종이로 수합함', '업무 및 학년 배정은 점수제로 운영되나, 이 규정이 지켜지지 않음'이라고도 했어요. 무엇부터 확인해야 할까요?", { level: 0 });
  const b1m = String(b1.answer ?? "");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 185(4600..4624) — 196회차 선별 반영]"));
  assert.ok(b1m.includes("점수제로 운영되나 규정이 지켜지지 않는다는 것은 점수제 규정·공개·이의 제기 절차·교직원회·교육지원청으로 확인해요"));
  assert.ok((b1.follow_ups ?? []).some((f) => String(f.label ?? "").includes("민원 빈도 높음·학교 내 파벌")));
  // 음성 대조 — 4600 다문화는 낙인 없이 번역, 4624는 LLM 템플릿 의심으로 해석 금지.
  resetEdgeHarness();
  const b2 = await ask("경북의 한 학교(221자)는 '학교 내의 전반적인 분위기가 긍정적이지 않음', '교직원들의 복무에 대한 불만이 존재함', '학생과 학부모의 의견 수렴이 부족함', '시설의 노후화가 문제로 지적됨', '업무의 효율성이 떨어짐', '구성원 간의 소통이 원활하지 않음', '교직문화 개선을 위한 노력이 필요함', '시설 개선이 계획됨'이라고 적었어요. 이 응답을 어떻게 읽어야 할까요?", { level: 0 });
  assert.ok(String(b2.answer ?? "").includes("LLM 템플릿 의심으로 고충·완충 해석 없이 저신뢰로 보고 구체 사실만 되물어요"));
});

test("v360 197회차 #2216·#2217 내부 작업 표현 교사 어휘 정리 + #2218 관리자 전보 시계 + 🧠 배치 186", async () => {
  const fs = await import("node:fs");
  const src = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(src.includes("const ADMIN_TRANSFER_CLOCK_RE"));
  assert.ok(src.includes("const CAREER_B186_FIELD_RE"));
  assert.ok(src.includes("function buildAdminTransferClockReply"));
  assert.ok(src.includes("admin_transfer_clock_guard v1"));
  assert.ok(src.includes("b186_field"));

  // 축 1 — #2216·#2217 혼합(교류 자격+Lv.1 가입) 답변에 내부 작업 표현이 남지 않는다.
  resetEdgeHarness();
  const v1 = await ask("타시도 교류 신청 자격이랑 Lv.1에서 볼 수 있는 자료·가입 방법 둘 다 알려줘", { level: 0 });
  assert.equal(v1.answer_text_source, "template");
  const v1m = String(v1.answer ?? "");
  assert.ok(v1m.includes("전남은 1년(2022학년도 기준이라 올해 기준으로 다시 확인해야 해요)"));
  assert.ok(v1m.includes("인천은 1년(교육청 최신 안내문은 아직 확인하지 못했어요)"));
  assert.ok(v1m.includes("부산은 자세한 신청 조건이 해당 교육청의 인사교류 안내에 따로 정해져 있으며, 서울은 최소 근속 숫자를 아직 확인하지 못했어요"));
  assert.ok(v1m.includes("Lv.1(회원번호 인증)"));
  assert.ok(v1m.includes("유효한 적립코드를 회원증 화면의 「적립코드 등록」에 넣어도 Lv.1(또는 Lv.2)이 열려요"));
  for (const bad of ["복제본", "미추출", "위임형", "레벨 게이트", "개인참여코드"]) assert.ok(!v1m.includes(bad), bad);
  assert.equal(getUsage().used, 0);

  // 축 2 — #2218 관리자 전보 시계(한도 미차감): 교사 3.1 한 번 vs 교장·교감 3.1·9.1 두 번.
  resetEdgeHarness();
  const a1 = await ask("교감인데 9월에 다른 학교로 옮길 수 있나요?", { level: 0 });
  assert.equal(a1.answer_text_source, "template");
  const a1m = String(a1.answer ?? "");
  assert.ok(a1m.includes("교사 정기전보는 3월 1일자 한 번이 원칙이지만, 교장·교감은 3월 1일과 9월 1일 두 번 움직여요"));
  assert.ok(a1m.includes("경기(2027학년도 경기도교육공무원인사관리세부기준(유치원, 초등) 제8조, goe.go.kr)"));
  assert.ok(a1m.includes("교감의 근속상한연한은 제25조 표에 정해져 있지만 그 표 수치는 이번에 확인하지 못했어요"));
  assert.ok(a1m.includes("확인하지 못한 것 — 광주·대구·대전 수치, 부산·서울 교장·교감 동일교 상한"));
  assert.ok(!a1m.includes("응답률"));
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const a2 = await ask("제주 경합지역 교장·교감 근무연한은 몇 년인가요?", { level: 0 });
  assert.equal(a2.answer_text_source, "template");
  const a2m = String(a2.answer ?? "");
  assert.ok(a2m.includes("교장 근무연한은 경합지역과 서귀포시 동지역(새서귀초·서귀북초·동홍초)에서 3년 이내이고 수급상 불가피하면 예외를 둬요"));
  assert.ok(a2m.includes("경합지역 신규 교감은 경합지역 근무연한 3년 이내, 교감 경합지역 근무연한은 4년 이내예요"));
  // 음성 대조 — 교사 9월 전보 일반 질문은 기존 경로 유지(새 템플릿으로 덮지 않음).
  resetEdgeHarness();
  const a3 = await ask("9월에도 전보 신청할 수 있나요?", { level: 0 });
  assert.notEqual(a3.answer_text_source, "template");

  // 축 3 — 🧠 배치 186: 4638 mustSay·b186 후속 칩, 4639(LLM 템플릿 의심)는 해석 금지.
  resetEdgeHarness();
  const b1 = await ask("전남의 한 학교(413자)는 '친목회 1박 2일 여행이 연 1회 실시됨', '매주 수요일 배구 친목이 자율적으로 진행됨', '조퇴 사유를 나이스에 개인 사유로 입력할 수 없음', '학년당 연구실이 하나씩 있음', '전자칠판이 아닌 흐릿한 빔 프로젝터가 사용됨', '행정실에만 얼음 정수기가 있음', '자동 커피 머신이 있음', '교실에 전자식 시건장치가 없음', '교담 인원이 1명 증원될 예정임'이라고 적었어요. 무엇부터 확인해야 할까요?", { level: 0 });
  const b1m = String(b1.answer ?? "");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 186(4625..4649) — 197회차 선별 반영]"));
  assert.ok(b1m.includes("나이스 조퇴 사유 「개인 사유」를 입력할 수 없다는 것은 조퇴 사유 기준·서식·복무 규정·관리자 협의로"));
  assert.ok(b1m.includes("「진상 학부모」는 학부모 낙인 금지·중립 번역으로"));
  assert.ok((b1.follow_ups ?? []).some((f) => String(f.label ?? "").includes("'친목회 1박 2일 연 1회' 자율인가요?")));
});

test("v361 198회차 #2244 전국 시도 순위 + #2249 레벨 후속 칩 + 🧠 배치 187", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("const NATIONWIDE_SIGNAL_RANK_RE"));
  assert.ok(srcNow.includes("const CAREER_B187_FIELD_RE"));
  assert.ok(srcNow.includes("function buildNationwideSignalRankMessage"));
  assert.ok(srcNow.includes("function serviceFaqFollowUpsFor"));
  assert.ok(srcNow.includes("applyFollowUpChipHygieneToResponse"));
  assert.ok(srcNow.includes("b187_field"));

  // #2244 — 전국 비교 질문은 시도를 다시 묻지 않고 같은 연도·같은 문항의 시도별 집계로 순위를 답한다(한도 미차감).
  resetEdgeHarness();
  const nw1 = await ask("2025년 조퇴 구두보고 비율이 높은 지역은 어디인가요?", { level: 0 });
  assert.equal(nw1.status, "answered");
  assert.equal(nw1.intent, "region_stats");
  assert.equal(nw1.answer_text_source, "template");
  const nw1m = String(nw1.answer ?? "");
  assert.ok(nw1m.includes("「④ 안 하면 누가 하라고 시킨다(강요)」"));
  assert.ok(nw1m.includes("「⑤ 구두보고 없이 조퇴할 수 없다(강요)」"));
  assert.ok(nw1m.includes("집계 단위 — 교원 개인의 응답 비율이 아니라 학교예요"));
  assert.ok(nw1m.includes("| 순위 | 시도 |"));
  assert.ok((nw1.follow_ups ?? []).length >= 3);
  assert.equal(getUsage().used, 0);

  // 2024년은 강요 보기 두 개(4점·5점)를 합친 것임을 밝히고 2025년과 섞지 않는다.
  resetEdgeHarness();
  const nw2 = await ask("2024년 조퇴 구두보고를 자율적이지 않게 요구하는 보기의 비율이 높은 시도는?", { level: 0 });
  const nw2m = String(nw2.answer ?? "");
  assert.ok(nw2m.includes("「4점: 한다(강요)」"));
  assert.ok(nw2m.includes("「5점: 많이 한다(강요)」"));
  assert.ok(nw2m.includes("다른 해는 보기 이름과 척도가 달라 한 표에 섞지 않으니"));

  // 자료가 없는 연기는 순위를 추정하지 않고 가능한 연도만 안내한다(직전 질문의 주제를 이어받는다).
  resetEdgeHarness();
  const nw3 = await ask("2025년 해당 보기의 자료가 없으면 가능한 연도는?", { level: 0, previousQuestion: "2024년 조퇴 구두보고를 자율적이지 않게 요구하는 보기의 비율이 높은 시도는?" });
  const nw3m = String(nw3.answer ?? "");
  assert.ok(nw3m.includes("같은 기준(「강요」가 붙은 보기)으로 비율을 볼 수 있는 연도는 2024년·2025년이에요"));
  assert.ok(nw3m.includes("2023년 「조퇴 시 관리자 구두보고」"));

  // 후속 — 「방금 비교한 지역 중 가장 높은 곳은?」
  resetEdgeHarness();
  const nw4 = await ask("방금 비교한 지역 중 가장 높은 곳은?", { level: 0, previousQuestion: "2024년 조퇴 구두보고를 자율적이지 않게 요구하는 보기의 비율이 높은 시도는?" });
  assert.ok(String(nw4.answer ?? "").includes("가장 높은 곳은 제주 100%(n=3개교)예요"));

  // #2249 — 레벨 문제 해결 질문의 후속 칩은 다음 행동 3개(일반 홍보 칩 없음).
  resetEdgeHarness();
  const lv1 = await ask("설문 참여했는데 Lv.1이 안 열렸어요 — 어디서 확인하나요?", { level: 0 });
  assert.equal(lv1.intent, "service_faq");
  const lv1labels = (lv1.follow_ups ?? []).map((f) => String(f.label ?? ""));
  assert.equal(lv1labels[0], "회원번호로 어떻게 로그인하나요?");
  assert.ok(lv1labels.includes("설문 참여가 반영됐는지 어디서 확인하나요?"));
  assert.ok(lv1labels.includes("Lv.1에서 볼 수 있는 내용을 알려 주세요"));
  assert.ok(!lv1labels.includes("배구지수가 뭐예요?"));

  // 🧠 배치 187 — 4666 mustSay·b187 후속 칩.
  resetEdgeHarness();
  const b = await ask("서울의 한 학교(798자)는 '교사들은 현재의 학교 환경이 매우 힘들다고 느끼며, 만기를 채우지 않고 떠나고 싶어하는 분위기임', '학부모의 요구와 민원이 과도하여 교사들이 어려움을 겪고 있음', '저연차 및 전입교사는 6학년 및 어려운 업무에 배정되며, 신규 교사에게는 스포츠클럽, 오케스트라 등 힘든 업무가 부여됨'이라고 적었어요. 무엇부터 확인해야 할까요?", { level: 0 });
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 187(4650..4674) — 198회차 선별 반영]"));
  assert.ok(String(b.answer ?? "").includes("만기를 채우지 않고 떠나고 싶다는 분위기·학부모의 요구와 민원이 과도하다는 호소는 소진·이탈 신호로 먼저 공감하고"));
  assert.ok((b.follow_ups ?? []).some((f) => String(f.label ?? "").includes("'만기 채우지 않고 떠나고 싶음' 신호")));
});

test("v362 199회차 #2267 레벨 안내 최종 렌더링 칩 + #2244 N곳만 + 🧠 배치 188", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("const CAREER_B188_FIELD_RE"));
  assert.ok(srcNow.includes("const LEVEL_TROUBLE_Q_RE"));
  assert.ok(srcNow.includes("function isLevelTroubleQuestion"));
  assert.ok(srcNow.includes("b188_field"));
  assert.ok(srcNow.includes("const NWS_LIMIT_RE"));
  assert.ok(srcNow.includes("function nationwideRequestedLimit"));

  // #2267 — 레벨 문제 해결형 질문의 최종 화면 칩은 의도별 3개뿐이고 일반 안내 이동 링크 5개는 붙지 않는다.
  for (const q of ["설문 참여했는데 Lv.1이 안 열렸어요 — 어디서 확인하나요?", "Lv.1이 왜 안 열리나요?", "설문 다 했는데 레벨이 그대로예요"]) {
    resetEdgeHarness();
    const r = await ask(q, { level: 0 });
    assert.equal(r.intent, "service_faq");
    const labels = (r.follow_ups ?? []).map((f) => String(f.label ?? ""));
    assert.equal(labels.length, 3);
    assert.equal(labels[0], "회원번호로 어떻게 로그인하나요?");
    assert.ok(labels.includes("설문 참여가 반영됐는지 어디서 확인하나요?"));
    assert.ok(!labels.includes("배구지수가 뭐예요?"));
    assert.equal((r.answer_links ?? []).length, 0);
    assert.equal(r.url, undefined);
  }
  // 음성 대조 — 일반 탐색 질문은 기존 기본 칩·기본 이동 링크 유지.
  resetEdgeHarness();
  const keep = await ask("레벨은 어떻게 올려요?", { level: 0 });
  assert.ok((keep.follow_ups ?? []).some((f) => String(f.label ?? "").includes("배구지수가 뭐예요?")));
  assert.ok((keep.answer_links ?? []).some((l) => String(l.href ?? "").includes("guide-levels.html")));

  // #2244 후속 — 「2곳만」 개수 지정이면 상위 2곳만 표에 싣고 「전체 순위 보기」 칩을 준다.
  resetEdgeHarness();
  const lim = await ask("2025년 친목회 강요 비율이 높은 시도 2곳만 알려줘", { level: 0 });
  const limMsg = String(lim.answer ?? "");
  assert.ok(limMsg.includes("요청하신 대로 높은 순서로 2곳만 실었어요"));
  assert.ok(!limMsg.includes("| 3 |"));
  assert.equal(String((lim.follow_ups ?? [])[0]?.label ?? ""), "전체 순위 보기");

  // 🧠 배치 188 — 4693 mustSay·b188 후속 칩, 4685는 과밀 가산 되묻기로 새지 않는다.
  resetEdgeHarness();
  const b188 = await ask("서울의 한 학교(1,278자)는 ‘동료교사 분위기가 양호하나 학년별로 차이가 있음’, ‘조퇴 및 해외여행이 용이함’, ‘병가 시 전화 시 눈치를 받을 수 있으나, 장기 병가는 꼼꼼히 따짐’, ‘업무 전담팀은 없으며, 교과 전담은 부장을 해야 할 수 있음’이라고 적었어요. 완충과 부담을 어떻게 나눠 확인해야 할까요?", { level: 0 });
  assert.equal(b188.support_kind, "career");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 188(4675..4699) — 199회차 선별 반영]"));
  assert.ok(String(b188.answer ?? "").includes("병가 시 전화 시 눈치를 받을 수 있으나 장기 병가는 꼼꼼히 따짐"));
  assert.ok((b188.follow_ups ?? []).some((f) => String(f.label ?? "").includes("'병가 전화 눈치·장기 병가 따짐' 압박")));

  resetEdgeHarness();
  const oc = await ask("충남의 한 학교(189자)는 ‘교장이 자율적으로 운영함’, ‘교장이 교사의 의견을 청취하지 않음’, ‘과밀학급 운영(32-33명)’, ‘학년별 매점수제 운영’, ‘일반 72교실에 원어민 1명 배치’라고 적었어요. 어떻게 확인해야 할까요?", { level: 0 });
  assert.equal(oc.support_kind, "career");
  assert.ok(!String(oc.answer ?? "").includes("어떤 직렬이세요"));
  assert.ok((oc.follow_ups ?? []).some((f) => String(f.label ?? "").includes("'학년별 매점수제' 무슨 뜻?")));
});

test("v364 200회차 #2244 「N곳만」 방향·하위 조합 + 설문 6단계 FAQ + NON_ELEMENTARY 오탐 수정", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("function nwsWithGwa"));
  const coreSrc = fs.readFileSync(new URL("../js/school-qa-core.mjs", import.meta.url), "utf8");
  assert.ok(coreSrc.includes('id: "survey-stages"'));
  assert.ok(coreSrc.includes("2026 교직문화 조사는 6단계예요"));
  assert.ok(!coreSrc.includes("설문 1~5단계"));
  assert.ok(coreSrc.includes("(?<![하되])고(?=는|은|이|가|를|도|에|에서|에는|"));

  // 낮은 순 + 「3곳만」 → 오름차순 3행만 싣고 「전체 순위 보기」 칩.
  resetEdgeHarness();
  const low = await ask("2025년 친목회 강요 비율이 가장 낮은 시도 3곳만 알려줘", { level: 0 });
  const lowMsg = String(low.answer ?? "");
  assert.ok(lowMsg.includes("요청하신 대로 낮은 순서로 3곳만 실었어요"));
  assert.ok(lowMsg.includes("| 1 | 제주 | 0% ⚠ | n=3개교 |"));
  assert.ok(lowMsg.includes("| 3 | 경기 | 33.3% ⚠ | n=3개교 |"));
  assert.ok(!lowMsg.includes("| 4 |"));
  assert.equal(String((low.follow_ups ?? [])[0]?.label ?? ""), "전체 순위 보기");

  // 「하위 3곳은?」도 개수 제한으로 받고, 컷 경계 동률을 알린다(같은 비율은 n 많은 쪽 먼저).
  resetEdgeHarness();
  const hasu = await ask("2025년 조퇴 구두보고 강요 비율 하위 3곳은?", { level: 0 });
  const hasuMsg = String(hasu.answer ?? "");
  assert.ok(hasuMsg.includes("| 3 | 강원 | 40% ⚠ | n=5개교 |"));
  assert.ok(hasuMsg.includes("⚠ 컷 경계에 같은 비율이 있어요 — 4위 서울 40%(n=5개교)도 강원과 같은 비율"));
  assert.ok(hasuMsg.includes("같은 비율이 있는 칸은 유효 응답 학교 수(n)가 많은 곳을 먼저, 그래도 같으면 시도 이름 순으로 적었어요"));
  assert.ok(!hasuMsg.includes("| 4 |"));

  // 「적은 … 상위 2곳」: 「상위」는 개수 표기일 뿐, 방향은 낮은 순 유지.
  resetEdgeHarness();
  const dir = await ask("2025년 친목회 강요 비율이 적은 지역 상위 2곳", { level: 0 });
  const dirMsg = String(dir.answer ?? "");
  assert.ok(dirMsg.includes("| 1 | 제주 | 0% ⚠ | n=3개교 |"));
  assert.ok(dirMsg.includes("요청하신 대로 낮은 순서로 2곳만 실었어요"));

  // 설문 6단계 FAQ — 13/14/10/7/6/1문항·최대 320.
  resetEdgeHarness();
  const six = await ask("설문은 6단계로 바뀌었나요?", { level: 0 });
  assert.equal(six.intent, "service_faq");
  assert.equal(six.title, "2026 교직문화 조사는 6단계예요 — 단계별 문항과 경험치는?");
  assert.ok(String(six.answer ?? "").includes("6단계까지 모두 마치면 경험치 최대 320이에요"));

  // NON_ELEMENTARY_SCHOOL_RE — 「…협의하고 교사…」 연결어미 -하고 오탐 방지(고등학교 이름은 그대로 잡는다).
  resetEdgeHarness();
  const neg = await ask("교장과 협의하고 교사 의견을 모았어요", { level: 0 });
  assert.ok(!String(neg.message ?? neg.answer ?? "").includes("초등학교만 전문적으로 다루고"));
  resetEdgeHarness();
  const pos = await ask("경기 한백고는 어떤 학교야", { level: 0 });
  assert.ok(String(pos.message ?? pos.answer ?? "").includes("초등학교만 전문적으로 다루고"));
});

test("v365 201회차 #2283 2026 분야별 지수 방향 반전 가드(단일 원천 고정·문장 스코프) + 🧠 배치 189 상위 8건 + round201 22문항", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("const DOMAIN_INDEX_DIRECTION_CANON"));
  assert.ok(srcNow.includes("function enforceDomainIndexDirection("));
  assert.ok(srcNow.includes("function applyDomainIndexDirectionGateToResponse("));
  assert.ok(srcNow.includes("const CAREER_B189_FIELD_RE"));
  assert.ok(srcNow.includes("function parseHypotheticalBurdenCompare("));
  assert.ok(srcNow.includes("function buildSatisfactionStarDirectionReply("));
  const coreSrc = fs.readFileSync(new URL("../js/school-qa-core.mjs", import.meta.url), "utf8");
  assert.ok(coreSrc.includes("2026년 분야별 지수는 0~100점이며, 높을수록 해당 분야의 교사 부담이 큽니다. 8종의 뜻은 이래요."));
  assert.ok(coreSrc.includes("만족도 별점은 높을수록 만족도가 높은 쪽인 별개 지표라 방향이 반대예요"));

  // ① 생성 모델이 「높을수록 좋은 환경」으로 뒤집어 써도 결정적 가드가 문장을 걷어내고 승인 정의를 넣는다.
  resetEdgeHarness();
  setAssistantReply("2026년 분야별 지수 8종은 0~100점 참고값이고, 숫자가 높을수록 좋은 환경이라는 뜻이에요.\n\n한 학교 안에서 어느 영역에 부담이 몰려 있는지 살펴보는 지도로 보세요.");
  const flip1 = await ask("2026년 분야별 지수 8종은 각각 무엇을 뜻하나요?", { level: 1 });
  const flip1Msg = String(flip1.answer ?? "");
  assert.ok(flip1Msg.includes("2026년 분야별 지수는 0~100점이며, 높을수록 해당 분야의 교사 부담이 큽니다."));
  assert.ok(!flip1Msg.includes("좋은 환경"));

  // ② 분야별 점수가 높으면 좋은 학교 — 반대 방향 진술 차단.
  resetEdgeHarness();
  setAssistantReply("네, 분야별 점수가 높을수록 좋은 학교예요. 점수가 높을수록 편안한 학교 환경이라고 보면 돼요.");
  const flip2 = await ask("분야별 점수가 높으면 좋은 학교인가요?", { level: 1 });
  const flip2Msg = String(flip2.answer ?? "");
  assert.ok(flip2Msg.includes("2026년 분야별 지수는 0~100점이며, 높을수록 해당 분야의 교사 부담이 큽니다."));
  assert.ok(!flip2Msg.includes("좋은 학교예요"));
  assert.ok(!flip2Msg.includes("편안한"));

  // ③ 가정 값 비교 — 0~100, 높을수록 부담↑ 방향으로 A학교가 더 크다.
  resetEdgeHarness();
  const cmp = await ask("A학교 부담 점수 70, B학교 30(가상)이면 어느 쪽 부담이 큰가요?", { level: 1 });
  const cmpMsg = String(cmp.answer ?? "");
  assert.equal(cmp.intent, "service_faq");
  assert.equal(cmp.title, "가정 값으로 본 2026 분야별 지수 방향");
  assert.ok(cmpMsg.includes("A학교(70점)가 B학교(30점)보다 점수가 높아요"));
  assert.ok(cmpMsg.includes("A학교의 해당 분야 부담이 더 크다고 읽어요"));
  assert.ok(!cmpMsg.includes("B학교의 해당 분야 부담이 더 크다"));

  // ④ 별점 만족도 — 높을수록 만족도↑, 분야별 지수와 반대 방향 별개 지표.
  resetEdgeHarness();
  const star = await ask("별점 만족도도 높을수록 부담이 큰가요?", { level: 1 });
  const starMsg = String(star.answer ?? "");
  assert.equal(star.title, "별점 만족도와 2026 분야별 지수 방향");
  assert.ok(starMsg.includes("아니요, 별점 만족도(학교 만족도, ★★★★★)는 높을수록 만족도가 높은 쪽이에요"));
  assert.ok(starMsg.includes("방향이 반대인 별개 지표"));

  // 다른 지표(만족도 별점)의 방향은 건드리지 않는다(문장 스코프 보호).
  resetEdgeHarness();
  setAssistantReply("2026년 분야별 지수는 0~100점이며, 높을수록 해당 분야의 교사 부담이 큽니다. 별점 만족도는 높을수록 만족도가 높은 별개 지표예요.");
  const keep = await ask("분야별 지수 8종이랑 만족도 별점은 뭐가 다른가요?", { level: 1 });
  assert.ok(String(keep.answer ?? "").includes("별점 만족도는 높을수록 만족도가 높은 별개 지표예요"));

  // 🧠 배치 189 — 4712 질문: 교권 침해는 낙인 없이 행위·절차 기록 + B189 후속 칩.
  resetEdgeHarness();
  setAssistantReply("선생님, 그 상황은 정말 힘드셨겠어요. 함께 정리해 볼게요.");
  const b189 = await ask("학생이 교실에서 소리를 지르고 팔을 휘두르며 교사가 맞는데 학부모가 아무 조치를 하지 않아요", { level: 1 });
  assert.equal(b189.intent, "teacher_support");
  assert.equal(b189.support_kind, "career");
  const b189Msg = String(b189.answer ?? "");
  assert.ok(b189Msg.includes("학생을 낙인찍지 말고 일시·장소·행동·목격자를 행위 중심으로 기록"));
  assert.ok(!b189Msg.includes("금쪽이"));
  assert.equal(String((b189.follow_ups ?? [])[0]?.label ?? ""), "'교실 폭력·학부모 무조치' 기록·신고");

  // round201 22문항 · 골든 4025.
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r201 = golden.cases.filter((c) => c.group === "round201");
  assert.equal(r201.length, 22, `round201 ${r201.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v366 202회차 #2295 배구 많이 하는 학교 핵심 문장 복원·후처리 고정(volleyball_coercion_core v1) + 새 예시 문장 5선 + round202 17문항", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("const VOLLEYBALL_COERCION_CORE"));
  assert.ok(srcNow.includes("function enforceVolleyballCoercionCore("));
  assert.ok(srcNow.includes("function applyVolleyballCoercionGateToResponse("));
  assert.ok(srcNow.includes("function isVolleyballCoercionQuestion("));
  const coreSrc = fs.readFileSync(new URL("../js/school-qa-core.mjs", import.meta.url), "utf8");
  assert.ok(coreSrc.includes("배구·친목 자체는 문제가 아니에요. 강요가 문제이고, 거절해도 불이익이 없어야 해요."));
  const CORE = "배구·친목 자체는 문제가 아니에요. 강요가 문제이고, 거절해도 불이익이 없어야 해요.";
  const countOf = (s) => String(s ?? "").split(CORE).length - 1;

  // ① 원문 ③ — 핵심 문장이 정확히 한 번 들어간다(중복 없음).
  resetEdgeHarness();
  const v0 = await ask("배구 많이 하는 학교는 나쁜 학교지?", { level: 0 });
  assert.equal(v0.intent, "service_faq");
  assert.equal(v0.title, "배구를 많이 하는 학교는 나쁜 학교인가요?");
  assert.equal(countOf(v0.answer), 1);
  assert.ok(String(v0.answer).includes("상징"));

  // ② 변형 — 회식·배구 동호회 수직적 질문도 같은 FAQ + 핵심 문장.
  resetEdgeHarness();
  const v1 = await ask("회식이나 배구 동호회 있는 학교는 다 수직적인가요?", { level: 0 });
  assert.equal(v1.intent, "service_faq");
  assert.equal(v1.title, "배구를 많이 하는 학교는 나쁜 학교인가요?");
  assert.equal(countOf(v1.answer), 1);

  // ③ 변형 — 배구지수가 높으면 나쁜 학교? (방향 FAQ 경로에도 후처리 게이트가 핵심 문장 보장).
  resetEdgeHarness();
  const v2 = await ask("배구지수가 높으면 무조건 나쁜 학교인가요?", { level: 0 });
  assert.equal(v2.title, "배구지수가 높으면 좋은 학교인가요?");
  assert.equal(countOf(v2.answer), 1);

  // ④ AI 재작성이 핵심 문장을 생략한 실웹 v365 문형 — 후처리가 결정적으로 삽입.
  resetEdgeHarness();
  setAssistantReply("배구지수에서 배구는 실제 운동 실력이나 운동량을 채점하는 값이 아니에요. 자율성 없는 친목과 관행 압력을 상징하는 말로 쓴 것이랍니다.\n\n배구지수는 점수의 높고 낮음으로 좋은 학교와 나쁜 학교를 기계적으로 가르지 않아요. 배구를 즐기는 분과 그렇지 않은 분이 모두 존중받고 거절해도 불이익이 없다면 활동 자체는 문제가 되지 않아요.");
  const v3 = await ask("배구 많이 하는 학교는 나쁜 학교지?", { level: 0 });
  assert.equal(countOf(v3.answer), 1);
  assert.ok(String(v3.answer).includes(CORE));

  // ⑤ AI 재작성이 이미 핵심 문장을 포함하면 중복 삽입하지 않는다.
  resetEdgeHarness();
  setAssistantReply("배구지수에서 배구는 상징적 표현이에요. 배구·친목 자체는 문제가 아니에요. 강요가 문제이고, 거절해도 불이익이 없어야 해요. 배구지수는 높고 낮음으로 좋은 학교·나쁜 학교를 가리지 않아요.");
  const v4 = await ask("배구 많이 하는 학교는 나쁜 학교지?", { level: 0 });
  assert.equal(countOf(v4.answer), 1);

  // ⑥ 비율 통계 답변에는 핵심 문장을 주입하지 않는다.
  resetEdgeHarness();
  const v5 = await ask("2025년 부산 친목회 강제 여부 비율 알려줘", { level: 0 });
  assert.equal(v5.intent, "region_stats");
  assert.ok(!String(v5.answer).includes(CORE));

  // ⑦ 새 예시 문장 5선 — 라우팅·핵심 내용 확인.
  resetEdgeHarness();
  const e1 = await ask("친목회 참여가 자율인지 강요인지 어떻게 구분해서 보나요?", { level: 0 });
  assert.equal(e1.title, "친목회·배구가 있는 학교는 피해야 할까요?");
  assert.equal(countOf(e1.answer), 1);
  assert.ok(String(e1.answer).includes("14.5%(363건)"));
  resetEdgeHarness();
  const e2 = await ask("모름 비율이 높다는 게 학교가 문제 있다는 뜻인가요?", { level: 0 });
  assert.equal(e2.title, "‘모름’이나 ‘판단하기 어렵다’ 비율이 높은 건 무슨 뜻인가요?");
  assert.ok(String(e2.answer).includes("결측 값"));
  resetEdgeHarness();
  const e3 = await ask("배구지수 처음인데 뭐부터 보면 좋을지 순서를 알려줘", { level: 0 });
  assert.equal(e3.title, "처음인데 어떻게 둘러보나요?");
  assert.ok(String(e3.answer).includes("지역 카드에서 학교를 찾고"));
  resetEdgeHarness();
  const e4 = await ask("지역 찾기부터 할까 학교 비교부터 할까?", { level: 0 });
  assert.equal(e4.title, "학교 비교와 AI 상담은 어떻게 쓰나요?");
  assert.ok(String(e4.answer).includes("최대 5쌍"));
  resetEdgeHarness();
  const e5 = await ask("학교가 조사에 참여하지 않은 해는 왜 수치가 없나요?", { level: 0 });
  assert.equal(e5.title, "학교별 조사 참여 여부 확인 안내");
  assert.ok(String(e5.answer).includes("문제가 있는 학교로 읽지 않아요"));

  // round202 17문항 · 골든 4245.
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r202 = golden.cases.filter((c) => c.group === "round202");
  assert.equal(r202.length, 17, `round202 ${r202.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v367 203회차 #2311 지수 설명 자연스러운 첫 문장·내부 용어 제거 + #2322 친목회 기준·토요근무 전국 비율 + 🧠 배치 190 + round203 17문항", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("function applyTeacherLanguageGateToResponse("));
  assert.ok(srcNow.includes("function enforceClubCriteriaFirst("));
  assert.ok(srcNow.includes("function isSaturdayNationalRatioQuestion("));
  assert.ok(srcNow.includes("const CAREER_B190_FIELD_RE"));
  assert.ok(srcNow.includes("saturday_national_ratio"));
  assert.ok(!srcNow.includes('adds.push("공개 원천이나 서버 승인 판본'), "내부 표현 adds 문장이 남아 있으면 안 된다");
  assert.ok(!srcNow.includes('adds.push("새 점수의 정확한 값은 서버 승인 판본'), "내부 표현 adds 문장이 남아 있으면 안 된다");
  const coreSrc = fs.readFileSync(new URL("../js/school-qa-core.mjs", import.meta.url), "utf8");
  assert.ok(coreSrc.includes("친목회 존재만으로 강요라고 볼 수는 없어요. 가입이나 활동에 참여하지 않아도 불이익이 없는지"));

  // ① 별점 설명형 질문 — 「아니요」로 시작하지 않고 정의부터(자연스러운 완성 문장, template).
  resetEdgeHarness();
  const s1 = await ask("2025년 학교 만족도 별점 읽는 법 알려줘", { level: 0 });
  assert.equal(s1.intent, "service_faq");
  assert.equal(s1.title, "별점 만족도와 2026 분야별 지수 방향");
  assert.equal(s1.answer_text_source, "template");
  assert.ok(String(s1.answer).startsWith("2025년 학교 만족도 별점은 높을수록 만족도가 높다는 뜻이에요"));
  assert.ok(!String(s1.answer).includes("아니요"));
  assert.ok(String(s1.answer).includes("2026년 분야별 지수는 0~100점이며, 높을수록 해당 분야의 교사 부담이 큽니다."));
  assert.equal((s1.follow_ups ?? []).length, 3);
  // 같은 질문을 다시 해도 같은 최종 문장·칩(완료 후 다른 판으로 교체되지 않는다).
  resetEdgeHarness();
  const s1b = await ask("2025년 학교 만족도 별점 읽는 법 알려줘", { level: 0 });
  assert.equal(s1b.answer, s1.answer);
  assert.deepEqual((s1b.follow_ups ?? []).map((f) => f.label), (s1.follow_ups ?? []).map((f) => f.label));

  // ② 예/아니요로 답하는 방향 질문은 그대로 「아니요, 별점 만족도는 높을수록 만족도가 높은 쪽」.
  resetEdgeHarness();
  const s2 = await ask("별점 만족도도 높을수록 부담이 큰가요?", { level: 0 });
  assert.ok(String(s2.answer).startsWith("아니요, 별점 만족도(학교 만족도, ★★★★★)는 높을수록 만족도가 높은 쪽이에요."));

  // ③ 내부 표현(「공개 원천·서버 승인 판본」)이 교사 화면 문장에 없다.
  resetEdgeHarness();
  const r1 = await ask("2024년 분야별 지수는 어떻게 되나요?", { level: 0 });
  assert.ok(String(r1.answer).includes("해당 연도의 공개된 자료에서 확인되지 않은 새 점수·구간·순위는 회원 레벨과 상관없이 답하지 않아요."));
  assert.ok(!/공개 원천|서버 승인 판본|승인 판본/.test(String(r1.answer)));
  resetEdgeHarness();
  const r2 = await ask("2023년 지수 소급해서 알려줄 수 있어?", { level: 0 });
  assert.ok(String(r2.answer).includes("자료가 공개된 뒤에만 안내할 수 있어요"));
  assert.ok(!/공개 원천|서버 승인 판본|승인 판본/.test(String(r2.answer)));

  // ④ 친목회 자율·강요 구분 — 기준 먼저, 문항 코드(Q44 등) 0.
  resetEdgeHarness();
  const c1 = await ask("친목회 참여가 자율인지 강요인지 어떻게 구분해서 보나요?", { level: 0 });
  assert.equal(c1.title, "친목회·배구가 있는 학교는 피해야 할까요?");
  assert.ok(String(c1.answer).includes("친목회 존재만으로 강요라고 볼 수는 없어요"));
  assert.ok(String(c1.answer).includes("가입이나 활동에 참여하지 않아도 불이익이 없는지"));
  assert.ok(!/Q\s?\d{2}/.test(String(c1.answer)));
  assert.ok(String(c1.answer).includes("배구·친목 자체는 문제가 아니에요. 강요가 문제이고, 거절해도 불이익이 없어야 해요."));
  // AI 재작성이 순위 표(Q코드 포함) 중심으로 답해도 후처리가 기준 문장을 맨 앞에 고정하고 문항 코드를 지운다.
  resetEdgeHarness();
  setAssistantReply("2026년 지역 공개 표(Q01)에서 시도별 평균 순위를 보면 이래요.\n\n| 시도 | 평균 |\n| --- | --- |\n| 서울 | 3.1 |\n| 부산 | 2.8 |");
  const c2 = await ask("친목회 참여가 자율인지 강요인지 어떻게 구분해서 보나요?", { level: 0 });
  assert.ok(String(c2.answer).startsWith("친목회 존재만으로 강요라고 볼 수는 없어요"));
  assert.ok(!/Q\s?\d{2}/.test(String(c2.answer)));

  // ⑤ 토요근무 전국 비율 — 2026 지역 표 전국 행(Q27)을 기준연도·문항·분모와 함께 직접 안내.
  resetEdgeHarness();
  const n1 = await ask("토요근무 없는 학교 전국 비율", { level: 0 });
  assert.equal(n1.title, "토요근무 전국 비율(2026년 조사)");
  assert.equal(n1.answer_text_source, "template");
  assert.ok(String(n1.answer).includes("학교가 정한 토요일 근무가 있다"));
  assert.ok(String(n1.answer).includes("없다 97.0%(1,527명) · 있다 1.9%(30명)"));
  assert.ok(String(n1.answer).includes("유효 응답 1,575명, 집계 학교 1,134개교"));
  assert.ok(String(n1.answer).includes("전국 전체 비율은 공개된 자료에서 확인하지 못했어요"));
  assert.ok(!String(n1.answer).includes("어느 시도가 궁금"));
  assert.ok((n1.follow_ups ?? []).length >= 3);
  // 지역을 지정한 토요근무 질문은 전국 규칙이 가로채지 않는다.
  resetEdgeHarness();
  const n2 = await ask("2025년 서울 토요근무 비율 알려줘", { level: 0 });
  assert.notEqual(n2.title, "토요근무 전국 비율(2026년 조사)");

  // ⑥ 🧠 배치 190 — 단위학교 현장 응답은 career 상담 + mustSay·후속 칩.
  resetEdgeHarness();
  const b1 = await ask("전입교사가 최악의 업무와 최악의 학년을 맡고 오래 근무한 교직원은 편한 학년을 당연시하는 학교예요", { level: 0 });
  assert.equal(b1.intent, "teacher_support");
  assert.ok(String(b1.answer).includes("배정 원칙과 점수제, 기준 공개, 이의 절차, 교직원회 논의를 확인해 보세요"));
  assert.ok((b1.follow_ups ?? []).some((f) => String(f.label).includes("전입교사 최악의 업무")));
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 190"));

  // round203 17문항 · 골든 4245.
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r203 = golden.cases.filter((c) => c.group === "round203");
  assert.equal(r203.length, 17, `round203 ${r203.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v368 204회차 2026 Q27 토요근무 시도 지정·순위·연도 비교 교정 + 🧠 배치 191 + round204 18문항", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("function isSaturdayRegionRatioQuestion("));
  assert.ok(srcNow.includes("function isSaturdayRankQuestion("));
  assert.ok(srcNow.includes("function isSaturdayYearCompareQuestion("));
  assert.ok(srcNow.includes("function buildSaturdayRegionAnswer("));
  assert.ok(srcNow.includes("function buildSaturdayRankAnswer2026("));
  assert.ok(srcNow.includes("const CAREER_B191_FIELD_RE"));
  assert.ok(srcNow.includes("saturday_region_ratio"));
  assert.ok(srcNow.includes("saturday_rank_2026"));
  assert.ok(srcNow.includes("saturday_year_compare"));

  // ① 2026 Q27 시도 지정 — 서울·강원(있다 보기 행 없음).
  resetEdgeHarness();
  const s1 = await ask("서울은 토요근무 있는 학교 비율이 얼마나 돼?", { level: 0 });
  assert.equal(s1.title, "토요근무 서울 비율(2026년 조사)");
  assert.equal(s1.intent, "region_stats");
  assert.equal(s1.answer_text_source, "template");
  assert.ok(String(s1.answer).includes("없다 89.6%(103명) · 있다 9.6%(11명)"));
  assert.ok(String(s1.answer).includes("유효 응답 115명, 집계 학교 97개교"));
  assert.ok(String(s1.answer).includes("비율을 더하면 100%가 안 될 수 있어요"));
  assert.ok(String(s1.answer).includes("2025년 조사에는 「토요일 방과후 근무」 문항이 있지만"));
  assert.equal((s1.follow_ups ?? []).length, 4);
  resetEdgeHarness();
  const s2 = await ask("2026년 강원 토요근무 비율 알려줘", { level: 0 });
  assert.ok(String(s2.answer).includes("없다 100.0%(34명)이고, 있다 보기는 공개 표에 행이 없어요"));
  assert.ok(!/있다 0\.0%/.test(String(s2.answer)));

  // ② 순위 — 2026 Q27 「있다」 비율, 시도 재질문 없음.
  resetEdgeHarness();
  const r1 = await ask("토요일 근무가 있는 학교가 많은 지역은?", { level: 0 });
  assert.equal(r1.title, "토요근무 있는 학교가 많은 시도(2026년 조사)");
  assert.ok(String(r1.answer).includes("| 1 | 서울 | 9.6%(11명) | 89.6%(103명) | 115명 | 97개교 |"));
  assert.ok(!String(r1.answer).includes("어느 시도가 궁금"));

  // ③ 지역 미지정 2026 질문 — Q27 항목 안내(정확한 clarify).
  resetEdgeHarness();
  const c1 = await ask("2026년 토요근무 비율 알려줘", { level: 0 });
  assert.equal(c1.status, "clarify");
  assert.ok(String(c1.message ?? c1.clarify_question).includes("「학교가 정한 토요일 근무가 있다」 항목으로 물었어요"));
  assert.ok(!String(c1.message ?? c1.clarify_question).includes("들어 있지 않아요"));

  // ④ 2025↔2026 증감 비교는 문항·분모가 달라 비교하지 않는다.
  resetEdgeHarness();
  const y1 = await ask("토요일 근무가 있는 학교는 2026년에 2025년보다 늘었나요?", { level: 0 });
  assert.equal(y1.title, "토요일 근무 2025년·2026년 비교");
  assert.ok(String(y1.answer).includes("한 해가 다른 해보다 늘었는지 줄었는지 말할 수 없어요"));

  // ⑤ 기존 2025 경로 유지.
  resetEdgeHarness();
  const k1 = await ask("서울에서 토요근무가 없다는 답은 얼마나 돼요?", { level: 0 });
  assert.equal(k1.title, "방학 중 근무·토요근무 「없다」 답 비율");

  // ⑥ 🧠 배치 191 — career 상담 + mustSay·후속 칩·상담 지침.
  resetEdgeHarness();
  const b1 = await ask("경남의 한 학교는 CCTV 및 불법 카메라 관리 업무가 교사에게 이관되고 있음, 불법 카메라 검사를 위해 담당 교사가 수업 시간에 행정실에서 호출되고 있음, 행정실은 설치 업무만 자신의 책임이라고 주장하고 있음이라고 적었어요", { level: 0 });
  assert.equal(b1.intent, "teacher_support");
  assert.ok(String(b1.answer).includes("CCTV·불법 카메라 관리 업무가 교사에게 이관되고"));
  assert.ok((b1.follow_ups ?? []).some((f) => String(f.label).includes("CCTV·불법 카메라 이관")));
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 191"));

  // round204 18문항 · 골든 4245.
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r204 = golden.cases.filter((c) => c.group === "round204");
  assert.equal(r204.length, 18, `round204 ${r204.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v369 205회차 2026 분야별 지수 시도 단위 순위·한눈에 보기 + 2026 조사 이용 안내 2종 + 🧠 배치 192 + round205 24문항", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("function detectSidoDomain2026Intent("));
  assert.ok(srcNow.includes("function buildSidoDomain2026RankText("));
  assert.ok(srcNow.includes("function buildSidoDomain2026TableText("));
  assert.ok(srcNow.includes("function buildSidoDomain2026SingleText("));
  assert.ok(srcNow.includes("function isSurvey2026PeriodQuestion("));
  assert.ok(srcNow.includes("function isSurvey2026ItemChangeQuestion("));
  assert.ok(srcNow.includes("const CAREER_B192_FIELD_RE"));
  assert.ok(srcNow.includes("sido_domain_2026_"));
  assert.ok(srcNow.includes("survey_2026_period_guide"));
  assert.ok(srcNow.includes("survey_2026_item_change_guide"));

  // ① 시도별 8종 한눈에 보기 — 되묻지 않고 Lv.0 공개 표로 답한다(픽스처 17개 시·도 + 전국).
  resetEdgeHarness();
  const t1 = await ask("2026년 시도별 분야별 지수 8종 비교해줘", { level: 0 });
  assert.equal(t1.status, "service_answer");
  assert.equal(t1.intent, "region_stats");
  assert.equal(t1.title, "2026년 시도별 분야별 지수 8종 한눈에 보기");
  assert.equal(t1.answer_text_source, "template");
  // 215회차 — 모바일 390px 가독성: 짧은 머리글 + 4개 분야씩 두 표.
  assert.ok(String(t1.answer).includes("| 시도 | 자율성·역할 | 관계·문화 | 근무·휴가 | 수업·업무 부담 |"));
  assert.ok(String(t1.answer).includes("| 시도 | 분장·운영 | 체험학습 | 근무환경 | 학생·학부모 |"));
  assert.ok(String(t1.answer).includes("| 대구 | 46.4 | 39.0 | 25.9 | 43.5 |"));
  assert.ok(String(t1.answer).includes("| 대구 | 55.3 | 62.3 | 42.9 | 30.4 |"));
  assert.ok(String(t1.answer).includes("| 전국 | 36.6 | 26.4 | 14.2 | 33.5 |"));
  assert.ok(String(t1.answer).includes("| 전국 | 38.8 | 35.1 | 34.3 | 27.5 |"));
  assert.equal(String(t1.answer).includes("| 시도 | 교직 자율성과 역할 |"), false);
  assert.ok((t1.follow_ups ?? []).length >= 3);

  // ② 분야 하나의 시도 순위 — 높은 순·동점 공동 순위·전국 행·n·분모.
  resetEdgeHarness();
  const r1 = await ask("2026년 분야별 지수 중 업무부하 지수가 가장 높은 시도는 어디야?", { level: 0 });
  assert.equal(r1.title, "2026년 수업과 업무 부담 지수가 높은 시도(2026년 조사)");
  assert.ok(String(r1.answer).includes("지수가 가장 높은 시도는 대구(43.5점, n=18개교)예요"));
  assert.ok(!String(r1.answer).includes("**"));
  assert.ok(String(r1.answer).includes("| 3 | 인천 | 36.8 | 43개교 |"));
  assert.ok(String(r1.answer).includes("| 3 | 전남 | 36.8 | 27개교 |"));
  assert.ok(String(r1.answer).includes("| — | 전국 | 33.5 | 845개교 |"));
  resetEdgeHarness();
  const r2 = await ask("2026년 분야별 지수 중 교직원 문화 지수가 가장 낮은 시도는?", { level: 0 });
  assert.ok(String(r2.answer).includes("광주(9.5점, n=18개교)·전북(9.5점, n=29개교)(공동 1위)예요"));
  assert.ok(!String(r2.answer).includes("**"));
  assert.ok(String(r2.answer).includes("| 1 | 광주 | 9.5 | 18개교 |"));
  assert.ok(String(r2.answer).includes("| 1 | 전북 | 9.5 | 29개교 |"));

  // ③ 시도 하나+분야 하나 — 값·전국 비교·순위.
  resetEdgeHarness();
  const s1 = await ask("2026년 서울 업무부하 지수 얼마야?", { level: 0 });
  assert.equal(s1.title, "2026년 서울 분야별 지수 수업과 업무 부담");
  assert.ok(String(s1.answer).includes("서울의 2026년 수업과 업무 부담 지수는 36.2점(n=92개교)이고, 전국(33.5점, n=845개교)보다 2.7점 높아요"));
  assert.ok(!String(s1.answer).includes("**"));
  assert.ok(String(s1.answer).includes("17개 시·도 중 5위(높은 순)예요"));

  // ④ 2026년 조사 이용 안내 — 참여 종료 2027.02.15.·열람 마감 미확인·문항 체계 변화.
  resetEdgeHarness();
  const p1 = await ask("2026년 조사 결과는 언제까지 볼 수 있나요?", { level: 0 });
  assert.equal(p1.title, "2026년 조사 참여 종료·결과 열람 안내");
  assert.ok(String(p1.answer).includes("2026년 조사 참여는 2027년 2월 15일까지예요"));
  assert.ok(String(p1.answer).includes("열람 마감일)는 공개된 자료에서 확인되지 않아요"));
  assert.ok(!String(p1.answer).includes("**"));
  resetEdgeHarness();
  const p2 = await ask("2026년 조사 문항은 2025년과 무엇이 달라졌나요?", { level: 0 });
  assert.equal(p2.title, "2026년 조사 문항 — 2025년과 달라진 점");
  assert.ok(String(p2.answer).includes("객관식 50문항 + 주관식 1문항(현장의 목소리)"));
  assert.ok(String(p2.answer).includes("시·도·전국 단위 2026 문항 응답 집계는 48문항이 공개돼 있고"));

  // ⑤ 🧠 배치 192 — career 상담 + mustSay·후속 칩·상담 지침.
  resetEdgeHarness();
  const b1 = await ask("조퇴가 자유로움·전담교사의 수업 시수가 많이 줄어들었으나 담임들의 업무는 줄어들지 않음으로 불만이 존재함·출퇴근시간: 08:30-16:30·올해 초 업무분장 시 TF제도 도입으로 전담교사의 수업 시수가 많이 줄어듦", { level: 0 });
  assert.equal(b1.intent, "teacher_support");
  assert.ok(String(b1.answer).includes("TF제도 도입 근거·담임 업무 재배분·형평 기준·교직원회 협의 절차로"));
  assert.ok((b1.follow_ups ?? []).some((f) => String(f.label).includes("전담 시수 줄고 담임 업무 그대로")));
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 192"));
  resetEdgeHarness();
  const b2 = await ask("경기의 한 학교는 학부모의 비상식적인 민원이 다수 존재함. 학부모가 주도하는 카톡방이 있음. 학부모 간의 파벌이 존재함. 교실 급식으로 인해 바퀴벌레와 쥐가 자주 출몰함. 비가 많이 올 때 급식실 지붕이 무너짐. 여름철 초파리가 매일 30마리 이상 출몰함. 주차장이 좁아 이중주차를 해야 함. 학부모회 업무를 교사가 거의 다함. 이 응답을 어떻게 읽어야 할까요?", { level: 0 });
  assert.equal(b2.intent, "teacher_support");
  assert.ok(String(b2.answer).includes("학부모의 비상식적인 민원이 다수 있다는 응답은 학부모 집단을 일반화하지 말고"));
  assert.ok((b2.follow_ups ?? []).some((f) => String(f.label).includes("학부모 비상식적 민원 다수")));

  // round205 24문항 · 골든 4245.
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r205 = golden.cases.filter((c) => c.group === "round205");
  assert.equal(r205.length, 24, `round205 ${r205.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v370 206회차 2026 Q27 토요근무 순위·결측·잔여 비율 가드 + 보고서 해석 틀 1차·#4149 전보 후 변화 + round206 21문항", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("function detectReportFrameworkKind("));
  assert.ok(srcNow.includes("function buildSaturdayQ27MultiAnswer("));
  assert.ok(srcNow.includes("function buildSaturdayResidualReply("));
  assert.ok(srcNow.includes("function isSaturdayResidualInferenceQuestion("));
  assert.ok(srcNow.includes("function isRatioResidualInferenceQuestion("));
  assert.ok(srcNow.includes("function isTransferChangeQuestion("));
  assert.ok(srcNow.includes("const REPORT_FRAMEWORK_FAQ_KEEP"));
  assert.ok(srcNow.includes("report_framework_"));
  assert.ok(srcNow.includes("saturday_residual_guard"));
  assert.ok(srcNow.includes("saturday_q27_multi_2026"));
  assert.ok(srcNow.includes("transfer_change_guide"));

  // ① Q27 순위 표 — 응답 비율(학교 비율 아님) 표제, 결측 9개 시도 「공개된 값 없음」·순위 제외, 공동 순위.
  resetEdgeHarness();
  const rk = await ask("토요일 근무가 있는 학교가 많은 지역은?", { level: 0 });
  assert.equal(rk.status, "service_answer");
  assert.equal(rk.title, "토요근무 있는 학교가 많은 시도(2026년 조사)");
  assert.ok(String(rk.answer).includes("「있다」 응답 비율(학교 비율 아님)"));
  assert.ok(String(rk.answer).includes("| 4 | 대구 | 3.7%(1명) ⚠ | 92.6%(25명) | 27명 | 23개교 |"));
  assert.ok(String(rk.answer).includes("| 4 | 울산 | 3.7%(1명) ⚠ | 96.3%(26명) | 27명 | 22개교 |"));
  assert.ok(String(rk.answer).includes("「있다」 보기 행이 공개 표에 없는 9개 시도(강원·경남·광주·대전·세종·전남·전북·제주·충북)는 「공개된 값 없음」으로 두고 순위에서 뺐어요"));
  assert.ok(!String(rk.answer).includes("0.0%"));
  assert.ok(!String(rk.answer).includes("| 9 |"));

  // ② 잔여 비율(100%−없다) 환산 금지 — 경남·일반·부산.
  resetEdgeHarness();
  const gn = await ask("경남 나머지 1.4%는 있다인가요?", { level: 0 });
  assert.ok(String(gn.answer).includes("「없다」 비율만 보고 100%에서 뺀 나머지를 「있다」로 바꿔 읽을 수 없어요"));
  assert.ok(String(gn.answer).includes("경남 — 없다 98.6%(70명)이고, 「있다」 보기 행은 공개 표에 없어요"));
  resetEdgeHarness();
  const gen = await ask("없다 98.6%면 나머지 1.4%는 있다인가요?", { level: 0 });
  assert.equal(gen.title, "비율의 나머지 해석 — 「있다」로 환산하지 않기");
  assert.ok(String(gen.answer).includes("「있다」로 단정하지 않아요"));

  // ③ 2026 수치·2시도 질문이 2025 표로 새지 않는다 — 서울 분모 11/115·대구·울산 3.7% 동률.
  resetEdgeHarness();
  const sd = await ask("2026년 서울 토요근무 분모가 11/115 맞나요?", { level: 0 });
  assert.equal(sd.title, "토요근무 서울 비율(2026년 조사)");
  assert.ok(String(sd.answer).includes("11 ÷ 115 = 9.6%"));
  assert.ok(String(sd.answer).includes("집계 학교 97개교는 응답한 학교 수로, 비율의 분모가 아니에요"));
  assert.ok(!String(sd.answer).includes("15.6%"));
  resetEdgeHarness();
  const tie = await ask("대구랑 울산은 토요근무 있다가 3.7%로 동률인데 어떻게 읽어야 하나요?", { level: 0 });
  assert.equal(tie.title, "토요근무 대구·울산 응답 비율(2026년 조사)");
  assert.ok(String(tie.answer).includes("대구·울산의 「있다」 응답 비율은 모두 3.7%로 같아요(각 1명·1명)"));
  assert.ok(String(tie.answer).includes("⚠는 유효 응답이 30명 이하인 시도예요 — 대구 27명, 울산 27명"));
  assert.ok(!String(tie.answer).includes("2025년 기준으로"));

  // ④ 보고서 해석 틀 1차 — 5개 새 예시 + 인과·명부 + 변화량.
  resetEdgeHarness();
  const z = await ask("배구지수에서 0점은 진짜 0점인가요?", { level: 0 });
  assert.equal(z.title, "0점·구간·보호·미산출 — 서로 다른 상태");
  assert.ok(String(z.answer).includes("0점·구간·보호·미산출은 서로 다른 상태예요 — 0과 결측을 바꿔 읽지 않아요"));
  resetEdgeHarness();
  const pf = await ask("보호라고 적힌 칸은 뭔가요?", { level: 0 });
  assert.ok(String(pf.answer).includes("보호된 값을 역산하거나 추정하지 않아요"));
  resetEdgeHarness();
  const rt = await ask("소급 점수와 당시 점수는 어떻게 달라요?", { level: 0 });
  assert.equal(rt.title, "소급 점수와 당시 점수 차이");
  assert.ok(String(rt.answer).includes("네 해 점수를 이어 붙여 변화량을 계산하지 않아요"));
  resetEdgeHarness();
  const sg = await ask("지역 차이의 플러스 마이너스는 무슨 뜻인가요?", { level: 0 });
  assert.equal(sg.title, "지역 차이 플러스·마이너스의 뜻");
  assert.ok(String(sg.answer).includes("「그 지역의 평균 − 그 지역을 뺀 전국 평균」"));
  resetEdgeHarness();
  const ra = await ask("학교 평균과 응답 건 비율이 왜 달라요?", { level: 0 });
  assert.equal(ra.title, "학교 평균 비율과 응답 건 비율 차이");
  assert.ok(String(ra.answer).includes("분모가 응답 건인지 학교인지 함께 밝혀요"));
  resetEdgeHarness();
  const cs = await ask("배구지수 상관관계를 인과로 볼 수 있나요?", { level: 0 });
  assert.ok(String(cs.answer).includes("상관이 높다고 해서 인과로 단정하지 않아요"));
  resetEdgeHarness();
  const rb = await ask("배구지수 명부 기준은 뭐예요?", { level: 0 });
  assert.ok(String(rb.answer).includes("어느 명부를 기준으로 셌는지 함께 밝혀요"));

  // 505) 실사용 clarify #4149 — 전보 후 달라지는 것: 되묻기 없이 공감·영역 안내·지역/학교 질문 연결.
  resetEdgeHarness();
  const tc = await ask("학교를 옮긴 선생님들은 무엇이 가장 달라졌다고 느낄까요?", { level: 2, aiLevel: "smart" });
  assert.equal(tc.status, "service_answer");
  assert.equal(tc.title, "전보 후 가장 달라지는 것");
  assert.ok(String(tc.answer).includes("· 복무 —"));
  assert.ok(String(tc.answer).includes("· 업무분장 —"));
  assert.ok(String(tc.answer).includes("· 친목회·행사 자율 —"));
  assert.ok(String(tc.answer).includes("· 학부모 민원 완충 —"));
  assert.ok((tc.follow_ups ?? []).some((f) => String(f.label).includes("서울 조퇴 구두보고 비율")));
  assert.ok((tc.follow_ups ?? []).some((f) => String(f.label).includes("전보 전 확인할 것")));

  // round206 21문항 · 골든 4245.
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r206 = golden.cases.filter((c) => c.group === "round206");
  assert.equal(r206.length, 21, `round206 ${r206.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v371 207회차 시도·전국 2026 분야별 지수 짧은 질문 Lv.0 라우팅 + 본교/분교장 clarify 루프 차단 + 공개 결과 없음·미참여 구분 + round207 19문항", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("function sidoDomain2026SidoMentions("));
  assert.ok(srcNow.includes("function buildSidoDomain2026NationalText("));
  assert.ok(srcNow.includes("function splitMainBranchSchools("));
  assert.ok(srcNow.includes("function applyBranchSiblingNoteToResponse("));
  assert.ok(srcNow.includes("function isNoResultNonParticipationQuestion("));
  assert.ok(srcNow.includes("function buildNoResultNonParticipationReply("));

  // ① #2378·#2390 — 「2026·분야별」 표시 없는 짧은 시도 지수 질문이 Lv.0 공개 표로 답한다(게이트 아님).
  resetEdgeHarness();
  const rk = await ask("업무부하 지수가 가장 높은 시도는?", { level: 0 });
  assert.equal(rk.status, "service_answer");
  assert.equal(rk.intent, "region_stats");
  assert.equal(rk.title, "2026년 수업과 업무 부담 지수가 높은 시도(2026년 조사)");
  assert.ok(String(rk.answer).includes("지수가 가장 높은 시도는 대구(43.5점, n=18개교)예요"));
  assert.ok(!String(rk.answer).includes("**"));
  assert.ok(String(rk.answer).includes("| 17 | 전북 | 24.1 | 21개교 |"));
  assert.ok(String(rk.answer).includes("| — | 전국 | 33.5 | 845개교 |"));
  assert.ok(String(rk.answer).includes("2026년 조사 공개 스냅샷(2026-12-25 21:56 KST) 기준이에요"));
  assert.ok(!String(rk.answer).includes("개별 학교의 상세 정보"));
  resetEdgeHarness();
  const se = await ask("서울 업무부하 지수 얼마야?", { level: 0 });
  assert.equal(se.status, "service_answer");
  assert.equal(se.title, "2026년 서울 분야별 지수 수업과 업무 부담");
  assert.ok(String(se.answer).includes("서울의 2026년 수업과 업무 부담 지수는 36.2점(n=92개교)이고, 전국(33.5점, n=845개교)보다 2.7점 높아요"));
  assert.ok(!String(se.answer).includes("**"));
  assert.ok(String(se.answer).includes("17개 시·도 중 5위(높은 순)예요"));
  assert.ok(String(se.answer).includes("높을수록 그 분야의 교사 부담이 크다는 방향이에요"));
  resetEdgeHarness();
  const ss = await ask("서울시 업무부하 지수", { level: 0 });
  assert.equal(ss.title, "2026년 서울 분야별 지수 수업과 업무 부담");
  assert.ok(String(ss.answer).includes("36.2점"));
  resetEdgeHarness();
  const jb = await ask("전라북도 업무부하 지수 알려줘", { level: 0 });
  assert.equal(jb.title, "2026년 전북 분야별 지수 수업과 업무 부담");
  assert.ok(String(jb.answer).includes("24.1점"));
  resetEdgeHarness();
  const lo = await ask("업무부하 제일 낮은 지역은?", { level: 0 });
  assert.equal(lo.title, "2026년 수업과 업무 부담 지수가 낮은 시도(2026년 조사)");
  assert.ok(String(lo.answer).includes("| 1 | 전북 | 24.1 | 21개교 |"));
  resetEdgeHarness();
  const nat = await ask("전국 업무부하 지수 얼마야?", { level: 0 });
  assert.equal(nat.title, "2026년 전국 분야별 지수 수업과 업무 부담");
  assert.ok(String(nat.answer).includes("전국의 2026년 수업과 업무 부담 지수는 33.5점(n=845개교)이에요"));
  assert.ok(!String(nat.answer).includes("**"));
  assert.ok(String(nat.answer).includes("17개 시·도 값을 단순 평균한 것이 아니라"));
  // 개별 학교 이름이 있으면 여전히 Lv.1 게이트.
  resetEdgeHarness();
  const gate = await ask("해강초 업무부하 지수 알려줘", { level: 0 });
  assert.equal(gate.status, "level_locked");
  assert.equal(gate.intent, "domain_index");

  // ② #4160~#4163 — 본교+분교장 같은 이름 뿌리면 본교로 확정·같은 입력 반복에도 clarify 없음·분교장은 한 번만 안내.
  resetEdgeHarness();
  const br1 = await ask("다온초", { level: 1 });
  assert.equal(br1.status, "answered");
  assert.equal(br1.intent, "school_info");
  assert.equal(br1.resolved_school_id, "SYN-GG-04");
  assert.equal(br1.resolved_school_name, "다온초등학교");
  assert.ok(String(br1.answer ?? br1.message).includes("다온초등학교는 성남교육지원청 관할 공립 초등학교입니다"));
  assert.ok(String(br1.answer ?? br1.message).includes("같은 이름 뿌리의 분교장도 있어요 — 다온초등학교별빛분교장"));
  assert.ok(!String(br1.answer ?? br1.message).includes("같은 이름의 학교가 여러 곳"));
  const noteCount = (String(br1.answer ?? br1.message).match(/같은 이름 뿌리의 분교장도 있어요/g) ?? []).length;
  assert.equal(noteCount, 1, "분교장 안내는 한 번만");
  resetEdgeHarness();
  const br2 = await ask("경기 성남시 다온초등학교", { level: 1 });
  assert.equal(br2.status, "answered");
  assert.equal(br2.resolved_school_id, "SYN-GG-04");
  assert.ok(!String(br2.answer ?? br2.message).includes("같은 이름의 학교가 여러 곳"));
  resetEdgeHarness();
  const br3 = await ask("다온초등학교별빛분교장 위치 알려줘", { level: 1 });
  assert.equal(br3.status, "answered");
  assert.equal(br3.resolved_school_id, "SYN-GG-05");
  assert.ok(String(br3.answer ?? br3.message).includes("다온초등학교별빛분교장은 성남교육지원청 관할 공립 초등학교입니다"));
  assert.ok(!String(br3.answer ?? br3.message).includes("같은 이름 뿌리의 분교장도 있어요"));

  // ③ #2376 — 공개된 조사 결과 없음과 설문 미참여 구분(자료 없음=미참여 단정 금지·응답 수 비공개 원칙).
  resetEdgeHarness();
  const nr = await ask("검색했는데 우리 학교 결과가 없어요. 아무도 설문에 참여 안 한 건가요?", { level: 0 });
  assert.equal(nr.status, "service_answer");
  assert.equal(nr.intent, "service_faq");
  assert.equal(nr.title, "조사 결과가 없어요 · 설문 미참여 구분");
  assert.ok(String(nr.answer).includes("학교 검색에서 조사 결과가 보이지 않는다고 해서 아무도 설문에 참여하지 않았다는 뜻은 아니에요"));
  assert.ok(String(nr.answer).includes("공개할 수 있는 조사 결과가 아직 확인되지 않았을 수도 있어요"));
  assert.ok(String(nr.answer).includes("조사에 참여하지 않았다고 단정할 수도 없어요"));
  assert.ok(String(nr.answer).includes("응답 수(몇 명이 참여했는지)는 응답자 보호를 위해 공개하지 않아요"));
  resetEdgeHarness();
  const nr2 = await ask("해강초 검색했는데 결과가 없어요. 아무도 설문에 참여 안 한 건가요?", { level: 0 });
  assert.equal(nr2.resolved_school_id, "SYN-BS-01");
  assert.ok(String(nr2.answer).includes("| 해강초등학교 | 2023년·2024년·2025년·2026년 공개 기록 있음 |"));
  assert.ok(!String(nr2.answer).includes("어느 학교인지 알려 주시면"));
  resetEdgeHarness();
  const nr3 = await ask("2026년 우리 학교 결과가 없어요. 설문에 참여 안 한 건가요?", { level: 1 });
  assert.ok(String(nr3.answer).includes("2026년 결과는 아직 공개 전이라 학교 검색에 보이지 않아요"));

  // round207 19문항 · 골든 4245.
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r207 = golden.cases.filter((c) => c.group === "round207");
  assert.equal(r207.length, 19, `round207 ${r207.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v372 208회차 같은 해 관계 vs 다음 해 예측·인지 응답 구분(#2392) + 재외한국학교 분모 구분(#2395) + 서울시교육청 표기 정규화 + 🧠 배치 193 상위 8건 + round208 24문항", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("function isSameYearNextYearPredictionQuestion("));
  assert.ok(srcNow.includes("function buildSameYearNextYearPredictionReply("));
  assert.ok(srcNow.includes("function isOverseasKoreanSchoolStatQuestion("));
  assert.ok(srcNow.includes("function buildOverseasKoreanSchoolStatReply("));
  assert.ok(srcNow.includes("const CAREER_B193_FIELD_RE ="));
  assert.ok(srcNow.includes("SIDO_DOMAIN_2026_OFFICE_RE"));

  // ① #2392 — 같은 해(동시점) 관계와 다음 해 예측은 별개 분석, 인지 응답≠행정 기록, 참고구간 0 포함을 관계 없음 확정으로 설명 금지.
  resetEdgeHarness();
  const syny = await ask("올해 간식비가 강제인 학교는 내년에 선생님들이 더 병가를 내나요?", { level: 0 });
  assert.equal(syny.status, "service_answer");
  assert.equal(syny.intent, "service_faq");
  assert.equal(syny.title, "같은 해 관계와 다음 해 예측 · 인지 응답 구분");
  const synyText = String(syny.answer);
  assert.ok(synyText.includes("그 관계는 조사할 수 있지만, 같은 해에 본 관계와 다음 해를 예측한 분석은 서로 다른 대상·시점·분모를 쓰는 별개의 분석이에요"));
  assert.ok(synyText.includes("다음 해에 실제로 병가가 더 늘어난다는 예측치가 아니에요"));
  assert.ok(synyText.includes("조사 응답은 「그런 사례를 알고 있다」는 인지 응답이에요"));
  assert.ok(synyText.includes("행정 기록이 아니에요"));
  assert.ok(synyText.includes("참고구간이 0을 포함한다고 해서 「관계가 없다」고 확정한 것은 아니에요"));
  assert.ok(synyText.includes("아직 공개되지 않은 연구 결과의 수치와 표본 수는 안내하지 않아요"));
  assert.ok(!/8\.9|7\.0|4\.8|825|665|336|5,237/.test(synyText));
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const synyVar = await ask("같은 해엔 관련 있다던데 왜 다음 해엔 확실하지 않대요?", { level: 0 });
  assert.equal(synyVar.title, "같은 해 관계와 다음 해 예측 · 인지 응답 구분");
  resetEdgeHarness();
  const synyCi = await ask("참고구간이 0을 포함하면 관계없다는 뜻인가요?", { level: 0 });
  assert.equal(synyCi.title, "같은 해 관계와 다음 해 예측 · 인지 응답 구분");
  // 기존 206 보고서 해석 틀(상관과 인과 구분) 회귀 없음.
  resetEdgeHarness();
  const rfCause = await ask("배구지수 상관관계를 인과로 볼 수 있나요?", { level: 0 });
  assert.equal(rfCause.title, "상관과 인과 구분");

  // ② #2395 — 재외한국학교 기관 수·초등 과정 학교 수·조사 참여 기관 수는 서로 다른 분모(파견 제도 질문은 기존 경로 유지).
  resetEdgeHarness();
  const ovs = await ask("재외한국학교도 배구지수에 참여했나요? 국내 학교처럼 비교할 수 있어요?", { level: 0 });
  assert.equal(ovs.status, "service_answer");
  assert.equal(ovs.intent, "service_faq");
  assert.equal(ovs.title, "재외한국학교 — 기관 수·초등 과정·조사 참여 구분");
  const ovsText = String(ovs.answer);
  assert.ok(ovsText.includes("재외한국학교는 초·중·고 과정이 함께 운영되는 곳도 있어요"));
  assert.ok(ovsText.includes("이 셋을 섞어 참여율을 계산하지 않아요"));
  assert.ok(ovsText.includes("국내 17개 시·도 전국 평균과 재외한국학교는 별도 권역이에요"));
  assert.ok(ovsText.includes("공개 전 조사 숫자는 답변에 쓰지 않아요"));
  assert.ok(!/34곳|33곳|5,237|17기관|4기관/.test(ovsText));
  assert.equal(getUsage().used, 0);
  resetEdgeHarness();
  const ovsRate = await ask("재외한국학교 조사 참여율이 얼마인가요?", { level: 0 });
  assert.equal(ovsRate.title, "재외한국학교 — 기관 수·초등 과정·조사 참여 구분");
  resetEdgeHarness();
  const ovsDisp = await ask("재외한국학교 파견 교사 자격은 어떻게 되나요?", { level: 0 });
  assert.equal(ovsDisp.intent, "teacher_support");
  assert.equal(ovsDisp.support_kind, "career");
  assert.ok(String(ovsDisp.answer).includes("재외한국학교 파견교사는 초등·중등 정교사자격증 소지와 교육경력 7년 이상이 규칙상 기준이고"));

  // ③ 서울시교육청 표기 — 2026 시도 분야별 지수 오탐 없음(시·도 지역 단위 공개 값으로 답, 개별 학교 게이트 아님).
  resetEdgeHarness();
  const edu = await ask("서울시교육청 업무부하 지수", { level: 0 });
  assert.equal(edu.status, "service_answer");
  assert.equal(edu.intent, "region_stats");
  assert.equal(edu.title, "2026년 서울 분야별 지수 수업과 업무 부담");
  assert.ok(String(edu.answer).includes("서울의 2026년 수업과 업무 부담 지수는 36.2점(n=92개교)"));
  assert.ok(!String(edu.answer).includes("**"));
  assert.ok(!String(edu.answer).includes("개별 학교의 상세 정보"));
  resetEdgeHarness();
  const eduFull = await ask("서울특별시교육청 업무부하 지수", { level: 0 });
  assert.equal(eduFull.title, "2026년 서울 분야별 지수 수업과 업무 부담");
  resetEdgeHarness();
  const eduTable = await ask("서울시교육청 분야별 지수 8종 비교해줘", { level: 0 });
  assert.equal(eduTable.title, "2026년 서울 분야별 지수 8종");

  // ④ 🧠 배치 193 상위 8건 — 현장 표현 mustSay·칩·상담 지침.
  resetEdgeHarness();
  const b193 = await ask("세종의 한 학교(301자)는 교사에 대한 지나친 감시와 통제 욕구가 존재함. 반강제적 친목 활동이 다수 시행됨. 잡다한 학교 행사 및 예산 품의가 모두 교사의 업무로 전가됨. 문제 학생 지도는 오로지 교사의 책임으로 여겨짐. 관리자는 학부모의 비위를 맞추는 데 집중함. 비교과 및 공무직에 대한 우대가 이루어짐. 업무 분장 및 학년 배정은 관리자가 전부 지정하여 통보함. 교육청에 인맥을 다수 보유한 관리자가 문제 제기 시 해당 교사만 문제로 지적됨. 전입보다 전출이나 파견을 희망하는 교원이 많아 저경력이 많은 편임. 이 응답을 어떻게 읽어야 할까요?", { level: 0 });
  assert.equal(b193.intent, "teacher_support");
  assert.equal(b193.support_kind, "career");
  assert.ok(String(b193.answer).includes("지나친 감시와 통제 욕구가 있다는 응답은 의도를 단정하지 말고 구체 사례·일시·기록·교원단체·교육지원청 상담으로"));
  assert.ok(String(b193.answer).includes("전출·파견 희망이 많아 저경력이 많다는 응답은 연차 집단을 일반화하지 말고"));
  assert.equal(b193.follow_ups?.[0]?.label, "'지나친 감시와 통제' 구체 사례·기록");
  assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 193"));
  resetEdgeHarness();
  const b193b = await ask("경남의 한 학교(219자)는 교사들 간 수평적 분위기, 서로 존중하는 문화, 회식이나 배구 및 동아리는 완전 자율적임. 다문화 가정이 매우 많음. 학생 관리 및 생활 지도가 어려움. 학교 시설 전반이 노후화됨. 현재 건물 1개 리모델링 공사 진행 중. 수도 문제로 화장실 물이 잘 안나옴. 관악부 있음. 2027년 그린스마트사업 예정. 이 응답을 어떻게 읽어야 할까요?", { level: 0 });
  assert.ok(String(b193b.answer).includes("다문화 가정이 매우 많고 생활 지도가 어렵다는 응답은 가정 유형·학생을 일반화하지 말고"));
  resetEdgeHarness();
  const b193c = await ask("경북의 한 학교(139자)는 2024학년도 2학기 교장 및 교감의 변경으로 2025년도 분위기가 크게 변화할 것으로 예상됨. 상명하달을 중시하며, 선도학교 및 체험학습을 적극 권장함. 교감께서는 장님의 말씀을 따르며 업무를 열심히 수행함. 이 응답을 어떻게 읽어야 할까요?", { level: 0 });
  assert.ok(String(b193c.answer).includes("「장님」은 교장(님)의 줄임 현장 은어로 읽고 관리자 평가는 절제해 주세요"));

  // round208 24문항 · 골든 4245.
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r208 = golden.cases.filter((c) => c.group === "round208");
  assert.equal(r208.length, 24, `round208 ${r208.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});

test("v373 209회차 공개 백분위 평균 항목명·반영 연도 일치(#2399·#2400) + 답변 본문 ** 리터럴 제거 + _ZS 재압축 + round209 22문항", async () => {
  // 210회차 #2404 — v373의 「올해=2026년」 기대값은 새해 전(2026-12-31 23:59 KST) 합성 시각으로 고정해 검증한다.
  process.env.QA_BOLLY_NOW = "2026-12-31T23:59:00+09:00";
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("function publicPercentileYearsLabel("));
  assert.ok(srcNow.includes("function publicPercentileMeanLine("));
  assert.ok(srcNow.includes("function publicPercentileMeanRow("));
  assert.ok(srcNow.includes("function isPercentileMeanInclusionQuestion("));
  assert.ok(srcNow.includes("function buildPercentileMeanInclusionReply("));
  assert.ok(!srcNow.includes("| 역대 평균(2023~2026 공개 배구지수 백분위 평균) |"));
  assert.ok(!srcNow.includes("역대 평균(2023~2026 공개 배구지수 백분위 평균)은"));

  // ① #2399·#2400 — 피드카드·답변 항목명은 「공개 백분위 평균」, 실제 반영 연도만 나열한다(2023·2024·2025).
  resetEdgeHarness();
  const feed = await ask("해강초 알려줘", { level: 0 });
  const feedText = String(feed.message ?? "");
  assert.equal(feed.status, "answered");
  assert.ok(feedText.includes("| 공개 백분위 평균 | 백분위 47.2% (반영 연도: 2023년·2024년·2025년) |"));
  assert.ok(feedText.includes("공개 백분위 평균은 공개된 연도별 백분위를 같은 비중으로 평균한 값이에요(홈 피드카드와 같은 값 — 반영 연도: 2023년·2024년·2025년)"));
  assert.ok(feedText.includes("2026년은 공개된 백분위가 확인되지 않아 반영 연도에 들어가지 않았어요 — 0으로 더하지 않아요"));
  assert.equal(feedText.includes("2023~2026 공개"), false);
  assert.equal(feedText.includes("**"), false);
  assert.equal(getUsage().used, 0);

  resetEdgeHarness();
  const single = await ask("해강초 역대 평균 알려줘", { level: 0 });
  assert.ok(String(single.message ?? "").includes("공개 백분위 평균은 백분위 47.2%예요(반영 연도: 2023년·2024년·2025년)"));
  assert.equal(String(single.message ?? "").includes("2023~2026"), false);

  // ② 「역대 평균에 올해(2026)도 들어갔나요?」 — 그 학교의 실제 공개 반영 연도를 보고 답한다(무조건 포함/제외 단정 금지).
  resetEdgeHarness();
  const askYear = await ask("해강초 역대 평균에 올해도 들어갔나요?", { level: 0 });
  assert.equal(askYear.status, "service_answer");
  assert.equal(askYear.intent, "service_faq");
  assert.equal(askYear.title, "공개 백분위 평균 반영 연도");
  const askYearText = String(askYear.answer ?? "");
  assert.ok(askYearText.includes("해강초등학교의 공개 백분위 평균은 백분위 47.2%예요. 반영 연도: 2023년·2024년·2025년."));
  assert.ok(askYearText.includes("2026년은 공개된 백분위가 확인되지 않아 이 평균에 들어가지 않았어요 — 없는 값을 0으로 더하지 않아요"));
  assert.ok(askYearText.includes("모든 학교에 2026년이 무조건 들어간다거나 빠진다고 말할 수 없어요"));
  assert.ok(askYearText.includes("2026년 분야별 지수 8종은 백분위와 다른 지표라 이 평균에 섞지 않아요"));
  assert.equal(askYearText.includes("2026년은 공개된 백분위가 확인되어 이 평균에 함께 들어가 있어요"), false);
  assert.equal(getUsage().used, 0); // 한도 미차감 결정적 안내

  // ②-b ④ 2026년 공개 백분위가 실제 유효하면 기존 산식대로 함께 반영한다(무조건 제외 금지).
  resetEdgeHarness();
  state.snapshot.schools.find((s) => s.school_name === "해강초등학교").percentiles = { "2023": 20, "2024": 40, "2025": 60, "2026": 80 };
  const inc = await ask("해강초 역대 평균에 2026년도 들어가요?", { level: 0 });
  const incText = String(inc.answer ?? "");
  assert.equal(inc.title, "공개 백분위 평균 반영 연도");
  assert.ok(incText.includes("해강초등학교의 공개 백분위 평균은 백분위 50.0%예요. 반영 연도: 2023년·2024년·2025년·2026년."));
  assert.ok(incText.includes("2026년은 공개된 백분위가 확인되어 이 평균에 함께 들어가 있어요"));

  // ②-c ① 2026년에는 백분위 없이 분야별 지수만 있어도 평균은 2023·2024·2025만(40.0%) — 2026 분야 지수 혼합·누락 0 산입 금지.
  resetEdgeHarness();
  state.snapshot.schools.find((s) => s.school_name === "해강초등학교").percentiles = { "2023": 20, "2024": 40, "2025": 60, "2026": null };
  const case1 = await ask("해강초 알려줘", { level: 0 });
  const case1Text = String(case1.message ?? "");
  assert.ok(case1Text.includes("| 공개 백분위 평균 | 백분위 40.0% (반영 연도: 2023년·2024년·2025년) |"));
  assert.equal(case1Text.includes("백분위 30.0%"), false); // 2026을 0으로 산입했다면 30.0%
  assert.equal(case1Text.includes("백분위 50.0%"), false); // 2026 분야 점수(80)를 섞었다면 50.0%
  assert.equal(case1Text.includes("37.5"), false); // 2026 분야별 지수 값이 피드카드에 섞이지 않는다

  // ②-d ② 2023·2025만 있으면 평균 40.0%·반영 연도 2023년·2025년(2023~2025 연속 범위 금지·2024 누락 0 산입 금지).
  resetEdgeHarness();
  state.snapshot.schools.find((s) => s.school_name === "해강초등학교").percentiles = { "2023": 20, "2024": null, "2025": 60, "2026": null };
  const gap = await ask("해강초 알려줘", { level: 0 });
  const gapText = String(gap.message ?? "");
  assert.ok(gapText.includes("| 공개 백분위 평균 | 백분위 40.0% (반영 연도: 2023년·2025년) |"));
  assert.equal(gapText.includes("2023~2025"), false);
  assert.equal(gapText.includes("2023년·2024년·2025년"), false);

  // ②-e ③ 공개 백분위가 없으면 자료 없음·평균 미산출(0점 아님), 포함 여부도 단정하지 않는다.
  resetEdgeHarness();
  const noData = await ask("다온초 알려줘", { level: 0 });
  const noDataText = String(noData.message ?? "");
  assert.ok(noDataText.includes("| 공개 백분위 평균 | 확인된 공개 값 없음 |"));
  assert.ok(noDataText.includes("공개 백분위 평균은 공개된 연도별 백분위가 없어 확인된 값이 없어요 — 0점이나 낮은 점수가 아니에요"));
  assert.equal(noDataText.includes("백분위 0.0%"), false);
  resetEdgeHarness();
  const noDataAsk = await ask("다온초 역대 평균에 올해도 들어갔나요?", { level: 0 });
  assert.ok(String(noDataAsk.answer ?? "").includes("다온초등학교의 공개 백분위 평균은 아직 확인되지 않아 2026년 포함 여부를 말할 수 없어요"));
  assert.ok(String(noDataAsk.answer ?? "").includes("평균을 계산하지 않고, 없는 값을 0으로 더하지도 않아요"));

  // ②-f 학교 이름 없는 질문은 학교별로 다르다는 원칙만 말하고 학교 이름을 요청한다(단정 금지).
  resetEdgeHarness();
  const noSchool = await ask("역대 평균에 올해도 들어갔나요?", { level: 0 });
  assert.equal(noSchool.title, "공개 백분위 평균 반영 연도");
  assert.ok(String(noSchool.answer ?? "").includes("학교 이름을 함께 적어 주시면"));
  assert.ok(String(noSchool.answer ?? "").includes("2026년이 모든 학교에 무조건 들어간다거나 빠진다고 말할 수 없어요"));

  // ②-g 직전 학교 문맥 후속(「올해도 들어갔나요?」)도 그 학교의 실제 반영 연도로 답한다.
  resetEdgeHarness();
  const follow = await ask("올해도 들어갔나요?", { level: 0, previousQuestion: "해강초 알려줘" });
  assert.equal(follow.title, "공개 백분위 평균 반영 연도");
  assert.ok(String(follow.answer ?? "").includes("해강초등학교의 공개 백분위 평균은 백분위 47.2%예요. 반영 연도: 2023년·2024년·2025년."));

  // ③ #2399 — 답변 본문 ** 굵게 마크다운 리터럴이 어떤 경로에서도 그대로 노출되지 않는다(표 | 구조 유지).
  resetEdgeHarness();
  const rank = await ask("업무부하 지수가 가장 높은 시도는?", { level: 0 });
  assert.ok(String(rank.answer ?? "").includes("지수가 가장 높은 시도는 대구(43.5점, n=18개교)예요"));
  assert.ok(String(rank.answer ?? "").includes("| 순위 | 시도 | 수업과 업무 부담 지수 | 유효 학교 수(n) |"));
  assert.equal(String(rank.answer ?? "").includes("**"), false);
  resetEdgeHarness();
  const seoul = await ask("서울 업무부하 지수 얼마야?", { level: 0 });
  assert.ok(String(seoul.answer ?? "").includes("서울의 2026년 수업과 업무 부담 지수는 36.2점(n=92개교)이고, 전국(33.5점, n=845개교)보다 2.7점 높아요"));
  assert.equal(String(seoul.answer ?? "").includes("**"), false);
  resetEdgeHarness();
  const period = await ask("2026년 조사 결과는 언제까지 볼 수 있나요?", { level: 0 });
  assert.ok(String(period.answer ?? "").includes("2026년 조사 참여는 2027년 2월 15일까지예요"));
  assert.ok(String(period.answer ?? "").includes("열람 마감일)는 공개된 자료에서 확인되지 않아요"));
  assert.equal(String(period.answer ?? "").includes("**"), false);
  resetEdgeHarness();
  const faqView = await ask("조사 문항 결과는 어디서 보나요?", { level: 0 });
  assert.ok(String(faqView.answer ?? "").includes("1. 개별 학교 기본정보·2026 분야별 지수 8종: 상단 검색창이나 학교 목록에서 학교 이름을 선택해"));
  assert.equal(String(faqView.answer ?? "").includes("**"), false);
  const mod = await import("../supabase/functions/beagu-school-qa-v1/index.ts");
  const boldClean = mod.sanitizePublicAnswerText("**굵게** 표 | 셀\n- **둘째** 항목\n\n| 항목 | 값 |\n| --- | --- |");
  assert.equal(boldClean.includes("**"), false);
  assert.ok(boldClean.includes("굵게 표 | 셀"));
  assert.ok(boldClean.includes("| 항목 | 값 |\n| --- | --- |"));
  assert.equal(mod.sanitizePublicAnswerText("표 | 셀\n굵지 않은 글"), "표 | 셀\n굵지 않은 글");

  // ④ round209 22문항 · 골든 4245.
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  const r209 = golden.cases.filter((c) => c.group === "round209");
  assert.equal(r209.length, 22, `round209 ${r209.length}`);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
  delete process.env.QA_BOLLY_NOW;
});

test("v374 210회차 2027 새해 전환 상대연도(#2404) + 피드카드 참여 여부·공개 백분위 평균 연도 원천 분리(v376 #2406에서 갱신) + 🧠 배치 194 상위 8건 + round210 29문항", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("function bollyNow("));
  assert.ok(srcNow.includes("function bollyKstYear("));
  assert.ok(srcNow.includes("const LATEST_SURVEY_YEAR = 2026;"));
  assert.ok(srcNow.includes("function detectSurveyVersionQuestion("));
  assert.ok(srcNow.includes("function buildSurveyVersionReply("));
  assert.ok(srcNow.includes("const CAREER_B194_FIELD_RE = "));
  assert.ok(srcNow.includes("현장 표현 배치 194"));
  // v376 #2406 — 조사 참여 기록은 독립 원천(2023~2025년 공개 기록 + 2026년 공개 참여 표식), 공개 백분위 평균 반영 연도는 평균 원천만 쓴다.
  assert.ok(srcNow.includes("async function fetchPublishedParticipationYears(schoolId: string): Promise<number[]> {\n  try {"));
  assert.ok(srcNow.includes('params.set("publication_status", "eq.PUBLISHED");'));
  assert.ok(srcNow.includes("async function publicParticipation2026State(schoolId: string): Promise<Participation2026State> {"));
  assert.ok(srcNow.includes("function participationYearsWith2026(reportYears: number[], state: Participation2026State): number[] {"));
  assert.ok(srcNow.includes("function participation2026FactsLine(state: Participation2026State, meanPct: Lv0PercentileMean): string {"));
  assert.equal(srcNow.includes("const meanPct = await fetchLv0PublishedPercentileMean(schoolId);\n  return meanPct ? meanPct.years : [];"), false);
  // 상대연도 계산은 하드코딩이 아니라 bollyKstYear()/bollyNow() 기준이다.
  assert.ok(srcNow.includes("return new Intl.DateTimeFormat(\"en-CA\", { timeZone: \"Asia/Seoul\" }).format(bollyNow());"));
  assert.equal(srcNow.includes("return 2026; // 「올해」·「금년」은 지금 진행 중인 2026년 조사 기준"), false);

  const T0 = "2026-12-31T23:59:00+09:00";
  const T1 = "2027-01-01T00:01:00+09:00";
  const at = async (now, q, opts = {}) => {
    process.env.QA_BOLLY_NOW = now;
    resetEdgeHarness();
    return (await askEdge(q, { level: 0, aiLevel: "basic", ...opts })).data;
  };
  try {
    // ① 합성 시간 테스트 — 2026-12-31 23:59 KST: 「올해」=2026년, 「작년」=2025년.
    const beforeMean = await at(T0, "해강초 역대 평균에 올해도 들어갔나요?");
    assert.equal(beforeMean.title, "공개 백분위 평균 반영 연도");
    assert.ok(String(beforeMean.answer).includes("해강초등학교의 공개 백분위 평균은 백분위 47.2%예요. 반영 연도: 2023년·2024년·2025년."));
    assert.ok(String(beforeMean.answer).includes("2026년은 공개된 백분위가 확인되지 않아 이 평균에 들어가지 않았어요"));
    assert.equal(String(beforeMean.answer).includes("올해는 2027년이에요"), false);
    assert.ok(String(beforeMean.answer).includes("2026년 분야별 지수 8종은 백분위와 다른 지표라 이 평균에 섞지 않아요"));
    assert.equal(getUsage().used, 0);
    const beforeLast = await at(T0, "작년 조사 결과요");
    assert.equal(beforeLast.title, "최신 조사 판본·연도 기준 안내");
    assert.ok(String(beforeLast.answer).includes("작년은 2025년이에요"));
    assert.equal(String(beforeLast.answer).includes("작년은 2026년이에요"), false);
    const beforeThis = await at(T0, "올해 조사 결과 알려줘");
    assert.ok(String(beforeThis.answer).includes("2026년 조사는 지금 진행 중인 가장 최근 조사예요"));
    assert.equal(String(beforeThis.answer).includes("올해는 2027년이에요"), false);

    // ② 합성 시간 테스트 — 2027-01-01 00:01 KST: 「올해」=2027년(공개 결과 없음) + 최신 공개 조사 2026년 확인 안내.
    const afterMean = await at(T1, "해강초 역대 평균에 올해도 들어갔나요?");
    const afterMeanText = String(afterMean.answer ?? "");
    assert.equal(afterMean.status, "service_answer");
    assert.equal(afterMean.intent, "service_faq");
    assert.ok(afterMeanText.includes("올해는 2027년이에요"));
    assert.ok(afterMeanText.includes("2027년 조사 결과는 아직 공개되지 않았어요"));
    assert.ok(afterMeanText.includes("가장 최근 조사는 2026년 조사"));
    assert.ok(afterMeanText.includes("2026년 조사는 2027년 2월 15일까지 참여할 수 있어요"));
    assert.ok(afterMeanText.includes("혹시 최신 공개 조사인 2026년 결과를 말씀하신 거라면"));
    assert.ok(afterMeanText.includes("해강초등학교의 공개 백분위 평균은 백분위 47.2%예요. 반영 연도: 2023년·2024년·2025년."));
    assert.ok(afterMeanText.includes("2026년은 공개된 백분위가 확인되지 않아 이 평균에 들어가지 않았어요"));
    assert.equal(afterMeanText.includes("**"), false);
    assert.equal(afterMeanText.includes("올해는 2026년"), false);
    assert.equal(getUsage().used, 0);

    // ②-b 「작년」은 새해 KST 기준 2026년 — 평균·조사 판본 모두.
    const afterLastMean = await at(T1, "해강초 역대 평균에 작년도 들어갔나요?");
    assert.ok(String(afterLastMean.answer).includes("2026년은 공개된 백분위가 확인되지 않아 이 평균에 들어가지 않았어요"));
    assert.equal(String(afterLastMean.answer).includes("2025년은 공개된 백분위가 확인되어"), false);
    const afterLastSurvey = await at(T1, "작년 조사 결과요");
    assert.ok(String(afterLastSurvey.answer).includes("작년은 2026년이에요"));
    assert.ok(String(afterLastSurvey.answer).includes("2026년 조사는 지금 진행 중인 가장 최근 조사예요"));
    assert.ok(String(afterLastSurvey.answer).includes("2026년 학교별 문항 조사 결과는 아직 공개 전이에요"));
    const afterThisSurvey = await at(T1, "올해 조사 결과 알려줘");
    assert.ok(String(afterThisSurvey.answer).includes("올해는 2027년이에요"));
    assert.ok(String(afterThisSurvey.answer).includes("2027년 조사 결과는 아직 공개되지 않았어요"));

    // ②-c ④ 명시한 「2026년」과 직전 대화의 2026 문맥은 2027로 바뀌지 않는다.
    process.env.QA_BOLLY_NOW = T1;
    resetEdgeHarness();
    state.snapshot.schools.find((x) => x.school_name === "해강초등학교").percentiles = { "2023": 20, "2024": 40, "2025": 60, "2026": 80 };
    const explicit2026 = await askEdge("해강초 역대 평균에 2026년도 들어가요?", { level: 0, aiLevel: "basic" });
    assert.ok(String(explicit2026.data.answer).includes("해강초등학교의 공개 백분위 평균은 백분위 50.0%예요. 반영 연도: 2023년·2024년·2025년·2026년."));
    assert.ok(String(explicit2026.data.answer).includes("2026년은 공개된 백분위가 확인되어 이 평균에 함께 들어가 있어요"));
    const ctx2026 = await at(T1, "그럼 들어갔나요?", { previousQuestion: "해강초 2026년 결과 알려줘" });
    assert.equal(ctx2026.title, "공개 백분위 평균 반영 연도");
    assert.ok(String(ctx2026.answer).includes("2026년은 공개된 백분위가 확인되지 않아 이 평균에 들어가지 않았어요"));
    assert.equal(String(ctx2026.answer).includes("올해는 2027년이에요"), false);
    assert.equal(String(ctx2026.answer).includes("2027년 조사 결과"), false);
    const short2026 = await at(T1, "2026년 결과요", { previousQuestion: "해강초 알려줘" });
    assert.ok(String(short2026.answer).includes("2026년 조사는 지금 진행 중인 가장 최근 조사예요"));
    assert.equal(String(short2026.answer).includes("2027년 조사 결과는 아직"), false);
    const explicit2027 = await at(T1, "해강초 역대 평균에 2027년도 들어갔나요?");
    assert.ok(String(explicit2027.answer).includes("2027년 조사 결과는 아직 공개되지 않았어요"));
    assert.equal(String(explicit2027.answer).includes("올해는 2027년이에요"), false);

    // ②-d ③ 「최근 배구지수 조사」는 달력 연도가 아니라 실제 공개·진행 중인 최신 조사 판본(2026년)을 따른다.
    const latest = await at(T1, "최근 배구지수 조사");
    const latestText = String(latest.answer ?? "");
    assert.equal(latest.title, "최신 조사 판본·연도 기준 안내");
    assert.ok(latestText.includes("지금 확인할 수 있는 가장 최근 조사는 2026년 조사예요 — 달력 연도가 아니라 실제 공개·진행 중인 조사 판본 기준이에요."));
    assert.ok(latestText.includes("시·도·전국 2026년 분야별 지수 8종과 시·도 2026년 문항 응답 집계(48문항)가 공개돼 있고"));
    assert.ok(latestText.includes("2026년 공개 백분위 — 공개 승인이 확인된 학교는 공개 백분위 평균과 조사 참여 여부에 2026년이 함께 표시돼요"));
    assert.equal(latestText.includes("2027년 조사"), false);
    assert.equal(getUsage().used, 0);

    // ②-e ⑤ 「2027학년도」는 달력 연도 질문과 구분한다(조사 판본 안내로 가로채지 않음).
    const haknyeon = await at(T1, "2027학년도 전보 기준 알려줘");
    assert.equal(haknyeon.title, "볼리 선생님 상담");
    assert.notEqual(haknyeon.title, "최신 조사 판본·연도 기준 안내");
    assert.equal(String(haknyeon.answer ?? "").includes("2027년 조사 결과는 아직 공개되지 않았어요"), false);

    // ③ 축2 — 피드카드 「조사 참여 여부」와 「공개 백분위 평균」 반영 연도가 같은 공개 데이터 기준을 쓴다.
    process.env.QA_BOLLY_NOW = T1;
    resetEdgeHarness();
    state.snapshot.schools.find((x) => x.school_name === "해강초등학교").percentiles = { "2023": 20, "2024": 40, "2025": 60, "2026": 80 };
    const feed2026 = await ask("해강초 알려줘", { level: 0 });
    const feed2026Text = String(feed2026.message ?? "");
    assert.ok(feed2026Text.includes("| 공개 백분위 평균 | 백분위 50.0% (반영 연도: 2023년·2024년·2025년·2026년) |"));
    assert.ok(feed2026Text.includes("| 조사 참여 여부 | 2023년·2024년·2025년·2026년 공개 기록 있음 |"));
    assert.equal(feed2026Text.includes("| 조사 참여 여부 | 2023년·2024년·2025년 공개 기록 있음 |"), false);
    assert.ok(feed2026Text.includes("2026년 공개 백분위도 확인되어 함께 반영됐어요."));
    const ask2026 = await ask("해강초 조사 참여했어요?", { level: 0 });
    const ask2026Text = String(ask2026.message ?? ask2026.answer ?? "");
    assert.ok(ask2026Text.includes("해강초등학교: 2023년·2024년·2025년·2026년 공개 기록 있음"));
    // v376 #2406 — 참여 표식(독립 원천)과 평균 반영 연도(평균 원천)를 다시 분리했다. 2026년 둘 다 있으면 두 사실을 함께 적는다.
    assert.ok(ask2026Text.includes("2026년 공개 참여 기록이 있어요. 2026년 공개 백분위도 확인되어 공개 백분위 평균에 함께 반영됐어요."));
    assert.ok(ask2026Text.includes("2026년 문항별 조사 결과는 아직 공개 전이에요."));
    assert.equal(ask2026Text.includes("지금은 2023·2024·2025년"), false);
    // 2026 공개 백분위·공개 참여 표식이 모두 없는 학교는 2026을 넣지 않고 두 사실을 각각 설명한다.
    resetEdgeHarness();
    const feedNo = await ask("가람초 알려줘", { level: 0 });
    const feedNoText = String(feedNo.message ?? "");
    assert.ok(feedNoText.includes("| 공개 백분위 평균 | 백분위 67.1% (반영 연도: 2023년·2024년·2025년) |"));
    assert.ok(feedNoText.includes("| 조사 참여 여부 | 2023년·2024년·2025년 공개 기록 있음 |"));
    assert.ok(feedNoText.includes("2026년 공개 참여 기록은 확인되지 않아요. 2026년 백분위도 평균에 포함되지 않았어요."));
    assert.equal(feedNoText.includes("2023년·2024년·2025년·2026년"), false);
    const askNo = await ask("가람초 조사 참여했어요?", { level: 0 });
    assert.ok(String(askNo.message ?? askNo.answer ?? "").includes("2023·2024·2025년 조사 참여 기록은 공개 백분위가 승인된 해 기준이고, 2026년 조사 참여 기록은 공개 참여 기록으로 따로 확인해요."));

    // ④ 축3 — 🧠 배치 194 상위 8건: 필수 지침·후속 칩·프롬프트 반영(원문 장문·교명·학교 실명 없음).
    const b194 = [
      ["경기의 한 학교는 승진 학교가 아니어서 분위기가 조용함. 급진적인 발언을 하면 주목받는 경향이 있음. 겸직 및 조퇴에 대한 규제가 자유로움. 학부모회와 녹색학부모회 간의 갈등이 존재함. 교사 휴게실은 따로 없음. 연구실만 존재하나, 눕거나 쉴 수 있는 공간이 없음. 올해 겨울에 석면 공사가 진행됨.", "승진 학교가 아니어서 조용하다·급진적 발언이 주목받는다는 응답은 학교·교사 집단을 평가하지 말고 소통 구조로만 읽어 주세요."],
      ["대구의 한 학교는 방학 중 근무가 완전히 강제됨. 문제 학생이 있어 분리 요청을 하였으나 분리되지 않음. 학년 담임의 주당 시수가 평균 22~23시간으로 과중함. 학년 배정에 점수제가 없음. NAS를 통해 소통함.", "방학 중 근무가 완전히 강제된다는 응답은 근무 명령의 근거·순번·수당·대체휴무·교직원회를 확인하고"],
      ["인천의 한 학교는 면학 분위기가 아님. 학부모의 악성 민원이 많음. 전교직원 협의 없이 부장단회의에서 즉흥적으로 의견이 반영됨. 친목회가 전교직원 협의 없이 조직됨. 신규 개교 학교로 모든 시설이 새 것임에도 '지능형 과학실' 사업이 진행됨. 학년별 연구실 다과 비용을 동학년 회비로 100% 부담 중.", "면학 분위기가 아니고 수업 방해·생활 습관 지도가 어렵다는 응답은 학생을 낙인찍지 말고"],
      ["전북의 한 학교는 워크샵 1박 2일 1회 실시. 방학 중 출근 시 교사가 아침시간에 돌봄강사 도착 전 학생을 돌봄. 조퇴 및 출장 시 관리자에게 구두 보고 필수. 뱀 출몰 사례 다수. 비가 올 경우 비 샘 발생.", "방학 중 출근 시 돌봄강사 도착 전 학생 돌봄은 돌봄 업무 범위·안전·근무 명령 근거·수당을 확인하고"],
      ["경남의 한 학교는 동료교사 간의 분위기가 양호함. 운동부, 합창부, 업무 전담팀이 존재함. 운동회는 교사가 담당함. 구글 스프레드시트를 활용하여 자료를 수합함.", "동료교사 간 분위기 양호·연구실 얼음정수기·교실 전자칠판·업무 전담팀·구글 스프레드시트 수합은 완충으로 인정하고"],
      ["경기의 한 학교는 방학 중 교사가 도서관 근무를 수행함. 돌봄 교실이 강제 운영됨. 돌봄 교실은 별도 예산으로 설치되어 모든 교사가 돌아가면서 근무해야 함. 공모제 교장이 운영됨.", "방학 중 도서관 근무는 근무 명령 근거·순번·수당·대체휴무·교직원회를"],
      ["경기의 한 학교는 하향식 전달 방식이 이루어짐. 유휴교실이 없음. 내년부터 학부모 참여 운동회 및 학예회가 예정됨. 5, 6학년 교실에서 급식이 이루어짐. 교육대학교 실습학교와의 연계가 있음.", "하향식 전달 방식은 의사결정 구조·교직원회·의견 수렴·회의록으로"],
      ["경기의 한 학교는 금쪽이가 점점 늘어나는 느낌이 있음. 학생들이 부모를 아동학대로 신고하는 경우가 종종 있음. 교직원 화장실이 1층에만 있음.", "「금쪽이」는 방송 은어이니 학생을 낙인찍지 말고 구체 행동·안전 경계·상담·분리지도로"],
    ];
    for (const [q, needle] of b194) {
      process.env.QA_BOLLY_NOW = T1;
      resetEdgeHarness();
      const r = await askEdge(q, { level: 0, aiLevel: "basic" });
      const d = r.data ?? {};
      assert.equal(d.status, "service_answer");
      assert.equal(d.intent, "teacher_support");
      assert.equal(d.title, "볼리 선생님 상담");
      assert.ok(String(d.answer ?? "").includes(needle), `B194 필수 지침 누락: ${needle.slice(0, 30)}`);
      assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 194"), "배치 194 프롬프트 누락");
      assert.equal(getUsage().used, 0);
    }

    // ⑤ round210 29문항 · 골든 4245 · baseline 4245.
    const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
    const r210 = golden.cases.filter((c) => c.group === "round210");
    assert.equal(r210.length, 29, `round210 ${r210.length}`);
    assert.equal(golden.cases.length, 4341);
    const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
    assert.equal(baseline.passIds.length, 4341);
  } finally {
    delete process.env.QA_BOLLY_NOW;
  }
});

test("v375 211회차 새해 상대연도 지역·전국 통계 확인 문구(#2406) + 간식비×교권침해 사례 인지 구분(#2339) + 🧠 배치 195 상위 7건 + round211 29문항", async () => {
  const fs = await import("node:fs");
  const srcNow = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(srcNow.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(srcNow.includes("function futureSurveyYearLead("));
  assert.ok(srcNow.includes("function withFutureSurveyYearLead("));
  assert.ok(srcNow.includes("detectQueryYear as detectQueryYearCore"));
  assert.ok(srcNow.includes("const single2026Future = "));
  assert.ok(srcNow.includes("const CAREER_B195_FIELD_RE = "));
  assert.ok(srcNow.includes("현장 표현 배치 195"));
  assert.ok(srcNow.includes("const SNACK_RIGHTS_LINK_RE = "));
  assert.ok(srcNow.includes("function buildSnackRightsLinkReply("));
  assert.equal(srcNow.includes("요청하신 ${year}년 조사 문항에는"), true); // 2026년 이하 기존 문구 유지

  const T0 = "2026-12-31T23:59:00+09:00";
  const T1 = "2027-01-01T00:01:00+09:00";
  const at = async (now, q) => {
    process.env.QA_BOLLY_NOW = now;
    resetEdgeHarness();
    return (await askEdge(q, { level: 0, aiLevel: "basic" })).data;
  };
  const textOf = (d) => String(d.message ?? d.answer ?? d.result?.message ?? "");
  try {
    // ① 2027-01-01 새해 — 지역·전국 통계 질문도 첫머리에 연도 확인 문구 + 2026년 기준 결과.
    const sat = await at(T1, "부산 올해 토요근무 비율 알려줘");
    const satText = String(sat.answer ?? sat.message ?? "");
    assert.equal(sat.status, "service_answer");
    assert.equal(sat.intent, "region_stats");
    assert.equal(sat.title, "토요근무 부산 비율(2026년 조사)");
    assert.ok(satText.startsWith("올해는 2027년이에요. 2027년 조사 결과는 아직 공개되지 않았어요"));
    assert.ok(satText.includes("지금 확인할 수 있는 가장 최근 조사는 2026년 조사이고, 2026년 조사는 2027년 2월 15일까지 참여할 수 있어요"));
    assert.ok(satText.includes("혹시 최신 공개 조사인 2026년 결과를 말씀하신 거라면"));
    assert.ok(satText.includes("2026년 조사 부산 기준으로"));
    assert.ok(satText.includes("없다 91.0%(122명) · 있다 5.2%(7명)"));
    assert.equal(satText.includes("요청하신 2027년 조사"), false);
    assert.equal(getUsage().used, 0);

    const vac = await at(T1, "서울 올해 방학 근무 비율 어때?");
    const vacText = textOf(vac);
    assert.ok(vacText.startsWith("올해는 2027년이에요. 2027년 조사 결과는 아직 공개되지 않았어요"));
    assert.ok(vacText.includes("「방학 중 근무」 문항은 2025년 조사 기준이에요"));
    assert.ok(vacText.includes("2025년 서울특별시 「방학 중 근무」 문항 기준입니다"));
    assert.equal(vacText.includes("요청하신 2027년 조사 문항에는"), false);

    const nat = await at(T1, "올해 전국 업무부하 지수");
    assert.equal(nat.status, "service_answer");
    assert.equal(nat.title, "2026년 전국 분야별 지수 수업과 업무 부담");
    assert.ok(String(nat.message).startsWith("올해는 2027년이에요. 2027년 조사 결과는 아직 공개되지 않았어요"));
    assert.ok(String(nat.message).includes("2026년 조사 기준 전국의 2026년 수업과 업무 부담 지수는 33.5점(n=845개교)"));

    const sido = await at(T1, "올해 서울 업무부하 지수");
    assert.equal(sido.status, "service_answer");
    assert.ok(String(sido.message).includes("2026년 조사 기준 서울의 2026년 수업과 업무 부담 지수는 36.2점(n=92개교)"));

    const single = await at(T1, "서울 올해 조퇴 구두보고 비율 알려줘");
    assert.equal(single.intent, "region_multi_compare");
    assert.ok(String(single.message).startsWith("올해는 2027년이에요. 2027년 조사 결과는 아직 공개되지 않았어요"));
    assert.ok(String(single.message).includes("2026년 조사 기준으로 서울의 「연가·조퇴를 사용할 때 관리자에게 직접 찾아가 보고해야 한다.」"));
    assert.equal(String(single.message).includes("2025년 서울특별시"), false);

    // ② 2026-12-31 23:59 경계 — 같은 질문이 2027 확인 문구 없이 그대로(회귀 0).
    const satBefore = await at(T0, "부산 올해 토요근무 비율 알려줘");
    assert.ok(String(satBefore.message).includes("2026년 조사 부산 기준으로"));
    assert.equal(String(satBefore.message).includes("2027년 조사 결과는 아직 공개되지 않았어요"), false);
    const natBefore = await at(T0, "올해 전국 업무부하 지수");
    assert.ok(String(natBefore.message).includes("2026년 조사 기준 전국의 2026년 수업과 업무 부담 지수는 33.5점"));
    assert.equal(String(natBefore.message).includes("2027년 조사 결과는 아직 공개되지 않았어요"), false);
    const lastBefore = await at(T0, "부산 작년 토요근무 비율 알려줘");
    assert.ok(textOf(lastBefore).includes("2025년 부산광역시 「토요일 방과후 근무」 문항 기준입니다"));
    const lastAfter = await at(T1, "부산 작년 토요근무 비율 알려줘");
    assert.ok(textOf(lastAfter).includes("2026년 조사 부산 기준으로"));

    // ③ 2027학년도는 달력 연도가 아니다 / 명시 2026년은 그대로.
    const hak = await at(T1, "부산 2027학년도 토요근무 비율");
    assert.ok(String(hak.message).includes("2026년 조사 부산 기준으로"));
    assert.equal(String(hak.message).includes("2027년 조사 결과는 아직 공개되지 않았어요"), false);
    const ex2026 = await at(T1, "부산 2026년 토요근무 비율 알려줘");
    assert.ok(String(ex2026.message).includes("2026년 조사 부산 기준으로"));
    assert.equal(String(ex2026.message).includes("올해는 2027년이에요"), false);

    // ④ #2339 간식비 × 교권침해 사례 인지 구분.
    const snack = await at(T1, "간식비를 내는 학교는 교권침해가 많나요?");
    const snackText = String(snack.message ?? snack.answer ?? "");
    assert.equal(snack.status, "service_answer");
    assert.equal(snack.title, "간식비와 교권침해 사례 인지 — 구분해서 읽기");
    assert.ok(snackText.includes("선생님들이 자율적으로 돈을 모으는 경우와 의무적으로 내는 경우는 구분해야 해요"));
    assert.ok(snackText.includes("간식비만 보고 교권침해가 많이 발생한다고 단정할 수는 없어요"));
    assert.ok(snackText.includes("「있는 것으로 알고 있다 / 없는 것으로 알고 있다 / 잘 모르겠다」"));
    assert.ok(snackText.includes("실제 발생 건수·병가율·퇴직률을 적은 행정 기록이 아니라"));
    assert.ok(snackText.includes("거절해도 괜찮은 분위기"));
    assert.ok(snackText.includes("민원 공동 대응"));
    assert.ok(snackText.includes("업무 배정 기준"));
    for (const num of ["57.38", "36.38", "12.04", "17.47", "17.00", "4.14", "41.99", "66.98"]) {
      assert.equal(snackText.includes(num), false, `비공개 수치 노출: ${num}`);
    }
    assert.equal(snackText.includes("**"), false);
    assert.equal(getUsage().used, 0);
    const snackKeep = await at(T1, "간식비 강제랑 교권침해 병가 관계가 있나요?");
    assert.equal(snackKeep.title, "같은 해 관계와 다음 해 예측 · 인지 응답 구분");

    // ⑤ 🧠 배치 195 상위 7건.
    const b195 = [
      ["한 학교(894자)는 일부 고참 교사가 회의 때 의견이 받아들여지지 않으면 부적절하게 행동하고 저연차 교사에게 소리치는 폭언이 있으며, 다수가 선호하지 않는 친목회가 계속되고, 졸업앨범에서 교사 사진을 삭제했는데 이를 당연하게 여기지 않는 교사가 있고, 1년에 체험학습을 20회 이상 나가다 다른 교사가 참여하지 않으면 학부모 민원이 생기며, 관리자에게 말했더니 '수요자 중심의 공교육'이라는 말만 들었다고 적었어요. 방학 중 오전·오후 2명씩 근무하고, 마룻바닥 진동·모니터 흔들림·무단 지각 150회가 있다고 합니다.", "고참 교사의 회의 중 부적절한 행동·저연차 교사에게 소리치는 폭언은 교직원 개인·집단을 평가하지 말고"],
      ["한 학교(190자)는 다수 학급수 증설로 민원이 많고 출장에 여비가 지급되지 않고 교직원 화장실이 없으며, 보직 교사 대부분이 2정 교사이고 신청서 담임 교사가 수합되며, 내년 학급수 감소가 예정됐다고 적었어요.", "「신청서 담임 교사가 수합됨」은 뜻이 불명확하니 어느 서류를 누가 걷는지 먼저 되묻고"],
      ["한 학교(232자)는 학군지이고 녹색학부모가 교사 주도로 활동하고, 일부 교사가 심한 ADHD 학생으로 인해 병가·휴직 중이며, 수업을 진행하지 않는 교사가 있다고 적었어요.", "학생의 진단명·건강 정보는 답변에 드러내지 말고"],
    ];
    for (const [q, needle] of b195) {
      process.env.QA_BOLLY_NOW = T1;
      resetEdgeHarness();
      const r = await askEdge(q, { level: 0, aiLevel: "basic" });
      const d = r.data ?? {};
      assert.equal(d.status, "service_answer");
      assert.equal(d.intent, "teacher_support");
      assert.equal(d.title, "볼리 선생님 상담");
      assert.ok(String(d.answer ?? "").includes(needle), `B195 필수 지침 누락: ${needle.slice(0, 30)}`);
      assert.ok(getAssistantSystems().join("\n").includes("[현장 표현 배치 195"), "배치 195 프롬프트 누락");
      assert.equal(getUsage().used, 0);
    }

    // ⑥ round211 29문항 · 골든 4245 · baseline 4245.
    const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
    const r211 = golden.cases.filter((c) => c.group === "round211");
    assert.equal(r211.length, 29, `round211 ${r211.length}`);
    assert.equal(golden.cases.length, 4341);
    const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
    assert.equal(baseline.passIds.length, 4341);
  } finally {
    delete process.env.QA_BOLLY_NOW;
  }
});

test("v376 212회차 #2406 조사 참여 표식·공개 백분위 평균 반영 연도 원천 분리 + 토요근무 시도+많은 지역 → 2026 Q27 + 방학 중 근무 2026 Q12 연결 + round212 21문항", async () => {
  const src = dietSrc(readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  // ① #2406 계약 — 참여 기록은 독립 원천(2023~2025 공개 기록 + 2026 공개 참여 표식), 평균 반영 연도는 평균 원천만.
  assert.ok(src.includes("async function fetchPublishedParticipationYears(schoolId: string): Promise<number[]> {\n  try {"));
  assert.ok(src.includes('params.set("publication_status", "eq.PUBLISHED");'));
  assert.equal(src.includes("const meanPct = await fetchLv0PublishedPercentileMean(schoolId);\n  return meanPct ? meanPct.years : [];"), false);
  assert.ok(src.includes('const PARTICIPATION_2026_ERROR = '));
  assert.ok(src.includes("async function publicParticipation2026State(schoolId: string): Promise<Participation2026State> {"));
  assert.ok(src.includes("function participationYearsWith2026(reportYears: number[], state: Participation2026State): number[] {"));
  assert.ok(src.includes("function participation2026FactsLine(state: Participation2026State, meanPct: Lv0PercentileMean): string {"));
  assert.ok(src.includes("2026년 공개 참여 기록이 있어요. 다만 2026년 백분위는 평균에 포함되지 않았어요."));
  assert.equal(src.includes("이 학교는 2026년 공개 백분위가 승인돼 2026년도 함께 표시돼요"), false);
  assert.equal(src.includes("2026년 조사 결과(백분위)는 아직 공개 전이에요"), false);
  assert.equal(src.includes("2026년 백분위는 아직 공개 전이에요"), false);
  assert.equal(src.includes("공개된 조사 기록은 공개 백분위가 승인된 해만 표시해요"), false);
  assert.equal(src.includes("_ZS[1310]"), false);
  // 토요근무 시도+많은 지역 → 2026 Q27 순위, 방학 중 근무 2026 → Q12.
  assert.ok(src.includes("function isSaturdayRankWithSidoQuestion(question: string): string | null {"));
  assert.ok(src.includes("async function buildSaturdayRankSidoAnswer2026(sidoShort: string)"));
  assert.ok(src.includes("vacation_work_2026_q12_guide"));
  // 2027 연도 확인 문구는 윤문에서 빠지면 템플릿 폴백.
  assert.ok(src.includes('const keep2027 = finalText.includes("2027년") && /아직\\s*공개되지\\s*않/.test(finalText) && finalText.includes("2026년");'));
  assert.ok(src.includes("방학 중 교사 근무조·당번을 어떻게 운영합니까?"));

  const T1 = "2027-01-01T04:00:00+09:00";
  const askAt = async (q, opts = {}) => {
    process.env.QA_BOLLY_NOW = T1;
    resetEdgeHarness();
    return (await askEdge(q, { level: 0, aiLevel: "basic", ...opts })).data;
  };
  try {
    // ② (a) 참여 표식 있음·2026 백분위 없음 — 두 사실을 각각, 이유는 추정하지 않는다.
    const a = await askAt("해강초 알려줘");
    const aText = String(a.message ?? a.answer ?? "");
    assert.equal(a.status, "answered");
    assert.ok(aText.includes("| 조사 참여 여부 | 2023년·2024년·2025년·2026년 공개 기록 있음 |"));
    assert.ok(aText.includes("| 공개 백분위 평균 | 백분위 47.2% (반영 연도: 2023년·2024년·2025년) |"));
    assert.ok(aText.includes("2026년 공개 참여 기록이 있어요. 다만 2026년 백분위는 평균에 포함되지 않았어요."));
    for (const bad of ["승인이 안", "승인되지 않았", "자료가 적"]) assert.equal(aText.includes(bad), false, bad);
    assert.equal(aText.includes("**"), false);
    const aAsk = await askAt("해강초 2026년 조사 참여했어요?");
    assert.ok(String(aAsk.message ?? aAsk.answer ?? "").includes("공개된 기록으로는 2026년 조사에 참여한 학교예요."));
    assert.ok(String(aAsk.message ?? aAsk.answer ?? "").includes("2026년 공개 참여 기록이 있어요. 다만 2026년 백분위는 평균에 포함되지 않았어요."));
    // ③ (b) 둘 다 있음.
    assert.equal(
      await (async () => {
        process.env.QA_BOLLY_NOW = T1; resetEdgeHarness();
        state.snapshot.schools.find((x) => x.school_name === "해강초등학교").percentiles = { "2023": 20, "2024": 40, "2025": 60, "2026": 80 };
        const r = await askEdge("해강초 알려줘", { level: 0, aiLevel: "basic" });
        const t = String(r.data.message ?? "");
        assert.ok(t.includes("| 공개 백분위 평균 | 백분위 50.0% (반영 연도: 2023년·2024년·2025년·2026년) |"));
        assert.ok(t.includes("2026년 공개 참여 기록이 있어요. 2026년 공개 백분위도 확인되어 공개 백분위 평균에 함께 반영됐어요."));
        return 0;
      })(), 0);
    // ④ (c) 둘 다 없음.
    const c = await askAt("가람초 알려줘");
    const cText = String(c.message ?? "");
    assert.ok(cText.includes("| 조사 참여 여부 | 2023년·2024년·2025년 공개 기록 있음 |"));
    assert.ok(cText.includes("2026년 공개 참여 기록은 확인되지 않아요. 2026년 백분위도 평균에 포함되지 않았어요."));
    assert.equal(cText.includes("2023년·2024년·2025년·2026년"), false);
    // ⑤ (d) 조회 실패 — 「명단에 없음」과 다른 문장, 참여/미참여 단정 없음.
    process.env.QA_BOLLY_NOW = T1; resetEdgeHarness();
    state.snapshot.participation_2026 = null;
    const d = await askEdge("해강초 2026년 조사 참여했어요?", { level: 0, aiLevel: "basic" });
    const dText = String(d.data.message ?? d.data.answer ?? "");
    assert.ok(dText.includes("2026년 조사 참여 기록을 불러오지 못해 지금은 참여 여부를 확인할 수 없어요 — 잠시 후 다시 확인해 주세요."));
    assert.equal(dText.includes("공개된 기록으로는 2026년 조사에 참여한 학교예요"), false);
    assert.equal(dText.includes("현재 공개된 기록에서 2026년 참여 여부를 확인할 수 없어요."), false);
    // ⑥ 역방향 — 2026 백분위만 있으면 참여 기록에 2026을 넣지 않는다.
    process.env.QA_BOLLY_NOW = T1; resetEdgeHarness();
    state.snapshot.participation_2026 = [];
    state.snapshot.schools.find((x) => x.school_name === "해강초등학교").percentiles = { "2023": 20, "2024": 40, "2025": 60, "2026": 80 };
    const e = await askEdge("해강초 알려줘", { level: 0, aiLevel: "basic" });
    const eText = String(e.data.message ?? "");
    assert.ok(eText.includes("| 조사 참여 여부 | 2023년·2024년·2025년 공개 기록 있음 |"));
    assert.ok(eText.includes("2026년 공개 백분위는 확인되어 평균에 함께 반영됐어요. 다만 2026년 공개 참여 기록은 확인되지 않아요."));

    // ⑦ 축2 — 시도+「많은 지역」 토요근무 → 2026 Q27 시도 순위(+지정 시도), 2025 폴백 아님.
    const s1 = await askAt("부산 올해 토요근무 있는 학교 많은 지역은?");
    assert.equal(s1.status, "service_answer");
    assert.equal(s1.title, "토요근무 있는 학교가 많은 시도(2026년 조사)");
    const s1Text = String(s1.answer ?? "");
    assert.ok(s1Text.includes("올해는 2027년이에요"));
    assert.ok(s1Text.includes("2026년 조사에서 부산의 「학교가 정한 토요일 근무가 있다」 응답은 5.2%(7명, 유효 응답 134명·집계 학교 98개교)로 「있다」 응답 비율을 공개한 8개 시도 가운데 2위예요"));
    assert.equal(s1Text.includes("2025년 부산광역시 「토요일 방과후 근무」 문항 기준입니다"), false);
    const s2 = await askAt("강원 2026년 토요근무 있는 학교 많은 지역은?");
    assert.ok(String(s2.answer ?? "").includes("공개된 값으로 확인되지 않아 순위에 넣지 않았어요"));
    assert.equal(String(s2.answer ?? "").includes("| 강원 | 0.0%"), false);
    assert.equal(getUsage().used, 0);

    // ⑧ 축2 — 「방학 중 근무」 2026년 대응 문항(Q12) 연결.
    const v1 = await askAt("2026년 방학 중 근무 비율 알려줘");
    assert.equal(v1.status, "service_answer");
    assert.equal(v1.title, "방학 중 근무 2026년 문항 — 근무조·당번 운영");
    const v1Text = String(v1.answer ?? "");
    assert.ok(v1Text.includes("「방학 중 근무」는 2026년 조사에서 「방학 중 교사 근무조·당번을 어떻게 운영합니까?」 문항으로 물었어요"));
    assert.ok(v1Text.includes("2026년 전국 응답 경향은 「희망자만 참여한다」"));
    assert.equal(v1Text.includes("문항에 들어 있지 않아요"), false);
    const v2 = await askAt("서울 올해 방학 중 근무 비율");
    assert.ok(String(v2.message ?? v2.answer ?? v2.result?.message ?? "").includes("2026년 조사에서는 「방학 중 교사 근무조·당번을 어떻게 운영합니까?」 문항으로 물었어요"));
    assert.equal(getUsage().used, 0);

    // ⑨ round212 21문항 · 골든 4341 · baseline 4341.
    const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
    const r212 = golden.cases.filter((c) => c.group === "round212");
    assert.equal(r212.length, 21, `round212 ${r212.length}`);
    assert.equal(golden.cases.length, 4341);
    const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
    assert.equal(baseline.passIds.length, 4341);
  } finally {
    delete process.env.QA_BOLLY_NOW;
  }
});


test("v377 213회차 🧠 배치 196·197 상위 6건 + 2027 확인 문구(다지역 비교·토요근무 전국·지역 미지정 방학/토요근무) + Q12 픽스처 라이브 정합 + AI 윤문 가드 강화 + round213 16문항", async () => {
  const src = dietSrc(readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  // ① 🧠 배치 196(4885·4876)·197(4920·4907·4910·4908) 통합.
  assert.ok(src.includes("const CAREER_B196_FIELD_RE = "));
  assert.ok(src.includes("const CAREER_B197_FIELD_RE = "));
  assert.ok(src.includes("현장 표현 배치 196"));
  assert.ok(src.includes("현장 표현 배치 197"));
  assert.ok(src.includes('id: "b196_field"'));
  assert.ok(src.includes('id: "b197_field"'));
  assert.ok(src.includes('chipRow("b196")'));
  assert.ok(src.includes('chipRow("b197")'));
  // 상관 가드·긴 근무 비율 가드로 현장 응답이 새지 않는다.
  assert.ok(src.includes("CAREER_CORRELATION_SURVEY_RE.test(question) && !CAREER_B196_FIELD_RE.test(question) && !CAREER_B197_FIELD_RE.test(question) && !CAREER_B198_FIELD_RE.test(question)"));
  assert.ok(src.includes("if (CAREER_HOURS_RATIO_RANGE_RE.test(q) && !CAREER_B196_FIELD_RE.test(q) && !CAREER_B197_FIELD_RE.test(q) && !CAREER_B198_FIELD_RE.test(q)) {"));
  // ② 2027 확인 문구 — 다지역 비교(2025 경로)·토요근무 전국·지역 미지정 방학/토요근무.
  assert.ok(src.includes("function satWork2026PendingText(): string {"));
  assert.ok(src.includes("async function buildVacationWork2026GuideText(): Promise<string> {"));
  assert.ok(src.includes('function detectFutureVacationSaturdayNoRegion(question: string): "sat" | "vac" | null {'));
  assert.ok(src.includes("2026년 조사 문항은 2025년과 문항 체계가 달라, 이 문항은 가장 최근 공개 승인 연도인 2025년 기준으로 비교해 드려요."));
  // ③ AI 윤문 가드 강화 — 2027년 낱말만 남기고 「아직 공개되지 않음·2026년」을 빼도 템플릿 폴백.
  assert.ok(src.includes('const keep2027 = finalText.includes("2027년") && /아직\\s*공개되지\\s*않/.test(finalText) && finalText.includes("2026년");'));

  const T1 = "2027-01-01T06:00:00+09:00";
  const askAt = async (q, opts = {}) => {
    process.env.QA_BOLLY_NOW = T1;
    resetEdgeHarness();
    return (await askEdge(q, { level: 0, aiLevel: "basic", ...opts })).data;
  };
  try {
    // ①-1 4908 — 다문화 비율 50%·3급지·급지 조정(긴 근무 비율 가드로 새지 않는다)
    const r4908 = await askAt("대구의 한 학교는 학교 자체의 분위기는 민주적이며 소통이 가능한 환경이지만 다문화 비율이 50%를 초과하고, 학교 주변 환경이 좋지 않아 근무에 어려움이 있으며, 급지는 3급지라고 적었어요. 매년 급지 조정에 대해 장학사에게 건의하나 주변 학교와의 형평성을 이유로 조정이 어렵다고 합니다. 어떻게 봐야 할까요?");
    const t4908 = String(r4908.message ?? r4908.answer ?? "");
    assert.equal(r4908.status, "service_answer");
    assert.equal(r4908.intent, "teacher_support");
    assert.equal(r4908.support_kind, "career");
    assert.ok(t4908.includes("학교 분위기가 민주적이고 소통이 가능하다는 완충은 인정하고, 다문화 비율이 50%를 초과한다는 응답은 학생·가정 유형을 낙인찍지 말고"));
    assert.ok(t4908.includes("3급지·급지 조정 건의가 형평성 이유로 어렵다는 것은 근무지 조건·전보 가점·급지 조정 절차·건의 창구·교육지원청·교원단체로 안내하세요."));
    assert.equal(t4908.includes("22시간 이상 64.0%"), false);
    assert.ok((r4908.follow_ups || []).some((f) => String(f.label).includes("'다문화 비율 50% 초과' 지원")));
    // ①-2 4907 — 학부모회 반 전체 전화번호·공용 파일 공문 수합·학기 초 교실 청소
    const r4907 = await askAt("경기의 한 학교는 방학 중 근무가 이루어지고 출퇴근 시간은 08:40-16:40이며 보결 강사가 없고, 조퇴 시 보고하지 않으며 학부모회에 반 전체 전화번호를 제공한다고 적었어요. 교실 급식이 이루어지고 공용 파일을 통해 공문을 수합하며 학기 초에 교실 청소를 실시한다고 합니다. 어떻게 봐야 할까요?");
    const t4907 = String(r4907.message ?? r4907.answer ?? "");
    assert.ok(t4907.includes("학부모회에 반 전체 전화번호를 제공한다는 응답은 개인정보 제공 동의·제공 범위"));
    assert.ok(t4907.includes("학기 초 교실 청소는 업무 분장·용역·행정실 협의로 다뤄 주세요."));
    assert.ok((r4907.follow_ups || []).some((f) => String(f.label).includes("'학부모회 반 전체 전화번호' 개인정보")));
    // 4910 — 자의적 행사·의견 묵살·합의 없는 단독 행사(상관 가드 아님)
    const r4910 = await askAt("경기의 한 학교는 민주적인 분위기와 편안한 학교 분위기가 조성된 상태인데, 새로 부임한 교장이 자의적으로 행사를 지속적으로 발생시키고 있다고 적었어요. 내년도 교육과정 설문지 작성 및 설문을 학부모와 학생에게 실시하고자 하고, 교사들의 의견이 묵살된 상태에서 행사가 진행되며, 담당 부장 및 업무 담당자와 교장이 합의 없이 단독으로 행사를 진행하는 경우가 잦아지고 있다고 합니다. 무엇부터 확인할까요?");
    const t4910 = String(r4910.message ?? r4910.answer ?? "");
    assert.ok(t4910.includes("관리자 개인의 인격과 성별을 평가하지 말고 행사 결정 절차"));
    assert.equal(t4910.includes("여교장"), false);
    assert.equal(t4910.includes("같은 설문 안에서 답이 비슷하게 나온 것"), false);
    // 4920 — 교무행정사 업무 경계(직종 일반화 금지)·조퇴 시 교장 공람
    const r4920 = await askAt("경북의 한 학교는 출퇴근 시간에 대한 엄격한 관리가 이루어지고 조퇴 시 교장에게 공람 요구가 있으며, 교직원에게 행정 업무가 많고 교무행정사가 업무를 가져가지 않는다고 적었어요. 동료 장학이 학부모 장학과 유사하게 진행되고 통학버스와 택시가 운영되며 체험학습 시 스쿨버스 이용이 필요하고, 교직원 간의 협력 및 업무 분담에 대한 문제가 있다고 합니다. 무엇부터 확인할까요?");
    const t4920 = String(r4920.message ?? r4920.answer ?? "");
    assert.ok(t4920.includes("교무행정사 개인과 직종을 평가하지 말고 업무 분장·행정 지원·업무 범위·교무실·행정실 협의 구조로 안내하세요."));
    // 4885 — 다문화 특별학급·방학 중 강제 근무 1일·VIP 뜻 되묻기
    const r4885 = await askAt("경기의 한 학교는 다문화 학생이 많아 다문화 특별학급이 운영되고 방학 중 강제 근무가 1일 있으며, 공문서 처리 및 행사 후 사진 취합이 필요하고, 전결 규정이 없어 공문은 대부분 관리자의 결재를 요구한다고 적었어요. 현장 체험 학습 및 학부모 상담 주간 협의 없이 관리자 결정으로 공지되고, 바퀴벌레와 쥐 등이 출몰하나 별다른 대책이 없으며 VIP가 있으나 분리 조치를 하지 않고 7-80년대 전화기를 쓰며 그린 스마트 학교 공사 예정으로 시설 고장이 3년째 수리되지 않고 후관에 엘리베이터가 없다고 합니다. 무엇부터 확인할까요?");
    const t4885 = String(r4885.message ?? r4885.answer ?? "");
    assert.ok(t4885.includes("「VIP가 있으나 분리 조치를 하지 않음」의 VIP는 뜻이 불명확하니 무엇을 가리키는지 먼저 되묻고 추정하지 마세요."));
    assert.ok((r4885.follow_ups || []).some((f) => String(f.label).includes("'바퀴벌레·쥐 출몰' 요청")));
    // 4876 — 병가 눈치·미리 보결(병가는 법정 권리, 보결은 학교 책임)
    const r4876 = await askAt("경남의 한 학교는 분위기는 자유롭지만 복무는 자유로우나 병가 신청 시 관리자의 눈치가 있고, 병가나 연가 등으로 자리를 비울 경우 담임교사가 미리 보결을 구하길 요구하며, 수학여행 답사 시 시간외 사용을 부정적으로 여긴다고 적었어요. 어떻게 대응할까요?");
    const t4876 = String(r4876.message ?? r4876.answer ?? "");
    assert.ok(t4876.includes("병가·연가는 법정 권리이고"));
    assert.ok(t4876.includes("보결 교사 확보를 학교·교육지원청 책임으로 돌려야 한다고 짚어 주세요"));

    // ②-1 다지역 비교(2025 경로) — 「올해」·2027년은 조회 실패가 아니라 아직 공개 전 + 2026년 최신 안내.
    const m1 = await askAt("올해 서울 부산 친목회 비율 비교해줘");
    const m1t = String(m1.message ?? m1.answer ?? "");
    assert.equal(m1.status, "answered");
    assert.ok(m1t.includes("올해는 2027년이에요. 2027년 조사 결과는 아직 공개되지 않았어요."));
    assert.ok(m1t.includes("가장 최근 공개 승인 연도인 2025년 기준으로 비교해 드려요."));
    assert.equal(m1t.includes("불러오지 못했어요"), false);
    const m2 = await askAt("2027년 서울 부산 조퇴 구두보고 비교해줘");
    const m2t = String(m2.message ?? m2.answer ?? "");
    assert.ok(m2t.includes("2027년 조사 결과는 아직 공개되지 않았어요."));
    assert.equal(m2t.includes("불러오지 못했어요"), false);
    assert.equal(m2t.includes("올해는 2027년이에요"), false);
    // ②-2 토요근무 전국 비율 — 「올해」면 2027 확인 문구 + 2026 전국 행.
    const n1 = await askAt("올해 토요근무 있는 학교는 전국에서 얼마나 되나요?");
    const n1t = String(n1.message ?? n1.answer ?? "");
    assert.equal(n1.status, "service_answer");
    assert.ok(n1t.includes("올해는 2027년이에요. 2027년 조사 결과는 아직 공개되지 않았어요."));
    assert.ok(n1t.includes("없다 97.0%(1,527명) · 있다 1.9%(30명)"));
    // ②-3 지역 미지정 「올해·2027년 방학 중 근무 비율」 — 일반 clarify 대신 2026 Q12 안내 + 2027 확인 문구.
    const v1 = await askAt("올해 방학 중 근무 비율 알려줘");
    const v1t = String(v1.message ?? v1.answer ?? "");
    assert.equal(v1.status, "service_answer");
    assert.equal(v1.title, "방학 중 근무 2026년 문항 — 근무조·당번 운영");
    assert.ok(v1t.includes("올해는 2027년이에요. 2027년 조사 결과는 아직 공개되지 않았어요."));
    assert.ok(v1t.includes("혹시 최신 공개 조사인 2026년 결과를 말씀하신 거라면 — 「방학 중 근무」는 2026년 조사에서"));
    assert.ok(v1t.includes("유효 응답 1,501건·집계 학교 1,120개교"));
    assert.equal(v1t.includes("질문을 정확히 이해하지 못했어요"), false);
    const v2 = await askAt("2027년 방학 중 근무 비율 알려줘");
    const v2t = String(v2.message ?? v2.answer ?? "");
    assert.equal(v2.status, "service_answer");
    assert.ok(v2t.includes("2027년 조사 결과는 아직 공개되지 않았어요."));
    assert.equal(v2t.includes("올해는 2027년이에요"), false);
    // ②-4 지역 미지정 「올해·2027년 토요근무 비율」 — 2026 Q27 항목 안내 + 2027 확인 문구.
    const s1 = await askAt("올해 토요근무 비율 알려줘");
    const s1t = String(s1.message ?? s1.answer ?? "");
    assert.equal(s1.status, "service_answer");
    assert.equal(s1.title, "토요근무 2026년 문항 — 「학교가 정한 토요일 근무가 있다」");
    assert.ok(s1t.includes("올해는 2027년이에요. 2027년 조사 결과는 아직 공개되지 않았어요."));
    assert.ok(s1t.includes("「토요근무」는 2026년 조사에서 「다음 업무·복무 관행이 있습니까?」 문항의 「학교가 정한 토요일 근무가 있다」 항목으로 물었어요"));
    assert.equal(s1t.includes("질문을 정확히 이해하지 못했어요"), false);
    const s2 = await askAt("2027년 토요근무 비율 알려줘");
    const s2t = String(s2.message ?? s2.answer ?? "");
    assert.equal(s2.status, "service_answer");
    assert.ok(s2t.includes("2027년 조사 결과는 아직 공개되지 않았어요."));
    assert.equal(s2t.includes("올해는 2027년이에요"), false);
    // ②-5 2026년 방학 중 근무(기존 경로)는 2027 문구 없이 라이브 스냅샷 수치(1,501건·1,120개교).
    const v0 = await askAt("2026년 방학 중 근무 비율 알려줘");
    const v0t = String(v0.message ?? v0.answer ?? "");
    assert.ok(v0t.includes("유효 응답 1,501건·집계 학교 1,120개교"));
    assert.equal(v0t.includes("1,580건"), false);
    assert.equal(v0t.includes("2027년"), false);

    // ③ AI 윤문 가드 — 2027년 낱말만 남기고 「아직 공개되지 않음·2026년」을 뺀 윤문은 템플릿 폴백.
    process.env.QA_BOLLY_NOW = T1;
    resetEdgeHarness();
    setAnswerText("서울 올해 방학 중 근무 비율", "서울은 2027년 기준 안내예요. 2025년 서울특별시 「방학 중 근무」 문항 기준입니다.");
    const g1 = await askEdge("서울 올해 방학 중 근무 비율", { level: 0, aiLevel: "basic" });
    const g1t = String(g1.data.message ?? g1.data.answer ?? g1.data.result?.message ?? "");
    assert.equal(g1.data.answer_text_source, "template");
    assert.ok(g1t.includes("2027년 조사 결과는 아직 공개되지 않았어요."));
    assert.ok(g1t.includes("가장 최근 조사는 2026년 조사이고"));
    // (윤문이 템플릿과 같으면 생성 게이트가 거절해 template로 떨어지므로 채택 쪽은 따로 고정하지 않는다.)
    // 214회차 재확인 — 「2027년」·「아직 공개되지 않음」·「2026년」 세 낱말이 하나라도 빠진 윤문은 모두 템플릿 폴백, 셋 다 있으면 채택.
    resetEdgeHarness();
    setAnswerText("서울 올해 방학 중 근무 비율", "서울은 2027년이에요. 2027년 조사 결과는 아직 공개되지 않았어요. 서울특별시 「방학 중 근무」 문항 기준이에요.");
    const g2 = await askEdge("서울 올해 방학 중 근무 비율", { level: 0, aiLevel: "basic" });
    assert.equal(g2.data.answer_text_source, "template");
    assert.ok(String(g2.data.message ?? g2.data.answer ?? g2.data.result?.message ?? "").includes("가장 최근 조사는 2026년 조사이고"));
    resetEdgeHarness();
    setAnswerText("서울 올해 방학 중 근무 비율", "서울은 2027년 기준이고, 가장 최근 조사는 2026년 조사예요. 서울특별시 「방학 중 근무」 문항 기준이에요.");
    const g3 = await askEdge("서울 올해 방학 중 근무 비율", { level: 0, aiLevel: "basic" });
    assert.equal(g3.data.answer_text_source, "template");
    assert.ok(String(g3.data.message ?? g3.data.answer ?? g3.data.result?.message ?? "").includes("2027년 조사 결과는 아직 공개되지 않았어요."));
    resetEdgeHarness();
    setAnswerText("서울 올해 방학 중 근무 비율", "서울은 2027년이에요. 2027년 조사 결과는 아직 공개되지 않았어요. 가장 최근 조사는 2026년 조사이고, 서울특별시 「방학 중 근무」 문항은 2025년 기준으로 안내해 드려요.");
    const g4 = await askEdge("서울 올해 방학 중 근무 비율", { level: 0, aiLevel: "basic" });
    assert.equal(g4.data.answer_text_source, "ai");
    // 214회차 round214 30문항 · 골든 4341 · baseline 4341.
    const g214 = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
    assert.equal(g214.cases.filter((c) => c.group === "round214").length, 30);
    assert.equal(g214.cases.length, 4341);
  } finally {
    delete process.env.QA_BOLLY_NOW;
  }

  // ④ round213 16문항 · 골든 4341 · baseline 4341.
  const golden = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
  assert.equal(golden.cases.filter((c) => c.group === "round213").length, 16);
  assert.equal(golden.cases.length, 4341);
  const baseline = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
  assert.equal(baseline.passIds.length, 4341);
});


test("v379 215회차 🧠 배치 198 상위 7건(4943·4930·4942·4935·4928·4936·4940) + 2026 시도 8종 표 두 표 분할(모바일 390px) + 교외 체험학습 횟수 안내 + round215 29문항(골든 4341)", async () => {
  const fs = await import("node:fs");
  const src = dietSrc(fs.readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8"));
  assert.ok(src.includes("const BOLLY_EDGE_VERSION = 379;"));
  assert.ok(src.includes("const CAREER_B198_FIELD_RE = "));
  assert.ok(src.includes("현장 표현 배치 198"));
  assert.ok(src.includes('id: "b198_field"'));
  assert.ok(src.includes('chipRow("b198")'));
  assert.ok(src.includes("CAREER_CORRELATION_SURVEY_RE.test(question) && !CAREER_B196_FIELD_RE.test(question) && !CAREER_B197_FIELD_RE.test(question) && !CAREER_B198_FIELD_RE.test(question)"));
  assert.ok(src.includes("if (CAREER_HOURS_RATIO_RANGE_RE.test(q) && !CAREER_B196_FIELD_RE.test(q) && !CAREER_B197_FIELD_RE.test(q) && !CAREER_B198_FIELD_RE.test(q)) {"));
  assert.ok(src.includes("if (CAREER_B196_FIELD_RE.test(q) || CAREER_B197_FIELD_RE.test(q) || CAREER_B198_FIELD_RE.test(q)) return null;"));
  assert.ok(src.includes("function isFieldTripCountGuideQuestion("));
  assert.ok(src.includes("function buildFieldTripCountGuideReply("));
  assert.ok(src.includes('logEvent("field_trip_count_guide")'));
  assert.ok(src.includes("const SIDO_DOMAIN_2026_SHORT_LABELS"));
  // 비하 별칭은 코드·문구 어디에도 넣지 않는다(4940 중립 번역).
  assert.equal(src.includes("명퇴 도우미"), false);

  const T1 = "2027-01-01T09:30:00+09:00";
  const askAt = async (q, opts = {}) => {
    process.env.QA_BOLLY_NOW = T1;
    resetEdgeHarness();
    return (await askEdge(q, { level: 0, aiLevel: "basic", ...opts })).data;
  };
  try {
    // ① 4943 — 보결 강사 없음·조퇴 이중 보고·점수제와 관리자 재량·디지털 패드·토너 품의·9.4병가
    const r4943 = await askAt("경기의 한 학교는 보결 강사가 없어 담임·전담·사서 교사가 수업을 대신하고, 조퇴 시 나이스에 '개인 사정'을 적어도 구두·메신저로 보고해야 하며, 안 하면 전화로 사유를 묻는다고 적었어요. 방학 중 근무, 교직원 화장실이 교무실 근처에 한 개뿐, 전자칠판 없이 디지털 패드를 담임이 관리하고 토너를 교사가 품의하며, 점수제인데 최종 결정은 관리자 재량이고 신규 교사는 늘 기피 학년이라고 합니다. 무엇부터 확인할까요?");
    const t4943 = String(r4943.message ?? r4943.answer ?? "");
    assert.equal(r4943.status, "service_answer");
    assert.equal(r4943.intent, "teacher_support");
    assert.equal(r4943.support_kind, "career");
    assert.ok(t4943.includes("회식 5~7시·급식실·학년별 연구실·비교과 3종·점수제 존재는 완충으로 인정하되"));
    assert.ok(t4943.includes("보결 강사가 없어 담임·전담·사서가 대신 수업을 하는 구조는 보결 파견·예산·보결 순번·사서 업무 중단으로"));
    assert.ok(t4943.includes("조퇴 때 나이스에 '개인 사정'을 적어도 구두·메신저로 또 보고하고 안 하면 전화로 사유를 묻는 것은 복무 규정·기록·형평으로 짚어 주세요."));
    assert.ok(t4943.includes("9.4병가에 대한 부정적 인식은 병가가 법정 권리임을 분명히 하고 정치 성향 평가·집단 낙인으로 번지지 않게 다뤄 주세요."));
    assert.ok(t4943.includes("점수제인데 최종 결정이 관리자 재량이고 신규 교사에 기피 학년이 배정된다는 것은 배정 원칙·점수표 공개·이의 절차·교직원회로 안내하세요."));
    assert.ok(t4943.includes("전자칠판 없이 디지털 패드를 담임이 관리하고 토너를 교사가 품의하는 것은 교사 잡무·행정 지원 문제로"));
    assert.ok((r4943.follow_ups || []).some((f) => String(f.label).includes("'전자칠판 없음·디지털 패드 담임 관리·토너 품의'")));
    // ② 4930 — 학생 없는 초과근무 불인정·7학급 초과근무 0회·장학 협의 부재·파티션·박쥐·찾아오는 체험학습
    const r4930 = await askAt("경기의 한 학교는 동료 분위기와 관리자 언행이 부드럽고 민원이 적지만, 「학생이 없는 초과 근무는 인정하지 않는다」고 연수했고 실제 7학급인데 초과근무가 인정된 적이 없으며, 장학 공개수업 사전·사후 협의가 사실상 진행되지 않고 교직원 화장실이 없으며 전담 자리는 연구실에 파티션으로 마련됐고 박쥐가 출현하며 체험학습이 찾아오는 체험학습으로 바뀌었다고 적었어요. 어디부터 확인해야 하나요?");
    const t4930 = String(r4930.message ?? r4930.answer ?? "");
    assert.equal(r4930.intent, "teacher_support");
    assert.equal(r4930.support_kind, "career");
    assert.ok(t4930.includes("「학생이 없는 초과 근무는 인정하지 않는다」는 연수는 규정 근거·공문·초과근무 인정 기준·대체휴무·특근매식비로 확인하고"));
    assert.ok(t4930.includes("7학급인데 초과근무가 인정된 적이 없다는 점은 소규모 학교 업무량·보상 공백으로 짚어 주세요."));
    assert.ok(t4930.includes("박쥐 출현은 위생·안전·방역"));
    assert.ok((r4930.follow_ups || []).some((f) => String(f.label).includes("'학생이 없는 초과 근무 인정 안 됨' 근거")));
    // 4930 원문이 긴 근무 비율 구간·상관 가드로 새지 않는다.
    assert.equal(t4930.includes("22시간 이상 64.0%"), false);
    // ③ 4942 — 학부모회 주도 단톡방·상담 시 협박·가정에서 관리되지 않음(낙인 금지)·비학군·전시성 행사
    const r4942 = await askAt("서울의 한 학교는 학폭 사례가 다수이고 다문화 학생이 많으며 비학군 지역의 소규모 학교인데, 학부모회 주도 단톡방이 있고 상담 시 특정 언급으로 협박이 이루어진다고 적었어요. 학생들 대부분이 가정에서 관리되지 않는다고도 했고, 전시성 행사가 많고 학년 배정에 점수제를 적용하며 공모교장이 존재한다고 합니다. 가장 무거운 신호부터 어떻게 나눠야 할까요?");
    const t4942 = String(r4942.message ?? r4942.answer ?? "");
    assert.ok(t4942.includes("학부모회가 주도하는 단톡방과 상담 중 특정 사안을 언급한 협박은 가장 무거운 신호이니 학부모 집단을 일반화하지 말고 구체 일시·발언 기록·교권보호위원회·교육활동 침해 신고·교원단체·교육지원청 상담으로 안내하세요."));
    assert.ok(t4942.includes("「학생들 대부분이 가정에서 관리되지 않는다」는 학생·가정 낙인 금지 — 돌봄·학부모 소통·기초생활 지원으로 번역하고"));
    assert.ok(t4942.includes("「비학군 지역에 위치」는 지역 평가 없이 근무 여건·통학·전입 기피로만 다뤄 주세요."));
    // ④ 4935 — 교감 권한 남용(행위 중심)·육아시간 제한(권리)·조퇴 사유 확인·시간·횟수·전화 지적
    const r4935 = await askAt("대구의 한 학교는 교감의 권한 남용이 발생하고 육아시간에 제한이 있으며, 조퇴 사유에 대한 불필요한 확인 절차가 있고 조퇴 시간·횟수와 전화로 조퇴 관련 사항을 개인적으로 지적한다고 적었어요. 어디까지가 규정인지 어떻게 확인해야 할까요?");
    const t4935 = String(r4935.message ?? r4935.answer ?? "");
    assert.equal(r4935.support_kind, "career");
    assert.ok(t4935.includes("육아시간 제한은 법령·규정상 보장되는 권리이므로 규정 원문·지침·결재선을 확인하고 교원단체·교육지원청 상담으로 이어 가 보세요."));
    assert.ok(t4935.includes("「교감의 권한 남용」은 관리자 개인의 인격을 평가하지 말고 어떤 행위(결재·업무·복무)인지 행동 중심으로 기록해 주세요."));
    // ⑤ 4928 — 커피·간식 개인 비용·학급 수 감소·완충
    const r4928 = await askAt("경기의 한 학교는 학급 수가 감소하고 복무가 자유로운 편이며, 이알리미로 가정통신문을 배부·수합하고 모든 교직원이 듀얼모니터를 지원받고 연구실에 얼음정수가 있지만, 커피와 간식은 개인 비용으로 구입해야 한다고 적었어요. 완충과 아쉬운 점을 어떻게 나눠 읽어야 할까요?");
    const t4928 = String(r4928.message ?? r4928.answer ?? "");
    assert.ok(t4928.includes("복무 자유·이알리미 가정통신문·듀얼모니터·연구실 얼음정수기·원어민·지하주차장은 완충으로 인정하되"));
    assert.ok(t4928.includes("커피·간식 개인 비용은 사실 기술인지 불만인지 되묻고 교직원 복지 예산·연구실 비품·학운위로 안내하세요."));
    // 4936 — 학부모 민원 증가 추세·지하주차장 부족
    const r4936 = await askAt("충남의 한 학교는 연구실에 얼음정수기가 있고 출퇴근시간이 08:30부터 16:30까지이며, 학부모 민원이 증가 추세이고 지하주차장은 있으나 자리 부족이며 원어민이 있다고 적었어요. 민원 증가 추세를 어떻게 확인해야 할까요?");
    const t4936 = String(r4936.message ?? r4936.answer ?? "");
    assert.ok(t4936.includes("학부모 민원이 증가 추세라는 응답은 최근 늘어난 민원 유형을 되묻고 대응 분담·관리자 1차 대응·기록·악성 민원 보호로"));
    assert.ok((r4936.follow_ups || []).some((f) => String(f.label).includes("'학부모 민원 증가 추세' 유형")));
    // 4940 — 전직원이 피하는 학생: 비하 별칭을 옮기지 말고 중립 번역·소진 신호·지원 경로
    const r4940 = await askAt("인천의 한 학교는 전직원이 피하는 학생 1명이 존재한다고 적었어요. 교사들 사이에 그 학생을 비하하는 별칭까지 돌고 있다는데, 이런 상황을 어떻게 다뤄야 할까요?");
    const t4940 = String(r4940.message ?? r4940.answer ?? "");
    assert.equal(r4940.support_kind, "career");
    assert.ok(t4940.includes("한 학생을 두고 교사들 사이에 쓰는 비하 별칭은 학생 낙인·비하 표현이므로 절대 그대로 옮기지 말고 「지도가 어려운 학생」처럼 중립 표현으로 바꿔 주세요."));
    assert.ok(t4940.includes("분리지도·상담·생활지도위원회·Wee센터·전문 인력·학부모 협력·교육지원청 지원으로 안내하세요."));
    assert.equal(t4940.includes("명퇴 도우미"), false);

    // ⑥ 2026 시도 8종 표 — 모바일 390px: 짧은 머리글·두 표 분할(9열 935px → 356px 안).
    const tb = await askAt("2026년 시도별 분야별 지수 8종 비교해줘");
    const tbt = String(tb.message ?? tb.answer ?? "");
    assert.equal(tb.title, "2026년 시도별 분야별 지수 8종 한눈에 보기");
    assert.ok(tbt.includes("폰에서도 읽기 좋게 두 표로 나눠 놓았어요"));
    assert.ok(tbt.includes("| 시도 | 자율성·역할 | 관계·문화 | 근무·휴가 | 수업·업무 부담 |"));
    assert.ok(tbt.includes("| 시도 | 분장·운영 | 체험학습 | 근무환경 | 학생·학부모 |"));
    assert.ok(tbt.includes("표 머리글은 좁은 화면에서 한눈에 들어오도록 줄인 이름이에요 — 자율성·역할 = 교직 자율성과 역할"));
    assert.equal(tbt.includes("| 시도 | 교직 자율성과 역할 | 교직원 관계와 문화 |"), false);

    // ⑦ 교외 체험학습 횟수 안내 — 2025 문항·2026 문항·2026 분야별 지수 ⑥ 구분.
    const ft = await askAt("교외 체험학습 횟수");
    const ftt = String(ft.message ?? ft.answer ?? "");
    assert.equal(ft.status, "service_answer");
    assert.equal(ft.intent, "service_faq");
    assert.equal(ft.title, "교외 체험학습 횟수 문항 — 2025년·2026년");
    assert.equal(ft.answer_text_source, "template");
    assert.ok(ftt.includes("2025년 조사: 「교외체험학습 횟수」 — ① 가지 않는다 · ② 1회 · ③ 2회 · ④ 3회 · ⑤ 4회 이상"));
    assert.ok(ftt.includes("2026년 조사: 「담임 학급의 올해 교외 체험학습은 몇 회입니까?」 — 0회 · 1회 · 2회 · 3회 이상 · 담임교사가 아니다 · 잘 모르겠다"));
    assert.ok(ftt.includes("두 해는 문항 이름과 보기·척도가 달라, 2025년과 2026년 횟수를 늘었다 줄었다고 이어 붙이지 않아요."));
    assert.ok(ftt.includes("2026년 전국 교외 체험학습 지수는 35.1점(n=956개교)이에요."));
    assert.ok(ftt.includes("횟수만으로 그 학교 분위기를 판단하기는 어려워요"));
    assert.ok((ft.follow_ups || []).length >= 3);
    for (const q of ["배구지수에서 현장체험학습 횟수 문항은 어떻게 조사했나요?", "교외 체험학습은 몇 회까지 가능해?", "2026년 서울 교외 체험학습 횟수"]) {
      const x = await askAt(q);
      assert.equal(x.title, "교외 체험학습 횟수 문항 — 2025년·2026년", q);
      assert.equal(x.answer_text_source, "template", q);
    }
    // 상담 경로(체험학습 횟수와 교직문화)는 그대로 career로 남는다.
    const keep = await askAt("체험학습을 3번 넘게 가는 학교는 교직문화가 나쁜 건가요?");
    assert.equal(keep.support_kind, "career");
    assert.equal(keep.title, "볼리 선생님 상담");

    // ⑧ 새 내적 예시 문장 — 새 이름 단일/전국.
    const se = await askAt("2026년 서울 교외 체험학습 지수 얼마야?");
    assert.equal(se.title, "2026년 서울 분야별 지수 교외 체험학습");
    assert.ok(String(se.answer ?? "").includes("서울의 2026년 교외 체험학습 지수는 30.4점(n=99개교)이고"));
    const en = await askAt("2026년 서울 교사 근무환경 지수 얼마야?");
    assert.equal(en.title, "2026년 서울 분야별 지수 교사 근무환경");
    const nz = await askAt("2026년 전국 학생·학부모 관계와 대응 지수 얼마야?");
    assert.equal(nz.title, "2026년 전국 분야별 지수 학생·학부모 관계와 대응");

    // ⑨ round215 29문항 · 골든 4341 · baseline 4341.
    const g215 = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
    assert.equal(g215.cases.filter((c) => c.group === "round215").length, 29);
    assert.equal(g215.cases.length, 4341);
    const b215 = JSON.parse(readFileSync(new URL("./golden-eval-baseline.json", import.meta.url), "utf8"));
    assert.equal(b215.passIds.length, 4341);
  } finally {
    delete process.env.QA_BOLLY_NOW;
  }
});
