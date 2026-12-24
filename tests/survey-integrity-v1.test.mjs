import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "./fixtures/questionnaire-2026.mjs";
import { buildTeacherAnswers, makeRawRecord } from "./helpers-2026.mjs";
import {
  INTEGRITY_VERSION,
  SURVEY_2026_SPEC,
  SURVEY_2025_SPEC,
  DEFAULT_CONFIG,
  parseCircledOption,
  stripOptionPrefix,
  splitMulti,
  parseTimeToMinutes,
  analyzeFreeText,
  buildTimingBaseline,
  robustZ,
  detectSpeed,
  detectStraightLining,
  detectContradictions,
  detectNonTeacherSignals,
  extractLikertSequence,
  flattenSurveyAnswers,
  axisScoresFromFlags,
  combineIntegrityScore,
  classifyRisk,
  runIntegrityAudit,
  isTrivialVector,
  TEACHER_VERIFICATION_PROPOSALS,
} from "../supabase/functions/_shared/survey-integrity-v1.mjs";
import {
  parseCsv,
  parseKoreanTimestamp,
  recordFrom2026Row,
  recordFrom2025Row,
} from "../supabase/functions/_shared/survey-integrity-csv-adapters.mjs";
import {
  createTimingTracker,
  timingFromServerEvents,
  buildSelfSurveyRecord,
  peerRecordsFromRpcRows,
  evaluateSubmission,
  decideStageGate,
  compactVerdictForStorage,
  gradeSubjectiveEffort,
} from "../supabase/functions/_shared/survey-integrity-adapter-v1.mjs";

function makeRecord(id, overrides = {}) {
  const raw = makeRawRecord(id, overrides);
  return buildSelfSurveyRecord({ ...raw, catalog });
}

function flagsOf(verdict) {
  return verdict.flags.map((f) => f.code);
}

// ---------------------------------------------------------------------------
// 기본 파싱 유틸
// ---------------------------------------------------------------------------
test("원문자 선택지 파싱·복수선택 분리·시간 파싱", () => {
  assert.deepEqual(parseCircledOption("⑤ 매우 그렇다"), { ordinal: 5, text: "매우 그렇다" });
  assert.deepEqual(parseCircledOption("㉑ 잘 모르겠다"), { ordinal: 21, text: "잘 모르겠다" });
  assert.equal(parseCircledOption("그냥 입력"), null);
  assert.equal(stripOptionPrefix("① 전혀 그렇지 않다"), "전혀 그렇지 않다");
  assert.deepEqual(splitMulti("① 교과서 구입, ③ 예산 품의"), ["교과서 구입", "예산 품의"]);
  assert.deepEqual(splitMulti("③ 예산 품의, ④ 강사 채용"), ["예산 품의", "강사 채용"]);
  assert.equal(parseTimeToMinutes("오전 8:30:00"), 510);
  assert.equal(parseTimeToMinutes("오전 4:30:00", { clockOut: true }), 990); // 구글폼 오전/오후 저장 뒤바뀜 보정
  assert.equal(parseTimeToMinutes("오후 4:30:00", { clockOut: true }), 990);
  assert.equal(parseTimeToMinutes("08:30"), 510);
  assert.equal(parseTimeToMinutes("25:99"), null);
  assert.equal(parseTimeToMinutes(""), null);
});

test("주관식 무성의 분석: 정상 서술은 통과, 자모/반복/자판 나열은 탐지", () => {
  const sincere = analyzeFreeText(
    "동학년 선생님들과 업무분장이 투명하게 공유되어 수업에 집중하기 좋습니다. 보결과 나이스 업무는 학년별로 나누어 처리하고 있습니다.",
  );
  assert.equal(sincere.lowEffort, false);
  assert.equal(sincere.placeholder, false);

  const placeholder = analyzeFreeText("없음");
  assert.equal(placeholder.placeholder, true);
  assert.equal(placeholder.lowEffort, false);
  assert.equal(analyzeFreeText("..").placeholder, true);
  assert.equal(analyzeFreeText("").empty, true);

  const laugh = analyzeFreeText("ㅋㅋㅋㅋㅋㅋ");
  assert.equal(laugh.lowEffort, true);
  assert.ok(laugh.flags.some((f) => f.code === "TEXT_REPEATED_CHAR" || f.code === "TEXT_JAMO_ONLY"));

  const mash = analyzeFreeText("asdfasdf");
  assert.equal(mash.lowEffort, true);
  assert.ok(mash.flags.some((f) => f.code === "TEXT_KEYBOARD_MASH"));

  const punctuation = analyzeFreeText("교감선생님 제발 공모사업좀 그만 따오세요!!!!!!!!!!");
  assert.equal(punctuation.lowEffort, false, "문장부호 반복은 성의 없는 응답으로 보지 않는다");
});

