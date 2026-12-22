// AI 구조화 조회계획(2차) core 단위 테스트 — 실제 AI 호출 없음.
// validateAiPlan(화이트리스트) · 문맥 정리 · 규칙 우선순위 · 선택지 라벨 정규화를 고정한다.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FULL_QUESTION_CATALOG,
  canonicalOptionDisplay,
  matchFullCatalogQuery,
  matchRuleQuery,
  optionLabelKey,
  planContextFromQuery,
  prefersAiPlan,
  representativeValue,
  sanitizePlanContext,
  validateAiPlan,
} from "../js/school-qa-core.mjs";

const catalog = FULL_QUESTION_CATALOG;
const v = (input) => validateAiPlan(input, { catalog });

test("AI 계획 검증: 허용 5개 기본 의도는 기존 validateAiQuery 규칙을 그대로 쓴다", () => {
  const ok = v({ intent: "ratio", sido: "부산광역시", sigungu: null, questionKey: "leave_verbal_report", year: 2025, value: "① 그런 일이 존재한다는 게 믿을 수 없다", schoolQuery: null });
  assert.equal(ok.ok, true);
  assert.equal(ok.query.intent, "ratio");
  const bad = v({ intent: "ratio", sido: "부산광역시", sigungu: null, questionKey: "nope", year: 2025, value: null, schoolQuery: null });
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, "question_not_allowed");
});

test("AI 계획 검증: compare — 두 학교 + 승인 문항/백분위", () => {
  const ok = v({ intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "leave_verbal_report", year: null, value: null });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.plan, { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "leave_verbal_report", year: null, value: null });
  const pct = v({ intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "percentile", questionKey: null, year: null, value: null });
  assert.equal(pct.ok, true);
  assert.equal(pct.plan.metric, "percentile");
  assert.equal(v({ intent: "compare", schoolQueries: ["해강초"], metric: "question", questionKey: "leave_verbal_report" }).reason, "school_queries_invalid");
  assert.equal(v({ intent: "compare", schoolQueries: ["해강초", "해강초"], metric: "question", questionKey: "leave_verbal_report" }).reason, "school_queries_invalid");
  // 미승인(2026 전용) 문항은 비교 questionKey로 쓸 수 없다
  assert.equal(v({ intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "social_activity_opt_out" }).reason, "question_not_approved");
  // 백분위에 questionKey를 붙이면 거부
  assert.equal(v({ intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "percentile", questionKey: "leave_verbal_report" }).reason, "unexpected_key");
  assert.equal(v({ intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "sql", questionKey: "leave_verbal_report" }).reason, "metric_not_allowed");
});

test("AI 계획 검증: region_compare — 시도 두 곳 + 문항 + 선택지", () => {
  const ok = v({ intent: "region_compare", sidos: ["강원특별자치도", "부산광역시"], metric: "question", questionKey: "leave_verbal_report", year: null, value: "① 그런 일이 존재한다는 게 믿을 수 없다" });
  assert.equal(ok.ok, true);
  assert.equal(ok.plan.value, "① 그런 일이 존재한다는 게 믿을 수 없다");
  assert.equal(v({ intent: "region_compare", sidos: ["강원특별자치도"], questionKey: "leave_verbal_report" }).reason, "sidos_invalid");
  assert.equal(v({ intent: "region_compare", sidos: ["강원특별자치도", "평양"], questionKey: "leave_verbal_report" }).reason, "sido_not_allowed");
  assert.equal(v({ intent: "region_compare", sidos: ["강원특별자치도", "부산광역시"], questionKey: "leave_verbal_report", value: "없는 선택지" }).reason, "value_not_allowed");
  // 지역 수직성 지수 같은 없는 지표는 metric으로 받지 않는다
  assert.equal(v({ intent: "region_compare", sidos: ["강원특별자치도", "부산광역시"], metric: "verticality_index", questionKey: "decision_making_style" }).reason, "metric_not_allowed");
});

