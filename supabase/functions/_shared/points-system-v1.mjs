export const POINTS_ACTIONS = Object.freeze(["points_summary", "referral_code"]);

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
  const level = Number.isInteger(d.level) ? d.level : computeLevelFromPoints(total, policy);
  const lv1 = Number(policy.lv1_threshold ?? 100);
  const lv2 = Number(policy.lv2_threshold ?? 200);
  const nextThreshold = level === 0 ? lv1 : level === 1 ? lv2 : null;
  const pointsToNext = nextThreshold === null ? 0 : Math.max(0, nextThreshold - total);
  return {
    total_points: total,
    level,
    next_level: level < 2 ? level + 1 : null,
    points_to_next: pointsToNext,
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