// ---------------------------------------------------------------------------
// 정상 교사 응답
// ---------------------------------------------------------------------------
test("정상 교사 응답: 모든 축 0, normal", () => {
  const record = makeRecord("normal-1");
  const { verdict } = evaluateSubmission({ record, peers: [] });
  assert.equal(verdict.risk_level, "normal");
  assert.equal(verdict.integrity_score, 0);
  assert.deepEqual(verdict.axis_scores, { low_effort: 0, manipulation: 0, non_teacher: 0 });
  assert.deepEqual(flagsOf(verdict), []);
});

// ---------------------------------------------------------------------------
// A. 허술·무성의
// ---------------------------------------------------------------------------
test("스피더: 문항당 0.1초대 응답은 허술 축 100점·hold_review", () => {
  const timing = {
    totalDurationMs: 9000,
    totalQuestions: 51,
    stageDurationsMs: { 1: 2500, 2: 3000, 3: 2000, 4: 1500 },
    stageQuestionCounts: { 1: 13, 2: 14, 3: 10, 4: 14 },
    questionDwellMs: Object.fromEntries(
      Array.from({ length: 50 }, (_, i) => [`Q${String(i + 1).padStart(2, "0")}`, 200]),
    ),
  };
  const record = makeRecord("speeder-1", { timing });
  const { verdict } = evaluateSubmission({ record, peers: [] });
  assert.equal(verdict.risk_level, "hold_review");
  assert.equal(verdict.axis_scores.low_effort, 100);
  const codes = flagsOf(verdict);
  for (const c of ["SPEED_SUPERHUMAN", "SPEED_QUICK_ANSWER_RATIO_HIGH", "SPEED_STAGE1_TOO_SHORT", "SPEED_TOTAL_TOO_SHORT"]) {
    assert.ok(codes.includes(c), `${c} 필요`);
  }
});

test("타이밍 기준선 robustZ: 극단적으로 빠른 스테이지는 기준선 이탈로 탐지", () => {
  const baseline = buildTimingBaseline([10000, 11000, 12000, 13000, 14000, 15000]);
  assert.equal(baseline.median, 12500);
  const z = robustZ(3000, baseline);
  assert.ok(z < -3.5, `z=${z}`);
  const { flags } = detectSpeed(
    { stageDurationsMs: { 1: 3000 }, stageQuestionCounts: { 1: 13 } },
    DEFAULT_CONFIG,
    { baselineByStage: { 1: baseline }, spec: SURVEY_2026_SPEC },
  );
  const codes = flags.map((f) => f.code);
  assert.ok(codes.includes("SPEED_SUPERHUMAN"));
  assert.ok(codes.includes("SPEED_BASELINE_OUTLIER"));
});

test("일직선 응답: Q01~Q11·Q49 모두 '매우 그렇다' → 허술 축 70점·hold_review", () => {
  const overrides = {};
  for (let i = 1; i <= 11; i++) overrides[`Q${String(i).padStart(2, "0")}`] = "매우 그렇다";
  overrides.Q49 = {
    "전반적으로 현재 학교에서 근무하는 데 만족한다": "매우 그렇다",
    "개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다": "매우 그렇다",
  };
  const record = makeRecord("straight-1", { answers: overrides });
  const { verdict } = evaluateSubmission({ record, peers: [] });
  assert.equal(verdict.risk_level, "hold_review");
  assert.ok(verdict.axis_scores.low_effort >= 60);
  const codes = flagsOf(verdict);
  assert.ok(codes.includes("STRAIGHTLINE_LONG_RUN"));
  assert.ok(codes.includes("STRAIGHTLINE_MODAL_HIGH"));
  assert.ok(codes.includes("STRAIGHTLINE_LOW_VARIANCE"));
  assert.equal(verdict.metrics.likert.longestRun, 13);
  assert.equal(verdict.metrics.likert.modalRatio, 1);
});

test("일직선 탐지 단위: 6문항 연속은 중간 경고, 8문항 연속은 높은 경고", () => {
  const moderate = detectStraightLining([1, 2, 2, 2, 2, 2, 2, 3, 4]);
  assert.ok(moderate.flags.some((f) => f.code === "STRAIGHTLINE_RUN_MODERATE"));
  assert.ok(!moderate.flags.some((f) => f.code === "STRAIGHTLINE_LONG_RUN"));
  const high = detectStraightLining([4, 4, 4, 4, 4, 4, 4, 4, 2, 3]);
  assert.ok(high.flags.some((f) => f.code === "STRAIGHTLINE_LONG_RUN"));
  const varied = detectStraightLining([1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 2, 3]);
  assert.equal(varied.flags.length, 0);
});

