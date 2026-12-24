export const POINTS_ACTIONS = Object.freeze(["points_summary", "referral_code"]);

// ---------------------------------------------------------------------
// v2.01.59 · 쿠폰번호(구 공통참여코드) → 배구공 100개(Lv.1) 보충
//  - 활성 공용코드(beagu_level_codes.active)를 쿠폰번호로 쓴다.
//  - 1인 1회(point_ledger_one_coupon_lv1_per_member 부분 유니크) · 100개 상한 보충.
//  - 설문 완료·초대·향후 게임 적립도 같은 원장·같은 reason 체계를 쓴다.
// ---------------------------------------------------------------------
export const COUPON_REASON_CODE = "COUPON_LV1";
export const COUPON_LV1_TARGET_POINTS = 100;
export const POINT_REASON_LABELS = Object.freeze({
  SURVEY_STAGE1: "1스테이지 설문 완료",
  SURVEY_STAGE2: "2스테이지 설문 완료",
  SURVEY_STAGE3: "3스테이지 설문 완료",
  SURVEY_STAGE4: "4스테이지 설문 완료",
  SURVEY_STAGE5: "5스테이지 주관식 서술 보상",
  INVITE_VALID: "유효 초대 보상",
  LEGACY_LV1_GRANT: "기존 Lv.1 회원 소급",
  LEGACY_LV2_UPGRADE: "기존 Lv.1 → Lv.2 일괄 승급",
  ADMIN_ADJUST: "관리자 배구공 조정",
  COUPON_LV1: "쿠폰번호 등록 (Lv.1 배구공)",
  GAME_BALL: "배구공 찾기 게임 적립",
  STORE_SPEND: "스토어 배구공 사용",
});

// v2.01.59 경제 원칙: 레벨 판정(누적 획득)과 사용 가능 잔액(보유 배구공) 분리.
// Lv.0에서 Lv.1 기준(100개)을 넘길 수 있는 적립 사유(설문·쿠폰·소급·관리자·유효 초대).
export const LV0_UNCAPPED_REASONS = Object.freeze([
  "SURVEY_STAGE1", "SURVEY_STAGE2", "SURVEY_STAGE3", "SURVEY_STAGE4", "SURVEY_STAGE5",
  "COUPON_LV1", "INVITE_VALID", "LEGACY_LV1_GRANT", "LEGACY_LV2_UPGRADE", "ADMIN_ADJUST",
]);
export const LV0_EARNED_CAP = 99;

/** Lv.0 상태에서 이 사유의 적립이 Lv.1 기준을 넘을 수 있는지(설문·쿠폰·소급·관리자·초대만 허용). */
export function canCrossLv1FromLv0(reason) {
  return LV0_UNCAPPED_REASONS.includes(String(reason || ""));
}

/** Lv.0 상한(99개)을 적용한 실제 적립 개수. Lv.1 이상이면 상한 없이 그대로 적립한다. */
export function lv0CappedAward(reason, requested, earnedBefore, lv1Threshold = 100) {
  const points = Number.isFinite(Number(requested)) ? Math.max(0, Number(requested)) : 0;
  const earned = Number.isFinite(Number(earnedBefore)) ? Math.max(0, Number(earnedBefore)) : 0;
  if (earned >= lv1Threshold || canCrossLv1FromLv0(reason)) return points;
  return Math.max(0, Math.min(points, LV0_EARNED_CAP - earned));
}

/** 레벨은 누적 획득(양수 적립 합계)만으로 결정한다. 차감(spend)은 레벨에 영향을 주지 않는다. */
export function levelFromEarned(earnedPoints, policy = {}) {
  return computeLevelFromPoints(earnedPoints, policy);
}

/** 현재 배구공이 100개 미만이면 부족분만, 이미 100개 이상이면 0개(쿠폰으로 Lv.2 우회 방지). */
export function couponTopUpPoints(currentPoints, threshold = COUPON_LV1_TARGET_POINTS) {
  const current = Number.isFinite(Number(currentPoints)) ? Math.max(0, Math.floor(Number(currentPoints))) : 0;
  const target = Number.isFinite(Number(threshold)) ? Math.floor(Number(threshold)) : COUPON_LV1_TARGET_POINTS;
  return Math.max(0, target - current);
}

