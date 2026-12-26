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
const levelMigration = readFileSync(
  new URL("../supabase/migrations/20261221040000_beagu_school_qa_level_usage_v1.sql", import.meta.url),
  "utf8",
);
const historyMigration = readFileSync(
  new URL("../supabase/migrations/20261221050000_beagu_school_qa_history_v1.sql", import.meta.url),
  "utf8",
);

test("킬스위치 기본 OFF·인증 fail-closed", () => {
  assert.match(src, /QA_ENABLED = Deno\.env\.get\("QA_ENABLED"\) === "true"/);
  assert.ok(src.indexOf("if (!QA_ENABLED)") < src.indexOf("await resolveCaller(req)"));
  assert.match(src, /const resolved = await resolveCaller\(req\)/);
  // 공개 Lv.0은 별도 승인 환경변수(true) 때만 열린다. 기본은 닫힘.
  assert.match(src, /QA_ALLOW_PUBLIC_LV0 = Deno\.env\.get\("QA_ALLOW_PUBLIC_LV0"\) === "true"/);
});

test("규칙 질의는 한도를 차감하지 않는다 (규칙 매칭이 차감보다 먼저)", () => {
  const ruleAt = src.indexOf("const rule = matchRuleQuery(question");
  const consumeAt = src.indexOf("const usage = await consumeDailyUsage(caller, dailyLimit)");
  assert.ok(ruleAt > 0 && consumeAt > ruleAt);
  // 차감은 규칙 실패 분기 안에만 있다
  assert.match(src.slice(ruleAt, consumeAt), /if \(rule\.ok\)/);
});

