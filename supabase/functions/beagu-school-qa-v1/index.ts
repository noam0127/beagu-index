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
  catalogForLevel,
  DEFAULT_SIDO,
  isValidSchoolQuery,
  limitExceededNotice,
  matchRuleQuery,
  matchServiceFaq,
  projectAggregateForLevel,
  resolveAiLevel,
  SCHOOL_LOOKUP_FILTERS,
  SCHOOL_PUBLIC_COLUMNS,
  sidoStandardFromName,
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

// Lv.2 일일 AI 질문 한도(정책 제안값 40). 관리자·Lv.1은 기본 20회를 쓴다.
const DAILY_LIMIT_LV2 = (() => {
  const parsed = Number.parseInt(Deno.env.get("QA_DAILY_LIMIT_LV2") ?? "40", 10);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 1000 ? parsed : 40;
})();

// 공개 Lv.0(비로그인, 규칙 질의만)은 별도 승인 때만 연다. 기본은 fail-closed.
const QA_ALLOW_PUBLIC_LV0 = Deno.env.get("QA_ALLOW_PUBLIC_LV0") === "true";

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
  // 승인된 확장 상세 문항만 2(Lv.2). 없으면 0(기본 문항).
  minLevel?: number;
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

// 개별 학교 질문 — school_item(설문 문항 대표값, Lv.1+) · school_info(공개 기본정보, 전 레벨).
// 학교 이름만으로 public.schools를 찾으므로 sido·sigungu는 없어도 된다.
type QaSchoolQuery = {
  intent: "school_item" | "school_info";
  sido: string | null;
  sigungu: string | null;
  questionKey: string | null;
  year: number | null;
  value: string | null;
  schoolQuery: string;
};

type QaAnyQuery = QaQuery | QaSchoolQuery;

/* ------------------------------------------------------------------ *
 * 응답 도우미
 * ------------------------------------------------------------------ */

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": QA_ALLOWED_ORIGIN,
    "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-beagu-session",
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
 * 참여코드 레벨 세션 확인 — beagu-level-api의 check()와 같은 규칙, fail-closed.
 *   1) X-Beagu-Session 토큰은 64자리 hex (원문은 저장·로그·AI 전송 금지)
 *   2) SHA-256 해시를 beagu_level_sessions.token_sha256과 대조
 *   3) 만료 확인 (access_level은 1 또는 2만 인정)
 *   4) Lv.2는 매 요청 beagu_has_earned_challenge_visitor로 획득 자격 재확인
 *   5) 세션 없음·실패는 유효한 Lv.0으로 강등하지 않는다. 공개 Lv.0은
 *      QA_ALLOW_PUBLIC_LV0=true 일 때만 허용하고 기본은 401로 닫는다.
 * ------------------------------------------------------------------ */

const textEncoder = new TextEncoder();

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", textEncoder.encode(value));
  return toHex(new Uint8Array(digest));
}

/** service_role PostgREST 조회 — 통신 실패와 "행 없음"을 구분한다. */
async function serviceGetChecked<T>(
  path: string,
): Promise<{ ok: true; data: T } | { ok: false }> {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return { ok: false };
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      headers: {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false };
  }
}

type LevelSessionRow = {
  access_level: number | string;
  expires_at: string;
  identity_visitor_id: string | null;
  identity_campaign: string | null;
};

type LevelSessionCheck =
  | { ok: true; level: 1 | 2; tokenSha256: string }
  | { ok: false; status: number; code: string; message: string };

async function verifyLevelSession(req: Request): Promise<LevelSessionCheck> {
  const token = (req.headers.get("X-Beagu-Session") ?? "").trim();
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return {
      ok: false, status: 401, code: "auth_required",
      message: "참여코드 세션이 유효하지 않습니다. 다시 로그인해 주세요.",
    };
  }
  const digest = await sha256Hex(token);
  const found = await serviceGetChecked<LevelSessionRow[]>(
    `beagu_level_sessions?select=access_level,expires_at,identity_visitor_id,identity_campaign` +
      `&token_sha256=eq.${digest}&limit=1`,
  );
  if (!found.ok) {
    return {
      ok: false, status: 503, code: "authorization_unavailable",
      message: "권한 확인 서버에 연결하지 못했습니다.",
    };
  }
  const row = Array.isArray(found.data) ? found.data[0] : null;
  const expiresAt = row ? Date.parse(row.expires_at) : Number.NaN;
  const level = row ? Number(row.access_level) : 0;
  if (!row || !Number.isFinite(expiresAt) || expiresAt <= Date.now() || (level !== 1 && level !== 2)) {
    return {
      ok: false, status: 401, code: "auth_required",
      message: "참여코드 세션이 만료되었거나 확인할 수 없습니다. 다시 로그인해 주세요.",
    };
  }
  // Lv.2는 매 요청 획득 자격을 재확인한다(추천 프로필 비활성화 시 즉시 회수).
  if (level >= 2 && row.identity_campaign === "2026" && row.identity_visitor_id) {
    const earned = await callRpc<boolean>("beagu_has_earned_challenge_visitor", {
      p_visitor: row.identity_visitor_id,
    });
    if (earned === null) {
      return {
        ok: false, status: 503, code: "authorization_unavailable",
        message: "권한 확인 서버에 연결하지 못했습니다.",
      };
    }
    if (earned !== true) {
      return {
        ok: false, status: 401, code: "auth_required",
        message: "Lv.2 자격이 확인되지 않아 참여코드 세션을 다시 인증해 주세요.",
      };
    }
  }
  return { ok: true, level: level as 1 | 2, tokenSha256: digest };
}

type Caller = {
  kind: "admin" | "session" | "public";
  level: 0 | 1 | 2;
  accountId: string | null;
  subjectKey: string | null;
  sessionInvalid?: boolean;
};

type CallerResolution =
  | { ok: true; caller: Caller }
  | { ok: false; status: number; code: string; message: string };

