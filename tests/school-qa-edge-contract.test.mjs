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
const migration = readFileSync(
  new URL("../supabase/migrations/20261221000000_beagu_school_qa_v1.sql", import.meta.url),
  "utf8",
);

test("킬스위치 기본 OFF·관리자 fail-closed", () => {
  assert.match(src, /QA_ENABLED = Deno\.env\.get\("QA_ENABLED"\) === "true"/);
  assert.ok(src.indexOf("if (!QA_ENABLED)") < src.indexOf("authenticate(req)"));
  assert.match(src, /if \(!isAdmin\(user\)\)/);
});

test("규칙 질의는 한도를 차감하지 않는다 (규칙 매칭이 차감보다 먼저)", () => {
  const ruleAt = src.indexOf("const ruleIntent = matchByRules(question)");
  const consumeAt = src.indexOf("const usage = await consumeUsage(user.id)");
  assert.ok(ruleAt > 0 && consumeAt > ruleAt);
  // 차감은 규칙 실패 분기 안에만 있다
  assert.match(src.slice(ruleAt, consumeAt), /if \(ruleIntent\)/);
});

test("AI 자유 문장은 사용자에게 통과시키지 않는다", () => {
  assert.doesNotMatch(src, /clarifyQuestion/);
  assert.doesNotMatch(src, /clarify_question.*parsed|parsed.*clarify_question/);
  assert.match(src, /clarify_question:\s*\n?\s*"어떤 지역·연도/);
});

test("AI로 보내는 값은 질문·카탈로그·지역·연도뿐이다", () => {
  const prompt = src.slice(src.indexOf("buildInterpretationPrompt"), src.indexOf("function parseIntent"));
  for (const banned of ["user.id", "accountId", "token", "responses", "schoolName"]) {
    assert.ok(!prompt.includes(banned), banned);
  }
  assert.match(prompt, /question,\s*\n\s*catalog:/);
});

test("한도 초과 안내에 무료 웹 한계 문구와 검색·통계 링크가 있다", () => {
  assert.match(src, /무료 웹으로 운영되어/);
  assert.match(src, /href: "\/search\.html"/);
  assert.match(src, /href: "\/statistics\.html"/);
});

test("마이그레이션은 RLS·권한 회수를 포함하고 공개 뷰를 만들지 않는다", () => {
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /revoke all on table public\.qa_daily_usage from public, anon, authenticated/i);
  assert.doesNotMatch(migration, /^\s*create (or replace )?view/im);
});

test("화면은 비관리자 잠금이 기본 상태다", () => {
  assert.match(html, /관리자만 입장할 수 있습니다/);
});