test("AI 자유 문장은 안내(assistant_reply)에만 쓰고 통계값은 DB·core만 쓴다", () => {
  // 통계 답(result·value_label·message)은 core 계산값만 쓴다.
  assert.doesNotMatch(src, /clarifyQuestion/);
  assert.doesNotMatch(src, /clarify_question.*parsed|parsed.*clarify_question/);
  // 하드코딩된 되묻기 문구는 없어졌고, AI가 만든 안내 문장을 clarify_question·assistant_reply로 돌려준다.
  assert.doesNotMatch(src, /어떤 지역·연도의 어떤 항목이 궁금하신가요/);
  assert.match(src, /clarify_question: text,/);
  assert.match(src, /assistant_reply: text,/);
  assert.match(src, /clarify_options: clarify\.options,/);
  assert.match(src, /reply_source: clarify\.reply_source,/);
  // 안내 AI에는 숫자·순위를 지어내지 말라는 규칙을 고정한다.
  assert.match(src, /숫자·비율·순위·점수·통계값을 절대 지어내지 마라/);
  assert.match(src, /배구지수는 학교를 점수나 순위로 줄 세우는 서비스가 아니다/);
  assert.match(src, /2026년은 분야별 지수 8종\(.+?\)만 개인 참여코드 Lv\.1 이상에서 개별 학교 단위로 공개되어 있고, 2026년 문항별 결과는 아직 공개 전이라 문항별 결과·지역 통계는 답할 수 없다고 안내하라/);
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
  for (const fn of [
    "matchRuleQuery",
    "validateAiQuery",
    "aggregateSchools",
    "limitExceededNotice",
    "resolveAiLevel",
    "catalogForLevel",
    "projectAggregateForLevel",
  ]) {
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
  assert.ok(downAt > 0 && src.indexOf("refundDailyUsage(caller, dailyLimit)", downAt) > downAt);
  const aggAt = src.indexOf("if (!aggregate)");
  assert.ok(aggAt > 0 && src.indexOf("refundDailyUsage(caller, dailyLimit)", aggAt) > aggAt);
});

test("분당 버스트 제한이 일일 차감보다 먼저 강제된다", () => {
  const burstAt = src.indexOf("const burst = await consumeBurst(caller, BURST_LIMIT)");
  const ruleAt = src.indexOf("const rule = matchRuleQuery(question");
  assert.ok(burstAt > 0 && ruleAt > burstAt);
  assert.match(src, /status: "burst_limited"/);
  assert.match(migration, /create or replace function public\.qa_consume_burst/);
  assert.match(levelMigration, /create or replace function public\.qa_consume_subject_burst/);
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
  assert.match(src, /outcome: projected\.status/);
  for (const outcome of [
    "clarify",
    "limit_exceeded",
    "provider_unavailable",
    "aggregate_unavailable",
    "burst_limited",
    "level_required",
  ]) {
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
  const aiAt = src.indexOf("await interpretWithAi(question, catalog)");
  assert.ok(ruleAt > 0 && faqAt > ruleAt && aiAt > faqAt);
  assert.match(src, /status: "service_answer"/);
  assert.match(src, /outcome: "service_answer"/);
  const afterFaq = src.indexOf("if (rule.ok) {", faqAt);
  const seg = src.slice(faqAt, afterFaq);
  assert.ok(afterFaq > faqAt);
  assert.ok(!seg.includes("consumeDailyUsage("));
  assert.match(src, /url_label: serviceFaq\.item\.urlLabel/);
});

/* ------------------------------------------------------------------ *
 * 레벨별 차등 공개 · AI 수준 서버 강제 (docs/school-qa-level-policy-proposal.md)
 * ------------------------------------------------------------------ */

test("참여코드 세션은 X-Beagu-Session 해시를 beagu_level_sessions와 대조하고 Lv.2 자격을 재확인한다", () => {
  assert.match(src, /X-Beagu-Session/);
  assert.match(src, /\/\^\[a-f0-9\]\{64\}\$\//); // 토큰 형식 검사
  assert.match(src, /crypto\.subtle\.digest\("SHA-256"/);
  assert.match(src, /beagu_level_sessions\?select=access_level,expires_at,identity_visitor_id,identity_campaign/);
  assert.match(src, /token_sha256=eq\.\$\{digest\}&limit=1/);
  assert.match(src, /expiresAt <= Date\.now\(\)/);
  assert.match(src, /level !== 1 && level !== 2/);
  assert.match(src, /identity_campaign === "2026"/);
  assert.match(src, /beagu_has_earned_challenge_visitor/);
  // 토큰 해시의 해시(비가역 subject_key)만 한도 카운터 키로 쓴다
  assert.match(src, /sha256Hex\(`qa-subject-v1:\$\{session\.tokenSha256\}`\)/);
  assert.match(src, /subjectKey = await sha256Hex/);
});

test("관리자 Bearer 경로는 유지하고 공개 Lv.0은 승인 때만 연다", () => {
  assert.match(src, /const admin = await verifyAdmin\(req\)/);
  assert.match(src, /kind: "admin", level: 2, accountId: admin\.user\.id/);
  assert.match(src, /kind: "session", level: session\.level, accountId: null, subjectKey/);
  assert.match(src, /if \(QA_ALLOW_PUBLIC_LV0\) \{[\s\S]{0,200}kind: "public", level: 0/);
  assert.match(src, /status: 401, code: "auth_required"/);
  // 세션이 확인되지 않았으면 유효한 Lv.0 세션으로 강등하지 않는다
  assert.match(src, /if \(req\.headers\.has\("X-Beagu-Session"\)\) return await resolveParticipation\(req\);/);
  assert.ok(src.indexOf('return await resolveParticipation(req)') < src.indexOf('const admin = await verifyAdmin(req)'));
});

test("ai_level 은 전 레벨 개방: 403 level_required 게이트 없이 basic·smart·deep 모두 AI 해석 경로로 보낸다", () => {
  assert.match(src, /const resolvedAi = resolveAiLevel\(body\["ai_level"\], userLevel\)/);
  assert.match(src, /error: "invalid_ai_level"/);
  // 레벨 비교로 거절하는 분기(403 level_required)는 제거됐다
  assert.equal(src.includes("resolvedAi.reason"), false);
  assert.equal(src.includes("required_level: resolvedAi.required_level"), false);
  // basic 전용 규칙-only 분기 제거: 규칙·FAQ에 걸리지 않으면 어느 수준이든 AI 해석
  assert.equal(src.includes('if (aiLevel === "basic")'), false);
  assert.equal(src.includes("basic_clarify"), false);
  // 공개 Lv.0을 AI 경로에서 막던 심층 방어 분기도 제거(이제 일일 한도로 차등)
  assert.equal(src.includes('if (caller.kind === "public" || dailyLimit <= 0)'), false);
  // 순서: ai_level 검증 → 규칙 매칭 → (규칙 실패 시) 한도 차감 → AI 해석
  const resolvedAt = src.indexOf("const resolvedAi = resolveAiLevel");
  const ruleAt = src.indexOf("const rule = matchRuleQuery(question");
  const consumeAt = src.indexOf("const usage = await consumeDailyUsage(caller, dailyLimit)");
  const aiAt = src.indexOf("await interpretWithAi(question, catalog)");
  assert.ok(resolvedAt > 0 && ruleAt > resolvedAt);
  assert.ok(consumeAt > ruleAt && aiAt > consumeAt);
  assert.match(src, /const matchedBy: "rule" \| "ai" = rule\.ok \? "rule" : "ai"/);
  // 규칙 매칭이 차감 분기보다 먼저이고, 차감은 규칙 실패(else) 분기에만 있다
  const between = src.slice(ruleAt, consumeAt);
  assert.match(between, /if \(rule\.ok\) \{/);
  assert.match(between, /\} else \{/);
});

test("레벨 투영은 Edge에서만 하고 응답에 user_level을 싣는다", () => {
  assert.match(src, /projectAggregateForLevel\(aggregate, \{/);
  assert.match(src, /level: userLevel,/);
  assert.match(src, /const catalog = catalogForLevel\(QUESTION_CATALOG, userLevel\)/);
  assert.match(src, /user_level: userLevel,/);
  assert.match(src, /action === "session" \|\| action === "init"/);
  // Lv.0 시군구 질의는 RPC 호출 전에 시도 단위로 강등한다
  assert.match(src, /const demotedFromSigungu = userLevel < 1 && !!query\.sigungu/);
  assert.match(src, /const effectiveQuery: QaQuery = demotedFromSigungu \? \{ \.\.\.query, sigungu: null \} : query/);
  // SQL/RPC에는 레벨을 넘기지 않는다(우회 경로 금지)
  assert.doesNotMatch(src, /callRpc<[^>]*>\("qa_public_school_rows",[\s\S]{0,220}p_level/);
  assert.doesNotMatch(levelMigration, /p_level/);
});

test("일일 한도: 공개 Lv.0 5 · Lv.1 15 · Lv.2 40 · 관리자 100, 레벨별 카운터를 쓴다", () => {
  assert.match(src, /envDailyLimit\("QA_DAILY_LIMIT_LV0", DEFAULT_DAILY_LIMITS\.lv0\)/);
  assert.match(src, /envDailyLimit\("QA_DAILY_LIMIT_LV1", DEFAULT_DAILY_LIMITS\.lv1\)/);
  assert.match(src, /envDailyLimit\("QA_DAILY_LIMIT_LV2", DEFAULT_DAILY_LIMITS\.lv2\)/);
  assert.match(src, /envDailyLimit\("QA_DAILY_LIMIT_ADMIN", DEFAULT_DAILY_LIMITS\.admin\)/);
  assert.match(src, /if \(caller\.kind === "admin"\) return DAILY_LIMIT_ADMIN;/);
  assert.match(src, /if \(caller\.level >= 2\) return DAILY_LIMIT_LV2;/);
  assert.match(src, /if \(caller\.level >= 1\) return DAILY_LIMIT_LV1;/);
  assert.match(src, /return DAILY_LIMIT_LV0;/);
  // 기본값 단일 출처는 core DEFAULT_DAILY_LIMITS
  assert.match(coreSource, /lv0: 5,/);
  assert.match(coreSource, /lv1: 15,/);
  assert.match(coreSource, /lv2: 40,/);
  assert.match(coreSource, /admin: 100,/);
  // 카운터 키: 관리자는 accountId, 세션·공개는 subject_key
  assert.match(src, /if \(caller\.accountId\) \{\s*\n\s*const rows = await callRpc<UsageRow\[]>\("qa_get_daily_usage"/);
  assert.match(src, /if \(caller\.subjectKey\) \{\s*\n\s*const rows = await callRpc<UsageRow\[]>\("qa_get_subject_daily_usage"/);
  for (const fn of [
    "qa_get_subject_daily_usage",
    "qa_consume_subject_daily_usage",
    "qa_refund_subject_daily_usage",
    "qa_consume_subject_burst",
  ]) {
    assert.ok(src.includes(fn), fn);
    assert.ok(levelMigration.includes(fn), fn);
  }
  assert.match(levelMigration, /enable row level security/i);
  assert.match(levelMigration, /revoke all on table public\.qa_subject_daily_usage from public, anon, authenticated/i);
  assert.match(levelMigration, /grant select, insert, update on table public\.qa_subject_daily_usage to service_role/i);
  assert.match(levelMigration, /grant select, insert, update, delete on table public\.qa_subject_burst_usage to service_role/i);
  assert.match(levelMigration, /subject_key ~ '\^\[a-f0-9\]\{64\}\$'/);
  assert.match(levelMigration, /create or replace function public\.qa_consume_subject_daily_usage/);
  assert.match(levelMigration, /create or replace function public\.qa_get_subject_daily_usage/);
  assert.match(levelMigration, /create or replace function public\.qa_refund_subject_daily_usage/);
  assert.doesNotMatch(levelMigration, /^\s*create (or replace )?view/im);
});

test("공개 Lv.0도 IP 기반 비가역 subject_key로 일일 한도·버스트를 센다", () => {
  assert.match(src, /req\.headers\.get\("cf-connecting-ip"\)/);
  assert.match(src, /req\.headers\.get\("x-forwarded-for"\)\?\.split\(","\)\[0\]/);
  assert.match(src, /async function publicSubjectKey\(req: Request\): Promise<string>/);
  assert.match(src, /sha256Hex\(`\$\{SUPABASE_SERVICE_ROLE_KEY\}:qa-public-v1:\$\{ip\}`\)/);
  assert.match(src, /const subjectKey = await publicSubjectKey\(req\);/);
  assert.match(src, /kind: "public", level: 0, accountId: null, subjectKey/);
  // 공개 Lv.0도 규칙 질의가 아니면 한도(5회)를 차감하고 버스트 제한을 받는다
  assert.match(src, /const usage = await consumeDailyUsage\(caller, dailyLimit\);/);
  assert.match(src, /if \(dailyLimit > 0\) \{\s*\n\s*const burst = await consumeBurst\(caller, BURST_LIMIT\)/);
});

test("qa_public_school_rows는 시 아래 구 주소를 세 번째 토큰으로도 찾는다", () => {
  assert.match(levelMigration, /create or replace function public\.qa_public_school_rows/);
  assert.match(levelMigration, /split_part\(s\.address, ' ', 2\) = btrim\(p_sigungu\)/);
  assert.match(levelMigration, /btrim\(p_sigungu\) ~ '\^\[가-힣\]\{1,4\}구\$'/);
  assert.match(levelMigration, /split_part\(s\.address, ' ', 3\) = btrim\(p_sigungu\)/);
  assert.match(levelMigration, /p_year not in \(2023, 2024, 2025\)/);
  assert.match(levelMigration, /null::integer/);
});

test("CORS는 apikey와 X-Beagu-Session 헤더를 허용한다", () => {
  assert.match(
    src,
    /"Access-Control-Allow-Headers": "authorization, content-type, apikey, x-beagu-session"/,
  );
});

/* ------------------------------------------------------------------ *
 * 개별 학교 질문 — school_item(설문 문항, Lv.1+) · school_info(공개 기본정보, 전 레벨)
 * ------------------------------------------------------------------ */

test("개별 학교 질문은 규칙 질의로 처리되고 연도·문항 확정 전에 분기된다", () => {
  assert.match(src, /if \(query\.intent === "school_item" \|\| query\.intent === "school_info"\) \{/);
  const routeAt = src.indexOf('if (query.intent === "school_item" || query.intent === "school_info")');
  const ruleAt = src.indexOf("const rule = matchRuleQuery(question");
  const yearAt = src.indexOf("// 6) 연도·문항 확정");
  assert.ok(ruleAt > 0 && routeAt > ruleAt && yearAt > routeAt);
  // 각 의도는 answerSchoolQuery 하나로 모이고, 그 안에서 레벨·연도·학교 조회를 가른다
  assert.match(src, /return await answerSchoolQuery\(\{/);
  assert.match(src, /const isItem = query\.intent === "school_item";/);
  // 선언된 school_item·school_info는 core의 SCHOOL_INTENTS와 같다
  assert.match(coreSource, /export const SCHOOL_INTENTS = Object\.freeze\(\["school_item", "school_info"\]\)/);
});

test("school_item은 Lv.1 미만을 학교 조회 전에 닫고(200 level_locked) 아무것도 흘리지 않는다", () => {
  const gateAt = src.indexOf("if (isItem && userLevel < 1)");
  const lookupAt = src.indexOf("await findSchools(query.schoolQuery");
  assert.ok(gateAt > 0 && lookupAt > gateAt);
  // 게이트 구간에는 학교 명부 조회·집계 RPC가 없다 (존재·자료 유무 비공개)
  const gateBlock = src.slice(gateAt, lookupAt);
  assert.ok(!gateBlock.includes("findSchools") && !gateBlock.includes("qa_public_school_rows"));
  assert.match(gateBlock, /status: "level_locked"/);
  assert.match(gateBlock, /required_level: 1/);
  assert.match(gateBlock, /outcome: "level_locked"/);
  assert.match(gateBlock, /return jsonResponse\(200, \{/);
  assert.match(
    src,
    /SCHOOL_ITEM_LEVEL_MESSAGE =\s*"개별 학교의 상세 조사 결과는 Lv\.1\(참여코드 인증\) 이상 회원만 볼 수 있습니다\."/,
  );
});

test("학교 조회는 public.schools 공개 기본 컬럼만 읽고 운영·초등학교만 찾는다", () => {
  assert.match(coreSource, /export const SCHOOL_PUBLIC_COLUMNS =\s*"school_id,school_name,sido_standard,support_office,education_office,address,establishment"/);
  assert.match(coreSource, /export const SCHOOL_LOOKUP_FILTERS = Object\.freeze\(\{ status: "운영", schoolKind: "초등학교" \}\)/);
  const fnAt = src.indexOf("async function findSchools(");
  assert.ok(fnAt > 0);
  const block = src.slice(fnAt, src.indexOf("type UsageFields"));
  assert.match(block, /params\.set\("select", SCHOOL_PUBLIC_COLUMNS\)/);
  assert.match(block, /params\.set\("status", `eq\.\$\{SCHOOL_LOOKUP_FILTERS\.status\}`\)/);
  assert.match(block, /params\.set\("school_kind", `eq\.\$\{SCHOOL_LOOKUP_FILTERS\.schoolKind\}`\)/);
  assert.match(block, /params\.set\("school_name", `ilike\.\*\$\{schoolQuery\}\*`\)/);
  assert.match(block, /sidoStandardFromName\(sidoName\)/);
  assert.match(block, /params\.set\("sido_standard", `eq\.\$\{sidoStandard\}`\)/);
  assert.match(block, /params\.set\("address", `ilike\.\*\$\{sigungu\}\*`\)/);
  assert.match(block, /params\.set\("order", "sido_standard\.asc,school_name\.asc,support_office\.asc,address\.asc"\)/);
  assert.match(block, /params\.set\("limit", String\(SCHOOL_LOOKUP_ROW_LIMIT\)\)/);
  assert.match(block, /return \{ kind: "multiple", schools: sorted\.slice\(0, MAX_CLARIFY_SCHOOLS\) \};/);
  // 전국 동명 학교(예: 「남산초」 전국 14곳)를 정렬한 뒤 최대 10곳만 되묻는다
  assert.match(src, /const MAX_CLARIFY_SCHOOLS = 10;/);
  assert.match(src, /const SCHOOL_LOOKUP_ROW_LIMIT = 30;/);
  assert.match(block, /serviceGetChecked<SchoolPublicRow\[]>\(`schools\?\$\{params\.toString\(\)\}`\)/);
  assert.match(block, /if \(!isValidSchoolQuery\(schoolQuery\)\) return \{ kind: "none" \};/);
  // 공개 기본정보 외의 컬럼(응답·개인정보)은 select에 넣지 않는다
  for (const banned of ["responses", "password", "token", "email"]) {
    assert.ok(!coreSource.slice(coreSource.indexOf("SCHOOL_PUBLIC_COLUMNS"), coreSource.indexOf("SCHOOL_LOOKUP_FILTERS")).includes(banned), banned);
  }
});

test("school_item은 그 학교 행의 공개 승인 대표값만 읽고 없으면 없다고 말한다", () => {
  assert.match(src, /qa_public_school_rows/);
  const hAt = src.indexOf("async function answerSchoolQuery(");
  const block = src.slice(hAt);
  assert.match(block, /p_year: year,/);
  assert.match(block, /p_sido: school\.sido_standard,/);
  assert.match(block, /p_sigungu: null,/);
  assert.match(block, /p_item_id: yearItem\.id,/);
  // RPC에는 레벨을 넘기지 않는다(우회 경로 방지)
  assert.doesNotMatch(block, /qa_public_school_rows[\s\S]{0,220}p_level/);
  // 지역 집계가 아니라 그 학교 행만 꺼낸다
  assert.match(block, /rows\.find\(\(r\) => r && r\.school_id === school\.school_id\)/);
  assert.match(block, /valueLabel = responses\.length > 0 \? responses\.join\(", "\) : null/);
  assert.match(block, /status: "answered",\s*\n\s*intent: "school_item",/);
  assert.match(block, /문항은 아직 공개 승인된 대표값이 없습니다\./);
  assert.match(block, /공개 승인 대표값은 「\$\{valueLabel\}」입니다\./);
  assert.match(block, /item_label: yearItem\.label,/);
  assert.match(block, /item_id: yearItem\.id,/);
  // 집계 RPC 실패 시 503 + (AI 차감이 있었다면) 환불
  assert.match(block, /outcome: "aggregate_unavailable"/);
  assert.match(block, /refundDailyUsage\(input\.caller, input\.dailyLimit\)/);
});

test("school_info는 전 레벨에 공개 기본정보를 바로 답하고 학교 상세 링크를 준다", () => {
  assert.match(src, /function schoolReportUrl\(schoolId: string\): string \{\s*\n\s*return "school-report\.html\?school_id=" \+ encodeURIComponent\(schoolId\);/);
  const hAt = src.indexOf("async function answerSchoolQuery(");
  const block = src.slice(hAt);
  const infoAt = block.indexOf("if (!isItem) {");
  const rpcAt = block.indexOf('callRpc<Array<{ school_id: string; responses: string[] | null }>>(');
  assert.ok(infoAt > 0 && rpcAt > infoAt);
  const infoBlock = block.slice(infoAt, rpcAt);
  assert.match(infoBlock, /status: "answered",\s*\n\s*intent: "school_info",/);
  for (const field of ["school_id: school.school_id", "school_name: school.school_name", "region: school.sido_standard", "support_office: school.support_office ?? null", "education_office: school.education_office ?? null", "address: school.address ?? null", "establishment: school.establishment ?? null", "school_url: schoolReportUrl(school.school_id)"]) {
    assert.ok(infoBlock.includes(field), field);
  }
  // 레벨 게이트는 school_item에만 걸려 있다
  assert.match(block.slice(0, block.indexOf("let year")), /if \(isItem && userLevel < 1\)/);
  assert.ok(!infoBlock.includes("userLevel < 1"));
  // 로그에는 문항·선택지가 없다
  assert.match(infoBlock, /outcome: "answered"/);
});

test("학교 이름을 못 찾거나 여럿이면 clarify로 되묻고, 지역명이 담긴 선택지를 준다", () => {
  const hAt = src.indexOf("async function answerSchoolQuery(");
  const block = src.slice(hAt);
  assert.match(block, /해당 이름의 초등학교를 찾지 못했습니다\. 학교 전체 이름을 확인해 주세요\./);
  // 동명 학교 되묻기 문구·선택지는 공용 헬퍼가 만든다(시도가 좁혀지면 지역을 앞에 둔다).
  assert.match(block, /const \{ message, options \} = multipleSchoolClarify\(lookup\.schools, query\.sido\);/);
  assert.match(block, /schoolClarify\(input, message, options\)/);
  const clarifyFn = src.slice(src.indexOf("function schoolClarify("), src.indexOf("async function answerSchoolQuery("));
  assert.match(clarifyFn, /status: "clarify",\s*\n\s*message,\s*\n\s*clarify_question: message,/);
  const helperFn = src.slice(src.indexOf("function multipleSchoolClarify("), src.indexOf("async function findSchools("));
  assert.match(helperFn, /같은 이름의 학교가 여러 곳입니다\. 지역명을 함께 적어 다시 물어봐 주세요: \$\{list\}/);
  assert.match(helperFn, /buildSchoolClarifyOptions\(schools\)/);
  assert.match(src, /sigunguFromAddress\(s\.address\)/);
  // 선택지가 서로 같아지면 지원청·주소·코드를 덧붙인다
  assert.match(src, /function buildSchoolClarifyOptions\(schools: SchoolPublicRow\[\]\): string\[\]/);
  assert.match(block, /outcome: "clarify"/);
  assert.match(block, /outcome: "school_lookup_unavailable"/);
});

test("AI 해석 프롬프트와 화이트리스트가 schoolQuery·school_item·school_info를 안다", () => {
  assert.match(src, /"intent":"list"\|"ratio"\|"school_item"\|"school_info"/);
  assert.match(src, /schoolQuery/);
  assert.match(coreSource, /if \(SCHOOL_INTENTS\.includes\(intent\)\) \{/);
  assert.match(coreSource, /if \(!isValidSchoolQuery\(schoolQuery\)\) return clarify\("school_query_invalid"\);/);
  assert.match(coreSource, /const AI_ALLOWED_KEYS = new Set\(\["intent", "sido", "sigungu", "questionKey", "year", "value", "schoolQuery"\]\);/);
  assert.match(src, /query: validated\.query as QaAnyQuery/);
  // AI 입력에는 여전히 질문·카탈로그·지역·연도만 보낸다
  const prompt = src.slice(src.indexOf("buildInterpretationPrompt"), src.indexOf("async function callWorkersAi"));
  for (const banned of ["user.id", "accountId", "token", "responses", "schoolName"]) {
    assert.ok(!prompt.includes(banned), banned);
  }
});

/* ------------------------------------------------------------------ *
 * AI 제공자 진단 — 실패 상태·이유 코드와 gemini-2.5-flash thinking 설정
 * ------------------------------------------------------------------ */

test("AI 제공자 실패는 상태·이유 코드로 남기고 관리자 진단에만 싣는다", () => {
  // 제공자 응답 실패를 삼키지 않고 HTTP 상태와 Google 오류 이유를 짧은 코드로 만든다
  assert.match(src, /function providerFailureCode\(provider: string, res: Response\): Promise<string>/);
  assert.match(src, /const code = `http_\$\{res\.status\}\$\{reason \? ":" \+ reason : ""\}`;/);
  assert.match(src, /console\.error\(JSON\.stringify\(\{ fn: "beagu-school-qa-v1", provider, code \}\)\)/);
  // 진단 코드·로그에는 키·질문 원문을 넣지 않는다
  const diagBlock = src.slice(
    src.indexOf("async function providerFailureCode"),
    src.indexOf("function buildInterpretationPrompt"),
  );
  for (const banned of ["apiKey", "x-goog-api-key", "question"]) {
    assert.ok(!diagBlock.includes(banned), banned);
  }
  // Gemini 4 Hydrogen(Edge v33)은 JSON·텍스트 두 모드 모두 thinkingLevel HIGH를 요청한다.
  // thinkingBudget·MINIMAL은 Hydrogen이 400으로 거절하므로 보내지 않는다.
  assert.match(src, /responseMimeType: "application\/json",/);
  assert.equal((src.match(/thinkingConfig: \{ thinkingLevel: "HIGH" \},/g) ?? []).length, 2);
  assert.doesNotMatch(src, /thinkingBudget:/);
  assert.doesNotMatch(src, /thinkingLevel: "MINIMAL"/);
  // temperature·topP·topK도 보내지 않는다(Hydrogen 400).
  const geminiBlock = src.slice(src.indexOf("async function callGemini("), src.indexOf("const AI_PROVIDERS: Record<"));
  assert.doesNotMatch(geminiBlock, /temperature:/);
  assert.doesNotMatch(geminiBlock, /topP:/);
  assert.doesNotMatch(geminiBlock, /topK:/);
  // thought 파트가 앞에 와도 최종 답변 파트만 읽는다
  assert.match(src, /p\.thought !== true/);
  // 응답 실패와 시간 초과·네트워크 오류를 구분한다
  assert.match(src, /name === "TimeoutError" \|\| name === "AbortError" \? "timeout" : "network_error"/);
  // 제공자 전멸 시 실패 코드를 모아 관리자에게만 돌려준다
  assert.match(src, /return sawResponse \? \{ kind: "clarify", rejections, outputs \} : \{ kind: "provider_down", failures \}/);
  assert.match(src, /if \(result\.code !== "not_configured"\) failures\.push\(`\$\{name\}:\$\{result\.code\}`\)/);
  assert.match(src, /caller\.kind === "admin" && interpreted\.failures\.length > 0/);
  assert.match(src, /ai_provider_error: interpreted\.failures/);
  // AI 검증 거절도 관리자 미리보기에만 사유·출력 요약을 보여 준다
  assert.match(src, /rejections\.push\(`\$\{name\}:\$\{String\(validated\.reason \?\? "rejected"\)\}`\)/);
  assert.match(src, /caller\.kind === "admin" && interpreted\.rejections\.length > 0/);
  assert.match(src, /return await naturalClarifyResponse\(\{/);
  assert.match(src, /adminDiag,\s*\n\s*isAdmin: caller\.kind === "admin",/);
  assert.match(src, /clarify_question: text,/);
});

test("AI 해석 프롬프트는 지역 집계와 개별 학교 질문을 가르고 상대 연도를 계산한다", () => {
  const prompt = src.slice(
    src.indexOf("function buildInterpretationPrompt"),
    src.indexOf("async function callWorkersAi"),
  );
  // 학교 이름이 없는 지역 집계 질문은 ratio/list로 두고 school_item·school_info를 쓰지 않는다
  assert.match(prompt, /지역 전체의 비율·목록·분포를 묻는 질문/);
  assert.match(prompt, /학교 이름이 없으면 school_item·school_info를 쓰지 마라/);
  assert.match(prompt, /school_item·school_info에서는 schoolQuery를 비워 두지 마라/);
  // 「작년」은 한국시간 오늘 날짜 기준으로 계산한다
  assert.match(prompt, /Intl\.DateTimeFormat\("en-CA", \{ timeZone: "Asia\/Seoul" \}\)/);
  assert.match(prompt, /const lastYear = thisYear - 1;/);
  assert.match(prompt, /「작년」은 \$\{lastYear\}년/);
  assert.match(prompt, /「올해」를 가리키거나 연도 언급이 없으면 year는 null로 둔다/);
});

/* ------------------------------------------------------------------ *
 * 로그인 회원 대화 기록 — qa_chat_threads · qa_chat_messages
 * ------------------------------------------------------------------ */

test("대화 기록 마이그레이션: 스레드·메시지 테이블, 인덱스, RLS, service_role 전용 권한", () => {
  assert.match(historyMigration, /create table if not exists public\.qa_chat_threads/i);
  assert.match(historyMigration, /id\s+uuid\s+primary key default gen_random_uuid\(\)/i);
  assert.match(historyMigration, /user_id\s+uuid\s+not null/i);
  assert.match(historyMigration, /title\s+text\s+not null/i);
  assert.match(historyMigration, /create table if not exists public\.qa_chat_messages/i);
  assert.match(historyMigration, /id\s+bigint\s+generated always as identity primary key/i);
  assert.match(historyMigration, /thread_id\s+uuid\s+not null references public\.qa_chat_threads\(id\) on delete cascade/i);
  assert.match(historyMigration, /role\s+text\s+not null check \(role in \('user', 'assistant'\)\)/i);
  assert.match(historyMigration, /content\s+text\s+not null/i);
  assert.match(historyMigration, /payload\s+jsonb/i);
  assert.match(historyMigration, /ai_level\s+text/i);
  assert.match(historyMigration, /on public\.qa_chat_threads \(user_id, updated_at desc\)/i);
  assert.match(historyMigration, /on public\.qa_chat_messages \(thread_id, id asc\)/i);
  assert.match(historyMigration, /alter table public\.qa_chat_threads enable row level security/i);
  assert.match(historyMigration, /alter table public\.qa_chat_messages enable row level security/i);
  assert.match(historyMigration, /revoke all on table public\.qa_chat_threads from public, anon, authenticated/i);
  assert.match(historyMigration, /revoke all on table public\.qa_chat_messages from public, anon, authenticated/i);
  assert.match(historyMigration, /grant select, insert, delete on table public\.qa_chat_threads, public\.qa_chat_messages to service_role/i);
  assert.match(historyMigration, /grant update on table public\.qa_chat_threads to service_role/i);
  assert.match(historyMigration, /grant usage, select on sequence public\.qa_chat_messages_id_seq to service_role/i);
  assert.doesNotMatch(historyMigration, /^\s*create (or replace )?view/im);
  // anon/authenticated에 열어 주는 정책은 없다
  assert.doesNotMatch(historyMigration, /to anon|to authenticated/i);
});

test("로그인 종류와 대화 열람 권한은 인증 서버가 결정한다", () => {
  assert.match(src, /"beagu_participation_auth_v2"/);
  assert.match(src, /p_action: "verify", p_token_hash: tokenHash/);
  assert.match(src, /proof.authKind === "personal"/);
  assert.match(src, /proof.authKind === "shared"/);
  assert.match(src, /kind: "shared", owner: null/);
  assert.match(src, /const authUser = caller.history.owner/);
  assert.match(src, /history_allowed: caller.history.owner !== null/);
  assert.match(src, /if \(caller.history.kind !== "personal" && caller.history.kind !== "admin" &&/);
  assert.equal((src.match(/await recordQuestion\((?:input\.)?caller, /g)||[]).length,
    (src.match(/await recordQuestion\(/g)||[]).length);
  assert.doesNotMatch(src, /body\["(?:memberId|authKind|user_id|history_allowed|history_kind)"\]/);
});

test("대화 기록 actions는 authUser가 필요하고 401 auth_required로 닫힌다", () => {
  for (const action of ["list_threads", "get_thread", "delete_thread"]) {
    assert.ok(src.includes(`action === "${action}"`), action);
  }
  assert.match(
    src,
    /if \(!authUser\) \{\s*\n\s*logEvent\("auth_required"\);\s*\n\s*return jsonResponse\(401, \{ status: "auth_required", message: "이전 대화는 개인참여코드로 인증한 뒤 볼 수 있어요\." \}\);/,
  );
  assert.match(src, /return await handleChatHistoryAction\(action, body, authUser\)/);
  // 목록: 최신 30개, updated_at desc, user_id로 좁힘
  assert.match(
    src,
    /qa_chat_threads\?select=id,title,created_at,updated_at&user_id=eq\.\$\{userId\}` \+\s*\n\s*`&order=updated_at\.desc&limit=\$\{CHAT_THREAD_LIST_LIMIT\}/,
  );
  assert.match(src, /const CHAT_THREAD_LIST_LIMIT = 30;/);
  // 조회: id + user_id 소유 확인, 메시지 id asc
  assert.match(
    src,
    /qa_chat_threads\?select=id,title,created_at,updated_at&id=eq\.\$\{threadId\}` \+\s*\n\s*`&user_id=eq\.\$\{userId\}&limit=1/,
  );
  assert.match(
    src,
    /qa_chat_messages\?select=id,role,content,payload,ai_level,created_at&thread_id=eq\.\$\{threadId\}` \+\s*\n\s*`&user_id=eq\.\$\{userId\}&order=id\.asc&limit=\$\{CHAT_THREAD_MESSAGES_LIMIT\}/,
  );
  assert.match(
    src,
    /return jsonResponse\(200, \{\s*\n\s*status: "ok",\s*\n\s*thread: row,\s*\n\s*messages: Array\.isArray\(messages\.data\) \? messages\.data : \[\],\s*\n\s*\}\);/,
  );
  // 삭제: user_id로 좁혀 지우고 { status: "ok" }
  assert.match(
    src,
    /qa_chat_threads\?id=eq\.\$\{threadId\}&user_id=eq\.\$\{userId\}`,\s*\n\s*\{ method: "DELETE", prefer: "return=representation" \}/,
  );
  assert.match(src, /logEvent\("chat_thread_deleted"\);\s*\n\s*return jsonResponse\(200, \{ status: "ok" \}\);/);
});

test("ask는 단일 로그인 회원이 저장을 명시하면 스레드에 질문·응답(content+payload)을 저장하고 thread_id를 싣는다", () => {
  assert.match(src, /if \(!authUser \|\| body\["save_history"\] !== true\) return response;/);
  assert.match(src, /const threadId = await saveChatExchange\(authUser, body\["thread_id"\], question, content, payload, aiLevel\);/);
  assert.match(src, /if \(threadId\) payload\["thread_id"\] = threadId;/);
  // 저장 실패는 답변을 막지 않는다(실패 코드만 로그)
  assert.match(src, /logEvent\("chat_history_failed"\)/);
  assert.match(src, /logEvent\("chat_history_touch_failed"\)/);
  // 새 스레드 제목 = 질문 정리 후 48자까지
  assert.match(src, /const CHAT_TITLE_MAX_LENGTH = 48;/);
  assert.match(src, /Array\.from\(normalized\)\.slice\(0, CHAT_TITLE_MAX_LENGTH\)\.join\(""\)/);
  // thread_id를 지정한 경우 본인 소유일 때만 이어 쓴다
  assert.match(src, /qa_chat_threads\?select=id&id=eq\.\$\{threadId\}&user_id=eq\.\$\{userId\}&limit=1/);
  // 사용자 질문 + 도우미 응답 두 행을 한 번에 저장(payload JSON 포함)
  assert.match(src, /role: "user", content: question, payload: null, ai_level: aiLevel/);
  assert.match(src, /role: "assistant", content, payload, ai_level: aiLevel/);
  // 이어 쓰면 updated_at을 갱신한다
  assert.match(src, /method: "PATCH", prefer: "return=minimal", body: \{ updated_at: new Date\(\)\.toISOString\(\) \}/);
});

/* ------------------------------------------------------------------ *
 * 지역 초등학교 명부(region_schools) · 자연어 안내(assistant_reply) · clarify 한도 환불
 * ------------------------------------------------------------------ */

test("region_schools: 공개 명부에서 운영 초등학교 수와 예시 15곳, 링크를 전 레벨에 답한다", () => {
  assert.match(coreSource, /export const REGION_SCHOOLS_INTENT = "region_schools";/);
  assert.match(coreSource, /export const REGION_SCHOOL_KEYWORDS = Object\.freeze\(\[/);
  assert.match(coreSource, /export const REGION_SCHOOL_TOPIC_WORDS = Object\.freeze\(\[/);
  assert.match(coreSource, /const wantsSchoolList = REGION_SCHOOL_KEYWORDS\.some/);
  assert.match(coreSource, /const hasTopicWord = REGION_SCHOOL_TOPIC_WORDS\.some/);
  assert.match(coreSource, /if \(wantsSchoolList && !hasTopicWord\) \{/);
  assert.match(src, /const REGION_SCHOOLS_SAMPLE_LIMIT = 15;/);
  assert.match(src, /params\.set\("status", `eq\.\$\{SCHOOL_LOOKUP_FILTERS\.status\}`\);/);
  assert.match(src, /params\.set\("school_kind", `eq\.\$\{SCHOOL_LOOKUP_FILTERS\.schoolKind\}`\);/);
  assert.match(src, /if \(sidoStandard\) params\.set\("sido_standard", `eq\.\$\{sidoStandard\}`\);/);
  assert.match(src, /if \(query\.sigungu\) params\.set\("address", `ilike\.\*?\$\{query\.sigungu\}\*?`\);/);
  assert.match(src, /"Prefer": "count=exact"/);
  assert.match(src, /const links = \{ school_report: "school-report\.html", home: "\/" \};/);
  assert.match(src, /total_schools: found\.total,/);
  assert.match(src, /sample_schools: sample\.map\(\(s\) => \(\{/);
  assert.match(src, /if \(query\.intent === "region_schools"\) \{\s*\n\s*return await answerRegionSchools\(\{/);
  // 전 레벨 공개: region_schools 경로에는 레벨 게이트가 없다
  const hAt = src.indexOf("async function answerRegionSchools(");
  const block = src.slice(hAt, src.indexOf("로그인 회원 대화 기록"));
  assert.ok(block.length > 0);
  assert.ok(!block.includes("userLevel < 1"));
  assert.ok(!block.includes("level_locked"));
  // 지역 명부의 개인정보 관련 실명 검사는 아래 비공개 검수 경로에서 별도로 실행한다.
});

// 공개 저장소에는 비공개 검수 대상의 원문이나 복원 가능한 식별값을 보관하지 않는다.
// 검수 환경에서만 별도 목록을 주입하며 실패 메시지에도 원문을 출력하지 않는다.
function includesRestrictedExample(source, labels) {
  const compact = (value) => value.normalize("NFC").replace(/\s+/gu, "");
  const decoded = source.replace(/\\u(?:\{([0-9a-fA-F]{1,6})\}|([0-9a-fA-F]{4}))/g,
    (match, braced, fixed) => {
      const cp = Number.parseInt(braced ?? fixed, 16);
      return cp <= 0x10ffff ? String.fromCodePoint(cp) : match;
    });
  const needles = labels.map(compact);
  if ([source, decoded].some((value) => needles.some((needle) => compact(value).includes(needle)))) return true;
  for (const match of source.matchAll(/\[(\d{1,7}(?:\s*,\s*\d{1,7}){1,99})\]/g)) {
    const codes = match[1].split(",").map(Number);
    if (codes.every((cp) => cp <= 0x10ffff)) {
      const value = compact(String.fromCodePoint(...codes));
      if (needles.some((needle) => value.includes(needle))) return true;
    }
  }
  return false;
}

test("예시 차단 검사는 합성 표식의 원문·이스케이프·숫자 배열을 감지한다", () => {
  const marker = "가상검수표식";
  const escaped = Array.from(marker, (c) => "\\u{" + c.codePointAt(0).toString(16) + "}").join("");
  const encoded = JSON.stringify(Array.from(marker, (c) => c.codePointAt(0)));
  assert.equal(includesRestrictedExample("가상 검수 표식", [marker]), true);
  assert.equal(includesRestrictedExample(escaped, [marker]), true);
  assert.equal(includesRestrictedExample(encoded, [marker]), true);
  assert.equal(includesRestrictedExample("일반적인 지역 명부 예시", [marker]), false);
});

test("비공개 검수 대상이 공개 서비스 소스와 테스트에 남지 않는다", {
  skip: !process.env.BEAGU_PRIVATE_EXAMPLE_DENYLIST_JSON,
}, () => {
  let labels;
  try { labels = JSON.parse(process.env.BEAGU_PRIVATE_EXAMPLE_DENYLIST_JSON); }
  catch { assert.fail("비공개 검수 목록의 JSON 형식을 확인하세요."); }
  assert.ok(Array.isArray(labels) && labels.length > 0 &&
    labels.every((s) => typeof s === "string" && s.trim().length >= 2),
    "비공개 검수 목록은 비어 있지 않은 문자열 배열이어야 합니다.");
  for (const source of [src, coreCopy, coreSource, html,
    readFileSync(new URL("./school-mbti-staging.mjs", import.meta.url), "utf8"),
    readFileSync(new URL(import.meta.url), "utf8")]) {
    assert.equal(includesRestrictedExample(source, labels), false, "금지된 예시 식별값이 공개 파일에 남아 있습니다.");
  }
});

test("region_schools는 AI 해석 화이트리스트와 프롬프트에도 있다", () => {
  assert.match(coreSource, /if \(intent === REGION_SCHOOLS_INTENT\) \{/);
  assert.match(coreSource, /if \(regionSido === null && sigungu === null\) return clarify\("region_missing"\);/);
  assert.match(src, /"intent":"list"\|"ratio"\|"school_item"\|"school_info"\|"region_schools"/);
  assert.match(src, /intent를 \\"region_schools\\"로 하고 sido에 시도 정식명/);
  // 설문 주제 질문을 region_schools로 해석하지 않도록 프롬프트에 금지 문장을 둔다
  assert.match(src, /출근·근무·비율·통계를 함께 물으면 region_schools를 쓰지 말고 ratio 또는 list로 해석하라/);
});

test("natural clarify: 고정 문구 대신 assistant_reply·clarify_options로 답하고 clarify는 한도를 환불한다", () => {
  // AI 해석 실패(clarify) → 친절한 안내 + 환불
  const clarifyAt = src.indexOf('if (interpreted.kind === "clarify")');
  const block = src.slice(clarifyAt, src.indexOf("query = interpreted.query;", clarifyAt));
  assert.match(block, /await refundIfCharged\(caller, dailyLimit, charged, usageFields\);/);
  assert.match(block, /return await naturalClarifyResponse\(\{/);
  assert.match(block, /sido: detectSidoName\(question\),/);
  // 연도·문항 불일치(2026 미승인 등) → 환불 + 자연어 안내
  const yearAt = src.indexOf("if (!item || !(ALLOWED_YEARS as readonly number[]).includes(year) || !yearItem) {");
  const yearBlock = src.slice(yearAt, src.indexOf("// 7) 공개 집계 행 조회", yearAt));
  assert.match(yearBlock, /await refundIfCharged\(caller, dailyLimit, charged, usageFields\);/);
  assert.match(yearBlock, /requestedItem: item\?\.label \?\? null,/);
  assert.match(yearBlock, /return await naturalClarifyResponse\(\{/);
  // 학교 이름 조회가 안 되거나 여럿이면 clarify → 환불
  const schoolAt = src.indexOf("async function answerSchoolQuery(");
  const schoolBlock = src.slice(schoolAt, src.indexOf("자연어 안내 응답", schoolAt));
  assert.ok(
    (schoolBlock.match(/await refundIfCharged\(input\.caller, input\.dailyLimit, input\.charged, input\.usageFields\);/g) || []).length >= 3,
  );
  // 안내 AI는 텍스트 응답(JSON 모드 아님)으로 받고, 실패하면 고정 대체 문구
  assert.match(src, /const result = await AI_PROVIDERS\[name\]\(promptSystem, user, false, ASSISTANT_REPLY_TIMEOUT_MS\);/);
  assert.match(src, /generationConfig: json\s*\n\s*\? \{/);
  // 생각 토큰까지 maxOutputTokens에 들어가는 Hydrogen에서는 512 상한이 답을 자른다
  assert.match(src, /maxOutputTokens: 65_536,/);
  assert.doesNotMatch(src, /maxOutputTokens: 512,/);
  assert.match(src, /reply_source: "ai" \| "fallback"/);
  assert.match(src, /const ASSISTANT_FALLBACK_POOLS: Record</);
  assert.match(src, /function pickAssistantFallback\(/);
  assert.match(src, /function suggestedQuestions\(sidoName: string \| null\): string\[\]/);
  assert.match(src, /\$\{DEFAULT_YEAR\}년 \$\{short\} 토요근무 비율 알려줘/);
  // 안내 AI 프롬프트에는 숫자·순위 금지와 2026 미승인 고지가 고정된다
  const promptAt = src.indexOf("function buildAssistantPrompt(");
  const prompt = src.slice(promptAt, src.indexOf("function sanitizeAssistantReply"));
  assert.match(prompt, /숫자·비율·순위·점수·통계값을 절대 지어내지 마라/);
  assert.match(prompt, /2026년은 분야별 지수 8종\(.+?\)만 개인 참여코드 Lv\.1 이상에서 개별 학교 단위로 공개되어 있고, 2026년 문항별 결과는 아직 공개 전/);
  for (const banned of ["user.id", "accountId", "token", "responses", "schoolName"]) {
    assert.ok(!prompt.includes(banned), banned);
  }
});
