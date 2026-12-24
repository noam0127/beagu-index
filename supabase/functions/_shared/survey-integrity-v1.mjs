// 배구지수 설문 무결성 탐지 엔진 v1 (survey-integrity-v1)
// -----------------------------------------------------------------------------
// 목적: 2026 자체설문(beagu-survey-api)과 2025·2026 구글폼 로데이터를 같은 규칙으로
//       검사하기 위한 의존성 없는(Deno/Node 공용) 순수 ESM 모듈.
//
// 3대 축
//   A. low_effort   : 허술·무성의 응답 (스피더, 일직선, 논리 모순, 주관식 무성의)
//   B. manipulation : 조작·조직적 왜곡 (같은 학교 단시간 버스트, 동일·유사 응답 벡터, 문구 복붙,
//                     학교 분포 이탈·방향성 왜곡, 학교 내 이질 응답)
//   C. non_teacher  : 비교사(교사가 아닌 사람) 판별 (명시적 자기노출, 교사 현장 어휘 부재,
//                     업무 지식 결손, 비초등·비정상 학교명, 실무 정합성)
//
// 출력
//   integrity_score (0~100, 높을수록 위험)
//   risk_level: normal | caution | hold_review | suspect_manipulation | suspect_non_teacher
//   axis_scores: { low_effort, manipulation, non_teacher } (각 0~100)
//   flags: [{ code, axis, weight, detail }]
//   reasons: [한국어 설명 문자열]
//
// 주의
//   * 원응답(개인 응답)은 이 모듈이 저장하지 않는다. 순수 계산만 한다.
//   * 모든 규칙은 "확정 판정"이 아니라 "검토 우선순위"를 만들기 위한 신호다.
//     특히 어휘 부재·소규모 학교 분포 이탈은 약한 신호로만 가중한다.
// -----------------------------------------------------------------------------

export const INTEGRITY_VERSION = "survey-integrity-v1.0.0";

export const RISK_LEVELS = Object.freeze([
  "normal",
  "caution",
  "hold_review",
  "suspect_manipulation",
  "suspect_non_teacher",
]);

const CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳㉑㉒㉓㉔㉕㉖㉗㉘㉙㉚";

export const DEFAULT_CONFIG = Object.freeze({
  speed: Object.freeze({
    superhumanPerQuestionMs: 800,
    fastPerQuestionMs: 1500,
    cautionPerQuestionMs: 2500,
    quickAnswerMs: 500,
    quickRatioHigh: 0.5,
    quickRatioCaution: 0.25,
    stage1MinMs: 8000,
    totalMinMs: 30000,
    totalMinQuestions: 20,
    baselineZHigh: -3.5,
    baselineZCaution: -2.5,
  }),
  straightline: Object.freeze({
    minItems: 6,
    minItemsStrong: 8,
    longestRunHigh: 8,
    longestRunModerate: 6,
    modalRatioHigh: 0.85,
    modalRatioModerate: 0.75,
    lowStd: 0.5,
    lowVarModalRatio: 0.7,
  }),
  text: Object.freeze({
    placeholderMaxChars: 100,
    repeatedCharRun: 5,
    lowUniqueMinChars: 15,
    lowUniqueMaxChars: 80,
    lowUniqueRatio: 0.3,
  }),
  burst: Object.freeze({
    pairWindowMs: 60_000,
    pairWeight: 12,
    moderateCount: 3,
    moderateWindowMs: 10 * 60_000,
    moderateWeight: 20,
    strongCount: 5,
    strongWindowMs: 30 * 60_000,
    strongWeight: 30,
    regularIntervalMinCount: 4,
    regularIntervalCv: 0.2,
    regularIntervalMaxMeanMs: 10 * 60_000,
    regularIntervalWeight: 25,
  }),
  duplicate: Object.freeze({
    minSubstantive: 15,
    exactWeight: 40,
    exactFastWindowMs: 120_000,
    nearJaccardHigh: 0.95,
    nearJaccardModerate: 0.9,
    nearWeightHigh: 25,
    nearWeightModerate: 10,
    textMinChars: 20,
    textShingleSize: 3,
    textExactWeight: 35,
    textJaccardHigh: 0.8,
    textJaccardModerate: 0.6,
    textWeightHigh: 25,
    textWeightModerate: 12,
  }),
  outlier: Object.freeze({
    schoolMinN: 3,
    zExtreme: 2.5,
    directionConsistencyMin: 5,
    memberWeight: 10,
    leaveOneOutMinN: 4,
    leaveOneOutMinItems: 8,
    leaveOneOutZ: 2.0,
    leaveOneOutRatio: 0.6,
    leaveOneOutWeight: 15,
  }),
  nonTeacher: Object.freeze({
    explicitWeight: 60,
    familyMarkerWeight: 25,
    familyMarkerMinHits: 2,
    familyMarkerSingleWeight: 8,
    noContextWeight: 8,
    noContextMinChars: 30,
    knowledgeMinItems: 10,
    knowledgeRatioCaution: 0.5,
    knowledgeRatioHigh: 0.7,
    knowledgeCautionWeight: 10,
    knowledgeHighWeight: 20,
    nonElementaryWeight: 25,
    testSchoolWeight: 25,
    junkSchoolWeight: 15,
  }),
  risk: Object.freeze({
    caution: 20,
    holdReview: 40,
    suspect: 60,
    suspectAxisMin: 40,
  }),
});

// ---------------------------------------------------------------------------
// 2026 자체설문 문항 스펙(탐지용 최소 정보)
// ---------------------------------------------------------------------------
export const SURVEY_2026_SPEC = Object.freeze({
  year: 2026,
  likertSequence: Object.freeze([
    "Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q07", "Q08", "Q09", "Q10", "Q11",
    "Q49#0", "Q49#1",
  ]),
  substantiveMaxOrdinal: 5,
  stageQuestionCounts: Object.freeze({ 1: 13, 2: 14, 3: 10, 4: 14, 5: 1 }),
  knowledgeItems: Object.freeze([
    "Q22#0", "Q22#1", "Q22#2",
    "Q27#0", "Q27#1", "Q27#2", "Q27#3", "Q27#4",
    "Q31",
    "Q32#0", "Q32#1", "Q32#2", "Q32#3", "Q32#4", "Q32#5", "Q32#6",
    "Q33#0", "Q33#1", "Q33#2",
    "Q44",
    "Q46#0", "Q46#1", "Q46#2", "Q46#3", "Q46#4", "Q46#5", "Q46#6",
    "Q47#0", "Q47#1", "Q47#2",
    "Q48#0", "Q48#1", "Q48#2", "Q48#3",
  ]),
  dontKnowTexts: Object.freeze([
    "잘 모르겠다", "잘 모르거나 당시 참여하지 않았다", "판단하기 어렵다", "판단하기 어렵거나 잘 모르겠다",
    "해당하지 않거나 판단하기 어렵다", "미정·잘 모르겠다", "미정 · 잘 모르겠다", "대상 학생이 없다",
  ]),
  texts: Object.freeze({
    homeroomNone: "담임교사가 아니다",
    dontKnow: "잘 모르겠다",
  }),
  multiGroups: Object.freeze({
    Q26: Object.freeze({ exclusive: ["위 업무 중 교사가 담당하는 업무가 없다", "잘 모르겠다"] }),
    Q35: Object.freeze({ exclusive: ["위 항목에 해당하는 행사·활동이 없다", "잘 모르겠다"] }),
    Q36: Object.freeze({ exclusive: ["위 항목에 해당하는 행사·활동이 없다", "잘 모르겠다"] }),
    Q37: Object.freeze({ exclusive: ["교직원 스포츠활동을 운영하지 않는다", "잘 모르겠다"] }),
  }),
});