test("AI 계획 검증: trend — 학교 또는 지역, 연도별 변화", () => {
  const school = v({ intent: "trend", metric: "question", questionKey: "leave_verbal_report", schoolQuery: "해강초", sido: null, sigungu: null, year: null });
  assert.equal(school.ok, true);
  assert.equal(school.plan.schoolQuery, "해강초");
  const region = v({ intent: "trend", metric: "question", questionKey: "saturday_work", schoolQuery: null, sido: "부산광역시", sigungu: null, year: null });
  assert.equal(region.ok, true);
  assert.equal(region.plan.sido, "부산광역시");
  const pct = v({ intent: "trend", metric: "percentile", questionKey: null, schoolQuery: "한라초", sido: null, sigungu: null, year: 2026 });
  assert.equal(pct.ok, true);
  assert.equal(pct.plan.year, 2026);
  assert.equal(v({ intent: "trend", metric: "question", questionKey: "leave_verbal_report", schoolQuery: null, sido: null, sigungu: null }).reason, "target_missing");
  assert.equal(v({ intent: "trend", metric: "question", questionKey: "leave_verbal_report", schoolQuery: null, sido: "부산광역시", sigungu: "강남" }).reason, "sigungu_invalid");
  assert.equal(v({ intent: "trend", metric: "question", questionKey: "leave_verbal_report", schoolQuery: null, sigungu: "연제구" }).reason, "sido_not_allowed");
  assert.equal(v({ intent: "trend", metric: "percentile", questionKey: "leave_verbal_report", schoolQuery: "해강초" }).reason, "unexpected_key");
});

