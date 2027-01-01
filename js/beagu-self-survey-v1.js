import { SURVEY_CATALOG } from "./beagu-survey-catalog-v1.js?v=20261230-v202238p";

export const STAGE1_QUESTIONS = ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q07", "Q08", "Q09", "Q10", "Q11", "Q12", "Q13"];
export const STAGE2_QUESTIONS = ["Q14", "Q15", "Q16", "Q17", "Q18", "Q19", "Q20", "Q21", "Q22", "Q23", "Q24", "Q25", "Q26", "Q27"];
export const STAGE3_QUESTIONS = ["Q28", "Q29", "Q30", "Q31", "Q32", "Q33", "Q34", "Q35", "Q36", "Q37"];
export const STAGE4_QUESTIONS = ["Q38", "Q39", "Q40", "Q41", "Q42", "Q43", "Q44"];
export const STAGE5_QUESTIONS = ["Q45", "Q46", "Q47", "Q48", "Q49", "Q50"];
export const STAGE6_QUESTIONS = ["Q51"];
export const LAST_STAGE = 6;

export const STAGE_DEFS = Object.freeze({
  1: Object.freeze({ stage: 1, title: "1단계 · 필수 핵심 문항", points: 100, pointsMode: "fixed", questions: STAGE1_QUESTIONS }),
  2: Object.freeze({ stage: 2, title: "2단계 · 근무시간 · 복무", points: 30, pointsMode: "fixed", questions: STAGE2_QUESTIONS }),
  3: Object.freeze({ stage: 3, title: "3단계 · 교직원 · 업무분장", points: 35, pointsMode: "fixed", questions: STAGE3_QUESTIONS }),
  4: Object.freeze({ stage: 4, title: "4단계 · 학교문화 (1)", points: 15, pointsMode: "fixed", questions: STAGE4_QUESTIONS }),
  5: Object.freeze({ stage: 5, title: "5단계 · 학교문화 · 종합 (2)", points: 20, pointsMode: "fixed", questions: STAGE5_QUESTIONS }),
  6: Object.freeze({
    stage: 6,
    title: "6단계 · 현장의 목소리 (주관식)",
    points: 120,
    pointsMode: "subjective",
    questions: STAGE6_QUESTIONS,
  }),
});