// ---------------------------------------------------------------------------
// 2025 구글폼 문항 스펙(탐지용 최소 정보)
//   L01..L30 = CSV 19..48열, L31..L50 = CSV 49..68열(있다/없다/모름), L51=주관식
// ---------------------------------------------------------------------------
export const SURVEY_2025_SPEC = Object.freeze({
  year: 2025,
  likertSequence: Object.freeze([
    "L01", "L02", "L05", "L07", "L08", "L10", "L11", "L12",
    "L13", "L15", "L16", "L17", "L18", "L19", "L20", "L21",
    "L22", "L23", "L24", "L25", "L26", "L27", "L28", "L29",
  ]),
  substantiveMaxOrdinal: 5,
  stageQuestionCounts: Object.freeze({ 1: 30 }),
  knowledgeItems: Object.freeze([
    "L31", "L32", "L33", "L34", "L35", "L36", "L37", "L38", "L39", "L40",
    "L41", "L42", "L43", "L44", "L45", "L46", "L47", "L48", "L49", "L50",
    "L06", "L09",
  ]),
  dontKnowTexts: Object.freeze(["모름", "모른다", "모르겠다", "잘 모름", "잘모름", "잘 모르겠다", "모르겠음", "모름."]),
  texts: Object.freeze({}),
  multiGroups: Object.freeze({}),
  legacy: Object.freeze({
    friendshipBehavior: "L13",
    friendshipExists: "L44",
    friendshipNoneText: "안 한다",
    existsYes: "있다",
    existsNo: "없다",
    avoidedGrade: "L30",
  }),
});

export function specForYear(year) {
  if (Number(year) === 2025) return SURVEY_2025_SPEC;
  if (Number(year) === 2026) return SURVEY_2026_SPEC;
  return null;
}

// ---------------------------------------------------------------------------
// 기본 유틸
// ---------------------------------------------------------------------------
export function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

export function deepMergeConfig(overrides = {}) {
  const out = {};
  for (const [k, v] of Object.entries(DEFAULT_CONFIG)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) ? { ...v } : v;
  }
  if (overrides && typeof overrides === "object") {
    for (const [k, v] of Object.entries(overrides)) {
      if (v && typeof v === "object" && !Array.isArray(v) && out[k] && typeof out[k] === "object") {
        out[k] = { ...out[k], ...v };
      } else {
        out[k] = v;
      }
    }
  }
  return out;
}

export function normalizeSpace(s) {
  return String(s ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
}

export function parseCircledOption(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.normalize("NFC").trim();
  if (!s) return null;
  const idx = CIRCLED.indexOf(s[0]);
  if (idx >= 0) return { ordinal: idx + 1, text: s.slice(1).trim() };
  const m = s.match(/^(\d{1,2})[.)]\s*(.+)$/);
  if (m) return { ordinal: Number(m[1]), text: m[2].trim() };
  return null;
}

export function stripOptionPrefix(raw) {
  const s = normalizeSpace(raw);
  if (!s) return "";
  const c = parseCircledOption(s);
  return c ? normalizeSpace(c.text) : s;
}

export function splitMulti(raw) {
  const s = normalizeSpace(raw);
  if (!s) return [];
  const parts = s.split(/,\s*(?=[①-⑳㉑-㉚])/u).map((p) => p.trim()).filter(Boolean);
  return parts.map((p) => {
    const c = parseCircledOption(p);
    return normalizeSpace(c ? c.text : p);
  });
}

export function parseTimeToMinutes(raw, { clockOut = false } = {}) {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw !== "string") return null;
  const s = normalizeSpace(raw);
  if (!s) return null;
  let m = s.match(/^(?:(오전|오후|AM|PM)\s*)?(\d{1,2}):(\d{2})(?::\d{2})?$/i);
  if (!m) return null;
  const apRaw = m[1];
  let h = Number(m[2]);
  const mi = Number(m[3]);
  if (mi > 59 || h > 24) return null;
  if (apRaw) {
    const isPM = apRaw === "오후" || apRaw.toUpperCase() === "PM";
    h = h % 12;
    if (isPM) h += 12;
    // Google Forms 시간 문항은 오후 4:30을 "오전 4:30"으로 저장하는 경우가 있다(실데이터 확인).
    if (clockOut && !isPM && apRaw === "오전" && h >= 1 && h <= 6) h += 12;
  } else if (clockOut && h >= 1 && h <= 6) {
    h += 12;
  }
  return h * 60 + mi;
}

export function stableHash(str) {
  // FNV-1a 64-bit (BigInt) → 16자리 hex. 저장·비교용 그룹핑 해시.
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= BigInt(s.charCodeAt(i));
    h = (h * prime) & mask;
  }
  return h.toString(16).padStart(16, "0");
}

export function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

export function stdPop(arr) {
  if (!arr.length) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((a, b) => a + (b - m) ** 2, 0) / arr.length);
}

