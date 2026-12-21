// Edge Function 정적 계약 테스트 (합성·로컬 전용, 네트워크 없음).
// Deno 실행 없이 소스 순서·금지 패턴으로 명세 경계를 고정한다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(
  new URL("../supabase/functions/beagu-school-qa-v1/index.ts", import.meta.url),
  "utf8",
);
const html = readFileSync(new URL("../school-qa.html", import.meta.url), "utf8");
const coreCopy = readFileSync(
  new URL("../supabase/functions/beagu-school-qa-v1/core.mjs", import.meta.url),
  "utf8",
);
const coreSource = readFileSync(new URL("../js/school-qa-core.mjs", import.meta.url), "utf8");
const migration = readFileSync(
  new URL("../supabase/migrations/20261221000000_beagu_school_qa_v1.sql", import.meta.url),
  "utf8",
);
const questionsMigration = readFileSync(
  new URL("../supabase/migrations/20261221020000_beagu_school_qa_questions_v1.sql", import.meta.url),
  "utf8",
);

test("킬스위치 기본 OFF·관리자 fail-closed", () => {
  assert.match(src, /QA_ENABLED = Deno\.env\.get\("QA_ENABLED"\) === "true"/);
  assert.ok(src.indexOf("if (!QA_ENABLED)") < src.indexOf("await verifyAdmin(req)"));
  assert.match(src, /const admin = await verifyAdmin\(req\)/);
});

test("규칙 질의는 한도를 차감하지 않는다 (규칙 매칭이 차감보다 먼저)", () => {
  const ruleAt = src.indexOf("const rule = matchRuleQuery(question");
  const consumeAt = src.indexOf("const usage = await consumeUsage(user.id)");
  assert.ok(ruleAt > 0 && consumeAt > ruleAt);
  // 차감은 규칙 실패 분기 안에만 있다
  assert.match(src.slice(ruleAt, consumeAt), /if \(rule\.ok\)/);
});

test("AI 자유 문장은 사용자에게 통과시키지 않는다", () => {
  assert.doesNotMatch(src, /clarifyQuestion/);
  assert.doesNotMatch(src, /clarify_question.*parsed|parsed.*clarify_question/);
  assert.match(src, /clarify_question: message \?\?/s);
  assert.match(src, /어떤 지역·연도의 어떤 항목이 궁금하신가요/);
});

test("AI로 보내는 값은 질문·카탈로그·지역·연도뿐이다", () => {
  const prompt = src.slice(src.indexOf("buildInterpretationPrompt"), src.indexOf("async function callWorkersAi"));
  for (const banned of ["user.id", "accountId", "token", "responses", "schoolName"]) {
    assert.ok(!prompt.includes(banned), banned);
  }
  assert.match(prompt, /question,\s*\n\s*catalog:/);
});

test("한도 초과 안내에 무료 웹 한계 문구와 검색·통계 링크가 있다", () => {
  // 안내 문구·링크는 core limitExceededNotice가 단일 출처다.
  assert.match(src, /limitExceededNotice\(\)/);
  assert.match(coreSource, /무료 웹으로 운영되어/);
  assert.match(coreSource, /search: "\/search\.html"/);
  assert.match(coreSource, /statistics: "\/statistics\.html"/);
});

test("마이그레이션은 RLS·권한 회수를 포함하고 공개 뷰를 만들지 않는다", () => {
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /revoke all on table public\.qa_daily_usage from public, anon, authenticated/i);
  assert.doesNotMatch(migration, /^\s*create (or replace )?view/im);
});

test("화면은 비관리자 잠금이 기본 상태다", () => {
  assert.match(html, /관리자만 입장할 수 있습니다/);
});

test("core 모듈이 Edge에 연결돼 있고 사본이 원본과 동일하다", () => {
  assert.equal(coreCopy, coreSource);
  assert.match(src, /from "\.\/core\.mjs"/);
  for (const fn of ["matchRuleQuery", "validateAiQuery", "aggregateSchools", "limitExceededNotice"]) {
    assert.ok(src.includes(fn + "("), fn);
  }
  // 집계는 학교 단위 행 RPC + core 계산 경로만 쓴다 (구 집계 RPC 제거).
  assert.match(src, /qa_public_school_rows/);
  assert.doesNotMatch(src, /qa_public_aggregate/);
  assert.match(migration, /qa_public_school_rows/);
});

test("문항 카탈로그 id가 실제 공개 카탈로그 Q id다 (자리표시자 없음)", () => {
  assert.doesNotMatch(src, /TODO_/);
  for (const id of ['"Q46"', '"Q04"', '"Q44"', '"Q11"', '"Q20"', '"Q38"', '"Q14"', '"Q07"', '"Q23"']) {
    assert.ok(src.includes("id: " + id), id);
  }
  assert.match(src, /public-statistics-question-catalog-v1\.json/);
});