test("논리 모순: 담임 불일치·주간학습 결재·배타 다중선택·Q45·출퇴근 역전", () => {
  const overrides = {
    Q23: "담임교사가 아니다",
    Q24: "월평균 1~2건",
    Q25: "2회",
    Q19: "09:00",
    Q20: "08:30",
    Q26: ["교과서 구입", "잘 모르겠다"],
    Q36: ["교직원 친목회 운영", "위 항목에 해당하는 행사·활동이 없다"],
    Q37: ["배구", "교직원 스포츠활동을 운영하지 않는다"],
    Q27: {
      "주간학습안내를 정기적으로 작성한다": "없다",
      "주간학습안내에 관리자 결재를 받는다": "있다",
      "조퇴 결재선에 학년부장이 포함된다": "없다",
      "학교가 정한 토요일 근무가 있다": "없다",
      "교사가 교문 교통지도·주차지도를 맡는다": "없다",
    },
  };
  const record = makeRecord("contradiction-1", { answers: overrides });
  record.answers["Q45#0"] = ["교무실·행정실", "잘 모르겠다"];
  const flags = detectContradictions(record, SURVEY_2026_SPEC, DEFAULT_CONFIG);
  const codes = flags.map((f) => f.code);
  for (const c of [
    "CONTRADICTION_HOMEROOM_ROLE",
    "CONTRADICTION_WEEKLY_PLAN_APPROVAL",
    "CONTRADICTION_MULTI_EXCLUSIVE",
    "CONTRADICTION_Q45_EXCLUSIVE",
    "CONTRADICTION_WORK_HOURS",
  ]) {
    assert.ok(codes.includes(c), `${c} 필요: ${codes.join(",")}`);
  }
  const { verdict } = evaluateSubmission({ record, peers: [] });
  assert.equal(verdict.risk_level, "hold_review");
  assert.ok(verdict.axis_scores.low_effort >= 90);
});

test("2025 친목회 모순 규칙: L13 '안 한다' + L44 '있다', L13 보기 + L44 '없다'", () => {
  const base = {
    id: "x", year: 2025, school: "테스트초", answers: {}, ordinals: {}, texts: {}, timestamp: "2025-10-01T10:00:00+09:00",
  };
  const r1 = { ...base, answers: { L13: "안 한다", L44: "있다" }, ordinals: { L13: 1 } };
  const r2 = { ...base, answers: { L13: "매달 회비 걷는 친목회(자율)", L44: "없다" }, ordinals: { L13: 3 } };
  const r3 = { ...base, answers: { L13: "연1회 회비 걷는 친목회(자율)", L44: "없다" }, ordinals: {} };
  assert.ok(detectContradictions(r1, SURVEY_2025_SPEC).some((f) => f.code === "CONTRADICTION_FRIENDSHIP"));
  assert.ok(detectContradictions(r2, SURVEY_2025_SPEC).some((f) => f.code === "CONTRADICTION_FRIENDSHIP"));
  assert.equal(detectContradictions(r3, SURVEY_2025_SPEC).length, 0, "자유서술형 기타 응답은 모순으로 보지 않는다");
});

test("주관식 무성의(ㅋㅋㅋㅋ, asdf)는 허술 축에 반영", () => {
  const record = makeRecord("badtext-1");
  record.texts = { Q51: "ㅋㅋㅋㅋㅋㅋㅋ", feedback: "asdfasdf" };
  const { verdict } = evaluateSubmission({ record, peers: [] });
  const codes = flagsOf(verdict);
  assert.ok(codes.includes("TEXT_REPEATED_CHAR"));
  assert.ok(codes.includes("TEXT_KEYBOARD_MASH"));
  assert.ok(verdict.axis_scores.low_effort >= 35);
});

// ---------------------------------------------------------------------------
// B. 조작·조직적 왜곡
// ---------------------------------------------------------------------------
test("복붙 조작: 같은 학교 20초 간격·동일 응답벡터·동일 주관식 → suspect_manipulation", () => {
  const a = makeRecord("copy-1", { submittedAt: "2026-12-20T10:00:00+09:00" });
  a.school = "복붙초등학교";
  const b = makeRecord("copy-2", { submittedAt: "2026-12-20T10:00:20+09:00" });
  b.school = "복붙초등학교";
  const res = runIntegrityAudit([a, b], { year: 2026 });
  for (const v of res.verdicts) {
    assert.equal(v.risk_level, "suspect_manipulation", JSON.stringify(v.reasons));
    const codes = v.flags.map((f) => f.code);
    assert.ok(codes.includes("DUP_EXACT_VECTOR"));
    assert.ok(codes.includes("TEXT_COPY_EXACT"));
    assert.ok(codes.includes("BURST_SAME_SCHOOL_PAIR"));
    assert.ok(v.axis_scores.manipulation >= 90);
  }
});