const Q51_SPEC = Object.freeze({
  kind: "textarea",
  question: "학교 교직문화에 관해 자유롭게 남기고 싶은 이야기가 있으신가요?",
  description:
    "6단계 현장의 목소리 주관식입니다. 비공개로 보관돼요. 30자 이상이면 +30개, 100자 이상 구체적 맥락이면 +70개, 250자 이상 사례·원인·조언이 담기면 최대 +120개. 건너뛰어도 됩니다.",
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
// 6스테이지 주관식 차등 배구공 (서버 core.mjs / points-system-v1.mjs와 동일 규칙)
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

// v2.02.45 lvfix1(P1-3): 6단계 분할(2026-12-30) 전에 1~5단계(5단계 = Q51 주관식)로 완주한 세션은
// DB 에 status='completed', current_stage=5, highest_stage_completed=5, completed_stages=[1..5] 로 남아 있다.
// 이어하기(resume_session) 응답에는 세션 status 가 실려 오지 않으므로(2027-01-01 확인: beagu-survey-api stateBody),
// 서버 규칙 「진행 중 세션은 current_stage = highest_stage_completed + 1」로 완주 상태를 판별한다.
//  · 새 6단계 완주는 completed_stages 에 6 이 있어 기존 경로(placeAtNextUnanswered → 완료 화면)로 간다.
//  · 분할 전 완주만 이 함수가 true — 6단계(Q51)를 다시 제시하면 제출 RPC 가 SESSION_COMPLETED(409)로 막는다.
export function isLegacyCompletedResume(r) {
  if (!r || typeof r !== "object") return false;
  const cs = Array.isArray(r.completed_stages)
    ? r.completed_stages.map(Number).filter((n) => n >= 1 && n <= LAST_STAGE)
    : [];
  if (cs.includes(LAST_STAGE)) return false;
  if (typeof r.status === "string" && r.status) {
    // 서버가 status 를 실어 보내면(향후) 그것을 우선한다.
    return r.status === "completed" && cs.includes(5);
  }
  const highest = Number(r.highest_completed_stage) || 0;
  const current = Number(r.current_stage) || 1;
  return cs.includes(5) && highest >= 5 && current <= highest;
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

// v2.02.28n — 설문 참여 초대 링크(?ref=CODE) 를 자체설문 시작(invite_code)으로 넘긴다.
//   · URL ?ref= 가 8~12자리 영숫자/하이픈/언더스코어(^[A-Za-z0-9_-]{8,12}$)면 sessionStorage 에 보관하고,
//     start 요청 본문에 invite_code 로 함께 보낸다(beagu-survey-api v5 → beagu_survey_start_v1).
//   · 8자리·64hex 레거시 추천 링크는 예전처럼 beagu-referral-form-v1.js 가 맡는다(값이 survey_invite_codes_v1 에 없으면 서버가 조용히 무시).
const SURVEY_INVITE_KEY = "beagu-survey-invite-ref-v1";
const SURVEY_INVITE_RE = /^[A-Za-z0-9_-]{8,12}$/;
function getSurveyInviteCode() {
  try {
    const raw = new URLSearchParams(location.search).get("ref");
    const fromUrl = raw ? String(raw).trim() : "";
    if (SURVEY_INVITE_RE.test(fromUrl)) {
      try { sessionStorage.setItem(SURVEY_INVITE_KEY, fromUrl); } catch (_) { /* 저장소를 못 쓰면 이번 시작에만 */ }
      return fromUrl;
    }
    const saved = sessionStorage.getItem(SURVEY_INVITE_KEY) || localStorage.getItem(SURVEY_INVITE_KEY) || "";
    if (SURVEY_INVITE_RE.test(saved)) return saved;
  } catch (_) { /* location·저장소 접근 불가 시 초대 코드 없이 진행 */ }
  return "";
}

// v2.02.31d(2026-12-28) 봇 방어: 화면 밖 허니팟 입력칸(사람은 비워 둔다 — 봇이 폼을 채우면 값이 들어온다).
let __beaguBotTrap = null;
function botTrapValue() {
  try {
    if (typeof document === "undefined" || !document.body) return "";
    if (!__beaguBotTrap || !__beaguBotTrap.isConnected) {
      const el = document.createElement("input");
      el.type = "text"; el.name = "beagu_contact_url"; el.id = "beaguBotTrap"; el.tabIndex = -1;
      el.autocomplete = "off"; el.setAttribute("aria-hidden", "true");
      el.style.cssText = "position:absolute;left:-9999px;top:auto;width:1px;height:1px;opacity:0;pointer-events:none";
      document.body.appendChild(el);
      __beaguBotTrap = el;
    }
    return typeof __beaguBotTrap.value === "string" ? __beaguBotTrap.value.slice(0, 120) : "";
  } catch (_) { return ""; }
}
// Cloudflare Turnstile: participate.html 에서 window.BEAGU_TURNSTILE_SITEKEY 와 위젯(window.BeaguTurnstile)을 붙인 배포에서만 시작 토큰을 보낸다.
async function botTurnstileToken(action) {
  if (action !== "start") return "";
  try {
    if (typeof window !== "undefined" && window.BeaguTurnstile && typeof window.BeaguTurnstile.getToken === "function") {
      const token = await window.BeaguTurnstile.getToken();
      return typeof token === "string" ? token.slice(0, 2048) : "";
    }
  } catch (_) {}
  return "";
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
  const botExtras = { hp: botTrapValue() };
  if (action === "start") { const tsToken = await botTurnstileToken(action); if (tsToken) botExtras.turnstile_token = tsToken; }
  const res = await fetch(base, {
    method: "POST",
    headers,
    body: JSON.stringify({ action, ...payload, ...botExtras }),
  });
  return res.json();
}

// ---------------------------------------------------------------------
// v2.02.03 — 설문 응답의 회원번호로 회원 세션 자동 연결
//   설문 1스테이지 제출 응답(participation_code)이나 이어하기 응답(personal_code)에
//   회원번호가 오면, 이 브라우저에 유효한 회원 세션이 없을 때 beagu-level-api login으로
//   세션 토큰을 받아 저장한다. 실패는 조용히 무시하고 설문 흐름을 막지 않는다.
// ---------------------------------------------------------------------
const LEVEL_SESSION_KEY = "beagu-level-session-v1";
const MEMBER_SESSION_KEY = "beagu-member-login-session-v2";
const LEVEL_API_URL = "https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api";
const MEMBER_CODE_RE = /^(?:BG26-(?:[A-F0-9]{4}-){4}[A-F0-9]{4}|BG26-[A-HJ-NP-Z2-9]{6}-[A-HJ-NP-Z2-9]{6}|[A-HJ-NP-Z2-9]{10})$/;

function hasLocalLevelSession() {
  try {
    const token = localStorage.getItem(LEVEL_SESSION_KEY) || localStorage.getItem(MEMBER_SESSION_KEY) || "";
    return /^[a-f0-9]{64}$/.test(token);
  } catch (_) {
    return false;
  }
}

let autoLoginInFlight = null;
const autoLoginTriedCodes = new Set();

async function autoLoginWithSurveyCode(code) {
  const personalCode = typeof code === "string" ? code.trim().toUpperCase() : "";
  if (!MEMBER_CODE_RE.test(personalCode)) return false;
  if (hasLocalLevelSession()) return false;
  if (autoLoginTriedCodes.has(personalCode)) return false;
  if (autoLoginInFlight) return autoLoginInFlight;
  autoLoginTriedCodes.add(personalCode);
  autoLoginInFlight = (async () => {
    try {
      const headers = { "Content-Type": "application/json" };
      const surveyToken = getSurveyToken();
      if (/^[a-f0-9]{64}$/.test(surveyToken || "")) headers["X-Beagu-Survey-Token"] = surveyToken;
      const res = await fetch(LEVEL_API_URL, {
        method: "POST",
        cache: "no-store",
        headers,
        body: JSON.stringify({ action: "login", code: personalCode }),
        signal: typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(8000) : undefined,
      });
      if (!res.ok) return false;
      const data = await res.json().catch(() => null);
      const token = typeof data?.token === "string" ? data.token : "";
      const level = Number(data?.level);
      if (!/^[a-f0-9]{64}$/.test(token) || !Number.isFinite(level) || level < 1) return false;
      // 응답을 기다리는 동안 이 기기에 다른 회원 세션이 생겼다면 덮어쓰지 않는다.
      if (hasLocalLevelSession()) return false;
      try {
        localStorage.setItem(LEVEL_SESSION_KEY, token);
        localStorage.removeItem(MEMBER_SESSION_KEY);
      } catch (_) {
        return false;
      }
      try {
        window.dispatchEvent(new Event("beagu:level-state-change"));
      } catch (_) {
        // 상태 배지 갱신 실패는 무시한다.
      }
      return true;
    } catch (_) {
      return false;
    } finally {
      autoLoginInFlight = null;
    }
  })();
  return autoLoginInFlight;
}

// ---------------------------------------------------------------------
// v2.02.33a(석담님 2026-12-28) — 설문 시작 자동 Lv.0 회원번호 발급
//   비회원이 「설문 시작」을 누르면 beagu-level-api issue_lv0 를 불러 새 Lv.0 회원번호(30일 세션)를 만들고
//   이 브라우저에 로그인해 둔다(Lv.0 전용 키 MEMBER_SESSION_KEY).
//   이후 beagu-survey-api 요청이 X-Beagu-Session 으로 이 세션을 보내 설문 세션이 그 회원(member_id)에 묶이고,
//   설문에서 얻는 경험치(EXP)와 배구공이 그 회원번호에 쌓인다.
//   발급에 실패해도 설문 흐름은 막지 않는다(예전처럼 설문 1단계 제출 때 회원이 만들어짐).
// ---------------------------------------------------------------------
let surveyLv0InFlight = null;
async function ensureSurveyLv0Member() {
  if (hasLocalLevelSession()) return { ok: true, skipped: true };
  if (surveyLv0InFlight) return surveyLv0InFlight;
  surveyLv0InFlight = (async () => {
    try {
      const res = await fetch(LEVEL_API_URL, {
        method: "POST",
        cache: "no-store",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "issue_lv0" }),
        signal: typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(8000) : undefined,
      });
      const data = await res.json().catch(() => null);
      const token = typeof data?.token === "string" ? data.token : "";
      const code = typeof data?.member_number === "string" ? data.member_number : "";
      if (!res.ok || data?.error || data?.level !== 0 || !/^[a-f0-9]{64}$/.test(token) || !/^[A-HJ-NP-Z2-9]{10}$/.test(code)) {
        return { ok: false, status: res.status, error: String(data?.error || "") };
      }
      // 응답을 기다리는 동안 이 기기에 다른 회원 세션이 생겼다면 덮어쓰지 않는다.
      if (hasLocalLevelSession()) return { ok: false, superseded: true };
      try {
        localStorage.setItem(MEMBER_SESSION_KEY, token);
        localStorage.removeItem(LEVEL_SESSION_KEY);
      } catch (_) {
        return { ok: false, error: "STORAGE_UNAVAILABLE" };
      }
      try {
        window.dispatchEvent(new Event("beagu:level-state-change"));
        window.dispatchEvent(new CustomEvent("beagu:participation-authenticated", { detail: { token, level: 0, authKind: "personal", accountLevel: 0, provisional: false, memberNumber: code, createdLv0: true } }));
      } catch (_) {
        // 상태 배지 갱신 실패는 무시한다.
      }
      return { ok: true, token, memberNumber: code };
    } catch (_) {
      return { ok: false, error: "NETWORK" };
    } finally {
      surveyLv0InFlight = null;
    }
  })();
  return surveyLv0InFlight;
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

// ---------------------------------------------------------------------
// v2.01.60 — 문항 답변 판정·검증·표시 도우미
// ---------------------------------------------------------------------
const FOCUS_CLASS = "bss-focus-mode";
const EXCLUSIVE_GRID_COLUMN_RE = /없음$|^잘 모르겠다$/;
const EXCLUSIVE_OPTION_RE = /없다$|^잘 모르겠다$|운영하지 않는다$/;

const ANSWER_ERROR_LABELS = Object.freeze({
  UNKNOWN_QUESTION: "문항을 찾지 못했어요.",
  EMPTY_ANSWER: "답을 골라 주세요.",
  INVALID_CHOICE_OPTION: "보기를 다시 골라 주세요.",
  INVALID_CHOICE_TEXT: "직접 입력은 ‘기타’나 ‘그 밖의 요인’을 골랐을 때만 넣을 수 있어요.",
  CHOICE_TEXT_TOO_LONG: "직접 입력은 300자까지 쓸 수 있어요.",
  MULTI_REQUIRES_ARRAY: "보기를 하나 이상 골라 주세요.",
  INVALID_MULTI_OPTION: "보기를 다시 골라 주세요.",
  GRID_REQUIRES_OBJECT: "행마다 답을 골라 주세요.",
  INVALID_GRID_CELL: "행마다 보기를 다시 골라 주세요.",
  INVALID_TIME_HHMM: "시각을 다시 골라 주세요.",
  TEXT_TOO_LONG: "2,000자까지 쓸 수 있어요.",
  MISSING_QUESTION: "답하지 않은 문항이 있어요.",
});

function escapeHtmlText(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// v2.02.03 — 완료 화면 배구공 개수 카운트업(가벼운 연출, reduced-motion이면 즉시).
function animateCountUp(el, target) {
  if (!el) return;
  const value = Math.max(0, Number(target) || 0);
  const reduced = typeof window !== "undefined" && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || typeof requestAnimationFrame !== "function" || value <= 0) {
    el.textContent = String(value);
    return;
  }
  const started = performance.now();
  const duration = 700;
  const tick = (now) => {
    const p = Math.min(1, Math.max(0, (now - started) / duration));
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = String(Math.round(value * eased));
    if (p < 1) requestAnimationFrame(tick);
    else el.textContent = String(value);
  };
  el.textContent = "0";
  requestAnimationFrame(tick);
}

function freeTextOption(spec) {
  const opts = spec.options || [];
  if (opts.includes("기타")) return "기타";
  if (opts.includes("그 밖의 요인")) return "그 밖의 요인";
  return null;
}

function exclusiveColumns(spec) {
  return (spec.columns || []).filter((c) => EXCLUSIVE_GRID_COLUMN_RE.test(c));
}

function exclusiveOptions(spec) {
  return (spec.options || []).filter((o) => EXCLUSIVE_OPTION_RE.test(o));
}

function isGridRowAnswered(spec, cell) {
  if (spec.grid_multiple) {
    if (!Array.isArray(cell) || cell.length === 0) return false;
    const ex = exclusiveColumns(spec);
    if (cell.some((c) => ex.includes(c)) && cell.length > 1) return false;
    return cell.every((c) => typeof c === "string" && (spec.columns || []).includes(c));
  }
  return typeof cell === "string" && cell.length > 0 && (spec.columns || []).includes(cell);
}

export function isQuestionAnswered(qKey, val) {
  const spec = getQuestionSpec(qKey);
  if (!spec) return false;
  if (spec.optional) return true;
  if (spec.kind === "multi") return Array.isArray(val) && val.length > 0;
  if (spec.kind === "grid") {
    if (!val || typeof val !== "object" || Array.isArray(val)) return false;
    return (spec.rows || []).every((row) => isGridRowAnswered(spec, val[row]));
  }
  if (spec.kind === "choice") {
    if (val && typeof val === "object") return typeof val.value === "string" && (spec.options || []).includes(val.value);
    return typeof val === "string" && (spec.options || []).includes(val);
  }
  if (spec.kind === "time") return typeof val === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(val);
  return typeof val === "string" && val.trim().length > 0;
}

export function validateAnswerValue(qKey, val) {
  const spec = getQuestionSpec(qKey);
  if (!spec) return { ok: false, error: "UNKNOWN_QUESTION" };
  if (spec.kind === "textarea" || spec.kind === "text" || qKey === "Q51") {
    if (val == null || val === "") return { ok: true };
    if (typeof val !== "string") return { ok: false, error: "TEXT_TOO_LONG" };
    const max = spec.maxLength || spec.max_length || SUBJECTIVE_MAX_CHARS;
    if (Array.from(val).length > max) return { ok: false, error: "TEXT_TOO_LONG" };
    return { ok: true };
  }
  if (val == null) return { ok: false, error: "EMPTY_ANSWER" };
  if (spec.kind === "choice") {
    if (typeof val === "string") {
      return (spec.options || []).includes(val) ? { ok: true } : { ok: false, error: "INVALID_CHOICE_OPTION" };
    }
    if (typeof val === "object" && !Array.isArray(val)) {
      const v = val.value;
      if (typeof v !== "string" || !(spec.options || []).includes(v)) return { ok: false, error: "INVALID_CHOICE_OPTION" };
      if ("text" in val) {
        const free = freeTextOption(spec);
        if (!free || v !== free) return { ok: false, error: "INVALID_CHOICE_TEXT" };
        if (typeof val.text !== "string") return { ok: false, error: "INVALID_CHOICE_TEXT" };
        if (Array.from(val.text.trim()).length > 300) return { ok: false, error: "CHOICE_TEXT_TOO_LONG" };
      }
      return { ok: true };
    }
    return { ok: false, error: "INVALID_CHOICE_OPTION" };
  }
  if (spec.kind === "time") {
    if (typeof val !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(val)) return { ok: false, error: "INVALID_TIME_HHMM" };
    return { ok: true };
  }
  if (spec.kind === "multi") {
    if (!Array.isArray(val) || val.length === 0) return { ok: false, error: "MULTI_REQUIRES_ARRAY" };
    if (new Set(val).size !== val.length) return { ok: false, error: "INVALID_MULTI_OPTION" };
    for (const v of val) {
      if (typeof v !== "string" || !(spec.options || []).includes(v)) return { ok: false, error: "INVALID_MULTI_OPTION" };
    }
    return { ok: true };
  }
  if (spec.kind === "grid") {
    if (!val || typeof val !== "object" || Array.isArray(val)) return { ok: false, error: "GRID_REQUIRES_OBJECT" };
    const rows = spec.rows || [];
    for (const row of rows) {
      const cell = val[row];
      if (spec.grid_multiple) {
        if (!Array.isArray(cell) || cell.length === 0) return { ok: false, error: "INVALID_GRID_CELL", row };
        if (cell.length > 20 || new Set(cell).size !== cell.length) return { ok: false, error: "INVALID_GRID_CELL", row };
        for (const c of cell) {
          if (typeof c !== "string" || !(spec.columns || []).includes(c)) return { ok: false, error: "INVALID_GRID_CELL", row };
        }
      } else if (typeof cell !== "string" || !(spec.columns || []).includes(cell)) {
        return { ok: false, error: "INVALID_GRID_CELL", row };
      }
    }
    const keys = Object.keys(val);
    if (keys.length !== rows.length || keys.some((k) => !rows.includes(k))) {
      return { ok: false, error: "INVALID_GRID_CELL", row: keys.find((k) => !rows.includes(k)) || rows[0] };
    }
    return { ok: true };
  }
  return { ok: true };
}

function timeLabel(hhmm) {
  if (!/^\d{2}:\d{2}$/.test(hhmm || "")) return hhmm || "";
  const [h, m] = hhmm.split(":").map(Number);
  const ap = h < 12 ? "오전" : "오후";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${ap} ${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function buildTimeOptions(spec, current) {
  const out = [];
  const [mh, mm] = String(spec.min || "00:00").split(":").map(Number);
  const [xh, xm] = String(spec.max || "23:55").split(":").map(Number);
  for (let t = mh * 60 + mm; t <= xh * 60 + xm; t += 5) {
    out.push(`${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`);
  }
  if (current && /^\d{2}:\d{2}$/.test(current) && !out.includes(current)) {
    out.push(current);
    out.sort();
  }
  return out;
}

function timeOrderProblem(answers) {
  const inT = answers.Q19;
  const outT = answers.Q20;
  if (typeof inT === "string" && typeof outT === "string" && inT && outT && outT < inT) {
    return `퇴근 시각(${timeLabel(outT)})이 출근 시각(${timeLabel(inT)})보다 빨라요. 두 시각을 다시 확인해 주세요.`;
  }
  return "";
}

function optionEmojiHtml(spec, label) {
  const em = spec.emojis && spec.emojis[label];
  return em ? `<span class="bss-opt-emoji" aria-hidden="true">${em}</span>` : "";
}

function renderChoiceInput(spec, qKey, val) {
  const selected = val && typeof val === "object" ? val.value : val;
  const selectedText = val && typeof val === "object" ? (val.text || "") : "";
  const free = freeTextOption(spec);
  if (spec.spectrum) {
    const options = spec.options || [];
    const five = options.slice(0, 5);
    const unknownOpt = options[5] || "해당하지 않거나 판단하기 어렵다";
    const ticks = ["매우", "조금", "중간", "조금", "매우"];
    const dots = five.map((opt, i) => `
      <button type="button" class="bss-spectrum-dot" data-opt="${escapeAttr(opt)}" role="radio" aria-checked="${selected === opt}" aria-label="${escapeAttr(opt)}">
        <span class="bss-spectrum-node" aria-hidden="true"></span>
        <span class="bss-spectrum-tick" aria-hidden="true">${ticks[i]}</span>
      </button>`).join("");
    return `
      <div class="bss-spectrum" role="radiogroup" aria-label="${escapeAttr(qKey)} 선택">
        <div class="bss-spectrum-ends">
          <div class="bss-spectrum-end a"><span class="bss-spectrum-side">A</span><strong>${escapeHtmlText(spec.spectrum.a)}</strong></div>
          <div class="bss-spectrum-end b"><strong>${escapeHtmlText(spec.spectrum.b)}</strong><span class="bss-spectrum-side">B</span></div>
        </div>
        <div class="bss-spectrum-track">
          <span class="bss-spectrum-line" aria-hidden="true"></span>
          <div class="bss-spectrum-dots">${dots}</div>
        </div>
        <div class="bss-spectrum-scale" aria-hidden="true"><span>A에 가깝다</span><span>비슷하다</span><span>B에 가깝다</span></div>
        <button type="button" class="bss-spectrum-unknown" data-opt="${escapeAttr(unknownOpt)}" aria-pressed="${selected === unknownOpt}">잘 모르겠다 <span>· 해당 없음</span></button>
      </div>`;
  }
  const buttons = (spec.options || []).map((opt) => `
    <button type="button" class="bss-option-btn" data-opt="${escapeAttr(opt)}" role="radio" aria-checked="${selected === opt}">
      <span class="bss-opt-main">${optionEmojiHtml(spec, opt)}<span>${escapeHtmlText(opt)}</span></span>
      <span class="bss-opt-check" aria-hidden="true">${selected === opt ? "✓" : ""}</span>
    </button>`).join("");
  const freeHtml = free ? `
    <div class="bss-freetext" id="bssFreeTextWrap" ${selected === free ? "" : "hidden"}>
      <label for="bssFreeText">‘${escapeHtmlText(free)}’ 선택 — 직접 적어 주세요 <span>(선택 · 최대 300자)</span></label>
      <input type="text" id="bssFreeText" class="bss-freetext-input" maxlength="300" value="${escapeAttr(selectedText)}" placeholder="내용을 적어 주세요" autocomplete="off">
    </div>` : "";
  return `<div class="bss-options" role="radiogroup" aria-label="${escapeAttr(qKey)}">${buttons}</div>${freeHtml}`;
}

function renderMultiInput(spec, val) {
  const selected = Array.isArray(val) ? val : [];
  const ex = exclusiveOptions(spec);
  return `
    <div class="bss-options bss-options-multi" role="group" aria-label="여러 개 선택">
      ${(spec.options || []).map((opt) => `
        <button type="button" class="bss-option-btn${ex.includes(opt) ? " is-exclusive" : ""}" data-multi-opt="${escapeAttr(opt)}" aria-pressed="${selected.includes(opt)}">
          <span class="bss-opt-main">${optionEmojiHtml(spec, opt)}<span>${escapeHtmlText(opt)}</span></span>
          <span class="bss-opt-check" aria-hidden="true">${selected.includes(opt) ? "✓" : ""}</span>
        </button>`).join("")}
    </div>
    <p class="bss-multi-hint">여러 개를 고를 수 있어요${ex.length ? " · ‘없다’·‘모르겠다’는 다른 항목과 함께 고를 수 없어요." : "."}</p>`;
}

function renderSingleGridRow(row, cell, cols) {
  return `<div class="bss-grid-cols" role="radiogroup" aria-label="${escapeAttr(row)}">${cols.map((col) => `
    <button type="button" class="bss-grid-col-btn" data-grid-row="${escapeAttr(row)}" data-grid-col="${escapeAttr(col)}" aria-pressed="${cell === col}">${escapeHtmlText(col)}</button>`).join("")}</div>`;
}

function renderMultiGridRow(row, cell, cols, exCols) {
  const arr = Array.isArray(cell) ? cell : [];
  return `<div class="bss-grid-cols bss-grid-cols-multi" role="group" aria-label="${escapeAttr(row)} · 여러 개 선택">${cols.map((col) => `
    <button type="button" class="bss-grid-col-btn${exCols.includes(col) ? " is-exclusive" : ""}" data-grid-row="${escapeAttr(row)}" data-grid-col="${escapeAttr(col)}" aria-pressed="${arr.includes(col)}">${escapeHtmlText(col)}</button>`).join("")}</div>
    <p class="bss-grid-multi-note">${arr.length ? `선택됨: <strong>${arr.map(escapeHtmlText).join(", ")}</strong>` : "이 행에 해당하는 위치를 모두 고르세요. 없으면 ‘이용 가능한 비품·통신시설 없음’이나 ‘잘 모르겠다’를 골라요."}</p>`;
}

function renderLikertRow(row, cell, cols) {
  const five = cols.slice(0, 5);
  const unknown = cols[5] || cols[cols.length - 1];
  const ticks = ["전혀", "아니다", "보통", "그렇다", "매우"];
  return `<div class="bss-likert" role="radiogroup" aria-label="${escapeAttr(row)}">
      <span class="bss-likert-line" aria-hidden="true"></span>
      <div class="bss-likert-dots">${five.map((col, i) => `
        <button type="button" class="bss-likert-dot" data-grid-row="${escapeAttr(row)}" data-grid-col="${escapeAttr(col)}" role="radio" aria-checked="${cell === col}" aria-label="${escapeAttr(col)}">
          <span class="bss-likert-node" aria-hidden="true"></span><span class="bss-likert-tick" aria-hidden="true">${ticks[i]}</span>
        </button>`).join("")}</div>
    </div>
    <div class="bss-likert-foot">
      <span class="bss-likert-scale-note" aria-hidden="true">← 전혀 그렇지 않다 · 매우 그렇다 →</span>
      <button type="button" class="bss-likert-unknown" data-grid-row="${escapeAttr(row)}" data-grid-col="${escapeAttr(unknown)}" aria-pressed="${cell === unknown}">${escapeHtmlText(unknown)}</button>
    </div>`;
}

function renderGridInput(spec, qKey, val, attentionRows) {
  const mapVal = val && typeof val === "object" && !Array.isArray(val) ? val : {};
  const rows = spec.rows || [];
  const cols = spec.columns || [];
  const isMulti = spec.grid_multiple === true;
  const isLikert = spec.likert === true;
  const exCols = isMulti ? exclusiveColumns(spec) : [];
  const blockSize = 4;
  let blocks = "";
  for (let start = 0; start < rows.length; start += blockSize) {
    const blockRows = rows.slice(start, start + blockSize);
    const items = blockRows.map((row, k) => {
      const idx = start + k;
      const cell = mapVal[row];
      const missingCls = attentionRows && attentionRows.has(idx) ? " is-missing" : "";
      const rowBody = isLikert
        ? renderLikertRow(row, cell, cols)
        : isMulti
          ? renderMultiGridRow(row, cell, cols, exCols)
          : renderSingleGridRow(row, cell, cols);
      return `<div class="bss-grid-row${isMulti ? " is-multi" : ""}${isLikert ? " is-likert" : ""}${missingCls}" data-row-index="${idx}" data-grid-row="${escapeAttr(row)}">
        <div class="bss-grid-row-label"><span class="bss-row-num" aria-hidden="true">${idx + 1}</span>${optionEmojiHtml(spec, row)}<span class="bss-row-text">${escapeHtmlText(row)}</span></div>
        ${rowBody}
      </div>`;
    }).join("");
    const caption = rows.length > blockSize ? `<p class="bss-grid-block-caption" aria-hidden="true">${start + 1}–${Math.min(start + blockSize, rows.length)} / ${rows.length}행</p>` : "";
    blocks += `<div class="bss-grid-block">${caption}<div class="bss-grid">${items}</div></div>`;
  }
  return blocks;
}

function renderTimeInput(spec, val) {
  const cur = val || spec.default || "";
  const opts = buildTimeOptions(spec, cur).map((t) => `<option value="${t}" ${t === cur ? "selected" : ""}>${timeLabel(t)}</option>`).join("");
  const inRange = !cur || (cur >= (spec.min || "00:00") && cur <= (spec.max || "23:59"));
  return `<div class="bss-time-picker">
    <label for="bssTimeSelect">학교가 정한 시각</label>
    <select id="bssTimeSelect" class="bss-time-select" aria-label="${escapeAttr(spec.question || "시각 선택")}">${opts}</select>
    <p class="bss-time-range-note">${timeLabel(spec.min)} ~ ${timeLabel(spec.max)} 사이에서 골라요.${inRange ? "" : " 목록에 없는 시각이 저장되어 있어요."}</p>
    <details class="bss-time-custom" ${inRange ? "" : "open"}>
      <summary>목록에 없는 시각 직접 입력</summary>
      <input type="time" id="bssTimeCustom" class="bss-time-input" value="${escapeAttr(cur)}" aria-label="시각 직접 입력 (24시간)">
    </details>
  </div>`;
}

function makeBallShower(count = 18) {
  let balls = "";
  for (let i = 0; i < count; i += 1) {
    const left = (i * 37 + 11) % 96;
    const delay = ((i * 17) % 24) / 10;
    const dur = 22 + ((i * 13) % 14) / 1;
    const size = 20 + ((i * 7) % 18);
    const drift = ((i % 5) - 2) * 22;
    const spin = 160 + ((i * 53) % 260);
    balls += `<span class="bss-ball" style="--x:${left}%;--delay:${delay}s;--dur:${dur / 10}s;--size:${size}px;--drift:${drift}px;--spin:${spin}deg">🏐</span>`;
  }
  return `<div class="bss-ball-shower" aria-hidden="true">${balls}</div>`;
}

function mountSelfSurvey() {
  const root = document.getElementById("beagu-self-survey-app");
  const startBtn = document.getElementById("beaguSelfSurveyStart");
  if (!root || !startBtn) return;

  root.innerHTML = `
    <div class="bss-focus-bar" id="bssFocusBar" hidden>
      <div class="bss-focus-title"><span class="bss-focus-badge">집중 모드</span><span class="bss-focus-name">2026 배구지수 교직문화 조사</span></div>
      <div class="bss-focus-actions">
        <span class="bss-save-state" id="bssSaveState" role="status" aria-live="polite">임시저장됨</span>
        <button type="button" class="bss-focus-close" id="bssFocusClose">닫기 · 임시저장</button>
      </div>
    </div>
    <div id="bssBody"></div>
  `;
  const body = root.querySelector("#bssBody");
  const focusBar = root.querySelector("#bssFocusBar");
  const saveState = root.querySelector("#bssSaveState");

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
      personalCode: null,
      lv0Notice: "",
      levelUpQueue: [],
      saving: false,
      statusText: "",
      notice: "",
      legacyCompleted: false,
    },
    saved,
  );
  if (!state.awardedPoints || typeof state.awardedPoints !== "object") state.awardedPoints = {};
  if (!Array.isArray(state.completedStages)) state.completedStages = [];
  if (!state.answers || typeof state.answers !== "object") state.answers = {};
  // v2.02.26 — 설문 진행 중에는 레벨업 축하를 띄우지 않고 여기에 모아 두었다가, 6단계까지 마친 뒤 차례로 연다.
  if (!Array.isArray(state.levelUpQueue)) state.levelUpQueue = [];
  state.levelUpQueue = state.levelUpQueue.filter((item) => item && Number.isFinite(Number(item.to)));
  delete state.levelUp;
  state.stage = Math.min(LAST_STAGE, Math.max(1, Number(state.stage) || 1));
  state.step = Number.isInteger(Number(state.step)) ? Number(state.step) : 0;
  if (state.step < -1) state.step = 0;

  let trackedTimingStage = null;
  let attention = null; // { qKey, rowIndex, rows:Set } — 강조·자동 스크롤 대상(임시)
  let hydrated = false;
  let freeTextTimer = null;
  let levelUpHeld = false;

  // 모든 단계(1~6)를 마쳤는지 — 이때만 보류해 둔 레벨업 축하를 차례로 연다.
  function surveyAllStagesDone() {
    const done = new Set(state.completedStages.map(Number).filter((n) => n >= 1 && n <= LAST_STAGE));
    return done.size >= LAST_STAGE;
  }

  // 설문을 마치기 전에는 레벨업 축하 창을 보류한다.
  function holdLevelUpWhileSurveying() {
    if (levelUpHeld || surveyAllStagesDone()) return;
    const api = window.BeaguLevelUp;
    if (api && typeof api.hold === "function") {
      api.hold();
      levelUpHeld = true;
    }
  }

  function queueLevelUp(detail) {
    const to = Number(detail?.to);
    if (!Number.isFinite(to) || to < 1) return;
    if (!Array.isArray(state.levelUpQueue)) state.levelUpQueue = [];
    if (state.levelUpQueue.some((item) => Number(item?.to) === to)) return;
    state.levelUpQueue.push({
      from: Number.isFinite(Number(detail.from)) ? Number(detail.from) : Math.max(0, to - 1),
      to,
      total: Number.isFinite(Number(detail.total)) ? Number(detail.total) : null,
    });
  }

  // 6단계 완료 화면에서 보류를 풀고, 쌓아 둔 레벨업 축하를 Lv.1 → Lv.2 순서로 차례로 연다.
  function flushLevelUpQueue(personalCode) {
    const api = window.BeaguLevelUp;
    const queued = (Array.isArray(state.levelUpQueue) ? state.levelUpQueue : [])
      .slice()
      .sort((a, b) => Number(a.to) - Number(b.to));
    state.levelUpQueue = [];
    persist();
    if (api && queued.length) {
      const list = queued.map((item) => ({
        from: item.from,
        to: item.to,
        total: item.total,
        personalCode: personalCode || "",
        reason: "survey",
      }));
      if (typeof api.queue === "function") {
        api.queue(list);
      } else if (typeof api.celebrate === "function") {
        // 구버전 축하 스크립트가 실려 있으면 한 개만이라도 연다.
        api.celebrate(list[0]);
      }
    }
    if (levelUpHeld) {
      levelUpHeld = false;
      if (api && typeof api.release === "function") api.release();
    }
  }

  function setSaveState(text) {
    if (saveState) saveState.textContent = text;
  }

  function refreshStartLabel() {
    const pts = computeEarnedPoints(state.completedStages, state.awardedPoints);
    const hasProgress = Boolean(state.sessionId) || Object.keys(state.answers || {}).length > 0 || Boolean(state.school) || state.step > 0;
    if (!hasProgress) {
      startBtn.textContent = "설문 시작";
      return;
    }
    const def = STAGE_DEFS[state.stage] || STAGE_DEFS[1];
    const where = state.step === -1
      ? (state.legacyCompleted ? "모든 단계 완료" : `${state.stage}단계 완료`)
      : state.step === 0
        ? "학교 선택"
        : `${state.stage}단계 ${state.step}번 문항(${def.questions[state.step - 1] || ""})`;
    // v2.02.30a #1938·#1939: 「이어서 설문하기」 다음에 줄바꿈(버튼은 white-space:pre-line·가운데 정렬).
    startBtn.textContent = pts > 0 ? `이어서 설문하기\n${where} (배구공 ${pts}개)` : `이어서 설문하기\n${where}`;
  }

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
      personalCode: typeof state.personalCode === "string" && state.personalCode ? state.personalCode : null,
      levelUpQueue: Array.isArray(state.levelUpQueue) ? state.levelUpQueue : [],
      legacyCompleted: state.legacyCompleted === true,
    });
    if (!state.saving) setSaveState("임시저장됨 · 이 기기에 보관 중");
  }

  function enterFocus() {
    document.body.classList.add(FOCUS_CLASS);
    root.hidden = false;
    focusBar.hidden = false;
    holdLevelUpWhileSurveying();
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function exitFocus() {
    persist();
    document.body.classList.remove(FOCUS_CLASS);
    focusBar.hidden = true;
    root.hidden = true;
    refreshStartLabel();
    try {
      startBtn.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (_) {
      // ignore
    }
    refreshStartLabel();
  }

  focusBar.addEventListener("click", (e) => {
    if (e.target.closest("#bssFocusClose")) exitFocus();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !document.body.classList.contains(FOCUS_CLASS)) return;
    if (document.getElementById("beaguLevelUpOverlay")) return;
    exitFocus();
  });

  function placeAtNextUnanswered() {
    const completed = new Set(state.completedStages.map(Number));
    let stage = 1;
    while (stage <= LAST_STAGE && completed.has(stage)) stage += 1;
    if (stage > LAST_STAGE) {
      state.stage = LAST_STAGE;
      state.step = -1;
      return;
    }
    const def = STAGE_DEFS[stage];
    state.stage = stage;
    if (stage === 1 && !state.school) {
      state.step = 0;
      return;
    }
    const idx = def.questions.findIndex((q) => {
      const spec = getQuestionSpec(q);
      if (spec?.optional) return false;
      return !isQuestionAnswered(q, state.answers[q]);
    });
    state.step = idx >= 0 ? idx + 1 : def.questions.length;
  }

  async function hydrateFromServer() {
    try {
      const r = await callSurveyApi("resume_session", {});
      if (!r || r.error || !r.session_id) return false;
      const sid = r.session_id;
      const serverAnswers = r.answers && typeof r.answers === "object" && !Array.isArray(r.answers) ? r.answers : {};
      const hadLocalProgress = Object.keys(state.answers || {}).length > 0 || state.step > 0;
      if (state.sessionId && state.sessionId !== sid) return false;
      state.sessionId = sid;
      if (typeof r.personal_code === "string" && r.personal_code) state.personalCode = r.personal_code;
      const merged = { ...serverAnswers };
      for (const [k, v] of Object.entries(state.answers || {})) {
        if (v !== undefined && v !== null && v !== "") merged[k] = v;
      }
      state.answers = merged;
      const cs = Array.isArray(r.completed_stages) ? r.completed_stages.map(Number).filter((n) => n >= 1 && n <= LAST_STAGE) : [];
      const known = new Set(state.completedStages.map(Number));
      for (const n of cs) known.add(n);
      state.completedStages = [...known].sort((a, b) => a - b);
      if (r.school_id && (!state.school || state.school.school_id !== r.school_id)) {
        let school = { school_id: r.school_id, school_name: "", sido: "", support_office: "" };
        try {
          if (typeof supabaseClient !== "undefined") {
            const { data } = await supabaseClient.from("schools").select("school_id,school_name,sido,support_office").eq("school_id", r.school_id).maybeSingle();
            if (data) school = data;
          }
        } catch (_) {
          // 이름을 못 불러와도 school_id로 진행한다.
        }
        state.school = school;
      }
      // v2.02.45 lvfix1(P1-3): 6단계 분할 전 완주(status='completed', 5단계까지)는 6단계(Q51)를 제시하면
      //  제출 RPC 가 SESSION_COMPLETED 로 막아 완료 화면·보류 레벨업 축하가 영영 열리지 않는다.
      //  서버가 완주라 한 세션이므로 완료 화면으로 보낸다(서버·데이터 변경 없음).
      const legacyCompleted = isLegacyCompletedResume(r);
      state.legacyCompleted = legacyCompleted;
      if (legacyCompleted) {
        if (!state.completedStages.includes(LAST_STAGE)) {
          state.completedStages = [...state.completedStages, LAST_STAGE].sort((a, b) => a - b);
        }
        // 분할 전 5단계가 Q51 주관식이고 지금 6단계다 — 이 기기 초안에 남은 5단계 점수를 6단계로 옮긴다.
        if (state.awardedPoints[LAST_STAGE] === undefined && state.awardedPoints[5] !== undefined) {
          state.awardedPoints[LAST_STAGE] = state.awardedPoints[5];
        }
        state.stage = LAST_STAGE;
        state.step = -1;
        state.statusText = "";
        state.notice = "이미 모든 단계를 마친 설문입니다. 완료 화면을 보여 드려요.";
      } else if (!hadLocalProgress && (Object.keys(serverAnswers).length > 0 || cs.length > 0)) {
        placeAtNextUnanswered();
        const def = STAGE_DEFS[state.stage] || STAGE_DEFS[1];
        const where = state.step === -1 ? `${state.stage}단계 완료` : state.step === 0 ? "학교 선택" : `${state.stage}단계 ${state.step}번 문항(${def.questions[state.step - 1] || ""})`;
        state.notice = `이전 작성 내역을 불러왔습니다. ${where}부터 바로 이어서 진행합니다.`;
      }
      persist();
      // v2.02.03 — 이어하기 응답에 회원번호가 있으면 세션이 없을 때만 한 번 자동 로그인한다.
      if (typeof r.personal_code === "string" && r.personal_code) void autoLoginWithSurveyCode(r.personal_code);
      return true;
    } catch (_) {
      return false;
    }
  }

  function clearAttention() {
    attention = null;
  }

  function applyAttention() {
    if (!attention) return;
    // v2.02.32: body.innerHTML 을 바꾼 직후라 레이아웃이 아직 자리 잡기 전이다 — 두 프레임 뒤에
    // 첫 누락 행(attention.rowIndex)을 화면 가운데로 확실히 스크롤하고, 그 행의 첫 버튼에 초점을 둔다.
    const run = () => {
      if (!attention) return;
      const firstRow = attention.rowIndex != null ? body.querySelector(`.bss-grid-row[data-row-index="${attention.rowIndex}"]`) : null;
      const target = firstRow || body.querySelector(".bss-card");
      if (!target) return;
      try {
        target.scrollIntoView({ behavior: "smooth", block: firstRow ? "center" : "start" });
      } catch (_) {
        try { target.scrollIntoView(); } catch (_) {}
      }
      const focusable = target.querySelector("button, select, textarea, input");
      if (focusable) {
        try {
          focusable.focus({ preventScroll: true });
        } catch (_) {
          // ignore
        }
      }
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => requestAnimationFrame(run));
      // 스크롤이 부드러운 동작을 지원하지 않는 환경에서도 한 번 더 자리를 맞춘다.
      setTimeout(run, 60);
    } else run();
  }

  function validateStageLocal(stageDef) {
    for (let i = 0; i < stageDef.questions.length; i += 1) {
      const q = stageDef.questions[i];
      const spec = getQuestionSpec(q);
      if (spec?.optional) continue;
      const val = state.answers[q];
      if (!isQuestionAnswered(q, val)) {
        const rows = spec?.kind === "grid"
          ? (spec.rows || []).map((row, idx) => (isGridRowAnswered(spec, val && typeof val === "object" ? val[row] : undefined) ? -1 : idx)).filter((idx) => idx >= 0)
          : [];
        return { ok: false, qKey: q, step: i + 1, rows, reason: "EMPTY" };
      }
      const v = validateAnswerValue(q, val);
      if (!v.ok) return { ok: false, qKey: q, step: i + 1, rows: v.row ? [spec.rows.indexOf(v.row)] : [], error: v.error };
    }
    if (stageDef.stage === 2) {
      const problem = timeOrderProblem(state.answers);
      if (problem) return { ok: false, qKey: "Q20", step: stageDef.questions.indexOf("Q20") + 1, rows: [], error: "TIME_ORDER", message: problem };
    }
    return { ok: true };
  }

  function jumpToCheckFailure(check) {
    if (typeof check.step === "number" && check.step >= 1) state.step = check.step;
    state.saving = false;
    state.statusText = check.message
      ? check.message
      : check.error
        ? `${check.qKey} 문항: ${ANSWER_ERROR_LABELS[check.error] || "응답을 다시 확인해 주세요."}`
        : `${check.qKey} 문항${check.rows?.length ? `의 ${check.rows.length}개 행` : ""}에 답하지 않았어요. 강조된 곳에서 답을 골라 주세요.`;
    // v2.02.32: 빠진 행 전체(rows)와 첫 누락 행(rowIndex)을 함께 기억해 안내 배너·강조·스크롤에 쓴다.
    const rows = Array.isArray(check.rows) ? check.rows.filter((n) => Number.isInteger(n) && n >= 0) : [];
    attention = { qKey: check.qKey, rowIndex: rows.length ? rows[0] : null, rows };
    persist();
    render();
    applyAttention();
  }

  function handleSubmitError(res) {
    const err = String(res?.error || "");
    const invalid = Array.isArray(res?.invalid) ? res.invalid : [];
    const missing = Array.isArray(res?.missing) ? res.missing : [];
    const firstInvalid = invalid[0];
    const qKey = firstInvalid?.question || missing[0] || null;
    const stageDef = STAGE_DEFS[state.stage] || STAGE_DEFS[1];
    if (qKey) {
      const idx = stageDef.questions.indexOf(qKey);
      if (idx >= 0) state.step = idx + 1;
      const spec = getQuestionSpec(qKey);
      let rowIndex = null;
      if (firstInvalid?.row && spec?.rows) {
        const r = spec.rows.indexOf(firstInvalid.row);
        if (r >= 0) rowIndex = r;
      }
      // v2.02.32: 서버가 행을 알려 주지 않아도(빠진 문항) 그리드 문항이면 아직 답하지 않은 행을 직접 찾아
      // 첫 누락 행으로 스크롤하고, 빠진 행 모두를 강조한다(배타 열 충돌처럼 답은 있으나 틀린 행은 firstInvalid.row).
      let rows = [];
      if (spec?.kind === "grid") {
        const val = state.answers[qKey];
        const mapVal = val && typeof val === "object" && !Array.isArray(val) ? val : {};
        rows = (spec.rows || []).map((r, i) => (isGridRowAnswered(spec, mapVal[r]) ? -1 : i)).filter((i) => i >= 0);
      }
      if (rowIndex == null && rows.length) rowIndex = rows[0];
      attention = { qKey, rowIndex, rows };
      if (firstInvalid) {
        const rowText = firstInvalid.row ? ` ‘${firstInvalid.row}’ 행` : "";
        state.statusText = `${qKey} 문항${rowText}: ${ANSWER_ERROR_LABELS[firstInvalid.error] || "응답을 다시 확인해 주세요."}`;
      } else {
        state.statusText = `답하지 않은 문항이 있어요: ${missing.join(", ")}. 강조된 문항에서 답을 골라 주세요.`;
      }
      return;
    }
    if (err === "STAGE_MISMATCH") state.statusText = "단계 순서가 맞지 않아 저장하지 못했어요. 페이지를 새로 고친 뒤 다시 이어서 진행해 주세요.";
    else if (err === "ALREADY_SUBMITTED" || err === "SESSION_COMPLETED") state.statusText = "이미 제출한 단계예요. 다음 단계로 넘어가 주세요.";
    else if (err === "SESSION_NOT_FOUND") state.statusText = "설문 세션을 찾지 못했어요. 페이지를 새로 고친 뒤 다시 시작해 주세요.";
    else if (err === "SCHOOL_REQUIRED" || err === "SCHOOL_REQUIRED_IN_STAGE_1") state.statusText = "학교를 먼저 선택해 주세요.";
    else state.statusText = `저장에 문제가 생겼어요(${err || "알 수 없는 오류"}). 입력은 이 기기에 임시저장되어 있으니 잠시 후 다시 시도해 주세요.`;
  }

  function render() {
    syncTimingStage();
    if (state.step === -1) return renderDone();
    if (state.stage === 1 && state.step === 0) return renderSchool();
    return renderQuestion();
  }

  function noticeHtml() {
    const parts = [];
    const lv0Line = state.lv0Notice || (state.personalCode && !(state.completedStages && state.completedStages.length)
      ? `Lv.0 회원번호 ${state.personalCode}로 시작해요. 설문에서 얻는 경험치와 배구공이 이 번호에 쌓여요.`
      : "");
    if (lv0Line) parts.push(`<p class="bss-resume-notice" role="status">🪪 ${escapeHtmlText(lv0Line)}</p>`);
    if (state.notice) parts.push(`<p class="bss-resume-notice" role="status">↩ ${escapeHtmlText(state.notice)}</p>`);
    return parts.join("");
  }

  function renderSchool() {
    const stageDef = STAGE_DEFS[1];
    const earnedPoints = computeEarnedPoints(state.completedStages, state.awardedPoints);
    body.innerHTML = `
      <div class="bss-header">
        <div class="bss-stage-row"><span>${stageDef.title}</span><span>경험치(EXP) ${earnedPoints}</span></div>
        <div class="bss-progress-track"><div class="bss-progress-fill" style="width:0%"></div></div>
      </div>
      ${noticeHtml()}
      <div class="bss-card">
        <span class="bss-q-kicker">STEP 0 · 학교 선택</span>
        <h2 class="bss-q-title">어느 학교의 이야기를 들려주시나요?</h2>
        <p class="bss-q-desc">근무 중이거나 최근 근무한 초등학교를 골라 주세요. 응답자 개인은 공개되지 않습니다.</p>
        <div class="bss-school-search">
          <input type="search" class="bss-school-input" id="bssSchoolInput" placeholder="학교 이름 검색 (예: 가나다초등학교)" autocomplete="off" value="${state.school ? escapeAttr(state.school.school_name) : ""}">
          <div class="bss-school-list" id="bssSchoolList"></div>
        </div>
        <p class="bss-status" id="bssStatus" role="status" aria-live="polite">${state.school ? `선택된 학교: ${escapeHtmlText(state.school.school_name)} (${escapeHtmlText(state.school.sido || "")})` : state.statusText}</p>
        <div class="bss-nav">
          <button type="button" class="bss-nav-btn" id="bssCloseBtn">닫기</button>
          <button type="button" class="bss-nav-btn primary" id="bssNextBtn" ${state.school ? "" : "aria-disabled=\"true\""}>1번 문항 시작하기</button>
        </div>
      </div>
    `;

    const input = body.querySelector("#bssSchoolInput");
    const list = body.querySelector("#bssSchoolList");
    const statusEl = body.querySelector("#bssStatus");
    let timer = null;
    let searchSeq = 0;
    let composing = false;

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
        list.innerHTML = `<p class="bss-school-empty" role="status">검색 결과가 없어요. 학교 이름을 더 길게 적어 보세요.</p>`;
        return;
      }
      list.innerHTML = rows.map(
        (s) => `
          <button type="button" class="bss-option-btn" data-school-id="${escapeAttr(s.school_id)}" aria-pressed="${state.school?.school_id === s.school_id}">
            <span>${escapeHtmlText(s.school_name)}</span>
            <span class="bss-school-meta">${escapeHtmlText(s.sido || "")} ${escapeHtmlText(s.support_office || "")}</span>
          </button>`,
      ).join("");
      list.querySelectorAll("[data-school-id]").forEach((btn, idx) => {
        btn.addEventListener("click", async () => {
          state.school = rows[idx];
          state.statusText = "";
          clearAttention();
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
    body.querySelector("#bssCloseBtn")?.addEventListener("click", () => exitFocus());
    body.querySelector("#bssNextBtn")?.addEventListener("click", async () => {
      if (!state.school) {
        state.statusText = "먼저 학교를 검색해서 골라 주세요.";
        if (statusEl) statusEl.textContent = state.statusText;
        input?.focus();
        return;
      }
      if (!state.sessionId) {
        setSaveState("설문 세션을 준비하고 있어요…");
        try {
          const inviteCode = getSurveyInviteCode();
          const started = await callSurveyApi("start", { device_hash: getDeviceHashStub(), ...(inviteCode ? { invite_code: inviteCode } : {}) });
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
      state.statusText = "";
      persist();
      render();
      window.scrollTo({ top: 0, behavior: "auto" });
    });
    applyAttention();
  }

  function renderQuestion() {
    const stageDef = STAGE_DEFS[state.stage] || STAGE_DEFS[1];
    const questions = stageDef.questions;
    const totalSteps = questions.length;
    if (state.step < 1) state.step = 1;
    if (state.step > totalSteps) state.step = totalSteps;
    const qKey = questions[state.step - 1];
    const spec = getQuestionSpec(qKey) || { kind: "choice", options: [], question: "" };
    const isSubjective = stageDef.pointsMode === "subjective";

    if (spec.kind === "time" && (!state.answers[qKey] || !/^\d{2}:\d{2}$/.test(state.answers[qKey] || ""))) {
      if (spec.default) {
        state.answers[qKey] = spec.default;
        persist();
      }
    }
    const currentVal = state.answers[qKey];
    const requiredQuestions = questions.filter((q) => !getQuestionSpec(q)?.optional);
    const answeredCount = requiredQuestions.filter((q) => isQuestionAnswered(q, state.answers[q])).length;
    const pct = isSubjective
      ? Math.round(((state.step - 1) / totalSteps) * 100)
      : Math.min(100, Math.round((answeredCount / (requiredQuestions.length || totalSteps)) * 100));
    const earnedPoints = computeEarnedPoints(state.completedStages, state.awardedPoints);
    const timeProblem = (qKey === "Q19" || qKey === "Q20") ? timeOrderProblem(state.answers) : "";
    const attentionActive = !!(attention && attention.qKey === qKey);
    const attentionRows = attentionActive && spec.kind === "grid"
      ? new Set([
          ...(spec.rows || []).map((row, idx) => (isGridRowAnswered(spec, currentVal && typeof currentVal === "object" && !Array.isArray(currentVal) ? currentVal[row] : undefined) ? -1 : idx)).filter((idx) => idx >= 0),
          ...(Array.isArray(attention.rows) ? attention.rows : []),
          ...(attention.rowIndex != null ? [attention.rowIndex] : []),
        ])
      : null;
    // v2.02.32: 제출 실패로 강조할 때 카드 맨 위에 눈에 띄는 안내 배너를 띄운다.
    const attentionRowCount = attentionActive ? Math.max(attentionRows ? attentionRows.size : 0, attention.rowIndex != null ? 1 : 0) : 0;
    const attentionMessage = !attentionActive ? "" : (attention.rows && attention.rows.length
      ? `답하지 않은 행이 ${attention.rows.length}개 있어요. ${attention.rows[0] + 1}번째 행부터 답을 골라 주세요.`
      : (state.statusText || (attention.rowIndex != null ? `${attention.rowIndex + 1}번째 행을 다시 확인해 주세요.` : "강조된 곳에서 답을 골라 주세요.")));
    const baseAnswered = isQuestionAnswered(qKey, currentVal);
    const localCheck = baseAnswered ? validateAnswerValue(qKey, currentVal) : { ok: false };
    const canProceed = baseAnswered && localCheck.ok && !timeProblem;
    const atLastStep = state.step === totalSteps;

    let inputHtml = "";
    if (spec.kind === "time") {
      inputHtml = renderTimeInput(spec, currentVal) + (timeProblem ? `<p class="bss-time-warning" id="bssTimeWarning" role="alert">⚠️ ${escapeHtmlText(timeProblem)}</p>` : "");
    } else if (spec.kind === "textarea" || spec.kind === "text") {
      inputHtml = `<textarea class="bss-textarea" id="bssTextarea" maxlength="${spec.maxLength || spec.max_length || SUBJECTIVE_MAX_CHARS}" placeholder="학교 분위기, 업무, 관리자, 동료 등 겪은 일을 구체적으로 적어 주세요 (건너뛰기 가능)">${escapeHtmlText(currentVal || "")}</textarea>
        <div class="bss-subjective-feedback" id="bssSubjectiveFeedback" aria-live="polite"></div>`;
    } else if (spec.kind === "multi") {
      inputHtml = renderMultiInput(spec, currentVal);
    } else if (spec.kind === "grid") {
      const mapVal = currentVal && typeof currentVal === "object" && !Array.isArray(currentVal) ? currentVal : {};
      const rows = spec.rows || [];
      const answeredRows = rows.filter((r) => isGridRowAnswered(spec, mapVal[r])).length;
      const missingIdx = rows.map((r, i) => (isGridRowAnswered(spec, mapVal[r]) ? -1 : i)).filter((i) => i >= 0);
      inputHtml = `<div class="bss-grid-progress" aria-live="polite">
          <span><strong>${answeredRows}</strong> / ${rows.length}행 응답</span>
          ${missingIdx.length ? `<button type="button" class="bss-grid-jump" id="bssJumpMissing">빠진 행으로 이동</button>` : `<span class="bss-grid-complete">✓ 모두 답했어요</span>`}
        </div>
        ${renderGridInput(spec, qKey, currentVal, attentionRows)}`;
    } else {
      inputHtml = renderChoiceInput(spec, qKey, currentVal);
    }

    const subjectiveScore = isSubjective ? scoreSubjectiveAnswer(currentVal || "", { prompt: spec.question }) : null;
    const submitLabel = atLastStep
      ? (isSubjective
          ? (subjectiveScore.points > 0 ? `6단계 제출하기 (+${subjectiveScore.points}개 예상)` : "건너뛰기 · 0개로 제출")
          : `${state.stage}단계 제출하기 (+${stageDef.points}개)`)
      : "다음 문항";

    body.innerHTML = `
      <div class="bss-header">
        <div class="bss-stage-row">
          <span>${stageDef.title} (${state.step} / ${totalSteps})</span>
          <span>${pct}% · 배구공 ${earnedPoints}개</span>
        </div>
        <div class="bss-progress-track"><div class="bss-progress-fill" style="width:${pct}%"></div></div>
      </div>
      ${noticeHtml()}
      ${attentionActive ? `<div class="bss-attention-banner" id="bssAttentionBanner" role="alert" tabindex="-1"><span class="bss-attention-icon" aria-hidden="true">⚠️</span><span class="bss-attention-text">${escapeHtmlText(attentionMessage)}</span>${attentionRowCount > 0 ? `<button type="button" class="bss-attention-jump" id="bssAttentionJump">첫 누락 행으로 이동</button>` : ""}</div>` : ""}
      <div class="bss-card${attentionActive && attention.rowIndex == null ? " is-attention" : ""}">
        <span class="bss-q-kicker">${qKey} · ${isSubjective ? "6스테이지 주관식 · " : ""}${escapeHtmlText(state.school?.school_name || "")}</span>
        <h2 class="bss-q-title">${escapeHtmlText(spec.question)}</h2>
        ${spec.description ? `<p class="bss-q-desc">${escapeHtmlText(spec.description)}</p>` : ""}
        ${inputHtml}
        <p class="bss-status" id="bssStatus" role="status" aria-live="polite">${escapeHtmlText(state.statusText)}</p>
        <div class="bss-nav">
          <button type="button" class="bss-nav-btn" id="bssPrevBtn">이전</button>
          <button type="button" class="bss-nav-btn primary${canProceed ? "" : " is-incomplete"}" id="bssNextBtn">
            ${submitLabel}
          </button>
        </div>
      </div>
    `;

    const feedbackBox = body.querySelector("#bssSubjectiveFeedback");
    if (feedbackBox) paintSubjectiveFeedback(feedbackBox, currentVal || "", spec.question);

    function flashStatus(text) {
      state.statusText = text;
      const el = body.querySelector("#bssStatus");
      if (el) el.textContent = text;
    }

    function recordAnswer(val, rerender = true) {
      state.answers[qKey] = val;
      state.statusText = "";
      state.notice = "";
      clearAttention();
      persist();
      const timing = timingForSave(qKey);
      if (state.sessionId) {
        setSaveState("저장 중…");
        callSurveyApi("save_answer", { question_key: qKey, value: val, timing })
          .then(() => setSaveState("임시저장됨 · 이 기기에 보관 중"))
          .catch(() => setSaveState("이 기기에만 임시저장됨"));
      }
      if (rerender) render();
    }

    // 선택형 (스펙트럼 포함)
    body.querySelectorAll("[data-opt]").forEach((btn) => {
      btn.addEventListener("click", () => recordAnswer(btn.getAttribute("data-opt"), true));
    });

    // 기타·그 밖의 요인 직접 입력
    const freeOpt = freeTextOption(spec);
    const freeInput = body.querySelector("#bssFreeText");
    if (freeInput && freeOpt) {
      const commitFreeText = (e) => {
        const text = String(e.target.value || "").slice(0, 300);
        const val = text.trim() ? { value: freeOpt, text } : freeOpt;
        state.answers[qKey] = val;
        persist();
        const timing = timingForSave(qKey);
        if (state.sessionId) callSurveyApi("save_answer", { question_key: qKey, value: val, timing }).catch(() => {});
      };
      freeInput.addEventListener("input", () => {
        clearTimeout(freeTextTimer);
        freeTextTimer = setTimeout(() => commitFreeText({ target: freeInput }), 450);
      });
      freeInput.addEventListener("blur", () => {
        clearTimeout(freeTextTimer);
        commitFreeText({ target: freeInput });
      });
    }

    // 다수 선택
    body.querySelectorAll("[data-multi-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const opt = btn.getAttribute("data-multi-opt");
        const prev = Array.isArray(state.answers[qKey]) ? [...state.answers[qKey]] : [];
        const ex = exclusiveOptions(spec);
        let next;
        if (prev.includes(opt)) {
          next = prev.filter((x) => x !== opt);
        } else if (ex.includes(opt)) {
          next = [opt];
        } else {
          next = [...prev.filter((x) => !ex.includes(x)), opt];
        }
        recordAnswer(next, true);
      });
    });

    // 그리드 (단일·복수·리커트 스펙트럼)
    body.querySelectorAll("[data-grid-row][data-grid-col]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const row = btn.getAttribute("data-grid-row");
        const col = btn.getAttribute("data-grid-col");
        const prev = state.answers[qKey] && typeof state.answers[qKey] === "object" && !Array.isArray(state.answers[qKey]) ? { ...state.answers[qKey] } : {};
        if (spec.likert) {
          prev[row] = col;
        } else if (spec.grid_multiple) {
          const ex = exclusiveColumns(spec);
          const cur = Array.isArray(prev[row]) ? [...prev[row]] : [];
          let next;
          if (cur.includes(col)) next = cur.filter((x) => x !== col);
          else if (ex.includes(col)) next = [col];
          else next = [...cur.filter((x) => !ex.includes(x)), col];
          if (next.length === 0) delete prev[row];
          else prev[row] = next;
        } else {
          prev[row] = col;
        }
        recordAnswer(prev, true);
      });
    });

    body.querySelector("#bssJumpMissing")?.addEventListener("click", () => {
      const mapVal = state.answers[qKey] && typeof state.answers[qKey] === "object" ? state.answers[qKey] : {};
      const missing = (spec.rows || []).map((r, i) => (isGridRowAnswered(spec, mapVal[r]) ? -1 : i)).filter((i) => i >= 0);
      const idx = missing[0];
      if (idx !== undefined) {
        attention = { qKey, rowIndex: idx, rows: missing };
        flashStatus(`아직 답하지 않은 행이 ${missing.length}개 있어요. ${idx + 1}번째 행부터 확인해 주세요.`);
        render();
        applyAttention();
      }
    });
    body.querySelector("#bssAttentionJump")?.addEventListener("click", () => {
      if (!attention) return;
      if (Array.isArray(attention.rows) && attention.rows.length) attention.rowIndex = attention.rows[0];
      applyAttention();
    });

    // 시각 선택
    body.querySelector("#bssTimeSelect")?.addEventListener("change", (e) => recordAnswer(e.target.value, true));
    body.querySelector("#bssTimeCustom")?.addEventListener("change", (e) => {
      const v = String(e.target.value || "").slice(0, 5);
      if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)) recordAnswer(v, true);
    });

    // 주관식
    body.querySelector("#bssTextarea")?.addEventListener("input", (e) => {
      const value = e.target.value;
      state.answers[qKey] = value;
      state.statusText = "";
      state.notice = "";
      persist();
      const f = feedbackBox ? paintSubjectiveFeedback(feedbackBox, value, spec.question) : buildSubjectiveFeedback(value, spec.question);
      const nextBtn = body.querySelector("#bssNextBtn");
      if (nextBtn) nextBtn.textContent = f.points > 0 ? `6단계 제출하기 (+${f.points}개 예상)` : "건너뛰기 · 0개로 제출";
    });
    body.querySelector("#bssTextarea")?.addEventListener("blur", (e) => {
      const timing = timingForSave(qKey);
      if (state.sessionId) {
        callSurveyApi("save_answer", { question_key: qKey, value: e.target.value, timing }).catch(() => {});
      }
    });

    body.querySelector("#bssPrevBtn")?.addEventListener("click", () => {
      clearAttention();
      state.statusText = "";
      state.notice = "";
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
      window.scrollTo({ top: 0, behavior: "auto" });
    });

    body.querySelector("#bssNextBtn")?.addEventListener("click", async () => {
      if (state.saving) return;
      const val = state.answers[qKey];
      if (!isQuestionAnswered(qKey, val)) {
        const rows = spec.kind === "grid"
          ? (spec.rows || []).map((r, i) => (isGridRowAnswered(spec, val && typeof val === "object" ? val[r] : undefined) ? -1 : i)).filter((i) => i >= 0)
          : [];
        attention = { qKey, rowIndex: rows.length ? rows[0] : null, rows };
        if (spec.kind === "grid") flashStatus(`아직 답하지 않은 행이 ${rows.length}개 있어요. 강조된 행부터 답을 골라 주세요.`);
        else if (spec.kind === "time") flashStatus("시각을 골라 주세요.");
        else if (spec.kind === "multi") flashStatus("보기를 하나 이상 골라 주세요.");
        else flashStatus("보기를 하나 골라 주세요.");
        render();
        return;
      }
      const checkOne = validateAnswerValue(qKey, val);
      if (!checkOne.ok) {
        const badRow = checkOne.row ? spec.rows.indexOf(checkOne.row) : null;
        attention = { qKey, rowIndex: badRow != null && badRow >= 0 ? badRow : null, rows: badRow != null && badRow >= 0 ? [badRow] : [] };
        flashStatus(`${qKey} 문항: ${ANSWER_ERROR_LABELS[checkOne.error] || "응답을 다시 확인해 주세요."}`);
        render();
        return;
      }
      if (timeProblem) {
        flashStatus(timeProblem);
        body.querySelector("#bssTimeWarning")?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      if (!atLastStep) {
        clearAttention();
        state.step += 1;
        state.statusText = "";
        persist();
        render();
        window.scrollTo({ top: 0, behavior: "auto" });
        return;
      }
      const stageCheck = validateStageLocal(stageDef);
      if (!stageCheck.ok) {
        jumpToCheckFailure(stageCheck);
        return;
      }
      await submitCurrentStage(stageDef);
    });

    if (attention) applyAttention();
  }

  async function submitCurrentStage(stageDef) {
    state.saving = true;
    state.statusText = `${state.stage}단계 응답을 저장하고 있어요...`;
    setSaveState("제출 중…");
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
          state.saving = false;
          handleSubmitError(res);
          return;
        }
      }
      if (res && Number.isFinite(Number(res.awarded_points))) {
        state.awardedPoints[state.stage] = Number(res.awarded_points);
      } else if (stageDef.pointsMode === "subjective") {
        const local = scoreSubjectiveAnswer(stageAnswers.Q51 || "", { prompt: getQuestionSpec("Q51")?.question });
        state.awardedPoints[state.stage] = local.points;
      } else {
        state.awardedPoints[state.stage] = stageDef.points;
      }
      if (!state.completedStages.includes(state.stage)) {
        state.completedStages.push(state.stage);
      }
      if (res && typeof res.participation_code === "string" && res.participation_code) {
        state.personalCode = res.participation_code;
      }
      state.step = -1;
      state.statusText = "";
      state.notice = "";
      state.lv0Notice = "";
      clearAttention();
      // v2.02.45 lvfix1(P1-1): 제출 성공 직후 헤더 레벨 배지를 바로 갱신한다(자동로그인 여부와 무관).
      //  서버 submit_stage 가 account_level(0→1→2)을 올리고 세션을 승격하므로 verify 를 다시 불러야
      //  Lv.0 잔상이 남지 않는다. 이전에는 autoLoginWithSurveyCode 가 성공할 때만 이 이벤트를 쐈다.
      try {
        window.dispatchEvent(new Event("beagu:level-state-change"));
      } catch (_) {
        // 상태 배지 갱신 실패는 무시한다.
      }
      if (res && res.level_up === true) {
        // v2.02.26 — 설문 중에는 축하 창을 띄우지 않고 모아 둔다(6단계 완료 뒤 순서대로).
        queueLevelUp({
          from: Math.max(0, (Number(res.level) || 1) - 1),
          to: Number(res.level) || 1,
          total: Number(res.total_points) || computeEarnedPoints(state.completedStages, state.awardedPoints),
        });
      }
      persist();
      // v2.02.03 — 방금 받은 회원번호로 이 브라우저의 회원 세션을 자동으로 연결한다.
      // 로그인이 늦어도 완료 화면은 2.5초 안에 보여 주고, 요청은 뒤에서 계속 진행된다.
      if (state.personalCode) {
        await Promise.race([
          autoLoginWithSurveyCode(state.personalCode),
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
      }
    } catch (_) {
      state.statusText = "서버와 연결이 잠시 끊겼어요. 입력한 내용은 이 기기에 임시저장되어 있으니 잠시 후 다시 제출해 주세요.";
      setSaveState("이 기기에만 임시저장됨");
    } finally {
      state.saving = false;
      render();
      // v2.02.32: 제출 실패로 강조할 곳(attention)이 있으면 맨 위로 되돌리지 않는다 —
      // 예전에는 이 scrollTo(top:0)가 방금 시작한 "첫 누락 행으로 스크롤"을 곧바로 취소해 Q45 같은
      // 그리드 문항에서 누락 행이 화면 밖에 남았다. attention 이 있을 때는 applyAttention 이 스크롤을 맡는다.
      if (attention) applyAttention();
      else window.scrollTo({ top: 0, behavior: "auto" });
    }
  }

  function renderDone() {
    setSaveState("저장 완료 · 이 기기에도 보관 중");
    const stageDef = STAGE_DEFS[state.stage] || STAGE_DEFS[1];
    const nextStage = state.stage < LAST_STAGE ? state.stage + 1 : null;
    const nextDef = nextStage ? STAGE_DEFS[nextStage] : null;
    const earnedPoints = computeEarnedPoints(state.completedStages, state.awardedPoints);
    const reachedLv2 = earnedPoints >= 200;
    const stageAwarded = stageDef.pointsMode === "subjective"
      ? Number(state.awardedPoints[state.stage] ?? 0) || 0
      : stageDef.points;
    const nextReward = nextDef
      ? (nextDef.pointsMode === "subjective" ? `최대 +${nextDef.points}개` : `+${nextDef.points}개`)
      : "";
    const title = state.stage === LAST_STAGE
      ? "모든 단계를 정성껏 마쳤습니다!"
      : reachedLv2
        ? "Lv.2 (배구공 200개) 달성을 축하합니다!"
        : `${stageDef.title} 응답을 마쳤습니다.`;
    const schoolQuery = state.school?.school_id ? `school-report.html?school_id=${encodeURIComponent(state.school.school_id)}` : null;
    const isFirstStage = state.stage === 1;

    // v2.02.03 — 매 완료 화면마다 몇 단계 했고 몇 개 남았는지 보여 준다.
    const completedSet = new Set(
      state.completedStages.map(Number).filter((n) => n >= 1 && n <= LAST_STAGE),
    );
    completedSet.add(state.stage);
    const completedCount = completedSet.size;
    const remainingCount = Math.max(0, LAST_STAGE - completedCount);
    const completedPct = Math.round((completedCount / LAST_STAGE) * 100);
    const progressLine = `${completedCount}/${LAST_STAGE} 단계 완료 · 남은 단계 ${remainingCount}개 · `
      + (nextDef ? `다음: ${nextDef.stage}스테이지(${nextReward})` : "모든 단계 완료");
    const stepsHtml = Array.from({ length: LAST_STAGE }, (_, i) => {
      const n = i + 1;
      const cls = completedSet.has(n) ? " is-done" : nextDef && n === nextDef.stage ? " is-next" : "";
      return `<span class="bss-done-step${cls}" aria-hidden="true"></span>`;
    }).join("");

    // v2.02.03 — 완료 화면 맨 위에 내 회원번호를 가장 크게 보여 준다.
    const personalCode = typeof state.personalCode === "string" && state.personalCode ? state.personalCode : "";
    const loginReady = hasLocalLevelSession();
    const memberNote = loginReady
      ? "이 번호로 내 회원증이 열려요. 이 기기에 자동으로 로그인했어요."
      : "이 번호로 회원증을 열 수 있어요. 회원증 화면에서 이 번호로 로그인해 주세요.";
    const memberHtml = personalCode
      ? `
          <div class="bss-done-member" id="bssDoneMember">
            <span class="bss-done-bounce" aria-hidden="true">🏐</span>
            <span class="bss-done-member-label">내 회원번호</span>
            <div class="bss-done-member-row">
              <strong class="bss-done-member-code" id="bssDoneMemberCode">${escapeHtmlText(personalCode)}</strong>
              <button type="button" class="bss-done-copy" id="bssDoneCopy">복사</button>
            </div>
            <p class="bss-done-member-note" id="bssDoneCopyStatus" role="status" aria-live="polite">${memberNote}</p>
            <p class="bss-done-member-keep" id="bssDoneMemberKeep">꼭 적어 두거나 기억해 주세요 — 기기를 바꾸면 이 번호가 필요해요</p>
          </div>`
      : "";

    let actions = "";
    if (isFirstStage && nextDef) {
      actions = `
        <div class="bss-done-actions bss-done-actions-three">
          <a class="bss-done-btn" id="bssGoMemberCard" href="member-card.html">🪪 회원증 확인</a>
          ${schoolQuery ? `<a class="bss-done-btn" id="bssGoSchoolReport" href="${schoolQuery}">🏫 내 학교 결과 보러 가기</a>` : ""}
          <button type="button" class="bss-done-btn primary" id="bssNextStageBtn">2단계 이어하기 (+${nextDef.points}개)</button>
        </div>`;
    } else if (nextDef) {
      actions = `
        <div class="bss-done-actions">
          <button type="button" class="bss-done-btn primary" id="bssNextStageBtn">${nextDef.title} 이어하기 (${nextReward})</button>
          ${schoolQuery ? `<a class="bss-done-btn" id="bssGoSchoolReport" href="${schoolQuery}">내 학교 결과 보러 가기</a>` : ""}
          <a class="bss-done-btn" id="bssGoMemberCard" href="member-card.html">회원증 확인</a>
        </div>`;
    } else {
      actions = `
        <div class="bss-done-actions">
          <a class="bss-done-btn primary" id="bssGoMemberCard" href="member-card.html">🪪 회원증에서 내 배구공 확인하기</a>
          ${schoolQuery ? `<a class="bss-done-btn" id="bssGoSchoolReport" href="${schoolQuery}">내 학교 결과 보러 가기</a>` : ""}
        </div>`;
    }

    body.innerHTML = `
      <div class="bss-done-stage">
        ${makeBallShower()}
        <div class="bss-done-box">
          ${memberHtml}
          ${state.legacyCompleted ? noticeHtml() : ""}
          <span class="bss-reward-pill">${state.legacyCompleted ? "🎉 모든 단계 완료" : `🎉 ${state.stage}단계 완료`}</span>
          <div class="bss-done-progress" id="bssDoneProgress">
            <div class="bss-done-steps" aria-hidden="true">${stepsHtml}</div>
            <div class="bss-progress-track"><div class="bss-progress-fill" style="width:${completedPct}%"></div></div>
            <p class="bss-done-progress-text" id="bssDoneProgressText">${escapeHtmlText(progressLine)}</p>
          </div>
          ${state.legacyCompleted && !(stageAwarded > 0) ? "" : `<div class="bss-done-count" aria-label="획득 배구공 ${stageAwarded}개">
            <span class="bss-done-plus">+</span><strong class="bss-done-num" id="bssDoneNum">${stageAwarded}</strong><span class="bss-done-unit">EXP·🏐 획득!</span>
          </div>`}
          <p class="bss-done-cum">경험치(EXP) <strong>${earnedPoints}</strong>${reachedLv2 ? " · Lv.2 달성" : earnedPoints >= 100 ? " · Lv.1 달성" : ""}</p>
          <h2 class="bss-q-title">${title}</h2>
          <p class="bss-q-desc">${state.school ? `${escapeHtmlText(state.school.school_name)} 기록이 안전하게 저장되었습니다.` : "응답이 안전하게 저장되었습니다."} ${nextDef ? `이어서 ${nextDef.title}(${nextReward})에 참여할 수 있어요.` : "모든 단계의 응답을 마쳤어요. 감사합니다."}</p>
          ${actions}
          <div class="bss-done-sub">
            ${state.legacyCompleted ? "" : '<button type="button" class="bss-link-btn" id="bssReviewBtn">이 단계 다시 보기</button>'}
            <button type="button" class="bss-link-btn" id="bssCloseDoneBtn">닫기 · 임시저장</button>
          </div>
        </div>
      </div>
    `;

    animateCountUp(body.querySelector("#bssDoneNum"), stageAwarded);
    body.querySelector("#bssDoneCopy")?.addEventListener("click", async () => {
      const status = body.querySelector("#bssDoneCopyStatus");
      try {
        await navigator.clipboard.writeText(personalCode);
        if (status) status.textContent = "회원번호를 복사했어요!";
      } catch (_) {
        try {
          const codeEl = body.querySelector("#bssDoneMemberCode");
          if (codeEl) {
            const range = document.createRange();
            range.selectNodeContents(codeEl);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(range);
          }
        } catch (_) {
          // 선택도 안 되면 문구만 남긴다.
        }
        if (status) status.textContent = "회원번호를 선택했어요. 길게 눌러 복사해 주세요.";
      }
    });

    // v2.02.26 — 설문 진행 중에는 레벨업 축하 창을 띄우지 않는다. 6단계까지 모두 마쳤을 때만
    // 보류해 둔 축하(예: Lv.1 → Lv.2)를 차례로 연다.
    if (completedCount >= LAST_STAGE) flushLevelUpQueue(personalCode);
    body.querySelector("#bssReviewBtn")?.addEventListener("click", () => {
      state.step = 1;
      persist();
      render();
      window.scrollTo({ top: 0, behavior: "auto" });
    });
    body.querySelector("#bssCloseDoneBtn")?.addEventListener("click", () => exitFocus());
    body.querySelector("#bssNextStageBtn")?.addEventListener("click", () => {
      if (!nextStage) return;
      state.stage = nextStage;
      state.step = 1;
      state.statusText = "";
      state.notice = "";
      clearAttention();
      persist();
      render();
      window.scrollTo({ top: 0, behavior: "auto" });
    });
  }

  refreshStartLabel();
  persist();

  // v2.02.26 — 학교별 조사 링크(participate.html?school=ID, QR의 &qr; 옛 survey.html?school=는 참여 페이지로 이동)는 그 학교를 자체설문에 미리 채운다.
  // QR(&qr)로 들어오면 그 학교가 입력된 채로 설문 화면을 바로 연다.
  // v2.02.28c — 홈 「설문참여」 CTA(participate.html?start=1) 또는 #survey-start 로 들어오면 설문 화면을 바로 연다.
  // QR(&qr) 자동 열기와 겹치지 않게 한 번만 클릭한다.
  let autoStartClicked = false;
  function autoStartFromQuery() {
    if (autoStartClicked) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const hash = window.location.hash;
      const wantsStart = params.get("start") === "1" || params.get("start") === "true" || hash === "#survey-start" || hash === "#survey";
      if (!wantsStart) return;
      autoStartClicked = true;
      startBtn.click();
    } catch (_) {}
  }
  (function applyLandingSchoolPrefill() {
    const prefill = window.BeaguSchoolSurveyPrefill;
    if (!prefill || typeof prefill.landingInfo !== "function") { autoStartFromQuery(); return; }
    Promise.resolve(prefill.landingInfo()).then(async (info) => {
      if (!info || !info.school) return;
      const s = info.school;
      const sameSchool = state.school && state.school.school_id === s.id;
      const hasProgress = Boolean(state.sessionId) || state.stage > 1 || state.step > 0
        || Object.keys(state.answers || {}).length > 0 || state.completedStages.length > 0;
      // 다른 학교로 이미 진행 중인 초안은 그 초안의 학교를 그대로 둔다.
      if (!sameSchool && hasProgress) return;
      let school = { school_id: s.id, school_name: s.name, sido: s.region, support_office: s.office };
      try {
        if (typeof supabaseClient !== "undefined" && supabaseClient && typeof supabaseClient.from === "function") {
          const { data } = await supabaseClient.from("schools").select("school_id,school_name,sido,support_office").eq("school_id", s.id).maybeSingle();
          if (data && data.school_id === s.id) school = data;
        }
      } catch (_) {
        // schools 표를 못 불러와도 공개 명부의 이름·지역으로 진행한다.
      }
      if (!state.school || state.school.school_id !== s.id) {
        state.school = school;
        persist();
      }
      if (info.qr) { autoStartClicked = true; startBtn.click(); }
    }).catch(() => {}).finally(() => { autoStartFromQuery(); });
  })();

  // v2.02.03 — 페이지 로드 시 이어하기 상태에 회원번호가 있으면 회원 세션이 없을 때만
  // 자동 로그인을 한 번 시도한다(autoLoginWithSurveyCode 내부 중복 가드).
  (function autoLoginOnLoad() {
    if (hasLocalLevelSession()) return;
    if (state.personalCode) {
      void autoLoginWithSurveyCode(state.personalCode);
      return;
    }
    try {
      const savedToken = localStorage.getItem(TOKEN_KEY);
      if (!/^[a-f0-9]{64}$/.test(savedToken || "")) return;
    } catch (_) {
      return;
    }
    callSurveyApi("resume_session", {})
      .then((r) => {
        const code = typeof r?.personal_code === "string" ? r.personal_code : "";
        if (!code) return false;
        if (!state.personalCode) {
          state.personalCode = code;
          persist();
        }
        return autoLoginWithSurveyCode(code);
      })
      .catch(() => {});
  })();

  let startClickBusy = false;
  startBtn.addEventListener("click", async () => {
    if (startClickBusy) return;
    startClickBusy = true;
    try {
      // v2.02.33a: 비회원은 설문 시작과 동시에 Lv.0 회원번호를 자동으로 발급받아 로그인한다.
      if (!hasLocalLevelSession()) {
        setSaveState("Lv.0 회원번호를 준비하고 있어요…");
        const issued = await ensureSurveyLv0Member();
        if (issued && issued.ok && issued.token) {
          state.personalCode = issued.memberNumber;
          state.lv0Notice = `Lv.0 회원번호 ${issued.memberNumber}로 시작해요. 설문에서 얻는 경험치와 배구공이 이 번호에 쌓여요.`;
          persist();
        }
      }
      if (!hydrated) {
        hydrated = true;
        await hydrateFromServer();
      }
      if (!state.notice && (state.sessionId || state.step > 0 || Object.keys(state.answers || {}).length > 0)) {
        if (!(state.stage === 1 && state.step === 0 && !state.school)) {
          const def = STAGE_DEFS[state.stage] || STAGE_DEFS[1];
          const where = state.step === -1
            ? `${state.stage}단계 완료 화면`
            : state.step === 0
              ? "학교 선택"
              : `${state.stage}단계 ${state.step}번 문항(${def.questions[state.step - 1] || ""})`;
          state.notice = `이전 작성 내역을 불러왔습니다. ${where}부터 바로 이어서 진행합니다.`;
        }
      }
      enterFocus();
      render();
      window.scrollTo({ top: 0, behavior: "auto" });
    } finally {
      startClickBusy = false;
    }
  });

  // 창을 숨기거나 나가기 전에 임시저장
  window.addEventListener("pagehide", () => persist());
  document.addEventListener("visibilitychange", () => { if (document.hidden) persist(); });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountSelfSurvey, { once: true });
  } else {
    mountSelfSurvey();
  }
}
