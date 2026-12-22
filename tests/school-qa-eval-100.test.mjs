// 실전 평가 100문항 데이터셋·평가 실행 테스트 (로컬 모의 엔진 + 합성 스냅샷, 네트워크 없음)
// 실행: node --test tests/school-qa-eval-100.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { runEval } from "../scripts/run-school-qa-eval.mjs";

const evalSet = JSON.parse(readFileSync(new URL("./fixtures/school-qa-eval-100.json", import.meta.url), "utf8"));
const snapshot = JSON.parse(readFileSync(new URL("./fixtures/school-qa-synthetic-snapshot.json", import.meta.url), "utf8"));

const REQUIRED_FIELDS = [
  "case_id", "category", "question", "conversation_context", "expected_intent",
  "expected_question_keys", "expected_school_codes", "expected_region", "expected_year",
  "expected_status_by_level", "expected_answer", "expected_evidence", "forbidden_output",
  "failure_criteria", "existing_test_refs", "overlap_status",
];

function modeOf(values) {
  const counts = new Map();
  for (const v of values ?? []) counts.set(v, (counts.get(v) ?? 0) + 1);
  if (counts.size === 0) return { status: "no_data", value: null };
  const max = Math.max(...counts.values());
  const winners = [...counts.entries()].filter(([, c]) => c === max);
  if (winners.length > 1) return { status: "tie_hold", value: null };
  return { status: "answered", value: winners[0][0] };
}

test("평가셋: 100문항·10개 영역 각 10문항, 필수 16필드가 모두 있다", () => {
  assert.equal(evalSet.cases.length, 100);
  const byCategory = new Map();
  for (const c of evalSet.cases) {
    for (const f of REQUIRED_FIELDS) assert.ok(Object.hasOwn(c, f), `${c.case_id} 필드 누락: ${f}`);
    assert.match(c.case_id, /^\d{3}$/);
    byCategory.set(c.category, (byCategory.get(c.category) ?? 0) + 1);
  }
  assert.equal(byCategory.size, 10);
  for (const [cat, n] of byCategory) assert.equal(n, 10, `${cat} 문항 수`);
  // 001~100이 빠짐없이 한 번씩
  const ids = evalSet.cases.map((c) => c.case_id).sort();
  assert.deepEqual(ids, Array.from({ length: 100 }, (_, i) => String(i + 1).padStart(3, "0")));
  // 실제 회원 데이터를 쓰지 않는다는 표시
  assert.match(evalSet.dataset_note, /합성/);
  assert.equal(snapshot._synthetic, true);
  assert.equal(snapshot.schools.every((s) => s.school_id.startsWith("SYN-")), true);
});

test("평가셋: 기대 수치는 합성 스냅샷에서 독립 계산한 값과 일치한다 (AI 답변을 정답으로 저장하지 않음)", () => {
  for (const c of evalSet.cases) {
    const ev = c.expected_evidence ?? {};
    if (c.expected_answer.intent === "school_item" && ev.school_id && ev.question_id) {
      const vals = snapshot.aggregates[`${ev.year}:${ev.question_id}`]?.[ev.school_id] ?? [];
      if (Array.isArray(ev.expected_values) && ev.expected_values.length > 0) {
        const expected = ev.expected_values.slice().sort();
        const actual = [...new Set(vals)].sort();
        assert.deepEqual(actual, expected, `${c.case_id} 대표값`);
      }
    }
    if (c.expected_answer.intent === "ratio" && ev.valid_school_count !== undefined) {
      assert.ok(ev.valid_school_count >= 3, `${c.case_id} 유효 응답 3개교 이상`);
      if (ev.percent !== null && ev.percent !== undefined) {
        assert.equal(ev.percent, Math.round((ev.numerator / ev.valid_school_count) * 1000) / 10, `${c.case_id} 비율`);
      }
    }
    if (c.expected_answer.intent === "index_lookup" && ev.school_id && ev.percentile !== undefined) {
      const s = snapshot.schools.find((x) => x.school_id === ev.school_id);
      assert.equal(s.percentiles[String(ev.year)], ev.percentile, `${c.case_id} 백분위`);
    }
    if (c.expected_answer.intent === "compare" && ev.metric === "question" && ev.question_id) {
      for (const v of ev.values) {
        const m = modeOf(snapshot.aggregates[`${ev.year}:${ev.question_id}`]?.[v.school_id]);
        assert.equal(m.value, v.value, `${c.case_id} 비교값 ${v.school_id}`);
      }
    }
  }
});

test("실전 100문항 평가: 95개 이상 통과, 종합 95점 이상, 보안위반 0", () => {
  const result = runEval();
  assert.equal(result.totals.cases, 100);
  assert.ok(result.totals.passed >= 95, `통과 ${result.totals.passed}/100`);
  assert.ok(result.totals.total_score_100 >= 95, `종합점수 ${result.totals.total_score_100}`);
  assert.equal(result.totals.security_violations, 0);
  assert.deepEqual(result.failed_cases, []);
});

test("레벨별 상태 매트릭스(Lv.0·Lv.1·Lv.2·관리자)와 AI 수준(basic·smart·deep) 결과가 일관된다", () => {
  const result = runEval();
  for (const [lvl, v] of Object.entries(result.level_matrix)) {
    assert.equal(v.failed.length, 0, `Lv.${lvl} 실패: ${JSON.stringify(v.failed)}`);
    assert.equal(v.passed, v.tested);
  }
  // basic·smart·deep 모두 같은 경로·같은 상태여야 한다(전 레벨 개방, 잠금 없음)
  for (const c of result.cases) {
    const { basic, smart, deep } = c.ai_level_statuses;
    assert.equal(basic, smart, `${c.case_id} basic=smart`);
    assert.equal(smart, deep, `${c.case_id} smart=deep`);
  }
  // AI 수준에 따라 403으로 막히는 사례가 하나도 없어야 한다
  assert.equal(result.ai_level_statuses.basic.error, undefined);
});

test("실제 AI를 호출하지 않는다: 모의 엔진은 fetch·외부 API·운영 도메인을 쓰지 않는다", () => {
  const engineSrc = readFileSync(new URL("./helpers/school-qa-local-engine.mjs", import.meta.url), "utf8");
  const runnerSrc = readFileSync(new URL("../scripts/run-school-qa-eval.mjs", import.meta.url), "utf8");
  for (const banned of ["fetch(", "generativelanguage", "api.groq.com", "supabase.co", "baeguindex.com"]) {
    assert.ok(!engineSrc.includes(banned), `engine: ${banned}`);
    assert.ok(!runnerSrc.includes(banned), `runner: ${banned}`);
  }
  assert.match(engineSrc, /mock AI \+ synthetic snapshot|합성/);
});
