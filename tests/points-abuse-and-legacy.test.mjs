import { test } from "node:test";
import assert from "node:assert/strict";

import {
  evaluateReferralGrant,
  computeLegacyGrant,
  computeLevelFromPoints,
} from "../supabase/functions/_shared/points-system-v1.mjs";

test("초대 어뷰징 방어: 자기 초대·중복 초대·일 3명/연 5명 상한·Lv.0 초대 차단", () => {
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
  assert.deepEqual(
    evaluateReferralGrant({ inviterMemberId: "m-1", inviterLevel: 1, inviteeMemberId: "m-2", dailyCount: 3 }),
    { ok: false, error: "DAILY_REFERRAL_LIMIT" },
  );
  assert.deepEqual(
    evaluateReferralGrant({ inviterMemberId: "m-1", inviterLevel: 1, inviteeMemberId: "m-2", dailyCount: 0, yearlyCount: 5 }),
    { ok: false, error: "YEARLY_REFERRAL_LIMIT" },
  );

  const valid = evaluateReferralGrant({ inviterMemberId: "m-1", inviterLevel: 1, inviteeMemberId: "m-2", dailyCount: 2, yearlyCount: 4 });
  assert.deepEqual(valid, { ok: true, points: 100 });
  assert.equal(computeLevelFromPoints(100 + valid.points), 2);
});

test("기존 회원 포인트 소급 판정: cutoff 이전 Lv.1 +100pt, Lv.0/폐기/cutoff 이후 제외", () => {
  const cutoffAt = "2026-12-24T00:00:00Z";
  assert.deepEqual(
    computeLegacyGrant({ accountLevel: 1, disabled: false, revokedAt: null, createdAt: "2026-12-20T00:00:00Z", cutoffAt }),
    { eligible: true, points: 100, reason: "LEGACY_LV1_GRANT" },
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