export function median(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function mad(arr) {
  if (!arr.length) return 0;
  const m = median(arr);
  return median(arr.map((x) => Math.abs(x - m)));
}

export function robustZ(value, baseline) {
  if (!baseline || !Number.isFinite(baseline.median)) return null;
  const scale = baseline.mad > 0 ? baseline.mad : (baseline.std || 0);
  if (!scale) return null;
  return (0.6745 * (value - baseline.median)) / scale;
}

export function buildTimingBaseline(samples) {
  const clean = samples.filter((x) => Number.isFinite(x) && x > 0);
  if (clean.length < 5) return { n: clean.length, median: null, mad: null, std: null };
  return {
    n: clean.length,
    median: median(clean),
    mad: mad(clean),
    std: stdPop(clean),
  };
}

// ---------------------------------------------------------------------------
// 주관식 텍스트 분석
// ---------------------------------------------------------------------------
const PLACEHOLDER_WORDS = new Set([
  "없음", "없다", "없어요", "없습니다", "없습니다!", "없습니다.", "없음.", "네", "예", "ㅇ", "ㅋ",
  "ㄴㄴ", "ㅇㅇ", "ㄹㅇ", "ㄴ",
  "모름", "모르겠음", "모르겠다", "0", "x", "X", "n/a", "N/A", "na",
]);

export function analyzeFreeText(raw) {
  const text = String(raw ?? "").normalize("NFC").trim();
  const noSpace = text.replace(/\s+/g, "");
  const compactLength = noSpace.length;
  const length = text.length;
  if (!compactLength) {
    return {
      length: 0, compactLength: 0, empty: true, placeholder: true, lowEffort: false,
      sameCharRun: 0, jamoOnly: false, keyboardMash: false, uniqueCharRatio: 0, flags: [],
    };
  }
  const placeholder =
    PLACEHOLDER_WORDS.has(noSpace) ||
    PLACEHOLDER_WORDS.has(noSpace.replace(/[.!~]+$/g, "")) ||
    /^[.\-~!?,;:·…]+$/.test(noSpace);

  let sameCharRun = 0;
  let cur = 0;
  let prev = "";
  for (const ch of noSpace) {
    const alnum = /[가-힣a-zA-Z0-9ㄱ-ㅎㅏ-ㅣ]/.test(ch);
    if (alnum) {
      cur = ch === prev ? cur + 1 : 1;
      prev = ch;
    } else {
      cur = 0;
      prev = "";
    }
    if (cur > sameCharRun) sameCharRun = cur;
  }
  const jamoOnly = compactLength >= 2 && /^[ㄱ-ㅎㅏ-ㅣ]+$/.test(noSpace);
  const keyboardMash = /(asdf|qwer|zxcv|qwerty|ㅁㄴㅇㄹ|ㄹㅇㄴㅁ|1234|ㄱㄴㄷㄹ|ㅏㅑㅓㅕ)/i.test(noSpace);
  const uniqueCharRatio = new Set(noSpace).size / Math.max(1, compactLength);
  const lowUnique =
    compactLength >= DEFAULT_CONFIG.text.lowUniqueMinChars &&
    compactLength <= DEFAULT_CONFIG.text.lowUniqueMaxChars &&
    uniqueCharRatio < DEFAULT_CONFIG.text.lowUniqueRatio;

  const flags = [];
  if (!placeholder) {
    if (jamoOnly) flags.push({ code: "TEXT_JAMO_ONLY", weight: 25, detail: "자음·모음만 나열" });
    if (keyboardMash) flags.push({ code: "TEXT_KEYBOARD_MASH", weight: 25, detail: "키보드 자판 나열/반복 문자열" });
    if (sameCharRun >= DEFAULT_CONFIG.text.repeatedCharRun) {
      flags.push({ code: "TEXT_REPEATED_CHAR", weight: 20, detail: `같은 문자 ${sameCharRun}회 연속` });
    }
    if (lowUnique) flags.push({ code: "TEXT_LOW_DIVERSITY", weight: 10, detail: "짧은 글에서 문자 종류가 지나치게 적음" });
  }
  return {
    length,
    compactLength,
    empty: false,
    placeholder,
    lowEffort: flags.length > 0,
    sameCharRun,
    jamoOnly,
    keyboardMash,
    uniqueCharRatio,
    flags,
  };
}

// ---------------------------------------------------------------------------
// A1. 스피더 탐지
// ---------------------------------------------------------------------------
export function detectSpeed(timing, config = DEFAULT_CONFIG, { baselineByStage = null, spec = null } = {}) {
  const cfg = config.speed || DEFAULT_CONFIG.speed;
  const flags = [];
  const metrics = {};
  if (!timing || typeof timing !== "object") return { flags, metrics };
  const { totalDurationMs, stageDurationsMs, questionDwellMs } = timing;

  let minPerQuestion = null;
  if (stageDurationsMs && typeof stageDurationsMs === "object") {
    for (const [stage, ms] of Object.entries(stageDurationsMs)) {
      const n = Number(ms);
      if (!Number.isFinite(n) || n <= 0) continue;
      const count = Number(timing.stageQuestionCounts?.[stage] ?? spec?.stageQuestionCounts?.[stage] ?? 0);
      if (count <= 0) continue;
      const perQ = n / count;
      if (minPerQuestion == null || perQ < minPerQuestion) minPerQuestion = perQ;
      if (Number(stage) === 1 && n < cfg.stage1MinMs) {
        flags.push({
          code: "SPEED_STAGE1_TOO_SHORT", axis: "low_effort", weight: 20,
          detail: `1스테이지 ${Math.round(n / 100) / 10}초(< ${cfg.stage1MinMs / 1000}초)`,
        });
      }
      if (baselineByStage && baselineByStage[stage]) {
        const z = robustZ(n, baselineByStage[stage]);
        if (z != null && z <= cfg.baselineZHigh) {
          flags.push({ code: "SPEED_BASELINE_OUTLIER", axis: "low_effort", weight: 20, detail: `스테이지 ${stage} 시간 z=${z.toFixed(1)}` });
        } else if (z != null && z <= cfg.baselineZCaution) {
          flags.push({ code: "SPEED_BASELINE_LOW", axis: "low_effort", weight: 10, detail: `스테이지 ${stage} 시간 z=${z.toFixed(1)}` });
        }
      }
    }
  }

  if (questionDwellMs && typeof questionDwellMs === "object") {
    const vals = Object.values(questionDwellMs).map(Number).filter((n) => Number.isFinite(n) && n >= 0);
    if (vals.length >= 5) {
      const avg = mean(vals);
      if (minPerQuestion == null) minPerQuestion = avg;
      const quickRatio = vals.filter((v) => v < cfg.quickAnswerMs).length / vals.length;
      metrics.questionDwellAvgMs = Math.round(avg);
      metrics.quickRatio = Math.round(quickRatio * 100) / 100;
      if (quickRatio >= cfg.quickRatioHigh) {
        flags.push({ code: "SPEED_QUICK_ANSWER_RATIO_HIGH", axis: "low_effort", weight: 30, detail: `문항의 ${Math.round(quickRatio * 100)}%가 ${cfg.quickAnswerMs}ms 미만 응답` });
      } else if (quickRatio >= cfg.quickRatioCaution) {
        flags.push({ code: "SPEED_QUICK_ANSWER_RATIO_CAUTION", axis: "low_effort", weight: 15, detail: `문항의 ${Math.round(quickRatio * 100)}%가 ${cfg.quickAnswerMs}ms 미만 응답` });
      }
    }
  }

  if (minPerQuestion != null) {
    metrics.minPerQuestionMs = Math.round(minPerQuestion);
    if (minPerQuestion < cfg.superhumanPerQuestionMs) {
      flags.push({ code: "SPEED_SUPERHUMAN", axis: "low_effort", weight: 45, detail: `문항당 평균 ${(minPerQuestion / 1000).toFixed(1)}초(< ${cfg.superhumanPerQuestionMs / 1000}초)` });
    } else if (minPerQuestion < cfg.fastPerQuestionMs) {
      flags.push({ code: "SPEED_FAST", axis: "low_effort", weight: 25, detail: `문항당 평균 ${(minPerQuestion / 1000).toFixed(1)}초(< ${cfg.fastPerQuestionMs / 1000}초)` });
    } else if (minPerQuestion < cfg.cautionPerQuestionMs) {
      flags.push({ code: "SPEED_FASTISH", axis: "low_effort", weight: 10, detail: `문항당 평균 ${(minPerQuestion / 1000).toFixed(1)}초(< ${cfg.cautionPerQuestionMs / 1000}초)` });
    }
  }

  if (Number.isFinite(totalDurationMs) && totalDurationMs > 0) {
    metrics.totalDurationMs = totalDurationMs;
    const totalQ = Number(timing.totalQuestions ?? 0);
    if (totalQ >= cfg.totalMinQuestions) {
      const perQ = totalDurationMs / totalQ;
      metrics.totalPerQuestionMs = Math.round(perQ);
      if (totalDurationMs < cfg.totalMinMs) {
        flags.push({ code: "SPEED_TOTAL_TOO_SHORT", axis: "low_effort", weight: 20, detail: `전체 ${Math.round(totalDurationMs / 1000)}초(< ${cfg.totalMinMs / 1000}초), 문항 ${totalQ}개` });
      } else if (perQ < cfg.fastPerQuestionMs) {
        flags.push({ code: "SPEED_TOTAL_FAST", axis: "low_effort", weight: 12, detail: `전체 문항당 ${(perQ / 1000).toFixed(1)}초` });
      }
    }
  }

  return { flags, metrics };
}

// ---------------------------------------------------------------------------
// A2. 일직선 응답 탐지
// ---------------------------------------------------------------------------
export function extractLikertSequence(ordinals = {}, spec) {
  if (!spec) return [];
  const maxOrd = spec.substantiveMaxOrdinal ?? 5;
  const seq = [];
  for (const key of spec.likertSequence) {
    const v = ordinals[key];
    if (Number.isInteger(v) && v >= 1 && v <= maxOrd) seq.push(v);
  }
  return seq;
}

export function detectStraightLining(seq, config = DEFAULT_CONFIG) {
  const cfg = config.straightline || DEFAULT_CONFIG.straightline;
  const n = seq.length;
  const flags = [];
  const metrics = { n };
  if (n < cfg.minItems) return { flags, metrics };

  let longestRun = 1;
  let cur = 1;
  for (let i = 1; i < n; i++) {
    cur = seq[i] === seq[i - 1] ? cur + 1 : 1;
    if (cur > longestRun) longestRun = cur;
  }
  const counts = new Map();
  for (const v of seq) counts.set(v, (counts.get(v) || 0) + 1);
  const modalRatio = Math.max(...counts.values()) / n;
  const sd = stdPop(seq);
  let entropy = 0;
  for (const c of counts.values()) {
    const p = c / n;
    entropy -= p * Math.log2(p);
  }
  const entropyNorm = counts.size > 1 ? entropy / Math.log2(counts.size) : 0;
  Object.assign(metrics, { longestRun, modalRatio: Math.round(modalRatio * 100) / 100, std: Math.round(sd * 100) / 100, entropyNorm: Math.round(entropyNorm * 100) / 100 });

  if (n >= cfg.minItemsStrong && longestRun >= cfg.longestRunHigh) {
    flags.push({ code: "STRAIGHTLINE_LONG_RUN", axis: "low_effort", weight: 35, detail: `같은 선택지 ${longestRun}문항 연속(전체 ${n}문항)` });
  } else if (n >= cfg.minItems && longestRun >= cfg.longestRunModerate) {
    flags.push({ code: "STRAIGHTLINE_RUN_MODERATE", axis: "low_effort", weight: 15, detail: `같은 선택지 ${longestRun}문항 연속` });
  }
  if (n >= cfg.minItemsStrong && modalRatio >= cfg.modalRatioHigh) {
    flags.push({ code: "STRAIGHTLINE_MODAL_HIGH", axis: "low_effort", weight: 25, detail: `단일 선택지 비율 ${Math.round(modalRatio * 100)}%` });
  } else if (n >= cfg.minItemsStrong && modalRatio >= cfg.modalRatioModerate) {
    flags.push({ code: "STRAIGHTLINE_MODAL_MODERATE", axis: "low_effort", weight: 12, detail: `단일 선택지 비율 ${Math.round(modalRatio * 100)}%` });
  }
  if (n >= cfg.minItemsStrong && sd <= cfg.lowStd && modalRatio >= cfg.lowVarModalRatio) {
    flags.push({ code: "STRAIGHTLINE_LOW_VARIANCE", axis: "low_effort", weight: 10, detail: `응답 표준편차 ${sd.toFixed(2)}` });
  }
  return { flags, metrics };
}

// ---------------------------------------------------------------------------
// A3. 논리 모순 탐지
// ---------------------------------------------------------------------------
function flag(code, weight, detail, axis = "low_effort") {
  return { code, axis, weight, detail };
}

export function detectContradictions(record, spec, config = DEFAULT_CONFIG) {
  const flags = [];
  const answers = record.answers || {};
  const ordinals = record.ordinals || {};
  const multi = (key) => (Array.isArray(answers[key]) ? answers[key] : []);
  const ans = (key) => normalizeSpace(answers[key]);
  const year = Number(spec?.year ?? record.year);

  if (year === 2026) {
    // 1) Q27 주간학습안내: 작성하지 않는다(2)고 했는데 관리자 결재를 받는다(1)
    if (ordinals["Q27#0"] === 2 && ordinals["Q27#1"] === 1) {
      flags.push(flag("CONTRADICTION_WEEKLY_PLAN_APPROVAL", 20, "Q27 주간학습안내를 작성하지 않는다고 했으나 관리자 결재는 받는다고 응답"));
    }
    // 2) 복수선택 배타 조합
    for (const [qKey, cfg] of Object.entries(spec.multiGroups || {})) {
      const vals = multi(qKey).map(normalizeSpace);
      if (vals.length <= 1) continue;
      const hit = vals.filter((v) => cfg.exclusive.includes(v));
      if (hit.length) {
        const weight = qKey === "Q26" ? 12 : 15;
        flags.push(flag("CONTRADICTION_MULTI_EXCLUSIVE", weight, `${qKey}에 배타 선택지(${hit.join(", ")})를 다른 항목과 함께 선택`));
      }
    }
    // 3) Q45 행별 배타 조합
    let q45Cells = 0;
    for (let r = 0; r < 13; r++) {
      const vals = multi(`Q45#${r}`).map(normalizeSpace);
      if (vals.length <= 1) continue;
      if (vals.includes("이용 가능한 비품·통신시설 없음") || vals.includes("잘 모르겠다")) q45Cells += 1;
    }
    if (q45Cells > 0) {
      flags.push(flag("CONTRADICTION_Q45_EXCLUSIVE", Math.min(24, 10 * q45Cells), `Q45 ${q45Cells}개 행에서 '이용 가능한 시설 없음/잘 모르겠다'와 다른 위치를 함께 선택`));
    }
    // 4) 담임 여부(Q23·Q24·Q25) 정합성
    const none = spec.texts.homeroomNone;
    const dk = spec.texts.dontKnow;
    const role = ans("Q23"), work = ans("Q24"), report = ans("Q25");
    const numeric = (v) => v && v !== none && v !== dk;
    if (role === none && (numeric(work) || numeric(report))) {
      flags.push(flag("CONTRADICTION_HOMEROOM_ROLE", 12, "Q23에서 담임교사가 아니라고 했으나 Q24/Q25에 담임 업무 수치를 응답"));
    } else if (numeric(role) && (work === none || report === none)) {
      flags.push(flag("CONTRADICTION_HOMEROOM_ROLE", 12, "Q23에 담임 시수를 응답했으나 Q24/Q25에서 담임교사가 아니라고 응답"));
    }
    // 5) 출근·퇴근 시각
    const tin = answers.Q19, tout = answers.Q20;
    if (Number.isFinite(tin) && Number.isFinite(tout)) {
      if (tout <= tin) {
        flags.push(flag("CONTRADICTION_WORK_HOURS", 12, `출근 ${Math.floor(tin / 60)}:${String(tin % 60).padStart(2, "0")}, 퇴근 ${Math.floor(tout / 60)}:${String(tout % 60).padStart(2, "0")}로 시간 역전`));
      } else if (tin < 6 * 60 || tin > 10 * 60 + 30 || tout < 13 * 60 || tout > 22 * 60) {
        flags.push(flag("IMPLAUSIBLE_WORK_HOURS", 8, `출근 ${Math.floor(tin / 60)}:${String(tin % 60).padStart(2, "0")} / 퇴근 ${Math.floor(tout / 60)}:${String(tout % 60).padStart(2, "0")} 비현실적`));
      }
    }
  }

  if (year === 2025) {
    const lg = spec.legacy;
    const a = ans(lg.friendshipBehavior);
    const b = ans(lg.friendshipExists);
    const ord = ordinals[lg.friendshipBehavior];
    if (a && b) {
      if (a === lg.friendshipNoneText && b === lg.existsYes) {
        flags.push(flag("CONTRADICTION_FRIENDSHIP", 15, "L13 친목회를 안 한다고 했으나 L44 친목회가 있다고 응답"));
      } else if (ord != null && ord >= 2 && b === lg.existsNo) {
        flags.push(flag("CONTRADICTION_FRIENDSHIP", 15, "L13에서 친목회가 있다는 보기를 골랐으나 L44에서 친목회가 없다고 응답"));
      }
    }
    const grade = ans(lg.avoidedGrade);
    if (grade && grade.includes("기피하는 학년이 없다") && /[1-6]학년/.test(grade)) {
      flags.push(flag("CONTRADICTION_AVOIDED_GRADE_EXCLUSIVE", 12, "L30 기피 학년이 없다고 하면서 특정 학년을 함께 선택"));
    }
  }
  return flags;
}

// ---------------------------------------------------------------------------
// C. 비교사(교사가 아닌 사람) 신호
// ---------------------------------------------------------------------------
export const TEACHER_CONTEXT = Object.freeze({
  strong: Object.freeze([
    "나이스", "NEIS", "에듀파인", "보결", "시수", "업무분장", "생기부", "생활기록부", "학운위",
    "학교운영위원회", "학년부장", "주간학습", "조퇴", "기안", "출근일수", "늘봄실장", "교무실",
    "행정실", "결재선", "교권", "전담", "동학년", "학기말 협의회", "학습준비물실", "탕비실",
  ]),
  general: Object.freeze([
    "담임", "학년", "학급", "수업", "교사", "선생님", "학생", "출근", "퇴근", "연가", "병가",
    "공문", "체험학습", "수련", "운동회", "학예회", "방과후", "연구실", "교직원", "관리자",
    "교장", "교감", "교육과정", "학부모", "민원", "평가", "성적", "통지표", "학기", "방학",
    "개학", "상담", "돌봄", "학교", "교실",
  ]),
});

export const NON_TEACHER_MARKERS = Object.freeze({
  explicit: Object.freeze([
    "학부모입니다", "학부모예요", "학부모이구요", "학부모로서 답", "학부모로 참여",
    "예비교사", "예비 교사", "임용고시", "임용 준비", "교사가 아닙니다", "교사가 아니에요",
    "일반인입니다", "외부인입니다", "학생입니다", "대학생입니다", "졸업생입니다",
  ]),
  family: Object.freeze([
    "제 자녀", "우리 아이", "아이가 다니", "자녀가 다니", "아이 학교", "아이를", "자녀를",
    "학부모 입장에서", "학부모로서",
  ]),
});

function countHits(text, terms) {
  const found = [];
  for (const t of terms) if (text.includes(t)) found.push(t);
  return found;
}

export function detectNonTeacherSignals(record, spec, config = DEFAULT_CONFIG) {
  const cfg = config.nonTeacher || DEFAULT_CONFIG.nonTeacher;
  const flags = [];
  const evidence = {};
  const texts = Object.values(record.texts || record.text || {}).map((v) => String(v ?? "")).join("\n");
  const compactLen = texts.replace(/\s+/g, "").length;

  if (texts) {
    const explicitHits = countHits(texts, NON_TEACHER_MARKERS.explicit);
    if (explicitHits.length) {
      flags.push(flag("NON_TEACHER_SELF_IDENTIFIED", cfg.explicitWeight, `주관식에 비교사 자기노출 표현: ${explicitHits.slice(0, 3).join(", ")}`, "non_teacher"));
      evidence.explicit = explicitHits;
    } else {
      const familyHits = countHits(texts, NON_TEACHER_MARKERS.family);
      if (familyHits.length >= cfg.familyMarkerMinHits) {
        flags.push(flag("NON_TEACHER_FAMILY_CONTEXT", cfg.familyMarkerWeight, `가정·자녀 맥락 표현 ${familyHits.length}개: ${familyHits.slice(0, 3).join(", ")}`, "non_teacher"));
      } else if (familyHits.length === 1) {
        flags.push(flag("NON_TEACHER_FAMILY_CONTEXT_WEAK", cfg.familyMarkerSingleWeight, `가정·자녀 맥락 표현: ${familyHits[0]}`, "non_teacher"));
      }
      evidence.family = familyHits;
    }
    const strongHits = countHits(texts, TEACHER_CONTEXT.strong);
    const generalHits = countHits(texts, TEACHER_CONTEXT.general);
    evidence.teacherContextHits = [...strongHits, ...generalHits].slice(0, 12);
    if (compactLen >= cfg.noContextMinChars && strongHits.length === 0 && generalHits.length === 0) {
      flags.push(flag("NON_TEACHER_TEXT_NO_CONTEXT", cfg.noContextWeight, `주관식 ${compactLen}자가 교사 현장 어휘와 전혀 겹치지 않음(약한 신호)`, "non_teacher"));
    }
  }

  // 업무 지식 결손: '잘 모르겠다/판단하기 어렵다' 비율
  if (spec) {
    const keys = spec.knowledgeItems || [];
    const dkSet = new Set((spec.dontKnowTexts || []).map(normalizeSpace));
    const answered = [];
    for (const k of keys) {
      const v = record.answers?.[k];
      if (v === undefined || v === null) continue;
      if (Array.isArray(v)) {
        if (!v.length) continue;
        answered.push(v.some((x) => dkSet.has(normalizeSpace(x))));
      } else if (typeof v === "string" || typeof v === "number") {
        const s = normalizeSpace(v);
        if (!s) continue;
        answered.push(dkSet.has(s));
      }
    }
    if (answered.length >= cfg.knowledgeMinItems) {
      const ratio = answered.filter(Boolean).length / answered.length;
      evidence.dontKnowRatio = Math.round(ratio * 100) / 100;
      if (ratio >= cfg.knowledgeRatioHigh) {
        flags.push(flag("LOW_WORKPLACE_KNOWLEDGE", cfg.knowledgeHighWeight, `업무 지식 문항 ${answered.length}개 중 ${Math.round(ratio * 100)}%를 '모름'으로 응답`, "non_teacher"));
      } else if (ratio >= cfg.knowledgeRatioCaution) {
        flags.push(flag("LOW_WORKPLACE_KNOWLEDGE", cfg.knowledgeCautionWeight, `업무 지식 문항 ${answered.length}개 중 ${Math.round(ratio * 100)}%를 '모름'으로 응답`, "non_teacher"));
      }
    }
  }

  // 비초등 문맥 (초중학교·초·중 통합학교는 초등 교사가 있을 수 있으므로 제외)
  const schoolType = normalizeSpace(record.schoolType || "");
  const schoolName = normalizeSpace(record.school || "");
  const isMiddleOrHighName = /(중학교|고등학교)\s*$/.test(schoolName) && !/초\s*[·ㆍ]?\s*중|초중/.test(schoolName);
  if (/(중학교|고등학교|중등|고등)/.test(schoolType) || isMiddleOrHighName) {
    flags.push(flag("NON_ELEMENTARY_CONTEXT", cfg.nonElementaryWeight, `초등학교가 아닌 학교 유형/명칭: ${schoolType || schoolName}`, "non_teacher"));
  }

  // 학교명 자체 이상(테스트·무의미 입력)
  const noSpaceName = schoolName.replace(/\s+/g, "");
  if (noSpaceName && noSpaceName.length < 40) {
    if (/^[.\-ㅇㅋㄱ-ㅎㅏ-ㅣ]+$/.test(noSpaceName) || noSpaceName === "s") {
      flags.push(flag("JUNK_SCHOOL_NAME", cfg.junkSchoolWeight, `학교명이 무의미 입력: ${noSpaceName.slice(0, 20)}`, "low_effort"));
    } else if (/(시험용|테스트|test|asdf|ㅁㄴㅇㄹ)/i.test(noSpaceName)) {
      flags.push(flag("TEST_SCHOOL_NAME", cfg.testSchoolWeight, `학교명이 테스트성 입력: ${noSpaceName.slice(0, 20)}`, "non_teacher"));
    }
  }

  return { flags, evidence };
}

// ---------------------------------------------------------------------------
// 2026 자체설문 문항 응답 평탄화(어댑터·테스트 공용)
// ---------------------------------------------------------------------------
export function flattenSurveyAnswers(rawAnswers = {}, catalog = {}) {
  const answers = {};
  const ordinals = {};
  const texts = {};
  for (const [qKey, raw] of Object.entries(rawAnswers)) {
    const spec = catalog[qKey];
    if (qKey === "Q51" || spec?.kind === "text") {
      texts[qKey] = String(raw ?? "").trim();
      continue;
    }
    if (!spec) {
      if (raw != null) answers[qKey] = raw;
      continue;
    }
    if (spec.kind === "choice") {
      const val = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw.value ?? "") : raw;
      const text = stripOptionPrefix(typeof val === "string" ? val : "");
      answers[qKey] = text;
      let idx = spec.options.indexOf(text);
      if (idx < 0 && typeof val === "string") idx = spec.options.indexOf(normalizeSpace(val));
      if (idx >= 0) ordinals[qKey] = idx + 1;
    } else if (spec.kind === "multi") {
      const arr = Array.isArray(raw) ? raw : (typeof raw === "string" ? raw.split(",") : []);
      answers[qKey] = arr.map((x) => normalizeSpace(String(x))).filter(Boolean);
    } else if (spec.kind === "grid") {
      const cols = spec.columns || [];
      const rows = spec.rows || [];
      for (const [row, cell] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
        const r = rows.indexOf(row);
        const rowIdx = r >= 0 ? r : row;
        const key = `${qKey}#${rowIdx}`;
        if (Array.isArray(cell)) {
          answers[key] = cell.map((c) => normalizeSpace(String(c)));
          continue;
        }
        const text = stripOptionPrefix(String(cell ?? ""));
        answers[key] = text;
        const idx = cols.indexOf(text);
        if (idx >= 0) ordinals[key] = idx + 1;
      }
    } else if (spec.kind === "time") {
      const v = typeof raw === "string" ? stripOptionPrefix(raw) : raw;
      answers[qKey] = parseTimeToMinutes(v, { clockOut: qKey === "Q20" });
    }
  }
  return { answers, ordinals, texts };
}

