import {
  SURVEY_STAGES,
  SUBJECTIVE_QUESTIONS,
  validateQuestionAnswer,
  validateStagePayload,
  computeSurveyProgress,
  scoreSubjectiveAnswer,
} from "./core.mjs";

export const SURVEY_ACTIONS = Object.freeze([
  "start",
  "resume_session",
  "set_school",
  "save_answer",
  "submit_stage",
]);

const LAST_STAGE = SURVEY_STAGES.length;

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

    const tokenHash = /^[a-f0-9]{32,128}$/i.test(sessionToken) ? await hash(sessionToken) : null;
    const levelDigest = /^[a-f0-9]{64}$/i.test(levelToken) ? await hash(levelToken) : null;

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
        p_answer: rawValue,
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

      const { data, error } = await admin.rpc("beagu_survey_submit_stage_v1", {
        p_token_hash: tokenHash,
        p_stage: stageNum,
        p_survey_year: 2026,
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
        },
      };
    }

    return { status: 400, body: { error: "INVALID_ACTION" } };
  };
}