const HEX64 = /^[a-f0-9]{64}$/;
async function sha256hex(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
function randomHex64() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function normalizeCouponCode(raw) {
  return typeof raw === "string" ? raw.trim() : "";
}

export function isCouponCodeFormat(code) {
  return /^[A-Za-z0-9-]{8,120}$/.test(normalizeCouponCode(code));
}

/**
 * 쿠폰번호 등록기. login 흐름에서 호출한다.
 *  - 쿠폰번호가 아니면 { handled: false } → 기존 참여코드 로그인이 이어서 처리한다.
 *  - 쿠폰번호면 회원 확보/자동 발급 → 부족분 적립 → 세션 결속까지 마치고 응답 본문을 돌려준다.
 */
export function createCouponRedeemer({ admin }) {
  return async function redeemCoupon({ code, sessionToken = "", surveyToken = "" } = {}) {
    const normalized = normalizeCouponCode(code);
    if (!isCouponCodeFormat(normalized)) return { handled: false };
    const codeHash = await sha256hex(normalized);
    const { data: lookup, error: lookupError } = await admin.rpc("beagu_coupon_lookup_v1", { p_code_hash: codeHash });
    if (lookupError) return { handled: false, unavailable: true };
    if (!lookup || lookup.coupon !== true) return { handled: false };

    const sessionHash = HEX64.test(String(sessionToken || "")) ? await sha256hex(sessionToken) : null;
    const tokenHash = HEX64.test(String(surveyToken || "")) ? await sha256hex(surveyToken) : null;
    const newToken = randomHex64();
    const newHash = await sha256hex(newToken);
    const { data, error } = await admin.rpc("beagu_coupon_redeem_v1", {
      p_code_hash: codeHash,
      p_session_hash: sessionHash,
      p_token_hash: tokenHash,
      p_new_session_hash: newHash,
    });
    if (error) return { handled: true, status: 503, body: { error: "COUPON_UNAVAILABLE" } };
    if (!data || data.ok === false) {
      const reason = String(data?.error || "COUPON_UNAVAILABLE");
      const mapped = reason === "INVALID_COUPON" ? "INVALID_CODE" : reason;
      const status = mapped === "INVALID_CODE" ? 401 : mapped === "MEMBER_DISABLED" ? 403 : 400;
      return { handled: true, status, body: { error: mapped } };
    }
    const useNew = data.session === "new";
    const token = useNew ? newToken : sessionHash ? String(sessionToken) : null;
    const coupon = {
      code_id: lookup.code_id ?? null,
      code_name: typeof lookup.name === "string" ? lookup.name : null,
      coupon_granted: data.coupon_granted === true,
      outcome: typeof data.outcome === "string" ? data.outcome : null,
      awarded_points: Number(data.awarded_points) || 0,
      level_before: Number(data.level_before) || 0,
      level_up: data.level_up === true,
      total_points: Number(data.total_points) || 0,
      level: Number(data.level) || 0,
      member_id: data.member_id ?? null,
      member_created: data.member_created === true,
      personal_code: typeof data.personal_code === "string" ? data.personal_code : null,
    };
    return {
      handled: true,
      status: 200,
      body: {
        ok: true,
        coupon,
        token,
        expires_at: data.expires_at ?? null,
      },
    };
  };
}

// ---------------------------------------------------------------------
// 5스테이지 주관식('현장의 목소리', Q51) 차등 고포인트
//  - 프론트(beagu-self-survey-v1.js) · beagu-survey-api core.mjs · DB
//    beagu_private.survey_subjective_score_v1 과 동일한 규칙을 유지한다.
//  - 무효/성의 없음 0pt / 기본 참여 +30pt / 충실 서술 +70pt / 심층·고품질 +120pt
// ---------------------------------------------------------------------
export const SUBJECTIVE_MAX_CHARS = 2000;
export const SUBJECTIVE_MIN_CHARS = 20;
export const SUBJECTIVE_MAX_POINTS = 120;
export const SUBJECTIVE_Q51_PROMPT = "학교 교직문화에 관해 자유롭게 남기고 싶은 이야기가 있으신가요?";

export const SUBJECTIVE_TIERS = Object.freeze([
  Object.freeze({ key: "invalid", label: "무효·성의 없음", points: 0, min_chars: 0 }),
  Object.freeze({ key: "basic", label: "기본 참여", points: 30, min_chars: 30 }),
  Object.freeze({ key: "faithful", label: "충실 서술", points: 70, min_chars: 100 }),
  Object.freeze({ key: "deep", label: "심층·고품질", points: 120, min_chars: 250 }),
]);

const SUBJECTIVE_CONTEXT_PATTERNS = Object.freeze({
  atmosphere: /분위기|문화|관행|소통|회식|친목|화목|경직|딱딱|자유롭|편안|어색|배려|존중|눈치|갈등|관계|팀워크/gu,
  workload: /업무|일과|수업|시수|잡무|행정|업무량|분장|행사|야근|초과|복무|연가|조퇴|출장|공문|결재|당번|방학/gu,
  administrator: /교장|교감|관리자|리더|부장|행정실|교무실|권위|위계|지시|승인/gu,
  colleagues: /동료|선생님|교사|후배|선배|학년|동학년|신규|전입|저경력|초임|함께|서로/gu,
  environment: /시설|공간|주차|화장실|급식|냉난방|에어컨|난방|복지|휴게|연구실|컴퓨터|환경|장비|물품/gu,
  students_parents: /학생|학급|아이들|학부모|민원|상담|생활지도/gu,
});

const SUBJECTIVE_QUALITY_PATTERNS = Object.freeze({
  cause: /때문|왜냐|원인|덕분|탓|그래서|따라서|그런데|그러나|하지만|그래도|덕에|경향|영향/gu,
  contrast: /장점|단점|좋은 점|나쁜 점|좋은점|나쁜점|반면|다만|한편|문제는|문제점|개선|아쉽|불편|편리|혜택|효과|위험|부담/gu,
  example: /예를 들어|예컨대|사례|실제로|당시|하루|아침|출근|예:|[0-9]+년|[0-9]+개월|[0-9]+월|[0-9]+학기|[0-9]+명/gu,
  advice: /조언|추천|팁|해 주고 싶|해주고 싶|알려 주|알려주|도움|적응|준비하면|처음 오|처음오|새로 오|새로오|신규 선생|전입 선생|초임|저경력|제안|바란다|바래요/gu,
});

function matchedKeywords(text, re) {
  const out = new Set();
  for (const m of text.match(re) || []) out.add(m);
  return [...out];
}

function compactText(text) {
  return text.replace(/\s+/gu, "");
}

function isPromptCopy(text, prompt) {
  if (!prompt) return false;
  const t = compactText(text);
  const p = compactText(String(prompt));
  if (!p) return false;
  if (t === p) return true;
  const head = Array.from(p).slice(0, Math.min(16, p.length)).join("");
  return head.length >= 8 && t.includes(head) && t.length <= p.length + 20;
}

function detectSubjectiveInvalid(text, chars, compact, prompt) {
  if (chars === 0) return "EMPTY";
  if (chars < SUBJECTIVE_MIN_CHARS) return "TOO_SHORT";
  if (isPromptCopy(text, prompt)) return "COPIED_PROMPT";
  const tokens = text.split(/\s+/u).filter(Boolean);
  if (new Set(compact).size / chars < 0.12) return "REPETITIVE_CHAR";
  if (/(.)\1{4,}/u.test(compact)) return "REPETITIVE_RUN";
  if (/^(.{1,6})\1{3,}$/u.test(compact)) return "REPETITIVE_BLOCK";
  if (tokens.length >= 6) {
    const uniq = new Set(tokens.map((t) => t.replace(/[^\p{L}\p{N}]/gu, ""))).size;
    if (uniq / tokens.length < 0.3) return "REPETITIVE_TOKEN";
  }
  const sentences = text
    .split(/[.!?。？！\n]+/u)
    .map((s) => s.replace(/\s+/gu, ""))
    .filter((s) => s.length >= 5);
  if (sentences.length >= 2 && new Set(sentences).size / sentences.length < 0.6) {
    return "REPETITIVE_SENTENCE";
  }
  const letters = (text.match(/[가-힣A-Za-z]/gu) || []).length;
  if (letters < Math.max(10, Math.floor(chars * 0.4))) return "MEANINGLESS_CONTENT";
  const goodTokens = tokens.filter((t) => (t.match(/[가-힣A-Za-z0-9]/gu) || []).length >= 2);
  const hasEnding = /(요|다|음|함|죠|네|지|까|면|고|며|서|든|니까|습니다|ㅂ니다|니다)[.!?…~)]?$/u.test(text);
  const hasPunct = /[.!?。？！]/.test(text);
  if (!(goodTokens.length >= 3 && (hasEnding || hasPunct || goodTokens.length >= 5))) return "NO_SENTENCE";
  return null;
}