// ---------------------------------------------------------------------------
// 무결성 판정 점수
// ---------------------------------------------------------------------------
export function axisScoresFromFlags(flags) {
  const score = { low_effort: 0, manipulation: 0, non_teacher: 0 };
  for (const f of flags) {
    if (!f || !(f.axis in score)) continue;
    score[f.axis] = clamp(score[f.axis] + (Number(f.weight) || 0), 0, 100);
  }
  return score;
}

export function combineIntegrityScore(axisScores) {
  const vals = [axisScores.low_effort || 0, axisScores.manipulation || 0, axisScores.non_teacher || 0];
  const max = Math.max(...vals);
  const rest = vals.reduce((a, b) => a + b, 0) - max;
  return clamp(Math.round(max + 0.25 * rest), 0, 100);
}

export function classifyRisk(axisScores, score, config = DEFAULT_CONFIG) {
  const cfg = config.risk || DEFAULT_CONFIG.risk;
  const le = axisScores.low_effort || 0;
  const ma = axisScores.manipulation || 0;
  const nt = axisScores.non_teacher || 0;
  if (score >= cfg.suspect) {
    const top = Math.max(le, ma, nt);
    // 가장 큰 축이 조작·비교사일 때만 그 이름의 suspect 등급을 준다.
    // 허술·무성의가 최상위면(예: 극단 일직선) hold_review로 남긴다.
    if (ma >= cfg.suspectAxisMin && ma >= top) return "suspect_manipulation";
    if (nt >= cfg.suspectAxisMin && nt >= top) return "suspect_non_teacher";
    return "hold_review";
  }
  if (score >= cfg.holdReview) return "hold_review";
  if (score >= cfg.caution) return "caution";
  return "normal";
}

