// v2.02.31d (2026-12-28) — 에이전트 봇·크롤링 방어 공용 모듈 (설계: work/security/bot-crawl-defense.md).
// 목적: 대리 설문 제출·대량 학교정보 수집 같은 자동화를 "즉시" 막는 최소 방어.
//  · 의존성 0 (Deno Edge / Node 단위 테스트 공용). 시계·fetch 는 주입 가능.
//  · 모든 한도는 env 로 조정: BEAGU_BOT_GUARD=off 이면 전부 통과(비상 차단 스위치).

export const BOT_DEFENSE_VERSION = "bot-defense-v1";

function envInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/** 접속 IP — Cloudflare/프록시 헤더 우선(없으면 빈 문자열: 익명 키로만 제한). */
export function clientIpFrom(headers) {
  if (!headers) return "";
  const get = (k) => (typeof headers.get === "function" ? headers.get(k) : headers[k] ?? headers[k.toLowerCase()] ?? "");
  const pick = (v) => String(v || "").split(",")[0].trim().slice(0, 64);
  return pick(get("cf-connecting-ip")) || pick(get("x-forwarded-for")) || pick(get("x-real-ip")) || "";
}

/** 설문 최소 체류 시간(ms) — 단계별. 사람이 화면을 읽고 고르는 최소 시간보다 아주 짧게 잡는다. */
export const SURVEY_MIN_STAGE_MS = Object.freeze({ 1: 5000, 2: 2000, 3: 2000, 4: 2000, 5: 3000 });

/** 허니팟: 화면에 보이지 않는 입력칸(사람은 비워 둔다). 봇이 폼을 채우면 값이 들어온다. */
export const HONEYPOT_FIELDS = Object.freeze(["hp", "website", "nickname_url"]);
export function honeypotFilled(body) {
  if (!body || typeof body !== "object") return false;
  return HONEYPOT_FIELDS.some((k) => typeof body[k] === "string" && body[k].trim() !== "");
}

/** 클라이언트가 보고한 단계 체류 시간이 최소치보다 짧은지(빠른 자동 제출 신호). */
export function surveyStageTooFast({ stage, timing, minimums = SURVEY_MIN_STAGE_MS }) {
  const min = Number(minimums?.[stage] ?? 0);
  if (!(min > 0)) return false;
  const source = timing && typeof timing === "object" ? timing : null;
  if (!source) return true; // 체류 시간을 아예 안 보냄(구형 클라이언트도 있으므로 호출부에서 완화 옵션 선택).
  const durations = source.stageDurationsMs && typeof source.stageDurationsMs === "object" ? source.stageDurationsMs : {};
  let ms = Number(durations[String(stage)] ?? durations[stage]);
  if (!Number.isFinite(ms) && Number.isFinite(Number(source.totalDurationMs))) ms = Number(source.totalDurationMs);
  if (!Number.isFinite(ms)) return true;
  return ms < min;
}

/** 고정 창(분당) + 안전 상한(하루) 토큰 버킷. 인메모리(인스턴스별) — 첫 방어선. */
export function createRateLimiter({ now = () => Date.now() } = {}) {
  const buckets = new Map(); // key -> { windowStart, count }
  const days = new Map(); // key -> { dayStart, count }
  const MAX_KEYS = 5000;
  const prune = () => {
    if (buckets.size <= MAX_KEYS) return;
    const cutoff = now() - 10 * 60 * 1000;
    for (const [k, v] of buckets) if (v.windowStart < cutoff) buckets.delete(k);
  };
  return {
    /** check(key, {limit, windowMs}) → {ok, remaining, retryAfterSeconds} */
    check(key, { limit, windowMs = 60_000 } = {}) {
      const max = Math.max(1, Math.floor(Number(limit) || 1));
      const t = now();
      prune();
      let b = buckets.get(key);
      if (!b || t - b.windowStart >= windowMs) b = { windowStart: t, count: 0 };
      b.count += 1;
      buckets.set(key, b);
      const ok = b.count <= max;
      const retryAfterSeconds = ok ? 0 : Math.max(1, Math.ceil((b.windowStart + windowMs - t) / 1000));
      return { ok, remaining: Math.max(0, max - b.count), retryAfterSeconds };
    },
    checkDaily(key, { limit } = {}) {
      const max = Math.max(1, Math.floor(Number(limit) || 1));
      const t = now();
      let d = days.get(key);
      if (!d || t - d.dayStart >= 24 * 60 * 60 * 1000) d = { dayStart: t, count: 0 };
      d.count += 1;
      days.set(key, d);
      return { ok: d.count <= max, retryAfterSeconds: d.count <= max ? 0 : Math.max(1, Math.ceil((d.dayStart + 86400000 - t) / 1000)) };
    },
    get size() { return buckets.size; },
    reset() { buckets.clear(); days.clear(); },
  };
}