test("관리자 판정은 기존 사이트 방식이다 (허용목록+MFA+활성 세션)", () => {
  assert.match(src, /beagu_admin_accounts/);
  assert.match(src, /\["owner", "admin"\]\.includes\(account\.role\)/);
  assert.match(src, /claims\["aal"\] !== "aal2"/);
  assert.match(src, /beagu_admin_active_mfa_session/);
  assert.doesNotMatch(src, /app_metadata|QA_ADMIN_USER_IDS/);
});

test("제공자 장애·집계 실패 시 한도를 환불한다", () => {
  assert.match(src, /qa_refund_daily_usage/);
  assert.match(migration, /create or replace function public\.qa_refund_daily_usage/);
  const downAt = src.indexOf('interpreted.kind === "provider_down"');
  assert.ok(downAt > 0 && src.indexOf("refundUsage(user.id)", downAt) > downAt);
  const aggAt = src.indexOf("if (!aggregate)");
  assert.ok(aggAt > 0 && src.indexOf("refundUsage(user.id)", aggAt) > aggAt);
});

test("분당 버스트 제한이 일일 차감보다 먼저 강제된다", () => {
  const burstAt = src.indexOf("const burst = await consumeBurst(user.id)");
  const ruleAt = src.indexOf("const rule = matchRuleQuery(question");
  assert.ok(burstAt > 0 && ruleAt > burstAt);
  assert.match(src, /status: "burst_limited"/);
  assert.match(migration, /create or replace function public\.qa_consume_burst/);
  assert.match(migration, /enable row level security/i);
});

test("집계 RPC는 기존 공개 승인 소스만 읽고 2026을 제외한다", () => {
  for (const table of [
    "beagu_school_question_aggregates_v2",
    "beagu_verified_school_question_distributions_v1",
    "beagu_school_question_modes_supplement_v1",
    "beagu_school_checkbox_choices_v1",
    "public.schools",
  ]) {
    assert.ok(migration.includes(table), table);
  }
  for (const status of [
    "OWNER_AUTHORIZED_CLOSED_CHOICE",
    "APPROVED_AGGREGATE_ONLY",
    "SOURCE_VERIFIED_UNIQUE_MODE",
    "SOURCE_VERIFIED_MULTI_SELECTION",
  ]) {
    assert.ok(migration.includes(status), status);
  }
  assert.match(migration, /p_year not in \(2023, 2024, 2025\)/);
  assert.match(migration, /null::integer/); // 동률 제외 건수 제공 불가
  assert.doesNotMatch(migration, /rounded_distribution/);
  assert.match(src, /tieExcludedCount: rows\[0\]\?\.tie_excluded_count \?\? null/);
  assert.match(src, /multi_selection/);
});

test("질문 수집 테이블은 service_role 전용이고 질문 원문의 개인정보 패턴만 가린다", () => {
  assert.match(questionsMigration, /create table if not exists public\.qa_questions/i);
  assert.match(questionsMigration, /enable row level security/i);
  assert.match(questionsMigration, /revoke all on table public\.qa_questions from public, anon, authenticated/i);
  assert.match(questionsMigration, /grant select, insert on table public\.qa_questions to service_role/i);
  assert.doesNotMatch(questionsMigration, /^\s*create (or replace )?view/im);
  assert.match(src, /function maskQuestionPii\(/);
  assert.match(src, /\[이메일\]/);
  assert.match(src, /\[전화번호\]/);
  assert.match(src, /\[주민등록번호\]/);
  assert.match(src, /rest\/v1\/qa_questions/);
  assert.match(src, /question_log_failed/);
});

test("질문 수집은 결과 상태별로 기록되고 계정 식별자를 남기지 않는다", () => {
  assert.match(src, /outcome: aggregate\.status/);
  for (const outcome of ["clarify", "limit_exceeded", "provider_unavailable", "aggregate_unavailable", "burst_limited"]) {
    assert.ok(src.includes(`outcome: "${outcome}"`), outcome);
  }
  assert.ok((src.match(/await recordQuestion\(/g) || []).length >= 6);
  const block = src.slice(src.indexOf("function maskQuestionPii"), src.indexOf("* 인증·관리자 확인"));
  for (const banned of ["user.id", "accountId", "token"]) {
    assert.ok(!block.includes(banned), banned);
  }
});

test("배구지수 자체 질문은 규칙 다음·AI 해석 전에 서비스 FAQ로 답하고 한도를 차감하지 않는다", () => {
  const ruleAt = src.indexOf("const rule = matchRuleQuery(question");
  const faqAt = src.indexOf("matchServiceFaq(question)");
  const aiAt = src.indexOf("interpretWithAi(question)");
  assert.ok(ruleAt > 0 && faqAt > ruleAt && aiAt > faqAt);
  assert.match(src, /status: "service_answer"/);
  assert.match(src, /outcome: "service_answer"/);
  const afterFaq = src.indexOf("if (rule.ok) {", faqAt);
  const seg = src.slice(faqAt, afterFaq);
  assert.ok(!seg.includes("consumeUsage("));
  assert.match(src, /url_label: serviceFaq\.item\.urlLabel/);
});
