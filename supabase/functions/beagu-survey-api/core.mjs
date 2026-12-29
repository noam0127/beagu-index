import { catalog } from "../_shared/questionnaire-2026.mjs";

// v2.01.60: 자체설문 전용 카탈로그 — 운영 DB(beagu_private.survey_question_catalog_v1)와 같은 모양으로 맞춘다.
// 공식 2026 결과 파이프라인이 쓰는 questionnaire-2026.mjs(원문)는 건드리지 않는다.
const SELF_SURVEY_OVERRIDES = Object.freeze({
  Q27: Object.freeze({
    rows: Object.freeze([
      "주간학습안내를 정기적으로 작성한다",
      "주간학습안내를 관리자에게 결재받는다",
      "조퇴 결재선에 학년부장이 포함된다",
      "학교가 정한 토요일 근무가 있다",
      "교사가 교문 교통지도·주차지도를 맡는다",
    ]),
  }),
  Q45: Object.freeze({
    grid_multiple: true,
    rows: Object.freeze([
      "일반 정수기(얼음 기능 없음)",
      "얼음정수기",
      "냉장고",
      "전자레인지",
      "커피머신",
      "안마의자",
      "운동 기구",
      "흑백 전용 프린터(복합기 제외)",
      "컬러프린터(복합기 제외)",
      "복합기",
      "교사용 와이파이(안정적으로 연결되는 공간)",
      "교사용 와이파이(연결이 자주 끊기거나 불안정한 공간)",
      "녹음 가능한 학교 제공 업무용 전화",
    ]),
  }),
});
export const SURVEY_CATALOG = Object.freeze(
  Object.fromEntries(
    Object.entries(catalog).map(([key, spec]) => {
      const ov = SELF_SURVEY_OVERRIDES[key];
      if (!ov) return [key, spec];
      return [key, Object.freeze({ ...spec, ...ov, options: spec.options || [], columns: spec.columns || [], rows: ov.rows || spec.rows || [] })];
    }),
  ),
);

// 2026 자체설문은 6스테이지다(v2.02.37c: 4단계 Q38~Q50을 4·5단계로 분할 · 총점 320 동일).
//   1~4스테이지: 객관식(단일·시간·복수·그리드) 고정 포인트 (+100 / +30 / +35 / +35 = 200pt → Lv.2)
//   5스테이지: 학교문화 종합 2 (Q45~Q50, 20pt)
//   6스테이지: 주관식 자유서술(Q51, 비공개) — 입력량(글자 수)과 질(구체성·충실도)에 따른 차등 포인트
//              (0 / +30 / +70 / +120pt, 최대 +120pt)
export const SUBJECTIVE_MAX_CHARS = 2000;
export const SUBJECTIVE_MIN_CHARS = 20;
export const SUBJECTIVE_MAX_POINTS = 120;

export const SUBJECTIVE_TIERS = Object.freeze([
  Object.freeze({ key: "invalid", label: "무효·성의 없음", points: 0, min_chars: 0 }),
  Object.freeze({ key: "basic", label: "기본 참여", points: 30, min_chars: 30 }),
  Object.freeze({ key: "faithful", label: "충실 서술", points: 70, min_chars: 100 }),
  Object.freeze({ key: "deep", label: "심층·고품질", points: 120, min_chars: 250 }),
]);

export const SUBJECTIVE_Q51_SPEC = Object.freeze({
  question: "학교 교직문화에 관해 자유롭게 남기고 싶은 이야기가 있으신가요?",
  description:
    "6스테이지 「현장의 목소리」 주관식 문항입니다. 이 항목은 비공개로 보관되며 외부에 그대로 노출되지 않습니다. 공백 제외 30자 이상이면 +30pt, 100자 이상 구체적 맥락이면 +70pt, 250자 이상 사례·원인·조언이 담기면 최대 +120pt가 지급됩니다. 건너뛰고 0pt로 제출할 수도 있습니다.",
  optional: true,
  is_private: true,
  max_length: SUBJECTIVE_MAX_CHARS,
});

export const SUBJECTIVE_QUESTIONS = Object.freeze({
  Q51: SUBJECTIVE_Q51_SPEC,
});

