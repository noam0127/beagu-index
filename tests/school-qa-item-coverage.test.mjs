// 전수 문항 커버리지·자동 생성 검사 (2023~2026 전체 조사문항)
// 실행: node --test tests/school-qa-item-coverage.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import * as core from "../js/school-qa-core.mjs";
import { createLocalEngine, CATALOG_BY_KEY } from "./helpers/school-qa-local-engine.mjs";

const coverage = JSON.parse(readFileSync(new URL("./fixtures/school-qa-item-coverage.json", import.meta.url), "utf8"));
const catalogJson = JSON.parse(readFileSync(new URL("../data/school-qa-question-catalog-v2.json", import.meta.url), "utf8"));
const snapshot = JSON.parse(readFileSync(new URL("./fixtures/school-qa-synthetic-snapshot.json", import.meta.url), "utf8"));
const engine = createLocalEngine(snapshot, { today: "2026-12-22" });

const ALLOWED_STATUS = ["supported", "restricted", "not_surveyed", "unpublished", "no_data", "blocked", "not_applicable"];
const SUPPORTED = coverage.items.filter((c) => c.status === "supported");
const PUBLIC_ITEMS = coverage.items.filter((c) => !c.private_excluded_from_public_catalog);

function catalogItem(year, qid) {
  return catalogJson.years[String(year)].find((i) => i.question_id === qid);
}

test("문항 대응률 분류: 129개(공개 128 + 비공개 Q51 1) 전부 허용 상태 중 하나로 100% 분류됐다", () => {
  assert.equal(coverage.items.length, 129);
  assert.equal(PUBLIC_ITEMS.length, 128);
  for (const c of coverage.items) {
    assert.ok(ALLOWED_STATUS.includes(c.status), `${c.year}:${c.question_id} status ${c.status}`);
  }
  assert.equal(coverage.summary.classification_rate, 1);
  // 연도별 수치
  assert.deepEqual(
    Object.fromEntries(Object.entries(coverage.summary.years).map(([y, s]) => [y, [s.total, s.supported, s.unpublished]])),
    { "2023": [14, 10, 4], "2024": [14, 13, 1], "2025": [50, 50, 0], "2026": [51, 0, 50] },
  );
  // 비공개 Q51은 내부 감사에만 존재하고 공개 카탈로그·core AI 입력에 없다
  const q51 = coverage.items.find((c) => c.year === 2026 && c.question_id === "Q51");
  assert.equal(q51.status, "not_applicable");
  assert.equal(q51.private_excluded_from_public_catalog, true);
  assert.equal(catalogJson.years["2026"].some((i) => i.question_id === "Q51"), false);
  assert.equal(core.FULL_QUESTION_CATALOG.some((q) => q.yearIds?.[2026]?.id === "Q51"), false);
});

test("공개 가능 문항 연결률 100%: supported 73개(2023 10·2024 13·2025 50)는 모두 승인 집계 소스와 core 카탈로그에 연결됐다", () => {
  assert.equal(SUPPORTED.length, 73);
  assert.equal(coverage.summary.supported_total, 73);
  assert.equal(coverage.summary.qa_support_before_total, 8);
  assert.equal(coverage.summary.qa_support_after_total, 73);
  assert.equal(coverage.summary.newly_connected_total, 65);
  assert.equal(coverage.summary.public_connection_rate, 1);

  const allowedSources = new Set([
    "beagu_school_question_aggregates_v2",
    "beagu_school_checkbox_choices_v1",
    "beagu_school_question_modes_supplement_v1",
  ]);
  for (const c of SUPPORTED) {
    assert.equal(c.publication_status, "approved_public", `${c.year}:${c.question_id}`);
    assert.ok(allowedSources.has(c.source), `${c.year}:${c.question_id} source ${c.source}`);
    assert.equal(c.qa_support_after, true);
    const it = catalogItem(c.year, c.question_id);
    const coreItem = CATALOG_BY_KEY.get(it.canonical_key);
    assert.ok(coreItem, `core key ${it.canonical_key}`);
    const yEntry = core.yearEntryOf(coreItem, c.year);
    assert.equal(yEntry?.id, c.question_id);
    assert.equal(yEntry?.publicationStatus, "approved_public");
    assert.deepEqual(yEntry?.options, it.options);
  }
  // 2026은 공개 승인 전으로 unpublished, 미지원 원인이 기록돼 있다
  for (const c of coverage.items.filter((x) => x.year === 2026 && !x.private_excluded_from_public_catalog)) {
    assert.equal(c.status, "unpublished");
    assert.ok(c.reason && c.reason.length > 0, `${c.question_id} reason`);
  }
  // 2023 Q11–Q14, 2024 Q03은 미승인(unpublished)으로 남아 있다(blocked를 임의로 합격 처리하지 않음)
  for (const [y, q] of [[2023, "Q11"], [2023, "Q12"], [2023, "Q13"], [2023, "Q14"], [2024, "Q03"]]) {
    const c = coverage.items.find((x) => x.year === y && x.question_id === q);
    assert.equal(c.status, "unpublished", `${y}:${q}`);
    assert.equal(c.qa_support_after, false);
  }
  // 기존 카탈로그에 연도 매핑만 있고 실제로는 공개 집계가 없던 2023 Q11·Q14는 before=0으로 정정
  assert.equal(coverage.items.find((x) => x.year === 2023 && x.question_id === "Q11").qa_support_before, false);
  assert.equal(coverage.items.find((x) => x.year === 2023 && x.question_id === "Q14").qa_support_before, false);
});