const REASON_LABEL = Object.freeze({
  low_effort: "허술·무성의",
  manipulation: "조작·왜곡",
  non_teacher: "비교사",
});

export function buildReasons(flags) {
  return flags.map((f) => `[${REASON_LABEL[f.axis] || f.axis}] ${f.detail || f.code} (+${f.weight} · ${f.code})`);
}

// ---------------------------------------------------------------------------
// 코호트 탐지: 버스트·중복·유사도·분포 이탈
// ---------------------------------------------------------------------------
function toEpochMs(ts) {
  if (typeof ts === "number" && Number.isFinite(ts)) return ts;
  const t = Date.parse(String(ts ?? ""));
  return Number.isFinite(t) ? t : null;
}

function jaccardSets(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter += 1;
  return inter / (a.size + b.size - inter);
}

function mixHash(str, seed) {
  let h = 2166136261 ^ (seed * 0x9e3779b1);
  h >>>= 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

function tokenSetForVector(record) {
  const set = new Set();
  for (const [k, v] of Object.entries(record.ordinals || {})) {
    if (Number.isInteger(v)) set.add(`${k}:${v}`);
  }
  return set;
}

// 극단 일직선(전 문항 같은 번호 등)은 서로 다른 응답자 사이에서도 같은 벡터가 된다.
// 이런 '자명한 상수 벡터'는 복붙·조작으로 오인하지 않고 일직선(허술) 쪽에서 다룬다.
export function isTrivialVector(record) {
  const vals = Object.values(record.ordinals || {}).filter((v) => Number.isInteger(v));
  if (vals.length < 15) return false;
  const counts = new Map();
  for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
  const modal = Math.max(...counts.values()) / vals.length;
  return counts.size <= 2 || modal >= 0.9;
}

function textShingles(text, k = 3) {
  const compact = String(text ?? "").normalize("NFC").replace(/\s+/g, "").toLowerCase();
  const set = new Set();
  if (compact.length < k) return set;
  for (let i = 0; i <= compact.length - k; i++) set.add(compact.slice(i, i + k));
  return set;
}

function lshBuckets(set, hashCount, bandSize) {
  const tokens = [...set];
  if (!tokens.length) return [];
  const cards = [];
  for (let band = 0; band < hashCount / bandSize; band++) {
    let sig = "";
    for (let r = 0; r < bandSize; r++) {
      const seed = band * bandSize + r + 1;
      let min = 0xffffffff;
      for (const t of tokens) {
        const hv = mixHash(t, seed);
        if (hv < min) min = hv;
      }
      sig += min.toString(36) + ":";
    }
    cards.push(`b${band}:${sig}`);
  }
  return cards;
}

function findSchoolBursts(records, config) {
  const cfg = config.burst;
  const flagsById = new Map();
  const bursts = [];
  const bySchool = new Map();
  for (const r of records) {
    const ms = toEpochMs(r.timestamp);
    if (ms == null) continue;
    const school = normalizeSpace(r.school || "");
    if (!school) continue;
    if (!bySchool.has(school)) bySchool.set(school, []);
    bySchool.get(school).push({ id: r.id, ms });
  }
  for (const [school, list] of bySchool) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.ms - b.ms);
    const add = (ids, code, weight, detail) => {
      for (const id of ids) {
        const arr = flagsById.get(id) || [];
        if (!arr.some((f) => f.code === code)) {
          arr.push(flag(code, weight, detail, "manipulation"));
          flagsById.set(id, arr);
        }
      }
    };
    const scan = (count, windowMs) => {
      let j = 0;
      for (let i = 0; i < list.length; i++) {
        if (j < i) j = i;
        while (j + 1 < list.length && list[j + 1].ms - list[i].ms <= windowMs) j += 1;
        const n = j - i + 1;
        if (n >= count) {
          const ids = list.slice(i, j + 1).map((x) => x.id);
          const spanMin = Math.round((list[j].ms - list[i].ms) / 6000) / 10;
          bursts.push({ school, count: n, windowMs, spanMin, ids });
          if (count === cfg.strongCount) add(ids, "BURST_SAME_SCHOOL_STRONG", cfg.strongWeight, `같은 학교 ${n}건이 ${spanMin}분 안에 제출`);
          else if (count === cfg.moderateCount) add(ids, "BURST_SAME_SCHOOL_MODERATE", cfg.moderateWeight, `같은 학교 ${n}건이 ${spanMin}분 안에 제출`);
          else add(ids, "BURST_SAME_SCHOOL_PAIR", cfg.pairWeight, `같은 학교 2건이 ${spanMin}분(≤${Math.round(windowMs / 1000)}초) 안에 제출`);
          return;
        }
      }
    };
    scan(cfg.strongCount, cfg.strongWindowMs);
    if (!bursts.some((b) => b.school === school)) scan(cfg.moderateCount, cfg.moderateWindowMs);
    if (!bursts.some((b) => b.school === school)) scan(2, cfg.pairWindowMs);

    // 규칙적 시간 간격
    if (list.length >= cfg.regularIntervalMinCount) {
      for (let i = 0; i + cfg.regularIntervalMinCount - 1 < list.length; i++) {
        const seg = list.slice(i, i + cfg.regularIntervalMinCount);
        const gaps = [];
        let ok = true;
        for (let k = 1; k < seg.length; k++) {
          const g = seg[k].ms - seg[k - 1].ms;
          if (g <= 0 || g > cfg.regularIntervalMaxMeanMs * 3) { ok = false; break; }
          gaps.push(g);
        }
        if (!ok) continue;
        const m = mean(gaps);
        const cv = m > 0 ? stdPop(gaps) / m : 1;
        if (cv <= cfg.regularIntervalCv && m <= cfg.regularIntervalMaxMeanMs) {
          const ids = seg.map((x) => x.id);
          add(ids, "BURST_REGULAR_INTERVAL", cfg.regularIntervalWeight, `같은 학교 ${seg.length}건이 규칙적 간격(평균 ${Math.round(m / 1000)}초, CV ${cv.toFixed(2)})`);
          const segKey = ids.join("|");
          if (!bursts.some((b) => b.regularInterval && b.ids.join("|") === segKey)) {
            bursts.push({ school, count: seg.length, regularInterval: true, meanGapSec: Math.round(m / 1000), cv: Math.round(cv * 100) / 100, ids });
          }
        }
      }
    }
  }
  return { flagsById, bursts };
}

