import { SURVEY_CATALOG } from "./beagu-survey-catalog-v1.js";

export const STAGE1_QUESTIONS = ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q07", "Q08", "Q09", "Q10", "Q11", "Q12", "Q13"];
export const STAGE2_QUESTIONS = ["Q14", "Q15", "Q16", "Q17", "Q18", "Q19", "Q20", "Q21", "Q22", "Q23", "Q24", "Q25", "Q26", "Q27"];
export const STAGE3_QUESTIONS = ["Q28", "Q29", "Q30", "Q31", "Q32", "Q33", "Q34", "Q35", "Q36", "Q37"];
export const STAGE4_QUESTIONS = ["Q38", "Q39", "Q40", "Q41", "Q42", "Q43", "Q44", "Q45", "Q46", "Q47", "Q48", "Q49", "Q50"];
export const STAGE5_QUESTIONS = ["Q51"];
export const LAST_STAGE = 5;

export const STAGE_DEFS = Object.freeze({
  1: Object.freeze({ stage: 1, title: "1단계 · 필수 핵심 문항", points: 100, pointsMode: "fixed", questions: STAGE1_QUESTIONS }),
  2: Object.freeze({ stage: 2, title: "2단계 · 근무시간 · 복무", points: 30, pointsMode: "fixed", questions: STAGE2_QUESTIONS }),
  3: Object.freeze({ stage: 3, title: "3단계 · 교직원 · 업무분장", points: 35, pointsMode: "fixed", questions: STAGE3_QUESTIONS }),
  4: Object.freeze({ stage: 4, title: "4단계 · 학교문화 · 종합", points: 35, pointsMode: "fixed", questions: STAGE4_QUESTIONS }),
  5: Object.freeze({
    stage: 5,
    title: "5단계 · 현장의 목소리 (주관식)",
    points: 120,
    pointsMode: "subjective",
    questions: STAGE5_QUESTIONS,
  }),
});

const Q51_SPEC = Object.freeze({
  kind: "textarea",
  question: "학교 교직문화에 관해 자유롭게 남기고 싶은 이야기가 있으신가요?",
  description:
    "5스테이지 「현장의 목소리」 주관식 문항입니다. 이 항목은 비공개로 보관되며 외부에 그대로 노출되지 않습니다. 공백 제외 30자 이상이면 배구공 +30개, 100자 이상 구체적 맥락이면 +70개, 250자 이상 사례·원인·조언이 담기면 최대 +120개가 지급됩니다. 건너뛰고 0개로 제출할 수도 있습니다.",
  optional: true,
  private: true,
  maxLength: 2000,
});

const DRAFT_KEY = "beagu_self_survey_draft_v1";
const TOKEN_KEY = "beagu_self_survey_token_v1";
const DEVICE_KEY = "beagu_self_survey_device_v1";

// ---------------------------------------------------------------------
// 응답 체류시간·변경 횟수 추적기 (무결성 탐지 보조 신호, 서버는 참고용으로만 저장)
//   - save_answer: timing: { dwell_ms, answer_changed_count, client_reported: true }
//   - submit_stage: timing: snapshot()
// ---------------------------------------------------------------------
export function createSurveyTimingTracker({ now = () => Date.now() } = {}) {
  let startedAt = null;
  let stage = null;
  let stageStartedAt = null;
  let lastAt = null;
  const stageMs = {};
  const stageCount = {};
  const dwell = {};
  const changed = {};
  let answered = 0;
  const at = (v) => (typeof v === "number" && Number.isFinite(v) ? v : now());
  return {
    openStage(s, when) {
      const t = at(when);
      if (startedAt == null) startedAt = t;
      if (stage != null && stageStartedAt != null) {
        stageMs[stage] = (stageMs[stage] || 0) + Math.max(0, t - stageStartedAt);
      }
      stage = Number(s);
      stageStartedAt = t;
      lastAt = t;
    },
    closeStage(when) {
      const t = at(when);
      if (stage != null && stageStartedAt != null) {
        stageMs[stage] = (stageMs[stage] || 0) + Math.max(0, t - stageStartedAt);
      }
      stage = null;
      stageStartedAt = null;
      lastAt = t;
    },
    mark(key, when) {
      const t = at(when);
      if (startedAt == null) {
        startedAt = t;
        lastAt = t;
      }
      const q = String(key || "");
      const delta = Math.max(0, t - (lastAt ?? t));
      dwell[q] = (dwell[q] || 0) + delta;
      changed[q] = (changed[q] || 0) + 1;
      answered += 1;
      if (stage != null) stageCount[stage] = (stageCount[stage] || 0) + 1;
      lastAt = t;
      return { dwell_ms: delta, total_dwell_ms: dwell[q], answer_changed_count: changed[q] };
    },
    snapshot(when) {
      const t = at(when);
      const stageDurationsMs = { ...stageMs };
      if (stage != null && stageStartedAt != null) {
        stageDurationsMs[stage] = (stageDurationsMs[stage] || 0) + Math.max(0, t - stageStartedAt);
      }
      return {
        totalDurationMs: startedAt == null ? null : Math.max(0, t - startedAt),
        totalQuestions: answered,
        stageDurationsMs,
        stageQuestionCounts: { ...stageCount },
        questionDwellMs: { ...dwell },
        questionChangedCounts: { ...changed },
        client_reported: true,
      };
    },
  };
}

