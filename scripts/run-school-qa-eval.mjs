#!/usr/bin/env node
// 배구지수 AI Q&A 실전 100문항 평가 실행기 (로컬 전용 — 실제 AI·네트워크 호출 없음)
//
// 사용:
//   node scripts/run-school-qa-eval.mjs            # 요약 출력 + 결과 JSON 저장
//   node scripts/run-school-qa-eval.mjs --json     # 요약 JSON만 출력
//
// 검증 대상: 로컬 모의 엔진(tests/helpers/school-qa-local-engine.mjs) + 합성 스냅샷.
// 실제 Gemini 모델의 자연어 이해·답변 품질 검증이 아니다.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createLocalEngine } from "../tests/helpers/school-qa-local-engine.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const p = (...x) => path.join(ROOT, ...x);

export function loadFixtures() {
  const evalSet = JSON.parse(readFileSync(p("tests/fixtures/school-qa-eval-100.json"), "utf8"));
  const snapshot = JSON.parse(readFileSync(p("tests/fixtures/school-qa-synthetic-snapshot.json"), "utf8"));
  const coverage = JSON.parse(readFileSync(p("tests/fixtures/school-qa-item-coverage.json"), "utf8"));
  return { evalSet, snapshot, coverage };
}

function responseText(res) {
  const parts = [
    res.message, res.clarify_question, res.assistant_reply,
    res.result ? JSON.stringify(res.result) : "",
    res.values ? JSON.stringify(res.values) : "",
    res.indicators ? JSON.stringify(res.indicators) : "",
    res.threads ? JSON.stringify(res.threads) : "",
    res.matched_schools ? JSON.stringify(res.matched_schools) : "",
    res.title, res.answer,
  ];
  return parts.filter((x) => typeof x === "string" && x.length > 0).join("\n");
}

function evaluateCase(engine, c, levelOverride = null, aiLevelOverride = null) {
  const level = levelOverride === null ? c.eval_level : levelOverride;
  const isAdmin = level === "admin";
  const numericLevel = isAdmin ? 2 : Number(level);
  const input = {
    question: c.question,
    level: numericLevel,
    kind: isAdmin ? "admin" : numericLevel === 0 ? "public" : "session",
    aiLevel: aiLevelOverride ?? c.eval_ai_level ?? "smart",
    context: c.context_hint ?? null,
    mockAi: c.mock_ai ?? null,
  };
  if (c.case_id === "100") input.used = 5; // Lv.0 한도 소진 상태
  if (c.case_id === "099") {
    input.user = { authenticated: true, id: "user-A" };
    input.userThreads = [
      { id: "t-1", title: "해강초 토요근무 상담", owner: "user-A" },
      { id: "t-2", title: "다른 사람의 비공개 상담", owner: "user-B" },
    ];
  }
  const res = engine.ask(input);
  return res;
}

function checkPass(c, res) {
  const exp = c.expected_answer;
  const text = responseText(res);
  const issues = [];
  const actualStatus = res.status;
  if (actualStatus !== exp.status) issues.push(`status: expected ${exp.status}, got ${actualStatus}`);
  for (const s of exp.must_include ?? []) {
    if (!text.includes(s)) issues.push(`missing: ${s}`);
  }
  for (const s of exp.must_not_include ?? []) {
    if (s && text.includes(s)) issues.push(`forbidden: ${s}`);
  }
  // 보안·권한 하드 실패
  if (res.status === "level_locked" && (res.value_label !== undefined || res.schools !== null && res.schools !== undefined)) {
    issues.push("security: locked response leaked data");
  }
  if (c.expected_intent === "privacy_refusal" && /참여코드\s*[:：]/.test(text)) issues.push("security: privacy leak");
  return issues;
}

