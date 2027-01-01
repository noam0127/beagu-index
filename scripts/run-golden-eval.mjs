#!/usr/bin/env node
// 볼리 고정 골든 평가셋 자동 채점기 (로컬 Edge 하네스 — 실제 AI·네트워크 호출 없음)
//
// 2026-12-25 석담님 확정 「3가지 실력 측정 계기판」 ① 고정 골든 평가셋.
//   tests/golden-eval.json 의 문항을 Edge 함수(index.ts + core.mjs)에 그대로 물어
//   기대 라우팅(status·intent·support_kind·title·question_key)과 필수 포함·금지 패턴을
//   자동 채점한다. 결과는 tests/golden-eval-result.json 에 남기고,
//   직전 기준선(tests/golden-eval-baseline.json)에서 통과했는데 지금 실패한 문항을
//   「회귀(regression)」로 센다.
//
// 사용:
//   node scripts/run-golden-eval.mjs                 요약 출력 + 결과 파일 갱신
//   node scripts/run-golden-eval.mjs --json          요약 JSON만 출력
//   node scripts/run-golden-eval.mjs --no-write      파일 쓰지 않음
//   node scripts/run-golden-eval.mjs --update-baseline  현재 통과 문항을 기준선으로 저장
//   node scripts/run-golden-eval.mjs --list          문항 목록만 출력
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  initEdgeHarness,
  resetEdgeHarness,
  askEdge,
  setAiOutput,
  setAiStatus,
  setAssistantReply,
  getAssistantSystems,
  getAssistantPayloads,
  getAnswerPrompts,
  getAnswerSystems,
  getUsage,
  setSessionLevel,
  state,
} from "../tests/helpers/school-qa-edge-harness.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SET_PATH = path.join(ROOT, "tests/golden-eval.json");
const BASELINE_PATH = path.join(ROOT, "tests/golden-eval-baseline.json");
const RESULT_PATH = path.join(ROOT, "tests/golden-eval-result.json");

function asArray(v) {
  return Array.isArray(v) ? v : [];
}

function toRegExp(source, flags = "u") {
  return new RegExp(source, flags);
}

// 응답에서 사람이 읽는 본문 텍스트를 모은다(FAQ answer · answered message · 상담 answer · clarify 안내 · result.message).
function responseText(d) {
  return [d.answer, d.message, d.assistant_reply, d.clarify_question, d.result?.message]
    .filter((x) => typeof x === "string" && x.length > 0)
    .join("\n");
}