test("AI 계획 검증: composite_search — 조건 1~3개 교집합, 선택지·연도 승인 확인", () => {
  const ok = v({
    intent: "composite_search",
    conditions: [
      { questionKey: "staff_sports_coercion", value: "① 스포츠활동이 없다", positive: true },
      { questionKey: "social_club_coercion", value: "④ 가입 안 하면 눈치 준다(강요)", positive: false },
    ],
    sido: "부산광역시", sigungu: null, year: null,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.plan.conditions.length, 2);
  assert.equal(ok.plan.conditions[0].year, 2025);
  assert.equal(ok.plan.conditions[1].positive, false);
  // 번호 표기만 다른 선택지("1 ...")도 카탈로그 표기로 정규화해 받는다
  const alt = v({ intent: "composite_search", conditions: [{ questionKey: "staff_sports_coercion", value: "1 스포츠활동이 없다" }], sido: "부산광역시", sigungu: null, year: null });
  assert.equal(alt.ok, true);
  assert.equal(alt.plan.conditions[0].value, "① 스포츠활동이 없다");
  // 조건 4개 초과·0개·중복 문항·미승인 문항·값 누락·시도 누락
  const one = { questionKey: "staff_sports_coercion", value: "① 스포츠활동이 없다" };
  assert.equal(v({ intent: "composite_search", conditions: [one, one, one, one], sido: "부산광역시" }).reason, "conditions_invalid");
  assert.equal(v({ intent: "composite_search", conditions: [], sido: "부산광역시" }).reason, "conditions_invalid");
  assert.equal(v({ intent: "composite_search", conditions: [one, one], sido: "부산광역시" }).reason, "conditions_invalid");
  assert.equal(v({ intent: "composite_search", conditions: [{ questionKey: "social_activity_opt_out", value: "네" }], sido: "부산광역시" }).reason, "question_not_approved");
  assert.equal(v({ intent: "composite_search", conditions: [{ questionKey: "staff_sports_coercion" }], sido: "부산광역시" }).reason, "value_not_allowed");
  assert.equal(v({ intent: "composite_search", conditions: [one] }).reason, "sido_not_allowed");
  // 조건에 허용 밖 키를 넣으면 거부
  assert.equal(v({ intent: "composite_search", conditions: [{ ...one, sql: "select 1" }], sido: "부산광역시" }).ok, false);
});

test("AI 계획 검증: interpretation 주제·publication_pending 대상", () => {
  for (const topic of ["index_meaning", "index_not_provided", "junior_teacher_ratio", "privacy", "not_surveyed", "service_scope", "judgment_limit", "missing_data"]) {
    assert.equal(v({ intent: "interpretation", topic, questionKey: null }).ok, true, topic);
  }
  assert.equal(v({ intent: "interpretation", topic: "free_text" }).reason, "topic_not_allowed");
  const pending = v({ intent: "publication_pending", questionKey: "social_activity_opt_out" });
  assert.equal(pending.ok, true);
  assert.equal(v({ intent: "publication_pending", questionKey: "leave_face_to_face_report" }).ok, true);
  // 이미 공개 승인된 문항은 publication_pending 대상이 아니다
  assert.equal(v({ intent: "publication_pending", questionKey: "leave_verbal_report" }).reason, "question_not_pending");
  assert.equal(v({ intent: "publication_pending", questionKey: "no_such_key" }).reason, "question_not_allowed");
});

test("AI 계획 검증: 인젝션·허용 밖 키·허용 밖 의도·문자열 폭주를 거부한다", () => {
  const base = { intent: "compare", schoolQueries: ["해강초", "한라초"], metric: "question", questionKey: "leave_verbal_report", year: null, value: null };
  assert.equal(v({ ...base, sql: "select * from schools" }).reason, "unexpected_key");
  // 허용 키 안의 문자열에 SQL·인젝션 패턴이 있으면 거부한다
  assert.equal(v({ ...base, year: 2025, value: "; drop table" }).ok, false);
  // null 여분 키는 무시한다(모델이 빈 필드를 채워 보내는 경우)
  assert.equal(v({ ...base, note: null }).ok, true);
  assert.equal(v('{"intent":"list","sido":"부산광역시"; DROP TABLE schools}').reason, "injection_suspected");
  assert.equal(v("not json").reason, "invalid_json");
  assert.equal(v("{}").reason, "intent_not_allowed");
  assert.equal(v({ intent: "sql", query: "select" }).reason, "intent_not_allowed");
  assert.equal(v({ intent: "interpretation", topic: "privacy", value: "'; delete" }).ok, false);
  assert.equal(v({ ...base, schoolQueries: ["해강초", "<script>alert(1)</script>"] }).ok, false);
  assert.equal(v({ ...base, schoolQueries: ["해강초", "2025학년도"] }).reason, "school_query_invalid");
  assert.equal(v({ ...base, year: 1999 }).reason, "year_invalid");
  assert.equal(v({ ...base, year: 2025.5 }).reason, "year_invalid");
});

test("문맥 정리(sanitizePlanContext): 화이트리스트만 남기고 조작·폭주는 버린다", () => {
  const ctx = sanitizePlanContext({
    intent: "school_item", questionKey: "leave_verbal_report", year: 2025, value: null,
    sido: "부산광역시", schoolQuery: "해강초", schoolQueries: ["해강초", "한라초", "셋째초"],
    sidos: ["강원특별자치도", "부산광역시"], metric: "percentile", topic: "privacy",
    evil: "x", sigungu: "연제구",
  }, { catalog });
  assert.equal(ctx.intent, "school_item");
  assert.equal(ctx.questionKey, "leave_verbal_report");
  assert.equal(ctx.year, 2025);
  assert.equal(ctx.sido, "부산광역시");
  assert.equal(ctx.sigungu, "연제구");
  assert.equal(ctx.schoolQuery, "해강초");
  assert.deepEqual(ctx.schoolQueries, ["해강초", "한라초"]);
  assert.equal(ctx.metric, "percentile");
  assert.equal("evil" in ctx, false);
  assert.equal(sanitizePlanContext({ questionKey: "nope", sido: "평양" }, { catalog }), null);
  assert.equal(sanitizePlanContext("not-object"), null);
  // 폭주한 문맥은 통째로 버린다
  assert.equal(sanitizePlanContext({ intent: "school_item", questionKey: "leave_verbal_report", pad: "x".repeat(2000) }, { catalog }), null);
  assert.equal(sanitizePlanContext({ intent: "list", questionKey: "leave_verbal_report", value: "a;b" }, { catalog })?.intent, undefined);
});

test("plan_context는 응답에 실을 유효 필드만 남긴다", () => {
  const ctx = planContextFromQuery({ intent: "school_item", questionKey: "leave_verbal_report", year: 2024, value: null, sido: "부산광역시", schoolQuery: "해강초", extra: "drop" });
  assert.deepEqual(ctx, { intent: "school_item", questionKey: "leave_verbal_report", year: 2024, sido: "부산광역시", schoolQuery: "해강초" });
  assert.equal(planContextFromQuery(null), null);
});

test("규칙 매칭은 2026 전용 미승인 문항을 가로채지 않는다 (회식 오매칭 수정)", () => {
  const q = "서울에서 회식에 빠져도 눈치 안 보는 학교는?";
  const rule = matchRuleQuery(q, { catalog, resolveAliases: true });
  // 예전에는 social_activity_opt_out(2026 전용, 미승인)이 키워드 '회식'으로 규칙에 걸려 엉뚱한 clarify가 됐다.
  assert.equal(rule.ok, false);
  assert.equal(FULL_QUESTION_CATALOG.find((x) => x.key === "social_activity_opt_out").publicationStatus, "unpublished");
  // 같은 방식으로 미승인 문항을 규칙이 고르지 않는다
  const r2 = matchRuleQuery("해강초 관리자한테 반대 의견 내도 돼?", { catalog, resolveAliases: true });
  assert.equal(r2.ok, false);
});

test("비교·추세·복합 조건·문맥 후속 질문은 AI 계획 우선 신호를 세운다", () => {
  for (const q of [
    "해강초랑 한라초 배구지수 비교해줘",
    "부산 토요근무가 2023년보다 줄었어?",
    "해강초 조퇴 구두보고는 언제 없어졌어?",
    "부산에서 업무 적은 학교 찾아줘",
    "부산에 배구 안 하는 학교 어디야?",
    "배구 싫고 회식 싫은데 부산 학교 추천해줘",
  ]) {
    assert.equal(prefersAiPlan(q), true, q);
  }
  // 단순 규칙 질문은 그대로 규칙에 맡긴다
  for (const q of [
    "2025년 부산 토요근무 비율 알려줘",
    "부산 초등학교들은 조퇴할 때 교감에게 말하고 가야 해?",
    "강원도의 학교들",
    "해강초 조퇴 구두보고 있어?",
  ]) {
    assert.equal(prefersAiPlan(q), false, q);
  }
  // 문맥 후속 질문: "그럼 작년에는?", 학교 이름만 바꾼 "해강초는?"
  const ctx = { intent: "school_item", questionKey: "leave_verbal_report", schoolQuery: "해강초", year: 2025 };
  assert.equal(prefersAiPlan("그럼 작년에는?", ctx), true);
  assert.equal(prefersAiPlan("2024년에는?", ctx), true);
  assert.equal(prefersAiPlan("해강초는?", ctx), true);
  assert.equal(prefersAiPlan("부산 토요근무 비율 알려줘", ctx), false);
});

test("선택지 라벨 정규화: 2025 집계의 '1 …' 표기와 카탈로그 '① …' 표기를 같은 보기로 묶는다", () => {
  assert.equal(optionLabelKey("1 그런 일이 존재한다는 게 믿을 수 없다"), optionLabelKey("① 그런 일이 존재한다는 게 믿을 수 없다"));
  assert.equal(canonicalOptionDisplay("1 그런 일이 존재한다는 게 믿을 수 없다"), "① 그런 일이 존재한다는 게 믿을 수 없다");
  // 숫자로 시작하는 선택지 문구·'1점:' 척도 표기는 건드리지 않는다
  assert.equal(canonicalOptionDisplay("1점: 안한다"), "1점: 안한다");
  assert.equal(canonicalOptionDisplay("1회미만"), "1회미만");
  assert.equal(canonicalOptionDisplay("1년에 1번 한다"), "1년에 1번 한다");
  assert.equal(optionLabelKey("1점: 안한다"), optionLabelKey("① 안한다"));
  // 두 표기가 섞여 들어와도 한 보기로 표가 합산된다(실제 부산 2025 Q01: 58 + 5)
  const merged = representativeValue([
    ...Array(58).fill("1 그런 일이 존재한다는 게 믿을 수 없다"),
    ...Array(5).fill("① 그런 일이 존재한다는 게 믿을 수 없다"),
    ...Array(24).fill("2 나는 하지 않는데 가끔 누가 한다(자율)"),
  ]);
  assert.equal(merged.status, "answered");
  assert.equal(merged.value, "① 그런 일이 존재한다는 게 믿을 수 없다");
  assert.equal(merged.validResponseCount, 87);
});
