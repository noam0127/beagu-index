import { test } from "node:test";
import assert from "node:assert/strict";

import {
  COUPON_REASON_CODE,
  COUPON_LV1_TARGET_POINTS,
  POINT_REASON_LABELS,
  couponTopUpPoints,
  normalizeCouponCode,
  isCouponCodeFormat,
  buildPointsSummaryView,
  createCouponRedeemer,
} from "../supabase/functions/_shared/points-system-v1.mjs";

// 쿠폰번호(구 공통참여코드) → 배구공 100개(Lv.1) 보충.
test("쿠폰 적립: 100개 미만은 부족분만, 100개 이상은 0개(쿠폰으로 Lv.2 우회 불가)", () => {
  assert.equal(COUPON_REASON_CODE, "COUPON_LV1");
  assert.equal(COUPON_LV1_TARGET_POINTS, 100);
  assert.equal(couponTopUpPoints(0), 100);
  assert.equal(couponTopUpPoints(30), 70);
  assert.equal(couponTopUpPoints(99), 1);
  assert.equal(couponTopUpPoints(100), 0);
  assert.equal(couponTopUpPoints(150), 0);
  assert.equal(couponTopUpPoints(200), 0);
  assert.equal(couponTopUpPoints(-5), 100);
  assert.equal(couponTopUpPoints("30"), 70);
  assert.equal(couponTopUpPoints(undefined), 100);
  assert.equal(POINT_REASON_LABELS.COUPON_LV1, "쿠폰번호 등록 (Lv.1 배구공)");
});

test("쿠폰 코드 형식 정규화", () => {
  assert.equal(normalizeCouponCode("  abc-1234 "), "abc-1234");
  assert.equal(isCouponCodeFormat("abcd-1234"), true);
  assert.equal(isCouponCodeFormat("short"), false);
  assert.equal(isCouponCodeFormat("한글코드입니다"), false);
  assert.equal(normalizeCouponCode(null), "");
});

test("포인트 요약 뷰에 내 회원번호(personal_code) 포함", () => {
  const view = buildPointsSummaryView({ total_points: 100, personal_code: "ABCD2345EF" });
  assert.equal(view.personal_code, "ABCD2345EF");
  assert.equal(view.level, 1);
  assert.equal(buildPointsSummaryView({ total_points: 0 }).personal_code, null);
});

function fakeAdmin({ lookup, redeem, calls }) {
  return {
    rpc: async (fn, args) => {
      calls.push({ fn, args });
      if (fn === "beagu_coupon_lookup_v1") return { data: lookup, error: null };
      if (fn === "beagu_coupon_redeem_v1") return { data: redeem, error: null };
      return { data: null, error: null };
    },
  };
}

test("쿠폰번호가 아니면 handled=false → 기존 참여코드 로그인으로 넘긴다", async () => {
  const calls = [];
  const redeem = createCouponRedeemer({ admin: fakeAdmin({ lookup: { coupon: false }, redeem: null, calls }) });
  const out = await redeem({ code: "abcd-1234", sessionToken: "", surveyToken: "" });
  assert.equal(out.handled, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].fn, "beagu_coupon_lookup_v1");
  assert.equal(calls[0].args.p_code_hash.length, 64);
});

test("쿠폰번호 등록: 신규 회원·새 세션 토큰·레벨업 응답", async () => {
  const calls = [];
  const redeem = createCouponRedeemer({
    admin: fakeAdmin({
      lookup: { coupon: true, code_id: "c-1", access_level: 1, name: "2026 Lv1" },
      redeem: {
        ok: true,
        coupon_granted: true,
        outcome: "awarded",
        awarded_points: 100,
        level_before: 0,
        level_up: true,
        total_points: 100,
        level: 1,
        member_id: "11111111-1111-4111-8111-111111111111",
        member_created: true,
        personal_code: "ABCD2345EF",
        session: "new",
        expires_at: "2027-01-23T00:00:00+00:00",
      },
      calls,
    }),
  });
  const surveyToken = "a".repeat(64);
  const out = await redeem({ code: "coupon-1234", sessionToken: "", surveyToken });
  assert.equal(out.handled, true);
  assert.equal(out.status, 200);
  assert.match(out.body.token, /^[a-f0-9]{64}$/);
  const r = calls.find((c) => c.fn === "beagu_coupon_redeem_v1").args;
  assert.equal(r.p_session_hash, null);
  assert.notEqual(r.p_token_hash, null);
  assert.equal(r.p_new_session_hash.length, 64);
  assert.equal(out.body.coupon.coupon_granted, true);
  assert.equal(out.body.coupon.awarded_points, 100);
  assert.equal(out.body.coupon.level_up, true);
  assert.equal(out.body.coupon.personal_code, "ABCD2345EF");
  assert.equal(out.body.coupon.member_created, true);
});