async function resolveCaller(req: Request): Promise<CallerResolution> {
  const authHeader = req.headers.get("Authorization") ?? "";
  let adminFailure: { status: number; code: string; message: string } | null = null;

  // 1) 관리자 Bearer 경로(기존 유지). 성공하면 레벨 2 관리자로 본다.
  if (/^Bearer [A-Za-z0-9._-]+$/.test(authHeader)) {
    const admin = await verifyAdmin(req);
    if (admin.ok) {
      return { ok: true, caller: { kind: "admin", level: 2, accountId: admin.user.id, subjectKey: null } };
    }
    if (admin.status === 503) return { ok: false, status: admin.status, code: admin.code, message: admin.message };
    adminFailure = { status: admin.status, code: admin.code, message: admin.message };
  }

  // 2) 참여코드 세션 경로(X-Beagu-Session).
  let sessionFailure: { status: number; code: string; message: string } | null = null;
  if ((req.headers.get("X-Beagu-Session") ?? "").trim()) {
    const session = await verifyLevelSession(req);
    if (session.ok) {
      // 토큰 원문·해시를 카운터 키로 쓰지 않는다. 해시의 해시인 비가역 키만 만든다.
      const subjectKey = await sha256Hex(`qa-subject-v1:${session.tokenSha256}`);
      return { ok: true, caller: { kind: "session", level: session.level, accountId: null, subjectKey } };
    }
    if (session.status === 503) return { ok: false, status: session.status, code: session.code, message: session.message };
    sessionFailure = { status: session.status, code: session.code, message: session.message };
  }

  // 3) 공개 Lv.0은 별도 승인(QA_ALLOW_PUBLIC_LV0=true) 때만 연다. 기본은 fail-closed.
  //    세션이 확인되지 않았으면 유효한 Lv.0 세션으로 강등하지 않고 공개 Lv.0으로만 본다.
  if (QA_ALLOW_PUBLIC_LV0) {
    return {
      ok: true,
      caller: {
        kind: "public", level: 0, accountId: null, subjectKey: null,
        ...(sessionFailure ? { sessionInvalid: true } : {}),
      },
    };
  }

  if (adminFailure) return { ok: false, ...adminFailure };
  if (sessionFailure) return { ok: false, ...sessionFailure };
  return {
    ok: false, status: 401, code: "auth_required",
    message: "참여코드로 로그인하거나 관리자 계정으로 입장해 주세요.",
  };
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

// 호출자별 일일 한도 — 관리자 20회, Lv.1 20회, Lv.2 40회(제안),
// 공개 Lv.0은 규칙·FAQ 질의만 허용하므로 카운터를 쓰지 않는다(한도 0).
function dailyLimitFor(caller: Caller): number {
  if (caller.kind === "admin") return DAILY_LIMIT;
  if (caller.kind === "session") return caller.level >= 2 ? DAILY_LIMIT_LV2 : DAILY_LIMIT;
  return 0;
}

async function getDailyUsage(caller: Caller, limit: number): Promise<UsageRow | null> {
  if (caller.kind === "admin" && caller.accountId) {
    const rows = await callRpc<UsageRow[]>("qa_get_daily_usage", {
      p_account_id: caller.accountId,
      p_limit: limit,
    });
    return rows && rows.length > 0 ? rows[0] : null;
  }
  if (caller.kind === "session" && caller.subjectKey) {
    const rows = await callRpc<UsageRow[]>("qa_get_subject_daily_usage", {
      p_subject_key: caller.subjectKey,
      p_limit: limit,
    });
    return rows && rows.length > 0 ? rows[0] : null;
  }
  return null;
}

/**
 * 한도 원자 증가 지점. 동시 요청 경합은 DB 함수의 조건부 원자 증가가 막는다.
 * RPC 실패 시 null → AI를 호출하지 않는다.
 */
async function consumeDailyUsage(caller: Caller, limit: number): Promise<UsageRow | null> {
  if (caller.kind === "admin" && caller.accountId) {
    const rows = await callRpc<UsageRow[]>("qa_consume_daily_usage", {
      p_account_id: caller.accountId,
      p_limit: limit,
    });
    return rows && rows.length > 0 ? rows[0] : null;
  }
  if (caller.kind === "session" && caller.subjectKey) {
    const rows = await callRpc<UsageRow[]>("qa_consume_subject_daily_usage", {
      p_subject_key: caller.subjectKey,
      p_limit: limit,
    });
    return rows && rows.length > 0 ? rows[0] : null;
  }
  return null;
}

/**
 * 한도 환불. AI 제공자 전멸·집계 실패처럼 답변을 만들지 못한 경우에만
 * 차감 1회를 되돌린다. 환불 자체가 실패하면 로그만 남기고 원래 오류를
 * 그대로 돌려준다(환불 실패를 성공으로 위장하지 않는다).
 */
async function refundDailyUsage(caller: Caller, limit: number): Promise<UsageRow | null> {
  let row: UsageRow | null = null;
  if (caller.kind === "admin" && caller.accountId) {
    const rows = await callRpc<UsageRow[]>("qa_refund_daily_usage", {
      p_account_id: caller.accountId,
      p_limit: limit,
    });
    row = rows && rows.length > 0 ? rows[0] : null;
  } else if (caller.kind === "session" && caller.subjectKey) {
    const rows = await callRpc<UsageRow[]>("qa_refund_subject_daily_usage", {
      p_subject_key: caller.subjectKey,
      p_limit: limit,
    });
    row = rows && rows.length > 0 ? rows[0] : null;
  }
  logEvent(row ? "usage_refunded" : "usage_refund_failed");
  return row;
}

type BurstRow = {
  allowed: boolean;
  used_count: number;
  retry_after_seconds: number;
};

/** 분당 버스트 원자 증가. RPC 실패 시 null → 질문을 받지 않는다. */
async function consumeBurst(caller: Caller, limit: number): Promise<BurstRow | null> {
  if (caller.kind === "admin" && caller.accountId) {
    const rows = await callRpc<BurstRow[]>("qa_consume_burst", {
      p_account_id: caller.accountId,
      p_limit: limit,
    });
    return rows && rows.length > 0 ? rows[0] : null;
  }
  if (caller.kind === "session" && caller.subjectKey) {
    const rows = await callRpc<BurstRow[]>("qa_consume_subject_burst", {
      p_subject_key: caller.subjectKey,
      p_limit: limit,
    });
    return rows && rows.length > 0 ? rows[0] : null;
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * AI 해석 — 질문 + 카탈로그 + 지역 목록 + 허용 연도만 보낸다.
 * 출력 검증은 core validateAiQuery(화이트리스트·인젝션 방어)가 한다.
 * 제공자 순서: Workers AI → Groq → Gemini (QA_AI_PROVIDER_ORDER로 조정).
 * ------------------------------------------------------------------ */

type AiProviderResult =
  | { ok: true; text: string }
  | { ok: false; code: string };

// 제공자 HTTP 실패를 짧은 진단 코드로 바꾼다(상태 코드·오류 이유만, 키·원문 없음).
async function providerFailureCode(provider: string, res: Response): Promise<string> {
  let reason = "";
  try {
    const body = await res.json();
    const err = body?.error;
    if (err && typeof err === "object") {
      const detail = Array.isArray(err.details)
        ? err.details.find((d: { reason?: unknown }) =>
          d && typeof d.reason === "string" && d.reason !== ""
        )
        : null;
      reason = [err.status, detail?.reason]
        .filter((s: unknown) => typeof s === "string" && s !== "")
        .map((s: string) => s.replace(/[^A-Za-z0-9_]/g, "_"))
        .join("/");
    }
  } catch {
    // 본문이 JSON이 아니면 상태 코드만 남긴다.
  }
  const code = `http_${res.status}${reason ? ":" + reason : ""}`;
  console.error(JSON.stringify({ fn: "beagu-school-qa-v1", provider, code }));
  return code;
}

function providerExceptionCode(provider: string, err: unknown): string {
  const name = (err as { name?: unknown })?.name;
  const code = name === "TimeoutError" || name === "AbortError" ? "timeout" : "network_error";
  console.error(JSON.stringify({ fn: "beagu-school-qa-v1", provider, code }));
  return code;
}

function buildInterpretationPrompt(question: string, catalog: CatalogItem[] = QUESTION_CATALOG): {
  system: string;
  user: string;
} {
  // 상대 연도(「작년」 등)를 계산할 수 있도록 한국시간 오늘 날짜를 알려 준다.
  const todayKst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const thisYear = Number(todayKst.slice(0, 4));
  const lastYear = thisYear - 1;
  const system = [
    "너는 학교정보 Q&A의 질문 해석기다. 질문에 직접 답하지 마라.",
    "아래 카탈로그·지역·연도 중에서만 골라 JSON 객체 하나만 출력하라.",
    '형식: {"intent":"list"|"ratio"|"school_item"|"school_info","sido":"시도 정식명 또는 null","sigungu":null,"questionKey":"카탈로그 key 또는 null","year":숫자 또는 null,"value":null,"schoolQuery":null}',
    "지역 전체의 비율·목록·분포를 묻는 질문(예: 「부산 초등학교들은 토요일에 출근해?」)은 학교 이름이 없으므로 intent를 \"ratio\"(비율) 또는 \"list\"(목록)로 두고 schoolQuery는 null로 적는다.",
    "질문에 개별 초등학교 이름이 있을 때만 schoolQuery에 그 학교 이름을 그대로 적는다(예: \"명주초\"). 설문 문항을 물으면 intent는 school_item, 위치·주소·교육지원청 같은 기본정보를 물으면 school_info다. 이때 지역이 있으면 sido에 시도 정식명을, 없으면 null을 적는다.",
    "학교 이름이 없으면 school_item·school_info를 쓰지 마라. school_item·school_info에서는 schoolQuery를 비워 두지 마라.",
    `오늘은 ${todayKst}(한국시간)이다. 「작년」은 ${lastYear}년, 「재작년」은 ${lastYear - 1}년으로 적는다. 「올해」를 가리키거나 연도 언급이 없으면 year는 null로 둔다.`,
    "문항이나 지역을 특정할 수 없으면 빈 객체 {}만 출력하라. 되묻는 문장은 서버가 고정 문구로 낸다.",
    "숫자·비율·질문에 없는 학교명을 지어내지 마라. 카탈로그에 없는 questionKey를 만들지 마라.",
  ].join("\n");
  const user = JSON.stringify({
    question,
    catalog: catalog.map(({ key, label }) => ({ key, label })),
    regions: DEFAULT_SIDO.map((r: { name: string }) => r.name),
    years: ALLOWED_YEARS,
  });
  return { system, user };
}

async function callWorkersAi(system: string, user: string): Promise<AiProviderResult> {
  const accountId = Deno.env.get("WORKERS_AI_ACCOUNT_ID");
  const apiToken = Deno.env.get("WORKERS_AI_API_TOKEN");
  const model = Deno.env.get("WORKERS_AI_MODEL");
  if (!accountId || !apiToken || !model) return { ok: false, code: "not_configured" };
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
    if (!res.ok) return { ok: false, code: await providerFailureCode("workers", res) };
    const data = await res.json();
    const text = data?.result?.response;
    if (typeof text !== "string" || text.trim() === "") return { ok: false, code: "empty" };
    return { ok: true, text };
  } catch (err) {
    return { ok: false, code: providerExceptionCode("workers", err) };
  }
}

async function callGroq(system: string, user: string): Promise<AiProviderResult> {
  const apiKey = Deno.env.get("GROQ_API_KEY");
  const model = Deno.env.get("GROQ_MODEL");
  if (!apiKey || !model) return { ok: false, code: "not_configured" };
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
    if (!res.ok) return { ok: false, code: await providerFailureCode("groq", res) };
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || text.trim() === "") return { ok: false, code: "empty" };
    return { ok: true, text };
  } catch (err) {
    return { ok: false, code: providerExceptionCode("groq", err) };
  }
}

