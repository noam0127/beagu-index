// 배구지수 자연어 학교정보 Q&A — Edge Function (PR 후보, 미배포)
//
// 상태 전제: #713 배구지수 3.0 HOLD. QA_ENABLED=true 로 켜기 전에는 모든
// 요청을 닫는다(fail-closed). 운영 배포·활성화는 별도 승인.
//
// 피드백 반영 (2026-12-21)
// 1) core 연결: 규칙 매칭·AI 출력 검증·다수결 집계·소표본 차단·한도 안내
//    문구는 ./core.mjs(= js/school-qa-core.mjs 사본, 동기화 테스트로 고정)를
//    실제로 호출한다. 집계 RPC는 승인된 공개 소스의 학교 단위 행만 돌려주고
//    계산은 core aggregateSchools가 한다. RPC 스텁이 예외를 던지는 동안
//    집계 질문은 503으로 닫힌다(가짜 숫자 없음).
// 2) 카탈로그·관리자: 문항 id는 data/public-statistics-question-catalog-v1.json
//    (20261118-public-question-labels-v2)의 연도별 실제 Q id로 교체했고,
//    관리자 판정은 기존 사이트 방식(beagu_admin_accounts 허용목록 +
//    role owner/admin + MFA aal2 + beagu_admin_active_mfa_session)을 따른다.
// 3) 환불·버스트: AI 제공자 전멸·집계 실패 시 차감한 일일 한도를 환불하고,
//    계정별 분당 버스트 제한(기본 5회)을 일일 차감 전에 강제한다.
//
// 보안 경계 (명세 v2)
// - AI로 보내는 것: 사용자 질문 + 문항 카탈로그 + 지역 목록 + 허용 연도뿐.
//   설문 원응답 행, 자유서술 원문, 교사 계정 정보, 학생 식별자료,
//   계정 ID·참여코드·세션 토큰은 어떤 경우에도 AI로 보내지 않는다.
// - 학교 단위 행은 서버 안에서만 core 집계에 쓰이고 응답에 실리지 않는다
//   (목록 의도에서 공개 허용된 학교명만 core가 돌려준다).
// - 인증·관리자 확인·한도 카운터 중 하나라도 실패하면 열지 않고 닫는다.
// - 로그에는 질문 원문·계정 식별자를 남기지 않는다 (결과 코드만).

// @ts-ignore Deno는 상대 경로 ESM 사본을 그대로 번들한다.
import {
  aggregateSchools,
  DEFAULT_SIDO,
  limitExceededNotice,
  matchRuleQuery,
  matchServiceFaq,
  validateAiQuery,
  // @ts-ignore
} from "./core.mjs";

/* ------------------------------------------------------------------ *
 * 설정 — 전부 환경변수. 키가 없으면 해당 AI 제공자는 건너뛴다.
 * ------------------------------------------------------------------ */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
// service_role 키는 서버 전용 비밀값이다. 클라이언트·AI로 절대 보내지 않는다.
const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const QA_ENABLED = Deno.env.get("QA_ENABLED") === "true";
const QA_ALLOWED_ORIGIN =
  Deno.env.get("QA_ALLOWED_ORIGIN") ?? "https://baeguindex.com";

// 계정별 일일 AI 질문 한도. 기본 권장 20회, KST 자정 초기화 (DB 함수 담당).
const DAILY_LIMIT = (() => {
  const parsed = Number.parseInt(Deno.env.get("QA_DAILY_LIMIT") ?? "20", 10);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 1000
    ? parsed
    : 20;
})();

// 계정별 분당 버스트 제한. 규칙 질의에도 적용한다(남용 방지).
const BURST_LIMIT = (() => {
  const parsed = Number.parseInt(
    Deno.env.get("QA_BURST_LIMIT_PER_MINUTE") ?? "5",
    10,
  );
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 60 ? parsed : 5;
})();