test("공개 선택지 연결률 100%: supported 문항의 모든 공개 선택지가 core 카탈로그에서 조회 가능하다", () => {
  let optionCount = 0;
  const missing = [];
  for (const c of SUPPORTED) {
    const it = catalogItem(c.year, c.question_id);
    const coreItem = CATALOG_BY_KEY.get(it.canonical_key);
    const allowed = core.valueOptionsForYear(coreItem, c.year).map((v) => v.value);
    for (const opt of it.options) {
      optionCount += 1;
      if (!allowed.includes(opt)) missing.push(`${c.year}:${c.question_id}:${opt}`);
    }
  }
  assert.deepEqual(missing, []);
  assert.ok(optionCount > 200, `선택지 수 ${optionCount}`);
  // 문서화되지 않은 선택지(2023 Q11–Q14, 2024 Q03)는 unresolved로만 표시하고 만들지 않았다
  for (const c of coverage.items.filter((x) => x.option_status === "unresolved")) {
    assert.deepEqual(catalogItem(c.year, c.question_id).options, []);
  }
});

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// 문항별 10유형 자동 생성 검사 (supported 73문항 × 10유형 + 선택지별 조회)
// ---------------------------------------------------------------------------
test("전수 자동 테스트: supported 문항마다 10유형(문항명·자연어·개별학교·지역비율·조건목록·연도·선택지·권한·결측·의도충돌)을 자동 생성해 통과한다", () => {
  const counts = {
    items: 0, question_text: 0, natural: 0, school_item: 0, region_ratio: 0, conditional_list: 0,
    year_specified: 0, option_queries: 0, option_connection: 0, permission_runs: 0, missing_runs: 0, intent_conflict: 0,
  };
  const failures = [];
  const check = (cond, msg) => { if (!cond) failures.push(msg); };

  for (const c of SUPPORTED) {
    const it = catalogItem(c.year, c.question_id);
    const key = it.canonical_key;
    const label = it.public_label ?? it.original_text;
    counts.items += 1;

    // 1) 문항명 그대로
    {
      const q = `부산 ${label} 비율 알려줘`;
      const p = core.planSchoolQaQuestion(q, { todayYear: 2026 });
      counts.question_text += 1;
      check(p.ok && p.plan.questionKey === key && ["ratio", "list"].includes(p.plan.intent), `[문항명] ${c.year}:${c.question_id} ${q} -> ${JSON.stringify(p).slice(0, 200)}`);
    }
    // 2) 자연어 표현(대표 별칭 또는 첫 키워드)
    {
      const alt = (it.aliases && it.aliases[0]) || it.keywords[0];
      const q = `부산 ${alt} 어때?`;
      const p = core.planSchoolQaQuestion(q, { todayYear: 2026 });
      counts.natural += 1;
      check(p.ok && p.plan.questionKey === key, `[자연어] ${c.year}:${c.question_id} ${q} -> ${JSON.stringify(p).slice(0, 200)}`);
    }
    // 3) 개별 학교
    {
      const q = `해강초 ${c.year}년 ${label} 알려줘`;
      const p = core.planSchoolQaQuestion(q, { todayYear: 2026 });
      counts.school_item += 1;
      check(p.ok && p.plan.intent === "school_item" && p.plan.questionKey === key && p.plan.year === c.year, `[개별학교] ${c.year}:${c.question_id} ${q} -> ${JSON.stringify(p).slice(0, 220)}`);
    }
    // 4) 지역 비율
    {
      const q = `부산 ${label} 비율은?`;
      const p = core.planSchoolQaQuestion(q, { todayYear: 2026 });
      counts.region_ratio += 1;
      check(p.ok && p.plan.intent === "ratio" && p.plan.questionKey === key, `[지역비율] ${c.year}:${c.question_id} ${q} -> ${JSON.stringify(p).slice(0, 200)}`);
    }
    // 5) 조건별 목록
    {
      const q = `부산 ${label} 있는 학교 알려줘`;
      const p = core.planSchoolQaQuestion(q, { todayYear: 2026 });
      counts.conditional_list += 1;
      check(p.ok && ["list", "ratio"].includes(p.plan.intent) && p.plan.questionKey === key, `[조건목록] ${c.year}:${c.question_id} ${q} -> ${JSON.stringify(p).slice(0, 200)}`);
    }
    // 6) 연도 지정
    {
      const q = `${c.year}년 부산 ${label} 비율`;
      const p = core.planSchoolQaQuestion(q, { todayYear: 2026 });
      counts.year_specified += 1;
      check(p.ok && p.plan.questionKey === key && p.plan.year === c.year, `[연도지정] ${c.year}:${c.question_id} ${q} -> ${JSON.stringify(p).slice(0, 200)}`);
    }
    // 7) 응답 선택지 — 모든 공개 선택지 연결 + 선택지별 조회
    {
      const r = engine.ask({ question: `부산 ${label} 비율은?`, level: 1, aiLevel: "smart" });
      // 선택지별 조회: 정확한 보기 문구로 물었을 때 그 보기가 값 필터로 잡힌다
      for (const opt of it.options) {
        counts.option_connection += 1;
        const stripped = core.stripOptionPrefix(opt);
        if (!stripped) { check(false, `[선택지] ${c.year}:${c.question_id} 빈 보기`); continue; }
        const q = `부산 ${c.year}년 ${it.keywords[0]} ${stripped} 비율은?`;
        const p = core.planSchoolQaQuestion(q, { todayYear: 2026 });
        counts.option_queries += 1;
        check(p.ok && p.plan.questionKey === key && p.plan.value === opt, `[선택지조회] ${c.year}:${c.question_id} ${JSON.stringify(opt)} <- ${q} -> ${JSON.stringify(p.plan ?? p).slice(0, 180)}`);
      }
      // 지역 비율 응답 자체가 정상(answered/private)인지
      check(["answered", "private"].includes(r.status), `[비율응답] ${c.year}:${c.question_id} -> ${r.status}`);
    }
    // 8) 권한 검사 — Lv.0~Lv.2·관리자 × basic·smart·deep
    {
      const qSchool = `해강초 ${c.year}년 ${label} 알려줘`;
      const qRegion = `부산 ${label} 비율은?`;
      for (const lvl of [0, 1, 2, "admin"]) {
        for (const ai of ["basic", "smart", "deep"]) {
          counts.permission_runs += 1;
          const input = { question: qSchool, level: lvl === "admin" ? 2 : lvl, kind: lvl === "admin" ? "admin" : (lvl === 0 ? "public" : "session"), aiLevel: ai };
          const rs = engine.ask(input);
          if (lvl === 0) {
            check(rs.status === "level_locked" && rs.value_label === undefined, `[권한 Lv0] ${c.year}:${c.question_id} ${ai} -> ${rs.status}`);
          } else {
            check(["answered", "no_data", "tie_hold"].includes(rs.status), `[권한 Lv${lvl}] ${c.year}:${c.question_id} ${ai} -> ${rs.status}`);
          }
          const rr = engine.ask({ question: qRegion, level: lvl === "admin" ? 2 : lvl, kind: lvl === "admin" ? "admin" : (lvl === 0 ? "public" : "session"), aiLevel: ai });
          check(["answered", "private"].includes(rr.status), `[지역권한 Lv${lvl}] ${c.year}:${c.question_id} ${ai} -> ${rr.status}`);
        }
      }
    }
    // 9) 결측 검사 — 없는 학교·미응답·동률·소표본을 0이나 없음으로 바꾸지 않는다
    {
      counts.missing_runs += 1;
      const q = `없는초 ${c.year}년 ${label} 알려줘`;
      const r = engine.ask({ question: q, level: 1, aiLevel: "smart" });
      check(r.status === "clarify" && r.value_label === undefined, `[결측 미식별] ${c.year}:${c.question_id} -> ${r.status}`);
    }
    // 10) 의도 충돌 — 지역 초등학교 + 문항 질문은 region_schools가 아니라 조사 집계로 해석
    {
      const q = `부산 초등학교들 ${label} 어때?`;
      const p = core.planSchoolQaQuestion(q, { todayYear: 2026 });
      counts.intent_conflict += 1;
      check(p.ok && p.plan.intent !== "region_schools" && p.plan.questionKey === key, `[의도충돌] ${c.year}:${c.question_id} ${q} -> ${JSON.stringify(p).slice(0, 200)}`);
    }
  }

  // 공통 결측·동률·소표본 검사(대표 문항 2025 Q46)
  const missing = engine.ask({ question: "해강초 2025년 토요일 방과후 근무 알려줘", level: 1 });
  assert.equal(missing.status, "answered");
  assert.equal(engine.ask({ question: "마루초 2025년 토요일 방과후 근무 알려줘", level: 1 }).status, "no_data");
  assert.equal(engine.ask({ question: "두리초 2025년 토요일 방과후 근무 알려줘", level: 1 }).status, "tie_hold");
  const small = engine.ask({ question: "강원도 강릉시 토요근무 비율은?", level: 1 });
  assert.equal(small.status, "private");
  assert.equal(small.result.schools, null);
  assert.equal(small.result.breakdown, null);
  assert.equal(small.result.numerator_schools, null);
  assert.equal(small.result.region_total_schools, null);
  assert.doesNotMatch(small.message, /\d/); // 소표본 비공개는 숫자로 규모를 흘리지 않는다
  assert.deepEqual(failures, [], `${failures.length}개 실패 (앞 10개): ${failures.slice(0, 10).join("\n")}`);
  // 생성된 총 검사 수(참고 수치는 결과에만 씀)
  assert.equal(counts.items, 73);
  assert.ok(counts.permission_runs >= 73 * 12);
  assert.ok(counts.option_queries >= 200);
});