export function scoreSubjectiveAnswer(raw, options = {}) {
  const prompt = options.prompt === undefined ? SUBJECTIVE_Q51_PROMPT : options.prompt;
  const text = typeof raw === "string" ? raw.replace(/\r\n?/gu, "\n").trim() : "";
  const compact = compactText(text);
  const chars = Array.from(compact).length;
  const base = {
    chars,
    max_points: SUBJECTIVE_MAX_POINTS,
    tier: "invalid",
    tierKey: "invalid",
    tierLabel: SUBJECTIVE_TIERS[0].label,
    points: 0,
    reason: null,
    categories: [],
    contextHits: 0,
    qualityMarkers: 0,
    qualityMarkerKeys: [],
  };
  if (chars > SUBJECTIVE_MAX_CHARS) return { ...base, reason: "TOO_LONG" };
  const invalid = detectSubjectiveInvalid(text, chars, compact, prompt);
  if (invalid) return { ...base, reason: invalid };

  const categories = [];
  let contextHits = 0;
  for (const [key, re] of Object.entries(SUBJECTIVE_CONTEXT_PATTERNS)) {
    const found = matchedKeywords(text, re);
    if (found.length > 0) {
      categories.push(key);
      contextHits += found.length;
    }
  }
  const qualityMarkerKeys = [];
  for (const [key, re] of Object.entries(SUBJECTIVE_QUALITY_PATTERNS)) {
    if (matchedKeywords(text, re).length > 0) qualityMarkerKeys.push(key);
  }

  let tierKey = "invalid";
  let points = 0;
  if (chars >= 30) { tierKey = "basic"; points = 30; }
  if (chars >= 100 && (categories.length >= 2 || contextHits >= 3)) { tierKey = "faithful"; points = 70; }
  if (chars >= 250 && categories.length >= 3 && qualityMarkerKeys.length >= 2) { tierKey = "deep"; points = 120; }
  const tier = SUBJECTIVE_TIERS.find((t) => t.key === tierKey);
  return {
    ...base,
    tier: tierKey,
    tierKey,
    tierLabel: tier.label,
    points,
    reason: tierKey === "invalid" ? "BELOW_BASIC" : "OK",
    categories,
    contextHits,
    qualityMarkers: qualityMarkerKeys.length,
    qualityMarkerKeys,
  };
}