async function callGemini(system: string, user: string): Promise<AiProviderResult> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  const model = Deno.env.get("GEMINI_MODEL");
  if (!apiKey || !model) return { ok: false, code: "not_configured" };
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
          generationConfig: {
            // 질문 해석은 짧은 JSON 객체 하나다. 현재 모델(gemini-3.5-flash-lite)은
            // 기본 thinking 수준이 MINIMAL이라 별도 thinking 설정 없이 빠르게 답한다.
            // Gemini 3.x는 temperature와 2.5식 thinkingBudget을 deprecated로 보며,
            // thinkingBudget은 400 INVALID_ARGUMENT를 낼 수 있어 보내지 않는다.
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      },
    );
    if (!res.ok) return { ok: false, code: await providerFailureCode("gemini", res) };
    const data = await res.json();
    const parts = Array.isArray(data?.candidates?.[0]?.content?.parts)
      ? data.candidates[0].content.parts
      : [];
    // thinking 파트(thought:true)가 앞에 와도 최종 답변 파트만 꺼낸다.
    const text = parts.find((p: { thought?: boolean; text?: unknown }) =>
      p && p.thought !== true && typeof p.text === "string" && p.text.trim() !== ""
    )?.text;
    if (typeof text !== "string") {
      const finish = data?.candidates?.[0]?.finishReason ?? data?.promptFeedback?.blockReason ?? "none";
      const code = `empty:${String(finish).replace(/[^A-Za-z0-9_]/g, "_")}`;
      console.error(JSON.stringify({ fn: "beagu-school-qa-v1", provider: "gemini", code }));
      return { ok: false, code };
    }
    return { ok: true, text };
  } catch (err) {
    return { ok: false, code: providerExceptionCode("gemini", err) };
  }
}