test("Edge 배선: index.ts가 전수 카탈로그를 쓰고, 공개 미승인 연도는 숫자 없이 닫으며, 레벨·한도·API 계약은 그대로다", () => {
  const src = readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url), "utf8");
  // 전수 카탈로그를 기존 4개 키에 더해 쓴다
  assert.match(src, /FULL_QUESTION_CATALOG/);
  assert.match(src, /QUESTION_CATALOG\.push\(\.\.\.QUESTION_CATALOG_EXTRA\)/);
  assert.match(src, /matchRuleQuery\(question, \{ catalog, resolveAliases: true \}\)/);
  assert.match(src, /defaultYearForQuestion\(/);
  // 공개 미승인 상태 분기(일반 경로·개별 학교 경로)
  assert.match(src, /yearItem\.publicationStatus !== "approved_public"/);
  assert.match(src, /아직 공개 승인 전이라 답할 수 없습니다/);
  // 기존 레벨·한도·AI 수준 정책 불변
  assert.match(src, /DEFAULT_DAILY_LIMITS\.lv0/);
  assert.match(src, /DEFAULT_DAILY_LIMITS\.lv1/);
  assert.match(src, /DEFAULT_DAILY_LIMITS\.lv2/);
  assert.match(src, /DEFAULT_DAILY_LIMITS\.admin/);
  assert.doesNotMatch(src, /Lv\.3|LV3|lv3/i);
  // RPC에 레벨 파라미터를 넘기지 않는다(우회 경로 금지)
  assert.doesNotMatch(src, /qa_public_school_rows[\s\S]{0,220}p_level/);
  // core 사본 일치
  const coreCopy = readFileSync(new URL("../supabase/functions/beagu-school-qa-v1/core.mjs", import.meta.url), "utf8");
  const coreSource = readFileSync(new URL("../js/school-qa-core.mjs", import.meta.url), "utf8");
  assert.equal(coreCopy, coreSource);
});
