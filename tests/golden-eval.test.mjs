// 볼리 고정 골든 평가셋 회귀 시험 (2026-12-25 석담님 확정 「3가지 실력 측정 계기판」 ①)
//   - tests/golden-eval.json 의 문항을 로컬 Edge 하네스(합성 스냅샷)로 자동 채점한다.
//   - 전 문항 통과율 100% · 직전 기준선(tests/golden-eval-baseline.json) 대비 회귀 0건을 요구한다.
//   - 실제 AI·운영 DB·네트워크는 쓰지 않는다(AI 해석이 필요한 항목은 ai_output 으로 고정).
// 실행: node --test tests/golden-eval.test.mjs
// 전체 채점 요약만 보려면: node scripts/run-golden-eval.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

import { runGoldenEval } from "../scripts/run-golden-eval.mjs";

const SET = JSON.parse(readFileSync(new URL("./golden-eval.json", import.meta.url), "utf8"));
const BASELINE_PATH = new URL("./golden-eval-baseline.json", import.meta.url);

test("골든 평가셋 구성: 문항마다 id·질문·기대 라우팅이 있고 최소 20문항 이상이다", () => {
  assert.ok(Array.isArray(SET.cases));
  assert.ok(SET.cases.length >= 20, `문항 ${SET.cases.length}개`);
  const ids = new Set();
  for (const c of SET.cases) {
    assert.ok(c.id && typeof c.id === "string", "id");
    assert.equal(ids.has(c.id), false, `중복 id: ${c.id}`);
    ids.add(c.id);
    assert.ok(typeof c.question === "string" && c.question.length >= 2, `${c.id} question`);
    assert.ok(c.group, `${c.id} group`);
    assert.ok(c.expect && typeof c.expect === "object", `${c.id} expect`);
    assert.ok(
      c.expect.status !== undefined || c.expect.intent !== undefined || c.expect.title !== undefined,
      `${c.id} 기대 라우팅(status·intent·title 중 하나) 없음`,
    );
  }
  const groups = new Set(SET.cases.map((c) => c.group));
  for (const g of ["core-golden", "shared-note-63to68", "round69", "round70", "round71", "round72"]) {
    assert.equal(groups.has(g), true, `그룹 누락: ${g}`);
  }
});

test("골든 평가셋 기준선: 직전 기준선의 모든 문항 id가 현재 세트에 있다", () => {
  assert.equal(existsSync(BASELINE_PATH), true, "tests/golden-eval-baseline.json 없음");
  const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
  const ids = new Set(SET.cases.map((c) => c.id));
  assert.ok(Array.isArray(baseline.passIds) && baseline.passIds.length > 0, "passIds 비어 있음");
  for (const id of baseline.passIds) assert.equal(ids.has(id), true, `기준선에만 있는 id: ${id}`);
  assert.equal(baseline.passRatePct, 100, "기준선 통과율은 100%여야 한다");
});

test("골든 평가셋 자동 채점: 전 문항 통과(100%) · 회귀 0건", async () => {
  const summary = await runGoldenEval({ write: false, silent: true });
  const detail = summary.results
    .filter((r) => !r.pass)
    .map((r) => `${r.id}: ${r.fails.join(" / ")}`)
    .join("\n");
  assert.equal(summary.failed, 0, `실패 ${summary.failed}/${summary.total}\n${detail}`);
  assert.deepEqual(summary.regressions, [], `회귀: ${summary.regressions.join(", ")}`);
  assert.equal(summary.passRatePct, 100, `통과율 ${summary.passRatePct}%`);
});