test("같은 학교 5건이 5분 간격으로 규칙적 유입 → 강한 버스트 + 규칙 간격", () => {
  const records = [];
  for (let i = 0; i < 5; i++) {
    const overrides = {};
    // 각 응답의 30여 문항을 서로 다르게 흔들어 유사도 신호와 분리한다.
    const singleKeys = ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q07", "Q08", "Q09", "Q10", "Q11", "Q14", "Q15", "Q16", "Q17", "Q18", "Q21", "Q28", "Q30", "Q34", "Q38", "Q39", "Q50"];
    singleKeys.forEach((k, j) => {
      const spec = catalog[k];
      const substantive = spec.options.slice(0, Math.min(5, spec.options.length));
      overrides[k] = substantive[(i * 3 + j * 2) % substantive.length];
    });
    for (const k of ["Q23", "Q24", "Q25"]) {
      const spec = catalog[k];
      overrides[k] = spec.options[(i + (k === "Q23" ? 0 : 1)) % 4];
    }
    const r = makeRecord(`burst-${i + 1}`, {
      answers: overrides,
      submittedAt: new Date(Date.parse("2026-12-20T14:00:00+09:00") + i * 300000).toISOString(),
    });
    r.school = "버스트초등학교";
    records.push(r);
  }
  // 상호 유사도가 높지 않은지 먼저 확인(테스트 전제)
  const res = runIntegrityAudit(records, { year: 2026 });
  assert.ok(res.cohort.bursts.some((b) => b.school === "버스트초등학교" && b.count === 5));
  assert.ok(res.cohort.bursts.some((b) => b.school === "버스트초등학교" && b.regularInterval === true));
  for (const v of res.verdicts) {
    const codes = v.flags.map((f) => f.code);
    assert.ok(codes.includes("BURST_SAME_SCHOOL_STRONG"));
    assert.ok(codes.includes("BURST_REGULAR_INTERVAL"));
    assert.ok(["caution", "hold_review", "suspect_manipulation"].includes(v.risk_level));
  }
});

test("극단 일직선 상수 벡터는 복붙 조작으로 오인하지 않는다(허술로만 처리)", () => {
  const keys = ["Q01", "Q02", "Q03", "Q04", "Q05", "Q06", "Q07", "Q08", "Q09", "Q10", "Q11", "Q23", "Q24", "Q25", "Q28", "Q30", "Q31", "Q34", "Q38", "Q39", "Q50", "Q49#0", "Q49#1"];
  const mk = (id, school) => ({
    id, year: 2026, school, region: "", timestamp: "2026-12-01T10:00:00+09:00",
    answers: { "Q27#0": "없다", "Q27#1": "없다" },
    ordinals: Object.fromEntries(keys.map((k) => [k, 1])),
    texts: {}, timing: null,
  });
  const a = mk("const-1", "첫째초등학교");
  const b = mk("const-2", "둘째초등학교");
  assert.equal(isTrivialVector(a), true);
  const res = runIntegrityAudit([a, b], { year: 2026 });
  for (const v of res.verdicts) {
    const codes = v.flags.map((f) => f.code);
    assert.ok(!codes.includes("DUP_EXACT_VECTOR"), "상수 벡터는 복붙으로 보지 않는다");
    assert.ok(codes.includes("DUP_CONSTANT_PATTERN"));
    assert.equal(v.risk_level, "hold_review");
    assert.equal(v.axis_scores.manipulation, 0);
  }
});

test("학교 분포 방향성 이탈: 3명 모두 높은 쪽으로 쏠린 학교 → SCHOOL_DIRECTIONAL_OUTLIER", () => {
  const records = [];
  const likert = SURVEY_2026_SPEC.likertSequence;
  // 전국 배경 40명: 낮은 쪽 위주로 분산
  for (let i = 0; i < 40; i++) {
    const answers = buildTeacherAnswers();
    const pattern = [2, 2, 3, 2, 1, 2, 2, 3, 2, 2, 1];
    for (let j = 0; j < 11; j++) answers[`Q${String(j + 1).padStart(2, "0")}`] = catalog[`Q${String(j + 1).padStart(2, "0")}`].options[(pattern[j] - 1 + (i % 2 === 0 ? 0 : 0)) % 5];
    answers.Q49 = {
      "전반적으로 현재 학교에서 근무하는 데 만족한다": "그렇지 않다",
      "개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다": "그렇지 않다",
    };
    const r = makeRecord(`bg-${i + 1}`, { answers, submittedAt: new Date(Date.parse("2026-11-01T10:00:00+09:00") + i * 3600000).toISOString() });
    r.school = `배경${i + 1}초등학교`;
    records.push(r);
  }
  // 편향 학교 3명: 4·5 위주(일직선은 아님)
  const highPattern = [5, 5, 4, 5, 5, 4, 5, 5, 4, 5, 5];
  for (let i = 0; i < 3; i++) {
    const answers = buildTeacherAnswers();
    for (let j = 0; j < 11; j++) answers[`Q${String(j + 1).padStart(2, "0")}`] = catalog[`Q${String(j + 1).padStart(2, "0")}`].options[highPattern[j] - 1];
    answers.Q49 = {
      "전반적으로 현재 학교에서 근무하는 데 만족한다": "매우 그렇다",
      "개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다": "매우 그렇다",
    };
    const r = makeRecord(`high-${i + 1}`, { answers, submittedAt: new Date(Date.parse("2026-11-02T10:00:00+09:00") + i * 3600000).toISOString() });
    r.school = "편향초등학교";
    records.push(r);
  }
  const res = runIntegrityAudit(records, { year: 2026 });
  const cohort = res.cohort.schoolOutliers.find((s) => s.school === "편향초등학교");
  assert.ok(cohort, "편향 학교가 코호트 이상치로 잡혀야 함");
  assert.equal(cohort.direction, "high");
  for (const v of res.verdicts.filter((x) => x.school === "편향초등학교")) {
    assert.ok(flagsOf(v).includes("SCHOOL_DIRECTIONAL_OUTLIER"));
  }
  for (const v of res.verdicts.filter((x) => x.school === "배경1초등학교")) {
    assert.ok(!flagsOf(v).includes("SCHOOL_DIRECTIONAL_OUTLIER"));
  }
});

