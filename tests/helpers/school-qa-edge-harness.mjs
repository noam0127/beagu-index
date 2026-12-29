// 배구지수 AI Q&A Edge Function(beagu-school-qa-v1/index.ts)를 Node에서 직접 구동하는 시험용 하네스.
// (Deno 런타임 대신 Node 22의 TypeScript 타입 스트리핑으로 실제 index.ts·core.mjs를 import한다.)
//
// - 네트워크 호출은 전부 이 파일의 fetch 가로채기로 대신한다:
//     * Supabase RPC/REST → 합성 스냅샷(tests/fixtures/school-qa-synthetic-snapshot.json) 기반 응답
//     * Gemini generateContent → 시험이 지정한 "모의 AI JSON"(scriptedAiOutputs)
// - 실제 Gemini·운영 DB·운영 Edge에는 아무 요청도 보내지 않는다.
// - 여기서는 검증하지 못한다: 실제 모델의 해석 품질(프롬프트 준수). 그건 실제 배포 뒤 실측 과제다.
import { readFileSync } from "node:fs";
import {
  DOMAIN_INDEX_2026,
  DOMAIN_INDEX_2026_META,
  FULL_QUESTION_CATALOG,
  sidoStandardFromName,
} from "../../js/school-qa-core.mjs";

const SNAPSHOT_PATH = new URL("../fixtures/school-qa-synthetic-snapshot.json", import.meta.url);
export const BASE_SNAPSHOT = JSON.parse(readFileSync(SNAPSHOT_PATH, "utf8"));
const REGION_2026_PATH = new URL("../fixtures/school-qa-region-2026-synthetic.json", import.meta.url);
const REGION_2026_FIXTURE = JSON.parse(readFileSync(REGION_2026_PATH, "utf8"));
function asArray(v) { return Array.isArray(v) ? v : []; }

const ENTRY_BY_YEAR_ID = new Map();
for (const item of FULL_QUESTION_CATALOG) {
  for (const y of [2023, 2024, 2025, 2026]) {
    const entry = item.yearIds?.[y];
    if (entry?.id) ENTRY_BY_YEAR_ID.set(`${y}:${entry.id}`, { item, entry });
  }
}

const state = {
  snapshot: structuredClone(BASE_SNAPSHOT),
  aiOutputs: new Map(),
  answerTexts: new Map(),
  aiStatus: 200,
  answerTextStatus: 200,
  // 안내 문장(assistant_reply) 모의 출력. null이면 기본 정상 문장, 문자열이면 그대로 돌려준다.
  // 배열이면 호출 순서대로 하나씩 쓰고, 다 소진되면 마지막 값을 계속 돌려준다(재요청 시험용).
  assistantReply: null,
  assistantReplyIndex: 0,
  // 100회차 — 안내 문장(assistant_reply) 제공자 호출만 실패시키는 모의 상태 코드(예: 503). 기본 200.
  assistantStatus: 200,
  assistantPrompts: [],
  assistantPayloads: [],
  assistantSystems: [],
  // 101회차 — 백업 제공자(Groq) 모의 응답 상태. QA_AI_PROVIDER_ORDER에 groq이 들어 있을 때만 불린다.
  groqStatus: 200,
  groqReply: null,
  groqSystems: [],
  groqUsers: [],
  groqPrompts: [],
  answerPrompts: [],
  answerSystems: [],
  calls: [],
  lastPrompt: null,
  sessionLevel: 1,
  // 110회차 #761 — 보유 회원의 누적 포인트 레벨(beagu_member_level_v1). 기본 0.
  memberPointLevel: 0,
  // 참여코드 세션 종류: personal(개인 참여코드) | shared(공통참여코드)
  sessionAuthKind: "personal",
  // 2026 분야별 지수 RPC(beagu_domain50_member_read) 모의 상태: 200이 아니면 HTTP 오류
  domainRpcStatus: 200,
  domainMatrixSha256: "4a0631afddc3dfd796c5ddc1f6d3c1854177b1f1705978859f723a1b671cf693",
  admin: false,
  usage: { used: 0, limit: 5 },
  burstAllowed: true,
  // 171회차 #1843 — qa_get_question_bonus_v1 합성 반환값(오늘의 질문권 보너스 횟수). 기본 0.
  questionBonus: 0,
  handler: null,
  imported: false,
  authUser: "user-A",
  threads: [],
  threadMessages: [],
  messageSeq: 0,
};

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
}

