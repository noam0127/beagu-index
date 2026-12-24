import { catalog } from "./fixtures/questionnaire-2026.mjs";

// 정상 교사 응답 기본값(문항 카탈로그에서 자동 생성 + 문항별 현실적 보정)
export function buildTeacherAnswers(overrides = {}) {
  const a = {};
  for (const [k, spec] of Object.entries(catalog)) {
    if (spec.kind === "choice") a[k] = spec.options[Math.min(2, spec.options.length - 1)];
    else if (spec.kind === "time") a[k] = k === "Q19" ? "08:30" : "16:30";
    else if (spec.kind === "multi") a[k] = [spec.options[0]];
    else if (spec.kind === "grid") {
      a[k] = {};
      for (const row of spec.rows) a[k][row] = spec.columns[Math.min(2, spec.columns.length - 1)];
    }
  }
  Object.assign(a, {
    Q01: "그렇다", Q02: "그렇지 않다", Q03: "그렇지 않다", Q04: "보통이다", Q05: "그렇지 않다",
    Q06: "그렇다", Q07: "보통이다", Q08: "그렇지 않다", Q09: "그렇다", Q10: "그렇다", Q11: "그렇다",
    Q12: "운영하지 않는다", Q13: "그런 일이 없다",
    Q14: "A에 조금 가깝다", Q15: "두 모습이 비슷하게 나타난다", Q16: "A에 조금 가깝다", Q17: "B에 조금 가깝다",
    Q18: "2~3일", Q19: "08:30", Q20: "16:30", Q21: "1일",
    Q23: "22시간", Q24: "월평균 1~2건", Q25: "2회",
    Q26: ["교과서 구입", "예산 품의"],
    Q28: "담임교사",
    Q29: "대부분의 교사가 자발적으로 사용하며, 사용하지 않아도 불이익이 없다",
    Q30: "다른 담당자가 맡아 교사는 수업을 계속한다",
    Q31: "없는 것으로 알고 있다",
    Q34: "1회",
    Q35: ["학교 운동회·체육대회", "공개 수업", "학생 자치회"],
    Q36: ["교직원 친목회 운영", "교육과정 워크숍"],
    Q37: ["배구", "배드민턴"],
    Q38: "필요할 때 잠시 쉴 수 있다",
    Q39: "가끔 부족하다",
    Q43: ["TV", "전자칠판"],
    Q44: ["냉방", "난방", "온수"],
    Q50: "교직문화(복무 자율성·업무분장·학교 관행)",
    Q51: "동학년 선생님들과 업무분장이 투명하게 공유되고, 나이스와 에듀파인 결재선도 간단합니다. 보결 수업은 학년 내에서 돌아가며 맡고 주간학습안내도 정기적으로 작성합니다. 교무실 분위기도 좋습니다.",
  });

  const gridVals = (qKey, values) => {
    const out = {};
    catalog[qKey].rows.forEach((row, i) => {
      out[row] = values[i % values.length];
    });
    a[qKey] = out;
  };
  gridVals("Q22", ["보통이다", "그렇다", "보통이다"]);
  a.Q27 = {
    "주간학습안내를 정기적으로 작성한다": "있다",
    "주간학습안내에 관리자 결재를 받는다": "없다",
    "조퇴 결재선에 학년부장이 포함된다": "없다",
    "학교가 정한 토요일 근무가 있다": "없다",
    "교사가 교문 교통지도·주차지도를 맡는다": "없다",
  };
  gridVals("Q32", ["있다", "없다", "있다", "있다", "있다", "없다", "있다"]);
  gridVals("Q33", ["있다", "있다", "잘 모르겠다"]);
  gridVals("Q40", ["없다", "없다", "있다", "없다", "있다"]);
  gridVals("Q41", ["개인별로 제공", "개인별로 제공", "제공하지 않음", "개인별로 제공"]);
  gridVals("Q42", [
    "전용 공간으로 이용 가능", "전용 공간으로 이용 가능", "공간 없음", "다른 용도와 함께 쓰지만 이용 가능",
    "다른 용도와 함께 쓰지만 이용 가능", "공간 없음", "공간 없음", "공간 없음", "공간 없음", "공간 없음",
    "공간 없음", "공간 없음", "공간 없음", "공간 없음", "전용 공간으로 이용 가능",
  ]);
  gridVals("Q45", ["교무실·행정실"]);
  gridVals("Q46", ["변경 없음으로 확인", "미정·잘 모르겠다", "해당 없음", "변경 없음으로 확인", "미정·잘 모르겠다", "미정·잘 모르겠다", "해당 없음"]);
  gridVals("Q47", ["유지 예정", "유지 예정", "유지 예정"]);
  gridVals("Q48", ["현재도 없고 도입 계획도 없음"]);
  a.Q49 = {
    "전반적으로 현재 학교에서 근무하는 데 만족한다": "그렇다",
    "개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다": "그렇다",
  };
  return { ...a, ...overrides };
}

// 정상적인 응답 속도(1스테이지 13문항 약 95초, 전체 약 3분)
export function normalTiming() {
  return {
    totalDurationMs: 242000,
    totalQuestions: 51,
    stageDurationsMs: { 1: 95000, 2: 70000, 3: 32000, 4: 45000 },
    stageQuestionCounts: { 1: 13, 2: 14, 3: 10, 4: 14 },
    questionDwellMs: Object.fromEntries(
      Array.from({ length: 50 }, (_, i) => [`Q${String(i + 1).padStart(2, "0")}`, 3000 + (i % 5) * 600]),
    ),
  };
}

export function makeRawRecord(id, overrides = {}) {
  return {
    sessionId: id,
    surveyYear: 2026,
    school: "한빛초등학교",
    schoolType: "공립초등학교",
    region: "부산",
    answers: buildTeacherAnswers(overrides.answers || {}),
    timing: overrides.timing === undefined ? normalTiming() : overrides.timing,
    submittedAt: overrides.submittedAt || "2026-12-20T10:00:00+09:00",
    deviceHash: overrides.deviceHash || null,
    inviteCode: overrides.inviteCode || null,
  };
}
