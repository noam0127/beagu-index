// 배구지수 자연어 학교정보 Q&A — Edge Function 골격 (PR 후보, 미배포)
//
// 상태 전제: #713 배구지수 3.0 HOLD. 이 파일은 PR 골격이며, QA_ENABLED=true
// 로 켜기 전에는 모든 요청을 닫는다(fail-closed). 운영 배포·활성화는 별도 승인.
//
// 보안 경계 (명세 v2)
// - 데이터 검색·다수결 집계·비율 계산·소표본 차단은 서버/프로그램 코드가 한다.
//   AI는 질문을 허용된 JSON 의도(intent)로 해석하는 데만 쓴다.
// - AI로 보내는 것: 사용자 질문 + 문항 카탈로그 + 지역 목록 + 허용 연도뿐이다.
//   설문 원응답 행, 자유서술 원문, 교사 계정 정보, 학생 식별자료,
//   계정 ID·참여코드·세션 토큰은 어떤 경우에도 AI로 보내지 않는다.
// - 집계는 공개 집계 RPC(qa_public_aggregate)만 호출한다. 특히 2026년은
//   승인·공개된 집계만 읽으며, 비공개 원응답 테이블에는 접근하지 않는다.
// - 인증·관리자 확인·한도 카운터 중 하나라도 실패하면 열지 않고 닫는다.
// - 로그에는 질문 원문·계정 식별자를 남기지 않는다 (결과 코드만).
//
// 미완료 (TODO)
// - TODO(admin): 기존 사이트의 관리자 판정 방식과 맞춘다. 현재는
//   app_metadata.role === "admin" 또는 QA_ADMIN_USER_IDS 허용목록만 인정한다.
//   둘 다 없으면 전원 차단된다.
// - TODO(catalog): QUESTION_CATALOG의 id를 실제 공개 집계 문항 식별자로 교체.
// - TODO(aggregate): qa_public_aggregate RPC 본체를 승인된 공개 집계 소스에
//   연결한다. 마이그레이션 초안의 스텁은 예외를 던지므로 그전까지 집계
//   질문은 503으로 닫힌다 (가짜 숫자를 만들지 않는다).
// - TODO(refund): 제공자 장애·서버 오류 시 한도 환불 여부/방식 결정 후 구현.
//   현재는 ask 요청 1건당 1회 차감이 확정되며 환불 경로가 없다.
// - TODO(burst): 분당 버스트·동시 진행 제한은 아직 없다. 일일 한도만 강제한다.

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
const QA_ADMIN_USER_IDS = new Set(
  (Deno.env.get("QA_ADMIN_USER_IDS") ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean),
);

// 계정별 일일 AI 질문 한도. 기본 권장 20회, KST 자정 초기화 (초기화는 DB 함수 담당).
const DAILY_LIMIT = (() => {
  const parsed = Number.parseInt(Deno.env.get("QA_DAILY_LIMIT") ?? "20", 10);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 1000
    ? parsed
    : 20;
})();

const MAX_QUESTION_LENGTH = 500;
const AI_TIMEOUT_MS = 8_000;
const MIN_SCHOOLS_TO_PUBLISH = 3;

/* ------------------------------------------------------------------ *
 * 허용 목록 — AI 해석 결과는 이 목록 안에서만 유효하다.
 * ------------------------------------------------------------------ */

// TODO(catalog): id는 자리표시자다. 실제 공개 집계 문항 식별자로 교체할 것.
const QUESTION_CATALOG = [
  { id: "TODO_saturday_work", label: "토요근무", keywords: ["토요근무", "토요일 근무", "토요일 출근"] },
  { id: "TODO_social_club", label: "친목회", keywords: ["친목회", "친목"] },
  { id: "TODO_rest", label: "휴식", keywords: ["휴식", "점심시간", "휴게"] },
  { id: "TODO_teaching_hours", label: "수업시수", keywords: ["수업시수", "수업 시수", "시수"] },
] as const;

const REGIONS = [
  "전국", "서울", "부산", "대구", "인천", "광주", "대전", "울산", "세종",
  "경기", "강원", "충북", "충남", "전북", "전남", "경북", "경남", "제주",
] as const;