test("쿠폰번호 등록: 기존 세션 유지 + 부족분 보충 + 중복(already_lv1) 안내", async () => {
  const calls = [];
  const admin = fakeAdmin({
    lookup: { coupon: true, code_id: "c-1", access_level: 1, name: "2026 Lv1" },
    redeem: {
      ok: true,
      coupon_granted: true,
      outcome: "awarded",
      awarded_points: 70,
      level_before: 0,
      level_up: true,
      total_points: 100,
      level: 1,
      member_id: "11111111-1111-4111-8111-111111111111",
      member_created: false,
      personal_code: "ABCD2345EF",
      session: "existing",
      expires_at: null,
    },
    calls,
  });
  const redeem = createCouponRedeemer({ admin });
  const sessionToken = "b".repeat(64);
  const out = await redeem({ code: "coupon-1234", sessionToken, surveyToken: "" });
  assert.equal(out.body.token, sessionToken);
  assert.equal(out.body.coupon.awarded_points, 70);
  const r = calls.find((c) => c.fn === "beagu_coupon_redeem_v1").args;
  assert.equal(r.p_session_hash.length, 64);
  assert.equal(r.p_token_hash, null);

  // 이미 Lv.1 이상: 적립 없이 보유 배구공만 안내
  const redeem2 = createCouponRedeemer({
    admin: fakeAdmin({
      lookup: { coupon: true, code_id: "c-1", access_level: 1, name: "2026 Lv1" },
      redeem: {
        ok: true, coupon_granted: false, outcome: "already_lv1", awarded_points: 0,
        level_before: 1, level_up: false, total_points: 100, level: 1,
        member_id: "11111111-1111-4111-8111-111111111111", member_created: false,
        personal_code: "ABCD2345EF", session: "existing", expires_at: null,
      },
      calls: [],
    }),
  });
  const out2 = await redeem2({ code: "coupon-1234", sessionToken, surveyToken: "" });
  assert.equal(out2.status, 200);
  assert.equal(out2.body.coupon.coupon_granted, false);
  assert.equal(out2.body.coupon.outcome, "already_lv1");
  assert.equal(out2.body.coupon.total_points, 100);
  assert.equal(out2.body.coupon.level_up, false);
});

test("쿠폰번호 등록 오류 매핑: 잘못된 쿠폰 401, 회원 비활성 403, 식별 불가 400", async () => {
  const mk = (redeem) => createCouponRedeemer({
    admin: fakeAdmin({ lookup: { coupon: true, code_id: "c", access_level: 1 }, redeem, calls: [] }),
  });
  const bad = await mk({ ok: false, error: "INVALID_COUPON" })({ code: "coupon-1234" });
  assert.equal(bad.status, 401);
  assert.equal(bad.body.error, "INVALID_CODE");
  const disabled = await mk({ ok: false, error: "MEMBER_DISABLED" })({ code: "coupon-1234" });
  assert.equal(disabled.status, 403);
  assert.equal(disabled.body.error, "MEMBER_DISABLED");
  const noId = await mk({ ok: false, error: "COUPON_MEMBER_REQUIRED" })({ code: "coupon-1234" });
  assert.equal(noId.status, 400);
  assert.equal(noId.body.error, "COUPON_MEMBER_REQUIRED");
});

// v2.01.59 경제 원칙: 레벨=누적 획득, 잔액=사용 포함, Lv.0 비설문·비쿠폰 상한 99, Lv.1+ 무제한.
test("경제 원칙: 레벨은 누적 획득 기준이며 사용(spend)은 레벨을 내리지 않는다", async () => {
  const { levelFromEarned, lv0CappedAward, canCrossLv1FromLv0, LV0_EARNED_CAP } = await import("../supabase/functions/_shared/points-system-v1.mjs");
  assert.equal(LV0_EARNED_CAP, 99);
  // 적립 249 중 120을 사용해 잔액 129여도 레벨은 Lv.2
  const view = buildPointsSummaryView({ total_points: 129, earned_points: 249, level: 2, policy: { lv1_threshold: 100, lv2_threshold: 200 }, ledger: [] });
  assert.equal(view.level, 2);
  assert.equal(view.earned_points, 249);
  assert.equal(view.total_points, 129);
  // 레벨이 비어 있으면 누적 획득으로 계산(잔액이 아닌)
  const fallback = buildPointsSummaryView({ total_points: 50, earned_points: 100, policy: { lv1_threshold: 100, lv2_threshold: 200 } });
  assert.equal(fallback.level, 1);
  // 다음 레벨까지는 누적 획득 기준
  assert.equal(fallback.points_to_next, 100);
  assert.equal(levelFromEarned(100), 1);
  assert.equal(levelFromEarned(200), 2);
  // Lv.0: 게임 적립은 99개 상한(100개 도달 불가)
  assert.equal(canCrossLv1FromLv0("SURVEY_STAGE1"), true);
  assert.equal(canCrossLv1FromLv0("COUPON_LV1"), true);
  assert.equal(canCrossLv1FromLv0("GAME_BALL"), false);
  assert.equal(canCrossLv1FromLv0("STORE_SPEND"), false);
  assert.equal(lv0CappedAward("GAME_BALL", 60, 0), 60);
  assert.equal(lv0CappedAward("GAME_BALL", 60, 60), 39);
  assert.equal(lv0CappedAward("GAME_BALL", 10, 99), 0);
  assert.equal(lv0CappedAward("SURVEY_STAGE1", 100, 99), 100);
  // Lv.1 이상은 상한 없음
  assert.equal(lv0CappedAward("GAME_BALL", 500, 100), 500);
  assert.equal(POINT_REASON_LABELS.GAME_BALL, "배구공 찾기 게임 적립");
  assert.equal(POINT_REASON_LABELS.STORE_SPEND, "스토어 배구공 사용");
});