function usageRow(allowed = true, remainingDelta = 0) {
  return {
    allowed,
    used_count: state.usage.used,
    remaining: Math.max(state.usage.limit - state.usage.used, 0),
    usage_date_kst: "2026-12-22",
    resets_at: "2026-12-22T14:59:59.000Z",
  };
}

function rpcResponse(name, args) {
  if (name === "beagu_participation_auth_v2" && args.p_action === "verify") {
    const authKind = state.sessionAuthKind === "shared" ? "shared" : "personal";
    return jsonResponse({ authKind, memberId: authKind === "personal" ? "00000000-0000-4000-8000-000000000010" : null,
      level: state.sessionLevel, expires_at: "2099-01-01T00:00:00Z" });
  }
  // 2026 분야별 지수 RPC — 개인 참여코드(personal) 세션의 Lv.1·2만 응답한다(실제 SQL 계약과 같은 게이트).
  if (name === "beagu_domain50_member_read") {
    if (state.domainRpcStatus !== 200) return jsonResponse({ message: "error" }, state.domainRpcStatus);
    const { p_token_hash: tokenHash, p_school: sid, p_level: level } = args;
    if (!/^[0-9a-f]{64}$/.test(String(tokenHash ?? "")) || ![1, 2].includes(level)) return jsonResponse(null);
    if (state.sessionAuthKind !== "personal") return jsonResponse(null); // 공통참여코드 세션은 null
    const values = state.snapshot.domain_index_2026?.[sid];
    if (!values || typeof values !== "object") return jsonResponse(null);
    const items = [];
    for (const def of DOMAIN_INDEX_2026) {
      const raw = values[def.key];
      if (typeof raw !== "string" || !/^(100[.]0|[0-9]{1,2}[.][0-9])$/.test(raw)) continue;
      items.push({
        key: def.key, value: raw, label: def.label, meaning: def.meaning,
        direction: DOMAIN_INDEX_2026_META.direction, topic: def.topic,
        scoring: {
          formula: DOMAIN_INDEX_2026_META.formula, release_version: DOMAIN_INDEX_2026_META.edition,
          weights: "equal_block", require_all: true, matrix_sha256: state.domainMatrixSha256,
        },
        approved_at: "2026-12-21T16:11:33.785796+00:00", status: "APPROVED", access_level: 1,
      });
    }
    if (items.length === 0) return jsonResponse(null);
    return jsonResponse({
      year: 2026, formula: DOMAIN_INDEX_2026_META.formula, edition: DOMAIN_INDEX_2026_META.edition,
      school: sid, level, items,
    });
  }
  if (name === "beagu_admin_active_mfa_session") return jsonResponse(state.admin === true);
  if (name.endsWith("_burst")) {
    return jsonResponse([{ allowed: state.burstAllowed, used_count: 1, retry_after_seconds: state.burstAllowed ? 0 : 30 }]);
  }
  if (name === "qa_get_question_bonus_v1") {
    // 171회차 #1843 —질문권 보너스 RPC. 실제 SQL처럼 정수(없으면 0)를 돌려준다.
    return jsonResponse(Number.isInteger(state.questionBonus) && state.questionBonus > 0 ? state.questionBonus : 0);
  }
  if (name === "qa_get_subject_daily_usage") {
    return jsonResponse([usageRow(state.usage.used < state.usage.limit)]);
  }
  if (name === "qa_consume_subject_daily_usage" || name === "qa_consume_daily_usage") {
    if (state.usage.used >= state.usage.limit) return jsonResponse([usageRow(false)]);
    state.usage.used += 1;
    return jsonResponse([usageRow(true)]);
  }
  if (name === "qa_refund_subject_daily_usage" || name === "qa_refund_daily_usage") {
    if (state.usage.used > 0) state.usage.used -= 1;
    return jsonResponse([usageRow(true)]);
  }
  if (name === "qa_public_school_rows") {
    const { p_year: year, p_sido: sido, p_sigungu: sigungu, p_item_id: itemId } = args;
    const key = `${year}:${itemId}`;
    const agg = state.snapshot.aggregates[key] ?? {};
    const sidoStd = sidoStandardFromName(sido) ?? sido;
    const regionSchools = state.snapshot.schools.filter((s) =>
      s.sido_standard === sidoStd && (!sigungu || String(s.address).includes(sigungu))
    );
    const totalKey = [sido, sigungu].filter(Boolean).join(" ");
    const total = state.snapshot.region_totals[totalKey] ?? state.snapshot.region_totals[sido] ?? null;
    const meta = ENTRY_BY_YEAR_ID.get(key);
    const responseKind = meta?.entry?.aggregation === "multi_selection" ? "multi_selection" : "single_mode";
    const rows = regionSchools
      .filter((s) => Array.isArray(agg[s.school_id]) && agg[s.school_id].length > 0)
      .map((s) => ({
        school_id: s.school_id,
        school_name: s.school_name,
        responses: agg[s.school_id],
        region_total_schools: total,
        tie_excluded_count: null,
        response_kind: responseKind,
      }));
    return jsonResponse(rows);
  }
  // 116회차(석담님 13:34 확정) — 홈 피드카드 역대 평균 RPC(beagu_home_feed_means_v1) 합성 mock.
  // 실제 SQL과 같은 의미: 2023~2026 공개 승인(0~100) 연도별 백분위의 연도 균등 평균, 없으면 missing.
  if (name === "beagu_home_feed_means_v1") {
    const ids = Array.isArray(args.p_school_ids) ? args.p_school_ids : [];
    const schools = ids.map((id) => {
      const sc = state.snapshot.schools.find((x) => x.school_id === id);
      const vals = []; const years = [];
      if (sc) {
        for (const y of [2023, 2024, 2025, 2026]) {
          const p = sc.percentiles?.[String(y)];
          if (typeof p === "number" && Number.isFinite(p) && p >= 0 && p <= 100) { vals.push(p); years.push(y); }
        }
      }
      if (vals.length === 0) return { id, mean: null, years: [], schoolCount: 0, status: "missing" };
      return { id, mean: vals.reduce((a, b) => a + b, 0) / vals.length, years, schoolCount: 1, status: "ready" };
    });
    return jsonResponse({ schema: 1, period: [2023, 2026], method: "available-year-mean-then-school-mean", schools, regions: [] });
  }
  if (name === "beagu_has_earned_challenge_visitor") return jsonResponse(true);
  if (name === "beagu_member_level_v1") return jsonResponse(state.memberPointLevel);
  if (name === "beagu_member_for_level_session_v1") return jsonResponse("00000000-0000-4000-8000-000000000010");
  return jsonResponse(null, 400);
}

