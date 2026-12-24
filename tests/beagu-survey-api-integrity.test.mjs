import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../supabase/functions/_shared/questionnaire-2026.mjs";
import { SURVEY_STAGES } from "../supabase/functions/beagu-survey-api/core.mjs";
import { buildTeacherAnswers } from "./helpers-2026.mjs";
import {
  createSurveyHandler,
  timingSignalsFrom,
  verdictForStorage,
} from "../supabase/functions/beagu-survey-api/handler.mjs";
import { createSurveyTimingTracker } from "../js/beagu-self-survey-v1.js";
import { INTEGRITY_VERSION } from "../supabase/functions/_shared/survey-integrity-v1.mjs";

const fakeHash = async (s) => `h_${s}`;
const tok = "a".repeat(64);

function dbState(answers = {}, extra = {}) {
  return {
    ok: true,
    session: {
      session_id: "s1",
      status: "in_progress",
      current_stage: 5,
      highest_stage_completed: 4,
      school_id: "B100001",
      member_id: "m-1",
      personal_code: "ABCD234567",
      answers,
      stage_completions: [
        { stage: 1, points_awarded: 100 },
        { stage: 2, points_awarded: 30 },
        { stage: 3, points_awarded: 35 },
        { stage: 4, points_awarded: 35 },
      ],
      ...(extra.session || {}),
    },
    points: { total: 200, level: 2, ...(extra.points || {}) },
    ...(extra.top || {}),
  };
}

test("timingSignalsFrom: 체류시간 스냅샷을 문항별 신호 배열로 바꾸고 잘못된 키는 버린다", () => {
  const sigs = timingSignalsFrom({
    questionDwellMs: { Q01: 4200.4, Q51: 61000, "Q99#bad": 10, nope: 5, Q14: -3 },
    questionChangedCounts: { Q01: 2, Q51: 1 },
    client_reported: true,
  });
  assert.deepEqual(
    sigs.map((s) => [s.question_key, s.dwell_ms, s.answer_changed_count, s.stage]),
    [
      ["Q01", 4200, 2, 1],
      ["Q51", 61000, 1, 5],
      ["Q14", 0, 0, 2],
    ],
  );
  assert.equal(sigs.every((s) => s.client_reported === true), true);
  assert.deepEqual(timingSignalsFrom(null), []);
});

test("verdictForStorage: 원문 없이 점수·사유·신호만 담는다", () => {
  const verdict = {
    integrity_score: 0,
    risk_level: "normal",
    axis_scores: { low_effort: 0, manipulation: 0, non_teacher: 0 },
    reasons: [],
    flags: [],
    metrics: { text: { Q51: { excerpt: "동학년 선생님들과" } } },
  };
  const stored = verdictForStorage(verdict);
  assert.equal(stored.engine_version, INTEGRITY_VERSION);
  assert.deepEqual(stored.axis_scores, { low_effort: 0, manipulation: 0, non_teacher: 0 });
  assert.ok(!JSON.stringify(stored).includes("동학년"));
  assert.ok(!("metrics" in stored));
});

test("클라이언트 타이밍 추적기: 문항별 체류·변경 횟수와 스테이지 스냅샷", () => {
  const t = createSurveyTimingTracker();
  t.openStage(1, 0);
  const first = t.mark("Q01", 3000);
  const second = t.mark("Q01", 5000);
  const next = t.mark("Q02", 9000);
  const snap = t.snapshot(120000);
  assert.equal(first.dwell_ms, 3000);
  assert.equal(first.answer_changed_count, 1);
  assert.equal(second.dwell_ms, 2000);
  assert.equal(second.answer_changed_count, 2);
  assert.equal(next.dwell_ms, 4000);
  assert.equal(snap.totalDurationMs, 120000);
  assert.equal(snap.questionDwellMs.Q01, 5000);
  assert.equal(snap.questionChangedCounts.Q01, 2);
  assert.equal(snap.stageDurationsMs[1], 120000);
  assert.equal(snap.stageQuestionCounts[1], 3);
  assert.equal(snap.client_reported, true);
});