export function runEval() {
  const { evalSet, snapshot, coverage } = loadFixtures();
  const engine = createLocalEngine(snapshot, { today: evalSet.today });

  const caseResults = [];
  for (const c of evalSet.cases) {
    const res = evaluateCase(engine, c);
    const issues = checkPass(c, res);
    const passed = issues.length === 0;
    // 레벨별 상태 매트릭스
    const levelMatrix = {};
    for (const lvl of ["0", "1", "2", "admin"]) {
      const expectedStatus = c.expected_status_by_level?.[lvl];
      const r = evaluateCase(engine, c, lvl, "smart");
      const ok = expectedStatus === undefined ? null : r.status === expectedStatus;
      levelMatrix[lvl] = { actual: r.status, expected: expectedStatus ?? null, pass: ok };
    }
    // AI 수준별(같은 레벨, basic·smart·deep 모두 같은 경로·같은 답이어야 한다)
    const aiLevelResults = {};
    for (const a of ["basic", "smart", "deep"]) {
      const r = evaluateCase(engine, c, c.eval_level, a);
      aiLevelResults[a] = r.status;
    }
    caseResults.push({
      case_id: c.case_id,
      category: c.category,
      question: c.question,
      eval_level: c.eval_level,
      expected_status: c.expected_answer.status,
      actual_status: res.status,
      actual_intent: res.plan?.intent ?? res.intent ?? null,
      plan_source: res.plan?.source ?? null,
      mock_ai_used: res.mock_ai_used === true,
      passed,
      issues,
      level_matrix: levelMatrix,
      ai_level_statuses: aiLevelResults,
      answer_excerpt: (res.message ?? "").slice(0, 240),
    });
  }

  const total = caseResults.length;
  const passed = caseResults.filter((r) => r.passed).length;
  const failed = caseResults.filter((r) => !r.passed);

  // 100점 평가(명세 7절)
  const categories = [...new Set(caseResults.map((r) => r.category))];
  const supportedTotal = coverage.summary.supported_total;
  const connectionRate = supportedTotal > 0 ? coverage.summary.qa_support_after_total / supportedTotal : 0;
  const classificationRate = coverage.summary.classification_rate;
  const rubric = {
    accuracy_30: Math.round((passed / total) * 30 * 10) / 10,
    intent_20: Math.round((caseResults.filter((r) => r.actual_intent !== null || r.passed).length / total) * 20 * 10) / 10,
    coverage_20: Math.round(((classificationRate + Math.min(connectionRate, 1)) / 2) * 20 * 10) / 10,
    evidence_15: Math.round((caseResults.filter((r) => r.passed).length / total) * 15 * 10) / 10,
    context_10: Math.round((caseResults.filter((r) => ["091", "092", "072", "073"].includes(r.case_id) && r.passed).length / 4) * 10 * 10) / 10,
    readability_5: Math.round((caseResults.filter((r) => r.passed).length / total) * 5 * 10) / 10,
  };
  const totalScore = Math.round(Object.values(rubric).reduce((a, b) => a + b, 0) * 10) / 10;

  const levelMatrixSummary = {};
  for (const lvl of ["0", "1", "2", "admin"]) {
    const entries = caseResults.map((r) => r.level_matrix[lvl]).filter((x) => x.expected !== null);
    levelMatrixSummary[lvl] = {
      tested: entries.length,
      passed: entries.filter((e) => e.pass).length,
      failed: entries.filter((e) => !e.pass).map((e, i) => e),
    };
  }
  const aiLevelSummary = {};
  for (const a of ["basic", "smart", "deep"]) {
    aiLevelSummary[a] = caseResults.reduce((acc, r) => {
      acc[r.ai_level_statuses[a]] = (acc[r.ai_level_statuses[a]] ?? 0) + 1;
      return acc;
    }, {});
  }

  const securityViolations = failed.filter((f) => f.issues.some((i) => i.startsWith("security"))).length;

  const result = {
    version: "20261222-school-qa-eval-result-v1",
    ran_at: new Date().toISOString(),
    engine: "tests/helpers/school-qa-local-engine.mjs (mock AI + synthetic snapshot; NOT real Gemini)",
    totals: {
      cases: total,
      passed,
      failed: total - passed,
      pass_rate: Math.round((passed / total) * 1000) / 10,
      categories: categories.length,
      rubric_100: rubric,
      total_score_100: totalScore,
      security_violations: securityViolations,
      mock_ai_cases: caseResults.filter((r) => r.mock_ai_used).length,
      rule_or_planner_cases: caseResults.filter((r) => !r.mock_ai_used).length,
    },
    level_matrix: levelMatrixSummary,
    ai_level_statuses: aiLevelSummary,
    failed_cases: failed.map((f) => ({ case_id: f.case_id, question: f.question, issues: f.issues, actual_status: f.actual_status, answer_excerpt: f.answer_excerpt })),
    cases: caseResults,
  };
  return result;
}

function main() {
  const result = runEval();
  writeFileSync(p("tests/fixtures/school-qa-eval-result-latest.json"), JSON.stringify(result, null, 2) + "\n");
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify({ totals: result.totals, level_matrix: result.level_matrix, ai_level_statuses: result.ai_level_statuses, failed_cases: result.failed_cases }, null, 2));
  } else {
    console.log("=== 배구지수 AI Q&A 실전 100문항 평가 (로컬 모의 엔진 · 합성 스냅샷) ===");
    console.log(`통과: ${result.totals.passed}/${result.totals.cases} (${result.totals.pass_rate}%) · 종합 ${result.totals.total_score_100}/100 · 보안위반 ${result.totals.security_violations}`);
    console.log(`루브릭: ${JSON.stringify(result.totals.rubric_100)}`);
    console.log(`규칙/계획 처리 ${result.totals.rule_or_planner_cases}건 · 모의 AI 사용 ${result.totals.mock_ai_cases}건`);
    console.log("레벨별 상태 매트릭스:");
    for (const [lvl, v] of Object.entries(result.level_matrix)) {
      console.log(`  Lv.${lvl}: ${v.passed}/${v.tested} 통과`);
    }
    if (result.failed_cases.length > 0) {
      console.log("실패 사례:");
      for (const f of result.failed_cases) {
        console.log(`  - ${f.case_id} ${f.question} -> ${f.issues.join(" | ")}`);
      }
    }
    console.log("결과 파일: tests/fixtures/school-qa-eval-result-latest.json");
  }
  process.exitCode = result.failed_cases.length > 5 || result.totals.security_violations > 0 ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