async function mockFetch(url, init = {}) {
  const u = String(url);
  state.calls.push({
    url: u,
    method: init.method ?? "GET",
    body: typeof init.body === "string" ? init.body : null,
  });
  // 101회차 — 백업 제공자(Groq, OpenAI 호환 chat/completions) 모의. 제한된 근거 묶음(경량 프롬프트)이 오는지 기록한다.
  if (u.includes("api.groq.com")) {
    const body = JSON.parse(init.body);
    const msgs = Array.isArray(body.messages) ? body.messages : [];
    const sys = msgs.find((m) => m.role === "system")?.content ?? "";
    const usr = msgs.find((m) => m.role === "user")?.content ?? "";
    state.groqSystems.push(sys);
    state.groqUsers.push(usr);
    let usrPayload = {};
    try { usrPayload = JSON.parse(usr); } catch (_) { /* ignore */ }
    state.groqPrompts.push(typeof usrPayload.question === "string" ? usrPayload.question : "");
    if (state.groqStatus !== 200) {
      return jsonResponse({ error: { message: "rate_limit_exceeded", type: "tokens" } }, state.groqStatus);
    }
    const reply = typeof state.groqReply === "string"
      ? state.groqReply
      : (typeof usrPayload.faq_reference?.answer === "string" && usrPayload.faq_reference.answer.trim()
        ? usrPayload.faq_reference.answer
        : "교무실에서 쓰시는 인터넷이 좋다는 응답만으로 교실까지 잘 된다고 말할 수는 없어요. 교실 자료가 없으면 확인할 항목으로 남기는 게 좋겠어요.");
    return jsonResponse({ choices: [{ message: { content: reply } }] });
  }
  if (u.includes("generativelanguage.googleapis.com")) {
    const body = JSON.parse(init.body);
    const promptText = body.contents?.[0]?.parts?.[0]?.text ?? "{}";
    let userPayload = {};
    try {
      userPayload = JSON.parse(promptText);
    } catch (_) { /* ignore */ }
    // 안내 문장(assistant_reply) 요청은 카탈로그·허용 연도 목록을 담는다 — 고정 대체 문장을 돌려준다.
    if (userPayload && Array.isArray(userPayload.allowedYears)) {
      state.assistantPrompts.push(userPayload.question);
      state.assistantPayloads.push(userPayload);
      state.assistantSystems.push(body.systemInstruction?.parts?.[0]?.text ?? "");
      if (state.assistantStatus !== 200) {
        return jsonResponse({ error: { status: "UNAVAILABLE" } }, state.assistantStatus);
      }
      const fallbackReply = "질문을 정확히 이해하지 못했어요. 지역과 궁금한 항목을 나눠 다시 적어 주세요.";
      let reply;
      if (Array.isArray(state.assistantReply)) {
        reply = state.assistantReply.length > 0
          ? state.assistantReply[Math.min(state.assistantReplyIndex, state.assistantReply.length - 1)]
          : fallbackReply;
        state.assistantReplyIndex += 1;
      } else if (typeof state.assistantReply === "string") {
        reply = state.assistantReply;
      } else if (userPayload.faq_reference && typeof userPayload.faq_reference.answer === "string" && userPayload.faq_reference.answer.trim()) {
        // v239: SERVICE_FAQ 실시간 생성 경로는 모의 AI가 [참고 기준]을 기준으로 새로 쓴 안내문을 돌려준 것으로 시험한다.
        reply = userPayload.faq_reference.answer;
      } else {
        reply = fallbackReply;
      }
      return jsonResponse({ candidates: [{ content: { parts: [{ text: reply }] }, finishReason: "STOP" }] });
    }
    // 답변 문장 생성(answer text) 요청은 서버 템플릿(server_message)·검증 사실·링크 후보를 담는다.
    // 기본은 "{}" — 게이트가 거절해 기존 템플릿 message가 그대로 나간다(기존 시험 불변).
    if (userPayload && typeof userPayload.server_message === "string") {
      state.answerPrompts.push(userPayload);
      state.answerSystems.push(body.systemInstruction?.parts?.[0]?.text ?? "");
      if (state.answerTextStatus !== 200) {
        return jsonResponse({ error: { status: "UNAVAILABLE" } }, state.answerTextStatus);
      }
      const scriptedAnswer = state.answerTexts.get(userPayload.question);
      const text = scriptedAnswer === undefined ? "{}" : scriptedAnswer;
      return jsonResponse({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] });
    }
    state.lastPrompt = { system: body.systemInstruction?.parts?.[0]?.text ?? "", user: userPayload };
    if (state.aiStatus !== 200) {
      return jsonResponse({ error: { status: "UNAVAILABLE" } }, state.aiStatus);
    }
    const out = state.aiOutputs.get(userPayload.question);
    const text = out === undefined ? "{}" : (typeof out === "string" ? out : JSON.stringify(out));
    return jsonResponse({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] });
  }
  if (u.includes("/rest/v1/rpc/")) {
    const name = u.split("/rest/v1/rpc/")[1].split("?")[0];
    return rpcResponse(name, JSON.parse(init.body || "{}"));
  }
  if (u.includes("/rest/v1/beagu_level_sessions?")) {
    return jsonResponse([{
      access_level: state.sessionLevel,
      expires_at: "2099-01-01T00:00:00Z",
      identity_visitor_id: null,
      identity_campaign: null,
      member_id: "00000000-0000-4000-8000-000000000010",
    }]);
  }
  if (u.includes("/rest/v1/schools?")) {
    const q = new URL(u);
    const ilike = q.searchParams.get("school_name") || "";
    const needle = ilike.replace(/^ilike\.\*?/, "").replace(/\*?$/, "");
    const sido = (q.searchParams.get("sido_standard") || "").replace(/^eq\./, "");
    const schoolIdEq = (q.searchParams.get("school_id") || "").replace(/^eq\./, "");
    const address = q.searchParams.get("address") || "";
    const sigungu = address.replace(/^ilike\.\*?/, "").replace(/\*?$/, "");
    const rows = state.snapshot.schools.filter((s) =>
      s.school_name.includes(needle) &&
      (!schoolIdEq || s.school_id === schoolIdEq) &&
      (!sido || s.sido_standard === sido) &&
      (!sigungu || String(s.address).includes(sigungu))
    );
    const limitParam = Number(q.searchParams.get("limit") || 10);
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 10;
    const page = rows.slice(0, limit).map((s) => ({
      school_id: s.school_id,
      school_name: s.school_name,
      sido_standard: s.sido_standard,
      support_office: s.support_office,
      education_office: s.education_office,
      address: s.address,
      establishment: s.establishment,
    }));
    // 113회차 — serviceCountExact(Prefer: count=exact, Range: 0-0)용 content-range.
    const preferSchools = String(init.headers?.Prefer ?? init.headers?.prefer ?? "");
    if (/count=exact/i.test(preferSchools)) {
      return new Response(JSON.stringify(page), {
        status: 200,
        headers: { "content-type": "application/json", "content-range": `0-${Math.max(page.length - 1, 0)}/${rows.length}` },
      });
    }
    return jsonResponse(page);
  }
  // 113회차 #844 — 역대 공개 배구지수 백분위(beagu_school_report_yearly) 합성 mock.
  // schools!inner 임베딩(schools.sido_standard 필터)을 합성 스냅샷 percentiles로 흉내 낸다.
  if (u.includes("/rest/v1/beagu_school_report_yearly?")) {
    const q = new URL(u);
    const sidoFilter = (q.searchParams.get("schools.sido_standard") || "").replace(/^eq\./, "");
    const sid = q.searchParams.get("school_id") || "";
    let ids = null;
    const m = /in\.\(([^)]+)\)/.exec(sid);
    if (m) ids = m[1].split(",").map((x) => decodeURIComponent(x).replace(/^"|"$/g, ""));
    else if (sid) ids = [sid.replace(/^eq\./, "")];
    const rows = [];
    for (const sc of state.snapshot.schools) {
      if (ids && !ids.includes(sc.school_id)) continue;
      if (sidoFilter && sc.sido_standard !== sidoFilter) continue;
      for (const y of [2023, 2024, 2025]) {
        const p = sc.percentiles?.[String(y)];
        if (typeof p === "number") {
          rows.push({
            school_id: sc.school_id, survey_year: y, percentile: p,
            schools: { school_name: sc.school_name, support_office: sc.support_office ?? null, sido_standard: sc.sido_standard ?? null },
          });
        }
      }
    }
    return jsonResponse(rows);
  }
  if (u.includes("/rest/v1/beagu_lv1_school_sort_index?")) {
    const q = new URL(u);
    const sid = q.searchParams.get("school_id") || "";
    let ids = [];
    const m = /in\.\(([^)]+)\)/.exec(sid);
    if (m) ids = m[1].split(",").map((s) => decodeURIComponent(s));
    else ids = [decodeURIComponent(sid.replace(/^eq\./, ""))];
    return jsonResponse(state.snapshot.schools
      .filter((s) => ids.includes(s.school_id))
      .map((s) => ({ school_id: s.school_id, school_name: s.school_name, beagu_percentile_2025: s.percentiles?.["2025"] ?? null })));
  }
  // 공식 학교정보(학생·교원·학급 수, 2급 정교사·남교사 비율) — 합성 스냅샷의 official_facts를 APPROVED 행으로 돌려준다.
  // 151회차 #1574 — 2026년 공개 참여 명단(beagu_home_cumulative_stats.survey_detail_v1.participation2026) 합성 mock.
  //   state.snapshot.participation_2026: 배열(공개 참여 school_id) / [](표시 없음) / null(조회 실패, HTTP 500).
  if (u.includes("/rest/v1/beagu_home_cumulative_stats")) {
    const p = state.snapshot.participation_2026;
    if (p === null || p === "error") return jsonResponse({ message: "error" }, 500);
    return jsonResponse([{ participation2026: { scope: "public_valid_school_participation_v1", year: 2026, status: "complete", revision: "0e534ac9bfa46f6aab7078edd37ff757", schoolIds: Array.isArray(p) ? p : [] } }]);
  }
  if (u.includes("/rest/v1/beagu_school_report_official_facts?")) {
    const q = new URL(u);
    const sid = (q.searchParams.get("school_id") || "").replace(/^eq\./, "");
    const fk = (q.searchParams.get("fact_key") || "").replace(/^eq\./, "");
    const review = (q.searchParams.get("review_status") || "").replace(/^eq\./, "");
    if (review && review !== "APPROVED") return jsonResponse([]);
    const school = state.snapshot.schools.find((s) => s.school_id === sid);
    // 146회차 #1458·#1467 — 시험별 합성 공시 행(여러 해·null·충돌·단위 오류)이 있으면 그대로 돌려준다.
    if (school?.official_fact_rows && Array.isArray(school.official_fact_rows)) {
      const rows = school.official_fact_rows.filter((r) =>
        r && r.fact_key === fk && (!review || (r.review_status ?? "APPROVED") === review));
      return jsonResponse(rows);
    }
    const facts = school?.official_facts ?? null;
    if (!school || !facts || !(fk in facts)) return jsonResponse([]);
    const labels = {
      students: "학생 수", teachers: "교원 수", classes: "학급 수",
      junior_teacher_ratio: "2급 정교사 비율", male_teacher_ratio: "남교사 비율",
    };
    const unit = fk === "junior_teacher_ratio" || fk === "male_teacher_ratio" ? "%" : fk === "classes" ? "학급" : "명";
    return jsonResponse([{
      survey_year: facts.reference_year, fact_key: fk, label: labels[fk] ?? fk,
      fact_value: facts[fk], unit, source_year: facts.reference_year, review_status: "APPROVED",
    }]);
  }
  if (u.includes("/auth/v1/user")) {
    const auth = String(init.headers?.Authorization ?? init.headers?.authorization ?? "");
    if (!auth.startsWith("Bearer ")) return jsonResponse({ msg: "no auth" }, 401);
    return jsonResponse({ id: state.authUser });
  }
  // 2026 지역·지원청 공개 표(v2.02.17) — 다중 지역 비교 2026 연동 시험용 합성 표.
  if (u.includes("/rest/v1/beagu_region_2026_")) {
    const table = u.includes("beagu_region_2026_domain_v1") ? "domain"
      : u.includes("beagu_region_2026_question_option_v1") ? "option" : "question";
    const q = new URL(u);
    const inOrEq = (param) => {
      const v = q.searchParams.get(param);
      if (!v) return null;
      const m = /^in\.\((.*)\)$/.exec(v);
      if (m) return new Set(m[1].split(",").map((x) => x.trim().replace(/^"|"$/g, "")));
      return new Set([v.replace(/^eq\./, "").replace(/^"|"$/g, "")]);
    };
    const rk = inOrEq("region_key");
    const scope = (q.searchParams.get("scope") || "").replace(/^eq\./, "");
    const dk = inOrEq("domain_key");
    const qid = inOrEq("question_id");
    let rows = asArray(REGION_2026_FIXTURE[table]).filter((r) =>
      (!rk || rk.has(r.region_key)) &&
      (!scope || r.scope === scope) &&
      (!dk || dk.has(r.domain_key)) &&
      (!qid || qid.has(r.question_id))
    );
    if (table === "domain" && scope === "office") {
      // 실제 표처럼 지원청 목록은 domain_key 하나만 남겨 돌려준다(select 필드 무시는 다른 mock과 같음).
      rows = rows.filter((r) => r.domain_key === "D26R4_01");
    }
    return jsonResponse(rows);
  }
  if (u.includes("/rest/v1/qa_questions")) return new Response(null, { status: 201 });
  if (u.includes("/rest/v1/qa_chat_threads")) {
    const method = (init.method ?? "GET").toUpperCase();
    if (method === "POST") {
      const body = JSON.parse(init.body || "{}");
      const id = crypto.randomUUID();
      state.threads.push({ id, user_id: body.user_id, title: body.title });
      return jsonResponse([{ id }], 201);
    }
    if (method === "DELETE") return new Response(null, { status: 204 });
    const q = new URL(u);
    const id = (q.searchParams.get("id") || "").replace(/^eq\./, "");
    const userId = (q.searchParams.get("user_id") || "").replace(/^eq\./, "");
    return jsonResponse(state.threads.filter((t) => (!id || t.id === id) && (!userId || t.user_id === userId)).map((t) => ({ id: t.id })));
  }
  if (u.includes("/rest/v1/qa_chat_messages")) {
    const method = (init.method ?? "GET").toUpperCase();
    if (method === "POST") {
      const rows = JSON.parse(init.body || "[]");
      for (const row of Array.isArray(rows) ? rows : [rows]) {
        const id = state.threadMessages.length + 1;
        state.threadMessages.push({ ...row, id, created_at: `2026-12-22T00:00:${String(state.messageSeq++).padStart(2, "0")}Z` });
      }
      return new Response(null, { status: 201 });
    }
    const q = new URL(u);
    const threadId = (q.searchParams.get("thread_id") || "").replace(/^eq\./, "");
    const userId = (q.searchParams.get("user_id") || "").replace(/^eq\./, "");
    const rows = state.threadMessages
      .filter((m) => (!threadId || m.thread_id === threadId) && (!userId || m.user_id === userId))
      .sort((a, b) => b.id - a.id); // id 내림차순(최신순) — 실제 PostgREST order=id.desc와 같은 모양
    return jsonResponse(rows.map((m) => ({ id: m.id, role: m.role, content: m.content, payload: m.payload, ai_level: m.ai_level, created_at: m.created_at })));
  }
  if (u.includes("/rest/v1/qa_chat_")) return jsonResponse([]);
  if (u.includes("beagu_admin_accounts")) {
    return jsonResponse(state.admin ? [{ role: "owner", enabled: true }] : []);
  }
  throw new Error("unmocked fetch in test harness: " + u);
}