// 70pt(충실 서술) 이상에서 요구하는 구체적 맥락 키워드 6범주
export const SUBJECTIVE_CONTEXT_PATTERNS = Object.freeze({
  atmosphere: /분위기|문화|관행|소통|회식|친목|화목|경직|딱딱|자유롭|편안|어색|배려|존중|눈치|갈등|관계|팀워크/gu,
  workload: /업무|일과|수업|시수|잡무|행정|업무량|분장|행사|야근|초과|복무|연가|조퇴|출장|공문|결재|당번|방학/gu,
  administrator: /교장|교감|관리자|리더|부장|행정실|교무실|권위|위계|지시|승인/gu,
  colleagues: /동료|선생님|교사|후배|선배|학년|동학년|신규|전입|저경력|초임|함께|서로/gu,
  environment: /시설|공간|주차|화장실|급식|냉난방|에어컨|난방|복지|휴게|연구실|컴퓨터|환경|장비|물품/gu,
  students_parents: /학생|학급|아이들|학부모|민원|상담|생활지도/gu,
});

// 120pt(심층·고품질)에서 요구하는 서술 질 지표 4범주 (2범주 이상 필요)
export const SUBJECTIVE_QUALITY_PATTERNS = Object.freeze({
  cause: /때문|왜냐|원인|덕분|탓|그래서|따라서|그런데|그러나|하지만|그래도|덕에|경향|영향/gu,
  contrast: /장점|단점|좋은 점|나쁜 점|좋은점|나쁜점|반면|다만|한편|문제는|문제점|개선|아쉽|불편|편리|혜택|효과|위험|부담/gu,
  example: /예를 들어|예컨대|사례|실제로|당시|하루|아침|출근|예:|[0-9]+년|[0-9]+개월|[0-9]+월|[0-9]+학기|[0-9]+명/gu,
  advice: /조언|추천|팁|해 주고 싶|해주고 싶|알려 주|알려주|도움|적응|준비하면|처음 오|처음오|새로 오|새로오|신규 선생|전입 선생|초임|저경력|제안|바란다|바래요/gu,
});

const INVALID_REASON_LABELS = Object.freeze({
  EMPTY: "입력 없음",
  TOO_SHORT: "20자 미만",
  TOO_LONG: "2,000자 초과",
  REPETITIVE_CHAR: "같은 글자 반복",
  REPETITIVE_RUN: "같은 글자 연속 반복",
  REPETITIVE_BLOCK: "같은 패턴 반복",
  REPETITIVE_TOKEN: "같은 단어 반복",
  REPETITIVE_SENTENCE: "같은 문장 반복",
  MEANINGLESS_CONTENT: "의미 없는 자모·숫자 나열",
  NO_SENTENCE: "문장 형태 아님",
  COPIED_PROMPT: "질문 문구 복사",
  BELOW_BASIC: "30자 미만",
});

export function subjectiveReasonLabel(reason) {
  return INVALID_REASON_LABELS[reason] || reason || "";
}

function matchedKeywords(text, re) {
  const out = new Set();
  const matches = text.match(re) || [];
  for (const m of matches) out.add(m);
  return [...out];
}

function compactText(text) {
  return text.replace(/\s+/gu, "");
}

function isPromptCopy(text, prompt) {
  if (!prompt) return false;
  const t = compactText(text);
  const p = compactText(String(prompt));
  if (!p) return false;
  if (t === p) return true;
  const head = Array.from(p).slice(0, Math.min(16, p.length)).join("");
  return head.length >= 8 && t.includes(head) && t.length <= p.length + 20;
}

function detectInvalid(text, chars, compact, prompt) {
  if (chars === 0) return "EMPTY";
  if (chars < SUBJECTIVE_MIN_CHARS) return "TOO_SHORT";
  if (isPromptCopy(text, prompt)) return "COPIED_PROMPT";

  const tokens = text.split(/\s+/u).filter(Boolean);

  if (new Set(compact).size / chars < 0.12) return "REPETITIVE_CHAR";
  if (/(.)\1{4,}/u.test(compact)) return "REPETITIVE_RUN";
  if (/^(.{1,6})\1{3,}$/u.test(compact)) return "REPETITIVE_BLOCK";
  if (tokens.length >= 6) {
    const uniq = new Set(tokens.map((t) => t.replace(/[^\p{L}\p{N}]/gu, ""))).size;
    if (uniq / tokens.length < 0.3) return "REPETITIVE_TOKEN";
  }
  const sentences = text
    .split(/[.!?。？！\n]+/u)
    .map((s) => s.replace(/\s+/gu, ""))
    .filter((s) => s.length >= 5);
  if (sentences.length >= 2 && new Set(sentences).size / sentences.length < 0.6) {
    return "REPETITIVE_SENTENCE";
  }

  const letters = (text.match(/[가-힣A-Za-z]/gu) || []).length;
  if (letters < Math.max(10, Math.floor(chars * 0.4))) return "MEANINGLESS_CONTENT";

  const goodTokens = tokens.filter((t) => (t.match(/[가-힣A-Za-z0-9]/gu) || []).length >= 2);
  const hasEnding = /(요|다|음|함|죠|네|지|까|면|고|며|서|든|니까|습니다|ㅂ니다|니다)[.!?…~)]?$/u.test(text);
  const hasPunct = /[.!?。？！]/.test(text);
  if (!(goodTokens.length >= 3 && (hasEnding || hasPunct || goodTokens.length >= 5))) return "NO_SENTENCE";
  return null;
}

