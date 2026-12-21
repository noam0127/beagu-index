#!/usr/bin/env node
// 배구지수 AI Q&A 전수 문항 사전 감사 (읽기 전용)
// 사용: node scripts/audit-school-qa-catalog.mjs
//
// 검사 내용
//  1. data/school-qa-question-catalog-v2.json 이 원본 소스 파일과 일치하는가
//     - 2023~2025 원문: js/historical-original-questions.js
//     - 2023~2024 선택지: js/historical-questionnaire-choices.js
//     - 2025 선택지: js/historical-questionnaire-choices.js + js/2025-observed-choices.js
//     - 2026 원문·선택지: js/2026-questionnaire-options-v1.2.js
//  2. 문항 대응률 분류 100%, supported = 공개 승인 집계 소스 연결
//  3. core의 FULL_QUESTION_CATALOG가 사전 JSON과 일치하는가
//  4. js/school-qa-core.mjs 와 Edge 사본이 같은가
//  5. 비공개 Q51이 공개 카탈로그·core에서 빠졌는가
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const p = (...x) => path.join(ROOT, ...x);

function loadWindow(rel, name) {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(p(rel), "utf8"), sandbox);
  return JSON.parse(JSON.stringify(sandbox.window[name]));
}
const json = (rel) => JSON.parse(readFileSync(p(rel), "utf8"));

const errors = [];
const warnings = [];
const ok = (cond, msg) => { if (!cond) errors.push(msg); };

const catalog = json("data/school-qa-question-catalog-v2.json");
const coverage = json("tests/fixtures/school-qa-item-coverage.json");
const sources = {
  original: loadWindow("js/historical-original-questions.js", "BeaguHistoricalOriginalQuestions"),
  choices: loadWindow("js/historical-questionnaire-choices.js", "BeaguHistoricalQuestionnaire"),
  observed: loadWindow("js/2025-observed-choices.js", "Beagu2025ObservedChoices"),
  q2026: loadWindow("js/2026-questionnaire-options-v1.2.js", "Beagu2026Questionnaire"),
};
const coreSrc = readFileSync(p("js/school-qa-core.mjs"), "utf8");
const coreCopy = readFileSync(p("supabase/functions/beagu-school-qa-v1/core.mjs"), "utf8");
const { FULL_QUESTION_CATALOG } = await import("../js/school-qa-core.mjs");
const CORE_BY_KEY = new Map(FULL_QUESTION_CATALOG.map((q) => [q.key, q]));

// 1. 원본 문항·선택지 대조
let sourceTextChecked = 0;
let sourceOptionChecked = 0;
for (const [yearStr, items] of Object.entries(catalog.years)) {
  const year = Number(yearStr);
  for (const it of items) {
    if (year <= 2025) {
      ok(sources.original[yearStr]?.[it.question_id], `${year}:${it.question_id} 원문 소스 없음`);
      if (sources.original[yearStr]?.[it.question_id]) {
        ok(it.original_text === sources.original[yearStr][it.question_id], `${year}:${it.question_id} 원문 불일치`);
        sourceTextChecked += 1;
      }
    } else {
      ok(sources.q2026[it.question_id], `2026:${it.question_id} 정의 없음`);
      if (sources.q2026[it.question_id]) {
        ok(it.original_text === sources.q2026[it.question_id].question, `2026:${it.question_id} 원문 불일치`);
        sourceTextChecked += 1;
      }
    }
    // 선택지 대조(문서화·정의된 경우만)
    let expectedOptions = null;
    if (year <= 2024 && sources.choices[yearStr]?.[it.question_id]) expectedOptions = sources.choices[yearStr][it.question_id];
    if (year === 2025) {
      const doc = sources.choices["2025"]?.[it.question_id];
      if (["Q31", "Q32", "Q33", "Q34", "Q35", "Q36", "Q37", "Q38", "Q39", "Q40", "Q41", "Q42", "Q43", "Q44", "Q45", "Q46", "Q47", "Q48", "Q49", "Q50"].includes(it.question_id)) expectedOptions = doc;
      else if (sources.observed[it.question_id]) expectedOptions = sources.observed[it.question_id];
      else if (it.option_status === "unresolved") expectedOptions = [];
    }
    if (year === 2026) {
      const m = sources.q2026[it.question_id];
      if (m) expectedOptions = m.kind === "grid" ? m.columns : (m.kind === "choice" || m.kind === "multi" ? m.options : []);
    }
    if (expectedOptions !== null) {
      ok(JSON.stringify(it.options) === JSON.stringify(expectedOptions), `${year}:${it.question_id} 선택지 불일치`);
      sourceOptionChecked += it.options.length;
    }
    // 자료형·상태
    ok(it.data_type && it.option_status && it.aggregation && it.publication_status, `${year}:${it.question_id} 필수 필드 누락`);
  }
}

