import {
  SURVEY_STAGES,
  SURVEY_CATALOG,
  SUBJECTIVE_QUESTIONS,
  validateQuestionAnswer,
  validateStagePayload,
  computeSurveyProgress,
  scoreSubjectiveAnswer,
  stageOfQuestion,
} from "./core.mjs";
import { INTEGRITY_VERSION } from "../_shared/survey-integrity-v1.mjs";
import {
  buildSelfSurveyRecord,
  peerRecordsFromRpcRows,
  evaluateSubmission,
  decideStageGate,
  compactVerdictForStorage,
} from "../_shared/survey-integrity-adapter-v1.mjs";

export const SURVEY_ACTIONS = Object.freeze([
  "start",
  "resume_session",
  "set_school",
  "save_answer",
  "submit_stage",
]);

const LAST_STAGE = SURVEY_STAGES.length;
const INTEGRITY_SURVEY_YEAR = 2026;
const INTEGRITY_PEER_WINDOW_MS = 30 * 60 * 1000;
const QUESTION_KEY_RE = /^Q[0-5][0-9](#[0-9]+)?$/;

// 체류시간 스냅샷(timing) → beagu_survey_integrity_signals_v1 저장용 문항별 신호 배열
export function timingSignalsFrom(timing) {
  if (!timing || typeof timing !== "object" || Array.isArray(timing)) return [];
  const dwell = timing.questionDwellMs && typeof timing.questionDwellMs === "object" ? timing.questionDwellMs : {};
  const changed = timing.questionChangedCounts && typeof timing.questionChangedCounts === "object"
    ? timing.questionChangedCounts
    : {};
  const out = [];
  for (const [rawKey, rawMs] of Object.entries(dwell)) {
    const qKey = String(rawKey || "").trim().toUpperCase();
    if (!QUESTION_KEY_RE.test(qKey)) continue;
    const ms = Number(rawMs);
    if (!Number.isFinite(ms)) continue;
    const stage = stageOfQuestion(qKey);
    out.push({
      question_key: qKey,
      dwell_ms: Math.min(86400000, Math.max(0, Math.round(ms))),
      answer_changed_count: Math.min(100, Math.max(0, Math.round(Number(changed[rawKey] ?? changed[qKey]) || 0))),
      client_reported: timing.client_reported !== false,
      ...(stage != null ? { stage } : {}),
    });
  }
  return out;
}

// DB(beagu_survey_integrity_record_v1)에 저장할 압축 판정 — 원응답·자유서술 원문은 넣지 않는다.
export function verdictForStorage(verdict) {
  const compact = compactVerdictForStorage(verdict);
  return {
    engine_version: INTEGRITY_VERSION,
    integrity_score: compact.integrity_score,
    risk_level: compact.risk_level,
    axis_scores: {
      low_effort: compact.axis_low_effort,
      manipulation: compact.axis_manipulation,
      non_teacher: compact.axis_non_teacher,
    },
    reasons: compact.reasons,
    flags: compact.flags,
  };
}

// 스테이지 제출 전 무결성 판정(+게이트). 실패해도 제출 자체는 막지 않는다(fail-open).
async function runIntegrityGate({ admin, tokenHash, state, school, region = "", timing = null }) {
  const schoolId = school?.school_id ?? state?.school_id ?? null;
  let peers = [];
  if (schoolId) {
    try {
      const since = new Date(Date.now() - INTEGRITY_PEER_WINDOW_MS).toISOString();
      const { data, error } = await admin.rpc("beagu_survey_integrity_peers_v1", {
        p_survey_year: INTEGRITY_SURVEY_YEAR,
        p_school_id: schoolId,
        p_since: since,
        p_limit: 200,
        p_exclude_token_hash: tokenHash,
      });
      const rows = Array.isArray(data) ? data : [];
      if (!error && rows.length > 0) {
        peers = peerRecordsFromRpcRows(rows, {
          catalog: SURVEY_CATALOG,
          surveyYear: INTEGRITY_SURVEY_YEAR,
          school: schoolId,
          schoolType: school?.school_type || "",
          region: region || "",
        });
      }
    } catch (_) {
      peers = [];
    }
  }
  const record = buildSelfSurveyRecord({
    sessionId: state?.session_id || null,
    surveyYear: INTEGRITY_SURVEY_YEAR,
    school: schoolId || "",
    schoolType: school?.school_type || "",
    region: region || "",
    answers: state?.answers || {},
    catalog: SURVEY_CATALOG,
    timing: timing || null,
    submittedAt: new Date().toISOString(),
  });
  const { verdict } = evaluateSubmission({ record, peers });
  const gate = decideStageGate(verdict);
  return { verdict, gate };
}

export function isSurveyAction(action) {
  return typeof action === "string" && SURVEY_ACTIONS.includes(action);
}

function normalizeSchoolId(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toUpperCase();
  return /^[A-Z0-9]{7}$/.test(s) ? s : null;
}

function readState(data) {
  const src = data && typeof data === "object" ? data : {};
  const s = src.session && typeof src.session === "object" ? src.session : src;
  const answers = s.answers && typeof s.answers === "object" && !Array.isArray(s.answers) ? s.answers : {};
  const completions = Array.isArray(s.stage_completions)
    ? s.stage_completions
    : Array.isArray(s.completed_stages)
      ? s.completed_stages.map((stage) => ({ stage, points_awarded: 0 }))
      : [];
  const completed_stages = [];
  const awardedByStage = {};
  for (const c of completions) {
    const n = Number(c?.stage);
    if (Number.isInteger(n) && n >= 1 && n <= LAST_STAGE && !completed_stages.includes(n)) {
      completed_stages.push(n);
      awardedByStage[n] = Number(c?.points_awarded ?? 0) || 0;
    }
  }
  return {
    session_id: s.session_id ?? src.session_id ?? null,
    current_stage: Number(s.current_stage ?? src.current_stage ?? 1),
    highest_completed_stage: Number(s.highest_stage_completed ?? src.highest_completed_stage ?? 0),
    school_id: s.school_id ?? src.school_id ?? null,
    answers,
    completed_stages,
    awardedByStage,
    personal_code: s.personal_code ?? src.participation_code ?? null,
    status: s.status ?? src.status ?? null,
    total_points: Number(src.points?.total ?? src.total_points ?? 0) || 0,
    level: Number(src.points?.level ?? src.level ?? 0) || 0,
  };
}

function stateBody(state) {
  return {
    session_id: state.session_id,
    current_stage: state.current_stage,
    highest_completed_stage: state.highest_completed_stage,
    school_id: state.school_id,
    // v2.02.03: 이어하기(resume_session) 응답에도 회원번호를 담아, 브라우저가 세션 없이 회원증을 다시 열 수 있게 한다.
    personal_code: state.personal_code ?? null,
    answers: state.answers,
    completed_stages: state.completed_stages,
    stages: SURVEY_STAGES,
    progress: computeSurveyProgress(state.answers, state.completed_stages, state.awardedByStage),
  };
}

export function createSurveyHandler({ admin, hash }) {
  return async function handleSurveyAction(body, { sessionToken = "", levelToken = "" } = {}) {
    const action = String(body?.action || "");
    if (!isSurveyAction(action)) {
      return { status: 400, body: { error: "INVALID_ACTION" } };
    }

    let tokenHash = /^[a-f0-9]{32,128}$/i.test(sessionToken) ? await hash(sessionToken) : null;
    const levelDigest = /^[a-f0-9]{64}$/i.test(levelToken) ? await hash(levelToken) : null;

    // v2.02.33a(석담님 2026-12-28): 다른 브라우저·기기에서 회원번호로 로그인해 들어온 경우 — 이 브라우저의 설문 토큰 해시로
    // 세션을 찾지 못하면 로그인 회원(member_id)의 진행 중 설문 세션을 찾아 그 응답 토큰 해시로 RPC 를 부른다.
    // SQL 후보 beagu_survey_resolve_session_token_v1 이 미적용이면 RPC 가 실패해 기존 tokenHash 로 안전하게 폴백한다.
    if (tokenHash && levelDigest && (action === "set_school" || action === "save_answer" || action === "submit_stage")) {
      try {
        const { data: resolved, error: resolveError } = await admin.rpc("beagu_survey_resolve_session_token_v1", {
          p_token_hash: tokenHash,
          p_level_token_hash: levelDigest,
          p_survey_year: 2026,
        });
        if (!resolveError && resolved && resolved.ok === true && typeof resolved.token_hash === "string" && /^[a-f0-9]{64}$/.test(resolved.token_hash)) {
          tokenHash = resolved.token_hash;
        }
      } catch (_) {
        // fail-open: 해석 실패 시 이 브라우저의 설문 토큰 해시로 기존 흐름을 쓴다.
      }
    }

    if (action === "start") {
      if (!tokenHash) return { status: 400, body: { error: "SESSION_TOKEN_REQUIRED" } };
      const inviteCode = typeof body.invite_code === "string" ? body.invite_code.trim().toUpperCase() : null;
      const deviceHash = typeof body.device_hash === "string" && body.device_hash.length <= 128
        ? body.device_hash.trim()
        : null;
      const { data, error } = await admin.rpc("beagu_survey_start_v1", {
        p_token_hash: tokenHash,
        p_device_hash: deviceHash,
        p_level_token_hash: levelDigest,
        p_invite_code: inviteCode || null,
        p_survey_year: 2026,
      });
      if (error) return { status: 503, body: { error: "SURVEY_START_UNAVAILABLE" } };
      if (data?.error) return { status: 400, body: { error: data.error } };
      return { status: 200, body: stateBody(readState(data)) };
    }

    if (!tokenHash) {
      return { status: 401, body: { error: "SURVEY_SESSION_REQUIRED" } };
    }

    if (action === "resume_session") {
      const { data, error } = await admin.rpc("beagu_survey_state_v1", {
        p_token_hash: tokenHash,
        p_survey_year: 2026,
        p_level_token_hash: levelDigest,
      });
      if (error) return { status: 503, body: { error: "SURVEY_RESUME_UNAVAILABLE" } };
      if (!data || data.error === "SESSION_NOT_FOUND" || data.ok === false) {
        return { status: 404, body: { error: "SESSION_NOT_FOUND" } };
      }
      return { status: 200, body: stateBody(readState(data)) };
    }

    if (action === "set_school") {
      const schoolId = normalizeSchoolId(body.school_id);
      if (!schoolId) return { status: 400, body: { error: "INVALID_SCHOOL_ID" } };
      const { data, error } = await admin.rpc("beagu_survey_set_school_v1", {
        p_token_hash: tokenHash,
        p_school_id: schoolId,
        p_survey_year: 2026,
      });
      if (error) return { status: 503, body: { error: "SURVEY_SCHOOL_UNAVAILABLE" } };
      if (data?.error) {
        const status = data.error === "SESSION_NOT_FOUND" ? 404 : data.error === "STAGE_LOCKED" ? 409 : 400;
        return { status, body: { error: data.error } };
      }
      return { status: 200, body: { school_id: schoolId, updated: true } };
    }

    if (action === "save_answer") {
      const qKey = typeof body.question_key === "string" ? body.question_key.trim().toUpperCase() : "";
      const rawValue = body.value ?? null;
      const v = validateQuestionAnswer(qKey, rawValue);
      if (!v.ok) return { status: 400, body: { error: "INVALID_ANSWER", reason: v.error } };
      const { data, error } = await admin.rpc("beagu_survey_save_answer_v1", {
        p_token_hash: tokenHash,
        p_question_id: qKey,
        p_answer: v.value,
        p_survey_year: 2026,
      });
      if (error) return { status: 503, body: { error: "SURVEY_SAVE_UNAVAILABLE" } };
      if (data?.error) {
        const status = data.error === "SESSION_NOT_FOUND" ? 404 : 400;
        return { status, body: { error: data.error } };
      }
      const subjective = SUBJECTIVE_QUESTIONS[qKey]
        ? scoreSubjectiveAnswer(v.value || "", { prompt: SUBJECTIVE_QUESTIONS[qKey].question })
        : null;
      // 체류시간·변경 횟수 보조 신호 기록(실패해도 답변 저장은 유지)
      const sigTiming = body?.timing && typeof body.timing === "object" && !Array.isArray(body.timing) ? body.timing : null;
      if (sigTiming) {
        const dwellMs = Number(sigTiming.dwell_ms);
        const changedCount = Number(sigTiming.answer_changed_count);
        try {
          await admin.rpc("beagu_survey_integrity_signal_v1", {
            p_token_hash: tokenHash,
            p_stage: stageOfQuestion(qKey),
            p_question_key: qKey,
            p_dwell_ms: Number.isFinite(dwellMs) ? Math.max(0, Math.round(dwellMs)) : 0,
            p_changed_count: Number.isFinite(changedCount) ? Math.max(0, Math.round(changedCount)) : 0,
            p_client_reported: sigTiming.client_reported !== false,
            p_survey_year: INTEGRITY_SURVEY_YEAR,
          });
        } catch (_) {
          // fail-open: 보조 신호 기록 실패는 응답 흐름을 막지 않는다.
        }
      }
      return { status: 200, body: { question_key: qKey, saved: true, subjective } };
    }

    if (action === "submit_stage") {
      const stageNum = Number(body.stage);
      if (!Number.isInteger(stageNum) || stageNum < 1 || stageNum > LAST_STAGE) {
        return { status: 400, body: { error: "INVALID_STAGE" } };
      }
      const stageSpec = SURVEY_STAGES.find((s) => s.stage === stageNum);
      const answers = body.answers && typeof body.answers === "object" && !Array.isArray(body.answers)
        ? body.answers
        : {};
      const schoolId = body.school_id ? normalizeSchoolId(body.school_id) : null;

      if (stageNum === 1 && !schoolId) {
        return { status: 400, body: { error: "SCHOOL_REQUIRED_IN_STAGE_1" } };
      }
      const check = validateStagePayload(stageNum, answers, schoolId);
      if (!check.ok) {
        return {
          status: 400,
          body: {
            error: "STAGE_INCOMPLETE",
            reason: check.error,
            missing: check.missing || (check.question ? [check.question] : []),
            invalid: check.invalid || [],
          },
        };
      }

      // 서버 저장소(자동 저장)에 이번 스테이지 응답을 확정 저장한 뒤 제출한다.
      if (stageNum === 1) {
        const { data, error } = await admin.rpc("beagu_survey_set_school_v1", {
          p_token_hash: tokenHash,
          p_school_id: schoolId,
          p_survey_year: 2026,
        });
        if (error) return { status: 503, body: { error: "SURVEY_SCHOOL_UNAVAILABLE" } };
        if (data?.error && data.error !== "STAGE_LOCKED") {
          return { status: data.error === "SESSION_NOT_FOUND" ? 404 : 400, body: { error: data.error } };
        }
      }
      for (const qKey of stageSpec.questions) {
        const value = Object.prototype.hasOwnProperty.call(check.answers, qKey) ? check.answers[qKey] : null;
        const { data, error } = await admin.rpc("beagu_survey_save_answer_v1", {
          p_token_hash: tokenHash,
          p_question_id: qKey,
          p_answer: value,
          p_survey_year: 2026,
        });
        if (error) return { status: 503, body: { error: "SURVEY_SAVE_UNAVAILABLE" } };
        if (data?.error) {
          const status = data.error === "SESSION_NOT_FOUND" ? 404 : 400;
          return { status, body: { error: data.error } };
        }
      }

      // 스테이지 제출 전 무결성 판정: 누적 응답 + 같은 학교 최근 30분 동료 응답으로 평가한다.
      const submitTiming = body?.timing && typeof body.timing === "object" && !Array.isArray(body.timing) ? body.timing : null;
      let integrityVerdict = null;
      let integrityGate = decideStageGate({ risk_level: "normal" });
      try {
        let fullState = { session_id: null, school_id: schoolId, answers: {} };
        try {
          const { data: stateData, error: stateError } = await admin.rpc("beagu_survey_state_v1", {
            p_token_hash: tokenHash,
            p_survey_year: INTEGRITY_SURVEY_YEAR,
          });
          if (!stateError && stateData && stateData.ok !== false && !stateData.error) {
            fullState = readState(stateData);
          }
        } catch (_) {
          // 상태 조회 실패 시 이번 스테이지 응답만으로 평가한다.
        }
        const mergedAnswers = { ...(fullState.answers || {}) };
        for (const qKey of stageSpec.questions) {
          if (Object.prototype.hasOwnProperty.call(check.answers, qKey)) mergedAnswers[qKey] = check.answers[qKey];
        }
        const result = await runIntegrityGate({
          admin,
          tokenHash,
          state: {
            session_id: fullState.session_id,
            school_id: fullState.school_id || schoolId,
            answers: mergedAnswers,
          },
          school: { school_id: fullState.school_id || schoolId },
          timing: submitTiming,
        });
        integrityVerdict = result.verdict;
        integrityGate = result.gate;
      } catch (_) {
        // fail-open: 무결성 판정 실패 시 기본 적립 경로로 진행한다.
      }

      const { data, error } = await admin.rpc("beagu_survey_submit_stage_v1", {
        p_token_hash: tokenHash,
        p_stage: stageNum,
        p_survey_year: INTEGRITY_SURVEY_YEAR,
        p_integrity_gate: integrityGate.action,
      });
      if (error) return { status: 503, body: { error: "SURVEY_SUBMIT_UNAVAILABLE" } };
      if (data?.error) {
        const status = data.error === "SESSION_NOT_FOUND"
          ? 404
          : (data.error === "ALREADY_SUBMITTED" || data.error === "SESSION_COMPLETED" || data.error === "STAGE_MISMATCH")
            ? 409
            : 400;
        return { status, body: { error: data.error, missing: data.missing || [] } };
      }

      // 판정·신호 저장(제출 응답이 완료된 뒤에도 항상 기록). 실패해도 성공 응답은 유지한다.
      if (integrityVerdict) {
        try {
          await admin.rpc("beagu_survey_integrity_record_v1", {
            p_token_hash: tokenHash,
            p_stage: stageNum,
            p_verdict: verdictForStorage(integrityVerdict),
            p_gate_action: integrityGate.action,
            p_signals: timingSignalsFrom(submitTiming),
            p_survey_year: INTEGRITY_SURVEY_YEAR,
          });
        } catch (_) {
          // fail-open
        }
      }

      const state = readState(data);
      const awarded = Number(data?.awarded_points ?? data?.delta_total_points ?? check.points ?? 0) || 0;
      return {
        status: 200,
        body: {
          stage: stageNum,
          awarded_points: awarded,
          total_points: Number(data?.points?.total ?? data?.total_points ?? state.total_points ?? 0) || 0,
          level: Number(data?.points?.level ?? data?.level ?? state.level ?? 0) || 0,
          next_stage: stageNum < LAST_STAGE ? stageNum + 1 : null,
          participation_code: state.personal_code ?? data?.participation_code ?? null,
          level_up: data?.level_up === true,
          award_outcome: data?.award_outcome ?? null,
          already_completed: data?.already_completed === true,
          subjective: check.subjective ?? null,
          // 내부 코드·사유는 클라이언트에 노출하지 않는다.
          integrity: {
            status: integrityGate.integrity_status,
            risk_level: integrityVerdict ? integrityVerdict.risk_level : "normal",
            score: integrityVerdict ? integrityVerdict.integrity_score : 0,
          },
        },
      };
    }

    return { status: 400, body: { error: "INVALID_ACTION" } };
  };
}
