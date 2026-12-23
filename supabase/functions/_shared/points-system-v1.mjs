export const POINTS_ACTIONS = Object.freeze(["points_summary", "referral_code"]);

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
    referrals: d.referrals && typeof d.referrals === "object"
      ? d.referrals
      : { code: null, valid_count: 0, daily_remaining: 3, yearly_remaining: 5 },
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

export function evaluateReferralGrant({
  inviterMemberId,
  inviterLevel = 0,
  inviteeMemberId,
  alreadyReferred = false,
  dailyCount = 0,
  yearlyCount = 0,
  dailyLimit = 3,
  yearlyLimit = 5,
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
  if (Number(dailyCount) >= Number(dailyLimit)) {
    return { ok: false, error: "DAILY_REFERRAL_LIMIT" };
  }
  if (Number(yearlyCount) >= Number(yearlyLimit)) {
    return { ok: false, error: "YEARLY_REFERRAL_LIMIT" };
  }
  return { ok: true, points: Number(rewardPoints) };
}

export function computeLegacyGrant({ accountLevel, disabled = false, revokedAt = null, createdAt, cutoffAt }) {
  if (disabled || revokedAt !== null) return { eligible: false, points: 0, reason: "REVOKED_OR_DISABLED" };
  if (cutoffAt && createdAt && Date.parse(createdAt) >= Date.parse(cutoffAt)) {
    return { eligible: false, points: 0, reason: "AFTER_CUTOFF" };
  }
  if (Number(accountLevel) === 1) return { eligible: true, points: 100, reason: "LEGACY_LV1_GRANT" };
  if (Number(accountLevel) === 2) return { eligible: true, points: 200, reason: "LEGACY_LV2_GRANT" };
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