function findDuplicateGroups(records, config) {
  const cfg = config.duplicate;
  const flagsById = new Map();
  const groups = [];
  const add = (id, code, weight, detail, axis = "manipulation") => {
    const arr = flagsById.get(id) || [];
    if (!arr.some((f) => f.code === code)) {
      arr.push(flag(code, weight, detail, axis));
      flagsById.set(id, arr);
    }
  };
  // 정확 동일 응답 벡터
  const byVec = new Map();
  for (const r of records) {
    const vec = tokenSetForVector(r);
    if (vec.size < cfg.minSubstantive) continue;
    const sig = [...vec].sort().join("|");
    const h = stableHash(sig);
    if (!byVec.has(h)) byVec.set(h, []);
    byVec.get(h).push(r);
  }
  const trivialIds = new Set();
  for (const [hash, list] of byVec) {
    if (list.length < 2) continue;
    const ids = list.map((x) => x.id);
    const trivial = list.every((x) => isTrivialVector(x));
    if (trivial) {
      for (const id of ids) trivialIds.add(id);
      groups.push({ type: "constant_pattern", hash, count: list.length, fast: false, ids, schools: [...new Set(list.map((x) => x.school || ""))] });
      for (const id of ids) add(id, "DUP_CONSTANT_PATTERN", 10, `전 문항이 같은 번호인 극단 응답 패턴이 ${list.length}건 동일(그룹 ${hash.slice(0, 6)})`, "low_effort");
      continue;
    }
    const times = list.map((x) => toEpochMs(x.timestamp)).filter((x) => x != null).sort((a, b) => a - b);
    const fast = times.length >= 2 && (times[times.length - 1] - times[0]) <= cfg.exactFastWindowMs;
    const weight = fast ? Math.min(100, cfg.exactWeight + 15) : cfg.exactWeight;
    groups.push({ type: "exact_vector", hash, count: list.length, fast, ids, schools: [...new Set(list.map((x) => x.school || ""))] });
    for (const id of ids) add(id, "DUP_EXACT_VECTOR", weight, `응답 벡터가 완전히 같은 응답 ${list.length}건(그룹 ${hash.slice(0, 6)})`);
  }

  // 유사 응답 벡터 (MinHash LSH 후보 → 정확 Jaccard) — 상수 벡터는 제외
  const sigs = records.map((r) => ({ r, set: tokenSetForVector(r) }));
  const buckets = new Map();
  for (const s of sigs) {
    if (s.set.size < cfg.minSubstantive) continue;
    if (trivialIds.has(s.r.id) || isTrivialVector(s.r)) continue;
    for (const key of lshBuckets(s.set, 16, 4)) {
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(s);
    }
  }
  const checked = new Set();
  let nearPairs = 0;
  for (const bucket of buckets.values()) {
    if (bucket.length < 2 || bucket.length > 200) continue;
    for (let i = 0; i < bucket.length; i++) {
      for (let j = i + 1; j < bucket.length; j++) {
        const a = bucket[i], b = bucket[j];
        const pk = a.r.id < b.r.id ? `${a.r.id}|${b.r.id}` : `${b.r.id}|${a.r.id}`;
        if (checked.has(pk)) continue;
        checked.add(pk);
        const exactSame = a.set.size === b.set.size && [...a.set].every((x) => b.set.has(x));
        if (exactSame) continue; // exact 그룹에서 이미 처리
        const jac = jaccardSets(a.set, b.set);
        if (jac >= cfg.nearJaccardHigh) {
          nearPairs += 1;
          add(a.r.id, "DUP_NEAR_VECTOR", cfg.nearWeightHigh, `응답 벡터 유사도 ${(jac * 100).toFixed(0)}%(다른 응답과)`);
          add(b.r.id, "DUP_NEAR_VECTOR", cfg.nearWeightHigh, `응답 벡터 유사도 ${(jac * 100).toFixed(0)}%(다른 응답과)`);
        } else if (jac >= cfg.nearJaccardModerate) {
          nearPairs += 1;
          add(a.r.id, "DUP_NEAR_VECTOR_WEAK", cfg.nearWeightModerate, `응답 벡터 유사도 ${(jac * 100).toFixed(0)}%`);
          add(b.r.id, "DUP_NEAR_VECTOR_WEAK", cfg.nearWeightModerate, `응답 벡터 유사도 ${(jac * 100).toFixed(0)}%`);
        }
      }
    }
  }

  // 주관식 문구 복붙 유사도
  const textDocs = [];
  for (const r of records) {
    for (const [k, raw] of Object.entries(r.texts || r.text || {})) {
      const compact = String(raw ?? "").replace(/\s+/g, "");
      if (compact.length < cfg.textMinChars) continue;
      const analysis = analyzeFreeText(raw);
      if (analysis.placeholder) continue;
      textDocs.push({ id: r.id, key: k, compact, set: textShingles(raw, cfg.textShingleSize) });
    }
  }
  const tBuckets = new Map();
  for (const d of textDocs) {
    for (const key of lshBuckets(d.set, 24, 4)) {
      if (!tBuckets.has(key)) tBuckets.set(key, []);
      tBuckets.get(key).push(d);
    }
  }
  const tChecked = new Set();
  let textPairs = 0;
  for (const bucket of tBuckets.values()) {
    if (bucket.length < 2 || bucket.length > 200) continue;
    for (let i = 0; i < bucket.length; i++) {
      for (let j = i + 1; j < bucket.length; j++) {
        const a = bucket[i], b = bucket[j];
        if (a.id === b.id) continue;
        const pk = a.id < b.id ? `${a.id}|${b.id}|${a.key}` : `${b.id}|${a.id}|${a.key}`;
        if (tChecked.has(pk)) continue;
        tChecked.add(pk);
        const ratio = Math.min(a.compact.length, b.compact.length) / Math.max(a.compact.length, b.compact.length);
        if (ratio < 0.5) continue;
        const jac = jaccardSets(a.set, b.set);
        const exact = a.compact === b.compact;
        if (exact) {
          textPairs += 1;
          add(a.id, "TEXT_COPY_EXACT", cfg.textExactWeight, `주관식(${a.key}) 문구가 다른 응답과 완전히 같음`);
          add(b.id, "TEXT_COPY_EXACT", cfg.textExactWeight, `주관식(${b.key}) 문구가 다른 응답과 완전히 같음`);
        } else if (jac >= cfg.textJaccardHigh) {
          textPairs += 1;
          add(a.id, "TEXT_COPY_NEAR", cfg.textWeightHigh, `주관식(${a.key}) 문구 유사도 ${(jac * 100).toFixed(0)}%`);
          add(b.id, "TEXT_COPY_NEAR", cfg.textWeightHigh, `주관식(${b.key}) 문구 유사도 ${(jac * 100).toFixed(0)}%`);
        } else if (jac >= cfg.textJaccardModerate) {
          textPairs += 1;
          add(a.id, "TEXT_COPY_NEAR_WEAK", cfg.textWeightModerate, `주관식(${a.key}) 문구 유사도 ${(jac * 100).toFixed(0)}%`);
          add(b.id, "TEXT_COPY_NEAR_WEAK", cfg.textWeightModerate, `주관식(${b.key}) 문구 유사도 ${(jac * 100).toFixed(0)}%`);
        }
      }
    }
  }

  return { flagsById, groups, nearPairs, textPairs };
}