// 2. 연도별 문항 수·분류
const expectedCounts = { "2023": 14, "2024": 14, "2025": 50, "2026": 50 };
let totalItems = 0;
for (const y of ["2023", "2024", "2025", "2026"]) {
  ok(catalog.years[y].length === expectedCounts[y], `${y} 공개 문항 수 ${catalog.years[y].length} != ${expectedCounts[y]}`);
  totalItems += catalog.years[y].length;
}
ok(totalItems === 128, `공개 문항 합계 ${totalItems} != 128`);
ok(coverage.items.length === 129, `coverage 항목 수 ${coverage.items.length} != 129 (공개 128 + 비공개 Q51)`);
const allowedStatus = new Set(["supported", "restricted", "not_surveyed", "unpublished", "no_data", "blocked", "not_applicable"]);
for (const c of coverage.items) ok(allowedStatus.has(c.status), `${c.year}:${c.question_id} 알 수 없는 상태 ${c.status}`);
const supported = coverage.items.filter((c) => c.status === "supported");
const supportedSource = new Set(["beagu_school_question_aggregates_v2", "beagu_school_checkbox_choices_v1", "beagu_school_question_modes_supplement_v1"]);
for (const c of supported) {
  ok(c.publication_status === "approved_public", `${c.year}:${c.question_id} supported인데 승인 아님`);
  ok(supportedSource.has(c.source), `${c.year}:${c.question_id} 승인 소스 아님 ${c.source}`);
}
for (const c of coverage.items.filter((x) => x.year === 2026 && !x.private_excluded_from_public_catalog)) {
  ok(c.status === "unpublished", `2026:${c.question_id}는 unpublished여야 함`);
  ok(c.reason, `2026:${c.question_id} 미지원 사유 누락`);
}
const q51 = coverage.items.find((c) => c.year === 2026 && c.question_id === "Q51");
ok(q51?.status === "not_applicable" && q51.private_excluded_from_public_catalog === true, "Q51 비공개 분류 오류");
ok(!catalog.years["2026"].some((i) => i.question_id === "Q51"), "Q51이 공개 문항 사전에 포함됨");
ok(!FULL_QUESTION_CATALOG.some((q) => q.yearIds?.[2026]?.id === "Q51"), "Q51이 core 카탈로그에 포함됨");

// 3. core 카탈로그 일치
const byYearId = new Map();
for (const y of ["2023", "2024", "2025", "2026"]) for (const it of catalog.years[y]) byYearId.set(`${y}:${it.question_id}`, it);
for (const it of Object.values(catalog.years).flat()) {
  const coreItem = CORE_BY_KEY.get(it.canonical_key);
  ok(coreItem, `${it.year}:${it.question_id} core 키 없음 ${it.canonical_key}`);
  if (!coreItem) continue;
  const entry = coreItem.yearIds?.[String(it.year)] ?? coreItem.yearIds?.[it.year];
  // canonical_key 하나에 같은 해 문항이 2개 이상이면 core yearIds는 마지막 하나만 가진다 — 경고만.
  const sameKeySameYear = Object.values(catalog.years).flat().filter((x) => x.canonical_key === it.canonical_key && x.year === it.year);
  if (sameKeySameYear.length > 1) {
    warnings.push(`${it.year} ${it.canonical_key}: 같은 해 문항 ${sameKeySameYear.length}개(${sameKeySameYear.map((x) => x.question_id).join(",")}) — core yearIds는 하나만 보관`);
    continue;
  }
  ok(entry && entry.id === it.question_id, `${it.year}:${it.question_id} core yearIds 누락/불일치`);
  if (entry) {
    ok(JSON.stringify(entry.options) === JSON.stringify(it.options), `${it.year}:${it.question_id} core 선택지 불일치`);
    ok(entry.publicationStatus === it.publication_status, `${it.year}:${it.question_id} core 공개상태 불일치`);
  }
}

// 4. core 사본 동기화
ok(coreSrc === coreCopy, "js/school-qa-core.mjs 와 supabase/functions/beagu-school-qa-v1/core.mjs 사본이 다릅니다");

// 5. 통계 출력
const stats = coverage.summary.years;
console.log("=== 배구지수 AI Q&A 전수 문항 카탈로그 감사 (2026-12-22) ===");
console.log("연도 | 전체 | 공개문항 | 공개가능(supported) | 미승인(unpublished) | 기존지원 | 신규연결 | 선택지(문서/관측/미확인)");
for (const y of ["2023", "2024", "2025", "2026"]) {
  const s = stats[y];
  console.log(`${y} | ${s.total} | ${s.public_catalog_items} | ${s.supported} | ${s.unpublished} | ${s.qa_support_before} | ${s.newly_connected} | ${s.options_documented_items}/${s.options_partial_items}/${s.options_unresolved_items}`);
}
console.log(`합계 | ${coverage.items.length} (공개 ${coverage.summary.public_items} + 비공개 1 Q51) | supported ${coverage.summary.supported_total} | 기존지원 ${coverage.summary.qa_support_before_total} | 신규연결 ${coverage.summary.newly_connected_total}`);
console.log(`원문 대조 ${sourceTextChecked}건 · 선택지 대조 ${sourceOptionChecked}건 · core 키 ${FULL_QUESTION_CATALOG.length}개`);
console.log(`분류율 ${(coverage.summary.classification_rate * 100).toFixed(0)}% · 공개 문항 연결률 ${(coverage.summary.public_connection_rate * 100).toFixed(0)}%`);
if (warnings.length) {
  console.log(`\n주의 ${warnings.length}건:`);
  for (const w of warnings.slice(0, 20)) console.log("  - " + w);
}
if (errors.length) {
  console.error(`\n감사 실패: ${errors.length}건`);
  for (const e of errors.slice(0, 40)) console.error("  ✗ " + e);
  process.exitCode = 1;
} else {
  console.log("\n감사 통과: 원본 소스·사전·core 카탈로그·사본이 일치하고 분류율 100%입니다.");
}