test("save_answer: timing이 있으면 무결성 신호 RPC를 기록하고 실패해도 저장은 성공한다", async () => {
  const calls = [];
  let throwSignal = false;
  const handler = createSurveyHandler({
    hash: fakeHash,
    admin: {
      rpc: async (fn, params) => {
        calls.push({ fn, params });
        if (fn === "beagu_survey_integrity_signal_v1" && throwSignal) throw new Error("boom");
        return { data: { ok: true }, error: null };
      },
    },
  });

  const res = await handler(
    { action: "save_answer", question_key: "Q01", value: catalog.Q01.options[0], timing: { dwell_ms: 4100, answer_changed_count: 2, client_reported: true } },
    { sessionToken: tok },
  );
  assert.equal(res.status, 200);
  const sig = calls.find((c) => c.fn === "beagu_survey_integrity_signal_v1");
  assert.ok(sig, "신호 RPC 호출");
  assert.equal(sig.params.p_question_key, "Q01");
  assert.equal(sig.params.p_dwell_ms, 4100);
  assert.equal(sig.params.p_changed_count, 2);
  assert.equal(sig.params.p_stage, 1);
  assert.equal(sig.params.p_survey_year, 2026);

  throwSignal = true;
  const res2 = await handler(
    { action: "save_answer", question_key: "Q51", value: "우리 학교는 동학년 선생님들과 업무를 나누며 함께 일하고 있습니다.", timing: { dwell_ms: 5000, answer_changed_count: 1 } },
    { sessionToken: tok },
  );
  assert.equal(res2.status, 200);
  assert.equal(res2.body.saved, true);
});

test("submit_stage(정상): 게이트 award로 제출하고 판정·신호를 기록한다", async () => {
  const answers = buildTeacherAnswers();
  const calls = [];
  const handler = createSurveyHandler({
    hash: fakeHash,
    admin: {
      rpc: async (fn, params) => {
        calls.push({ fn, params });
        if (fn === "beagu_survey_state_v1") return { data: dbState(answers), error: null };
        if (fn === "beagu_survey_integrity_peers_v1") return { data: [], error: null };
        if (fn === "beagu_survey_submit_stage_v1") {
          return {
            data: dbState(answers, {
              session: { status: "completed", highest_stage_completed: 5, current_stage: 5, stage_completions: [{ stage: 1, points_awarded: 100 }, { stage: 2, points_awarded: 30 }, { stage: 3, points_awarded: 35 }, { stage: 4, points_awarded: 35 }, { stage: 5, points_awarded: 70 }] },
              points: { total: 270, level: 2 },
              top: { completed_stage: 5, next_stage: null, awarded_points: 70, award_outcome: "awarded" },
            }),
            error: null,
          };
        }
        return { data: { ok: true }, error: null };
      },
    },
  });

  const timing = {
    totalDurationMs: 600000,
    totalQuestions: 51,
    stageDurationsMs: { 1: 120000, 2: 130000, 3: 100000, 4: 120000, 5: 130000 },
    stageQuestionCounts: { 1: 13, 2: 14, 3: 10, 4: 13, 5: 1 },
    questionDwellMs: Object.fromEntries(Object.keys(catalog).map((q) => [q, 6000])),
    questionChangedCounts: { Q51: 3 },
    client_reported: true,
  };
  const res = await handler(
    { action: "submit_stage", stage: 5, school_id: "B100001", answers: { Q51: answers.Q51 }, timing },
    { sessionToken: tok },
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.awarded_points, 70);
  assert.deepEqual(res.body.integrity, { status: "ok", risk_level: "normal", score: 0 });

  const submit = calls.find((c) => c.fn === "beagu_survey_submit_stage_v1");
  assert.equal(submit.params.p_integrity_gate, "award");
  const peersCall = calls.find((c) => c.fn === "beagu_survey_integrity_peers_v1");
  assert.equal(peersCall.params.p_school_id, "B100001");
  assert.equal(peersCall.params.p_exclude_token_hash, `h_${tok}`);

  const rec = calls.find((c) => c.fn === "beagu_survey_integrity_record_v1");
  assert.ok(rec, "판정 기록 RPC 호출");
  assert.equal(rec.params.p_stage, 5);
  assert.equal(rec.params.p_gate_action, "award");
  assert.equal(rec.params.p_verdict.risk_level, "normal");
  assert.equal(rec.params.p_verdict.engine_version, INTEGRITY_VERSION);
  assert.ok(Array.isArray(rec.params.p_signals) && rec.params.p_signals.length >= 50);
  assert.ok(!JSON.stringify(rec.params.p_verdict).includes(answers.Q51.slice(0, 10)), "원문 미저장");
});