/**
 * 6스테이지 주관식 응답의 예상 포인트를 계산한다. (프론트·서버 공통 규칙)
 * - 무효/성의 없음: 0pt
 * - 기본 참여: 공백 제외 30자 이상 + 의미 있는 문장 → +30pt
 * - 충실 서술: 공백 제외 100자 이상 + 구체적 맥락(2범주 이상 또는 키워드 3개 이상) → +70pt
 * - 심층·고품질: 공백 제외 250자 이상 + 맥락 3범주 이상 + 질 지표 2범주 이상 → +120pt
 */
export function scoreSubjectiveAnswer(raw, options = {}) {
  const prompt = options.prompt === undefined ? SUBJECTIVE_Q51_SPEC.question : options.prompt;
  const text = typeof raw === "string" ? raw.replace(/\r\n?/gu, "\n").trim() : "";
  const compact = compactText(text);
  const chars = Array.from(compact).length;

  const base = {
    chars,
    max_points: SUBJECTIVE_MAX_POINTS,
    tier: "invalid",
    tierKey: "invalid",
    tierLabel: SUBJECTIVE_TIERS[0].label,
    points: 0,
    reason: null,
    reasonLabel: "",
    categories: [],
    contextHits: 0,
    qualityMarkers: 0,
    qualityMarkerKeys: [],
    next: null,
  };

  if (chars > SUBJECTIVE_MAX_CHARS) {
    return { ...base, reason: "TOO_LONG", reasonLabel: INVALID_REASON_LABELS.TOO_LONG };
  }
  const invalidReason = detectInvalid(text, chars, compact, prompt);
  if (invalidReason) {
    const next = { key: "basic", label: SUBJECTIVE_TIERS[1].label, points: 30, charsNeeded: Math.max(0, 30 - chars) };
    return { ...base, reason: invalidReason, reasonLabel: INVALID_REASON_LABELS[invalidReason] || invalidReason, next };
  }

  const categories = [];
  let contextHits = 0;
  for (const [key, re] of Object.entries(SUBJECTIVE_CONTEXT_PATTERNS)) {
    const found = matchedKeywords(text, re);
    if (found.length > 0) {
      categories.push(key);
      contextHits += found.length;
    }
  }
  const qualityMarkerKeys = [];
  for (const [key, re] of Object.entries(SUBJECTIVE_QUALITY_PATTERNS)) {
    if (matchedKeywords(text, re).length > 0) qualityMarkerKeys.push(key);
  }

  let tierKey = "invalid";
  let points = 0;
  if (chars >= 30) {
    tierKey = "basic";
    points = 30;
  }
  if (chars >= 100 && (categories.length >= 2 || contextHits >= 3)) {
    tierKey = "faithful";
    points = 70;
  }
  if (chars >= 250 && categories.length >= 3 && qualityMarkerKeys.length >= 2) {
    tierKey = "deep";
    points = 120;
  }

  const tier = SUBJECTIVE_TIERS.find((t) => t.key === tierKey);
  let next = null;
  if (tierKey === "invalid") {
    next = { key: "basic", label: SUBJECTIVE_TIERS[1].label, points: 30, charsNeeded: Math.max(0, 30 - chars) };
  } else if (tierKey === "basic") {
    next = {
      key: "faithful",
      label: SUBJECTIVE_TIERS[2].label,
      points: 70,
      charsNeeded: Math.max(0, 100 - chars),
      needsContext: !(categories.length >= 2 || contextHits >= 3),
    };
  } else if (tierKey === "faithful") {
    next = {
      key: "deep",
      label: SUBJECTIVE_TIERS[3].label,
      points: 120,
      charsNeeded: Math.max(0, 250 - chars),
      needsContext: categories.length < 3,
      needsMarkers: qualityMarkerKeys.length < 2,
    };
  }

  return {
    ...base,
    tier: tierKey,
    tierKey,
    tierLabel: tier.label,
    points,
    reason: tierKey === "invalid" ? "BELOW_BASIC" : "OK",
    reasonLabel: tierKey === "invalid" ? INVALID_REASON_LABELS.BELOW_BASIC : "",
    categories,
    contextHits,
    qualityMarkers: qualityMarkerKeys.length,
    qualityMarkerKeys,
    next,
  };
}