const ALLOWED_YEARS = [2023, 2024, 2025, 2026] as const;
const DEFAULT_YEAR = 2026;

type Intent = {
  kind: "aggregate" | "clarify";
  year: number;
  region: string;
  itemId: string;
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
 * 인증·관리자 확인 — fail-closed.
 * 토큰 검증은 Supabase Auth에 맡기고, 등급·권한은 요청 본문에서 받지 않는다.
 * ------------------------------------------------------------------ */

type AuthUser = { id: string; appMetadata: Record<string, unknown> };

async function authenticate(req: Request): Promise<AuthUser | null> {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ") || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return null;
  }
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": authHeader,
      },
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const user = await res.json();
    if (!user || typeof user.id !== "string") return null;
    return {
      id: user.id,
      appMetadata: (user.app_metadata ?? {}) as Record<string, unknown>,
    };
  } catch {
    return null;
  }
}

function isAdmin(user: AuthUser): boolean {
  // TODO(admin): 기존 관리자 판정과 일치시킬 것. 판정 근거가 없으면 차단.
  if (user.appMetadata["role"] === "admin") return true;
  return QA_ADMIN_USER_IDS.has(user.id);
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

/** 남은 횟수 조회 (차감 없음). 실패하면 null → 호출 측에서 닫는다. */
async function getUsage(accountId: string): Promise<UsageRow | null> {
  const rows = await callRpc<UsageRow[]>("qa_get_daily_usage", {
    p_account_id: accountId,
    p_limit: DAILY_LIMIT,
  });
  return rows && rows.length > 0 ? rows[0] : null;
}

/**
 * 한도 원자 증가 지점.
 * 동시 요청 경합은 DB 함수 qa_consume_daily_usage의 조건부 원자 증가가
 * 막는다 (확인 후 증가 방식 금지). RPC 실패 시 null → AI를 호출하지 않는다.
 */
async function consumeUsage(accountId: string): Promise<UsageRow | null> {
  const rows = await callRpc<UsageRow[]>("qa_consume_daily_usage", {
    p_account_id: accountId,
    p_limit: DAILY_LIMIT,
  });
  return rows && rows.length > 0 ? rows[0] : null;
}

/* ------------------------------------------------------------------ *
 * 규칙 매칭 — AI 없이 해석되면 AI를 호출하지 않는다.
 * 문항이 정확히 하나로 좁혀질 때만 성공으로 본다. 모호하면 AI/되묻기로 넘긴다.
 * ------------------------------------------------------------------ */

function matchByRules(question: string): Intent | null {
  const matchedItems = QUESTION_CATALOG.filter((item) =>
    item.keywords.some((keyword) => question.includes(keyword))
  );
  if (matchedItems.length !== 1) return null;

  const region = REGIONS.find((r) => r !== "전국" && question.includes(r)) ??
    "전국";

  const yearMatch = question.match(/20\d{2}/);
  const year = yearMatch ? Number.parseInt(yearMatch[0], 10) : DEFAULT_YEAR;
  if (!(ALLOWED_YEARS as readonly number[]).includes(year)) return null;

  return { kind: "aggregate", year, region, itemId: matchedItems[0].id };
}

/* ------------------------------------------------------------------ *
 * AI 해석 — 질문 + 카탈로그 + 지역 목록 + 허용 연도만 보낸다.
 * 제공자 순서: Workers AI → Groq → Gemini (QA_AI_PROVIDER_ORDER로 조정).
 * 키/모델 환경변수가 없는 제공자는 건너뛰고, 전부 없거나 실패하면
 * clarify(되묻기)로 떨어진다. AI가 숫자를 만들 경로는 없다.
 * ------------------------------------------------------------------ */

function buildInterpretationPrompt(question: string): {
  system: string;
  user: string;
} {
  const system = [
    "너는 학교정보 Q&A의 질문 해석기다. 질문에 직접 답하지 마라.",
    "아래 카탈로그·지역·연도 중에서만 골라 JSON 객체 하나만 출력하라.",
    '형식: {"kind":"aggregate"|"clarify","year":숫자,"region":"지역","item_id":"카탈로그 id"}',
    "문항이나 지역을 특정할 수 없으면 kind를 clarify로만 답하라. 되묻는 문장은 서버가 고정 문구로 낸다.",
    "숫자·비율·학교명을 지어내지 마라. 카탈로그에 없는 item_id를 만들지 마라.",
  ].join("\n");
  const user = JSON.stringify({
    question,
    catalog: QUESTION_CATALOG.map(({ id, label }) => ({ id, label })),
    regions: REGIONS,
    years: ALLOWED_YEARS,
  });
  return { system, user };
}

function parseIntent(raw: string): Intent | null {
  // 코드펜스가 섞여 와도 JSON 본문만 건진다.
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }

  if (parsed["kind"] === "clarify") {
    // AI가 만든 자유 문장은 사용자에게 그대로 내보내지 않는다.
    // 되묻기 문구는 핸들러의 고정 문구만 쓴다.
    return { kind: "clarify", year: DEFAULT_YEAR, region: "전국", itemId: "" };
  }
  if (parsed["kind"] !== "aggregate") return null;

  // 허용 목록 검증 — 목록 밖 값이면 집계로 진행하지 않는다.
  const year = typeof parsed["year"] === "number" ? parsed["year"] : DEFAULT_YEAR;
  const region = typeof parsed["region"] === "string" ? parsed["region"] : "";
  const itemId = typeof parsed["item_id"] === "string" ? parsed["item_id"] : "";
  if (!(ALLOWED_YEARS as readonly number[]).includes(year)) return null;
  if (!(REGIONS as readonly string[]).includes(region)) return null;
  if (!QUESTION_CATALOG.some((item) => item.id === itemId)) return null;

  return { kind: "aggregate", year, region, itemId };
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

async function interpretWithAi(question: string): Promise<Intent> {
  const clarify: Intent = {
    kind: "clarify",
    year: DEFAULT_YEAR,
    region: "전국",
    itemId: "",
  };

  const order = (Deno.env.get("QA_AI_PROVIDER_ORDER") ?? "workers,groq,gemini")
    .split(",").map((s) => s.trim()).filter((s) => s in AI_PROVIDERS);
  const { system, user } = buildInterpretationPrompt(question);

  for (const name of order) {
    const raw = await AI_PROVIDERS[name](system, user);
    if (raw === null) continue; // 키 없음/실패 → 다음 제공자
    const intent = parseIntent(raw);
    if (intent) return intent;
    // 형식이 깨진 응답은 다음 제공자로 폴백한다.
  }
  // 키가 하나도 없거나 전부 실패하면 되묻기로 떨어진다 (닫힌 실패).
  return clarify;
}

/* ------------------------------------------------------------------ *
 * 공개 집계 조회 — 공개 집계 RPC만 호출한다.
 * 2026년을 포함해 모든 연도가 이 경로만 쓴다. 원응답 접근 경로 없음.
 * ------------------------------------------------------------------ */

type AggregateRow = {
  status: "answered" | "tie_hold" | "private";
  value_label: string | null;
  numerator_schools: number | null;
  denominator_schools: number | null;
  excluded_tie_schools: number | null;
  region_total_schools: number | null;
  response_rate_percent: number | null;
};

async function fetchPublicAggregate(
  intent: Intent,
): Promise<AggregateRow | null> {
  const rows = await callRpc<AggregateRow[]>("qa_public_aggregate", {
    p_year: intent.year,
    p_region: intent.region,
    p_item_id: intent.itemId,
  });
  if (!rows || rows.length === 0) return null;
  const row = rows[0];

  // 방어적 재검증: 유효 응답 학교가 기준 미만이면 RPC가 무엇을 돌려줬든
  // 숫자를 모두 지우고 비공개로 만든다 (소표본 차단의 이중 강제).
  if (
    row.status === "private" ||
    typeof row.denominator_schools !== "number" ||
    row.denominator_schools < MIN_SCHOOLS_TO_PUBLISH
  ) {
    return {
      status: "private",
      value_label: null,
      numerator_schools: null,
      denominator_schools: null,
      excluded_tie_schools: null,
      region_total_schools: null,
      response_rate_percent: null,
    };
  }
  return row;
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

  // 1) 인증 → 2) 관리자 확인. 둘 중 하나라도 실패하면 데이터 없이 닫는다.
  const user = await authenticate(req);
  if (!user) {
    logEvent("unauthenticated");
    return jsonResponse(401, { status: "unauthenticated", message: "로그인이 필요합니다." });
  }
  if (!isAdmin(user)) {
    logEvent("forbidden_non_admin");
    return jsonResponse(403, {
      status: "forbidden",
      message: "관리자만 입장할 수 있습니다.",
    });
  }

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

  // 3) 규칙 매칭 먼저 — 명세 v2: 규칙 질의는 일일 한도를 차감하지 않는다.
  //    규칙으로 해석되면 카운터를 건드리지 않고 남은 횟수만 조회해 병기한다.
  //    (조회 실패 시에도 규칙 답변은 막지 않고 remaining만 null로 둔다.)
  const ruleIntent = matchByRules(question);
  let intent: Intent;
  let usageFields: {
    remaining: number | null;
    limit: number;
    resets_at: string | null;
  };
  if (ruleIntent) {
    const usage = await getUsage(user.id);
    usageFields = {
      remaining: usage?.remaining ?? null,
      limit: DAILY_LIMIT,
      resets_at: usage?.resets_at ?? null,
    };
    intent = ruleIntent;
  } else {
    // 4) AI 해석이 필요한 경우에만 한도를 원자적으로 차감한다.
    //    카운터 장애 시 AI 경로를 열지 않는다(fail-closed).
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
      return jsonResponse(429, {
        status: "limit_exceeded",
        remaining: 0,
        limit: DAILY_LIMIT,
        resets_at: usage.resets_at,
        message: "오늘의 AI 질문 한도를 모두 사용했습니다. 배구지수는 무료 웹으로 운영되어 계정별 일일 질문 수를 제한하고 있습니다. 한도는 자정(한국 시간)에 초기화되며, 그전에는 학교 검색과 통계에서 바로 확인할 수 있습니다.",
        links: [
          { label: "학교 검색", href: "/search.html" },
          { label: "통계 보기", href: "/statistics.html" },
        ],
      });
    }
    usageFields = {
      remaining: usage.remaining,
      limit: DAILY_LIMIT,
      resets_at: usage.resets_at,
    };
    intent = await interpretWithAi(question);
  }
  if (intent.kind === "clarify") {
    logEvent("clarify");
    return jsonResponse(200, {
      status: "clarify",
      // 고정 문구만 낸다. AI 자유 문장은 통과시키지 않는다.
      clarify_question:
        "어떤 지역·연도의 어떤 항목이 궁금하신가요? 예: 「2026년 부산 토요근무 현황 알려줘」",
      clarify_options: QUESTION_CATALOG.map(
        (item) => `${DEFAULT_YEAR}년 전국 ${item.label} 현황 알려줘`,
      ),
      ...usageFields,
    });
  }

  // 5) 공개 집계 RPC만 조회한다. 실패하면 가짜 숫자 없이 닫는다.
  const aggregate = await fetchPublicAggregate(intent);
  if (!aggregate) {
    logEvent("aggregate_unavailable");
    return jsonResponse(503, {
      status: "error",
      message: "공개 집계를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      ...usageFields,
    });
  }

  const itemLabel =
    QUESTION_CATALOG.find((item) => item.id === intent.itemId)?.label ?? "";

  logEvent(`answered_${aggregate.status}`);
  return jsonResponse(200, {
    status: aggregate.status,
    result: {
      status: aggregate.status,
      year: intent.year,
      region: intent.region,
      item_label: itemLabel,
      value_label: aggregate.value_label,
      numerator_schools: aggregate.numerator_schools,
      denominator_schools: aggregate.denominator_schools,
      excluded_tie_schools: aggregate.excluded_tie_schools,
      region_total_schools: aggregate.region_total_schools,
      response_rate_percent: aggregate.response_rate_percent,
    },
    ...usageFields,
  });
});