function findDistributionOutliers(records, spec, config) {
  const cfg = config.outlier;
  const flagsById = new Map();
  const schoolOutliers = [];
  const leaveOneOut = [];
  if (!spec?.likertSequence?.length) return { flagsById, schoolOutliers, leaveOneOut };
  const keys = spec.likertSequence;
  const maxOrd = spec.substantiveMaxOrdinal ?? 5;
  const val = (r, k) => {
    const v = r.ordinals?.[k];
    return Number.isInteger(v) && v >= 1 && v <= maxOrd ? v : null;
  };
  const allVals = keys.map((k) => records.map((r) => val(r, k)).filter((v) => v != null));
  const natMean = allVals.map((a) => (a.length ? mean(a) : 0));
  const natSd = allVals.map((a) => stdPop(a));

  const bySchool = new Map();
  for (const r of records) {
    const s = normalizeSpace(r.school || "");
    if (!s) continue;
    if (!bySchool.has(s)) bySchool.set(s, []);
    bySchool.get(s).push(r);
  }

  for (const [school, members] of bySchool) {
    const n = members.length;
    if (n < cfg.schoolMinN) continue;
    const zs = [];
    for (let j = 0; j < keys.length; j++) {
      const vals = members.map((r) => val(r, keys[j])).filter((v) => v != null);
      if (vals.length < Math.max(2, Math.ceil(n / 2))) continue;
      if (!natSd[j]) continue;
      zs.push((mean(vals) - natMean[j]) / natSd[j]);
    }
    if (zs.length < Math.min(6, keys.length)) continue;
    const hi = zs.filter((z) => z >= cfg.zExtreme).length;
    const lo = zs.filter((z) => z <= -cfg.zExtreme).length;
    const extent = Math.max(hi, lo);
    if (extent >= cfg.directionConsistencyMin) {
      schoolOutliers.push({
        school, n, direction: hi >= lo ? "high" : "low", extremeItems: extent, totalItems: zs.length,
        maxAbsZ: Math.round(Math.max(...zs.map(Math.abs)) * 10) / 10,
        ids: members.map((r) => r.id),
      });
      for (const r of members) {
        const arr = flagsById.get(r.id) || [];
        arr.push(flag("SCHOOL_DIRECTIONAL_OUTLIER", cfg.memberWeight, `소속 학교(n=${n}) 평균이 ${extent}개 문항에서 전국 대비 ${hi >= lo ? "높" : "낮"}은 쪽으로 이탈`, "manipulation"));
        flagsById.set(r.id, arr);
      }
    }

    if (n < cfg.leaveOneOutMinN) continue;
    for (let i = 0; i < n; i++) {
      const me = members[i];
      let dev = 0;
      let total = 0;
      for (let j = 0; j < keys.length; j++) {
        const v = val(me, keys[j]);
        if (v == null) continue;
        const others = members.filter((_, idx) => idx !== i).map((r) => val(r, keys[j])).filter((x) => x != null);
        if (others.length < 3) continue;
        total += 1;
        const m = mean(others);
        const sd = stdPop(others);
        if ((sd > 0 && Math.abs(v - m) / sd >= cfg.leaveOneOutZ) || (sd === 0 && v !== m)) dev += 1;
      }
      if (total >= cfg.leaveOneOutMinItems && dev / total >= cfg.leaveOneOutRatio) {
        leaveOneOut.push({ id: me.id, school, n, deviatedItems: dev, totalItems: total });
        const arr = flagsById.get(me.id) || [];
        arr.push(flag("WITHIN_SCHOOL_OUTLIER", cfg.leaveOneOutWeight, `같은 학교 ${n - 1}명 응답과 ${dev}/${total}개 문항에서 크게 다름`, "manipulation"));
        flagsById.set(me.id, arr);
      }
    }
  }
  return { flagsById, schoolOutliers, leaveOneOut };
}