export const SURVEY_STAGES = Object.freeze([
  Object.freeze({
    stage: 1,
    title: "1단계 · 필수 핵심 문항",
    required: true,
    points: 100,
    points_mode: "fixed",
    questions: Object.freeze(["Q01","Q02","Q03","Q04","Q05","Q06","Q07","Q08","Q09","Q10","Q11","Q12","Q13"]),
  }),
  Object.freeze({
    stage: 2,
    title: "2단계 · 근무 리듬과 업무",
    required: false,
    points: 30,
    points_mode: "fixed",
    questions: Object.freeze(["Q14","Q15","Q16","Q17","Q18","Q19","Q20","Q21","Q22","Q23","Q24","Q25","Q26","Q27"]),
  }),
  Object.freeze({
    stage: 3,
    title: "3단계 · 민원·지원·행사",
    required: false,
    points: 35,
    points_mode: "fixed",
    questions: Object.freeze(["Q28","Q29","Q30","Q31","Q32","Q33","Q34","Q35","Q36","Q37"]),
  }),
  Object.freeze({
    stage: 4,
    title: "4단계 · 학교문화 (1)",
    required: false,
    points: 15,
    points_mode: "fixed",
    questions: Object.freeze(["Q38","Q39","Q40","Q41","Q42","Q43","Q44"]),
  }),
  Object.freeze({
    stage: 5,
    title: "5단계 · 학교문화 · 종합 (2)",
    required: false,
    points: 20,
    points_mode: "fixed",
    questions: Object.freeze(["Q45","Q46","Q47","Q48","Q49","Q50"]),
  }),
  Object.freeze({
    stage: 6,
    title: "6단계 · 현장의 목소리 (주관식)",
    required: false,
    points: SUBJECTIVE_MAX_POINTS,
    points_mode: "subjective",
    tiers: SUBJECTIVE_TIERS,
    questions: Object.freeze(["Q51"]),
  }),
]);

export function stageOfQuestion(qKey) {
  for (const s of SURVEY_STAGES) {
    if (s.questions.includes(qKey)) return s.stage;
  }
  return null;
}