/** Cloudflare Turnstile 서버 검증(siteverify). secret 이 없으면 검증 생략(현행 동작 보존). */
export async function verifyTurnstile({ token, secret, remoteip = "", fetchImpl = globalThis.fetch, timeoutMs = 4000 } = {}) {
  if (!secret) return { ok: true, skipped: true };
  if (typeof token !== "string" || token.length < 8 || token.length > 2048) return { ok: false, error: "TURNSTILE_REQUIRED" };
  if (typeof fetchImpl !== "function") return { ok: false, error: "TURNSTILE_UNAVAILABLE" };
  const form = new URLSearchParams();
  form.set("secret", String(secret));
  form.set("response", token);
  if (remoteip) form.set("remoteip", String(remoteip));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form.toString(), signal: controller.signal,
    });
    const json = await res.json().catch(() => null);
    if (json && json.success === true) return { ok: true, skipped: false };
    const code = Array.isArray(json?.["error-codes"]) && json["error-codes"][0] ? String(json["error-codes"][0]) : "TURNSTILE_FAILED";
    return { ok: false, error: "TURNSTILE_FAILED", code };
  } catch (_) {
    return { ok: false, error: "TURNSTILE_UNAVAILABLE" };
  } finally { clearTimeout(timer); }
}

/**
 * 설문 API(beagu-survey-api)용 봇 방어. handler 가 요청마다 호출한다.
 *  - action 별 IP 한도(분당) + 하루 상한(IP) + 세션 해시 하루 상한.
 *  - 허니팟 값이 있으면 즉시 400 BOT_SUSPECTED(쓰기 없음).
 *  - submit_stage 는 단계 최소 체류 시간 미달이면 400 TOO_FAST(보상 미지급).
 *  반환: {ok:true} 또는 {ok:false,status,body,retryAfter}
 */
export function createSurveyBotGuard({ env = {}, now = () => Date.now(), limiter = createRateLimiter({ now }) } = {}) {
  const off = String(env.BEAGU_BOT_GUARD || "").toLowerCase() === "off";
  const limits = {
    perMinute: envInt(env.BEAGU_SURVEY_PER_MINUTE, 40), // save_answer 자동저장 포함: 사람도 이 수준
    startsPerHour: envInt(env.BEAGU_SURVEY_STARTS_PER_HOUR, 6),
    submitsPerMinute: envInt(env.BEAGU_SURVEY_SUBMITS_PER_MINUTE, 6),
    perDayByIp: envInt(env.BEAGU_SURVEY_DAY_IP, 120),
    perDayBySession: envInt(env.BEAGU_SURVEY_DAY_SESSION, 200),
    strictTiming: String(env.BEAGU_SURVEY_STRICT_TIMING || "1") !== "0",
  };
  return {
    limits,
    check({ action, ip = "", tokenHash = "", body = {}, timing = null, stage = null } = {}) {
      if (off) return { ok: true };
      if (honeypotFilled(body)) return { ok: false, status: 400, body: { error: "BOT_SUSPECTED" } };
      const who = ip ? "ip:" + ip : tokenHash ? "tok:" + String(tokenHash).slice(0, 16) : "anon";
      const tok = tokenHash ? "tok:" + String(tokenHash).slice(0, 32) : "";
      const minute = limiter.check(who + ":min", { limit: limits.perMinute, windowMs: 60_000 });
      if (!minute.ok) return { ok: false, status: 429, retryAfter: minute.retryAfterSeconds, body: { error: "RATE_LIMITED", retryAfterSeconds: minute.retryAfterSeconds } };
      if (action === "start") {
        const starts = limiter.check(who + ":start", { limit: limits.startsPerHour, windowMs: 3_600_000 });
        if (!starts.ok) return { ok: false, status: 429, retryAfter: starts.retryAfterSeconds, body: { error: "RATE_LIMITED", retryAfterSeconds: starts.retryAfterSeconds } };
      }
      if (action === "submit_stage") {
        const submits = limiter.check(who + ":submit", { limit: limits.submitsPerMinute, windowMs: 60_000 });
        if (!submits.ok) return { ok: false, status: 429, retryAfter: submits.retryAfterSeconds, body: { error: "RATE_LIMITED", retryAfterSeconds: submits.retryAfterSeconds } };
        if (limits.strictTiming && surveyStageTooFast({ stage, timing })) {
          return { ok: false, status: 400, body: { error: "TOO_FAST", message: "설문을 너무 빨리 제출했어요. 문항을 잠시 읽고 다시 제출해 주세요." } };
        }
      }
      const dayIp = limiter.checkDaily(who + ":day", { limit: limits.perDayByIp });
      if (!dayIp.ok) return { ok: false, status: 429, retryAfter: dayIp.retryAfterSeconds, body: { error: "RATE_LIMITED", retryAfterSeconds: dayIp.retryAfterSeconds } };
      if (tok) {
        const dayTok = limiter.checkDaily(tok + ":day", { limit: limits.perDayBySession });
        if (!dayTok.ok) return { ok: false, status: 429, retryAfter: dayTok.retryAfterSeconds, body: { error: "RATE_LIMITED", retryAfterSeconds: dayTok.retryAfterSeconds } };
      }
      return { ok: true };
    },
  };
}