// 시험 전체에서 한 번만 index.ts를 import한다(환경변수는 import 시점에 읽힌다).
export async function initEdgeHarness() {
  if (state.imported) return;
  process.env.QA_ENABLED = "true";
  process.env.QA_ALLOW_PUBLIC_LV0 = "true";
  process.env.SUPABASE_URL = "https://mock.supabase.co";
  process.env.SUPABASE_ANON_KEY = "test-anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service";
  process.env.GEMINI_API_KEY = "test-gemini-key";
  process.env.GEMINI_MODEL = "test-gemini-model";
  process.env.QA_AI_PROVIDER_ORDER = "gemini";
  globalThis.fetch = mockFetch;
  globalThis.Deno = {
    env: { get: (k) => process.env[k] },
    serve: (handler) => { state.handler = handler; },
  };
  await import("../../supabase/functions/beagu-school-qa-v1/index.ts");
  if (!state.handler) throw new Error("Edge handler was not registered");
  state.imported = true;
}

export function resetEdgeHarness() {
  state.snapshot = structuredClone(BASE_SNAPSHOT);
  // v297 — 승진가산점 확정 추가 자료(496교) Lv.1 제한 시험용 행(공개 school_id)을 schools에 합친다.
  if (Array.isArray(state.snapshot.promotion_fixture_schools) && state.snapshot.promotion_fixture_schools.length > 0) {
    state.snapshot.schools = state.snapshot.schools.concat(state.snapshot.promotion_fixture_schools);
  }
  state.aiOutputs.clear();
  state.answerTexts.clear();
  state.aiStatus = 200;
  state.answerTextStatus = 200;
  state.assistantReply = null;
  state.assistantReplyIndex = 0;
  state.assistantStatus = 200;
  state.assistantPrompts = [];
  state.assistantPayloads = [];
  state.assistantSystems = [];
  state.groqStatus = 200;
  state.groqReply = null;
  state.groqSystems = [];
  state.groqUsers = [];
  state.groqPrompts = [];
  state.answerPrompts = [];
  state.answerSystems = [];
  state.calls = [];
  state.lastPrompt = null;
  state.sessionLevel = 1;
  state.sessionAuthKind = "personal";
  state.domainRpcStatus = 200;
  state.admin = false;
  state.usage = { used: 0, limit: 5 };
  state.burstAllowed = true;
  state.questionBonus = 0;
  state.threads = [];
  state.threadMessages = [];
  state.messageSeq = 0;
}