const __sit = createSurveyTimingTracker();

function timingForSave(qKey) {
  const t = __sit.mark(qKey);
  return { dwell_ms: t.dwell_ms, answer_changed_count: t.answer_changed_count, client_reported: true };
}

// ---------------------------------------------------------------------
// 5스테이지 주관식 차등 배구공 (서버 core.mjs / points-system-v1.mjs와 동일 규칙)
// ---------------------------------------------------------------------
export const SUBJECTIVE_MAX_CHARS = 2000;
export const SUBJECTIVE_MIN_CHARS = 20;
export const SUBJECTIVE_MAX_POINTS = 120;

export const SUBJECTIVE_TIERS = Object.freeze([
  Object.freeze({ key: "invalid", label: "무효·성의 없음", points: 0, min_chars: 0 }),
  Object.freeze({ key: "basic", label: "기본 참여", points: 30, min_chars: 30 }),
  Object.freeze({ key: "faithful", label: "충실 서술", points: 70, min_chars: 100 }),
  Object.freeze({ key: "deep", label: "심층·고품질", points: 120, min_chars: 250 }),
]);

const SUBJECTIVE_CONTEXT_PATTERNS = Object.freeze({
  atmosphere: /분위기|문화|관행|소통|회식|친목|화목|경직|딱딱|자유롭|편안|어색|배려|존중|눈치|갈등|관계|팀워크/gu,
  workload: /업무|일과|수업|시수|잡무|행정|업무량|분장|행사|야근|초과|복무|연가|조퇴|출장|공문|결재|당번|방학/gu,
  administrator: /교장|교감|관리자|리더|부장|행정실|교무실|권위|위계|지시|승인/gu,
  colleagues: /동료|선생님|교사|후배|선배|학년|동학년|신규|전입|저경력|초임|함께|서로/gu,
  environment: /시설|공간|주차|화장실|급식|냉난방|에어컨|난방|복지|휴게|연구실|컴퓨터|환경|장비|물품/gu,
  students_parents: /학생|학급|아이들|학부모|민원|상담|생활지도/gu,
});