const MAX_QUESTION_LENGTH = 500;
const AI_TIMEOUT_MS = 8_000;
// 공개 집계가 승인된 최신 연도. 2026은 공개 승인 집계 연결 전까지
// 기본 연도로 쓰지 않는다(명시 질의 시에도 RPC 스텁이 닫는다).
const DEFAULT_YEAR = 2025;
const ALLOWED_YEARS = [2023, 2024, 2025, 2026] as const;

/* ------------------------------------------------------------------ *
 * 문항 카탈로그 — 연도별 실제 Q id 매핑.
 * 출처: data/public-statistics-question-catalog-v1.json
 *       (20261118-public-question-labels-v2)
 * key는 연도를 가로지르는 안정 식별자, yearIds가 실제 공개 집계 문항 id다.
 * 해당 연도에 같은 구성개념의 문항이 없으면 null — 그 연도 질의는
 * 숫자를 만들지 않고 되묻기로 돌린다.
 * ------------------------------------------------------------------ */

type CatalogItem = {
  key: string;
  label: string;
  keywords: string[];
  values: string[];
  yearIds: Record<number, { id: string; label: string } | null>;
};

const QUESTION_CATALOG: CatalogItem[] = [
  {
    key: "saturday_work",
    label: "토요근무",
    keywords: ["토요근무", "토요일 근무", "토요일근무", "토요일 출근"],
    values: [],
    yearIds: {
      2023: null,
      2024: null,
      2025: { id: "Q46", label: "토요일 방과후 근무" },
      2026: null,
    },
  },
  {
    key: "social_club",
    label: "친목회",
    keywords: ["친목회", "친목"],
    values: [],
    yearIds: {
      2023: { id: "Q04", label: "친목회 운영" },
      2024: { id: "Q04", label: "친목회 참여" },
      2025: { id: "Q44", label: "친목회" },
      // 2026 Q01(친목·체육·회식 불참 수용)은 다른 구성개념이라 잇지 않는다.
      2026: null,
    },
  },
  {
    key: "rest",
    label: "휴식",
    keywords: ["휴식 시간", "휴게", "휴식", "점심시간"],
    values: [],
    yearIds: {
      2023: { id: "Q11", label: "교사의 휴식공간" },
      2024: { id: "Q11", label: "교사 휴식 공간" },
      2025: { id: "Q20", label: "교사 휴식여건" },
      2026: { id: "Q38", label: "업무 중 잠시 휴식 가능 여부" },
    },
  },
  {
    key: "weekly_teaching_hours",
    label: "수업시수",
    keywords: ["수업시수", "수업 시수", "주당 수업", "시수"],
    values: [],
    yearIds: {
      2023: { id: "Q14", label: "주당 수업시수" },
      2024: { id: "Q14", label: "주간 수업시수" },
      2025: { id: "Q07", label: "담임교사 주당 평균 수업시수" },
      2026: { id: "Q23", label: "담임 주당 정규 수업시수" },
    },
  },
];

type QaQuery = {
  intent: "list" | "ratio";
  sido: string;
  sigungu: string | null;
  questionKey: string;
  year: number | null;
  value: string | null;
};

/* ------------------------------------------------------------------ *
 * 응답 도우미
 * ------------------------------------------------------------------ */

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": QA_ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "authorization, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders() },
  });
}

function logEvent(code: string): void {
  // 질문 원문·계정 식별자는 남기지 않는다.
  console.log(JSON.stringify({ fn: "beagu-school-qa-v1", code }));
}

/* ------------------------------------------------------------------ *
 * 질문 수집 — 선생님들이 실제로 입력한 질문을 별도 데이터베이스
 * (public.qa_questions)에 쌓는다. 원문은 이메일·전화번호·주민등록번호
 * 패턴만 가린 뒤 저장하고, 계정 식별자·세션 토큰은 넣지 않는다.
 * 저장이 실패해도 답변 응답은 막지 않는다(question_log_failed 코드만 남김).
 * ------------------------------------------------------------------ */

function maskQuestionPii(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[이메일]")
    .replace(/\b0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}\b/g, "[전화번호]")
    .replace(/\b\d{6}\s?-?\s?\d{7}\b/g, "[주민등록번호]");
}

