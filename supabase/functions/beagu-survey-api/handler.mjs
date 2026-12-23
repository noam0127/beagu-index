import {
  SURVEY_STAGES,
  validateQuestionAnswer,
  validateStagePayload,
  computeSurveyProgress,
} from "./core.mjs";

export const SURVEY_ACTIONS = Object.freeze([
  "start",
  "resume_session",
  "set_school",
  "save_answer",
  "submit_stage",
]);

export function isSurveyAction(action) {
  return typeof action === "string" && SURVEY_ACTIONS.includes(action);
}

function normalizeSchoolId(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toUpperCase();
  return /^[A-Z0-9]{7}$/.test(s) ? s : null;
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
        p_level_digest: levelDigest,
        p_invite_code: inviteCode || null,
      });
      if (error) return { status: 503, body: { error: "SURVEY_START_UNAVAILABLE" } };
      if (data?.error) return { status: 400, body: { error: data.error } };
      return {
        status: 200,
        body: {
          session_id: data.session_id,
          current_stage: data.current_stage ?? 1,
          highest_completed_stage: data.highest_completed_stage ?? 0,
          school_id: data.school_id ?? null,
          stages: SURVEY_STAGES,
          progress: computeSurveyProgress(data.answers || {}, data.completed_stages || []),
        },
      };
    }

    if (!tokenHash) {
      return { status: 401, body: { error: "SURVEY_SESSION_REQUIRED" } };
    }

    if (action === "resume_session") {
      const { data, error } = await admin.rpc("beagu_survey_resume_v1", {
        p_token_hash: tokenHash,
      });
      if (error) return { status: 503, body: { error: "SURVEY_RESUME_UNAVAILABLE" } };
      if (!data || data.error === "SESSION_NOT_FOUND") {
        return { status: 404, body: { error: "SESSION_NOT_FOUND" } };
      }
      return {
        status: 200,
        body: {
          session_id: data.session_id,
          current_stage: data.current_stage ?? 1,
          highest_completed_stage: data.highest_completed_stage ?? 0,
          school_id: data.school_id ?? null,
          answers: data.answers || {},
          completed_stages: data.completed_stages || [],
          stages: SURVEY_STAGES,
          progress: computeSurveyProgress(data.answers || {}, data.completed_stages || []),
        },
      };
    }

    if (action === "set_school") {
      const schoolId = normalizeSchoolId(body.school_id);
      if (!schoolId) return { status: 400, body: { error: "INVALID_SCHOOL_ID" } };
      const { data, error } = await admin.rpc("beagu_survey_set_school_v1", {
        p_token_hash: tokenHash,
        p_school_id: schoolId,
      });
      if (error) return { status: 503, body: { error: "SURVEY_SCHOOL_UNAVAILABLE" } };
      if (data?.error) {
        const status = data.error === "SESSION_NOT_FOUND" ? 404 : data.error === "STAGE1_ALREADY_SUBMITTED" ? 409 : 400;
        return { status, body: { error: data.error } };
      }
      return { status: 200, body: { school_id: schoolId, updated: true } };
    }

    if (action === "save_answer") {
      const qKey = typeof body.question_key === "string" ? body.question_key.trim().toUpperCase() : "";
      const v = validateQuestionAnswer(qKey, body.value ?? null);
      if (!v.ok) return { status: 400, body: { error: "INVALID_ANSWER", reason: v.reason } };
      const { data, error } = await admin.rpc("beagu_survey_save_answer_v1", {
        p_token_hash: tokenHash,
        p_question_key: qKey,
        p_value: body.value ?? null,
      });
      if (error) return { status: 503, body: { error: "SURVEY_SAVE_UNAVAILABLE" } };
      if (data?.error) {
        const status = data.error === "SESSION_NOT_FOUND" ? 404 : 400;
        return { status, body: { error: data.error } };
      }
      return { status: 200, body: { question_key: qKey, saved: true } };
    }

    if (action === "submit_stage") {
      const stageNum = Number(body.stage);
      if (!Number.isInteger(stageNum) || stageNum < 1 || stageNum > 4) {
        return { status: 400, body: { error: "INVALID_STAGE" } };
      }
      const answers = body.answers && typeof body.answers === "object" && !Array.isArray(body.answers)
        ? body.answers
        : {};
      const schoolId = body.school_id ? normalizeSchoolId(body.school_id) : null;
      const check = validateStagePayload(stageNum, answers, schoolId);
      if (!check.ok) {
        return { status: 400, body: { error: "STAGE_INCOMPLETE", missing: check.missing || [], invalid: check.invalid || [] } };
      }
      const { data, error } = await admin.rpc("beagu_survey_submit_stage_v1", {
        p_token_hash: tokenHash,
        p_stage: stageNum,
        p_school_id: schoolId,
        p_answers: answers,
      });
      if (error) return { status: 503, body: { error: "SURVEY_SUBMIT_UNAVAILABLE" } };
      if (data?.error) {
        const status = data.error === "SESSION_NOT_FOUND" ? 404 : data.error === "ALREADY_SUBMITTED" ? 409 : 400;
        return { status, body: { error: data.error } };
      }
      return {
        status: 200,
        body: {
          stage: stageNum,
          awarded_points: data.awarded_points ?? 0,
          total_points: data.total_points ?? 0,
          level: data.level ?? 0,
          next_stage: stageNum < 4 ? stageNum + 1 : null,
          participation_code: data.participation_code ?? null,
        },
      };
    }

    return { status: 400, body: { error: "INVALID_ACTION" } };
  };
}