export function setAiOutput(question, output) {
  state.aiOutputs.set(question, output);
}
// 답변 문장 생성(answer text) 모의 출력. 질문별로 지정하며, 없으면 "{}"를 돌려준다(게이트 거절 → 템플릿).
export function setAnswerText(question, text) {
  state.answerTexts.set(question, text);
}
// 답변 문장 생성 요청만 실패시키는 제공자 장애 상태 코드(예: 503).
export function setAnswerTextStatus(status) {
  state.answerTextStatus = status;
}
// 안내 문장(assistant_reply) 모의 출력을 지정한다(예: "안녕하세요").
// 배열이면 호출 순서대로 하나씩 쓰고, 다 소진되면 마지막 값을 계속 돌려준다(재요청 시험용).
export function setAssistantReply(text) {
  state.assistantReply = text;
  state.assistantReplyIndex = 0;
}
// 100회차 — 안내 문장(assistant_reply) 제공자 호출만 실패시키는 모의 상태 코드(예: 503).
export function setAssistantStatus(status) {
  state.assistantStatus = status;
}
// 101회차 — 백업 제공자(Groq) 모의 상태·응답과 기록 열람.
export function setGroqStatus(status) { state.groqStatus = status; }
export function setGroqReply(text) { state.groqReply = text; }
export function getGroqSystems() { return state.groqSystems.slice(); }
export function getGroqUsers() { return state.groqUsers.slice(); }
export function getGroqPrompts() { return state.groqPrompts.slice(); }
// 질문 해석(plan) 요청을 실패시키는 제공자 장애 상태 코드(예: 503).
export function setAiStatus(status) {
  state.aiStatus = status;
}
export function getPrompt() { return state.lastPrompt; }
export function getAssistantPrompts() { return state.assistantPrompts.slice(); }
export function getAssistantPayloads() { return state.assistantPayloads.slice(); }
export function getAssistantSystems() { return state.assistantSystems.slice(); }
export function getAnswerPrompts() { return state.answerPrompts.slice(); }
export function getAnswerSystems() { return state.answerSystems.slice(); }
export function getCalls() { return state.calls.slice(); }
export function getUsage() { return { ...state.usage }; }
export function setUsage(used, limit = 5) { state.usage = { used, limit }; }
export function setSessionLevel(level) { state.sessionLevel = level; }
export function setMemberPointLevel(level) { state.memberPointLevel = level; }
export function setSessionAuthKind(kind) { state.sessionAuthKind = kind; }
export function setDomainRpcStatus(status) { state.domainRpcStatus = status; }
export function setAdminEnabled(enabled) { state.admin = enabled === true; }
export function snapshotState() { return state.snapshot; }