type QuestionLogEntry = {
  question: string;
  outcome: string;
  matchedBy?: "rule" | "ai" | null;
  questionKey?: string | null;
  year?: number | null;
  sido?: string | null;
  sigungu?: string | null;
  valueLabel?: string | null;
  aiLevel?: string | null;
};

async function recordQuestion(entry: QuestionLogEntry): Promise<void> {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/qa_questions`, {
      method: "POST",
      headers: {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
      },
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      body: JSON.stringify({
        question_text: maskQuestionPii(entry.question),
        outcome: entry.outcome,
        matched_by: entry.matchedBy ?? null,
        question_key: entry.questionKey ?? null,
        question_year: entry.year ?? null,
        sido: entry.sido ?? null,
        sigungu: entry.sigungu ?? null,
        value_label: entry.valueLabel ?? null,
        ai_level: entry.aiLevel ?? null,
      }),
    });
    if (!res.ok) logEvent("question_log_failed");
  } catch (_) {
    logEvent("question_log_failed");
  }
}

/* ------------------------------------------------------------------ *
 * 인증·관리자 확인 — 기존 사이트 방식과 동일, fail-closed.
 * beagu-notice-audience-v1 / beagu-admin-access와 같은 판정:
 *   1) Supabase Auth로 JWT 검증 (클레임만으로 인가하지 않는다)
 *   2) beagu_admin_accounts 허용목록: enabled + role owner/admin
 *   3) MFA: 토큰 aal === "aal2"
 *   4) beagu_admin_active_mfa_session RPC로 로그아웃된 세션 거부
 * 등급·권한은 요청 본문에서 받지 않는다.
 * ------------------------------------------------------------------ */

type AuthUser = { id: string; token: string };
type AdminCheck =
  | { ok: true; user: AuthUser; role: string }
  | { ok: false; status: number; code: string; message: string };

function claimsOf(jwt: string): Record<string, unknown> | null {
  try {
    const encoded = jwt.split(".")[1];
    if (!encoded) return null;
    const base = encoded.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(base.padEnd(Math.ceil(base.length / 4) * 4, "=")));
  } catch {
    return null;
  }
}

/** service_role PostgREST 조회 (서버 전용). 실패하면 null. */
async function serviceGet<T>(path: string): Promise<T | null> {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function verifyAdmin(req: Request): Promise<AdminCheck> {
  const authHeader = req.headers.get("Authorization") ?? "";
  const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(authHeader);
  if (!match || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { ok: false, status: 401, code: "unauthenticated", message: "로그인이 필요합니다." };
  }
  const token = match[1];

  // 1) JWT 검증은 Supabase Auth에 맡긴다.
  let userId = "";
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { "apikey": SUPABASE_ANON_KEY, "Authorization": authHeader },
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
    if (!res.ok) {
      return { ok: false, status: 401, code: "unauthenticated", message: "로그인이 필요합니다." };
    }
    const user = await res.json();
    userId = typeof user?.id === "string" ? user.id : "";
  } catch {
    return { ok: false, status: 503, code: "authorization_unavailable", message: "권한 확인 서버에 연결하지 못했습니다." };
  }
  const claims = claimsOf(token);
  if (!userId || claims?.["sub"] !== userId || !claims?.["session_id"]) {
    return { ok: false, status: 401, code: "unauthenticated", message: "로그인이 필요합니다." };
  }

  // 2) 관리자 허용목록 (기존 사이트와 같은 테이블·역할).
  const accounts = await serviceGet<Array<{ role: string; enabled: boolean }>>(
    `beagu_admin_accounts?select=role,enabled&user_id=eq.${encodeURIComponent(userId)}`,
  );
  if (accounts === null) {
    return { ok: false, status: 503, code: "authorization_unavailable", message: "권한 확인 서버에 연결하지 못했습니다." };
  }
  const account = accounts[0];
  if (!account?.enabled || !["owner", "admin"].includes(account.role)) {
    return { ok: false, status: 403, code: "forbidden", message: "관리자만 입장할 수 있습니다." };
  }

  // 3) MFA 필수.
  if (claims["aal"] !== "aal2") {
    return {
      ok: false, status: 403, code: "mfa_required",
      message: "관리자 MFA 인증이 필요합니다. 관리자 페이지에서 MFA로 로그인한 뒤 다시 열어 주세요.",
    };
  }

  // 4) 만료 전 토큰이라도 로그아웃된 세션은 거부한다.
  const active = await callRpc<boolean>("beagu_admin_active_mfa_session", {
    p_user: userId,
    p_session: claims["session_id"],
  });
  if (active === null) {
    return { ok: false, status: 503, code: "authorization_unavailable", message: "권한 확인 서버에 연결하지 못했습니다." };
  }
  if (active !== true) {
    return { ok: false, status: 401, code: "session_expired", message: "세션이 만료됐습니다. 다시 로그인해 주세요." };
  }

  return { ok: true, user: { id: userId, token }, role: account.role };
}

/* ------------------------------------------------------------------ *
 * DB RPC 호출 (service_role, 서버 전용)
 * ------------------------------------------------------------------ */

async function callRpc<T>(
  fnName: string,
  args: Record<string, unknown>,
): Promise<T | null> {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: "POST",
      headers: {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

type UsageRow = {
  allowed: boolean;
  used_count: number;
  remaining: number;
  usage_date_kst: string;
  resets_at: string;
};

async function getUsage(accountId: string): Promise<UsageRow | null> {
  const rows = await callRpc<UsageRow[]>("qa_get_daily_usage", {
    p_account_id: accountId,
    p_limit: DAILY_LIMIT,
  });
  return rows && rows.length > 0 ? rows[0] : null;
}

/**
 * 한도 원자 증가 지점. 동시 요청 경합은 DB 함수 qa_consume_daily_usage의
 * 조건부 원자 증가가 막는다. RPC 실패 시 null → AI를 호출하지 않는다.
 */
async function consumeUsage(accountId: string): Promise<UsageRow | null> {
  const rows = await callRpc<UsageRow[]>("qa_consume_daily_usage", {
    p_account_id: accountId,
    p_limit: DAILY_LIMIT,
  });
  return rows && rows.length > 0 ? rows[0] : null;
}

/**
 * 한도 환불. AI 제공자 전멸·집계 실패처럼 답변을 만들지 못한 경우에만
 * 차감 1회를 되돌린다. 환불 자체가 실패하면 로그만 남기고 원래 오류를
 * 그대로 돌려준다(환불 실패를 성공으로 위장하지 않는다).
 */
async function refundUsage(accountId: string): Promise<UsageRow | null> {
  const rows = await callRpc<UsageRow[]>("qa_refund_daily_usage", {
    p_account_id: accountId,
    p_limit: DAILY_LIMIT,
  });
  const row = rows && rows.length > 0 ? rows[0] : null;
  logEvent(row ? "usage_refunded" : "usage_refund_failed");
  return row;
}

type BurstRow = {
  allowed: boolean;
  used_count: number;
  retry_after_seconds: number;
};

/** 분당 버스트 원자 증가. RPC 실패 시 null → 질문을 받지 않는다. */
async function consumeBurst(accountId: string): Promise<BurstRow | null> {
  const rows = await callRpc<BurstRow[]>("qa_consume_burst", {
    p_account_id: accountId,
    p_limit: BURST_LIMIT,
  });
  return rows && rows.length > 0 ? rows[0] : null;
}

/* ------------------------------------------------------------------ *
 * AI 해석 — 질문 + 카탈로그 + 지역 목록 + 허용 연도만 보낸다.
 * 출력 검증은 core validateAiQuery(화이트리스트·인젝션 방어)가 한다.
 * 제공자 순서: Workers AI → Groq → Gemini (QA_AI_PROVIDER_ORDER로 조정).
 * ------------------------------------------------------------------ */

function buildInterpretationPrompt(question: string): {
  system: string;
  user: string;
} {
  const system = [
    "너는 학교정보 Q&A의 질문 해석기다. 질문에 직접 답하지 마라.",
    "아래 카탈로그·지역·연도 중에서만 골라 JSON 객체 하나만 출력하라.",
    '형식: {"intent":"list"|"ratio","sido":"시도 정식명","sigungu":null,"questionKey":"카탈로그 key","year":숫자,"value":null}',
    "문항이나 지역을 특정할 수 없으면 빈 객체 {}만 출력하라. 되묻는 문장은 서버가 고정 문구로 낸다.",
    "숫자·비율·학교명을 지어내지 마라. 카탈로그에 없는 questionKey를 만들지 마라.",
  ].join("\n");
  const user = JSON.stringify({
    question,
    catalog: QUESTION_CATALOG.map(({ key, label }) => ({ key, label })),
    regions: DEFAULT_SIDO.map((r: { name: string }) => r.name),
    years: ALLOWED_YEARS,
  });
  return { system, user };
}

async function callWorkersAi(system: string, user: string): Promise<string | null> {
  const accountId = Deno.env.get("WORKERS_AI_ACCOUNT_ID");
  const apiToken = Deno.env.get("WORKERS_AI_API_TOKEN");
  const model = Deno.env.get("WORKERS_AI_MODEL");
  if (!accountId || !apiToken || !model) return null;
  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          temperature: 0,
        }),
        signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.result?.response;
    return typeof text === "string" ? text : null;
  } catch {
    return null;
  }
}

async function callGroq(system: string, user: string): Promise<string | null> {
  const apiKey = Deno.env.get("GROQ_API_KEY");
  const model = Deno.env.get("GROQ_MODEL");
  if (!apiKey || !model) return null;
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        temperature: 0,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    return typeof text === "string" ? text : null;
  } catch {
    return null;
  }
}

async function callGemini(system: string, user: string): Promise<string | null> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  const model = Deno.env.get("GEMINI_MODEL");
  if (!apiKey || !model) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          // 키를 URL 쿼리에 넣지 않는다 (로그 유출 방지).
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json" },
        }),
        signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      },
    );
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return typeof text === "string" ? text : null;
  } catch {
    return null;
  }
}

const AI_PROVIDERS: Record<
  string,
  (system: string, user: string) => Promise<string | null>
> = {
  workers: callWorkersAi,
  groq: callGroq,
  gemini: callGemini,
};

type InterpretResult =
  | { kind: "query"; query: QaQuery }
  | { kind: "clarify" }        // AI가 답했지만 질의로 확정 불가 (차감 유지)
  | { kind: "provider_down" }; // 제공자 전멸/형식 붕괴 (차감 환불 대상)

async function interpretWithAi(question: string): Promise<InterpretResult> {
  const order = (Deno.env.get("QA_AI_PROVIDER_ORDER") ?? "workers,groq,gemini")
    .split(",").map((s) => s.trim()).filter((s) => s in AI_PROVIDERS);
  const { system, user } = buildInterpretationPrompt(question);

  let sawResponse = false;
  for (const name of order) {
    const raw = await AI_PROVIDERS[name](system, user);
    if (raw === null) continue; // 키 없음/장애 → 다음 제공자
    sawResponse = true;
    // 검증은 core가 한다. 허용 밖 키·값·인젝션은 전부 clarify로 떨어진다.
    const validated = validateAiQuery(raw, { catalog: QUESTION_CATALOG });
    if (validated.ok) return { kind: "query", query: validated.query as QaQuery };
    // 빈 객체·허용 밖 값은 "해석 불가"로 보고 다음 제공자를 시도한다.
  }
  // 응답을 하나라도 받았으면 해석 불가(clarify), 전부 무응답이면 제공자 장애.
  return sawResponse ? { kind: "clarify" } : { kind: "provider_down" };
}

/* ------------------------------------------------------------------ *
 * 공개 집계 조회 + core 집계.
 * RPC(qa_public_school_rows)는 승인된 공개 소스의 학교 단위 행만 돌려준다.
 * 다수결·동률 보류·분모 병기·소표본 차단은 core aggregateSchools가 한다.
 * ------------------------------------------------------------------ */

type SchoolRow = {
  school_id: string;
  school_name: string | null;
  responses: string[];
  region_total_schools: number | null;
  // 승인 소스는 학교별 최빈값만 공개하므로 동률 제외 건수는 null(제공 불가).
  tie_excluded_count: number | null;
  response_kind: "single_mode" | "multi_selection";
};

async function fetchAndAggregate(query: QaQuery, year: number, itemId: string) {
  const rows = await callRpc<SchoolRow[]>("qa_public_school_rows", {
    p_year: year,
    p_sido: query.sido,
    p_sigungu: query.sigungu,
    p_item_id: itemId,
  });
  if (!rows) return null;
  const regionTotal = rows.find((r) => typeof r.region_total_schools === "number")
    ?.region_total_schools ?? null;
  return aggregateSchools({
    schools: rows.map((r) => ({
      schoolId: r.school_id,
      schoolName: r.school_name,
      responses: Array.isArray(r.responses) ? r.responses : [],
    })),
    regionTotalSchools: regionTotal,
    intent: query.intent,
    value: query.value,
    tieExcludedCount: rows[0]?.tie_excluded_count ?? null,
    multiSelect: rows.some((r) => r.response_kind === "multi_selection"),
  });
}

function clarifyResponse(
  usageFields: Record<string, unknown>,
  message?: string,
): Response {
  logEvent("clarify");
  return jsonResponse(200, {
    status: "clarify",
    // 고정 문구만 낸다. AI 자유 문장은 통과시키지 않는다.
    clarify_question: message ??
      "어떤 지역·연도의 어떤 항목이 궁금하신가요? 예: 「2025년 부산 토요근무 비율 알려줘」",
    clarify_options: QUESTION_CATALOG.map(
      (item) => `${DEFAULT_YEAR}년 부산 ${item.label} 비율 알려줘`,
    ),
    ...usageFields,
  });
}

/* ------------------------------------------------------------------ *
 * 메인 핸들러
 * ------------------------------------------------------------------ */

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }
  if (req.method !== "POST") {
    return jsonResponse(405, { status: "error", message: "POST만 허용됩니다." });
  }
  if (!QA_ENABLED) {
    // 킬스위치 기본 OFF (#713 HOLD). 켜는 것은 별도 승인 사항이다.
    logEvent("disabled");
    return jsonResponse(503, {
      status: "disabled",
      message: "학교정보 Q&A는 아직 열리지 않았습니다.",
    });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(400, { status: "error", message: "요청 형식이 올바르지 않습니다." });
  }

  // 1) 인증·관리자 확인 (기존 사이트 방식). 실패하면 데이터 없이 닫는다.
  const admin = await verifyAdmin(req);
  if (!admin.ok) {
    logEvent(admin.code);
    return jsonResponse(admin.status, { status: admin.code, message: admin.message });
  }
  const user = admin.user;

  const action = body["action"];

  // 세션 확인: 한도를 차감하지 않고 남은 횟수만 돌려준다.
  if (action === "session") {
    const usage = await getUsage(user.id);
    if (!usage) {
      logEvent("usage_lookup_failed");
      return jsonResponse(503, {
        status: "error",
        message: "한도 정보를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      });
    }
    return jsonResponse(200, {
      status: "ok",
      remaining: usage.remaining,
      limit: DAILY_LIMIT,
      resets_at: usage.resets_at,
    });
  }

  if (action !== "ask") {
    return jsonResponse(400, { status: "error", message: "알 수 없는 요청입니다." });
  }

  const question = typeof body["question"] === "string"
    ? body["question"].trim()
    : "";
  if (!question || question.length > MAX_QUESTION_LENGTH) {
    return jsonResponse(400, {
      status: "error",
      message: `질문은 1자 이상 ${MAX_QUESTION_LENGTH}자 이하로 입력해 주세요.`,
    });
  }

  // 질문 수집에 남길 AI 수준(선택값). 클라이언트가 보낸 값은 화이트리스트만.
  const aiLevel = typeof body["ai_level"] === "string" &&
      ["basic", "smart", "deep"].includes(body["ai_level"])
    ? body["ai_level"]
    : null;

  // 2) 분당 버스트 제한 — 규칙 질의 포함, 일일 차감 전에 강제한다.
  const burst = await consumeBurst(user.id);
  if (!burst) {
    logEvent("burst_check_failed");
    return jsonResponse(503, {
      status: "error",
      message: "요청 제한 정보를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    });
  }
  if (!burst.allowed) {
    logEvent("burst_limited");
    await recordQuestion({ question, outcome: "burst_limited", aiLevel });
    return jsonResponse(429, {
      status: "burst_limited",
      retry_after_seconds: burst.retry_after_seconds,
      message: `질문이 너무 빠릅니다. ${burst.retry_after_seconds}초 뒤에 다시 시도해 주세요.`,
    });
  }

  // 3) 규칙 매칭 먼저(core) — 규칙 질의는 일일 한도를 차감하지 않는다.
  const rule = matchRuleQuery(question, { catalog: QUESTION_CATALOG });
  const matchedBy: "rule" | "ai" = rule.ok ? "rule" : "ai";
  let query: QaQuery;
  let charged = false;
  let usageFields: {
    remaining: number | null;
    limit: number;
    resets_at: string | null;
  };

  // 3-1) 배구지수 서비스 자체를 묻는 질문은 공개 집계 대신 기존 안내·FAQ
  //      문구(SERVICE_FAQ)로 답한다. 규칙 매칭 다음, AI 해석 전이며 한도는 차감하지 않는다.
  if (!rule.ok) {
    const serviceFaq = matchServiceFaq(question);
    if (serviceFaq.ok) {
      const usage = await getUsage(user.id);
      logEvent("service_answer");
      await recordQuestion({ question, outcome: "service_answer", matchedBy: "rule", aiLevel });
      return jsonResponse(200, {
        status: "service_answer",
        title: serviceFaq.item.title,
        answer: serviceFaq.item.answer,
        url: serviceFaq.item.url,
        url_label: serviceFaq.item.urlLabel,
        remaining: usage?.remaining ?? null,
        limit: DAILY_LIMIT,
        resets_at: usage?.resets_at ?? null,
      });
    }
  }

  if (rule.ok) {
    const usage = await getUsage(user.id);
    usageFields = {
      remaining: usage?.remaining ?? null,
      limit: DAILY_LIMIT,
      resets_at: usage?.resets_at ?? null,
    };
    query = rule.query as QaQuery;
  } else {
    // 4) AI 해석이 필요한 경우에만 한도를 원자적으로 차감한다.
    const usage = await consumeUsage(user.id);
    if (!usage) {
      logEvent("usage_consume_failed");
      return jsonResponse(503, {
        status: "error",
        message: "한도 정보를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      });
    }
    if (!usage.allowed) {
      logEvent("limit_exceeded");
      await recordQuestion({ question, outcome: "limit_exceeded", matchedBy, aiLevel });
      const notice = limitExceededNotice();
      return jsonResponse(429, {
        status: "limit_exceeded",
        remaining: 0,
        limit: DAILY_LIMIT,
        resets_at: usage.resets_at,
        message: notice.message,
        links: notice.links,
      });
    }
    charged = true;
    usageFields = {
      remaining: usage.remaining,
      limit: DAILY_LIMIT,
      resets_at: usage.resets_at,
    };

    const interpreted = await interpretWithAi(question);
    if (interpreted.kind === "provider_down") {
      // 제공자 장애로 답변을 만들지 못했으므로 차감을 환불한다.
      await recordQuestion({ question, outcome: "provider_unavailable", matchedBy, aiLevel });
      const refunded = await refundUsage(user.id);
      logEvent("provider_down_refunded");
      return jsonResponse(503, {
        status: "provider_unavailable",
        message: "AI 해석 서버가 응답하지 않아 질문 횟수를 차감하지 않았습니다. 잠시 후 다시 시도해 주세요.",
        remaining: refunded?.remaining ?? usageFields.remaining,
        limit: DAILY_LIMIT,
        resets_at: refunded?.resets_at ?? usageFields.resets_at,
      });
    }
    if (interpreted.kind === "clarify") {
      await recordQuestion({ question, outcome: "clarify", matchedBy, aiLevel });
      return clarifyResponse(usageFields);
    }
    query = interpreted.query;
  }

  // 5) 연도·문항 확정. 해당 연도에 문항이 없으면 숫자를 만들지 않는다.
  const year = query.year ?? DEFAULT_YEAR;
  const item = QUESTION_CATALOG.find((c) => c.key === query.questionKey);
  const yearItem = item?.yearIds[year] ?? null;
  if (!item || !(ALLOWED_YEARS as readonly number[]).includes(year) || !yearItem) {
    const availableYears = item
      ? ALLOWED_YEARS.filter((y) => item.yearIds[y])
      : [];
    await recordQuestion({
      question,
      outcome: "clarify",
      matchedBy,
      questionKey: query.questionKey,
      year,
      sido: query.sido,
      sigungu: query.sigungu,
      aiLevel,
    });
    return clarifyResponse(
      usageFields,
      availableYears.length > 0
        ? `${year}년에는 「${item?.label}」 문항이 없습니다. ${availableYears.join("·")}년 중 하나로 다시 물어봐 주세요.`
        : undefined,
    );
  }

  // 6) 공개 집계 행 조회 → core 집계. 실패하면 가짜 숫자 없이 닫고,
  //    AI 차감이 있었다면 환불한다.
  const aggregate = await fetchAndAggregate(query, year, yearItem.id);
  if (!aggregate) {
    logEvent("aggregate_unavailable");
    await recordQuestion({
      question,
      outcome: "aggregate_unavailable",
      matchedBy,
      questionKey: query.questionKey,
      year,
      sido: query.sido,
      sigungu: query.sigungu,
      valueLabel: query.value ?? null,
      aiLevel,
    });
    if (charged) {
      const refunded = await refundUsage(user.id);
      if (refunded) {
        usageFields = {
          remaining: refunded.remaining,
          limit: DAILY_LIMIT,
          resets_at: refunded.resets_at,
        };
      }
    }
    return jsonResponse(503, {
      status: "error",
      message: charged
        ? "공개 집계를 불러오지 못해 질문 횟수를 차감하지 않았습니다. 잠시 후 다시 시도해 주세요."
        : "공개 집계를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      ...usageFields,
    });
  }

  const top = aggregate.breakdown?.[0] ?? null;
  logEvent(`answered_${aggregate.status}`);
  await recordQuestion({
    question,
    outcome: aggregate.status,
    matchedBy,
    questionKey: query.questionKey,
    year,
    sido: query.sido,
    sigungu: query.sigungu,
    valueLabel: query.value ?? null,
    aiLevel,
  });
  return jsonResponse(200, {
    status: aggregate.status,
    result: {
      status: aggregate.status,
      year,
      region: query.sigungu ? `${query.sido} ${query.sigungu}` : query.sido,
      item_label: yearItem.label,
      item_id: yearItem.id,
      // 화면 계약 유지용 필드. 숫자는 전부 core 계산값이다.
      value_label: query.value ?? top?.value ?? null,
      numerator_schools: aggregate.numerator ?? top?.count ?? null,
      denominator_schools: aggregate.denominator?.validSchoolCount ?? null,
      excluded_tie_schools: aggregate.tieExcludedCount,
      tie_excluded_available: aggregate.tieExcludedCount !== null,
      region_total_schools: aggregate.denominator?.regionTotalSchools ?? null,
      response_rate_percent: aggregate.denominator?.responseRate != null
        ? Math.round(aggregate.denominator.responseRate * 1000) / 10
        : null,
      breakdown: aggregate.breakdown,
      schools: aggregate.schools,
      message: aggregate.message,
    },
    ...usageFields,
  });
});