test("학교 내 이질 응답: 같은 학교 4명과 크게 다른 1명 → WITHIN_SCHOOL_OUTLIER", () => {
  const records = [];
  const patternA = [2, 3, 2, 4, 2, 3, 2, 4, 2, 3, 2];
  const patternB = [5, 1, 5, 1, 5, 1, 5, 1, 5, 1, 5];
  const makeMember = (id, pattern, hour) => {
    const answers = buildTeacherAnswers();
    for (let j = 0; j < 11; j++) answers[`Q${String(j + 1).padStart(2, "0")}`] = catalog[`Q${String(j + 1).padStart(2, "0")}`].options[pattern[j] - 1];
    answers.Q49 = {
      "전반적으로 현재 학교에서 근무하는 데 만족한다": catalog.Q49.columns[pattern[0] - 1],
      "개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다": catalog.Q49.columns[pattern[2] - 1],
    };
    const r = makeRecord(id, { answers, submittedAt: `2026-11-03T${String(hour).padStart(2, "0")}:00:00+09:00` });
    r.school = "이질초등학교";
    return r;
  };
  for (let i = 0; i < 4; i++) records.push(makeMember(`same-${i + 1}`, patternA, 9 + i));
  records.push(makeMember("dissenter-1", patternB, 14));
  const res = runIntegrityAudit(records, { year: 2026 });
  const dissenter = res.verdicts.find((v) => v.id === "dissenter-1");
  assert.ok(flagsOf(dissenter).includes("WITHIN_SCHOOL_OUTLIER"));
  for (const v of res.verdicts.filter((x) => x.id.startsWith("same-"))) {
    assert.ok(!flagsOf(v).includes("WITHIN_SCHOOL_OUTLIER"), `${v.id}는 이상치가 아니다`);
  }
});

// ---------------------------------------------------------------------------
// C. 비교사 판별
// ---------------------------------------------------------------------------
test("비교사/학부모 사칭: 자기노출 + 업무지식 결손 + 중학교 명칭 + 담임 모순 → suspect_non_teacher", () => {
  const overrides = {
    Q23: "담임교사가 아니다",
    Q24: "월평균 1~2건",
    Q51: "저는 학부모입니다. 제 자녀가 다니는 학교라서 궁금한 점이 많았는데 설문에 참여하게 되었습니다.",
  };
  const record = makeRecord("parent-1", { answers: overrides });
  record.school = "미래중학교";
  record.schoolType = "공립중학교";
  for (const k of SURVEY_2026_SPEC.knowledgeItems) {
    record.answers[k] = k === "Q44" ? ["잘 모르겠다"] : "판단하기 어렵다";
  }
  const { verdict } = evaluateSubmission({ record, peers: [] });
  const codes = flagsOf(verdict);
  assert.ok(codes.includes("NON_TEACHER_SELF_IDENTIFIED"));
  assert.ok(codes.includes("LOW_WORKPLACE_KNOWLEDGE"));
  assert.ok(codes.includes("NON_ELEMENTARY_CONTEXT"));
  assert.ok(codes.includes("CONTRADICTION_HOMEROOM_ROLE"));
  assert.equal(verdict.risk_level, "suspect_non_teacher");
  assert.ok(verdict.axis_scores.non_teacher >= 90);
});

test("비교사 약한 신호: 가정 맥락 표현 2개 이상은 별도 플래그(25점·caution)", () => {
  const record = makeRecord("parent-2", {
    answers: { Q51: "우리 아이가 다니는 학교인데 시설이 좋고 선생님들도 친절합니다. 아이를 보내는 학부모 입장에서 만족합니다." },
  });
  const { verdict } = evaluateSubmission({ record, peers: [] });
  assert.ok(flagsOf(verdict).includes("NON_TEACHER_FAMILY_CONTEXT"));
  assert.equal(verdict.risk_level, "caution");
  assert.equal(verdict.axis_scores.non_teacher, 25);
});

