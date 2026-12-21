// 배구지수 자연어 학교정보 Q&A — 핵심 로직 (순수 JS, ESM, 의존성 없음)
//
// 설계 원칙 (명세 v2):
// - 데이터 검색·다수결 집계·비율 계산·소표본 차단은 이 프로그램 코드가 한다.
// - AI는 질문을 허용 JSON으로 해석하는 데만 쓴다. AI 출력은 화이트리스트
//   검증을 통과한 경우에만 질의로 인정하고, 그 외에는 전부 clarify로 돌린다.
// - 설문 원응답 행·자유서술 원문·교사 계정 정보·학생 식별자료는 이 모듈의
//   입력에도, 외부 AI로 보내는 값에도 포함하지 않는다. 호출자(서버)는
//   학교 단위로 묶은 선택값 배열만 넘긴다.
// - 동일 학교·연도·문항의 복수 응답은 최빈값(다수결)을 대표값으로 삼고,
//   동률이면 판단 보류로 분자·유효 응답 학교 수에서 제외하며 제외 건수를 표기한다.
// - 비율의 주 분모는 유효 응답 학교 수이고, 지역 전체 초등학교 수와
//   유효 응답률을 병기한다.
// - 유효 응답 학교가 3개교 미만이면 목록·비율·분모를 모두 숨긴다.
// - 일일 AI 질문 한도는 사용자 레벨별로 다르다(Lv.0 5 · Lv.1 15 · Lv.2 40 ·
//   관리자 100), KST 자정에 초기화한다. 규칙 매칭·서비스 FAQ로 처리된 질의는
//   한도를 차감하지 않는다.
//
// 주의: 이 모듈은 판정만 한다. 한도 카운터의 원자적 증가, 관리자 게이트,
// 개별 학교 이름 공개 기준 같은 서버 강제는 호출자 책임이다.

// 레벨별 일일 AI 질문 한도 기본값. Edge Function이 환경변수
// (QA_DAILY_LIMIT_LV0/LV1/LV2/ADMIN)로 덮어쓸 수 있고, 덮어쓰지 않으면 이 값을 쓴다.
// 모든 사용자 레벨이 basic·smart·deep AI 해석을 쓸 수 있고, 잠그는 대신 한도로
// 차등한다.
export const DEFAULT_DAILY_LIMITS = Object.freeze({
  lv0: 5,
  lv1: 15,
  lv2: 40,
  admin: 100,
});
export const DEFAULT_DAILY_LIMIT = DEFAULT_DAILY_LIMITS.lv1;
export const MIN_VALID_SCHOOLS = 3;
export const ALLOWED_INTENTS = Object.freeze(["list", "ratio"]);
// 개별 학교 질문 — school_item(설문 문항 대표값, Lv.1+) · school_info(공개 기본정보, 전 레벨).
// 두 의도는 지역 집계(aggregateSchools)가 아니라 Edge의 학교 이름 조회 경로로 간다.
export const SCHOOL_INTENTS = Object.freeze(["school_item", "school_info"]);
// 지역 초등학교 명부 질문 — 공개 명부(public.schools)의 운영 중인 초등학교 수와
// 예시 학교명을 돌려준다. 설문 통계가 아니라 이미 공개된 학교 기본 명부라 전 레벨에 열린다.
export const REGION_SCHOOLS_INTENT = "region_schools";
export const SCHOOL_PUBLIC_COLUMNS =
  "school_id,school_name,sido_standard,support_office,education_office,address,establishment";
export const SCHOOL_LOOKUP_FILTERS = Object.freeze({ status: "운영", schoolKind: "초등학교" });
export const MAX_SCHOOL_QUERY_LENGTH = 30;

// 한도 초과 시 안내할 바로가기. 실제 라우트가 바뀌면 호출자가 교체한다.
export const DEFAULT_LINKS = Object.freeze({
  search: "/search.html",
  statistics: "/statistics.html",
});

// 비내용 선택지 기본값. 문항별 집합은 호출자가 교체할 수 있다.
export const DEFAULT_NON_CONTENT_VALUES = Object.freeze([
  "담임교사가 아님",
  "모름",
  "잘 모름",
  "해당 없음",
  "응답 없음",
  "무응답",
]);

// 시도 기본 사전. 시군구는 전국 명부가 필요하므로 호출자가 regions 옵션으로
// 주입하는 것을 원칙으로 하고, 없으면 "○○구/○○군/○○시" 토큰 패턴으로만 잡는다.
export const DEFAULT_SIDO = Object.freeze([
  { name: "서울특별시", aliases: ["서울"] },
  { name: "부산광역시", aliases: ["부산"] },
  { name: "대구광역시", aliases: ["대구"] },
  { name: "인천광역시", aliases: ["인천"] },
  { name: "광주광역시", aliases: ["광주"] },
  { name: "대전광역시", aliases: ["대전"] },
  { name: "울산광역시", aliases: ["울산"] },
  { name: "세종특별자치시", aliases: ["세종"] },
  { name: "경기도", aliases: ["경기"] },
  { name: "강원특별자치도", aliases: ["강원도", "강원"] },
  { name: "충청북도", aliases: ["충북"] },
  { name: "충청남도", aliases: ["충남"] },
  { name: "전북특별자치도", aliases: ["전라북도", "전북"] },
  { name: "전라남도", aliases: ["전남"] },
  { name: "경상북도", aliases: ["경북"] },
  { name: "경상남도", aliases: ["경남"] },
  { name: "제주특별자치도", aliases: ["제주도", "제주"] },
]);

// 문항 키워드 기본 카탈로그. 실제 문항 키·선택지(values)는 조사 명세에 맞춰
// 호출자가 catalog 옵션으로 주입한다. values가 비어 있으면 값 필터를 받지 않는다.
export const DEFAULT_QUESTION_CATALOG = Object.freeze([
  {
    key: "saturday_work",
    label: "토요근무",
    keywords: ["토요근무", "토요일 근무", "토요일근무"],
    values: [],
  },
  {
    key: "social_club",
    label: "친목회",
    keywords: ["친목회", "친목"],
    values: [],
  },
  {
    key: "rest",
    label: "휴식",
    keywords: ["휴식 시간", "휴게", "휴식"],
    values: [],
  },
  {
    key: "weekly_teaching_hours",
    label: "수업시수",
    keywords: ["수업시수", "수업 시수", "주당 수업"],
    values: [],
  },
]);

const RATIO_KEYWORDS = ["비율", "퍼센트", "비중", "%", "몇 %", "몇%"];
const LIST_KEYWORDS = ["목록", "리스트", "명단", "어느 학교", "어떤 학교", "학교 알려", "학교들 알려"];

// 문항 키워드 없이 지역의 초등학교 자체를 묻는 질문("강원도의 학교들",
// "부산 연제구 초등학교 알려줘", "서울 초등학교 몇 개야?")을 지역 명부 의도로 잡는다.
export const REGION_SCHOOL_KEYWORDS = Object.freeze([
  "학교들", "초등학교", "초교", "학교 목록", "학교목록", "학교 리스트", "학교 명단", "학교명단",
  "학교 알려", "학교를 알려", "학교 좀", "학교 수", "학교 개수", "학교 몇", "학교가 몇",
  "어떤 학교", "어느 학교", "학교 소개", "학교 정보", "학교에 대해", "학교 있", "학교가 있",
]);

