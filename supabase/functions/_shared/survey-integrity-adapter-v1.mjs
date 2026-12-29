// 자체설문(beagu-survey-api) 실시간 방어 어댑터 v1
// -----------------------------------------------------------------------------
// wt-survey-20261224 / wt-points-20261224 에 붙일 때 쓰는 접착층.
//   - 응답 스테이지 제출 전에 survey-integrity-v1 엔진을 돌려 verdict를 만든다.
//   - verdict에 따라 포인트 적립을 "정상 / 적립+검토큐 / 보류" 로 나눈다.
//   - 클라이언트가 보낸 시간은 보조 신호(서버 저장 시각·기기 해시와 함께 볼 것).
// 이 파일은 Node·Deno 공용 순수 ESM 이며, 외부 의존성이 없다.
// -----------------------------------------------------------------------------

import {
  runIntegrityAudit,
  flattenSurveyAnswers,
  analyzeFreeText,
  specForYear,
  deepMergeConfig,
  DEFAULT_CONFIG,
  INTEGRITY_VERSION,
} from "./survey-integrity-v1.mjs";

// ---------------------------------------------------------------------------
// 1) 문항 체류시간 추적기(클라이언트 UI용, 보조 신호)
// ---------------------------------------------------------------------------
export function createTimingTracker({ now = () => Date.now() } = {}) {
  let state = freshState();
  function freshState() {
    return {
      startedAt: null,
      currentStage: null,
      stageStartedAt: null,
      lastEventAt: null,
      stageDurationsMs: {},
      stageQuestionCounts: {},
      questionDwellMs: {},
      answeredQuestions: 0,
    };
  }
  return {
    start(at = now()) {
      state = freshState();
      state.startedAt = at;
      state.lastEventAt = at;
    },
    openStage(stage, at = now()) {
      if (state.startedAt == null) this.start(at);
      state.currentStage = Number(stage);
      state.stageStartedAt = at;
      state.lastEventAt = at;
    },
    markAnswer(questionKey, at = now()) {
      if (state.startedAt == null) this.start(at);
      const q = String(questionKey || "");
      if (!q) return;
      const dwell = state.lastEventAt == null ? 0 : Math.max(0, at - state.lastEventAt);
      state.questionDwellMs[q] = (state.questionDwellMs[q] || 0) + dwell;
      state.answeredQuestions += 1;
      if (state.currentStage != null) {
        state.stageQuestionCounts[state.currentStage] = (state.stageQuestionCounts[state.currentStage] || 0) + 1;
      }
      state.lastEventAt = at;
    },
    closeStage(stage = state.currentStage, at = now()) {
      const s = Number(stage);
      if (state.stageStartedAt != null && state.currentStage === s) {
        state.stageDurationsMs[s] = (state.stageDurationsMs[s] || 0) + Math.max(0, at - state.stageStartedAt);
      }
      state.currentStage = null;
      state.stageStartedAt = null;
      state.lastEventAt = at;
    },
    snapshot(at = now()) {
      const stageDurationsMs = { ...state.stageDurationsMs };
      if (state.currentStage != null && state.stageStartedAt != null) {
        stageDurationsMs[state.currentStage] = (stageDurationsMs[state.currentStage] || 0) + Math.max(0, at - state.stageStartedAt);
      }
      return {
        totalDurationMs: state.startedAt == null ? null : Math.max(0, at - state.startedAt),
        totalQuestions: state.answeredQuestions,
        stageDurationsMs,
        stageQuestionCounts: { ...state.stageQuestionCounts },
        questionDwellMs: { ...state.questionDwellMs },
      };
    },
    reset() {
      state = freshState();
    },
  };
}

// SQL RPC(beagu_survey_integrity_peers_v1)가 돌려준 최근 동료 응답을 코호트 비교용 레코드로 변환
// rows: [{session_id, timestamp, device_hash, answers}] — 모두 같은 학교(sameSchoolId) 응답이다.
export function peerRecordsFromRpcRows(rows = [], { catalog = {}, surveyYear = 2026, school = "", schoolType = "", region = "" } = {}) {
  return rows.map((row) => {
    const flat = flattenSurveyAnswers(row.answers || {}, catalog);
    return {
      id: String(row.session_id),
      year: Number(surveyYear),
      school,
      schoolType,
      region,
      timestamp: row.timestamp || null,
      answers: flat.answers,
      ordinals: flat.ordinals,
      texts: flat.texts,
      timing: null,
      meta: { deviceHash: row.device_hash || null, source: "self_survey_peer" },
    };
  });
}

// 서버 측 저장 이벤트(answered_at)로 체류시간 근사치 계산
// events: [{ questionKey?, stage?, atMs }] — stage_open 이벤트는 questionKey 없이 stage만 넣는다.
export function timingFromServerEvents(events = []) {
  const sorted = [...events]
    .filter((e) => Number.isFinite(Number(e.atMs)))
    .map((e) => ({ ...e, atMs: Number(e.atMs) }))
    .sort((a, b) => a.atMs - b.atMs);
  if (!sorted.length) return null;
  const questionDwellMs = {};
  const stageDurationsMs = {};
  const stageQuestionCounts = {};
  const stageFirst = new Map();
  const stageLast = new Map();
  let last = sorted[0].atMs;
  for (const e of sorted) {
    if (e.questionKey) {
      questionDwellMs[e.questionKey] = (questionDwellMs[e.questionKey] || 0) + Math.max(0, e.atMs - last);
      if (e.stage != null) stageQuestionCounts[e.stage] = (stageQuestionCounts[e.stage] || 0) + 1;
    }
    if (e.stage != null) {
      if (!stageFirst.has(e.stage)) stageFirst.set(e.stage, e.atMs);
      stageLast.set(e.stage, e.atMs);
    }
    last = e.atMs;
  }
  for (const [stage, firstAt] of stageFirst) {
    stageDurationsMs[stage] = Math.max(0, stageLast.get(stage) - firstAt);
  }
  return {
    totalDurationMs: sorted[sorted.length - 1].atMs - sorted[0].atMs,
    totalQuestions: Object.keys(questionDwellMs).length,
    stageDurationsMs,
    stageQuestionCounts,
    questionDwellMs,
  };
}