test("비교사 어휘 부재는 약한 신호(8점)일 뿐 단독으로는 normal", () => {
  const record = makeRecord("absence-1", {
    answers: { Q51: "날씨가 좋고 근처에 공원이 있어서 산책하기 좋습니다. 점심 메뉴가 다양해서 만족스럽습니다." },
  });
  const { verdict } = evaluateSubmission({ record, peers: [] });
  assert.ok(flagsOf(verdict).includes("NON_TEACHER_TEXT_NO_CONTEXT"));
  assert.equal(verdict.axis_scores.non_teacher, 8);
  assert.equal(verdict.risk_level, "normal");
});

test("학교명 이상(시험용·자음 나열)과 초중학교 명칭은 구분한다", () => {
  const testRec = makeRecord("junk-1");
  testRec.school = "시험용";
  const nt = detectNonTeacherSignals(testRec, SURVEY_2026_SPEC);
  assert.ok(nt.flags.some((f) => f.code === "TEST_SCHOOL_NAME"));

  const junk = makeRecord("junk-2");
  junk.school = "ㅁㄴㅇㄹ";
  assert.ok(detectNonTeacherSignals(junk, SURVEY_2026_SPEC).flags.some((f) => f.code === "JUNK_SCHOOL_NAME"));

  const combined = makeRecord("junk-3");
  combined.school = "저청초중학교";
  combined.schoolType = "공립초등학교";
  assert.ok(!detectNonTeacherSignals(combined, SURVEY_2026_SPEC).flags.some((f) => f.code === "NON_ELEMENTARY_CONTEXT"), "초중학교는 비초등으로 보지 않는다");

  const middle = makeRecord("junk-4");
  middle.school = "월촌중학교";
  middle.schoolType = "공립중학교";
  assert.ok(detectNonTeacherSignals(middle, SURVEY_2026_SPEC).flags.some((f) => f.code === "NON_ELEMENTARY_CONTEXT"));
});

// ---------------------------------------------------------------------------
// 점수·등급
// ---------------------------------------------------------------------------
test("축 점수 합산·종합 점수·위험 등급 경계", () => {
  const axes = axisScoresFromFlags([
    { axis: "low_effort", weight: 30 },
    { axis: "low_effort", weight: 90 },
    { axis: "manipulation", weight: 20 },
  ]);
  assert.deepEqual(axes, { low_effort: 100, manipulation: 20, non_teacher: 0 });
  assert.equal(combineIntegrityScore({ low_effort: 0, manipulation: 0, non_teacher: 0 }), 0);
  assert.equal(combineIntegrityScore({ low_effort: 40, manipulation: 0, non_teacher: 0 }), 40);
  assert.equal(combineIntegrityScore({ low_effort: 40, manipulation: 60, non_teacher: 0 }), 70);

  assert.equal(classifyRisk({ low_effort: 0, manipulation: 0, non_teacher: 0 }, 0), "normal");
  assert.equal(classifyRisk({ low_effort: 19, manipulation: 0, non_teacher: 0 }, 19), "normal");
  assert.equal(classifyRisk({ low_effort: 20, manipulation: 0, non_teacher: 0 }, 20), "caution");
  assert.equal(classifyRisk({ low_effort: 40, manipulation: 0, non_teacher: 0 }, 40), "hold_review");
  assert.equal(classifyRisk({ low_effort: 70, manipulation: 0, non_teacher: 0 }, 70), "hold_review", "허술 최상위는 suspect 이름을 주지 않는다");
  assert.equal(classifyRisk({ low_effort: 80, manipulation: 0, non_teacher: 45 }, 91), "hold_review");
  assert.equal(classifyRisk({ low_effort: 0, manipulation: 65, non_teacher: 0 }, 65), "suspect_manipulation");
  assert.equal(classifyRisk({ low_effort: 0, manipulation: 0, non_teacher: 65 }, 65), "suspect_non_teacher");
  assert.equal(classifyRisk({ low_effort: 30, manipulation: 45, non_teacher: 0 }, 53), "hold_review");
  assert.equal(classifyRisk({ low_effort: 40, manipulation: 60, non_teacher: 20 }, 75), "suspect_manipulation");
});

// ---------------------------------------------------------------------------
// CSV 어댑터
// ---------------------------------------------------------------------------
test("CSV 파서: BOM·따옴표·줄바꿈 셀 처리", () => {
  const parsed = parseCsv('\ufeffa,b\n"x, y","line1\nline2"\n"q""q",z\n');
  assert.deepEqual(parsed.header, ["a", "b"]);
  assert.deepEqual(parsed.rows, [["x, y", "line1\nline2"], ['q"q', "z"]]);
});

test("한국식 타임스탬프 → ISO(+09:00)", () => {
  assert.equal(parseKoreanTimestamp("2026. 11. 20 오전 10:12:17"), "2026-11-20T10:12:17+09:00");
  assert.equal(parseKoreanTimestamp("2025. 9. 30 오후 3:03:18"), "2025-09-30T15:03:18+09:00");
  assert.equal(parseKoreanTimestamp("2026. 12. 3 오후 12:32:06"), "2026-12-03T12:32:06+09:00");
});