/** 학교 다건 조회 묶음(한 번에 여러 학교) — beagu-level-api 의 429 방어에 쓰는 액션 목록. */
export const SCHOOL_BATCH_ACTIONS = Object.freeze([
  "percentiles", "public_school_basics_2026", "school_like_state", "school_like_set", "school_like_add",
  "public_school_like_search", "ranked_schools", "offices", "survey_comparisons", "school", "similar-pattern",
]);

/**
 * beagu-level-api 학교 조회 한도. key 는 IP+세션 다이제스트 조합(세션 토큰 원문은 저장하지 않는다).
 *  - 분당 기본 90회(사람 사용: 화면당 수 회) · 묶음 조회(20교)는 분당 30회 · 하루 3,000회.
 *  반환 {ok, doc: 'school-read'|'school-batch', retryAfterSeconds}
 */
export function createSchoolReadGuard({ env = {}, now = () => Date.now(), limiter = createRateLimiter({ now }) } = {}) {
  const off = String(env.BEAGU_BOT_GUARD || "").toLowerCase() === "off";
  const limits = {
    perMinute: envInt(env.BEAGU_SCHOOL_READ_PER_MINUTE, 90),
    batchPerMinute: envInt(env.BEAGU_SCHOOL_BATCH_PER_MINUTE, 30),
    perDay: envInt(env.BEAGU_SCHOOL_READ_PER_DAY, 3000),
  };
  return {
    limits,
    check(action, { ip = "", sessionDigest = "", memberId = "" } = {}) {
      if (off || !SCHOOL_BATCH_ACTIONS.includes(action)) return { ok: true };
      const who = (ip ? "ip:" + ip : "anon") + "|" + (memberId ? "m:" + String(memberId).slice(0, 8) : sessionDigest ? "s:" + String(sessionDigest).slice(0, 16) : "guest");
      const minute = limiter.check(who + ":school", { limit: limits.perMinute, windowMs: 60_000 });
      if (!minute.ok) return { ok: false, retryAfterSeconds: minute.retryAfterSeconds, doc: "school-read" };
      if (["percentiles", "public_school_basics_2026", "school_like_state"].includes(action)) {
        const batch = limiter.check(who + ":batch", { limit: limits.batchPerMinute, windowMs: 60_000 });
        if (!batch.ok) return { ok: false, retryAfterSeconds: batch.retryAfterSeconds, doc: "school-batch" };
      }
      const day = limiter.checkDaily(who + ":school-day", { limit: limits.perDay });
      if (!day.ok) return { ok: false, retryAfterSeconds: day.retryAfterSeconds, doc: "school-read" };
      return { ok: true };
    },
  };
}