const AI_PROVIDERS: Record<
  string,
  (system: string, user: string) => Promise<AiProviderResult>
> = {
  workers: callWorkersAi,
  groq: callGroq,
  gemini: callGemini,
};

type InterpretResult =
  | { kind: "query"; query: QaAnyQuery }
  // AI가 답했지만 질의로 확정 불가 (차감 유지). rejections·outputs는 관리자 진단용.
  | { kind: "clarify"; rejections: string[]; outputs: string[] }
  | { kind: "provider_down"; failures: string[] }; // 제공자 전멸/형식 붕괴 (차감 환불 대상)

async function interpretWithAi(question: string, catalog: CatalogItem[] = QUESTION_CATALOG): Promise<InterpretResult> {
  const order = (Deno.env.get("QA_AI_PROVIDER_ORDER") ?? "workers,groq,gemini")
    .split(",").map((s) => s.trim()).filter((s) => s in AI_PROVIDERS);
  const { system, user } = buildInterpretationPrompt(question, catalog);

  let sawResponse = false;
  const failures: string[] = [];
  const rejections: string[] = [];
  const outputs: string[] = [];
  for (const name of order) {
    const result = await AI_PROVIDERS[name](system, user);
    if (!result.ok) {
      // 키가 없는 제공자는 장애가 아니므로 진단 코드에 넣지 않는다.
      if (result.code !== "not_configured") failures.push(`${name}:${result.code}`);
      continue; // 키 없음/장애 → 다음 제공자
    }
    sawResponse = true;
    // 검증은 core가 한다. 허용 밖 키·값·인젝션은 전부 clarify로 떨어진다.
    const validated = validateAiQuery(result.text, { catalog });
    if (validated.ok) return { kind: "query", query: validated.query as QaAnyQuery };
    // 빈 객체·허용 밖 값은 "해석 불가"로 보고 다음 제공자를 시도한다.
    rejections.push(`${name}:${String(validated.reason ?? "rejected")}`);
    outputs.push(result.text.replace(/\s+/g, " ").trim().slice(0, 200));
  }
  // 응답을 하나라도 받았으면 해석 불가(clarify), 전부 무응답이면 제공자 장애.
  return sawResponse ? { kind: "clarify", rejections, outputs } : { kind: "provider_down", failures };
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
  catalog: CatalogItem[] = QUESTION_CATALOG,
  adminDiag = "",
): Response {
  logEvent("clarify");
  return jsonResponse(200, {
    status: "clarify",
    // 고정 문구만 낸다. AI 자유 문장은 통과시키지 않는다.
    // adminDiag는 관리자 호출에만 붙는 실패 이유 코드·모델 출력 요약이다.
    clarify_question: message ??
      "어떤 지역·연도의 어떤 항목이 궁금하신가요? 예: 「2025년 부산 토요근무 비율 알려줘」" + adminDiag,
    clarify_options: catalog.map(
      (item) => `${DEFAULT_YEAR}년 부산 ${item.label} 비율 알려줘`,
    ),
    ...usageFields,
  });
}

/* ------------------------------------------------------------------ *
 * 개별 학교 질문 — "명주초 친목회 있어?"(school_item, Lv.1+),
 * "명주초 어디 있어?"(school_info, 전 레벨).
 *
 * 학교 이름은 public.schools의 공개 기본 컬럼(SCHOOL_PUBLIC_COLUMNS)으로만
 * 찾는다. 위치·주소·교육지원청·설립구분은 이미 공개된 기본정보이고,
 * 설문 응답·개인정보 컬럼은 select에 넣지 않는다.
 * ------------------------------------------------------------------ */

type SchoolPublicRow = {
  school_id: string;
  school_name: string;
  sido_standard: string;
  support_office: string | null;
  education_office: string | null;
  address: string | null;
  establishment: string | null;
};

type SchoolLookup =
  | { kind: "found"; school: SchoolPublicRow }
  | { kind: "none" }
  | { kind: "multiple"; schools: SchoolPublicRow[] }
  | { kind: "error" };

const SCHOOL_ITEM_LEVEL_MESSAGE =
  "개별 학교의 상세 조사 결과는 Lv.1(참여코드 인증) 이상 회원만 볼 수 있습니다.";

// 기존 학교 상세 화면의 주소는 school-report.html?school_id=<id>다.
function schoolReportUrl(schoolId: string): string {
  return "school-report.html?school_id=" + encodeURIComponent(schoolId);
}

// 주소에서 시군구 토큰(예: 해운대구, 분당구)을 꺼낸다. 되묻기 선택지에 쓴다.
function sigunguFromAddress(address: string | null): string | null {
  if (!address) return null;
  const tokens = address.trim().split(/\s+/);
  if (tokens.length >= 2 && /^[가-힣]{1,4}(구|군)$/.test(tokens[1])) return tokens[1];
  if (tokens.length >= 3 && /^[가-힣]{1,4}구$/.test(tokens[2])) return tokens[2];
  return null;
}