test("2026 CSV 행 → 정규 레코드(선택지·시간·그리드·복수선택·주관식)", () => {
  const cells = Array(138).fill("");
  cells[0] = "2026. 11. 20 오전 10:12:17";
  cells[1] = "부산";
  cells[21] = "한빛초등학교";
  cells[22] = "① 공립초등학교";
  cells[24] = "② 그렇지 않다";
  cells[35] = "① 운영하지 않는다";
  cells[42] = "오전 8:30:00";
  cells[43] = "오전 4:30:00";
  cells[45] = "⑤ 매우 그렇다"; // Q22#0
  cells[51] = "① 교과서 구입, ③ 예산 품의"; // Q26
  cells[52] = "① 있다"; // Q27#0
  cells[53] = "② 없다"; // Q27#1
  cells[103] = "① 교무실·행정실, ② 학년 연구실"; // Q45#0 (복수 체크 그리드)
  cells[133] = "교실 환경이 좋습니다";
  cells[135] = "BR1.abc.def";
  const r = recordFrom2026Row(cells, 0);
  assert.equal(r.id, "2026-00001");
  assert.equal(r.timestamp, "2026-11-20T10:12:17+09:00");
  assert.equal(r.school, "한빛초등학교");
  assert.equal(r.schoolType, "공립초등학교");
  assert.equal(r.answers.Q01, "그렇지 않다");
  assert.equal(r.ordinals.Q01, 2);
  assert.equal(r.answers.Q19, 510);
  assert.equal(r.answers.Q20, 990);
  assert.equal(r.ordinals["Q22#0"], 5);
  assert.deepEqual(r.answers.Q26, ["교과서 구입", "예산 품의"]);
  assert.equal(r.ordinals["Q27#0"], 1);
  assert.equal(r.ordinals["Q27#1"], 2);
  assert.deepEqual(r.answers["Q45#0"], ["교무실·행정실", "학년 연구실"]);
  assert.equal(r.texts.Q51, "교실 환경이 좋습니다");
  assert.equal(r.meta.inviteCode, "BR1.abc.def");
});

test("2025 CSV 행 → 정규 레코드(L 번호 매핑)", () => {
  const cells = Array(74).fill("");
  cells[0] = "2025. 9. 30 오후 3:03:18";
  cells[1] = "경기";
  cells[18] = "한빛초등학교";
  cells[19] = "② 나는 하지 않는데 가끔 누가 한다(자율)";
  cells[31] = "③ 매달 회비 걷는 친목회(자율)";
  cells[62] = "있다"; // L44
  cells[69] = "추가 정보";
  cells[70] = "없음";
  const r = recordFrom2025Row(cells, 0);
  assert.equal(r.id, "2025-00001");
  assert.equal(r.timestamp, "2025-09-30T15:03:18+09:00");
  assert.equal(r.answers.L01, "나는 하지 않는데 가끔 누가 한다(자율)");
  assert.equal(r.ordinals.L01, 2);
  assert.equal(r.answers.L13, "매달 회비 걷는 친목회(자율)");
  assert.equal(r.ordinals.L13, 3);
  assert.equal(r.answers.L44, "있다");
  assert.equal(r.texts.L51, "추가 정보");
  assert.equal(r.texts.feedback, "없음");
});

// ---------------------------------------------------------------------------
// 어댑터(실시간 방어)
// ---------------------------------------------------------------------------
test("타이밍 추적기: 스테이지·문항 체류시간 스냅샷", () => {
  const tracker = createTimingTracker();
  tracker.start(0);
  tracker.openStage(1, 0);
  tracker.markAnswer("Q01", 3000);
  tracker.markAnswer("Q02", 8000);
  tracker.closeStage(1, 90000);
  tracker.openStage(2, 90000);
  tracker.markAnswer("Q14", 95000);
  const snap = tracker.snapshot(120000);
  assert.equal(snap.totalDurationMs, 120000);
  assert.equal(snap.stageDurationsMs[1], 90000);
  assert.equal(snap.stageDurationsMs[2], 30000);
  assert.equal(snap.questionDwellMs.Q01, 3000);
  assert.equal(snap.questionDwellMs.Q02, 5000);
  assert.equal(snap.questionDwellMs.Q14, 5000);
  assert.equal(snap.stageQuestionCounts[1], 2);
  assert.equal(snap.totalQuestions, 3);
});

test("서버 저장 이벤트로 체류시간 근사", () => {
  const timing = timingFromServerEvents([
    { stage: 1, atMs: 1000 },
    { stage: 1, questionKey: "Q01", atMs: 4000 },
    { stage: 1, questionKey: "Q02", atMs: 9000 },
    { stage: 1, questionKey: "Q03", atMs: 13000 },
  ]);
  assert.equal(timing.questionDwellMs.Q01, 3000);
  assert.equal(timing.questionDwellMs.Q03, 4000);
  assert.equal(timing.stageDurationsMs[1], 12000);
  assert.equal(timing.stageQuestionCounts[1], 3);
});

