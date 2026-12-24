import { test } from "node:test";
import assert from "node:assert/strict";

import {
  evaluateReferralGrant,
  computeLegacyGrant,
  computeLevelFromPoints,
  buildPointsSummaryView,
} from "../supabase/functions/_shared/points-system-v1.mjs";

test("초대 무결성 가드: 자기 초대·중복 초대·Lv.0 초대 차단 (일·연 상한 없음, 2026-12-24 확정)", () => {
  assert.deepEqual(
    evaluateReferralGrant({ inviterMemberId: "m-1", inviterLevel: 1, inviteeMemberId: "m-1" }),
    { ok: false, error: "SELF_REFERRAL_FORBIDDEN" },
  );
  assert.deepEqual(
    evaluateReferralGrant({ inviterMemberId: "m-1", inviterLevel: 0, inviteeMemberId: "m-2" }),
    { ok: false, error: "LV1_REQUIRED" },
  );
  assert.deepEqual(
    evaluateReferralGrant({ inviterMemberId: "m-1", inviterLevel: 1, inviteeMemberId: "m-2", alreadyReferred: true }),
    { ok: false, error: "DUPLICATE_REFERRAL" },
  );

  // 상한 제거: 유효 초대를 몇 명 받았든 계속 +100pt가 누적된다.
  for (const count of [0, 1, 3, 5, 12, 50]) {
    assert.deepEqual(
      evaluateReferralGrant({ inviterMemberId: "m-1", inviterLevel: 1, inviteeMemberId: "m-2", dailyCount: count, yearlyCount: count }),
      { ok: true, points: 100 },
    );
  }

  const valid = evaluateReferralGrant({ inviterMemberId: "m-1", inviterLevel: 1, inviteeMemberId: "m-2" });
  assert.deepEqual(valid, { ok: true, points: 100 });
  assert.equal(computeLevelFromPoints(100 + valid.points), 2);

  // 초대 10명 누적 → 1,100pt도 그대로 누적
  assert.equal(computeLevelFromPoints(100 + valid.points * 10), 2);
});

test("기존 Lv.1 전원 Lv.2 일괄 승급 소급: cutoff 이전 Lv.1·Lv.2 → 200pt, Lv.0/폐기/cutoff 이후 제외", () => {
  const cutoffAt = "2026-12-24T00:00:00Z";
  assert.deepEqual(
    computeLegacyGrant({ accountLevel: 1, disabled: false, revokedAt: null, createdAt: "2026-12-20T00:00:00Z", cutoffAt }),
    { eligible: true, points: 200, reason: "LEGACY_LV2_UPGRADE" },
  );
  assert.equal(
    computeLevelFromPoints(computeLegacyGrant({ accountLevel: 1, disabled: false, revokedAt: null, createdAt: "2026-12-20T00:00:00Z", cutoffAt }).points),
    2,
  );
  assert.deepEqual(
    computeLegacyGrant({ accountLevel: 2, disabled: false, revokedAt: null, createdAt: "2026-12-20T00:00:00Z", cutoffAt }),
    { eligible: true, points: 200, reason: "LEGACY_LV2_UPGRADE" },
  );
  assert.deepEqual(
    computeLegacyGrant({ accountLevel: 0, disabled: false, revokedAt: null, createdAt: "2026-12-20T00:00:00Z", cutoffAt }),
    { eligible: false, points: 0, reason: "LV0_NO_GRANT" },
  );
  assert.deepEqual(
    computeLegacyGrant({ accountLevel: 1, disabled: true, revokedAt: null, createdAt: "2026-12-20T00:00:00Z", cutoffAt }),
    { eligible: false, points: 0, reason: "REVOKED_OR_DISABLED" },
  );
  assert.deepEqual(
    computeLegacyGrant({ accountLevel: 1, disabled: false, revokedAt: null, createdAt: "2026-12-24T01:00:00Z", cutoffAt }),
    { eligible: false, points: 0, reason: "AFTER_CUTOFF" },
  );
});

test("요약 뷰: referral_code·상한 없음 referrals 기본값을 전달한다", () => {
  const view = buildPointsSummaryView({
    total_points: 200,
    level: 2,
    referral_code: "ABCD2345EF",
    referrals: { code: "ABCD2345EF", valid_count: 3, daily_remaining: null, yearly_remaining: null, unlimited: true, points_per_valid: 100 },
  });
  assert.equal(view.referral_code, "ABCD2345EF");
  assert.equal(view.referrals.unlimited, true);
  assert.equal(view.referrals.daily_remaining, null);

  const empty = buildPointsSummaryView({ total_points: 0 });
  assert.equal(empty.referral_code, null);
  assert.equal(empty.referrals.unlimited, true);
  assert.equal(empty.referrals.daily_remaining, null);
});