// level: 0(공개) · 1·2(참여코드 세션). 세션 헤더는 64자리 hex만 형식 검사를 통과한다.
export async function askEdge(question, { level = 0, aiLevel = "smart", context = null, previousQuestion = null, authUser = null, body: extra = {}, session = null } = {}) {
  const headers = { "content-type": "application/json", Origin: "https://baeguindex.com", apikey: "sb_publishable_test" };
  // 110회차 — session: true 를 주면 level 0(회원증 보유 Lv.0)에도 세션 헤더를 보낸다.
  if (session ?? level >= 1) headers["X-Beagu-Session"] = "a".repeat(64);
  if (authUser) {
    const payload = Buffer.from(JSON.stringify({ sub: state.authUser, session_id: "s-admin-1", aal: "aal2" })).toString("base64url");
    headers["Authorization"] = `Bearer eyJhbGciOiJIUzI1NiJ9.${payload}.sig`;
  }
  const payload = { action: "ask", question, ai_level: aiLevel };
  if (context) payload.context = context;
  if (previousQuestion) payload.previous_question = previousQuestion;
  Object.assign(payload, extra);
  const req = new Request("https://mock.supabase.co/functions/v1/beagu-school-qa-v1", {
    method: "POST", headers, body: JSON.stringify(payload),
  });
  const res = await state.handler(req);
  let data = null;
  try { data = await res.json(); } catch (_) { data = null; }
  return { http: res.status, data, headers: res.headers };
}

export { state };