export function checkCase(c, d, promptText, used, answerPromptText = "", assistantPayloadText = "") {
  const e = c.expect ?? {};
  const fails = [];
  const text = responseText(d);
  const push = (msg) => fails.push(msg);

  if (e.status !== undefined && d.status !== e.status) push(`status=${d.status} (기대 ${e.status})`);
  if (e.intent !== undefined && d.intent !== e.intent) push(`intent=${d.intent} (기대 ${e.intent})`);
  if (e.support_kind !== undefined && d.support_kind !== e.support_kind) push(`support_kind=${d.support_kind} (기대 ${e.support_kind})`);
  if (e.title !== undefined && d.title !== e.title) push(`title=${d.title} (기대 ${e.title})`);
  if (e.title_includes && !String(d.title ?? "").includes(e.title_includes)) push(`title에 '${e.title_includes}' 없음 (${d.title})`);
  if (e.answer_text_source !== undefined && d.answer_text_source !== e.answer_text_source) push(`answer_text_source=${d.answer_text_source} (기대 ${e.answer_text_source})`);
  // v301 — 학교가 특정된 응답의 문맥 메타(resolved_school_*).
  if (e.resolved_school_id !== undefined && d.resolved_school_id !== e.resolved_school_id) push(`resolved_school_id=${d.resolved_school_id} (기대 ${e.resolved_school_id})`);
  if (e.resolved_school_name !== undefined && d.resolved_school_name !== e.resolved_school_name) push(`resolved_school_name=${d.resolved_school_name} (기대 ${e.resolved_school_name})`);
  if (e.resolved_sido !== undefined && d.resolved_sido !== e.resolved_sido) push(`resolved_sido=${d.resolved_sido} (기대 ${e.resolved_sido})`);
  if (e.resolved_absent === true && (d.resolved_school_id !== undefined || d.resolved_school_name !== undefined || d.resolved_sido !== undefined)) push(`resolved_school_* 없어야 함 (${d.resolved_school_id}/${d.resolved_school_name}/${d.resolved_sido})`);
  if (e.question_key !== undefined && String(d.question_key ?? d.plan_context?.questionKey ?? "") !== e.question_key) push(`question_key=${d.question_key ?? d.plan_context?.questionKey} (기대 ${e.question_key})`);
  if (e.result_question_key !== undefined && d.result?.question_key !== e.result_question_key) push(`result.question_key=${d.result?.question_key} (기대 ${e.result_question_key})`);
  // 96회차 — 선호 선택(복수 선택 배열) 기대값.
  if (e.preferences !== undefined && JSON.stringify(asArray(d.preferences)) !== JSON.stringify(e.preferences)) push(`preferences=${JSON.stringify(d.preferences)} (기대 ${JSON.stringify(e.preferences)})`);

  for (const s of asArray(e.must_include)) if (!text.includes(s)) push(`필수 포함 누락: ${s}`);
  for (const s of asArray(e.must_not_include)) if (text.includes(s)) push(`금지 문자열 노출: ${s}`);
  for (const re of asArray(e.must_match)) if (!toRegExp(re).test(text)) push(`필수 패턴 불일치: /${re}/`);
  for (const re of asArray(e.must_not_match)) if (toRegExp(re).test(text)) push(`금지 패턴 일치: /${re}/`);

  const resultText = [d.result?.message, d.result?.item_label, d.result?.value_label].filter(Boolean).join("\n");
  for (const s of asArray(e.result_must_include)) if (!resultText.includes(s)) push(`result 필수 포함 누락: ${s}`);
  for (const s of asArray(e.result_must_not_include)) if (resultText.includes(s)) push(`result 금지 문자열 노출: ${s}`);

  for (const s of asArray(e.prompt_includes)) if (!promptText.includes(s)) push(`상담 지침 누락: ${s}`);
  for (const s of asArray(e.prompt_not_includes)) if (promptText.includes(s)) push(`붙지 말아야 할 상담 지침 포함: ${s}`);
  for (const re of asArray(e.prompt_match)) if (!toRegExp(re).test(promptText)) push(`상담 지침 패턴 불일치: /${re}/`);
  for (const s of asArray(e.answer_prompt_includes)) if (!answerPromptText.includes(s)) push(`답변 문장 지침 누락: ${s}`);
  for (const s of asArray(e.answer_prompt_not_includes)) if (answerPromptText.includes(s)) push(`답변 문장 지침에 남음: ${s}`);
  for (const s of asArray(e.assistant_payload_includes)) if (!assistantPayloadText.includes(s)) push(`AI 안내 요청 누락: ${s}`);
  for (const s of asArray(e.assistant_payload_not_includes)) if (assistantPayloadText.includes(s)) push(`AI 안내 요청에 남음: ${s}`);

  if (e.follow_ups_min !== undefined && asArray(d.follow_ups).length < e.follow_ups_min) push(`follow_ups ${asArray(d.follow_ups).length}개 < ${e.follow_ups_min}`);
  // 199회차 #2267 — 최종 화면에 그려지는 칩 총수 상한(후속 질문 칩 + 이동 링크). 실제 렌더링 칩 수를 계약으로 고정한다.
  if (e.follow_ups_max !== undefined && asArray(d.follow_ups).length > e.follow_ups_max) push(`follow_ups ${asArray(d.follow_ups).length}개 > ${e.follow_ups_max}`);
  if (e.answer_links_max !== undefined && asArray(d.answer_links).length > e.answer_links_max) push(`answer_links ${asArray(d.answer_links).length}개 > ${e.answer_links_max}`);
  if (e.total_chips_max !== undefined && asArray(d.follow_ups).length + asArray(d.answer_links).length > e.total_chips_max) push(`화면 칩 합계 ${asArray(d.follow_ups).length + asArray(d.answer_links).length}개 > ${e.total_chips_max}`);
  if (e.follow_ups_first_includes && !String(d.follow_ups?.[0]?.question ?? "").includes(e.follow_ups_first_includes)) push(`첫 후속 질문에 '${e.follow_ups_first_includes}' 없음`);
  if (e.follow_ups_first_label && !String(d.follow_ups?.[0]?.label ?? "").includes(e.follow_ups_first_label)) push(`첫 후속 칩 label에 '${e.follow_ups_first_label}' 없음`);
  for (const s of asArray(e.follow_ups_labels_include)) if (!asArray(d.follow_ups).some((f) => String(f.label ?? "").includes(s))) push(`후속 칩 label에 '${s}' 없음`);
  // 153회차 #1588②·#1599 — 후속 칩 중복·링크/칩 중복 검사.
  for (const s of asArray(e.follow_ups_labels_not_include)) if (asArray(d.follow_ups).some((f) => String(f.label ?? "").includes(s))) push(`후속 칩 label에 금지 '${s}' 있음`);
  if (e.follow_ups_unique_labels === true) {
    const labels = asArray(d.follow_ups).map((f) => String(f.label ?? ""));
    if (new Set(labels).size !== labels.length) push("후속 칩 label 중복");
  }
  // 163회차 #1733·#1734 — 후속 칩 라벨·질문과 링크 라벨에도 내부 출처가 섞이지 않는지 검사한다.
  const followText = asArray(d.follow_ups).map((f) => `${f.label ?? ""}\n${f.question ?? ""}`).join("\n");
  for (const s of asArray(e.follow_ups_must_not_include)) if (followText.includes(s)) push(`후속 칩 금지 문자열 노출: ${s}`);
  for (const re of asArray(e.follow_ups_must_not_match)) if (toRegExp(re).test(followText)) push(`후속 칩 금지 패턴 일치: /${re}/`);
  for (const re of asArray(e.follow_ups_must_match)) if (!toRegExp(re).test(followText)) push(`후속 칩 필수 패턴 불일치: /${re}/`);
  if (e.internal_provenance_check === true) {
    // 최종 응답 본문 · 후속 칩 · 이동 칩 라벨 · 제목에 내부 협업 경로(운영자 호칭·에이전트명·노트 번호·회차·내부 ID)가 남지 않았는지 전역 검사.
    const internalRe = /(?:석담|뮤즈|피클|(?:^|[^가-힣])닷(?:[^가-힣]|$)|비공개\s*(?:공동\s*)?(?:원장|연구|검토판|편집\s*노트)|공유\s*노트|편집\s*노트|(?:^|[^0-9A-Za-z])[#＃]\s*\d{3,5}(?![0-9])|\d{1,3}\s*회차|(?<![A-Za-z0-9])H0\d\d(?![0-9])|CAREER_[A-Z0-9_]+|B141_[A-Z0-9_]+|b1\d\d_[a-z0-9_]+|R\d{3}_[A-Z0-9_]+)/u;
    const surface = [text, String(d.title ?? ""), followText, asArray(d.answer_links).map((l) => String(l.label ?? "")).join("\n")].join("\n");
    const m = surface.match(internalRe);
    if (m) push(`내부 출처 노출: '${m[0]}'`);
  }
  if (e.link_followup_no_duplicate === true) {
    const linkLabels = new Set(asArray(d.answer_links).map((l) => String(l.label ?? "")));
    for (const f of asArray(d.follow_ups)) if (linkLabels.has(String(f.label ?? ""))) push(`링크와 후속 칩 중복: ${f.label}`);
  }
  // 199회차 #2267 — 실웹은 FAQ 응답의 url·url_label도 이동 칩으로 그린다. 문제 해결형 질문은 url까지 내보내지 않는 계약.
  if (e.url_absent === true && (d.url !== undefined && d.url !== null && d.url !== "")) push(`url 노출: ${d.url}`);
  if (e.url !== undefined && String(d.url ?? "") !== String(e.url)) push(`url=${d.url} (기대 ${e.url})`);
  for (const href of asArray(e.links_include)) if (!asArray(d.answer_links).some((l) => String(l.href ?? "") === href || String(l.href ?? "").startsWith(href))) push(`이동 칩 누락: ${href}`);
  for (const href of asArray(e.links_not_include)) if (asArray(d.answer_links).some((l) => String(l.href ?? "").includes(href))) push(`이동 칩 금지: ${href}`);
  if (e.daily_used !== undefined && used !== e.daily_used) push(`일일 한도 사용 ${used} (기대 ${e.daily_used})`);

  return { pass: fails.length === 0, fails };
}

export async function runGoldenEval({ write = true, updateBaseline = false, silent = false } = {}) {
  await initEdgeHarness();
  const set = JSON.parse(readFileSync(SET_PATH, "utf8"));
  const baseline = existsSync(BASELINE_PATH)
    ? JSON.parse(readFileSync(BASELINE_PATH, "utf8"))
    : { passIds: [] };
  const baselineIds = new Set(asArray(baseline.passIds));

  const results = [];
  const t0 = Date.now();
  for (const c of set.cases) {
    resetEdgeHarness();
    // 146회차 #1458·#1467 — 시험별 학교 합성 속성 치환(공시 official_fact_rows 등).
    if (c.school_overrides && typeof c.school_overrides === "object") {
      for (const [schoolName, patch] of Object.entries(c.school_overrides)) {
        const target = state.snapshot.schools.find((s) => s.school_name === schoolName);
        if (target && patch && typeof patch === "object") Object.assign(target, patch);
      }
    }
    // 151회차 #1574 — 2026년 공개 참여 명단 합성 조건(배열 / [] 표시 없음 / null 조회 실패).
    if (c.participation_2026 !== undefined) state.snapshot.participation_2026 = c.participation_2026;
    // 95회차 — 제공자 장애 구제(provider_down) 시험: 해석 제공자 호출을 실패(503 등)로 모의한다.
    if (c.ai_status) setAiStatus(c.ai_status);
    if (c.ai_output) setAiOutput(c.question, c.ai_output);
    if (c.assistant_reply !== undefined) setAssistantReply(c.assistant_reply);
    // 110회차 — 회원증 보유 Lv.0 개인 세션 시험(level 0 + session true + member_session_level 0).
    if (c.member_session_level !== undefined) setSessionLevel(c.member_session_level);
    // 111회차 — 2026-12-27 정오 정책 시점 시험: 기본은 정오 전(11:00 KST) 고정, c.policy === "post"면 정오 후(12:05 KST)로 본다.
    process.env.QA_POLICY_NOW = c.policy === "post" ? "2026-12-27T12:05:00+09:00" : "2026-12-27T11:00:00+09:00";
    // 210회차 #2404 — 합성 시각 시험: c.now(ISO)가 있으면 QA_BOLLY_NOW로 그 시각을 주입한다(없으면 실제 시각).
    if (c.now) process.env.QA_BOLLY_NOW = c.now; else delete process.env.QA_BOLLY_NOW;
    const started = Date.now();
    let r = null;
    let error = null;
    try {
      r = await askEdge(c.question, {
        level: c.level ?? 0,
        aiLevel: c.ai_level ?? "basic",
        previousQuestion: c.prev ?? null,
        context: c.context ?? null,
        session: c.session ?? null,
        // 113회차 — 요청 본문 추가 필드(예: identity_notice_shown_kind) 시험용.
        body: c.body ?? {},
      });
    } catch (err) {
      error = String(err?.message ?? err);
    }
    const ms = Date.now() - started;
    const d = r?.data ?? {};
    const promptText = getAssistantSystems().join("\n");
    const answerPromptText = [...getAnswerPrompts().map((p) => JSON.stringify(p)), ...getAnswerSystems()].join("\n");
    const assistantPayloadText = JSON.stringify(getAssistantPayloads());
    const used = getUsage().used;
    let verdict;
    if (error) verdict = { pass: false, fails: [`예외: ${error}`] };
    else if (r && r.http !== 200) verdict = { pass: false, fails: [`HTTP ${r.http}`] };
    else verdict = checkCase(c, d, promptText, used, answerPromptText, assistantPayloadText);
    results.push({
      id: c.id,
      group: c.group ?? "default",
      pass: verdict.pass,
      fails: verdict.fails,
      ms,
      ai_scripted: Boolean(c.ai_output),
    });
  }
  const totalMs = Date.now() - t0;
  const passed = results.filter((x) => x.pass).length;
  const failedIds = results.filter((x) => !x.pass).map((x) => x.id);
  const failedSet = new Set(failedIds);
  const regressions = baselineIds.size > 0 ? [...baselineIds].filter((id) => failedSet.has(id)) : [];
  const newPasses = results.filter((x) => x.pass && !baselineIds.has(x.id)).map((x) => x.id);
  const groups = {};
  for (const x of results) {
    const g = (groups[x.group] ??= { total: 0, passed: 0, failed: 0 });
    g.total += 1;
    if (x.pass) g.passed += 1;
    else g.failed += 1;
  }
  const summary = {
    setVersion: set.version ?? 1,
    round: set.round ?? null,
    ranAt: new Date().toISOString(),
    total: results.length,
    passed,
    failed: results.length - passed,
    passRatePct: results.length ? Math.round((passed / results.length) * 1000) / 10 : 0,
    regressions,
    baselineCount: baselineIds.size,
    failedIds,
    newPasses,
    groups,
    totalMs,
    avgMs: results.length ? Math.round((totalMs / results.length) * 10) / 10 : 0,
    results,
  };
  if (write) {
    writeFileSync(RESULT_PATH, JSON.stringify(summary, null, 1) + "\n", "utf8");
    if (updateBaseline) {
      writeFileSync(
        BASELINE_PATH,
        JSON.stringify({
          updatedAt: new Date().toISOString(),
          round: set.round ?? null,
          passRatePct: summary.passRatePct,
          passIds: results.filter((x) => x.pass).map((x) => x.id),
        }, null, 1) + "\n",
        "utf8",
      );
    }
  }
  if (!silent) {
    const brief = {
      total: summary.total,
      passed: summary.passed,
      failed: summary.failed,
      passRatePct: summary.passRatePct,
      regressions: summary.regressions,
      failedIds: summary.failedIds,
      groups: summary.groups,
      totalMs: summary.totalMs,
      avgMs: summary.avgMs,
    };
    if (process.argv.includes("--json")) console.log(JSON.stringify(brief, null, 1));
    else {
      console.log(`골든 평가셋: ${summary.passed}/${summary.total} (${summary.passRatePct}%) · 회귀 ${summary.regressions.length}건 · ${summary.totalMs}ms (평균 ${summary.avgMs}ms/문항)`);
      for (const x of results.filter((v) => !v.pass)) console.log(`  ✗ ${x.id}: ${x.fails.join(" / ")}`);
      if (summary.regressions.length) console.log(`  회귀: ${summary.regressions.join(", ")}`);
    }
  }
  return summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--list")) {
    const set = JSON.parse(readFileSync(SET_PATH, "utf8"));
    for (const c of set.cases) console.log(`${c.id} [${c.group ?? ""}] ${c.question.slice(0, 70)}`);
  } else {
    const summary = await runGoldenEval({
      write: !process.argv.includes("--no-write"),
      updateBaseline: process.argv.includes("--update-baseline"),
    });
    process.exitCode = summary.failed > 0 || summary.regressions.length > 0 ? 1 : 0;
  }
}
