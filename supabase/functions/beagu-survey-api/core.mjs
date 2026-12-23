import { catalog } from "../_shared/questionnaire-2026.mjs";

export const SURVEY_STAGES = Object.freeze([
  Object.freeze({
    stage: 1,
    title: "1단계 · 필수 핵심 문항",
    required: true,
    points: 100,
    questions: Object.freeze(["Q01","Q02","Q03","Q04","Q05","Q06","Q07","Q08","Q09","Q10","Q11","Q12","Q13"]),
  }),
  Object.freeze({
    stage: 2,
    title: "2단계 · 근무 리듬과 업무",
    required: false,
    points: 30,
    questions: Object.freeze(["Q14","Q15","Q16","Q17","Q18","Q19","Q20","Q21","Q22","Q23","Q24","Q25","Q26","Q27"]),
  }),
  Object.freeze({
    stage: 3,
    title: "3단계 · 민원·지원·행사",
    required: false,
    points: 35,
    questions: Object.freeze(["Q28","Q29","Q30","Q31","Q32","Q33","Q34","Q35","Q36","Q37"]),
  }),
  Object.freeze({
    stage: 4,
    title: "4단계 · 시설·복지·종합",
    required: false,
    points: 35,
    questions: Object.freeze(["Q38","Q39","Q40","Q41","Q42","Q43","Q44","Q45","Q46","Q47","Q48","Q49","Q50","Q51"]),
  }),
]);

export function stageOfQuestion(qKey) {
  for (const s of SURVEY_STAGES) {
    if (s.questions.includes(qKey)) return s.stage;
  }
  return null;
}

export function validateQuestionAnswer(qKey, value) {
  if (qKey === "Q51") {
    if (value == null || value === "") return { ok: true, value: "" };
    if (typeof value !== "string") return { ok: false, error: "Q51_MUST_BE_STRING" };
    if (value.length > 4000) return { ok: false, error: "Q51_TOO_LONG" };
    return { ok: true, value: value.trim() };
  }
  const spec = catalog[qKey];
  if (!spec) return { ok: false, error: "UNKNOWN_QUESTION" };
  if (value == null) return { ok: false, error: "EMPTY_ANSWER" };

  if (spec.kind === "choice") {
    if (typeof value !== "string" || !spec.options.includes(value)) {
      return { ok: false, error: "INVALID_CHOICE_OPTION" };
    }
    return { ok: true, value };
  }

  if (spec.kind === "time") {
    if (typeof value !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.trim())) {
      return { ok: false, error: "INVALID_TIME_HHMM" };
    }
    return { ok: true, value: value.trim() };
  }

  if (spec.kind === "multi") {
    if (!Array.isArray(value) || value.length === 0) {
      return { ok: false, error: "MULTI_REQUIRES_ARRAY" };
    }
    const dedup = [];
    for (const v of value) {
      if (typeof v !== "string" || !spec.options.includes(v)) {
        return { ok: false, error: "INVALID_MULTI_OPTION" };
      }
      if (!dedup.includes(v)) dedup.push(v);
    }
    return { ok: true, value: dedup };
  }

  if (spec.kind === "grid") {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { ok: false, error: "GRID_REQUIRES_OBJECT" };
    }
    const out = {};
    for (const row of spec.rows) {
      const cell = value[row];
      if (typeof cell !== "string" || !spec.columns.includes(cell)) {
        return { ok: false, error: "INVALID_GRID_CELL", row };
      }
      out[row] = cell;
    }
    return { ok: true, value: out };
  }

  return { ok: false, error: "UNSUPPORTED_KIND" };
}

export function validateStagePayload(stageNum, answers, schoolId) {
  const stageSpec = SURVEY_STAGES.find((s) => s.stage === stageNum);
  if (!stageSpec) return { ok: false, error: "UNKNOWN_STAGE" };
  if (stageNum === 1 && (!schoolId || typeof schoolId !== "string" || !schoolId.trim())) {
    return { ok: false, error: "SCHOOL_REQUIRED_IN_STAGE_1" };
  }
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    return { ok: false, error: "ANSWERS_MUST_BE_OBJECT" };
  }
  const normalized = {};
  for (const qKey of stageSpec.questions) {
    if (qKey === "Q51") {
      if (answers.Q51 !== undefined) {
        const res = validateQuestionAnswer("Q51", answers.Q51);
        if (!res.ok) return { ok: false, error: res.error, question: "Q51" };
        if (res.value) normalized.Q51 = res.value;
      }
      continue;
    }
    if (!(qKey in answers)) {
      return { ok: false, error: "MISSING_QUESTION", question: qKey };
    }
    const res = validateQuestionAnswer(qKey, answers[qKey]);
    if (!res.ok) return { ok: false, error: res.error, question: qKey };
    normalized[qKey] = res.value;
  }
  return { ok: true, stage: stageNum, points: stageSpec.points, answers: normalized };
}

export function computeSurveyProgress(savedAnswers = {}, completedStages = []) {
  const doneSet = new Set(completedStages);
  const stages = SURVEY_STAGES.map((s) => {
    const countable = s.questions.filter((q) => q !== "Q51");
    const answeredCount = countable.filter((q) => savedAnswers[q] !== undefined && savedAnswers[q] !== null).length;
    return {
      stage: s.stage,
      title: s.title,
      required: s.required,
      points: s.points,
      total: countable.length,
      answered: answeredCount,
      completed: doneSet.has(s.stage),
    };
  });
  const totalPoints = stages.reduce((acc, s) => acc + (s.completed ? s.points : 0), 0);
  return { stages, totalPoints, nextStage: stages.find((s) => !s.completed)?.stage ?? null };
}