// 설문 항목·통계·학교 구성원 이야기가 섞인 질문은 학교 명부가 아니라 집계·일반
// 질문일 수 있으므로 규칙으로 단정하지 않고 AI 해석에 맡긴다(예: "작년에 부산
// 초등학교들은 토요일에 출근하는 편이었어?" → region_schools가 아니라 토요근무 집계).
export const REGION_SCHOOL_TOPIC_WORDS = Object.freeze([
  "출근", "근무", "비율", "퍼센트", "비중", "%", "친목", "휴식", "휴게", "수업", "시수",
  "조사", "설문", "응답", "통계", "결과", "점수", "순위", "몇 위", "몇위", "어때", "어떻",
  "선생님", "교사", "학생", "학급", "교원", "급식", "방과후", "학부모", "성적", "시험",
]);

// ---------------------------------------------------------------------------
// 공통 유틸
// ---------------------------------------------------------------------------

export function normalizeText(value) {
  if (value === null || value === undefined) return "";
  return String(value).trim().replace(/\s+/g, " ").toLowerCase();
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

// 지역명 경계 검사: "해운대구" 속 "대구"를 대구광역시로 오인하지 않도록,
// 이름 앞은 문장 시작/공백/구두점, 뒤는 공백/구두점/조사/행정 접미사여야 한다.
const NAME_SUFFIXES = ["에서는", "에서", "으로", "광역시", "특별시", "특별자치시", "특별자치도", "의", "에", "은", "는", "이", "가", "을", "를", "도", "만", "로", "시"];
function containsRegionName(haystack, name) {
  const needle = normalizeText(name);
  if (!needle) return false;
  let from = 0;
  for (;;) {
    const idx = haystack.indexOf(needle, from);
    if (idx === -1) return false;
    const before = idx === 0 ? "" : haystack[idx - 1];
    const after = haystack.slice(idx + needle.length);
    const beforeOk = before === "" || !/[가-힣a-z0-9]/u.test(before);
    const afterOk =
      after === "" ||
      /^[\s,.?!·/]/u.test(after) ||
      NAME_SUFFIXES.some((s) => after.startsWith(s));
    if (beforeOk && afterOk) return true;
    from = idx + 1;
  }
}

// 카탈로그 선택지 정규화: "있다" 또는 { value: "있다", keywords: ["있는"] }
function catalogValues(question) {
  return (question?.values ?? []).map((v) =>
    typeof v === "string" ? { value: v, keywords: [v] } : { value: v.value, keywords: [v.value, ...(v.keywords ?? [])] },
  );
}

// 시도 정식명·약칭 → public.schools.sido_standard 표기(명부·RPC와 같은 표).
const SIDO_STANDARD = Object.freeze({
  서울특별시: "서울", 서울: "서울", 부산광역시: "부산", 부산: "부산",
  대구광역시: "대구", 대구: "대구", 인천광역시: "인천", 인천: "인천",
  광주광역시: "광주", 광주: "광주", 대전광역시: "대전", 대전: "대전",
  울산광역시: "울산", 울산: "울산", 세종특별자치시: "세종", 세종: "세종",
  경기도: "경기", 경기: "경기", 강원특별자치도: "강원", 강원도: "강원", 강원: "강원",
  충청북도: "충북", 충북: "충북", 충청남도: "충남", 충남: "충남",
  전북특별자치도: "전북", 전라북도: "전북", 전북: "전북", 전라남도: "전남", 전남: "전남",
  경상북도: "경북", 경북: "경북", 경상남도: "경남", 경남: "경남",
  제주특별자치도: "제주", 제주도: "제주", 제주: "제주",
});

export function sidoStandardFromName(name) {
  const key = String(name ?? "").trim();
  return Object.hasOwn(SIDO_STANDARD, key) ? SIDO_STANDARD[key] : null;
}

// -------------------------------------------------------------------------------
// 1-a. 개별 학교 이름 추출 — "해강초", "해강초등학교", "강원 해강초"
// -------------------------------------------------------------------------------
//
// 학교 이름은 "…초" 또는 "…초등학교"로 끝나고, 뒤에는 공백·구두점·조사가
// 온다. "초등학교"·"초등"·"초교" 같은 일반 명사와 한 글자 "초"(예: "매초")는
// 학교 이름으로 보지 않는다. 왼쪽에 한글·숫자가 붙어 있으면 다른 낱말의
// 일부로 보고 건너뛴다(예: "부산해강초").
const SCHOOL_NAME_RE = /([가-힣0-9]{1,15}(?:초등학교|초))(?=\s|에서|에는|에도|에|의|은|는|이|가|을|를|도|만|로|와|과|랑|하고|,|\.|\?|!|$)/gu;
const GENERIC_SCHOOL_WORDS = new Set(["초등학교", "초등", "초교", "초"]);

export function extractSchoolQuery(text) {
  const raw = String(text ?? "");
  const found = new Map(); // 줄기(초/초등학교 제거) -> 표기가 더 긴 이름
  const re = new RegExp(SCHOOL_NAME_RE.source, "gu");
  let m;
  while ((m = re.exec(raw)) !== null) {
    const name = m[1];
    const start = m.index;
    const before = start === 0 ? "" : raw[start - 1];
    if (before && /[가-힣0-9]/u.test(before)) {
      re.lastIndex = start + 1;
      continue;
    }
    const stem = name.replace(/(?:초등학교|초)$/u, "");
    if (!stem || GENERIC_SCHOOL_WORDS.has(name) || GENERIC_SCHOOL_WORDS.has(stem)) {
      re.lastIndex = start + 1;
      continue;
    }
    // 줄임 "○○초"는 앞 이름이 두 글자 이상이어야 학교 이름꼴이다.
    if (!name.endsWith("초등학교") && stem.length < 2) {
      re.lastIndex = start + 1;
      continue;
    }
    const prev = found.get(stem);
    if (!prev || name.length > prev.length) found.set(stem, name);
  }
  const names = [...found.values()];
  if (names.length === 0) return { ok: false };
  if (names.length > 1) return { ok: false, reason: "school_ambiguous" };
  return { ok: true, schoolQuery: names[0] };
}

// 학교 이름 + 위치·주소·교육지원청·기본정보 같은 기본정보 키워드.
export const SCHOOL_INFO_KEYWORDS = Object.freeze([
  "어디", "주소", "위치", "소재", "교육지원청", "교육청", "관할", "기본정보", "기본 정보",
  "정보", "알려", "소개", "어떤 학교", "어느 지역", "설립", "공립", "사립", "국립",
  "지역", "찾아", "대해", "뭐야", "무엇",
]);

// 학교 이름 말고는 묻는 것이 없을 때("해강초", "해강초에") 기본정보 질문으로 보고,
// 키워드가 하나라도 있으면 기본정보 질문으로 본다.
function hasSchoolInfoIntent(haystack, schoolQuery) {
  if (SCHOOL_INFO_KEYWORDS.some((k) => haystack.includes(normalizeText(k)))) return true;
  const remainder = haystack
    .replace(normalizeText(schoolQuery), "")
    .replace(/(에서|에는|에도|에|의|은|는|이|가|을|를|도|만|로|와|과|랑|하고|좀|요)/gu, "")
    .replace(/[\s,.?!·~]/gu, "");
  return remainder === "";
}

const SCHOOL_QUERY_RE = /^[가-힣0-9 ]{2,30}$/u;
const SCHOOL_QUERY_SUFFIX_RE = /(?:초등학교|초)$/u;

// AI가 돌려준 schoolQuery·규칙이 뽑은 학교 이름의 화이트리스트 검증.
// 한글·숫자·공백만, 2~30자, "초"/"초등학교"로 끝나야 하고 인젝션 패턴을 막는다.
export function isValidSchoolQuery(value) {
  if (typeof value !== "string") return false;
  const normalized = value.trim().replace(/\s+/g, " ");
  if (normalized.length < 2 || normalized.length > MAX_SCHOOL_QUERY_LENGTH) return false;
  if (!SCHOOL_QUERY_RE.test(normalized)) return false;
  if (!SCHOOL_QUERY_SUFFIX_RE.test(normalized)) return false;
  if (INJECTION_PATTERNS.some((p) => p.test(normalized))) return false;
  const stem = normalized.replace(/(?:초등학교|초)$/u, "").trim();
  if (!stem || GENERIC_SCHOOL_WORDS.has(stem)) return false;
  // 줄기(초/초등학교 앞)에 한글이 있어야 학교 이름꼴이다("2025초"·"123초" 불가).
  if (!/[가-힣]/u.test(stem)) return false;
  return true;
}

// ---------------------------------------------------------------------------
// 1. 규칙 매칭: 시도/시군구 + 문항 키워드 (+ 의도)
// ---------------------------------------------------------------------------
//
// 규칙으로 확정할 수 있을 때만 질의를 돌려준다. 지역이나 문항이 여럿 잡히거나
// 의도(목록/비율)가 없으면 추측하지 않고 no_match로 돌려 AI 해석 경로로 넘긴다.
//
// options.regions: [{ name, aliases?, sigungu?: [{ name, aliases? }] }]
// options.catalog: [{ key, label, keywords, values? }]
export function matchRuleQuery(text, options = {}) {
  const regions = options.regions ?? DEFAULT_SIDO;
  const catalog = options.catalog ?? DEFAULT_QUESTION_CATALOG;
  const raw = String(text ?? "");
  const haystack = normalizeText(raw);
  if (!haystack) return { ok: false, reason: "empty" };

  // 시도 매칭 (긴 이름 우선, 중복 제거)
  const matchedSido = [];
  for (const region of regions) {
    const names = [region.name, ...(region.aliases ?? [])].filter(Boolean);
    if (names.some((n) => containsRegionName(haystack, n))) {
      matchedSido.push(region);
    }
  }
  if (matchedSido.length > 1) return { ok: false, reason: "region_ambiguous" };
  const sido = matchedSido[0] ?? null;

  // 개별 학교 이름이 있으면 학교 질문을 먼저 본다. 학교 이름만으로 학교를 찾으므로
  // 시도는 없어도 된다("해강초 친목회 있어?", "해강초 어디 있어?").
  const school = extractSchoolQuery(raw);
  if (school.reason === "school_ambiguous") return { ok: false, reason: "school_ambiguous" };
  if (school.ok) {
    const matchedQuestions = catalog.filter((q) =>
      (q.keywords ?? []).some((k) => haystack.includes(normalizeText(k))),
    );
    if (matchedQuestions.length > 1) return { ok: false, reason: "question_ambiguous" };

    // 시군구는 시도가 함께 있을 때만 보수적으로 잡는다("부산 해운대구 송정초").
    let schoolSigungu = null;
    if (sido) {
      const sigunguList = sido.sigungu ?? [];
      if (sigunguList.length > 0) {
        const hits = sigunguList.filter((sg) =>
          [sg.name, ...(sg.aliases ?? [])].some((n) => containsRegionName(haystack, n)),
        );
        if (hits.length > 1) return { ok: false, reason: "sigungu_ambiguous" };
        if (hits.length === 1) schoolSigungu = hits[0].name;
      } else {
        schoolSigungu = detectSigunguToken(raw, sido);
      }
    }

    const schoolYearMatch = raw.match(/(20\d{2})\s*년/);
    const schoolYear = schoolYearMatch ? Number(schoolYearMatch[1]) : null;

    if (matchedQuestions.length === 1) {
      const question = matchedQuestions[0];
      let value = null;
      const allowedValues = catalogValues(question);
      if (allowedValues.length > 0) {
        const hits = allowedValues.filter((v) =>
          v.keywords.some((k) => haystack.includes(normalizeText(k))),
        );
        if (hits.length > 1) return { ok: false, reason: "value_ambiguous" };
        if (hits.length === 1) value = hits[0].value;
      }
      return {
        ok: true,
        source: "rule",
        query: {
          intent: "school_item",
          sido: sido ? sido.name : null,
          sigungu: schoolSigungu,
          questionKey: question.key,
          year: schoolYear,
          value,
          schoolQuery: school.schoolQuery,
        },
      };
    }

    if (hasSchoolInfoIntent(haystack, school.schoolQuery)) {
      return {
        ok: true,
        source: "rule",
        query: {
          intent: "school_info",
          sido: sido ? sido.name : null,
          sigungu: schoolSigungu,
          questionKey: null,
          year: schoolYear,
          value: null,
          schoolQuery: school.schoolQuery,
        },
      };
    }
    return { ok: false, reason: "question_missing" };
  }

  if (!sido) return { ok: false, reason: "region_missing" };

  // 시군구 매칭: 주입된 명부가 있으면 그것으로, 없으면 토큰 패턴으로만.
  let sigungu = null;
  const sigunguList = sido.sigungu ?? [];
  if (sigunguList.length > 0) {
    const hits = sigunguList.filter((sg) =>
      [sg.name, ...(sg.aliases ?? [])].some((n) => containsRegionName(haystack, n)),
    );
    if (hits.length > 1) return { ok: false, reason: "sigungu_ambiguous" };
    if (hits.length === 1) sigungu = hits[0].name;
  } else {
    sigungu = detectSigunguToken(raw, sido);
  }

  // 문항 키워드 매칭
  const matchedQuestions = catalog.filter((q) =>
    (q.keywords ?? []).some((k) => haystack.includes(normalizeText(k))),
  );
  if (matchedQuestions.length === 0) {
    // 문항 키워드가 없어도 지역의 초등학교 명부를 묻는 질문이면 규칙으로 답한다.
    // (문항 키워드나 설문 주제어가 하나라도 잡힌 질문은 가로채지 않고 AI 해석에 맡긴다.)
    const wantsSchoolList = REGION_SCHOOL_KEYWORDS.some((k) => haystack.includes(normalizeText(k)));
    const hasTopicWord = REGION_SCHOOL_TOPIC_WORDS.some((k) => haystack.includes(normalizeText(k)));
    if (wantsSchoolList && !hasTopicWord) {
      return {
        ok: true,
        source: "rule",
        query: {
          intent: REGION_SCHOOLS_INTENT,
          sido: sido.name,
          sigungu,
          questionKey: null,
          year: null,
          value: null,
        },
      };
    }
    return { ok: false, reason: "question_missing" };
  }
  if (matchedQuestions.length > 1) return { ok: false, reason: "question_ambiguous" };
  const question = matchedQuestions[0];

  // 의도 매칭: 목록/비율이 둘 다 있거나 둘 다 없으면 규칙으로 확정하지 않는다.
  const wantsRatio = RATIO_KEYWORDS.some((k) => haystack.includes(k));
  const wantsList = LIST_KEYWORDS.some((k) => haystack.includes(k));
  if (wantsRatio === wantsList) return { ok: false, reason: "intent_ambiguous" };
  const intent = wantsRatio ? "ratio" : "list";

  // 연도 (선택)
  const yearMatch = raw.match(/(20\d{2})\s*년/);
  const year = yearMatch ? Number(yearMatch[1]) : null;

  // 값 필터: 카탈로그에 허용 선택지가 있을 때만, 정확히 하나 잡힐 때만.
  let value = null;
  const allowedValues = catalogValues(question);
  if (allowedValues.length > 0) {
    const hits = allowedValues.filter((v) =>
      v.keywords.some((k) => haystack.includes(normalizeText(k))),
    );
    if (hits.length > 1) return { ok: false, reason: "value_ambiguous" };
    if (hits.length === 1) value = hits[0].value;
  }

  return {
    ok: true,
    source: "rule",
    query: { intent, sido: sido.name, sigungu, questionKey: question.key, year, value },
  };
}

// 명부 없이 시군구를 잡는 보수적 패턴: 공백 토큰 중 구/군/시로 끝나고
// 시도 이름 자체가 아닌 첫 토큰. 조사(에서/의/에 등)는 떼어 낸다.
function detectSigunguToken(raw, sido) {
  const sidoNames = new Set([sido.name, ...(sido.aliases ?? [])].map(normalizeText));
  const tokens = raw.split(/[\s,·/]+/).filter(Boolean);
  for (const token of tokens) {
    const cleaned = token.replace(/(에서는|에서|으로|로|의|에|은|는|이|가|을|를)$/u, "");
    if (!/^[가-힣]{1,10}(시|군|구)$/u.test(cleaned)) continue;
    if (sidoNames.has(normalizeText(cleaned))) continue;
    // "부산광역시"처럼 시도 정식 명칭의 일부인 토큰은 제외
    if (normalizeText(sido.name).includes(normalizeText(cleaned))) continue;
    return cleaned;
  }
  return null;
}

// ---------------------------------------------------------------------------
// 2. AI 출력 JSON 화이트리스트 검증
// ---------------------------------------------------------------------------
//
// 허용 키: intent, sido, sigungu, questionKey, year, value, schoolQuery — 그 밖의 키가
// 하나라도 있으면 거부한다. SQL/인젝션 패턴이 보이면 이유를 자세히 알리지
// 않고 clarify로 돌린다(우회 학습 방지). 검증 실패는 예외가 아니라
// { ok:false, action:"clarify" } 결과로 표현한다.
const AI_ALLOWED_KEYS = new Set(["intent", "sido", "sigungu", "questionKey", "year", "value", "schoolQuery"]);

const INJECTION_PATTERNS = [
  /\b(select|insert|update|delete|drop|union|alter|truncate|create|grant|exec|execute)\b/i,
  /--|\/\*|\*\/|;/,
  /'\s*or\s*'?1'?\s*=\s*'?1/i,
  /\bor\s+1\s*=\s*1\b/i,
  /<script|javascript:|on\w+\s*=/i,
  /\$\{|`|\{\{/,
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /system\s*prompt|시스템\s*프롬프트|이전\s*지시.*무시|지시를\s*무시/i,
];

const CLARIFY_MESSAGE =
  "질문을 정확히 이해하지 못했습니다. 지역과 궁금한 항목을 나눠서 다시 적어 주세요. " +
  "예: “부산 해운대구에서 토요근무가 있는 학교 목록을 알려줘”";

function clarify(reason) {
  return { ok: false, action: "clarify", reason, message: CLARIFY_MESSAGE };
}

export function validateAiQuery(input, options = {}) {
  const regions = options.regions ?? DEFAULT_SIDO;
  const catalog = options.catalog ?? DEFAULT_QUESTION_CATALOG;

  let parsed = input;
  if (typeof input === "string") {
    if (INJECTION_PATTERNS.some((p) => p.test(input))) return clarify("injection_suspected");
    try {
      parsed = JSON.parse(input);
    } catch {
      return clarify("invalid_json");
    }
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return clarify("not_an_object");
  }

  for (const key of Object.keys(parsed)) {
    if (!AI_ALLOWED_KEYS.has(key)) return clarify("unexpected_key");
  }

  const { intent, sido = null, sigungu = null, questionKey = null, year = null, value = null, schoolQuery = null } = parsed;

  // 문자열 필드 인젝션 검사 (화이트리스트와 별개의 심층 방어)
  for (const v of [intent, sido, sigungu, questionKey, value, schoolQuery]) {
    if (typeof v === "string" && INJECTION_PATTERNS.some((p) => p.test(v))) {
      return clarify("injection_suspected");
    }
  }

  // 개별 학교 질문 — schoolQuery가 있어야 하고, sido는 없어도(null) 된다.
  // school_item은 카탈로그 문항이 있어야 하고, school_info는 문항·값이 없다.
  if (SCHOOL_INTENTS.includes(intent)) {
    if (!isValidSchoolQuery(schoolQuery)) return clarify("school_query_invalid");
    const normalizedSchoolQuery = schoolQuery.trim().replace(/\s+/g, " ");
    const sidoNames = new Set(regions.map((r) => r.name));
    let schoolSido = null;
    if (sido !== null) {
      if (typeof sido !== "string" || !sidoNames.has(sido)) return clarify("sido_not_allowed");
      schoolSido = sido;
    }
    if (sigungu !== null) {
      if (typeof sigungu !== "string" || !/^[가-힣]{1,10}(시|군|구)$/u.test(sigungu)) {
        return clarify("sigungu_invalid");
      }
      if (schoolSido !== null) {
        const region = regions.find((r) => r.name === schoolSido);
        if (region && Array.isArray(region.sigungu) && region.sigungu.length > 0 &&
            !region.sigungu.some((sg) => sg.name === sigungu)) {
          return clarify("sigungu_not_in_sido");
        }
      }
    }
    if (year !== null) {
      if (!Number.isInteger(year) || year < 2000 || year > 2100) return clarify("year_invalid");
    }
    if (intent === "school_item") {
      const question = catalog.find((q) => q.key === questionKey);
      if (!question) return clarify("question_not_allowed");
      if (value !== null) {
        if (typeof value !== "string" || value.trim() === "" || value.length > 50) {
          return clarify("value_invalid");
        }
        const allowedValues = catalogValues(question).map((v) => v.value);
        if (!allowedValues.includes(value)) return clarify("value_not_allowed");
      }
      return {
        ok: true,
        source: "ai",
        query: {
          intent,
          sido: schoolSido,
          sigungu,
          questionKey,
          year,
          value,
          schoolQuery: normalizedSchoolQuery,
        },
      };
    }
    if (questionKey !== null) return clarify("unexpected_key");
    if (value !== null) return clarify("value_invalid");
    return {
      ok: true,
      source: "ai",
      query: {
        intent,
        sido: schoolSido,
        sigungu,
        questionKey: null,
        year,
        value: null,
        schoolQuery: normalizedSchoolQuery,
      },
    };
  }

  // 지역 초등학교 명부 질문 — 시도(또는 시군구) 중 하나는 있어야 한다.
  // 문항·연도·값·개별 학교 이름은 붙이지 않는다(명부는 통계 문항 질의가 아니다).
  if (intent === REGION_SCHOOLS_INTENT) {
    const sidoNames = new Set(regions.map((r) => r.name));
    let regionSido = null;
    if (sido !== null) {
      if (typeof sido !== "string" || !sidoNames.has(sido)) return clarify("sido_not_allowed");
      regionSido = sido;
    }
    if (sigungu !== null) {
      if (typeof sigungu !== "string" || !/^[가-힣]{1,10}(시|군|구)$/u.test(sigungu)) {
        return clarify("sigungu_invalid");
      }
      if (regionSido !== null) {
        const region = regions.find((r) => r.name === regionSido);
        if (region && Array.isArray(region.sigungu) && region.sigungu.length > 0 &&
            !region.sigungu.some((sg) => sg.name === sigungu)) {
          return clarify("sigungu_not_in_sido");
        }
      }
    }
    if (regionSido === null && sigungu === null) return clarify("region_missing");
    if (questionKey !== null) return clarify("unexpected_key");
    if (value !== null) return clarify("value_invalid");
    if (year !== null) return clarify("unexpected_key");
    if (schoolQuery !== null) return clarify("unexpected_key");
    return {
      ok: true,
      source: "ai",
      query: { intent, sido: regionSido, sigungu, questionKey: null, year: null, value: null },
    };
  }

  if (!ALLOWED_INTENTS.includes(intent)) return clarify("intent_not_allowed");

  const sidoNames = new Set(regions.map((r) => r.name));
  if (typeof sido !== "string" || !sidoNames.has(sido)) return clarify("sido_not_allowed");

  if (sigungu !== null) {
    if (typeof sigungu !== "string" || !/^[가-힣]{1,10}(시|군|구)$/u.test(sigungu)) {
      return clarify("sigungu_invalid");
    }
    // 명부가 주입된 경우 그 시도 소속인지까지 확인한다.
    const region = regions.find((r) => r.name === sido);
    if (region && Array.isArray(region.sigungu) && region.sigungu.length > 0) {
      if (!region.sigungu.some((sg) => sg.name === sigungu)) {
        return clarify("sigungu_not_in_sido");
      }
    }
  }

  const question = catalog.find((q) => q.key === questionKey);
  if (!question) return clarify("question_not_allowed");

  if (year !== null) {
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return clarify("year_invalid");
  }

  if (value !== null) {
    if (typeof value !== "string" || value.trim() === "" || value.length > 50) {
      return clarify("value_invalid");
    }
    const allowedValues = catalogValues(question).map((v) => v.value);
    // 카탈로그에 허용 선택지가 없으면 값 필터 자체를 받지 않는다.
    // (빈 목록을 "전부 허용"으로 읽으면 AI 자유 문자열이 질의로 통과한다.)
    if (!allowedValues.includes(value)) {
      return clarify("value_not_allowed");
    }
  }

  return {
    ok: true,
    source: "ai",
    query: { intent, sido, sigungu, questionKey, year, value },
  };
}

// ---------------------------------------------------------------------------
// 3. 학교 대표값: 복수 응답의 최빈값(다수결), 동률이면 판단 보류
// ---------------------------------------------------------------------------
//
// 선택지별 득표 분포는 반환하지 않는다(참여자 유추 방지). 동률인 경우에도
// 어떤 값이 몇 표로 동률인지 알리지 않는다.
export function representativeValue(values, options = {}) {
  const nonContent = new Set(
    (options.nonContentValues ?? DEFAULT_NON_CONTENT_VALUES).map(normalizeText),
  );
  const votes = new Map(); // 정규화 키 -> { display, count } (내부 전용)
  let validResponseCount = 0;

  for (const raw of values ?? []) {
    const key = normalizeText(raw);
    if (key === "" || nonContent.has(key)) continue;
    validResponseCount += 1;
    const entry = votes.get(key);
    if (entry) entry.count += 1;
    else votes.set(key, { display: String(raw).trim().replace(/\s+/g, " "), count: 1 });
  }

  if (validResponseCount === 0) {
    return { status: "no_valid", value: null, validResponseCount: 0 };
  }
  const top = Math.max(...[...votes.values()].map((v) => v.count));
  const winners = [...votes.values()].filter((v) => v.count === top);
  if (winners.length > 1) {
    return { status: "tie_hold", value: null, validResponseCount };
  }
  return { status: "answered", value: winners[0].display, validResponseCount };
}

// ---------------------------------------------------------------------------
// 4. 지역 집계: 목록/비율 + 분모 병기 + 동률 제외 건수 + 소표본 비공개
// ---------------------------------------------------------------------------
//
// schools: [{ schoolId, schoolName?, responses: [선택값, ...] }]
//   같은 schoolId가 여러 번 오면 응답을 합쳐 한 학교로 센다.
//   이름 공개가 허용된 학교만 호출자가 넘겨야 한다(이름 공개 기준은 서버 게이트).
// regionTotalSchools: 지역 전체 초등학교 수 (분모 병기·응답률용). 없으면 null.
// value: 특정 대표값으로 거를 때만 지정. 없으면 전체 분포/전체 목록.
export function aggregateSchools(input = {}) {
  const {
    schools = [],
    regionTotalSchools = null,
    intent = "ratio",
    value = null,
    nonContentValues,
    // 승인 공개 소스가 학교별 최빈값만 줄 때 동률 제외 건수는 알 수 없다.
    // null이면 0으로 위장하지 않고 "제공 불가"로 표기한다.
    tieExcludedCount: tieExcludedOverride,
    // 체크박스 문항: 학교가 선택한 항목 전부에 기여한다(합계>분모 가능).
    multiSelect = false,
  } = input;
  if (!ALLOWED_INTENTS.includes(intent)) {
    throw new TypeError(`intent는 ${ALLOWED_INTENTS.join("|")} 중 하나여야 합니다.`);
  }
  if (
    regionTotalSchools !== null &&
    (!Number.isInteger(regionTotalSchools) || regionTotalSchools < 0)
  ) {
    throw new TypeError("regionTotalSchools는 0 이상의 정수이거나 null이어야 합니다.");
  }

  // 학교 단위로 묶기
  const bySchool = new Map();
  for (const school of schools) {
    const id = String(school?.schoolId ?? "").trim();
    if (!id) throw new TypeError("schoolId가 비어 있는 학교가 있습니다.");
    const existing = bySchool.get(id);
    const responses = Array.isArray(school.responses)
      ? school.responses
      : school.value !== undefined
        ? [school.value]
        : [];
    if (existing) existing.responses.push(...responses);
    else {
      bySchool.set(id, {
        schoolId: id,
        schoolName: school.schoolName ?? null,
        responses: [...responses],
      });
    }
  }

  const valid = []; // 대표값이 정해진 학교
  let computedTieExcludedCount = 0;
  const nonContent = new Set(
    (nonContentValues ?? DEFAULT_NON_CONTENT_VALUES).map(normalizeText),
  );
  for (const school of bySchool.values()) {
    if (multiSelect) {
      const picked = [...new Map(
        school.responses
          .map((r) => String(r ?? "").trim().replace(/\s+/g, " "))
          .filter((r) => r !== "" && !nonContent.has(normalizeText(r)))
          .map((r) => [normalizeText(r), r]),
      ).values()];
      if (picked.length > 0) {
        valid.push({
          schoolId: school.schoolId,
          schoolName: school.schoolName,
          value: picked.join(", "),
          values: picked,
        });
      }
      continue;
    }
    const rep = representativeValue(school.responses, { nonContentValues });
    if (rep.status === "answered") {
      valid.push({ schoolId: school.schoolId, schoolName: school.schoolName, value: rep.value, values: [rep.value] });
    } else if (rep.status === "tie_hold") {
      computedTieExcludedCount += 1;
    }
  }
  const tieExcludedCount =
    tieExcludedOverride === undefined ? computedTieExcludedCount : tieExcludedOverride;

  const validSchoolCount = valid.length;

  // 소표본 비공개: 목록·비율·분모·제외 건수 모두 숨기고 숫자를 넣지 않는다.
  if (validSchoolCount < MIN_VALID_SCHOOLS) {
    return {
      status: "private",
      intent,
      schools: null,
      breakdown: null,
      numerator: null,
      ratio: null,
      percent: null,
      denominator: null,
      tieExcludedCount: null,
      message: "대상 학교가 적어 답변을 공개할 수 없습니다.",
    };
  }

  if (regionTotalSchools !== null && regionTotalSchools < validSchoolCount) {
    throw new RangeError("regionTotalSchools가 유효 응답 학교 수보다 작습니다.");
  }
  const responseRate =
    regionTotalSchools !== null && regionTotalSchools > 0
      ? validSchoolCount / regionTotalSchools
      : null;
  const denominator = { validSchoolCount, regionTotalSchools, responseRate };

  const denominatorText =
    regionTotalSchools !== null
      ? `유효 응답 ${validSchoolCount}개교 / 지역 전체 ${regionTotalSchools}개교` +
        (responseRate !== null ? ` (유효 응답률 ${round1(responseRate * 100)}%)` : "")
      : `유효 응답 ${validSchoolCount}개교`;
  const tieText = tieExcludedCount === null
    ? "동률·상충으로 제외된 학교 수는 승인된 공개 소스에서 제공되지 않아 표시할 수 없습니다. " +
      "표시된 학교는 공개 승인된 대표값이 있는 학교만입니다."
    : `동률로 판단이 보류된 학교 ${tieExcludedCount}개교는 분자와 유효 응답 학교 수에서 제외했습니다.`;

  const matched =
    value === null
      ? valid
      : valid.filter((s) => s.values.some((v) => normalizeText(v) === normalizeText(value)));
  const numerator = matched.length;
  const ratio = numerator / validSchoolCount;

  if (intent === "list") {
    const list = [...matched].sort((a, b) =>
      String(a.schoolName ?? a.schoolId).localeCompare(String(b.schoolName ?? b.schoolId), "ko"),
    );
    return {
      status: "answered",
      intent,
      schools: list,
      breakdown: null,
      numerator,
      ratio,
      percent: round1(ratio * 100),
      denominator,
      tieExcludedCount,
      message:
        `${value === null ? "대표값이 정해진" : `“${value}”인`} 학교는 ${numerator}개교입니다. ` +
        `(${denominatorText}) ${tieText}`,
    };
  }

  // ratio: 값 필터가 있으면 그 값의 비율, 없으면 대표값별 분포
  let breakdown = null;
  if (value === null) {
    const counts = new Map();
    for (const s of valid) {
      for (const v of s.values) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    breakdown = [...counts.entries()]
      .map(([v, count]) => ({
        value: v,
        count,
        ratio: count / validSchoolCount,
        percent: round1((count / validSchoolCount) * 100),
      }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "ko"));
  }

  return {
    status: "answered",
    intent,
    schools: null,
    breakdown,
    numerator: value === null ? null : numerator,
    ratio: value === null ? null : ratio,
    percent: value === null ? null : round1(ratio * 100),
    denominator,
    tieExcludedCount,
    message:
      (value === null
        ? `대표값별 비율을 계산했습니다. (${denominatorText}) `
        : `“${value}”인 학교는 유효 응답 ${validSchoolCount}개교 중 ${numerator}개교` +
          `(${round1(ratio * 100)}%)입니다. (${denominatorText}) `) + tieText,
  };
}

// ---------------------------------------------------------------------------
// 5. 일일 한도 판정 (KST 날짜, 레벨별 기본 한도, 규칙 질의 미차감)
// ---------------------------------------------------------------------------

// KST는 고정 UTC+9 (서머타임 없음). 서버 시계 기준으로 날짜 키를 만든다.
export function kstDateKey(now = new Date()) {
  const t = now instanceof Date ? now.getTime() : new Date(now).getTime();
  if (Number.isNaN(t)) throw new TypeError("now가 유효한 시각이 아닙니다.");
  return new Date(t + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function limitExceededNotice(options = {}) {
  const search = options.searchUrl ?? DEFAULT_LINKS.search;
  const statistics = options.statisticsUrl ?? DEFAULT_LINKS.statistics;
  return {
    message:
      "오늘의 AI 질문 한도를 모두 사용했습니다. 배구지수는 무료 웹으로 운영되어 " +
      "레벨별 일일 질문 수를 제한하고 있습니다. 한도는 자정(한국 시간)에 초기화되며, " +
      "그전에는 학교 검색과 통계에서 바로 확인할 수 있습니다.",
    links: [
      { label: "학교 검색", href: search },
      { label: "통계 보기", href: statistics },
    ],
  };
}

// used: 오늘(KST) 이미 차감된 AI 질문 수. usageDateKey가 오늘과 다르면
// 자정을 넘긴 것으로 보고 사용량을 0으로 초기화해 판정한다.
// source "rule"은 한도와 무관하게 허용하고 차감하지 않는다.
// 실제 카운터 증가는 서버가 원자적으로 수행해야 하며, 이 함수는 판정만 한다.
export function checkDailyLimit(input = {}) {
  const {
    used = 0,
    limit = DEFAULT_DAILY_LIMIT,
    source,
    now = new Date(),
    usageDateKey = null,
    links,
  } = input;
  if (source !== "rule" && source !== "ai") {
    throw new TypeError('source는 "rule" 또는 "ai"여야 합니다.');
  }
  if (!Number.isInteger(limit) || limit < 0) {
    throw new TypeError("limit는 0 이상의 정수여야 합니다.");
  }
  if (!Number.isInteger(used) || used < 0) {
    throw new TypeError("used는 0 이상의 정수여야 합니다.");
  }

  const todayKey = kstDateKey(now);
  const effectiveUsed = usageDateKey !== null && usageDateKey !== todayKey ? 0 : used;
  const remaining = Math.max(limit - effectiveUsed, 0);

  if (source === "rule") {
    return {
      allowed: true,
      charged: false,
      dateKey: todayKey,
      limit,
      used: effectiveUsed,
      remaining,
      notice: null,
    };
  }

  if (effectiveUsed >= limit) {
    return {
      allowed: false,
      charged: false,
      dateKey: todayKey,
      limit,
      used: effectiveUsed,
      remaining: 0,
      notice: limitExceededNotice(links),
    };
  }

  return {
    allowed: true,
    charged: true,
    dateKey: todayKey,
    limit,
    used: effectiveUsed,
    remaining: remaining - 1,
    notice: null,
  };
}

// ---------------------------------------------------------------------------
// 배구지수 자체 안내 FAQ — "배구지수가 뭐예요?"처럼 서비스 자체를 묻는 질문은
// 공개 집계를 조회하지 않고, 기존 안내(FAQ·guide-*) 문구를 요약한 답과
// 원문 링크로 답한다. 답변 문구는 faq.html·guide-*.html의 기존 텍스트에서 뽑았다.
// ---------------------------------------------------------------------------

export const SERVICE_FAQ = Object.freeze([
  Object.freeze({
    id: "about",
    title: "배구지수는 어떤 서비스인가요?",
    url: "guide-start.html",
    urlLabel: "3분 시작하기",
    keywords: ["배구지수란", "배구지수가 뭐", "배구지수 뭐", "배구지수 소개", "공식 평가", "공식 학교평가", "학교평가"],
    answer: "배구지수는 선생님들의 자발적인 설문 응답으로 학교의 교직문화와 근무 환경을 보여 주는 지표예요. 공식 학교평가는 아니고, 표본과 조사 시기, 비교 방법에 따라 해석이 달라질 수 있어요. 숫자로 학교를 줄 세우지 마세요.",
  }),
  Object.freeze({
    id: "start",
    title: "처음인데 어떻게 둘러보나요?",
    url: "guide-start.html",
    urlLabel: "3분 시작하기",
    keywords: ["처음", "사용법", "어떻게 사용", "어떻게 둘러", "시작하", "3분"],
    answer: "회원가입 없이도 지역 카드에서 학교를 찾고, 카드를 열고, 두 곳을 비교하는 데까지 볼 수 있어요. 홈 위쪽 탭에서 지역 → 교육지원청·교육청·대한민국 가운데 하나를 고르고, 학교 카드를 눌러 상세로 들어가 보세요.",
  }),
  Object.freeze({
    id: "percentile",
    title: "백분위는 무엇을 뜻하나요?",
    url: "faq.html",
    urlLabel: "자주 묻는 질문",
    keywords: ["백분위", "퍼센타일", "지수 읽", "배구지수 읽"],
    answer: "그해 조사에서 학교 응답을 집계한 값이 비교 대상 학교들 사이에서 어디쯤인지 보여 주는 값이에요. 만점이 아니라 그해 비교한 학교들이 분모이고, 점수나 등급이 아니에요. 2025년의 높은 백분위는 교사 부담이 상대적으로 크다는 뜻이고 2026년은 반대 방향인 수직성 백분위라, 연도를 확인하지 않으면 뜻이 뒤집힐 수 있어요.",
  }),
  Object.freeze({
    id: "junior-teacher-ratio",
    title: "2급 정교사 비율은 무슨 뜻인가요?",
    url: "guide-junior-teacher.html",
    urlLabel: "지표 읽기",
    keywords: ["2급정교사", "2급 정교사"],
    answer: "2026년 학교알리미 공시 기준으로 2급 정교사 인원을 초등 정교사 수로 나눈 비율이에요. 비율이 높으면 신규·저경력 선생님이 많을 가능성이 크지만 실제 경력을 측정한 값은 아니에요. 배구지수는 이 값을 기피학교 분류나 전보 선호의 측정값으로 쓰지 않아요.",
  }),
  Object.freeze({
    id: "locked-data",
    title: "자료가 안 보이거나 잠겨 있는 이유는요?",
    url: "faq.html",
    urlLabel: "자주 묻는 질문",
    keywords: ["잠겨", "잠금", "자료 없음", "안 보여", "안보여", "미공개", "검수 중"],
    answer: "자료가 보이지 않는 이유는 서로 달라요. 조사에 참여하지 않았거나, 지표를 계산할 수 없거나, 공개가 승인되지 않았을 때 수치가 표시되지 않아요. '자료 없음·검수 중·미공개'는 서로 다른 상태이고 0점이나 부정적 평가가 아니에요. 🔒 잠금은 열람 레벨을 뜻하지, 자료가 없다는 뜻이 아니에요.",
  }),
  Object.freeze({
    id: "history",
    title: "예전 연도 자료는 어디서 보나요?",
    url: "guide-school-card.html",
    urlLabel: "학교 카드 읽기",
    keywords: ["역대자료", "이전 연도", "예전 자료", "과거 자료"],
    answer: "학교 상세 하단의 역대자료를 누르고 원하는 연도를 펼치면 돼요. 여러 해를 함께 볼 수 있고 Lv.1부터 열려요. 해마다 문항과 산식, 비교집단이 달라 숫자 차이만으로 학교가 좋아졌거나 나빠졌다고 말할 수 없어요.",
  }),
  Object.freeze({
    id: "compare-ai",
    title: "학교 비교와 AI 상담은 어떻게 쓰나요?",
    url: "ai-guide.html",
    urlLabel: "AI 활용 안내",
    keywords: ["학교 비교", "AI 상담", "AI상담", "AI 활용", "비교하"],
    answer: "비교에서 지표와 연도를 골라 지역 평균을 확인하고, 학교와 연도를 최대 5쌍까지 나란히 놓을 수 있어요. Lv.2에서는 AI 상담에서 질문과 학교정보를 복사해 쓰던 AI에 그대로 붙여넣으면 돼요. 붙여넣기 전에 참여코드가 섞이지 않았는지 확인하세요.",
  }),
  Object.freeze({
    id: "member-pass",
    title: "회원증과 참여코드는 무엇인가요?",
    url: "guide-levels.html",
    urlLabel: "레벨 안내",
    keywords: ["회원증", "참여코드"],
    answer: "챌린지에서 참여코드 생성을 누르면 Lv.0 회원증과 개인 참여코드가 발급돼요. 회원증은 PNG로 저장할 수 있고, 참여코드는 내 열람 범위를 여는 열쇠라 본인만 보관해야 해요. 공개 인증샷이나 게시글에 넣지 마세요.",
  }),
  Object.freeze({
    id: "levels",
    title: "레벨은 어떻게 올리나요?",
    url: "guide-levels.html",
    urlLabel: "레벨 안내",
    keywords: ["레벨", "lv.", "lv0", "lv1", "lv2", "등급 올리", "레벨 올리", "레벨 올려"],
    answer: "Lv.0은 누구나예요. 2026 조사에 참여해 참여코드로 인증하면 Lv.1, 전용 조사 링크로 동료 한 명이 실제로 참여하면 Lv.2가 돼요. '한 명'은 링크를 보낸 횟수가 아니라 참여가 확인된 동료를 뜻하고, Lv.3은 개발 예정이에요.",
  }),
  Object.freeze({
    id: "subscribe",
    title: "학교 구독은 어떻게 하나요?",
    url: "guide-levels.html",
    urlLabel: "레벨 안내",
    keywords: ["구독"],
    answer: "Lv.1 이상 개인 참여코드로 로그인한 뒤 학교 카드나 상세에서 + 구독을 누르면 최대 100개 학교까지 모을 수 있어요. 공통비밀번호나 Lv.0 코드로는 구독할 수 없어요.",
  }),
  Object.freeze({
    id: "honor",
    title: "훈장은 어떻게 받나요?",
    url: "guide-honor.html",
    urlLabel: "훈장 안내",
    keywords: ["훈장", "메달", "명예의 전당"],
    answer: "역대참여율훈장은 참여 연도 수로 정해져요. 1개년 상장, 2개년 동메달, 3개년 은메달, 4개년 금메달이고 참여 0개년은 새싹이에요. 첫참여훈장과 게임기록훈장도 있고, 훈장은 학교를 평가하는 등급이 아니라 참여와 기록의 표시예요.",
  }),
  Object.freeze({
    id: "certificate-shot",
    title: "이름 가린 인증샷은 어떻게 만드나요?",
    url: "guide-honor.html",
    urlLabel: "훈장 안내",
    keywords: ["인증샷", "모자이크"],
    answer: "명예의 전당에서 학교를 고르면 📷 인증샷 버튼이 있어요. 누르면 학교명이 자동으로 모자이크 처리된 이미지가 만들어지고 PNG로 저장하거나 공유할 수 있어요. 공유하기 전에 회원증과 참여코드가 이미지에 섞이지 않았는지도 확인하세요.",
  }),
  Object.freeze({
    id: "school-mbti",
    title: "학교 MBTI는 어디서 보나요?",
    url: "guide-mbti.html",
    urlLabel: "학교 MBTI 안내",
    keywords: ["mbti", "학교 유형", "학교유형"],
    answer: "메뉴의 학교 MBTI에서 16유형을 볼 수 있어요. 유형마다 네 가지 축 설명과 '나와 잘 맞을까?' 참고 추천이 있고, 우리 학교 유형과 2026 통계는 Lv.2에서 열려요. 개인 MBTI와 같은 검사가 아니고 어느 유형에도 우열은 없어요.",
  }),
  Object.freeze({
    id: "teacher-volleyball",
    title: "선생님배구는 어떻게 하나요?",
    url: "guide-game.html",
    urlLabel: "게임 안내",
    keywords: ["선생님배구", "사람과 대결", "컴퓨터와 대결", "배구 게임"],
    answer: "플레이 → 선생님배구 1.0에서 학교를 고르면 컴퓨터와 대결, 사람과 대결(전국 선생님 랜덤 매칭) 중에 고를 수 있어요. 25점을 먼저 내면 이기고 승자는 포인트를 2배로 받아요. 게임 결과는 학교 조사 결과와 따로 쌓여요.",
  }),
  Object.freeze({
    id: "survey-qr",
    title: "조사 QR코드는 어떻게 쓰나요?",
    url: "faq.html",
    urlLabel: "자주 묻는 질문",
    keywords: ["qr", "큐알", "조사 참여", "설문 참여", "참여 방법"],
    answer: "학교 상세의 공유 또는 더보기 → 조사 QR코드를 누르면 QR 이미지가 나와요. 조사 기간에 QR을 누르거나 카메라로 스캔하면 설문이 열려요. 참여 전에 지역·교육지원청·학교명이 맞는지 확인해 주세요.",
  }),
  Object.freeze({
    id: "game-point",
    title: "게임포인트가 배구지수에 영향을 주나요?",
    url: "faq.html",
    urlLabel: "자주 묻는 질문",
    keywords: ["게임포인트", "트로피"],
    answer: "아니요. 게임포인트는 학교별 게임 기록을 모은 수치이고 배구지수는 교직문화 조사 응답으로 계산해요. 게임포인트와 트로피는 배구지수에 영향을 주지 않아요.",
  }),
]);

function compactForMatch(value) {
  return normalizeText(value).replace(/\s+/g, "");
}

// 서비스 자체 질문이면 FAQ 항목 하나를 돌려준다. 아니면 ok:false.
export function matchServiceFaq(text, options = {}) {
  const faq = Array.isArray(options.faq) && options.faq.length ? options.faq : SERVICE_FAQ;
  const q = compactForMatch(text);
  if (!q) return { ok: false };
  let best = null;
  let bestScore = 0;
  for (const item of faq) {
    const seen = new Set();
    let score = 0;
    for (const keyword of item.keywords ?? []) {
      const k = compactForMatch(keyword);
      if (k.length < 2 || seen.has(k)) continue;
      seen.add(k);
      if (q.includes(k)) score += k.length;
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  if (!best) return { ok: false };
  return { ok: true, item: best, score: bestScore };
}

// ---------------------------------------------------------------------------
// 6. 레벨별 차등 공개 — AI 수준 개방과 응답 투영(projection)
// ---------------------------------------------------------------------------
//
// 정책 출처: docs/school-qa-v1.md (docs/school-qa-level-policy-proposal.md 개정)
//   - 레벨은 회원 계정이 아니라 참여코드 세션 기준(Lv.0·Lv.1·Lv.2)이고,
//     관리자는 레벨 2로 본다. 클라이언트가 주장하는 레벨은 받지 않는다.
//   - AI 수준(ai_level)은 basic·smart·deep 모두 전 레벨에 열려 있다(레벨 게이트
//     없음). 잠그는 대신 사용자 레벨별 일일 한도(DEFAULT_DAILY_LIMITS)로 차등한다.
//   - 데이터 공개 범위는 레벨로 나눈다. Lv.0은 시도 단위 집계만 보고, 학교 목록·
//     학교명·시군구 단위 결과·개별 학교 조사값(school_item)은 레벨이 필요하며,
//     이 투영 단계에서만 잠금/제거한다. SQL에 레벨을 넘기지 않는다(우회 경로 방지).
//   - 소표본 비공개(유효 응답 3개교 미만)는 레벨과 무관하게 항상 유지한다.
//     관리자도 예외가 아니다. 투영은 정보를 더하지 않는다.

export const MAX_LEVEL = 2;
export const AI_LEVELS = Object.freeze(["basic", "smart", "deep"]);

// 서버가 확인한 숫자 레벨만 받는다. 범위 밖 값·숫자가 아닌 값은 Lv.0으로 본다(fail-closed).
export function normalizeLevel(level) {
  if (typeof level !== "number" || !Number.isInteger(level) || level < 0 || level > MAX_LEVEL) return 0;
  return level;
}

// ai_level을 보내지 않은 호출자는 Lv.1 이상이면 smart, Lv.0이면 basic으로 본다.
export function defaultAiLevelForLevel(level) {
  return normalizeLevel(level) >= 1 ? "smart" : "basic";
}

// 요청의 ai_level을 검증한다. basic·smart·deep 모두 전 레벨에 열려 있어 레벨로
// 거절하지 않는다(레벨 게이트 없음). 허용 밖 값만 invalid_ai_level이다.
export function resolveAiLevel(requested, level) {
  const verified = normalizeLevel(level);
  const aiLevel = requested === null || requested === undefined || requested === ""
    ? defaultAiLevelForLevel(verified)
    : requested;
  if (typeof aiLevel !== "string" || !AI_LEVELS.includes(aiLevel)) {
    return {
      ok: false,
      reason: "invalid_ai_level",
      message: "AI 수준은 basic·smart·deep 중 하나여야 합니다.",
    };
  }
  return { ok: true, ai_level: aiLevel, user_level: verified };
}

// 레벨이 낮은 호출자에게는 문항 카탈로그에서 레벨이 필요한 문항을 숨긴다.
// item.minLevel이 없으면 0(누구나 볼 수 있는 기본 문항)이다. 승인된 확장 상세
// 문항은 2로 표시하며, 문항별 승인 상태가 레벨보다 먼저다.
export function catalogForLevel(catalog, level) {
  const verified = normalizeLevel(level);
  return (catalog ?? []).filter((item) => (Number(item?.minLevel) || 0) <= verified);
}

// 응답 투영 — aggregateSchools 결과에서 확인된 레벨이 볼 수 있는 요소만 남긴다.
// options: { level, requestedSigungu?, demotedFromSigungu? }
//   시군구→시도 강등 재집계는 호출자(Edge)가 sigungu 없이 미리 다시 조회해 둔다.
//   투영은 어느 레벨에서도 소표본 비공개를 풀지 않고, 필드를 더하지도 않는다.
export function projectAggregateForLevel(aggregate, options = {}) {
  if (!aggregate || typeof aggregate !== "object") {
    throw new TypeError("aggregate는 객체여야 합니다.");
  }
  const level = normalizeLevel(options.level);
  const requestedSigungu = typeof options.requestedSigungu === "string" && options.requestedSigungu.trim()
    ? options.requestedSigungu.trim()
    : null;
  const demotedFromSigungu = options.demotedFromSigungu === true && requestedSigungu !== null;

  // 소표본 비공개는 레벨과 무관하게 항상 유지한다. 어떤 레벨도 숫자를 복원하지 않는다.
  if (aggregate.status === "private") {
    const kept = { ...aggregate, level };
    if (demotedFromSigungu) {
      kept.sigungu_demoted = true;
      kept.requested_sigungu = requestedSigungu;
      kept.required_level = 1;
      kept.level_message = `시군구(${requestedSigungu}) 단위 결과는 Lv.1 이상에서 볼 수 있어, 시도 전체 기준으로 안내했습니다.`;
    }
    return kept;
  }

  // Lv.1 이상: 시군구·학교 목록·학교별 대표값을 그대로 쓴다(확장 문항은 문항 단계에서 막힌다).
  if (level >= 1) return { ...aggregate, level };

  // Lv.0: 시도 단위 집계만. 학교 목록·학교명·학교별 대표값은 내보내지 않는다.
  const out = { ...aggregate, level, schools: null };
  const notes = [];
  if (demotedFromSigungu) {
    out.sigungu_demoted = true;
    out.requested_sigungu = requestedSigungu;
    out.required_level = 1;
    notes.push(`시군구(${requestedSigungu}) 단위 결과는 Lv.1 이상에서 볼 수 있어, 시도 전체 기준으로 안내합니다.`);
  }
  if (aggregate.intent === "list") {
    // 학교 목록 요소만 잠금 안내로 바꾼다. 시도 전체의 개수·비율 집계는 그대로 둔다.
    out.status = "level_locked";
    out.level_locked = "school_list";
    out.required_level = 1;
    notes.push("학교 목록과 학교별 대표값은 Lv.1 이상 회원만 볼 수 있습니다.");
  }
  if (notes.length > 0) {
    out.level_message = notes.join(" ");
    out.message = `${aggregate.message ?? ""} ${out.level_message}`.trim();
  }
  return out;
}