function schoolOfficeLabel(school: SchoolPublicRow): string {
  return [school.sido_standard, school.support_office].filter(Boolean).join(" ");
}

async function findSchools(
  schoolQuery: string,
  sidoName: string | null,
  sigungu: string | null,
): Promise<SchoolLookup> {
  if (!isValidSchoolQuery(schoolQuery)) return { kind: "none" };
  const params = new URLSearchParams();
  params.set("select", SCHOOL_PUBLIC_COLUMNS);
  params.set("status", `eq.${SCHOOL_LOOKUP_FILTERS.status}`);
  params.set("school_kind", `eq.${SCHOOL_LOOKUP_FILTERS.schoolKind}`);
  params.set("school_name", `ilike.*${schoolQuery}*`);
  const sidoStandard = sidoName ? sidoStandardFromName(sidoName) : null;
  if (sidoStandard) params.set("sido_standard", `eq.${sidoStandard}`);
  if (sigungu) params.set("address", `ilike.*${sigungu}*`);
  params.set("limit", "10");
  const found = await serviceGetChecked<SchoolPublicRow[]>(`schools?${params.toString()}`);
  if (!found.ok) return { kind: "error" };
  const rows = (Array.isArray(found.data) ? found.data : []).filter((row) =>
    row && typeof row.school_id === "string" && typeof row.school_name === "string"
  );
  if (rows.length === 0) return { kind: "none" };
  if (rows.length === 1) return { kind: "found", school: rows[0] };
  // 같은 이름이 여러 곳이면 지역을 함께 적으라고 되묻는다(최대 5곳).
  return { kind: "multiple", schools: rows.slice(0, 5) };
}

type UsageFields = {
  remaining: number | null;
  limit: number | null;
  resets_at: string | null;
};

type SchoolAnswerInput = {
  question: string;
  query: QaSchoolQuery;
  caller: Caller;
  userLevel: 0 | 1 | 2;
  matchedBy: "rule" | "ai";
  aiLevel: "basic" | "smart" | "deep";
  charged: boolean;
  dailyLimit: number;
  usageFields: UsageFields;
  basePayload: Record<string, unknown>;
};

function schoolClarify(
  input: SchoolAnswerInput,
  message: string,
  options: string[] = [],
): Response {
  logEvent("clarify");
  return jsonResponse(200, {
    status: "clarify",
    message,
    clarify_question: message,
    ...(options.length > 0 ? { clarify_options: options } : {}),
    ...input.basePayload,
    ...input.usageFields,
  });
}