/** 스테이지별 지급 포인트. 5스테이지는 응답 원문(Q51)에서 다시 계산한다(최대 120pt). */
export function computeStageReward(stage, answers = {}) {
  const n = Number(stage);
  const fixed = { 1: 100, 2: 30, 3: 35, 4: 35 };
  if (n === 5) {
    const score = scoreSubjectiveAnswer(answers?.Q51 ?? "");
    return {
      stage: 5,
      points: score.points,
      max_points: SUBJECTIVE_MAX_POINTS,
      points_mode: "subjective",
      tier: score.tierKey,
      tier_label: score.tierLabel,
      chars: score.chars,
    };
  }
  const pts = fixed[n];
  if (pts === undefined) return { stage: n, points: 0, max_points: 0, points_mode: "unknown", tier: null };
  return { stage: n, points: pts, max_points: pts, points_mode: "fixed", tier: null };
}

export function isPointsAction(action) {
  return typeof action === "string" && POINTS_ACTIONS.includes(action);
}

export function normalizeReferralCode(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isValidReferralCode(raw) {
  const code = normalizeReferralCode(raw);
  return /^[A-HJ-NP-Z2-9]{6,12}$/.test(code);
}

export function computeLevelFromPoints(totalPoints, policy = {}) {
  const pts = Number.isFinite(Number(totalPoints)) ? Number(totalPoints) : 0;
  const lv1 = Number.isFinite(Number(policy.lv1_threshold)) ? Number(policy.lv1_threshold) : 100;
  const lv2 = Number.isFinite(Number(policy.lv2_threshold)) ? Number(policy.lv2_threshold) : 200;
  if (pts >= lv2) return 2;
  if (pts >= lv1) return 1;
  return 0;
}

export function buildPointsSummaryView(rpcData) {
  const d = rpcData && typeof rpcData === "object" ? rpcData : {};
  const policy = d.policy && typeof d.policy === "object" ? d.policy : { lv1_threshold: 100, lv2_threshold: 200 };
  const total = Number.isFinite(Number(d.total_points)) ? Number(d.total_points) : 0;
  // v2.01.59 경제 원칙: 레벨·다음 레벨까지는 '누적 획득(양수 적립 합계)' 기준,
  // 보유 배구공(total_points)은 사용(spend)을 뺀 잔액이다. 사용해도 레벨은 내려가지 않는다.
  const earned = Number.isFinite(Number(d.earned_points)) ? Number(d.earned_points) : total;
  const level = Number.isInteger(d.level) ? d.level : computeLevelFromPoints(earned, policy);
  const lv1 = Number(policy.lv1_threshold ?? 100);
  const lv2 = Number(policy.lv2_threshold ?? 200);
  const nextThreshold = level === 0 ? lv1 : level === 1 ? lv2 : null;
  const pointsToNext = nextThreshold === null ? 0 : Math.max(0, nextThreshold - earned);
  return {
    total_points: total,
    earned_points: earned,
    level,
    next_level: level < 2 ? level + 1 : null,
    points_to_next: pointsToNext,
    personal_code: typeof d.personal_code === "string" && d.personal_code ? d.personal_code : null,
    policy,
    stages: Array.isArray(d.stages) ? d.stages : [],
    ledger: Array.isArray(d.ledger) ? d.ledger : [],
    subjective: {
      max_points: SUBJECTIVE_MAX_POINTS,
      min_chars: SUBJECTIVE_MIN_CHARS,
      max_chars: SUBJECTIVE_MAX_CHARS,
      tiers: SUBJECTIVE_TIERS.map((t) => ({ key: t.key, label: t.label, points: t.points, min_chars: t.min_chars })),
    },
    referral_code: typeof d.referral_code === "string" ? d.referral_code : null,
    referrals: d.referrals && typeof d.referrals === "object"
      ? d.referrals
      // 2026-12-24 확정: 초대 포인트 상한 없음(일·연 한도 제거).
      : { code: null, valid_count: 0, daily_remaining: null, yearly_remaining: null, unlimited: true, points_per_valid: 100 },
  };
}

export function resolveSessionEffectiveLevel({ session, pointLevel = 0, hasEarnedChallenge = true }) {
  if (!session || typeof session !== "object") return null;
  const sessionLevel = Number(session.access_level) || 0;
  const pLevel = Number.isFinite(Number(pointLevel)) ? Number(pointLevel) : 0;
  const isChallengeLv2 = session.identity_campaign === "2026" && Boolean(session.identity_visitor_id) && sessionLevel >= 2;
  if (isChallengeLv2 && hasEarnedChallenge !== true && pLevel < 2) {
    return null;
  }
  return {
    ...session,
    access_level: Math.max(sessionLevel, pLevel),
  };
}

// 2026-12-24 확정: 초대 포인트 상한(일 3명·연 5명)은 없다. 유효 초대는 제한 없이 누적(+100pt).
// 자기 초대·중복 초대·Lv.0 초대 차단(무결성 가드)은 그대로 유지한다.
export function evaluateReferralGrant({
  inviterMemberId,
  inviterLevel = 0,
  inviteeMemberId,
  alreadyReferred = false,
  rewardPoints = 100,
}) {
  if (!inviterMemberId || !inviteeMemberId) {
    return { ok: false, error: "INVALID_REFERRAL_MEMBER" };
  }
  if (inviterMemberId === inviteeMemberId) {
    return { ok: false, error: "SELF_REFERRAL_FORBIDDEN" };
  }
  if (Number(inviterLevel) < 1) {
    return { ok: false, error: "LV1_REQUIRED" };
  }
  if (alreadyReferred) {
    return { ok: false, error: "DUPLICATE_REFERRAL" };
  }
  return { ok: true, points: Number(rewardPoints) };
}

// 2026-12-24 확정: 기존 Lv.1 회원 전원을 Lv.2(200pt)로 일괄 승급한다.
//   Lv.1 소급 +100pt + Lv.2 일괄 승급 +100pt = 200pt (Lv.2는 그대로 200pt)
export function computeLegacyGrant({ accountLevel, disabled = false, revokedAt = null, createdAt, cutoffAt }) {
  if (disabled || revokedAt !== null) return { eligible: false, points: 0, reason: "REVOKED_OR_DISABLED" };
  if (cutoffAt && createdAt && Date.parse(createdAt) >= Date.parse(cutoffAt)) {
    return { eligible: false, points: 0, reason: "AFTER_CUTOFF" };
  }
  if (Number(accountLevel) === 1) return { eligible: true, points: 200, reason: "LEGACY_LV2_UPGRADE" };
  if (Number(accountLevel) === 2) return { eligible: true, points: 200, reason: "LEGACY_LV2_UPGRADE" };
  return { eligible: false, points: 0, reason: "LV0_NO_GRANT" };
}

export function createPointsHandler({ admin, check }) {
  return async function handlePointsAction(req, body) {
    const action = String(body?.action || "");
    if (!isPointsAction(action)) {
      return { status: 400, body: { error: "INVALID_POINTS_ACTION" } };
    }
    const session = await check(req);
    if (!session) {
      return { status: 401, body: { error: "AUTH_REQUIRED" } };
    }

    if (action === "points_summary") {
      const { data, error } = await admin.rpc("beagu_points_summary_v1", {
        p_member_id: session.member_id ?? null,
        p_visitor_id: session.identity_visitor_id ?? null,
      });
      if (error) {
        return { status: 503, body: { error: "POINTS_SUMMARY_UNAVAILABLE" } };
      }
      return { status: 200, body: buildPointsSummaryView(data) };
    }

    if (action === "referral_code") {
      const issue = body.issue === true;
      const { data, error } = await admin.rpc("beagu_referral_code_v1", {
        p_member_id: session.member_id ?? null,
        p_visitor_id: session.identity_visitor_id ?? null,
        p_issue: issue,
      });
      if (error) {
        return { status: 503, body: { error: "REFERRAL_CODE_UNAVAILABLE" } };
      }
      if (data?.error) {
        const status = data.error === "AUTH_REQUIRED" ? 401 : data.error === "LV1_REQUIRED" ? 403 : 400;
        return { status, body: { error: data.error } };
      }
      return { status: 200, body: data };
    }

    return { status: 400, body: { error: "INVALID_POINTS_ACTION" } };
  };
}