export function validateQuestionAnswer(qKey, value) {
  const subjectiveSpec = SUBJECTIVE_QUESTIONS[qKey];
  if (subjectiveSpec) {
    if (value == null || value === "") return { ok: true, value: "" };
    if (typeof value !== "string") return { ok: false, error: `${qKey}_MUST_BE_STRING` };
    if (Array.from(value).length > subjectiveSpec.max_length) return { ok: false, error: `${qKey}_TOO_LONG` };
    return { ok: true, value: value.trim() };
  }
  const spec = SURVEY_CATALOG[qKey];
  if (!spec) return { ok: false, error: "UNKNOWN_QUESTION" };
  if (value == null) return { ok: false, error: "EMPTY_ANSWER" };

  if (spec.kind === "choice") {
    if (typeof value === "string") {
      if (!spec.options.includes(value)) return { ok: false, error: "INVALID_CHOICE_OPTION" };
      return { ok: true, value };
    }
    // '기타' / '그 밖의 요인' 보기 + 선택적 직접입력: { value: "기타", text: "..." }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const v = value.value;
      if (typeof v !== "string" || !spec.options.includes(v)) return { ok: false, error: "INVALID_CHOICE_OPTION" };
      if (Object.prototype.hasOwnProperty.call(value, "text")) {
        const freeAllowed = v === "기타" || v === "그 밖의 요인";
        if (!freeAllowed) return { ok: false, error: "INVALID_CHOICE_TEXT" };
        if (typeof value.text !== "string") return { ok: false, error: "INVALID_CHOICE_TEXT" };
        const text = value.text.trim();
        if (Array.from(text).length > 300) return { ok: false, error: "CHOICE_TEXT_TOO_LONG" };
        if (text) return { ok: true, value: { value: v, text } };
        return { ok: true, value: v };
      }
      return { ok: true, value: v };
    }
    return { ok: false, error: "INVALID_CHOICE_OPTION" };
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
    const multiple = spec.grid_multiple === true || spec.gridMultiple === true;
    const out = {};
    for (const row of spec.rows) {
      const cell = value[row];
      if (multiple) {
        if (!Array.isArray(cell) || cell.length === 0) return { ok: false, error: "INVALID_GRID_CELL", row };
        const dedup = [];
        for (const c of cell) {
          if (typeof c !== "string" || !spec.columns.includes(c)) return { ok: false, error: "INVALID_GRID_CELL", row };
          if (!dedup.includes(c)) dedup.push(c);
        }
        if (dedup.length > 20) return { ok: false, error: "INVALID_GRID_CELL", row };
        out[row] = dedup;
      } else {
        if (typeof cell !== "string" || !spec.columns.includes(cell)) {
          return { ok: false, error: "INVALID_GRID_CELL", row };
        }
        out[row] = cell;
      }
    }
    const keys = Object.keys(value);
    if (keys.length !== spec.rows.length || keys.some((k) => !spec.rows.includes(k))) {
      return { ok: false, error: "INVALID_GRID_CELL", row: keys.find((k) => !spec.rows.includes(k)) || spec.rows[0] };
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
  const missing = [];
  const invalid = [];
  for (const qKey of stageSpec.questions) {
    const isSubjective = Boolean(SUBJECTIVE_QUESTIONS[qKey]);
    if (isSubjective) {
      if (answers[qKey] !== undefined) {
        const res = validateQuestionAnswer(qKey, answers[qKey]);
        if (!res.ok) {
          invalid.push({ question: qKey, error: res.error });
          continue;
        }
        if (res.value) normalized[qKey] = res.value;
      }
      continue;
    }
    if (!(qKey in answers)) {
      missing.push(qKey);
      continue;
    }
    const res = validateQuestionAnswer(qKey, answers[qKey]);
    if (!res.ok) {
      invalid.push({ question: qKey, error: res.error });
      continue;
    }
    normalized[qKey] = res.value;
  }
  if (missing.length > 0 || invalid.length > 0) {
    return {
      ok: false,
      error: missing.length > 0 ? "MISSING_QUESTION" : "INVALID_ANSWER",
      question: missing[0] || invalid[0].question,
      missing,
      invalid,
    };
  }

  if (stageSpec.points_mode === "subjective") {
    const qKey = stageSpec.questions[0];
    const score = scoreSubjectiveAnswer(normalized[qKey] || "", { prompt: SUBJECTIVE_QUESTIONS[qKey].question });
    return {
      ok: true,
      stage: stageNum,
      points: score.points,
      max_points: stageSpec.points,
      answers: normalized,
      subjective: score,
    };
  }

  return { ok: true, stage: stageNum, points: stageSpec.points, max_points: stageSpec.points, answers: normalized };
}

export function computeSurveyProgress(savedAnswers = {}, completedStages = [], awardedByStage = {}) {
  const doneSet = new Set(completedStages.map((s) => Number(s)));
  const awarded = awardedByStage && typeof awardedByStage === "object" ? awardedByStage : {};
  const stages = SURVEY_STAGES.map((s) => {
    const answeredCount = s.questions.filter((q) => savedAnswers[q] !== undefined && savedAnswers[q] !== null && savedAnswers[q] !== "").length;
    const completed = doneSet.has(s.stage);
    const awardedPoints = completed ? (s.points_mode === "subjective" ? Number(awarded[s.stage] ?? awarded[String(s.stage)] ?? 0) : s.points) : 0;
    return {
      stage: s.stage,
      title: s.title,
      required: s.required,
      points: s.points,
      points_mode: s.points_mode,
      total: s.questions.length,
      answered: answeredCount,
      completed,
      awarded_points: awardedPoints,
    };
  });
  const totalPoints = stages.reduce((acc, s) => acc + s.awarded_points, 0);
  return { stages, totalPoints, nextStage: stages.find((s) => !s.completed)?.stage ?? null };
}
