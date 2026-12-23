import { test } from "node:test";
import assert from "node:assert/strict";

import {
  POINTS_ACTIONS,
  isPointsAction,
  normalizeReferralCode,
  isValidReferralCode,
  computeLevelFromPoints,
  buildPointsSummaryView,
  resolveSessionEffectiveLevel,
  createPointsHandler,
} from "../supabase/functions/_shared/points-system-v1.mjs";

test("포인트 액션 판별 및 초대 코드 정규화/검증", () => {
  assert.deepEqual(POINTS_ACTIONS, ["points_summary", "referral_code"]);
  assert.equal(isPointsAction("points_summary"), true);
  assert.equal(isPointsAction("referral_code"), true);
  assert.equal(isPointsAction("other"), false);

  assert.equal(normalizeReferralCode(" ab-34 cd "), "AB34CD");
  assert.equal(isValidReferralCode("AB34CD78"), true);
  assert.equal(isValidReferralCode("AB10IO"), false); // 1, 0, I, O 제외
  assert.equal(isValidReferralCode("ABC"), false);
});

test("정책 임계값 기반 레벨 계산 및 요약 뷰 생성", () => {
  const policy = { lv1_threshold: 100, lv2_threshold: 200 };
  assert.equal(computeLevelFromPoints(0, policy), 0);
  assert.equal(computeLevelFromPoints(99, policy), 0);
  assert.equal(computeLevelFromPoints(100, policy), 1);
  assert.equal(computeLevelFromPoints(199, policy), 1);
  assert.equal(computeLevelFromPoints(200, policy), 2);

  const lv1View = buildPointsSummaryView({ total_points: 130, policy });
  assert.equal(lv1View.level, 1);
  assert.equal(lv1View.next_level, 2);
  assert.equal(lv1View.points_to_next, 70);

  const lv2View = buildPointsSummaryView({ total_points: 235, policy });
  assert.equal(lv2View.level, 2);
  assert.equal(lv2View.next_level, null);
  assert.equal(lv2View.points_to_next, 0);
});

test("핸들러: 미인증 401, points_summary 200, referral_code Lv.1 미달 403", async () => {
  const unauth = createPointsHandler({
    admin: { rpc: async () => ({ data: null, error: null }) },
    check: async () => null,
  });
  const r0 = await unauth({}, { action: "points_summary" });
  assert.equal(r0.status, 401);

  const authed = createPointsHandler({
    admin: {
      rpc: async (fn) => {
        if (fn === "beagu_points_summary_v1") {
          return { data: { total_points: 100, policy: { lv1_threshold: 100, lv2_threshold: 200 } }, error: null };
        }
        return { data: { error: "LV1_REQUIRED" }, error: null };
      },
    },
    check: async () => ({ member_id: "m-1", identity_visitor_id: null, access_level: 1 }),
  });

  const r1 = await authed({}, { action: "points_summary" });
  assert.equal(r1.status, 200);
  assert.equal(r1.body.level, 1);
  assert.equal(r1.body.points_to_next, 100);

  const r2 = await authed({}, { action: "referral_code", issue: true });
  assert.equal(r2.status, 403);
  assert.equal(r2.body.error, "LV1_REQUIRED");
});

test("account_level=2 인증 패치: 포인트 Lv.2 상승 및 기존 챌린지 Lv.2 회귀", () => {
  // 1) Lv.1 세션이 포인트로 Lv.2에 도달하면 effective access_level=2
  const upgraded = resolveSessionEffectiveLevel({
    session: { access_level: 1, member_id: "m-1", identity_visitor_id: null, identity_campaign: null },
    pointLevel: 2,
    hasEarnedChallenge: true,
  });
  assert.equal(upgraded.access_level, 2);

  // 2) account_level=2 세션 유지
  const acc2 = resolveSessionEffectiveLevel({
    session: { access_level: 2, member_id: "m-2", identity_visitor_id: null, identity_campaign: null },
    pointLevel: 2,
    hasEarnedChallenge: true,
  });
  assert.equal(acc2.access_level, 2);

  // 3) 챌린지 Lv.2 자격이 회수되고 포인트도 2 미만이면 null 차단
  const revoked = resolveSessionEffectiveLevel({
    session: { access_level: 2, identity_visitor_id: "v-1", identity_campaign: "2026" },
    pointLevel: 1,
    hasEarnedChallenge: false,
  });
  assert.equal(revoked, null);

  // 4) 챌린지 자격은 회수됐으나 포인트 Lv.2를 충족한 경우 통과
  const rescued = resolveSessionEffectiveLevel({
    session: { access_level: 2, identity_visitor_id: "v-1", identity_campaign: "2026" },
    pointLevel: 2,
    hasEarnedChallenge: false,
  });
  assert.equal(rescued.access_level, 2);

  // 5) Lv.3 세션 유지
  const lv3 = resolveSessionEffectiveLevel({
    session: { access_level: 3, level3_account_id: "admin-1" },
    pointLevel: 0,
    hasEarnedChallenge: true,
  });
  assert.equal(lv3.access_level, 3);
});