test("제출 판정 → 포인트 게이트: normal/caution/hold_review/suspect", () => {
  const normal = decideStageGate({ risk_level: "normal" });
  assert.equal(normal.action, "award");
  assert.equal(normal.award_points, true);
  const caution = decideStageGate({ risk_level: "caution" });
  assert.equal(caution.action, "award_logged");
  assert.equal(caution.integrity_status, "watch");
  const hold = decideStageGate({ risk_level: "hold_review" });
  assert.equal(hold.action, "award_pending_review");
  assert.equal(hold.award_points, true);
  assert.equal(hold.queue, "integrity_review_normal");
  const suspect = decideStageGate({ risk_level: "suspect_manipulation" });
  assert.equal(suspect.action, "withhold_points");
  assert.equal(suspect.award_points, false);
  assert.equal(suspect.queue, "integrity_review_high");
  assert.equal(decideStageGate({ risk_level: "suspect_non_teacher" }).action, "withhold_points");
});

test("판정 저장 레코드는 원응답 문구 없이 신호·사유·점수만 담는다", () => {
  const record = makeRecord("store-1");
  const { verdict } = evaluateSubmission({ record, peers: [] });
  const compact = compactVerdictForStorage(verdict);
  assert.equal(compact.engine_version, INTEGRITY_VERSION);
  assert.equal(compact.risk_level, "normal");
  assert.equal(compact.gate_action, "award");
  assert.ok(!JSON.stringify(compact).includes("동학년 선생님들과"));
  assert.ok(Array.isArray(compact.reasons));
});

test("Stage 5 주관식 등급 힌트: 무성의 0 / 기본 30 / 충실 70 / 심층 120", () => {
  assert.equal(gradeSubjectiveEffort("").points_hint, 0);
  assert.equal(gradeSubjectiveEffort("ㅋㅋㅋㅋㅋㅋ").points_hint, 0);
  assert.equal(gradeSubjectiveEffort("없음").points_hint, 0);
  const basic = gradeSubjectiveEffort("동학년 선생님들과 업무분장을 투명하게 공유하고 있어서 수업에 집중할 수 있습니다.");
  assert.equal(basic.grade, "basic");
  assert.equal(basic.points_hint, 30);
  const detailed = gradeSubjectiveEffort(
    "동학년 선생님들과 업무분장이 투명하게 공유되고, 나이스와 에듀파인 결재선도 간단합니다. 보결 수업은 학년 내에서 돌아가며 맡고 주간학습안내도 정기적으로 작성합니다. 교무실 분위기도 좋고 관리자가 민원을 함께 대응해 주십니다.",
  );
  assert.equal(detailed.grade, "detailed");
  assert.equal(detailed.points_hint, 70);
  const deep = gradeSubjectiveEffort("가나다라마바사아자차카타파하 ".repeat(30) + "매우 구체적인 사례를 포함한 심층 서술입니다.");
  assert.equal(deep.grade, "deep");
  assert.equal(deep.points_hint, 120);
});

test("비침습적 교사 실무 검증 문항 제안 5개가 문서화되어 있다", () => {
  assert.equal(TEACHER_VERIFICATION_PROPOSALS.length, 5);
  for (const p of TEACHER_VERIFICATION_PROPOSALS) {
    assert.ok(p.id && p.placement && p.question && p.why && p.nonTeacherPattern);
  }
});

test("RPC 동료 응답 → 코호트 비교 레코드 변환", () => {
  const answers = buildTeacherAnswers();
  const peers = peerRecordsFromRpcRows(
    [{ session_id: "peer-1", timestamp: "2026-12-20T09:50:00+09:00", device_hash: null, answers }],
    { catalog, surveyYear: 2026, school: "한빛초등학교", schoolType: "공립초등학교", region: "부산" },
  );
  assert.equal(peers.length, 1);
  assert.equal(peers[0].id, "peer-1");
  assert.equal(peers[0].school, "한빛초등학교");
  assert.equal(peers[0].answers.Q01, "그렇다");
  assert.equal(peers[0].ordinals.Q01, 4);
  assert.equal(peers[0].answers.Q19, 510);
});

test("flattenSurveyAnswers: 실제 카탈로그로 51문항 응답을 평탄화", () => {
  const answers = buildTeacherAnswers();
  const flat = flattenSurveyAnswers(answers, catalog);
  assert.equal(flat.answers.Q01, "그렇다");
  assert.equal(flat.ordinals.Q01, 4);
  assert.equal(flat.answers.Q19, 510);
  assert.equal(flat.answers["Q49#0"], "그렇다");
  assert.ok(flat.texts.Q51.includes("동학년"));
  const seq = extractLikertSequence(flat.ordinals, SURVEY_2026_SPEC);
  assert.equal(seq.length, 13);
});