// ---------------------------------------------------------------------------
// 전체 감사 실행
// ---------------------------------------------------------------------------
export function runIntegrityAudit(records, options = {}) {
  const year = Number(options.year ?? records[0]?.year ?? 2026);
  const spec = options.spec || specForYear(year);
  const config = deepMergeConfig(options.config || {});
  const baselineByStage = options.baselineByStage || null;
  const withCohortSignals = options.cohortSignals !== false;

  const normalized = records.map((r, idx) => ({
    ...r,
    id: r.id ?? `${year}-${String(idx + 1).padStart(5, "0")}`,
    year: Number(r.year ?? year),
  }));

  const burstResult = withCohortSignals ? findSchoolBursts(normalized, config) : { flagsById: new Map(), bursts: [] };
  const dupResult = withCohortSignals ? findDuplicateGroups(normalized, config) : { flagsById: new Map(), groups: [], nearPairs: 0, textPairs: 0 };
  const distResult = withCohortSignals ? findDistributionOutliers(normalized, spec, config) : { flagsById: new Map(), schoolOutliers: [], leaveOneOut: [] };

  const verdicts = [];
  for (const r of normalized) {
    const flags = [];
    const metrics = {};

    // A. 허술·무성의
    const sp = detectSpeed(r.timing, config, { baselineByStage, spec });
    flags.push(...sp.flags);
    Object.assign(metrics, sp.metrics);

    const seq = extractLikertSequence(r.ordinals || {}, spec);
    const sl = detectStraightLining(seq, config);
    flags.push(...sl.flags);
    metrics.likert = sl.metrics;

    flags.push(...detectContradictions(r, spec, config));

    // 주관식 무성의
    let textContribution = 0;
    const textAnalysis = {};
    for (const [k, text] of Object.entries(r.texts || r.text || {})) {
      const a = analyzeFreeText(text);
      textAnalysis[k] = a;
      if (!a.placeholder) {
        for (const f of a.flags) {
          if (textContribution >= 60) break;
          const w = Math.min(f.weight, 60 - textContribution);
          flags.push(flag(f.code, w, `주관식(${k}) ${f.detail}`, "low_effort"));
          textContribution += w;
        }
      }
    }
    metrics.text = textAnalysis;

    // C. 비교사
    const nt = detectNonTeacherSignals(r, spec, config);
    flags.push(...nt.flags);
    metrics.nonTeacherEvidence = nt.evidence;

    // B. 코호트 조작 신호
    for (const m of [burstResult.flagsById, dupResult.flagsById, distResult.flagsById]) {
      const extra = m.get(r.id);
      if (extra) flags.push(...extra);
    }

    const axis_scores = axisScoresFromFlags(flags);
    const integrity_score = combineIntegrityScore(axis_scores);
    const risk_level = classifyRisk(axis_scores, integrity_score, config);

    verdicts.push({
      id: r.id,
      year: r.year,
      school: r.school || "",
      region: r.region || "",
      timestamp: r.timestamp || null,
      integrity_score,
      risk_level,
      axis_scores,
      reasons: buildReasons(flags),
      flags,
      metrics,
    });
  }

  const byRisk = Object.fromEntries(RISK_LEVELS.map((l) => [l, 0]));
  const byFlag = {};
  let sumScore = 0;
  let maxScore = 0;
  for (const v of verdicts) {
    byRisk[v.risk_level] += 1;
    sumScore += v.integrity_score;
    if (v.integrity_score > maxScore) maxScore = v.integrity_score;
    for (const f of v.flags) byFlag[f.code] = (byFlag[f.code] || 0) + 1;
  }
  const reviewed = verdicts.filter((v) => v.risk_level !== "normal");

  return {
    engine: INTEGRITY_VERSION,
    year,
    generatedAt: options.now ? new Date(options.now).toISOString() : new Date().toISOString(),
    total: verdicts.length,
    summary: {
      total: verdicts.length,
      byRisk,
      byFlag,
      reviewed: reviewed.length,
      reviewedRate: verdicts.length ? Math.round((reviewed.length / verdicts.length) * 1000) / 10 : 0,
      avgScore: verdicts.length ? Math.round((sumScore / verdicts.length) * 10) / 10 : 0,
      maxScore,
      cohort: {
        bursts: burstResult.bursts.length,
        duplicateGroups: dupResult.groups.length,
        nearVectorPairs: dupResult.nearPairs,
        textCopyPairs: dupResult.textPairs,
        schoolOutliers: distResult.schoolOutliers.length,
        leaveOneOut: distResult.leaveOneOut.length,
      },
    },
    cohort: {
      bursts: burstResult.bursts,
      duplicateGroups: dupResult.groups,
      schoolOutliers: distResult.schoolOutliers,
      leaveOneOut: distResult.leaveOneOut,
    },
    verdicts,
  };
}

// ---------------------------------------------------------------------------
// 교사 실무 정합성 — 비침습적 검증 문항 제안(설계 산출물)
// ---------------------------------------------------------------------------
export const TEACHER_VERIFICATION_PROPOSALS = Object.freeze([
  Object.freeze({
    id: "TV01",
    placement: "Stage 1 · 학교 선택 직후",
    question: "현재 학교에서 본인의 담임·전담 여부와 학년을 알려 주세요.",
    why: "Q23~Q25(담임 시수·공문·성적표 안내)와 정합성을 기계적으로 교차검증할 수 있다.",
    nonTeacherPattern: "담임·전담 구분 없이 '없음' 또는 학부모 관점 표현",
  }),
  Object.freeze({
    id: "TV02",
    placement: "Stage 2 · Q19~Q20 시간 문항 옆",
    question: "학교가 정한 출근·퇴근 시각은 어느 학교 업무 시스템(나이스·에듀파인 등)의 결재선과 대체로 일치합니까?",
    why: "교사 고유 업무 어휘(나이스·에듀파인·결재선)를 자연스럽게 노출해 비교사 어휘 결손을 확인한다.",
    nonTeacherPattern: "해당 시스템을 전혀 모르거나 질문 자체를 이해하지 못함",
  }),
  Object.freeze({
    id: "TV03",
    placement: "Stage 2 · Q27 그리드",
    question: "주간학습안내·조퇴 결재선·보결 배정 중 본인이 직접 경험한 절차를 모두 골라 주세요.",
    why: "Q27의 '작성 없음 + 결재 있음' 모순을 사전에 막고, 실무 경험 어휘를 측정한다.",
    nonTeacherPattern: "보결·결재선·주간학습안내를 모두 '잘 모르겠다'로 응답",
  }),
  Object.freeze({
    id: "TV04",
    placement: "Stage 3 · Q31 교권 문항 뒤(선택)",
    question: "최근 3년 안에 교육청·교권보호위원회·학교 내 절차를 직접 경험하거나 주변에서 본 적이 있습니까? (없음/잘 모름 포함)",
    why: "교권·절차 어휘와 경험 유무는 교사 집단에서만 자연스럽게 나타난다. 강제 검증이 아닌 선택 문항으로 둔다.",
    nonTeacherPattern: "절차 이름을 전혀 모르거나 학부모 민원 경험만 반복 서술",
  }),
  Object.freeze({
    id: "TV05",
    placement: "Stage 5 · 주관식",
    question: "이 학교에 새로 온 교사에게 꼭 알려 주고 싶은 실무 정보(예: 결재선, 보결, 업무분장, 나이스 사용)를 적어 주세요.",
    why: "고포인트 주관식의 품질 검증과 교사 현장 어휘 확인을 동시에 수행한다(무성의 응답은 analyzeFreeText로 차단).",
    nonTeacherPattern: "구체적 실무 어휘 없이 학부모 관점의 칭찬·불만만 나열",
  }),
]);

export default {
  INTEGRITY_VERSION,
  RISK_LEVELS,
  DEFAULT_CONFIG,
  SURVEY_2026_SPEC,
  SURVEY_2025_SPEC,
  specForYear,
  analyzeFreeText,
  detectSpeed,
  buildTimingBaseline,
  robustZ,
  extractLikertSequence,
  detectStraightLining,
  detectContradictions,
  detectNonTeacherSignals,
  flattenSurveyAnswers,
  axisScoresFromFlags,
  combineIntegrityScore,
  classifyRisk,
  runIntegrityAudit,
  TEACHER_VERIFICATION_PROPOSALS,
};