const SUBJECTIVE_QUALITY_PATTERNS = Object.freeze({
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

function matchedKeywords(text, re) {
  const out = new Set();
  for (const m of text.match(re) || []) out.add(m);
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

export function scoreSubjectiveAnswer(raw, options = {}) {
  const prompt = options.prompt === undefined ? Q51_SPEC.question : options.prompt;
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
    return {
      ...base,
      reason: invalidReason,
      reasonLabel: INVALID_REASON_LABELS[invalidReason] || invalidReason,
      next: { key: "basic", label: SUBJECTIVE_TIERS[1].label, points: 30, charsNeeded: Math.max(0, 30 - chars) },
    };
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

/** 실시간 안내 문구(글자 수·예상 등급·다음 등급까지 남은 것)를 만든다. */
export function buildSubjectiveFeedback(raw, prompt = Q51_SPEC.question) {
  const score = scoreSubjectiveAnswer(raw || "", { prompt });
  let hint = "";
  let warn = "";
  if (score.tierKey === "invalid") {
    if (score.chars === 0) {
      hint = "겪은 학교 이야기를 적어 주시면 글자 수와 구체성에 따라 최대 배구공 +120개를 드려요. 건너뛰고 0개로 제출할 수도 있어요.";
    } else if (score.reason === "TOO_SHORT") {
      hint = `${Math.max(0, SUBJECTIVE_MIN_CHARS - score.chars)}자 더 적으면 평가를 시작해요. 30자 이상 의미 있는 문장이면 배구공 +30개!`;
    } else {
      warn = `성의 없는 응답으로 보여 아직 0개예요 (${score.reasonLabel}).`;
      hint = "같은 글자·단어 반복이나 의미 없는 나열 대신 겪은 일을 문장으로 적어 주세요. 30자 이상 의미 있는 문장이면 배구공 +30개!";
    }
  } else if (score.tierKey === "basic") {
    const parts = [];
    const need = score.next?.charsNeeded ?? 0;
    if (need > 0) parts.push(`${need}자 더 적고`);
    if (score.next?.needsContext || parts.length === 0) parts.push("학교 분위기·업무·관리자·동료 등 구체적 맥락을 담으면");
    hint = `${parts.join(" ")} 배구공 +70개! 조금만 더 구체적으로 적어 주시면 +70개 / +120개!`;
  } else if (score.tierKey === "faithful") {
    const parts = [];
    const need = score.next?.charsNeeded ?? 0;
    if (need > 0) parts.push(`${need}자 더`);
    const extras = [];
    if (score.next?.needsContext) extras.push("학교 분위기·업무·관리자·동료 등 맥락");
    if (score.next?.needsMarkers) extras.push("구체 사례·원인·장단점·신규·전입 교사를 위한 조언");
    if (extras.length > 0) parts.push(`${extras.join("과 ")}을 담으면`);
    if (parts.length === 0) parts.push("구체적 맥락을 담으면");
    hint = `${parts.join(" ")} 배구공 +120개! 조금만 더 구체적으로 적어 주시면 +120개!`;
  } else {
    hint = "최고 등급이에요. 구체적인 현장의 목소리 감사합니다! (배구공 +120개)";
  }
  const progressPct = Math.min(100, Math.round((score.chars / 250) * 100));
  return { ...score, hint, warn, progressPct };
}

export function getQuestionSpec(qKey) {
  const catalogSpec = SURVEY_CATALOG[qKey];
  if (catalogSpec) return catalogSpec;
  if (qKey === "Q51") return Q51_SPEC;
  return null;
}

export function isQuestionAnswered(qKey, val) {
  const spec = getQuestionSpec(qKey);
  if (!spec) return false;
  if (spec.optional) return true;
  if (spec.kind === "multi") return Array.isArray(val) && val.length > 0;
  if (spec.kind === "grid") {
    if (!val || typeof val !== "object") return false;
    return (spec.rows || []).every((row) => typeof val[row] === "string" && val[row].length > 0);
  }
  return typeof val === "string" && val.trim().length > 0;
}

export function computeEarnedPoints(completedStages, awardedByStage = {}) {
  if (!Array.isArray(completedStages)) return 0;
  const awarded = awardedByStage && typeof awardedByStage === "object" ? awardedByStage : {};
  const seen = new Set();
  let sum = 0;
  for (const s of completedStages) {
    const stage = Number(s);
    const def = STAGE_DEFS[stage];
    if (def && !seen.has(def.stage)) {
      seen.add(def.stage);
      if (def.pointsMode === "subjective") {
        sum += Number(awarded[def.stage] ?? awarded[String(def.stage)] ?? 0) || 0;
      } else {
        sum += def.points;
      }
    }
  }
  return sum;
}

function escapeAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function saveDraft(draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch (_) {
    // ignore quota errors
  }
}

function randomHex64() {
  const arr = new Uint8Array(32);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < 32; i += 1) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

function getSurveyToken() {
  try {
    const saved = localStorage.getItem(TOKEN_KEY);
    if (/^[a-f0-9]{64}$/.test(saved || "")) return saved;
    const made = randomHex64();
    localStorage.setItem(TOKEN_KEY, made);
    return made;
  } catch (_) {
    return randomHex64();
  }
}

function getDeviceHashStub() {
  try {
    const saved = localStorage.getItem(DEVICE_KEY);
    if (saved) return saved;
    const made = randomHex64();
    localStorage.setItem(DEVICE_KEY, made);
    return made;
  } catch (_) {
    return null;
  }
}

async function callSurveyApi(action, payload) {
  const base = typeof window !== "undefined" && window.SUPABASE_URL
    ? `${window.SUPABASE_URL}/functions/v1/beagu-survey-api`
    : "https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-survey-api";
  const headers = {
    "Content-Type": "application/json",
    "X-Beagu-Survey-Token": getSurveyToken(),
  };
  // 로그인된 개인참여 세션이 있으면 함께 보내 설문 세션을 기존 회원에 결속한다(Lv.1 개인코드 중복 발급 방지).
  try {
    const levelToken = localStorage.getItem("beagu-level-session-v1") || localStorage.getItem("beagu-member-login-session-v2") || "";
    if (/^[a-f0-9]{64}$/.test(levelToken)) headers["X-Beagu-Session"] = levelToken;
  } catch (_) {
    // localStorage 접근 불가 시 익명 동작
  }
  try {
    if (typeof supabaseClient !== "undefined" && supabaseClient?.auth) {
      const { data } = await supabaseClient.auth.getSession();
      if (data?.session?.access_token) {
        headers.Authorization = `Bearer ${data.session.access_token}`;
      }
    }
  } catch (_) {
    // proceed without bearer if unavailable
  }
  const res = await fetch(base, {
    method: "POST",
    headers,
    body: JSON.stringify({ action, ...payload }),
  });
  return res.json();
}

function paintSubjectiveFeedback(box, value, prompt) {
  if (!box) return null;
  const f = buildSubjectiveFeedback(value, prompt);
  const pillText = f.tierKey === "invalid" ? "예상 0개" : `예상 +${f.points}개`;
  box.innerHTML = `
    <div class="bss-subjective-meter">
      <span class="bss-char-count"><strong>${f.chars}</strong>자 <span>(공백 제외 · 최대 2,000자)</span></span>
      <span class="bss-tier-pill" data-tier="${f.tierKey}">${pillText} · ${f.tierLabel}</span>
    </div>
    <div class="bss-tier-track" aria-hidden="true"><span class="bss-tier-fill" data-tier="${f.tierKey}" style="width:${f.progressPct}%"></span></div>
    <p class="bss-subjective-hint">${f.hint}</p>
    ${f.warn ? `<p class="bss-subjective-warn" role="status">${f.warn}</p>` : ""}
  `;
  return f;
}

function mountSelfSurvey() {
  const root = document.getElementById("beagu-self-survey-app");
  const startBtn = document.getElementById("beaguSelfSurveyStart");
  if (!root || !startBtn) return;

  const saved = loadDraft() || {};
  const state = Object.assign(
    {
      stage: 1,
      step: 0, // 0 = school (stage 1), 1..N = question index, -1 = stage complete screen
      sessionId: null,
      school: null,
      answers: {},
      completedStages: [],
      awardedPoints: {},
      saving: false,
      statusText: "",
    },
    saved,
  );
  if (!state.awardedPoints || typeof state.awardedPoints !== "object") state.awardedPoints = {};
  if (!Array.isArray(state.completedStages)) state.completedStages = [];

  if (state.sessionId || Object.keys(state.answers || {}).length > 0 || state.school) {
    const pts = computeEarnedPoints(state.completedStages, state.awardedPoints);
    startBtn.textContent = pts > 0
      ? `이어서 설문하기 (현재 배구공 ${pts}개 · ${state.stage}단계)`
      : `이어서 설문하기 (${state.stage}단계 진행 중)`;
  }

  let trackedTimingStage = null;
  function syncTimingStage() {
    if (state.step === -1) {
      if (trackedTimingStage !== null) {
        __sit.closeStage();
        trackedTimingStage = null;
      }
      return;
    }
    if (trackedTimingStage !== state.stage) {
      __sit.openStage(state.stage);
      trackedTimingStage = state.stage;
    }
  }

  function persist() {
    saveDraft({
      stage: state.stage,
      step: state.step,
      sessionId: state.sessionId,
      school: state.school,
      answers: state.answers,
      completedStages: state.completedStages,
      awardedPoints: state.awardedPoints,
    });
  }

  function render() {
    syncTimingStage();
    const stageDef = STAGE_DEFS[state.stage] || STAGE_DEFS[1];
    const questions = stageDef.questions;
    const totalSteps = questions.length;
    const requiredQuestions = questions.filter((q) => !getQuestionSpec(q)?.optional);
    const answeredCount = requiredQuestions.filter((q) => isQuestionAnswered(q, state.answers[q])).length;
    const requiredCount = requiredQuestions.length || totalSteps;
    const pct = state.stage === 1 && state.step === 0
      ? 0
      : stageDef.pointsMode === "subjective"
        ? Math.round((Math.max(0, state.step) / totalSteps) * 100)
        : Math.min(100, Math.round((answeredCount / requiredCount) * 100));
    const earnedPoints = computeEarnedPoints(state.completedStages, state.awardedPoints);

    if (state.step === -1) {
      const nextStage = state.stage < LAST_STAGE ? state.stage + 1 : null;
      const nextDef = nextStage ? STAGE_DEFS[nextStage] : null;
      const reachedLv2 = earnedPoints >= 200;
      const stageAwarded = stageDef.pointsMode === "subjective"
        ? Number(state.awardedPoints[state.stage] ?? 0) || 0
        : stageDef.points;
      const nextReward = nextDef
        ? (nextDef.pointsMode === "subjective" ? `최대 +${nextDef.points}개` : `+${nextDef.points}개`)
        : "";
      const title = state.stage === LAST_STAGE
        ? "5스테이지까지 모두 정성껏 남겨 주셔서 감사합니다!"
        : reachedLv2
          ? "Lv.2 (배구공 200개) 달성을 축하합니다!"
          : `${stageDef.title} 응답을 마쳤습니다.`;
      root.innerHTML = `
        <div class="bss-done-box">
          <span class="bss-reward-pill">🎉 ${state.stage}단계 완료 · 배구공 +${stageAwarded}개 (누적 ${earnedPoints}개)</span>
          <h2 class="bss-q-title">${title}</h2>
          <p class="bss-q-desc">${state.school ? `${state.school.school_name} 기록이 안전하게 저장되었습니다.` : "응답이 저장되었습니다."} ${nextDef ? `이어서 ${nextDef.title}(${nextReward})에 참여하실 수 있습니다.` : "모든 단계의 응답을 완료해 주셔서 감사합니다."}</p>
          <div class="bss-nav">
            <button type="button" class="bss-nav-btn" id="bssReviewBtn">이 단계 다시 보기</button>
            ${nextDef ? `<button type="button" class="bss-nav-btn primary" id="bssNextStageBtn">${nextDef.title} 시작 (${nextReward})</button>` : ""}
          </div>
        </div>
      `;
      if (state.levelUp) {
        const detail = state.levelUp;
        delete state.levelUp;
        window.BeaguLevelUp?.celebrate({ ...detail, reason: "survey" });
      }
      root.querySelector("#bssReviewBtn")?.addEventListener("click", () => {
        state.step = 1;
        render();
      });
      root.querySelector("#bssNextStageBtn")?.addEventListener("click", () => {
        state.stage = nextStage;
        state.step = 1;
        persist();
        render();
      });
      return;
    }

    if (state.stage === 1 && state.step === 0) {
      root.innerHTML = `
        <div class="bss-header">
          <div class="bss-stage-row"><span>${stageDef.title}</span><span>누적 배구공 ${earnedPoints}개</span></div>
          <div class="bss-progress-track"><div class="bss-progress-fill" style="width:0%"></div></div>
        </div>
        <div class="bss-card">
          <span class="bss-q-kicker">STEP 0 · 학교 선택</span>
          <h2 class="bss-q-title">어느 학교의 이야기를 들려주시나요?</h2>
          <p class="bss-q-desc">근무 중이거나 최근 근무한 초등학교를 선택해 주세요. 응답자 개인은 공개되지 않습니다.</p>
          <div class="bss-school-search">
            <input type="search" class="bss-school-input" id="bssSchoolInput" placeholder="학교 이름 검색 (예: 가나다초등학교)" autocomplete="off" value="${state.school ? escapeAttr(state.school.school_name) : ""}">
            <div class="bss-school-list" id="bssSchoolList"></div>
          </div>
          <p class="bss-status" id="bssStatus">${state.school ? `선택된 학교: ${state.school.school_name} (${state.school.sido || ""})` : state.statusText}</p>
          <div class="bss-nav">
            <button type="button" class="bss-nav-btn" id="bssCloseBtn">닫기</button>
            <button type="button" class="bss-nav-btn primary" id="bssNextBtn" ${state.school ? "" : "disabled"}>1번 문항 시작하기</button>
          </div>
        </div>
      `;

      const input = root.querySelector("#bssSchoolInput");
      const list = root.querySelector("#bssSchoolList");
      let timer = null;
      let searchSeq = 0;
      let composing = false;
      const escapeSchoolHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

      async function searchSchools(rawQuery) {
        const query = String(rawQuery ?? "").trim().replace(/[%_]/g, "").slice(0, 40);
        const mySeq = ++searchSeq;
        if (query.length < 1 || typeof supabaseClient === "undefined") {
          list.innerHTML = "";
          return;
        }
        let result = { data: null, error: null };
        try {
          result = await supabaseClient
            .from("schools")
            .select("school_id,school_name,sido,support_office")
            .in("status", ["운영", "개교예정"])
            .ilike("school_name", `%${query}%`)
            .order("school_name", { ascending: true })
            .limit(12);
        } catch (err) {
          result = { data: null, error: err };
        }
        if (mySeq !== searchSeq) return;
        const rows = Array.isArray(result?.data) ? result.data : [];
        if (result?.error) {
          list.innerHTML = `<p class="bss-school-empty" role="status">학교를 찾지 못했어요. 잠시 후 다시 시도해 주세요.</p>`;
          return;
        }
        if (rows.length === 0) {
          list.innerHTML = `<p class="bss-school-empty" role="status">검색 결과가 없습니다. 학교 이름을 더 길게 적어 보세요.</p>`;
          return;
        }
        list.innerHTML = rows.map(
          (s) => `
            <button type="button" class="bss-option-btn" data-school-id="${escapeSchoolHtml(s.school_id)}" aria-pressed="${state.school?.school_id === s.school_id}">
              <span>${escapeSchoolHtml(s.school_name)}</span>
              <span class="bss-school-meta">${escapeSchoolHtml(s.sido || "")} ${escapeSchoolHtml(s.support_office || "")}</span>
            </button>`,
        ).join("");
        list.querySelectorAll("[data-school-id]").forEach((btn, idx) => {
          btn.addEventListener("click", async () => {
            state.school = rows[idx];
            persist();
            if (state.sessionId) {
              callSurveyApi("set_school", { school_id: state.school.school_id }).catch(() => {});
            }
            render();
          });
        });
      }

      function scheduleSchoolSearch(value) {
        clearTimeout(timer);
        timer = setTimeout(() => void searchSchools(value), 180);
      }
      input?.addEventListener("compositionstart", () => { composing = true; });
      input?.addEventListener("compositionend", (e) => { composing = false; scheduleSchoolSearch(e.target.value); });
      input?.addEventListener("input", (e) => { if (!composing) scheduleSchoolSearch(e.target.value); });
      input?.addEventListener("focus", (e) => { if (String(e.target.value || "").trim()) void searchSchools(e.target.value); });
      root.querySelector("#bssCloseBtn")?.addEventListener("click", () => {
        root.hidden = true;
      });
      root.querySelector("#bssNextBtn")?.addEventListener("click", async () => {
        if (!state.school) return;
        if (!state.sessionId) {
          try {
            const started = await callSurveyApi("start", { device_hash: getDeviceHashStub() });
            const sid = started?.session_id ?? started?.session?.session_id ?? started?.session?.id ?? null;
            if (sid) state.sessionId = sid;
            if (state.sessionId && state.school?.school_id) {
              await callSurveyApi("set_school", { school_id: state.school.school_id });
            }
          } catch (_) {
            // keep local draft even if offline
          }
        }
        state.step = 1;
        persist();
        render();
      });
      return;
    }

    const qKey = questions[state.step - 1];
    const spec = getQuestionSpec(qKey);
    const currentVal = state.answers[qKey];
    const canProceed = isQuestionAnswered(qKey, currentVal);
    const isSubjective = stageDef.pointsMode === "subjective";

    let inputHtml = "";
    if (spec.kind === "time") {
      inputHtml = `<input type="time" class="bss-time-input" id="bssTimeInput" value="${escapeAttr(currentVal || "")}" aria-label="${qKey}">`;
    } else if (spec.kind === "textarea") {
      inputHtml = `<textarea class="bss-textarea" id="bssTextarea" maxlength="${spec.maxLength || SUBJECTIVE_MAX_CHARS}" placeholder="학교 분위기, 업무, 관리자, 동료 등 겪은 일을 구체적으로 적어 주세요 (건너뛰기 가능)">${escapeAttr(currentVal || "")}</textarea>
        <div class="bss-subjective-feedback" id="bssSubjectiveFeedback" aria-live="polite"></div>`;
    } else if (spec.kind === "multi") {
      const selected = Array.isArray(currentVal) ? currentVal : [];
      inputHtml = `<div class="bss-options" role="group" aria-label="${qKey}">${(spec.options || []).map((opt) => `
        <button type="button" class="bss-option-btn" data-multi-opt="${escapeAttr(opt)}" aria-pressed="${selected.includes(opt)}">
          <span>${opt}</span>
        </button>`).join("")}</div>`;
    } else if (spec.kind === "grid") {
      const mapVal = currentVal && typeof currentVal === "object" ? currentVal : {};
      inputHtml = `<div class="bss-grid">${(spec.rows || []).map((row) => `
        <div class="bss-grid-row">
          <div class="bss-grid-row-label">${row}</div>
          <div class="bss-grid-cols">${(spec.columns || []).map((col) => `
            <button type="button" class="bss-grid-col-btn" data-grid-row="${escapeAttr(row)}" data-grid-col="${escapeAttr(col)}" aria-pressed="${mapVal[row] === col}">${col}</button>`).join("")}
          </div>
        </div>`).join("")}</div>`;
    } else {
      inputHtml = `<div class="bss-options" role="radiogroup" aria-label="${qKey}">${(spec.options || []).map((opt) => `
        <button type="button" class="bss-option-btn" data-opt="${escapeAttr(opt)}" aria-pressed="${currentVal === opt}">
          <span>${opt}</span>
        </button>`).join("")}</div>`;
    }

    const subjectiveScore = isSubjective ? scoreSubjectiveAnswer(currentVal || "", { prompt: spec.question }) : null;
    const submitLabel = state.step === totalSteps
      ? (isSubjective
          ? (subjectiveScore.points > 0 ? `5단계 제출하기 (+${subjectiveScore.points}개 예상)` : "건너뛰기 · 0개로 제출")
          : `${state.stage}단계 제출하기 (+${stageDef.points}개)`)
      : "다음 문항";

    root.innerHTML = `
      <div class="bss-header">
        <div class="bss-stage-row">
          <span>${stageDef.title} (${state.step} / ${totalSteps})</span>
          <span>${pct}% · 배구공 ${earnedPoints}개</span>
        </div>
        <div class="bss-progress-track"><div class="bss-progress-fill" style="width:${pct}%"></div></div>
      </div>
      <div class="bss-card">
        <span class="bss-q-kicker">${qKey} · ${isSubjective ? "5스테이지 주관식 · " : ""}${state.school?.school_name || ""}</span>
        <h2 class="bss-q-title">${spec.question}</h2>
        ${spec.description ? `<p class="bss-q-desc">${spec.description}</p>` : ""}
        ${inputHtml}
        <p class="bss-status" id="bssStatus">${state.statusText}</p>
        <div class="bss-nav">
          <button type="button" class="bss-nav-btn" id="bssPrevBtn">이전</button>
          <button type="button" class="bss-nav-btn primary" id="bssNextBtn" ${canProceed ? "" : "disabled"}>
            ${submitLabel}
          </button>
        </div>
      </div>
    `;

    const feedbackBox = root.querySelector("#bssSubjectiveFeedback");
    if (feedbackBox) paintSubjectiveFeedback(feedbackBox, currentVal || "", spec.question);

    function recordAnswer(val, rerender = true) {
      state.answers[qKey] = val;
      state.statusText = "";
      persist();
      const timing = timingForSave(qKey);
      if (state.sessionId) {
        callSurveyApi("save_answer", { question_key: qKey, value: val, timing }).catch(() => {});
      }
      if (rerender) render();
    }

    root.querySelectorAll("[data-opt]").forEach((btn) => {
      btn.addEventListener("click", () => recordAnswer(btn.getAttribute("data-opt"), true));
    });
    root.querySelectorAll("[data-multi-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const opt = btn.getAttribute("data-multi-opt");
        const prev = Array.isArray(state.answers[qKey]) ? [...state.answers[qKey]] : [];
        const next = prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt];
        recordAnswer(next, true);
      });
    });
    root.querySelectorAll("[data-grid-row]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const row = btn.getAttribute("data-grid-row");
        const col = btn.getAttribute("data-grid-col");
        const prev = state.answers[qKey] && typeof state.answers[qKey] === "object" ? { ...state.answers[qKey] } : {};
        prev[row] = col;
        recordAnswer(prev, true);
      });
    });
    root.querySelector("#bssTimeInput")?.addEventListener("change", (e) => recordAnswer(e.target.value, true));
    root.querySelector("#bssTextarea")?.addEventListener("input", (e) => {
      const value = e.target.value;
      state.answers[qKey] = value;
      state.statusText = "";
      persist();
      const f = feedbackBox ? paintSubjectiveFeedback(feedbackBox, value, spec.question) : buildSubjectiveFeedback(value, spec.question);
      const nextBtn = root.querySelector("#bssNextBtn");
      if (nextBtn) {
        nextBtn.textContent = f.points > 0 ? `5단계 제출하기 (+${f.points}개 예상)` : "건너뛰기 · 0개로 제출";
      }
    });
    root.querySelector("#bssTextarea")?.addEventListener("blur", (e) => {
      const timing = timingForSave(qKey);
      if (state.sessionId) {
        callSurveyApi("save_answer", { question_key: qKey, value: e.target.value, timing }).catch(() => {});
      }
    });

    root.querySelector("#bssPrevBtn")?.addEventListener("click", () => {
      if (state.step > 1) {
        state.step -= 1;
      } else if (state.stage > 1) {
        state.stage -= 1;
        state.step = STAGE_DEFS[state.stage].questions.length;
      } else {
        state.step = 0;
      }
      persist();
      render();
    });

    root.querySelector("#bssNextBtn")?.addEventListener("click", async () => {
      if (!isQuestionAnswered(qKey, state.answers[qKey])) return;
      if (state.step < totalSteps) {
        state.step += 1;
        persist();
        render();
        return;
      }
      state.saving = true;
      state.statusText = `${state.stage}단계 응답을 저장하고 있습니다...`;
      render();
      try {
        const stageAnswers = {};
        for (const q of stageDef.questions) {
          if (q === "Q51") {
            stageAnswers[q] = typeof state.answers[q] === "string" ? state.answers[q] : "";
          } else if (state.answers[q] !== undefined) {
            stageAnswers[q] = state.answers[q];
          }
        }
        let res = null;
        if (state.sessionId) {
          res = await callSurveyApi("submit_stage", {
            stage: state.stage,
            school_id: state.school?.school_id,
            answers: stageAnswers,
            timing: __sit.snapshot(),
          });
          if (res && res.error) {
            state.statusText = res.error === "STAGE_INCOMPLETE"
              ? "아직 답하지 않은 문항이 있어요. 확인 후 다시 제출해 주세요."
              : "저장에 잠시 문제가 생겼습니다. 다시 시도해 주세요.";
            state.saving = false;
            render();
            return;
          }
        }
        if (res && Number.isFinite(Number(res.awarded_points))) {
          state.awardedPoints[state.stage] = Number(res.awarded_points);
        } else if (isSubjective) {
          const local = scoreSubjectiveAnswer(stageAnswers.Q51 || "", { prompt: spec.question });
          state.awardedPoints[state.stage] = local.points;
        } else {
          state.awardedPoints[state.stage] = stageDef.points;
        }
        if (!state.completedStages.includes(state.stage)) {
          state.completedStages.push(state.stage);
        }
        state.step = -1;
        state.statusText = "";
        if (res && res.level_up === true) {
          // v2.01.59: 레벨업(Lv.0→1, Lv.1→2) 축하 + 회원증 이동 버튼
          state.levelUp = { from: Math.max(0, (Number(res.level) || 1) - 1), to: Number(res.level) || 1, total: Number(res.total_points) || earnedPoints };
        }
        persist();
      } catch (_) {
        state.statusText = "저장에 잠시 문제가 생겼습니다. 다시 시도해 주세요.";
      } finally {
        state.saving = false;
        render();
      }
    });
  }

  startBtn.addEventListener("click", () => {
    root.hidden = false;
    render();
    root.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountSelfSurvey, { once: true });
  } else {
    mountSelfSurvey();
  }
}