// ---------------------------------------------------------------------------
// 2) 자체설문 응답 → 정규 레코드
// ---------------------------------------------------------------------------
export function buildSelfSurveyRecord({
  sessionId,
  surveyYear = 2026,
  school = "",
  schoolType = "",
  region = "",
  answers = {},
  catalog = {},
  timing = null,
  deviceHash = null,
  inviteCode = null,
  submittedAt = null,
}) {
  const flat = flattenSurveyAnswers(answers, catalog);
  return {
    id: String(sessionId || `session-${surveyYear}`),
    year: Number(surveyYear),
    school,
    schoolType,
    region,
    timestamp: submittedAt || new Date().toISOString(),
    answers: flat.answers,
    ordinals: flat.ordinals,
    texts: flat.texts,
    timing: timing || null,
    meta: { deviceHash: deviceHash || null, inviteCode: inviteCode || null, source: "self_survey" },
  };
}

// ---------------------------------------------------------------------------
// 3) 제출 시 판정 + 포인트 게이트
// ---------------------------------------------------------------------------
export function evaluateSubmission({ record, peers = [], year = record?.year ?? 2026, config = {}, spec = null }) {
  const audit = runIntegrityAudit([...peers, record], {
    year,
    spec: spec || specForYear(year),
    config,
  });
  const verdict = audit.verdicts.find((v) => v.id === record.id) || audit.verdicts[audit.verdicts.length - 1];
  return { verdict, auditSummary: audit.summary };
}

export const DEFAULT_GATE_POLICY = Object.freeze({
  withholdRisk: Object.freeze(["suspect_manipulation", "suspect_non_teacher"]),
  reviewRisk: Object.freeze(["hold_review"]),
  watchRisk: Object.freeze(["caution"]),
});

export function decideStageGate(verdict, policy = DEFAULT_GATE_POLICY) {
  const risk = verdict?.risk_level || "normal";
  if (policy.withholdRisk.includes(risk)) {
    return {
      action: "withhold_points",
      award_points: false,
      integrity_status: "pending_review",
      queue: "integrity_review_high",
      notify_admin: true,
    };
  }
  if (policy.reviewRisk.includes(risk)) {
    return {
      action: "award_pending_review",
      award_points: true,
      integrity_status: "pending_review",
      queue: "integrity_review_normal",
      notify_admin: true,
    };
  }
  if (policy.watchRisk.includes(risk)) {
    return {
      action: "award_logged",
      award_points: true,
      integrity_status: "watch",
      queue: "integrity_watch",
      notify_admin: false,
    };
  }
  return {
    action: "award",
    award_points: true,
    integrity_status: "ok",
    queue: null,
    notify_admin: false,
  };
}

// DB 저장용 압축 레코드(원응답 문구는 넣지 않는다: 사유·수치·신호 코드만)
export function compactVerdictForStorage(verdict, gate = decideStageGate(verdict)) {
  return {
    engine_version: INTEGRITY_VERSION,
    integrity_score: verdict.integrity_score,
    risk_level: verdict.risk_level,
    axis_low_effort: verdict.axis_scores.low_effort,
    axis_manipulation: verdict.axis_scores.manipulation,
    axis_non_teacher: verdict.axis_scores.non_teacher,
    reasons: verdict.reasons,
    flags: verdict.flags.map((f) => ({ code: f.code, axis: f.axis, weight: f.weight, detail: f.detail })),
    gate_action: gate.action,
  };
}

// ---------------------------------------------------------------------------
// 4) Stage 5 주관식 품질 가드(고포인트 지급과 공용)
// ---------------------------------------------------------------------------
export function gradeSubjectiveEffort(text) {
  const analysis = analyzeFreeText(text);
  if (analysis.empty || analysis.placeholder) {
    return { grade: "invalid", points_hint: 0, analysis, reason: "PLACEHOLDER_OR_EMPTY" };
  }
  if (analysis.lowEffort) {
    return { grade: "invalid", points_hint: 0, analysis, reason: analysis.flags[0]?.code || "LOW_EFFORT" };
  }
  if (analysis.compactLength < 20) {
    return { grade: "too_short", points_hint: 0, analysis, reason: "UNDER_20_CHARS" };
  }
  if (analysis.compactLength < 100) {
    return { grade: "basic", points_hint: 30, analysis, reason: "MEANINGFUL_SHORT" };
  }
  if (analysis.compactLength < 250) {
    return { grade: "detailed", points_hint: 70, analysis, reason: "DETAILED_CONTEXT" };
  }
  return { grade: "deep", points_hint: 120, analysis, reason: "DEEP_NARRATIVE" };
}

export default {
  createTimingTracker,
  timingFromServerEvents,
  buildSelfSurveyRecord,
  peerRecordsFromRpcRows,
  evaluateSubmission,
  decideStageGate,
  compactVerdictForStorage,
  gradeSubjectiveEffort,
  DEFAULT_GATE_POLICY,
};