async function answerSchoolQuery(input: SchoolAnswerInput): Promise<Response> {
  const { question, query, userLevel, matchedBy, aiLevel, basePayload, usageFields } = input;
  const isItem = query.intent === "school_item";
  const logBase = {
    question,
    matchedBy,
    questionKey: query.questionKey,
    year: query.year,
    sido: query.sido,
    sigungu: query.sigungu,
    aiLevel,
  };

  // 1) school_item은 Lv.1 이상만. Lv.0에는 학교 존재 여부·자료 유무를
  //    어떤 것도 알려 주지 않고, 학교 명부를 조회하기 전에 닫는다.
  if (isItem && userLevel < 1) {
    logEvent("level_locked");
    await recordQuestion({ ...logBase, outcome: "level_locked" });
    return jsonResponse(200, {
      status: "level_locked",
      intent: "school_item",
      ...basePayload,
      required_level: 1,
      message: SCHOOL_ITEM_LEVEL_MESSAGE,
      ...usageFields,
    });
  }

  // 2) 연도·문항 확정 — school_item은 그 연도에 문항이 있어야 숫자를 만든다.
  let year = query.year ?? DEFAULT_YEAR;
  let item: CatalogItem | undefined;
  let yearItem: { id: string; label: string } | null = null;
  if (isItem) {
    item = QUESTION_CATALOG.find((c) => c.key === query.questionKey);
    if (item && (Number(item.minLevel) || 0) > userLevel) {
      logEvent("level_required");
      await recordQuestion({ ...logBase, year, outcome: "level_required" });
      return jsonResponse(403, {
        status: "level_required",
        error: "level_required",
        required_level: Number(item.minLevel) || 0,
        ai_level: aiLevel,
        ...basePayload,
        message: `「${item.label}」 문항은 Lv.${Number(item.minLevel) || 0} 이상에서 볼 수 있습니다.`,
      });
    }
    yearItem = item?.yearIds[year] ?? null;
    if (!item || !(ALLOWED_YEARS as readonly number[]).includes(year) || !yearItem) {
      const availableYears = item ? ALLOWED_YEARS.filter((y) => item.yearIds[y]) : [];
      await recordQuestion({ ...logBase, year, outcome: "clarify" });
      return schoolClarify(
        input,
        availableYears.length > 0
          ? `${year}년에는 「${item?.label}」 문항이 없습니다. ${availableYears.join("·")}년 중 하나로 다시 물어봐 주세요.`
          : "질문을 정확히 이해하지 못했습니다. 지역과 궁금한 항목을 나눠서 다시 적어 주세요.",
      );
    }
  }

  // 3) 학교 이름으로 public.schools 공개 기본 컬럼 조회.
  const lookup = await findSchools(query.schoolQuery, query.sido, query.sigungu);
  if (lookup.kind === "error") {
    logEvent("school_lookup_unavailable");
    await recordQuestion({ ...logBase, year: isItem ? year : null, outcome: "school_lookup_unavailable" });
    if (input.charged) {
      const refunded = await refundDailyUsage(input.caller, input.dailyLimit);
      if (refunded) {
        usageFields.remaining = refunded.remaining;
        usageFields.resets_at = refunded.resets_at;
      }
    }
    return jsonResponse(503, {
      status: "error",
      ...basePayload,
      message: input.charged
        ? "학교 정보를 불러오지 못해 질문 횟수를 차감하지 않았습니다. 잠시 후 다시 시도해 주세요."
        : "학교 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      ...usageFields,
    });
  }
  if (lookup.kind === "none") {
    await recordQuestion({ ...logBase, year: isItem ? year : null, outcome: "clarify" });
    return schoolClarify(
      input,
      "해당 이름의 초등학교를 찾지 못했습니다. 학교 전체 이름을 확인해 주세요.",
    );
  }
  if (lookup.kind === "multiple") {
    const list = lookup.schools
      .map((s) => `${s.school_name}(${schoolOfficeLabel(s)})`)
      .join(", ");
    const options = lookup.schools.map((s) =>
      [s.sido_standard, sigunguFromAddress(s.address), s.school_name].filter(Boolean).join(" ")
    );
    await recordQuestion({ ...logBase, year: isItem ? year : null, outcome: "clarify" });
    return schoolClarify(
      input,
      "같은 이름의 학교가 여러 곳입니다. 지역명을 함께 적어 다시 물어봐 주세요: " + list,
      options,
    );
  }

  const school = lookup.school;

  // 4) school_info — 이미 공개된 학교 기본정보를 전 레벨에 바로 답한다.
  if (!isItem) {
    logEvent("answered_school_info");
    await recordQuestion({
      ...logBase,
      sido: school.sido_standard,
      outcome: "answered",
    });
    const lastCode = school.school_name.charCodeAt(school.school_name.length - 1);
    const particle = lastCode >= 0xac00 && lastCode <= 0xd7a3 && (lastCode - 0xac00) % 28 !== 0
      ? "은"
      : "는";
    const office = school.support_office || school.sido_standard;
    const establishment = school.establishment ? `${school.establishment} ` : "";
    const addressText = school.address ? ` 주소는 ${school.address}입니다.` : "";
    const message =
      `${school.school_name}${particle} ${office} 관할 ${establishment}초등학교입니다.${addressText}`;
    return jsonResponse(200, {
      status: "answered",
      intent: "school_info",
      ...basePayload,
      ai_level: aiLevel,
      school_id: school.school_id,
      school_name: school.school_name,
      region: school.sido_standard,
      support_office: school.support_office ?? null,
      education_office: school.education_office ?? null,
      address: school.address ?? null,
      establishment: school.establishment ?? null,
      school_url: schoolReportUrl(school.school_id),
      message,
      ...usageFields,
    });
  }

  // 5) school_item — 해당 연도·문항의 공개 승인 대표값을 그 학교 행에서만 읽는다.
  const rows = await callRpc<Array<{ school_id: string; responses: string[] | null }>>(
    "qa_public_school_rows",
    {
      p_year: year,
      p_sido: school.sido_standard,
      p_sigungu: null,
      p_item_id: yearItem.id,
    },
  );
  if (rows === null) {
    logEvent("aggregate_unavailable");
    await recordQuestion({
      ...logBase,
      year,
      sido: school.sido_standard,
      sigungu: null,
      outcome: "aggregate_unavailable",
    });
    if (input.charged) {
      const refunded = await refundDailyUsage(input.caller, input.dailyLimit);
      if (refunded) {
        usageFields.remaining = refunded.remaining;
        usageFields.resets_at = refunded.resets_at;
      }
    }
    return jsonResponse(503, {
      status: "error",
      ...basePayload,
      message: input.charged
        ? "공개 집계를 불러오지 못해 질문 횟수를 차감하지 않았습니다. 잠시 후 다시 시도해 주세요."
        : "공개 집계를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      ...usageFields,
    });
  }
  const row = rows.find((r) => r && r.school_id === school.school_id) ?? null;
  const responses = Array.isArray(row?.responses)
    ? row!.responses.filter((v) => typeof v === "string" && v.trim() !== "")
    : [];
  const valueLabel = responses.length > 0 ? responses.join(", ") : null;
  const message = valueLabel
    ? `${year}년 ${school.school_name}(${school.sido_standard})의 「${yearItem.label}」 공개 승인 대표값은 「${valueLabel}」입니다.`
    : `${year}년 ${school.school_name}(${school.sido_standard})의 「${yearItem.label}」 문항은 아직 공개 승인된 대표값이 없습니다.`;
  logEvent("answered_school_item");
  await recordQuestion({
    ...logBase,
    year,
    sido: school.sido_standard,
    sigungu: null,
    valueLabel,
    outcome: "answered",
  });
  return jsonResponse(200, {
    status: "answered",
    intent: "school_item",
    ...basePayload,
    ai_level: aiLevel,
    school_id: school.school_id,
    school_name: school.school_name,
    region: school.sido_standard,
    support_office: school.support_office ?? null,
    address: school.address ?? null,
    year,
    item_label: yearItem.label,
    item_id: yearItem.id,
    value_label: valueLabel,
    school_url: schoolReportUrl(school.school_id),
    message,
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

  // 1) 인증 — 관리자 Bearer 토큰(기존) 또는 참여코드 세션(X-Beagu-Session).
  //    공개 Lv.0은 QA_ALLOW_PUBLIC_LV0=true 일 때만 허용한다(fail-closed).
  const resolved = await resolveCaller(req);
  if (!resolved.ok) {
    logEvent(resolved.code);
    return jsonResponse(resolved.status, { status: resolved.code, message: resolved.message });
  }
  const caller = resolved.caller;
  const userLevel = caller.level;
  const dailyLimit = dailyLimitFor(caller);
  const basePayload = {
    user_level: userLevel,
    level: userLevel,
    auth_kind: caller.kind,
    ...(caller.sessionInvalid ? { session_invalid: true } : {}),
  };

  const action = body["action"];

  // 세션 확인(init): 한도를 차감하지 않고 남은 횟수와 확인된 레벨을 돌려준다.
  if (action === "session" || action === "init") {
    const usage = dailyLimit > 0 ? await getDailyUsage(caller, dailyLimit) : null;
    if (dailyLimit > 0 && !usage) {
      logEvent("usage_lookup_failed");
      return jsonResponse(503, {
        status: "error",
        message: "한도 정보를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      });
    }
    return jsonResponse(200, {
      status: "ok",
      ...basePayload,
      remaining: usage?.remaining ?? null,
      limit: dailyLimit,
      resets_at: usage?.resets_at ?? null,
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

  // 2) AI 수준 서버 강제 — basic(0) · smart(1) · deep(2).
  //    클라이언트가 고른 ai_level이 확인된 레벨을 넘으면 403 level_required.
  const resolvedAi = resolveAiLevel(body["ai_level"], userLevel);
  if (!resolvedAi.ok) {
    if (resolvedAi.reason === "level_required") {
      logEvent("level_required");
      await recordQuestion({
        question,
        outcome: "level_required",
        matchedBy: null,
        aiLevel: (resolvedAi.ai_level as string | null) ?? null,
      });
      return jsonResponse(403, {
        status: "level_required",
        error: "level_required",
        required_level: resolvedAi.required_level,
        ai_level: resolvedAi.ai_level,
        ...basePayload,
        message: resolvedAi.message,
      });
    }
    return jsonResponse(400, {
      status: "error",
      error: "invalid_ai_level",
      ...basePayload,
      message: resolvedAi.message,
    });
  }
  const aiLevel = resolvedAi.ai_level as "basic" | "smart" | "deep";
  let usageFields: {
    remaining: number | null;
    limit: number | null;
    resets_at: string | null;
  } = { remaining: null, limit: dailyLimit, resets_at: null };

  // 3) 분당 버스트 제한 — 한도 카운터가 있는 호출자(관리자·세션)에 일일 차감 전에 강제한다.
  if (dailyLimit > 0) {
    const burst = await consumeBurst(caller, BURST_LIMIT);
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
        ...basePayload,
        message: `질문이 너무 빠릅니다. ${burst.retry_after_seconds}초 뒤에 다시 시도해 주세요.`,
      });
    }
  }

  // 확인된 레벨이 볼 수 있는 문항만 남긴다(확장 상세 문항은 Lv.2에만 노출).
  const catalog = catalogForLevel(QUESTION_CATALOG, userLevel);

  // 4) 규칙 매칭 먼저(core) — 규칙 질의는 일일 한도를 차감하지 않는다.
  const rule = matchRuleQuery(question, { catalog });
  const matchedBy: "rule" | "ai" = rule.ok ? "rule" : "ai";
  let query: QaAnyQuery;
  let charged = false;

  // 4-1) 배구지수 서비스 자체를 묻는 질문은 공개 집계 대신 기존 안내·FAQ
  //      문구(SERVICE_FAQ)로 답한다. 규칙 매칭 다음, AI 해석 전이며 한도는 차감하지 않는다.
  if (!rule.ok) {
    const serviceFaq = matchServiceFaq(question);
    if (serviceFaq.ok) {
      const usage = dailyLimit > 0 ? await getDailyUsage(caller, dailyLimit) : null;
      logEvent("service_answer");
      await recordQuestion({ question, outcome: "service_answer", matchedBy: "rule", aiLevel });
      return jsonResponse(200, {
        status: "service_answer",
        title: serviceFaq.item.title,
        answer: serviceFaq.item.answer,
        url: serviceFaq.item.url,
        url_label: serviceFaq.item.urlLabel,
        ...basePayload,
        remaining: usage?.remaining ?? null,
        limit: dailyLimit,
        resets_at: usage?.resets_at ?? null,
      });
    }
  }

  // 4-2) 「빠른 답변(basic)」은 규칙·FAQ로 찾을 수 있는 질문만 답한다.
  //      AI를 호출하지 않고 한도도 차감하지 않는다(Lv.0은 이 경로만 쓴다).
  if (aiLevel === "basic") {
    if (rule.ok) {
      const usage = dailyLimit > 0 ? await getDailyUsage(caller, dailyLimit) : null;
      usageFields = {
        remaining: usage?.remaining ?? null,
        limit: dailyLimit,
        resets_at: usage?.resets_at ?? null,
      };
      query = rule.query as QaAnyQuery;
    } else {
      logEvent("basic_clarify");
      await recordQuestion({ question, outcome: "clarify", matchedBy: "rule", aiLevel });
      return clarifyResponse(
        { ...basePayload, ...usageFields },
        userLevel >= 1
          ? "빠른 답변은 규칙으로 찾을 수 있는 질문만 답합니다. AI가 질문을 해석하도록 「자세한 답변」을 골라 다시 물어봐 주세요."
          : "빠른 답변은 규칙으로 찾을 수 있는 질문만 답합니다. 예: 「2025년 부산 토요근무 비율 알려줘」",
        catalog,
      );
    }
  } else if (rule.ok) {
    const usage = dailyLimit > 0 ? await getDailyUsage(caller, dailyLimit) : null;
    usageFields = {
      remaining: usage?.remaining ?? null,
      limit: dailyLimit,
      resets_at: usage?.resets_at ?? null,
    };
    query = rule.query as QaAnyQuery;
  } else {
    // 5) AI 해석(스마트·깊은 답변)이 필요한 경우에만 한도를 원자적으로 차감한다.
    if (caller.kind === "public" || dailyLimit <= 0) {
      // 공개 Lv.0은 basic만 허용되므로 여기에 닿지 않는다(심층 방어).
      return jsonResponse(403, {
        status: "level_required",
        error: "level_required",
        required_level: 1,
        ai_level: aiLevel,
        ...basePayload,
        message: "AI 해석은 Lv.1 이상 회원만 사용할 수 있습니다.",
      });
    }
    const usage = await consumeDailyUsage(caller, dailyLimit);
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
        ...basePayload,
        remaining: 0,
        limit: dailyLimit,
        resets_at: usage.resets_at,
        message: notice.message,
        links: notice.links,
      });
    }
    charged = true;
    usageFields = {
      remaining: usage.remaining,
      limit: dailyLimit,
      resets_at: usage.resets_at,
    };

    const interpreted = await interpretWithAi(question, catalog);
    if (interpreted.kind === "provider_down") {
      // 제공자 장애로 답변을 만들지 못했으므로 차감을 환불한다.
      await recordQuestion({ question, outcome: "provider_unavailable", matchedBy, aiLevel });
      const refunded = await refundDailyUsage(caller, dailyLimit);
      logEvent("provider_down_refunded");
      // 운영 진단: 관리자 미리보기 호출에만 제공자별 실패 코드를 돌려준다(키·질문 원문 없음).
      const adminDiag = caller.kind === "admin" && interpreted.failures.length > 0
        ? ` [진단: ${interpreted.failures.join(", ")}]`
        : "";
      return jsonResponse(503, {
        status: "provider_unavailable",
        ...basePayload,
        message: "AI 해석 서버가 응답하지 않아 질문 횟수를 차감하지 않았습니다. 잠시 후 다시 시도해 주세요." + adminDiag,
        ...(caller.kind === "admin" && interpreted.failures.length > 0
          ? { ai_provider_error: interpreted.failures }
          : {}),
        remaining: refunded?.remaining ?? usageFields.remaining,
        limit: dailyLimit,
        resets_at: refunded?.resets_at ?? usageFields.resets_at,
      });
    }
    if (interpreted.kind === "clarify") {
      await recordQuestion({ question, outcome: "clarify", matchedBy, aiLevel });
      // 운영 진단: 관리자 미리보기 호출에만 AI 검증 거절 사유와 출력 요약을 보여 준다.
      const adminDiag = caller.kind === "admin" && interpreted.rejections.length > 0
        ? ` [진단: ${interpreted.rejections.join(", ")} · 출력: ${interpreted.outputs.join(" | ")}]`
        : "";
      return clarifyResponse({ ...basePayload, ...usageFields }, undefined, catalog, adminDiag);
    }
    query = interpreted.query;
  }

  // 5-b) 개별 학교 질문 — "명주초 친목회 있어?"(school_item, Lv.1+),
  //      "명주초 어디 있어?"(school_info, 전 레벨). 규칙으로 찾은 질의는
  //      한도를 차감하지 않는다(이 시점의 charged는 AI 해석 때만 true).
  if (query.intent === "school_item" || query.intent === "school_info") {
    return await answerSchoolQuery({
      question,
      query: query as QaSchoolQuery,
      caller,
      userLevel,
      matchedBy,
      aiLevel,
      charged,
      dailyLimit,
      usageFields,
      basePayload,
    });
  }

  // 6) 연도·문항 확정. 해당 연도에 문항이 없으면 숫자를 만들지 않는다.
  const year = query.year ?? DEFAULT_YEAR;
  const item = QUESTION_CATALOG.find((c) => c.key === query.questionKey);
  // 확인된 레벨보다 높은 문항은 숫자를 만들지 않고 레벨 잠금으로 닫는다(심층 방어).
  if (item && (Number(item.minLevel) || 0) > userLevel) {
    logEvent("level_required");
    await recordQuestion({
      question,
      outcome: "level_required",
      matchedBy,
      questionKey: query.questionKey,
      year,
      sido: query.sido,
      sigungu: query.sigungu,
      aiLevel,
    });
    return jsonResponse(403, {
      status: "level_required",
      error: "level_required",
      required_level: Number(item.minLevel) || 0,
      ai_level: aiLevel,
      ...basePayload,
      message: `「${item.label}」 문항은 Lv.${Number(item.minLevel) || 0} 이상에서 볼 수 있습니다.`,
    });
  }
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
      { ...basePayload, ...usageFields },
      availableYears.length > 0
        ? `${year}년에는 「${item?.label}」 문항이 없습니다. ${availableYears.join("·")}년 중 하나로 다시 물어봐 주세요.`
        : undefined,
      catalog,
    );
  }

  // 7) 공개 집계 행 조회 → core 집계 → 레벨 투영.
  //    집계 RPC는 레벨을 모른다. Lv.0의 시군구 질의는 여기서 시도 단위로 강등해
  //    다시 조회한다(SQL에 레벨 파라미터를 넣지 않는다).
  const demotedFromSigungu = userLevel < 1 && !!query.sigungu;
  const effectiveQuery: QaQuery = demotedFromSigungu ? { ...query, sigungu: null } : query;
  const aggregate = await fetchAndAggregate(effectiveQuery, year, yearItem.id);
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
      const refunded = await refundDailyUsage(caller, dailyLimit);
      if (refunded) {
        usageFields = {
          remaining: refunded.remaining,
          limit: dailyLimit,
          resets_at: refunded.resets_at,
        };
      }
    }
    return jsonResponse(503, {
      status: "error",
      ...basePayload,
      message: charged
        ? "공개 집계를 불러오지 못해 질문 횟수를 차감하지 않았습니다. 잠시 후 다시 시도해 주세요."
        : "공개 집계를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      ...usageFields,
    });
  }

  const projected = projectAggregateForLevel(aggregate, {
    level: userLevel,
    requestedSigungu: query.sigungu,
    demotedFromSigungu,
  });
  const top = projected.breakdown?.[0] ?? null;
  logEvent(`answered_${projected.status}`);
  await recordQuestion({
    question,
    outcome: projected.status,
    matchedBy,
    questionKey: query.questionKey,
    year,
    sido: query.sido,
    sigungu: query.sigungu,
    valueLabel: query.value ?? null,
    aiLevel,
  });
  return jsonResponse(200, {
    status: projected.status,
    ...basePayload,
    ai_level: aiLevel,
    result: {
      status: projected.status,
      year,
      region: effectiveQuery.sigungu ? `${effectiveQuery.sido} ${effectiveQuery.sigungu}` : effectiveQuery.sido,
      item_label: yearItem.label,
      item_id: yearItem.id,
      // 화면 계약 유지용 필드. 숫자는 전부 core 계산값이다.
      value_label: query.value ?? top?.value ?? null,
      numerator_schools: projected.numerator ?? top?.count ?? null,
      denominator_schools: projected.denominator?.validSchoolCount ?? null,
      excluded_tie_schools: projected.tieExcludedCount,
      tie_excluded_available: projected.tieExcludedCount !== null,
      region_total_schools: projected.denominator?.regionTotalSchools ?? null,
      response_rate_percent: projected.denominator?.responseRate != null
        ? Math.round(projected.denominator.responseRate * 1000) / 10
        : null,
      breakdown: projected.breakdown,
      schools: projected.schools,
      message: projected.message,
      level: projected.level,
      ...(projected.required_level !== undefined ? { required_level: projected.required_level } : {}),
      ...(projected.level_locked ? { level_locked: projected.level_locked } : {}),
      ...(projected.sigungu_demoted
        ? { sigungu_demoted: true, requested_sigungu: projected.requested_sigungu }
        : {}),
      ...(projected.level_message ? { level_message: projected.level_message } : {}),
    },
    ...usageFields,
  });
});