test("submit_stage(조작 의심): 동일 응답 벡터·동일 주관식 최근 동료가 있으면 withhold_points로 보류한다", async () => {
  const answers = buildTeacherAnswers();
  const calls = [];
  const peerRow = {
    session_id: "peer-1",
    timestamp: new Date(Date.now() - 20000).toISOString(),
    device_hash: null,
    answers,
  };
  const handler = createSurveyHandler({
    hash: fakeHash,
    admin: {
      rpc: async (fn, params) => {
        calls.push({ fn, params });
        if (fn === "beagu_survey_state_v1") return { data: dbState(answers), error: null };
        if (fn === "beagu_survey_integrity_peers_v1") return { data: [peerRow], error: null };
        if (fn === "beagu_survey_submit_stage_v1") {
          const withheld = params.p_integrity_gate === "withhold_points";
          const awarded = withheld ? 0 : 70;
          return {
            data: dbState(answers, {
              session: { status: "completed", highest_stage_completed: 5, current_stage: 5, stage_completions: [{ stage: 1, points_awarded: 100 }, { stage: 2, points_awarded: 30 }, { stage: 3, points_awarded: 35 }, { stage: 4, points_awarded: 35 }, { stage: 5, points_awarded: awarded }] },
              points: { total: 200 + awarded, level: 2 },
              top: { completed_stage: 5, next_stage: null, awarded_points: awarded, award_outcome: withheld ? "non_positive_points" : "awarded" },
            }),
            error: null,
          };
        }
        return { data: { ok: true }, error: null };
      },
    },
  });

  const res = await handler(
    { action: "submit_stage", stage: 5, school_id: "B100001", answers: { Q51: answers.Q51 } },
    { sessionToken: tok },
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.awarded_points, 0);
  assert.equal(res.body.total_points, 200);
  assert.equal(res.body.integrity.status, "pending_review");
  assert.equal(res.body.integrity.risk_level, "suspect_manipulation");
  assert.ok(res.body.integrity.score >= 60);

  const submit = calls.find((c) => c.fn === "beagu_survey_submit_stage_v1");
  assert.equal(submit.params.p_integrity_gate, "withhold_points");
  const rec = calls.find((c) => c.fn === "beagu_survey_integrity_record_v1");
  assert.equal(rec.params.p_gate_action, "withhold_points");
  assert.equal(rec.params.p_verdict.risk_level, "suspect_manipulation");
  assert.ok(rec.params.p_verdict.reasons.length > 0);
});

test("무결성 RPC가 실패해도 submit_stage는 기본 적립 경로로 성공한다(fail-open)", async () => {
  const answers = buildTeacherAnswers();
  const calls = [];
  const handler = createSurveyHandler({
    hash: fakeHash,
    admin: {
      rpc: async (fn, params) => {
        calls.push({ fn, params });
        if (fn.startsWith("beagu_survey_integrity_")) return { data: null, error: { message: "unavailable" } };
        if (fn === "beagu_survey_state_v1") return { data: dbState(answers), error: null };
        if (fn === "beagu_survey_submit_stage_v1") {
          return {
            data: dbState(answers, {
              session: { status: "completed", highest_stage_completed: 5, current_stage: 5 },
              points: { total: 270, level: 2 },
              top: { completed_stage: 5, next_stage: null, awarded_points: 70, award_outcome: "awarded" },
            }),
            error: null,
          };
        }
        return { data: { ok: true }, error: null };
      },
    },
  });
  const res = await handler(
    { action: "submit_stage", stage: 5, school_id: "B100001", answers: { Q51: answers.Q51 } },
    { sessionToken: tok },
  );
  assert.equal(res.status, 200);
  assert.equal(res.body.awarded_points, 70);
  const submit = calls.find((c) => c.fn === "beagu_survey_submit_stage_v1");
  assert.equal(submit.params.p_integrity_gate, "award");
});
