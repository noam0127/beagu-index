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

// <BEGIN FULL_QUESTION_CATALOG>
// 2023~2026 전체 조사문항 통합 카탈로그 — scripts/build-school-qa-catalog.mjs가
// data/school-qa-question-catalog-v2.json 원본에서 생성했다(직접 고치지 말 것).
// yearIds[연도]의 publicationStatus가 "approved_public"인 문항만 공개 승인 집계가 있다.
export const FULL_QUESTION_CATALOG = Object.freeze([{"key":"staff_sports_activity","label":"교직원 배구 활동(빈도)","keywords":["배구","배구 활동","배구를 하는가","교직원 배구","배구 많이","체육활동 빈도","스포츠활동 빈도","배구 해","교직원 배구 활동","배구 많이 해?"],"values":[{"value":"1점: 안하는 게 당연하다","keywords":["안하는 게 당연하다"],"years":[2023]},{"value":"2점: 안한다","keywords":["안한다"],"years":[2023]},{"value":"3점: 적게 한다","keywords":["적게 한다"],"years":[2023]},{"value":"4점: 보통","keywords":["보통"],"years":[2023]},{"value":"5점: 많이 한다","keywords":["많이 한다"],"years":[2023]},{"value":"6점: 하는 게 당연하다","keywords":["하는 게 당연하다"],"years":[2023]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023],"yearIds":{"2023":{"id":"Q01","label":"교직원 배구 활동","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"]},"2024":null,"2025":null,"2026":null}},{"key":"vacation_work","label":"방학 중 근무","keywords":["방학 중 근무","방학중 근무","방학 중 출근","방학에도 출근","방학 출근","방학 근무","방학 때 근무","방학때 출근","방학중근무","방학 중 담임교사 근무","방학에도 출근해?","방학 중에도 출근해야 해?"],"values":[{"value":"1점: 안하는 게 당연하다","keywords":["안하는 게 당연하다"],"years":[2023]},{"value":"2점: 안한다","keywords":["안한다"],"years":[2023]},{"value":"3점: 적게 한다","keywords":["적게 한다"],"years":[2023]},{"value":"4점: 보통","keywords":["보통"],"years":[2023]},{"value":"5점: 많이 한다","keywords":["많이 한다"],"years":[2023]},{"value":"6점: 하는 게 당연하다","keywords":["하는 게 당연하다"],"years":[2023]},{"value":"① 안 한다","keywords":["안 한다"],"years":[2025]},{"value":"② 나는 안 하지만 누군가 한다(자율)","keywords":["나는 안 하지만 누군가 한다(자율)"],"years":[2025]},{"value":"③ 자율적으로 하루 정도 근무한다.","keywords":["자율적으로 하루 정도 근무한다."],"years":[2025]},{"value":"④ 구성원들이 자율적으로 방학 근무조를 꾸려 근무한다","keywords":["구성원들이 자율적으로 방학 근무조를 꾸려 근무한다"],"years":[2025]},{"value":"⑤ 몇몇 교사 혹은 관리자들의 주도에 의해 근무조가 결정된다.","keywords":["몇몇 교사 혹은 관리자들의 주도에 의해 근무조가 결정된다."],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2025],"yearIds":{"2023":{"id":"Q02","label":"방학 중 담임교사 근무","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"]},"2024":null,"2025":{"id":"Q05","label":"방학 중 근무","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 안 한다","② 나는 안 하지만 누군가 한다(자율)","③ 자율적으로 하루 정도 근무한다.","④ 구성원들이 자율적으로 방학 근무조를 꾸려 근무한다","⑤ 몇몇 교사 혹은 관리자들의 주도에 의해 근무조가 결정된다."]},"2026":null}},{"key":"leave_verbal_report","label":"조퇴 구두보고","keywords":["조퇴 구두보고","조퇴구두보고","조퇴 구두 보고","구두보고","구두 보고","조퇴할 때 말","조퇴할때 말","조퇴 말하고","조퇴할 때 교감","조퇴할 때 관리자","조퇴할때 관리자","조퇴 보고","조퇴보고","조퇴 허락","조퇴할 때 허락","교감한테 조퇴","말하고 가야","말해야 돼","나이스에 조퇴","나이스 조퇴","조퇴만 올리","나이스만 올리","조퇴할 때 말하고 가야 해?","조퇴할 때 교감에게 보고","조퇴할 때 말해야 해?","나이스에 조퇴만 올리고 가도 돼?","조퇴할 때 교감한테 말해야 해?","조퇴할 때 말해야 돼?","조퇴구두보거","구두보고 하는 학교"],"values":[{"value":"⑤ 구두보고 없이 조퇴할 수 없다(강요)","keywords":["구두보고 없이","구두보고없이","구두보고 없이 조퇴할 수 없다(강요)"]},{"value":"1점: 안하는 게 당연하다","keywords":["안하는 게 당연하다"],"years":[2023]},{"value":"2점: 안한다","keywords":["안한다"],"years":[2023]},{"value":"3점: 적게 한다","keywords":["적게 한다"],"years":[2023]},{"value":"4점: 보통","keywords":["보통"],"years":[2023]},{"value":"5점: 많이 한다","keywords":["많이 한다"],"years":[2023]},{"value":"6점: 하는 게 당연하다","keywords":["하는 게 당연하다"],"years":[2023]},{"value":"1점: 안한다","keywords":["안한다"],"years":[2024]},{"value":"2점: 적게 한다(자율)","keywords":["적게 한다(자율)"],"years":[2024]},{"value":"3점: 한다(자율)","keywords":["한다(자율)"],"years":[2024]},{"value":"4점: 한다(강요)","keywords":["한다(강요)"],"years":[2024]},{"value":"5점: 많이 한다(강요)","keywords":["많이 한다(강요)"],"years":[2024]},{"value":"6점: 관리자에게 나의 모든 걸 보고해야한다","keywords":["관리자에게 나의 모든 걸 보고해야한다"],"years":[2024]},{"value":"① 그런 일이 존재한다는 게 믿을 수 없다","keywords":["그런 일이 존재한다는 게 믿을 수 없다"],"years":[2025]},{"value":"② 나는 하지 않는데 가끔 누가 한다(자율)","keywords":["나는 하지 않는데 가끔 누가 한다(자율)"],"years":[2025]},{"value":"③ 모두 하는 편이다(자율)","keywords":["모두 하는 편이다(자율)"],"years":[2025]},{"value":"④ 안 하면 누가 하라고 시킨다(강요)","keywords":["안 하면 누가 하라고 시킨다(강요)"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2024,2025],"yearIds":{"2023":{"id":"Q03","label":"조퇴 시 관리자 구두보고","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"]},"2024":{"id":"Q02","label":"조퇴 시 구두보고","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안한다","2점: 적게 한다(자율)","3점: 한다(자율)","4점: 한다(강요)","5점: 많이 한다(강요)","6점: 관리자에게 나의 모든 걸 보고해야한다"]},"2025":{"id":"Q01","label":"조퇴 구두보고 강제 여부","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 그런 일이 존재한다는 게 믿을 수 없다","② 나는 하지 않는데 가끔 누가 한다(자율)","③ 모두 하는 편이다(자율)","④ 안 하면 누가 하라고 시킨다(강요)","⑤ 구두보고 없이 조퇴할 수 없다(강요)"]},"2026":null}},{"key":"social_club","label":"친목회","keywords":["친목회","친목 모임","친목회 있","친목회 운영","친목회 참여","친목회 하는"],"values":[{"value":"있다","keywords":["있는 학교","친목회가 있는","있다"]},{"value":"없다","keywords":["없는 학교","친목회가 없는","친목회 없는","없다"]},{"value":"1점: 안하는 게 당연하다","keywords":["안하는 게 당연하다"],"years":[2023]},{"value":"2점: 안한다","keywords":["안한다"],"years":[2023]},{"value":"3점: 적게 한다","keywords":["적게 한다"],"years":[2023]},{"value":"4점: 보통","keywords":["보통"],"years":[2023]},{"value":"5점: 많이 한다","keywords":["많이 한다"],"years":[2023]},{"value":"6점: 하는 게 당연하다","keywords":["하는 게 당연하다"],"years":[2023]},{"value":"1점: 안한다","keywords":["안한다"],"years":[2024]},{"value":"2점: 적게 한다(자율)","keywords":["적게 한다(자율)"],"years":[2024]},{"value":"3점: 한다(자율)","keywords":["한다(자율)"],"years":[2024]},{"value":"4점: 한다(강요)","keywords":["한다(강요)"],"years":[2024]},{"value":"5점: 많이 한다(강요)","keywords":["많이 한다(강요)"],"years":[2024]},{"value":"6점: 1박2일 여행도 안가는데 친목회라고 할 수 있나?","keywords":["1박2일 여행도 안가는데 친목회라고 할 수 있나?"],"years":[2024]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2024,2025],"yearIds":{"2023":{"id":"Q04","label":"친목회 운영","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"]},"2024":{"id":"Q04","label":"친목회 참여","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안한다","2점: 적게 한다(자율)","3점: 한다(자율)","4점: 한다(강요)","5점: 많이 한다(강요)","6점: 1박2일 여행도 안가는데 친목회라고 할 수 있나?"]},"2025":{"id":"Q44","label":"친목회","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"snack_budget","label":"교원 다과비·간식비","keywords":["다과비","간식비","다과","간식 예산","다과비 예산","간식비 부담","다과비 간식비 교사 부담","간식비를 교사가 내는가","교원 다과비 예산"],"values":[{"value":"1점: 안내는 게 당연하다","keywords":["안내는 게 당연하다"],"years":[2023]},{"value":"2점: 안낸다","keywords":["안낸다"],"years":[2023]},{"value":"3점: 적게 낸다","keywords":["적게 낸다"],"years":[2023]},{"value":"4점: 보통","keywords":["보통"],"years":[2023]},{"value":"5점: 많이 낸다","keywords":["많이 낸다"],"years":[2023]},{"value":"6점: 내는 게 당연하다","keywords":["내는 게 당연하다"],"years":[2023]},{"value":"1점: 제공되고 교직원들의 만족도가 높다","keywords":["제공되고 교직원들의 만족도가 높다"],"years":[2024]},{"value":"2점: 제공된다","keywords":["제공된다"],"years":[2024]},{"value":"3점: 제공되는 것 같은데 나는 먹어본 적 없다","keywords":["제공되는 것 같은데 나는 먹어본 적 없다"],"years":[2024]},{"value":"4점: 그런 거 없다","keywords":["그런 거 없다"],"years":[2024]},{"value":"5점: 내 돈으로 내가 산다(자율)","keywords":["내 돈으로 내가 산다(자율)"],"years":[2024]},{"value":"6점: 제공되기는 커녕 내 돈을 강제 징수한다","keywords":["제공되기는 커녕 내 돈을 강제 징수한다"],"years":[2024]},{"value":"① 충분한 예산으로 호화로운 간식이 제공된다","keywords":["충분한 예산으로 호화로운 간식이 제공된다"],"years":[2025]},{"value":"② 예산이 책정·집행된다","keywords":["예산이 책정·집행된다"],"years":[2025]},{"value":"③ 책정되어 있으나 나는 집행된 간식을 본 적 없다","keywords":["책정되어 있으나 나는 집행된 간식을 본 적 없다"],"years":[2025]},{"value":"④ 예산 자체가 없고 교사 돈으로 충당한다(자율)","keywords":["예산 자체가 없고 교사 돈으로 충당한다(자율)"],"years":[2025]},{"value":"⑤ 다과비를 강제적으로 부담한다(강제)","keywords":["다과비를 강제적으로 부담한다(강제)"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2024,2025],"yearIds":{"2023":{"id":"Q05","label":"다과·간식비 교사 부담","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안내는 게 당연하다","2점: 안낸다","3점: 적게 낸다","4점: 보통","5점: 많이 낸다","6점: 내는 게 당연하다"]},"2024":{"id":"Q05","label":"교원 다과비 예산","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 제공되고 교직원들의 만족도가 높다","2점: 제공된다","3점: 제공되는 것 같은데 나는 먹어본 적 없다","4점: 그런 거 없다","5점: 내 돈으로 내가 산다(자율)","6점: 제공되기는 커녕 내 돈을 강제 징수한다"]},"2025":{"id":"Q18","label":"교원 다과비 예산·부담","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 충분한 예산으로 호화로운 간식이 제공된다","② 예산이 책정·집행된다","③ 책정되어 있으나 나는 집행된 간식을 본 적 없다","④ 예산 자체가 없고 교사 돈으로 충당한다(자율)","⑤ 다과비를 강제적으로 부담한다(강제)"]},"2026":null}},{"key":"informal_duty_by_gender_age","label":"성별·나이별 비공식 업무","keywords":["비공식 업무","비공식업무","성별 나이 비공식","성별·나이","특정 성별","특정 나이","비공식 업무가 있는"],"values":[{"value":"1점: 안하는 게 당연하다","keywords":["안하는 게 당연하다"],"years":[2023]},{"value":"2점: 안한다","keywords":["안한다"],"years":[2023]},{"value":"3점: 적게 한다","keywords":["적게 한다"],"years":[2023]},{"value":"4점: 보통","keywords":["보통"],"years":[2023]},{"value":"5점: 많이 한다","keywords":["많이 한다"],"years":[2023]},{"value":"6점: 하는 게 당연하다","keywords":["하는 게 당연하다"],"years":[2023]},{"value":"1점: 없다","keywords":["없다"],"years":[2024]},{"value":"2점: 있는데 자율적이다","keywords":["있는데 자율적이다"],"years":[2024]},{"value":"3점: 안하면 눈치를 준다","keywords":["안하면 눈치를 준다"],"years":[2024]},{"value":"4점: 안하면 욕먹는다","keywords":["안하면 욕먹는다"],"years":[2024]},{"value":"5점: 관리자가 지시한다","keywords":["관리자가 지시한다"],"years":[2024]},{"value":"6점: 너무나도 당연해서 문제라고 생각한 적이 없다.","keywords":["너무나도 당연해서 문제라고 생각한 적이 없다."],"years":[2024]},{"value":"① 없다","keywords":["없다"],"years":[2025]},{"value":"② 있는데 자율적이다","keywords":["있는데 자율적이다"],"years":[2025]},{"value":"③ 안 하면 눈치 준다","keywords":["안 하면 눈치 준다"],"years":[2025]},{"value":"④ 안 하면 욕먹는다","keywords":["안 하면 욕먹는다"],"years":[2025]},{"value":"⑤ 너무 당연해서 문제라 생각하지 않는다","keywords":["너무 당연해서 문제라 생각하지 않는다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2024,2025,2026],"yearIds":{"2023":{"id":"Q06","label":"성별·나이별 비공식업무","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"]},"2024":{"id":"Q06","label":"성별·나이별 비공식 업무","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 없다","2점: 있는데 자율적이다","3점: 안하면 눈치를 준다","4점: 안하면 욕먹는다","5점: 관리자가 지시한다","6점: 너무나도 당연해서 문제라고 생각한 적이 없다."]},"2025":{"id":"Q24","label":"성별·나이에 따른 비공식 업무","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 없다","② 있는데 자율적이다","③ 안 하면 눈치 준다","④ 안 하면 욕먹는다","⑤ 너무 당연해서 문제라 생각하지 않는다"]},"2026":{"id":"Q13","label":"성별·나이별 비공식 업무","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["그런 일이 없다","요청은 있지만 자유롭게 거절할 수 있다","거절하면 눈치나 부담을 준다","사실상 거절하기 어렵다","판단하기 어렵다","기타"]}}},{"key":"school_events","label":"학교행사","keywords":["학교행사","학교 행사","과도한 행사","행사가 있는가","행사 많은","학교 행사 종류","행사 목록"],"values":[{"value":"1점: 안하는 게 당연하다","keywords":["안하는 게 당연하다"],"years":[2023]},{"value":"2점: 안한다","keywords":["안한다"],"years":[2023]},{"value":"3점: 적게 한다","keywords":["적게 한다"],"years":[2023]},{"value":"4점: 보통이다","keywords":["보통이다"],"years":[2023]},{"value":"5점: 많이 한다","keywords":["많이 한다"],"years":[2023]},{"value":"6점: 하는 게 당연하다","keywords":["하는 게 당연하다"],"years":[2023]},{"value":"1점: 안한다","keywords":["안한다"],"years":[2024]},{"value":"2점: 1년에 1~2개 정도 한다","keywords":["1년에 1~2개 정도 한다"],"years":[2024]},{"value":"3점: 3~4개 정도 한다","keywords":["3~4개 정도 한다"],"years":[2024]},{"value":"4점: 5~6개 정도 한다","keywords":["5~6개 정도 한다"],"years":[2024]},{"value":"5점: 7개 이상 한다","keywords":["7개 이상 한다"],"years":[2024]},{"value":"6점: 내가 교사인지 이벤트업체직원인지 헷갈린다","keywords":["내가 교사인지 이벤트업체직원인지 헷갈린다"],"years":[2024]},{"value":"교장선생님 훈화말씀이 있는 전교생 아침조회(교실방송)","keywords":["교장선생님 훈화말씀이 있는 전교생 아침조회(교실방송)"],"years":[2025]},{"value":"교장선생님 훈화말씀이 있는 전교생 아침조회(운동장 또는 강당/체육관)","keywords":["교장선생님 훈화말씀이 있는 전교생 아침조회(운동장 또는 강당/체육관)"],"years":[2025]},{"value":"그 밖의 학부모 초청 행사","keywords":["그 밖의 학부모 초청 행사"],"years":[2025]},{"value":"바자회","keywords":["바자회"],"years":[2025]},{"value":"수련회","keywords":["수련회"],"years":[2025]},{"value":"수학여행","keywords":["수학여행"],"years":[2025]},{"value":"안함","keywords":["안함"],"years":[2025]},{"value":"운동회","keywords":["운동회"],"years":[2025]},{"value":"축제","keywords":["축제"],"years":[2025]},{"value":"학부모 공개수업","keywords":["학부모 공개수업"],"years":[2025]},{"value":"학생회선거","keywords":["학생회선거"],"years":[2025]},{"value":"학예회","keywords":["학예회"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2024,2025],"yearIds":{"2023":{"id":"Q07","label":"학교행사","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통이다","5점: 많이 한다","6점: 하는 게 당연하다"]},"2024":{"id":"Q07","label":"학교행사","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안한다","2점: 1년에 1~2개 정도 한다","3점: 3~4개 정도 한다","4점: 5~6개 정도 한다","5점: 7개 이상 한다","6점: 내가 교사인지 이벤트업체직원인지 헷갈린다"]},"2025":{"id":"Q04","label":"학교행사(복수선택)","publicationStatus":"approved_public","source":"beagu_school_checkbox_choices_v1","aggregation":"multi_selection","dataType":"multi","options":["교장선생님 훈화말씀이 있는 전교생 아침조회(교실방송)","교장선생님 훈화말씀이 있는 전교생 아침조회(운동장 또는 강당/체육관)","그 밖의 학부모 초청 행사","바자회","수련회","수학여행","안함","운동회","축제","학부모 공개수업","학생회선거","학예회"]},"2026":null}},{"key":"teacher_admin_duties","label":"교사 담당 행정업무","keywords":["행정업무","행정 업무","과도한 업무","담임 업무","교사가 하고 있는 행정","교사 행정","업무 목록","행정업무 목록","CCTV","CCTV관리","CCTV 관리","예산 품의","교사 행정업무"],"values":[{"value":"1점: 안하는 게 당연하다","keywords":["안하는 게 당연하다"],"years":[2023]},{"value":"2점: 안한다","keywords":["안한다"],"years":[2023]},{"value":"3점: 적게 한다","keywords":["적게 한다"],"years":[2023]},{"value":"4점: 보통","keywords":["보통"],"years":[2023]},{"value":"5점: 많이 한다","keywords":["많이 한다"],"years":[2023]},{"value":"6점: 하는 게 당연하다","keywords":["하는 게 당연하다"],"years":[2023]},{"value":"1점: 안한다","keywords":["안한다"],"years":[2024]},{"value":"2점: 조금 한다","keywords":["조금 한다"],"years":[2024]},{"value":"3점: 많이 한다","keywords":["많이 한다"],"years":[2024]},{"value":"4점: 이러한 일들로 인해 수업에 지장이 간 적이 있다","keywords":["이러한 일들로 인해 수업에 지장이 간 적이 있다"],"years":[2024]},{"value":"5점: 이러한 일들로 수업을 못한 적이 있다","keywords":["이러한 일들로 수업을 못한 적이 있다"],"years":[2024]},{"value":"6점: 교사를 포함한 교직원 모두 교사가 당연히 해야하는 것이라 생각한다","keywords":["교사를 포함한 교직원 모두 교사가 당연히 해야하는 것이라 생각한다"],"years":[2024]},{"value":"강사 채용 및 강사 급여 관리","keywords":["강사 채용 및 강사 급여 관리"],"years":[2025]},{"value":"교과서 구입","keywords":["교과서 구입"],"years":[2025]},{"value":"기초생활수급자 통신비 지원","keywords":["기초생활수급자 통신비 지원"],"years":[2025]},{"value":"물품 구입(컴퓨터 부속품, 프린터 토너 등)","keywords":["물품 구입(컴퓨터 부속품, 프린터 토너 등)"],"years":[2025]},{"value":"민방위훈련","keywords":["민방위훈련"],"years":[2025]},{"value":"방과후 자유수강권 관리","keywords":["방과후 자유수강권 관리"],"years":[2025]},{"value":"안함","keywords":["안함"],"years":[2025]},{"value":"업무 메신저 및 학교 홈페이지 관리","keywords":["업무 메신저 및 학교 홈페이지 관리"],"years":[2025]},{"value":"예산 품의","keywords":["예산 품의"],"years":[2025]},{"value":"유무선네트워크 및 전산실 관리","keywords":["유무선네트워크 및 전산실 관리"],"years":[2025]},{"value":"잘 모름","keywords":["잘 모름"],"years":[2025]},{"value":"잘모름","keywords":["잘모름"],"years":[2025]},{"value":"정보공시","keywords":["정보공시"],"years":[2025]},{"value":"정보기기(태블릿, PC, TV) 관리(불용처리 포함)","keywords":["정보기기(태블릿, PC, TV) 관리(불용처리 포함)"],"years":[2025]},{"value":"평생교육","keywords":["평생교육"],"years":[2025]},{"value":"하드디스크 파기 작업","keywords":["하드디스크 파기 작업"],"years":[2025]},{"value":"학운위 운영","keywords":["학운위 운영"],"years":[2025]},{"value":"CCTV 관리","keywords":["CCTV 관리"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2024,2025,2026],"yearIds":{"2023":{"id":"Q08","label":"CCTV·예산 품의 등 업무","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안하는 게 당연하다","2점: 안한다","3점: 적게 한다","4점: 보통","5점: 많이 한다","6점: 하는 게 당연하다"]},"2024":{"id":"Q08","label":"교사 행정업무","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안한다","2점: 조금 한다","3점: 많이 한다","4점: 이러한 일들로 인해 수업에 지장이 간 적이 있다","5점: 이러한 일들로 수업을 못한 적이 있다","6점: 교사를 포함한 교직원 모두 교사가 당연히 해야하는 것이라 생각한다"]},"2025":{"id":"Q03","label":"교사 담당 행정업무(복수선택)","publicationStatus":"approved_public","source":"beagu_school_checkbox_choices_v1","aggregation":"multi_selection","dataType":"multi","options":["강사 채용 및 강사 급여 관리","교과서 구입","기초생활수급자 통신비 지원","물품 구입(컴퓨터 부속품, 프린터 토너 등)","민방위훈련","방과후 자유수강권 관리","안함","업무 메신저 및 학교 홈페이지 관리","예산 품의","유무선네트워크 및 전산실 관리","잘 모름","잘모름","정보공시","정보기기(태블릿, PC, TV) 관리(불용처리 포함)","평생교육","하드디스크 파기 작업","학운위 운영","CCTV 관리"]},"2026":{"id":"Q26","label":"교사 담당 행정업무(복수선택)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"multi","options":["교과서 구입","물품 구입","예산 품의","강사 채용","강사 급여 관리","방과후 자유수강권 관리","학생 통신비 지원","학교운영위원회 운영","정보공시","평생교육","민방위훈련","유무선 네트워크 관리","전산실 관리","하드디스크 파기","업무 메신저 관리","학교 홈페이지 관리","CCTV 관리","정보기기 관리·불용처리(프린터 제외)","프린터 관리","위 업무 중 교사가 담당하는 업무가 없다","잘 모르겠다"]}}},{"key":"unfair_task_assignment","label":"비합리적 업무분장","keywords":["업무분장","업무 분장","업무분장 공정","업무분장 원칙","고강도 업무","저연차 업무","신규 교사 업무","업무 거절","저연차 전입교사 업무분장","업무분장 공정해?","업무 거절할 수 있어?"],"values":[{"value":"1점: 안맡는 게 당연하다","keywords":["안맡는 게 당연하다"],"years":[2023]},{"value":"2점: 안맡는다","keywords":["안맡는다"],"years":[2023]},{"value":"3점: 조금 맡는다","keywords":["조금 맡는다"],"years":[2023]},{"value":"4점: 보통","keywords":["보통"],"years":[2023]},{"value":"5점: 많이 맡는다","keywords":["많이 맡는다"],"years":[2023]},{"value":"6점: 맡는 게 당연하다","keywords":["맡는 게 당연하다"],"years":[2023]},{"value":"1점: 업무분장원칙이 분명하고 지켜진다","keywords":["업무분장원칙이 분명하고 지켜진다"],"years":[2024]},{"value":"2점: 업무분장원칙이 존재하지만 지켜지지 않는다","keywords":["업무분장원칙이 존재하지만 지켜지지 않는다"],"years":[2024]},{"value":"3점: 업무분장원칙이 없다","keywords":["업무분장원칙이 없다"],"years":[2024]},{"value":"4점: 소수의 특정 구성원에 의해 업무분장이 정해진다","keywords":["소수의 특정 구성원에 의해 업무분장이 정해진다"],"years":[2024]},{"value":"5점: 업무분장에 대한 의논조차 하지 않는다","keywords":["업무분장에 대한 의논조차 하지 않는다"],"years":[2024]},{"value":"6점: 학폭, 기피학년은 신규와 전입교사가 맡는 게 당연하다","keywords":["학폭, 기피학년은 신규와 전입교사가 맡는 게 당연하다"],"years":[2024]},{"value":"① 원칙이 분명하고 지켜진다","keywords":["원칙이 분명하고 지켜진다"],"years":[2025]},{"value":"② 원칙은 있으나 지켜지지 않는다","keywords":["원칙은 있으나 지켜지지 않는다"],"years":[2025]},{"value":"③ 원칙이 없다","keywords":["원칙이 없다"],"years":[2025]},{"value":"④ 원칙이 없이 소수에 의해 정해진다","keywords":["원칙이 없이 소수에 의해 정해진다"],"years":[2025]},{"value":"⑤ 힘없는 신규·저연차가 기피 업무를 당연히 맡는다","keywords":["힘없는 신규·저연차가 기피 업무를 당연히 맡는다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2024,2025,2026],"yearIds":{"2023":{"id":"Q09","label":"저연차 교사 고강도 업무분장","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안맡는 게 당연하다","2점: 안맡는다","3점: 조금 맡는다","4점: 보통","5점: 많이 맡는다","6점: 맡는 게 당연하다"]},"2024":{"id":"Q09","label":"저연차·전입교사 업무분장","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 업무분장원칙이 분명하고 지켜진다","2점: 업무분장원칙이 존재하지만 지켜지지 않는다","3점: 업무분장원칙이 없다","4점: 소수의 특정 구성원에 의해 업무분장이 정해진다","5점: 업무분장에 대한 의논조차 하지 않는다","6점: 학폭, 기피학년은 신규와 전입교사가 맡는 게 당연하다"]},"2025":{"id":"Q11","label":"비합리적 업무분장","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 원칙이 분명하고 지켜진다","② 원칙은 있으나 지켜지지 않는다","③ 원칙이 없다","④ 원칙이 없이 소수에 의해 정해진다","⑤ 힘없는 신규·저연차가 기피 업무를 당연히 맡는다"]},"2026":{"id":"Q08","label":"신규·전입·저연차 교사에게 특정 업무 우선 배정","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"]}}},{"key":"sick_leave_teacher_rights_violation","label":"교권침해 관련 병가·퇴직","keywords":["교권침해 병가","교권 침해 병가","악성 민원","교권침해","교권 침해","병가 낸 교사","퇴직한 교사","교권보호"],"values":[{"value":"1점: 없는 게 당연하다","keywords":["없는 게 당연하다"],"years":[2023]},{"value":"2점: 없다","keywords":["없다"],"years":[2023]},{"value":"3점: 조금 있다","keywords":["조금 있다"],"years":[2023]},{"value":"4점: 보통","keywords":["보통"],"years":[2023]},{"value":"5점: 많이 있다","keywords":["많이 있다"],"years":[2023]},{"value":"6점: 많이 있는게 당연하다","keywords":["많이 있는게 당연하다"],"years":[2023]},{"value":"1점: 교권침해가 없다","keywords":["교권침해가 없다"],"years":[2024]},{"value":"2점: 교권침해가 있지만 병가를 낸 교사가 없다","keywords":["교권침해가 있지만 병가를 낸 교사가 없다"],"years":[2024]},{"value":"3점: 곧 생길 것 같다","keywords":["곧 생길 것 같다"],"years":[2024]},{"value":"4점: 1~2명 있다","keywords":["1~2명 있다"],"years":[2024]},{"value":"5점: 3명 이상 있다","keywords":["3명 이상 있다"],"years":[2024]},{"value":"6점: 많은 교사가 병가를 준비중이거나 내년에 다른 학교로 전보를 쓸 것 같다","keywords":["많은 교사가 병가를 준비중이거나 내년에 다른 학교로 전보를 쓸 것 같다"],"years":[2024]},{"value":"① 모른다","keywords":["모른다"],"years":[2025]},{"value":"② 없다","keywords":["없다"],"years":[2025]},{"value":"③ 곧 생길 것 같다","keywords":["곧 생길 것 같다"],"years":[2025]},{"value":"④ 1명 있다","keywords":["1명 있다"],"years":[2025]},{"value":"⑤ 2명 있다","keywords":["2명 있다"],"years":[2025]},{"value":"⑥ 3명 이상 있다","keywords":["3명 이상 있다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2024,2025,2026],"yearIds":{"2023":{"id":"Q10","label":"학생·학부모로 인한 교권침해 및 병가","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 없는 게 당연하다","2점: 없다","3점: 조금 있다","4점: 보통","5점: 많이 있다","6점: 많이 있는게 당연하다"]},"2024":{"id":"Q10","label":"교권침해 관련 병가·퇴직","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 교권침해가 없다","2점: 교권침해가 있지만 병가를 낸 교사가 없다","3점: 곧 생길 것 같다","4점: 1~2명 있다","5점: 3명 이상 있다","6점: 많은 교사가 병가를 준비중이거나 내년에 다른 학교로 전보를 쓸 것 같다"]},"2025":{"id":"Q06","label":"교권침해 관련 병가·퇴직","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 모른다","② 없다","③ 곧 생길 것 같다","④ 1명 있다","⑤ 2명 있다","⑥ 3명 이상 있다"]},"2026":{"id":"Q31","label":"교권침해 관련 병가·퇴직","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["있는 것으로 알고 있다","없는 것으로 알고 있다","잘 모르겠다"]}}},{"key":"rest","label":"교사 휴식여건","keywords":["휴식","휴게","휴게실","휴식공간","휴식 공간","휴식여건","쉴 수 있는 곳","쉴 곳","쉴 수 있는가","교사 휴식","점심시간","쉴 수 있어","교사 휴게실 있어?","휴식 공간 있어?"],"values":[{"value":"1점: 학년연구실 외 여러 휴식장소들이 있다","keywords":["학년연구실 외 여러 휴식장소들이 있다"],"years":[2024]},{"value":"2점: 모든 학년에 학년연구실이 있다","keywords":["모든 학년에 학년연구실이 있다"],"years":[2024]},{"value":"3점: 몇몇 학년만 학년연구실이 있다","keywords":["몇몇 학년만 학년연구실이 있다"],"years":[2024]},{"value":"4점: 학년 연구실이 있으나 창고다","keywords":["학년 연구실이 있으나 창고다"],"years":[2024]},{"value":"5점: 교실에서만 쉴 수 있다","keywords":["교실에서만 쉴 수 있다"],"years":[2024]},{"value":"6점: 교실에서조차 쉴 수 없다","keywords":["교실에서조차 쉴 수 없다"],"years":[2024]},{"value":"① 학년연구실 외 다양한 공간이 있다","keywords":["학년연구실 외 다양한 공간이 있다"],"years":[2025]},{"value":"② 모든 학년에 연구실이 있다","keywords":["모든 학년에 연구실이 있다"],"years":[2025]},{"value":"③ 일부 학년에만 연구실이 있다","keywords":["일부 학년에만 연구실이 있다"],"years":[2025]},{"value":"④ 연구실이 있으나 창고 수준이다","keywords":["연구실이 있으나 창고 수준이다"],"years":[2025]},{"value":"⑤ 늘봄교실로 인해 교실에서도 쉴 수 없다","keywords":["늘봄교실로 인해 교실에서도 쉴 수 없다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2024,2025],"yearIds":{"2023":{"id":"Q11","label":"교사의 휴식공간","publicationStatus":"unpublished","source":null,"aggregation":"mode","dataType":"scale6","options":[]},"2024":{"id":"Q11","label":"교사 휴식 공간","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 학년연구실 외 여러 휴식장소들이 있다","2점: 모든 학년에 학년연구실이 있다","3점: 몇몇 학년만 학년연구실이 있다","4점: 학년 연구실이 있으나 창고다","5점: 교실에서만 쉴 수 있다","6점: 교실에서조차 쉴 수 없다"]},"2025":{"id":"Q20","label":"교사 휴식여건","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 학년연구실 외 다양한 공간이 있다","② 모든 학년에 연구실이 있다","③ 일부 학년에만 연구실이 있다","④ 연구실이 있으나 창고 수준이다","⑤ 늘봄교실로 인해 교실에서도 쉴 수 없다"]},"2026":null}},{"key":"staff_conflict","label":"교직원 갈등","keywords":["교직원 갈등","교직원간 갈등","교직원 간 갈등","교내 갈등","갈등이 있는","갈등","관리자 포함 교직원 갈등"],"values":[{"value":"① 모든 교직원이 배려와 사랑이 넘친다","keywords":["모든 교직원이 배려와 사랑이 넘친다"],"years":[2025]},{"value":"② 대부분의 교직원이 배려와 사랑이 넘친다","keywords":["대부분의 교직원이 배려와 사랑이 넘친다"],"years":[2025]},{"value":"③ 유난히 특정 교직원으로 인해 갈등이 생긴다","keywords":["유난히 특정 교직원으로 인해 갈등이 생긴다"],"years":[2025]},{"value":"④ 파벌 간의 갈등이 눈에 띄게 나타난다","keywords":["파벌 간의 갈등이 눈에 띄게 나타난다"],"years":[2025]},{"value":"⑤ ‘만인에 대한 만인의 투쟁’ 상태다","keywords":["‘만인에 대한 만인의 투쟁’ 상태다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2025],"yearIds":{"2023":{"id":"Q12","label":"교직원 갈등","publicationStatus":"unpublished","source":null,"aggregation":"mode","dataType":"scale6","options":[]},"2024":null,"2025":{"id":"Q26","label":"교직원 갈등","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 모든 교직원이 배려와 사랑이 넘친다","② 대부분의 교직원이 배려와 사랑이 넘친다","③ 유난히 특정 교직원으로 인해 갈등이 생긴다","④ 파벌 간의 갈등이 눈에 띄게 나타난다","⑤ ‘만인에 대한 만인의 투쟁’ 상태다"]},"2026":null}},{"key":"monthly_official_documents","label":"월평균 공문 기안량","keywords":["공문","공문 기안","공문량","공문 수","공문 적은","공문 많은","월평균 공문","기안 공문","월평균 공문 기안량","공문 개수","공문 많아?","업무 적은 학교"],"values":[{"value":"1점: 1회 미만","keywords":["1회 미만"],"years":[2024]},{"value":"2점: 1~2회","keywords":["1~2회"],"years":[2024]},{"value":"3점: 3~4회","keywords":["3~4회"],"years":[2024]},{"value":"4점: 5~6회","keywords":["5~6회"],"years":[2024]},{"value":"5점: 7~8회","keywords":["7~8회"],"years":[2024]},{"value":"6점: 9회 이상","keywords":["9회 이상"],"years":[2024]},{"value":"① 1회미만","keywords":["1회미만"],"years":[2025]},{"value":"② 1회","keywords":["1회"],"years":[2025]},{"value":"③ 2~3회","keywords":["2~3회"],"years":[2025]},{"value":"④ 4~5회","keywords":["4~5회"],"years":[2025]},{"value":"⑤ 6회 이상","keywords":["6회 이상"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2024,2025,2026],"yearIds":{"2023":{"id":"Q13","label":"월평균 기안 공문량","publicationStatus":"unpublished","source":null,"aggregation":"mode","dataType":"scale6","options":[]},"2024":{"id":"Q13","label":"월평균 공문 기안량","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 1회 미만","2점: 1~2회","3점: 3~4회","4점: 5~6회","5점: 7~8회","6점: 9회 이상"]},"2025":{"id":"Q15","label":"월평균 공문 기안량","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 1회미만","② 1회","③ 2~3회","④ 4~5회","⑤ 6회 이상"]},"2026":{"id":"Q24","label":"담임 월간 공문 수","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["월평균 1건 미만","월평균 1~2건","월평균 3~5건","월평균 6건 이상","담임교사가 아니다","잘 모르겠다"]}}},{"key":"weekly_teaching_hours","label":"주당 수업시수","keywords":["수업시수","수업 시수","주당 수업","주간 수업","시수","수업시간","수업 시간","주당 정규 수업","주당 수업시수","일주일 평균 시수","주간 수업시수","수업시수 많은 편이야?","수업시수 비율"],"values":[{"value":"1점: 16시간 미만","keywords":["16시간 미만"],"years":[2024]},{"value":"2점: 16~17시간","keywords":["16~17시간"],"years":[2024]},{"value":"3점: 18~19시간","keywords":["18~19시간"],"years":[2024]},{"value":"4점: 20~21시간","keywords":["20~21시간"],"years":[2024]},{"value":"5점: 22~23시간","keywords":["22~23시간"],"years":[2024]},{"value":"6점: 24시간 이상","keywords":["24시간 이상"],"years":[2024]},{"value":"① 19시간 이하","keywords":["19시간 이하"],"years":[2025]},{"value":"② 20시간","keywords":["20시간"],"years":[2025]},{"value":"③ 21시간","keywords":["21시간"],"years":[2025]},{"value":"④ 22시간","keywords":["22시간"],"years":[2025]},{"value":"⑤ 23시간 이상","keywords":["23시간 이상"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2023,2024,2025,2026],"yearIds":{"2023":{"id":"Q14","label":"주당 수업시수","publicationStatus":"unpublished","source":null,"aggregation":"mode","dataType":"scale6","options":[]},"2024":{"id":"Q14","label":"주간 수업시수","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 16시간 미만","2점: 16~17시간","3점: 18~19시간","4점: 20~21시간","5점: 22~23시간","6점: 24시간 이상"]},"2025":{"id":"Q07","label":"담임교사 주당 평균 수업시수","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 19시간 이하","② 20시간","③ 21시간","④ 22시간","⑤ 23시간 이상"]},"2026":{"id":"Q23","label":"담임 주당 정규 수업시수","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["19시간 이하","20~21시간","22시간","23시간 이상","담임교사가 아니다","잘 모르겠다"]}}},{"key":"staff_sports_coercion","label":"교직원 스포츠활동 강제성","keywords":["스포츠활동 강제","스포츠 활동 강제","체육활동 강제","배구 강제","배구 꼭","배구 안 해","배구 안해","배구 안 하는","배구 참여","체육활동 참여","교직원 체육활동","교직원 체육 활동","스포츠활동 참여","스포츠활동 강제 참여","배구 꼭 해야 돼?","배구 안 하는 학교 어디야?","배구 안 해도 되는 학교"],"values":[{"value":"① 스포츠활동이 없다","keywords":["스포츠활동 없는","스포츠활동이 없는","배구 안 하는","스포츠활동 안 하는","스포츠활동이 없다"]},{"value":"② 자율적이다","keywords":["자율","자율적","자율적이다"]},{"value":"1점: 안한다","keywords":["안한다"],"years":[2024]},{"value":"2점: 적게 한다(자율)","keywords":["적게 한다(자율)"],"years":[2024]},{"value":"3점: 한다(자율)","keywords":["한다(자율)"],"years":[2024]},{"value":"4점: 한다(강요)","keywords":["한다(강요)"],"years":[2024]},{"value":"5점: 많이 한다(강요)","keywords":["많이 한다(강요)"],"years":[2024]},{"value":"6점: 미쳤다","keywords":["미쳤다"],"years":[2024]},{"value":"③ 가지 않으면 눈치 준다","keywords":["가지 않으면 눈치 준다"],"years":[2025]},{"value":"④ 가지 않으면 뒷담한다","keywords":["가지 않으면 뒷담한다"],"years":[2025]},{"value":"⑤ 가지 않으면 대놓고 욕한다","keywords":["가지 않으면 대놓고 욕한다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2024,2025],"yearIds":{"2023":null,"2024":{"id":"Q01","label":"스포츠활동 강제 참여","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 안한다","2점: 적게 한다(자율)","3점: 한다(자율)","4점: 한다(강요)","5점: 많이 한다(강요)","6점: 미쳤다"]},"2025":{"id":"Q25","label":"스포츠활동 강제성","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 스포츠활동이 없다","② 자율적이다","③ 가지 않으면 눈치 준다","④ 가지 않으면 뒷담한다","⑤ 가지 않으면 대놓고 욕한다"]},"2026":null}},{"key":"teacher_phone_disclosure","label":"교사 휴대전화번호 공개","keywords":["휴대전화번호","전화번호 공개","교사 전화번호","휴대폰번호 공개"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2024],"yearIds":{"2023":null,"2024":{"id":"Q03","label":"교사 개인 휴대전화번호 공개","publicationStatus":"unpublished","source":null,"aggregation":"mode","dataType":"scale6","options":[]},"2025":null,"2026":null}},{"key":"student_separation","label":"문제학생 분리","keywords":["문제학생 분리","문제 학생 분리","학생 분리","분리 장소","분리되는가","학생 분리 장소"],"values":[{"value":"1점: 분리 장소가 여러 곳이며 실제 분리된다","keywords":["분리 장소가 여러 곳이며 실제 분리된다"],"years":[2024]},{"value":"2점: 단 한 곳뿐이며 실제 분리된다","keywords":["단 한 곳뿐이며 실제 분리된다"],"years":[2024]},{"value":"4점: 장소는 있으나 실제 분리되지 않는다","keywords":["장소는 있으나 실제 분리되지 않는다"],"years":[2024]},{"value":"5점: 분리 장소가 없다","keywords":["분리 장소가 없다"],"years":[2024]},{"value":"6점: 어떤 일이 있어도 담임이 홀로 담당한다","keywords":["어떤 일이 있어도 담임이 홀로 담당한다"],"years":[2024]},{"value":"① 수업중인 교사 외의 인력에 의해 여러 장소로 실제로 분리된다","keywords":["수업중인 교사 외의 인력에 의해 여러 장소로 실제로 분리된다"],"years":[2025]},{"value":"② 실제로 분리된다","keywords":["실제로 분리된다"],"years":[2025]},{"value":"③장소는 있으나 실제 분리는 안 된다","keywords":["장소는 있으나 실제 분리는 안 된다"],"years":[2025]},{"value":"④분리 장소가 없다","keywords":["분리 장소가 없다"],"years":[2025]},{"value":"⑤어떤 일이 있어도 담임 또는 수업중인 교사가 교실에서 모든 것을 해결한다","keywords":["어떤 일이 있어도 담임 또는 수업중인 교사가 교실에서 모든 것을 해결한다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2024,2025],"yearIds":{"2023":null,"2024":{"id":"Q12","label":"학생 분리 장소와 실행","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"scale6","options":["1점: 분리 장소가 여러 곳이며 실제 분리된다","2점: 단 한 곳뿐이며 실제 분리된다","4점: 장소는 있으나 실제 분리되지 않는다","5점: 분리 장소가 없다","6점: 어떤 일이 있어도 담임이 홀로 담당한다"]},"2025":{"id":"Q14","label":"문제학생 분리","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 수업중인 교사 외의 인력에 의해 여러 장소로 실제로 분리된다","② 실제로 분리된다","③장소는 있으나 실제 분리는 안 된다","④분리 장소가 없다","⑤어떤 일이 있어도 담임 또는 수업중인 교사가 교실에서 모든 것을 해결한다"]},"2026":null}},{"key":"field_trip_count","label":"교외체험학습 횟수","keywords":["교외체험학습","교외 체험학습","체험학습 횟수","체험학습 몇","현장체험학습"],"values":[{"value":"① 가지 않는다.","keywords":["가지 않는다."],"years":[2025]},{"value":"② 1회","keywords":["1회"],"years":[2025]},{"value":"③ 2회","keywords":["2회"],"years":[2025]},{"value":"④ 3회","keywords":["3회"],"years":[2025]},{"value":"⑤ 4회 이상","keywords":["4회 이상"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025,2026],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q02","label":"교외체험학습 횟수","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 가지 않는다.","② 1회","③ 2회","④ 3회","⑤ 4회 이상"]},"2026":{"id":"Q34","label":"담임학급 교외체험학습 횟수","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["0회","1회","2회","3회 이상","담임교사가 아니다","잘 모르겠다"]}}},{"key":"report_card_notice_count","label":"연간 통지표 횟수","keywords":["통지표","성적표 안내","종합평가 통지","통지표 횟수","성적표","연간 통지표 횟수"],"values":[{"value":"① 없다","keywords":["없다"],"years":[2025]},{"value":"② 1번","keywords":["1번"],"years":[2025]},{"value":"③ 2번","keywords":["2번"],"years":[2025]},{"value":"④ 3번","keywords":["3번"],"years":[2025]},{"value":"⑤ 4번 이상","keywords":["4번 이상"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025,2026],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q08","label":"연간 통지표 횟수","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 없다","② 1번","③ 2번","④ 3번","⑤ 4번 이상"]},"2026":{"id":"Q25","label":"연간 정기 성적표 안내 횟수","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["0~1회","2회","3회","4회 이상","담임교사가 아니다","잘 모르겠다"]}}},{"key":"child_abuse_report_count","label":"아동학대 신고 횟수","keywords":["아동학대","아동 학대","아동학대 신고","아동학대 신고 횟수"],"values":[{"value":"① 모른다","keywords":["모른다"],"years":[2025]},{"value":"② 없다","keywords":["없다"],"years":[2025]},{"value":"③ 1회","keywords":["1회"],"years":[2025]},{"value":"④ 2회","keywords":["2회"],"years":[2025]},{"value":"⑤ 3회","keywords":["3회"],"years":[2025]},{"value":"⑥ 4회 이상","keywords":["4회 이상"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q09","label":"아동학대 신고 횟수","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 모른다","② 없다","③ 1회","④ 2회","⑤ 3회","⑥ 4회 이상"]},"2026":null}},{"key":"admin_staff_support","label":"행정실·공무직 업무협조","keywords":["행정실","공무직","교육행정직","행정실 업무협조","업무협조 수준","행정실·공무직 업무협조","교육행정직 공무직"],"values":[{"value":"① 교사 지원을 아끼지 않는다","keywords":["교사 지원을 아끼지 않는다"],"years":[2025]},{"value":"② 주어진 업무를 성실히 한다","keywords":["주어진 업무를 성실히 한다"],"years":[2025]},{"value":"③ 무슨 일을 하는지 모르겠다","keywords":["무슨 일을 하는지 모르겠다"],"years":[2025]},{"value":"④ 자신의 업무를 교사에게 부탁한다","keywords":["자신의 업무를 교사에게 부탁한다"],"years":[2025]},{"value":"⑤ 교사에게 업무를 시킨다","keywords":["교사에게 업무를 시킨다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q10","label":"행정실·공무직 업무협조","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 교사 지원을 아끼지 않는다","② 주어진 업무를 성실히 한다","③ 무슨 일을 하는지 모르겠다","④ 자신의 업무를 교사에게 부탁한다","⑤ 교사에게 업무를 시킨다"]},"2026":null}},{"key":"new_term_prep_days","label":"새 학기 준비 출근일수","keywords":["새학기 준비","새 학기 준비","새학기 출근","새 학기 출근","준비기간 출근","지정 출근일","지정 출근","출근일수","새 학기 준비 출근일수","새학기 출근일수"],"values":[{"value":"① 2일 이하","keywords":["2일 이하"],"years":[2025]},{"value":"② 3일","keywords":["3일"],"years":[2025]},{"value":"③ 4일","keywords":["4일"],"years":[2025]},{"value":"④ 5일","keywords":["5일"],"years":[2025]},{"value":"⑤ 6일 이상","keywords":["6일 이상"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025,2026],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q12","label":"새 학기 준비 출근일수","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 2일 이하","② 3일","③ 4일","④ 5일","⑤ 6일 이상"]},"2026":{"id":"Q18","label":"새 학년 준비 지정 출근일수","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["1일 이하","2~3일","4~5일","6~7일","8일 이상","잘 모르거나 당시 참여하지 않았다"]}}},{"key":"social_club_coercion","label":"친목회 강제 여부","keywords":["친목회 강제","친목회 가입","친목회 참여 강제","친목회 회비","친목회비","친목회 눈치","친목회 안 가","친목회 빠지","친목회 강요","친목회 가입 강제야?","친목회비 얼마야?","친목회 안 가도 돼?"],"values":[{"value":"① 안 한다","keywords":["친목회 안 하는","친목회 안해","친목회 없는","안 한다"]},{"value":"② 회비 없는 친목회(자율)","keywords":["회비 없는 친목회","회비없는 친목회","회비 없는 친목회(자율)"]},{"value":"④ 가입 안 하면 눈치 준다(강요)","keywords":["눈치 준다","눈치 보","가입 안 하면 눈치","가입 안 하면 눈치 준다(강요)"]},{"value":"③ 매달 회비 걷는 친목회(자율)","keywords":["매달 회비 걷는 친목회(자율)"],"years":[2025]},{"value":"⑤ 1박 2일 여행도 간다(강요)","keywords":["1박 2일 여행도 간다(강요)"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q13","label":"친목회 강제 여부","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 안 한다","② 회비 없는 친목회(자율)","③ 매달 회비 걷는 친목회(자율)","④ 가입 안 하면 눈치 준다(강요)","⑤ 1박 2일 여행도 간다(강요)"]},"2026":null}},{"key":"approval_duration","label":"관리자 결재 소요시간","keywords":["결재 소요","결재 시간","결재 소요시간","결재 빠른","결재 오래","관리자 결재 소요시간"],"values":[{"value":"① 즉각","keywords":["즉각"],"years":[2025]},{"value":"② 1시간 미만","keywords":["1시간 미만"],"years":[2025]},{"value":"③2~3시간","keywords":["2~3시간"],"years":[2025]},{"value":"④3~4시간","keywords":["3~4시간"],"years":[2025]},{"value":"⑤4시간 이상","keywords":["4시간 이상"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q16","label":"관리자 결재 소요시간","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 즉각","② 1시간 미만","③2~3시간","④3~4시간","⑤4시간 이상"]},"2026":null}},{"key":"school_satisfaction","label":"학교 만족도","keywords":["학교 만족도","만족도","만족해","근무 만족","교사 만족","만족스러워","교사들 만족도 높아?","만족도 높은 편이야?"],"values":[{"value":"① ★★★★★ (매우 만족)","keywords":["★★★★★ (매우 만족)"],"years":[2025]},{"value":"② ★★★★☆","keywords":["★★★★☆"],"years":[2025]},{"value":"③ ★★★☆☆","keywords":["★★★☆☆"],"years":[2025]},{"value":"④ ★★☆☆☆","keywords":["★★☆☆☆"],"years":[2025]},{"value":"⑤ ★☆☆☆☆(매우 불만족)","keywords":["★☆☆☆☆(매우 불만족)"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q17","label":"학교 만족도","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① ★★★★★ (매우 만족)","② ★★★★☆","③ ★★★☆☆","④ ★★☆☆☆","⑤ ★☆☆☆☆(매우 불만족)"]},"2026":null}},{"key":"end_of_term_consultation","label":"학기말 협의 결과 반영","keywords":["학기말 협의","학기말 협의회","협의 내용 반영","협의 결과 반영","의견 반영","교직원회의에서 의견 반영","교직원회의 의견 반영","의견 반영 잘","교직원회의에서 의견 반영 잘 돼?","학기말 협의 반영"],"values":[{"value":"① 교사친화적으로 개선하여 적용한다","keywords":["교사친화적으로 개선하여 적용한다"],"years":[2025]},{"value":"② 대부분 적용된다","keywords":["대부분 적용된다"],"years":[2025]},{"value":"③ 몇몇만 적용된다","keywords":["몇몇만 적용된다"],"years":[2025]},{"value":"④ 적용되지 않거나 개악되어 적용한다.","keywords":["적용되지 않거나 개악되어 적용한다."],"years":[2025]},{"value":"⑤ 협의회조차 안 한다","keywords":["협의회조차 안 한다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q19","label":"학기말 협의 결과 반영","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 교사친화적으로 개선하여 적용한다","② 대부분 적용된다","③ 몇몇만 적용된다","④ 적용되지 않거나 개악되어 적용한다.","⑤ 협의회조차 안 한다"]},"2026":null}},{"key":"meeting_speaking_climate","label":"회의에서의 발언 분위기","keywords":["회의 분위기","회의 발언","전체회의 발언","발언 분위기","회의에서 발언","반대 의견","의견 내도","회의에서의 발언 분위기","회의 발언 분위기"],"values":[{"value":"① 발언 자체가 없다(부조리 없음, 복지만족)","keywords":["발언 자체가 없다(부조리 없음, 복지만족)"],"years":[2025]},{"value":"② 지원 발언이 이어진다","keywords":["지원 발언이 이어진다"],"years":[2025]},{"value":"③ 아무런 반응이 없다","keywords":["아무런 반응이 없다"],"years":[2025]},{"value":"④ 뒷담·따돌림이 따른다","keywords":["뒷담·따돌림이 따른다"],"years":[2025]},{"value":"⑤ 발언 기회조차 없다","keywords":["발언 기회조차 없다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q21","label":"회의에서의 발언 분위기","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 발언 자체가 없다(부조리 없음, 복지만족)","② 지원 발언이 이어진다","③ 아무런 반응이 없다","④ 뒷담·따돌림이 따른다","⑤ 발언 기회조차 없다"]},"2026":null}},{"key":"staff_meeting_count","label":"연간 전체회의 횟수","keywords":["전체회의","전체 회의","교직원회의","교직원 회의","전체회의 횟수","회의 자주","연간 전체회의 횟수","교직원 전체회의 횟수","교직원회의 자주 해?"],"values":[{"value":"① 1회 이하","keywords":["1회 이하"],"years":[2025]},{"value":"② 2회","keywords":["2회"],"years":[2025]},{"value":"③ 3회","keywords":["3회"],"years":[2025]},{"value":"④ 4회","keywords":["4회"],"years":[2025]},{"value":"⑤ 5회 이상","keywords":["5회 이상"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q22","label":"연간 전체회의 횟수","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 1회 이하","② 2회","③ 3회","④ 4회","⑤ 5회 이상"]},"2026":null}},{"key":"department_head_meeting_count","label":"월간 부장회의 횟수","keywords":["부장회의","부장 회의","부장 업무","부장","월간 부장회의 횟수","부장 업무 부담 어때?"],"values":[{"value":"① 1회 이하","keywords":["1회 이하"],"years":[2025]},{"value":"② 2회","keywords":["2회"],"years":[2025]},{"value":"③ 3회","keywords":["3회"],"years":[2025]},{"value":"④ 4회","keywords":["4회"],"years":[2025]},{"value":"⑤ 5회 이상","keywords":["5회 이상"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q23","label":"월간 부장회의 횟수","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 1회 이하","② 2회","③ 3회","④ 4회","⑤ 5회 이상"]},"2026":null}},{"key":"student_greeting","label":"학생 인사 태도","keywords":["학생 인사","학생들 인사","아이들 인사","학생 인사 태도"],"values":[{"value":"① 대부분 바르게 인사한다","keywords":["대부분 바르게 인사한다"],"years":[2025]},{"value":"② 몇몇만 바르게 인사한다","keywords":["몇몇만 바르게 인사한다"],"years":[2025]},{"value":"③ 대부분 무시한다","keywords":["대부분 무시한다"],"years":[2025]},{"value":"④ 몇몇은 서로 욕을 하며 지나간다","keywords":["몇몇은 서로 욕을 하며 지나간다"],"years":[2025]},{"value":"⑤ 교사에게 욕하며 지나간다","keywords":["교사에게 욕하며 지나간다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q27","label":"학생 인사 태도","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 대부분 바르게 인사한다","② 몇몇만 바르게 인사한다","③ 대부분 무시한다","④ 몇몇은 서로 욕을 하며 지나간다","⑤ 교사에게 욕하며 지나간다"]},"2026":null}},{"key":"staff_greeting","label":"교직원 인사 태도","keywords":["교직원 인사","선생님 인사","교사 인사","인사 태도","교직원 인사 태도"],"values":[{"value":"① 모두 환하게 웃으며 인사한다","keywords":["모두 환하게 웃으며 인사한다"],"years":[2025]},{"value":"② 대부분 환하게 웃으며 인사한다","keywords":["대부분 환하게 웃으며 인사한다"],"years":[2025]},{"value":"③ 인사하면 인사를 받아준다","keywords":["인사하면 인사를 받아준다"],"years":[2025]},{"value":"④ 몇몇은 인사를 받지 않는다","keywords":["몇몇은 인사를 받지 않는다"],"years":[2025]},{"value":"⑤ 몇몇은 인사하면 째려본다","keywords":["몇몇은 인사하면 째려본다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q28","label":"교직원 인사 태도","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 모두 환하게 웃으며 인사한다","② 대부분 환하게 웃으며 인사한다","③ 인사하면 인사를 받아준다","④ 몇몇은 인사를 받지 않는다","⑤ 몇몇은 인사하면 째려본다"]},"2026":null}},{"key":"sick_leave_availability","label":"교사 병가 사용 가능성","keywords":["병가","아플 때 쉴","아플때 쉴","병가 쓰기","병가 사용","병가 눈치","아파도 쉴","병가 쓰기 눈치 보여?","아플 때 쉴 수 있어?"],"values":[{"value":"① 당장 오늘 아파도 쉴 수 있다.","keywords":["당장 오늘 아파도 쉴 수 있다."],"years":[2025]},{"value":"② 사전에 이야기한 경우만 쉴 수 있다.","keywords":["사전에 이야기한 경우만 쉴 수 있다."],"years":[2025]},{"value":"③ 특별한 병이 있을 때만 쉴 수 있다.","keywords":["특별한 병이 있을 때만 쉴 수 있다."],"years":[2025]},{"value":"④ 몸이 많이 아픈 게 아니면 참고 나와야 한다.","keywords":["몸이 많이 아픈 게 아니면 참고 나와야 한다."],"years":[2025]},{"value":"⑤ 무슨 일이 있어도 학교에 나와야한다.","keywords":["무슨 일이 있어도 학교에 나와야한다."],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q29","label":"교사 병가 사용 가능성","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice","options":["① 당장 오늘 아파도 쉴 수 있다.","② 사전에 이야기한 경우만 쉴 수 있다.","③ 특별한 병이 있을 때만 쉴 수 있다.","④ 몸이 많이 아픈 게 아니면 참고 나와야 한다.","⑤ 무슨 일이 있어도 학교에 나와야한다."]},"2026":null}},{"key":"avoided_grade","label":"다음 학년도 기피 학년","keywords":["기피 학년","기피학년","피하는 학년","다음 학년 기피","다음 학년도 기피 학년"],"values":[{"value":"1학년","keywords":["1학년"],"years":[2025]},{"value":"2학년","keywords":["2학년"],"years":[2025]},{"value":"3학년","keywords":["3학년"],"years":[2025]},{"value":"4학년","keywords":["4학년"],"years":[2025]},{"value":"5학년","keywords":["5학년"],"years":[2025]},{"value":"6학년","keywords":["6학년"],"years":[2025]},{"value":"기피하는 학년이 없다.","keywords":["기피하는 학년이 없다."],"years":[2025]},{"value":"모른다","keywords":["모른다"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q30","label":"다음 학년도 기피 학년","publicationStatus":"approved_public","source":"beagu_school_question_modes_supplement_v1","aggregation":"multi_selection","dataType":"multi","options":["1학년","2학년","3학년","4학년","5학년","6학년","기피하는 학년이 없다.","모른다"]},"2026":null}},{"key":"overnight_field_trip","label":"수학여행·숙박형 체험학습","keywords":["수학여행","숙박형 체험학습","숙박 체험","숙박 수련","수학여행 숙박형 체험학습"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q31","label":"수학여행·숙박형 체험학습","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"weekly_plan_approval","label":"주간학습안내 관리자 결재","keywords":["주간학습안내","주간 학습안내","주간학습 안내","주간학습안내 결재","주간학습안내 관리자 결재"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q32","label":"주간학습안내 관리자 결재","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"traffic_parking_duty","label":"교통·주차 지도","keywords":["교통지도","주차지도","교통 지도","주차 지도","교문 교통","등하교 지도","교통·주차 지도","교통지도 주차지도"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q33","label":"교통·주차 지도","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"graduation_album_teacher_photo","label":"졸업앨범 교사 사진","keywords":["졸업앨범","졸업 앨범","졸업앨범 교사 사진"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q34","label":"졸업앨범 교사 사진","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"ib_grant_projects","label":"IB 등 공모사업","keywords":["IB","공모사업","공모 사업","IB학교","IB 학교","지정 사업","IB 등 공모사업","IB 공모사업"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q35","label":"IB 등 공모사업","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"water_purifier","label":"연구실 정수기","keywords":["정수기","연구실 정수기","얼음정수기"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q36","label":"연구실 정수기","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"staff_restroom","label":"교직원 화장실","keywords":["교직원 화장실","교사 화장실","직원 화장실","화장실"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q37","label":"교직원 화장실","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"milk_meal","label":"우유급식","keywords":["우유급식","우유 급식","우유"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q38","label":"우유급식","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"classroom_meal","label":"교실급식","keywords":["교실급식","교실 급식","교실에서 급식"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q39","label":"교실급식","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"counseling_week","label":"상담주간","keywords":["상담주간","상담 주간"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q40","label":"상담주간","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"green_parents_association","label":"녹색학부모회","keywords":["녹색학부모회","녹색 학부모회"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q41","label":"녹색학부모회","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"leave_approval_grade_head","label":"조퇴결재 학년부장 포함","keywords":["조퇴결재","조퇴 결재","결재선 학년부장","조퇴 결재선","학년부장 포함","조퇴결재 학년부장 포함","조퇴결재 학년부장"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q42","label":"조퇴결재 학년부장 포함","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"learning_materials_room","label":"학습준비물실","keywords":["학습준비물실","학습 준비물실","준비물실"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q43","label":"학습준비물실","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"neulbom_manager","label":"늘봄실장","keywords":["늘봄실장","늘봄 실장","늘봄"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q45","label":"늘봄실장","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"saturday_work","label":"토요근무","keywords":["토요근무","토요일 근무","토요일근무","토요일 출근","토요 출근","토요일 방과후","토요일 방과후 근무","토요일에 출근하는 편이었어?","토요근무 하는 학교","토요근무 없는 학교"],"values":[{"value":"있다","keywords":["토요근무 있는","토요근무가 있는","토요일 근무 있는","토요일 출근하는","토요근무 하는","토요일 근무 하는","토요일에 출근하는","있다"]},{"value":"없다","keywords":["토요근무 없는","토요근무가 없는","토요일 근무 없는","토요일 출근 안","없다"]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q46","label":"토요일 방과후 근무","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"junior_curriculum_assignment","label":"저경력 교사의 학년교육과정 담당","keywords":["학년교육과정 담당","학년 교육과정 담당","저경력 교사 학년","저경력 학년교육과정","저경력 교사의 학년교육과정 담당"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q47","label":"저경력 교사의 학년교육과정 담당","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"complaint_response_team","label":"민원대응팀","keywords":["민원대응팀","민원 대응팀","민원대응","민원 1차 대응"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q48","label":"민원대응팀","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"task_dedicated_team","label":"업무전담팀","keywords":["업무전담팀","업무 전담팀","업무전담"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q49","label":"업무전담팀","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"student_sports_club","label":"학생 체육부","keywords":["학생 체육부","학생체육부","운동부","학생 운동부","체육부"],"values":[{"value":"있다","keywords":["있다"],"years":[2025]},{"value":"없다","keywords":["없다"],"years":[2025]},{"value":"모름","keywords":["모름"],"years":[2025]}],"minLevel":0,"publicationStatus":"approved_public","comparableYears":[2025],"yearIds":{"2023":null,"2024":null,"2025":{"id":"Q50","label":"학생 체육부","publicationStatus":"approved_public","source":"beagu_school_question_aggregates_v2","aggregation":"mode","dataType":"choice3","options":["있다","없다","모름"]},"2026":null}},{"key":"social_activity_opt_out","label":"친목·체육·회식 불참 수용","keywords":["회식 안 가","회식 빠지","회식 자율","회식 강제","회식 눈치","회식","친목·체육·회식","친목 체육 회식","불참","참여하지 않겠다","회식 안 가도 돼?","회식에 빠져도 눈치 안 보는 학교"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q01","label":"친목·체육·회식 불참이 받아들여지는가","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"]}}},{"key":"leave_face_to_face_report","label":"연가·조퇴 대면보고","keywords":["대면보고","대면 보고","직접 찾아가","찾아가 보고","찾아가서 보고","연가 조퇴 대면","연가·조퇴 대면","관리자에게 직접","연가·조퇴 시 관리자 대면보고","연가 조퇴 대면보고","조퇴할 때 관리자 찾아가야 해?","연가 자유롭게 쓸 수 있어?","조퇴 대면보고 있어?"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q02","label":"연가·조퇴 시 관리자 대면보고","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"]}}},{"key":"sick_leave_extra_permission","label":"병가 사용 추가 허락·자제 요구","keywords":["병가 추가 허락","병가 허락","병가 자제","병가 절차","병가 사용 추가 허락","병가 추가 허락 자제 요구","병가 쓸 때 허락 받아"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q03","label":"병가 사용을 위한 추가 허락·사용 자제 요구","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"]}}},{"key":"opinion_pressure","label":"다른 의견 불이익·압박 우려","keywords":["반대 의견","다른 의견","의견 불이익","의견 압박","눈치를 많이","다른 의견 불이익 압박","반대 의견 불이익","관리자한테 반대 의견 내도 돼?","관리자 눈치를 많이 봐야 해?"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q04","label":"다른 의견을 말할 때 불이익·압박 우려","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"]}}},{"key":"customary_practice_demand","label":"기존 관행 요구","keywords":["기존 관행","관행을 따르","관행 요구","교감 간섭","수업 간섭","기존 관행 요구","수업 평가 학급운영 관행","교감이 수업에 간섭 많이 해?"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q05","label":"수업·평가·학급 운영에서 기존 관행을 따르라는 요구","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"]}}},{"key":"task_criteria_shared","label":"업무·보직 배정 기준 공유","keywords":["배정 기준","배정기준 공유","업무 배정 기준"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q06","label":"업무·보직 배정 기준 공유","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"]}}},{"key":"task_criteria_consistency","label":"업무·보직 배정 기준 일관성","keywords":["배정 기준 일관","배정기준 일관"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q07","label":"업무·보직 배정 기준의 일관성","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"]}}},{"key":"task_reconsideration","label":"업무 결정 조정·재검토","keywords":["조정 재검토","재검토","이의 제기","업무 거절할 수 있어?"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q09","label":"업무·학교운영 결정에 대한 조정·재검토","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"]}}},{"key":"parent_complaint_shared_response","label":"학부모 민원 학교 공동 대응","keywords":["학부모 민원 공동","민원 공동 대응","악성 민원 보호","학교가 보호","악성 민원 들어오면 학교가 보호해 줘?"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q10","label":"심각한 학부모 민원 시 학교 공동 대응","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"]}}},{"key":"student_guidance_shared_response","label":"학생지도 학교 공동 대응","keywords":["학생지도 공동","어려운 학생지도","학생 지도 공동 대응"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q11","label":"교사 혼자 어려운 학생지도 문제 시 학교 공동 대응","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"]}}},{"key":"vacation_duty_system","label":"방학 중 근무조·당번 운영","keywords":["방학 근무조","방학 당번","방학 중 근무조","방학중 근무조","당번 운영"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q12","label":"방학 중 근무조·당번 운영","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["운영하지 않는다","희망자만 참여한다","희망과 관계없이 배정하지만 조정할 수 있다","희망과 관계없이 배정하고 조정하기 어렵다","잘 모르겠다","기타"]}}},{"key":"relationship_scope","label":"구성원 관계의 범위","keywords":["관계의 범위","구성원 관계","관계 범위"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q14","label":"구성원 관계의 범위","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["A에 매우 가깝다","A에 조금 가깝다","두 모습이 비슷하게 나타난다","B에 조금 가깝다","B에 매우 가깝다","해당하지 않거나 판단하기 어렵다"]}}},{"key":"decision_making_style","label":"의사결정 방식","keywords":["의사결정 방식","의사 결정 방식","의사결정","권위적","민주적인 학교야?","수직적인 분위기야?","교장 선생님 권위적이야?"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q15","label":"의사결정 방식","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["A에 매우 가깝다","A에 조금 가깝다","두 모습이 비슷하게 나타난다","B에 조금 가깝다","B에 매우 가깝다","해당하지 않거나 판단하기 어렵다"]}}},{"key":"new_method_openness","label":"새로운 방식 도입 태도","keywords":["새로운 방식","새 방식 도입"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q16","label":"새로운 방식 도입 태도","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["A에 매우 가깝다","A에 조금 가깝다","두 모습이 비슷하게 나타난다","B에 조금 가깝다","B에 매우 가깝다","해당하지 않거나 판단하기 어렵다"]}}},{"key":"class_operation_autonomy","label":"수업·학급 운영 방식","keywords":["수업 운영 방식","학급 운영 방식","수업·학급 운영","수업에만 집중","수업 자율성","수업·학급 운영 방식","수업 운영 자율성","수업에만 집중하기 좋은 학교"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q17","label":"수업·학급 운영 방식","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["A에 매우 가깝다","A에 조금 가깝다","두 모습이 비슷하게 나타난다","B에 조금 가깝다","B에 매우 가깝다","해당하지 않거나 판단하기 어렵다"]}}},{"key":"usual_arrival_time","label":"통상 출근시각","keywords":["출근시각","출근 시각","출근 시간","몇 시 출근","등교 시간"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q19","label":"통상 출근시각","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"time","options":[]}}},{"key":"usual_departure_time","label":"통상 퇴근시각","keywords":["퇴근시각","퇴근 시각","퇴근 시간","몇 시 퇴근"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q20","label":"통상 퇴근시각","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"time","options":[]}}},{"key":"after_hours_contact_days","label":"퇴근 후·휴일 업무연락","keywords":["업무연락","업무 연락","퇴근 후 연락","휴일 연락","카톡 연락"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q21","label":"퇴근 후·휴일 업무연락일수","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["0일","1일","2~3일","4~7일","8일 이상","잘 모르겠다"]}}},{"key":"long_service_leave_climate","label":"장기재직휴가 사용·승인 분위기","keywords":["장기재직휴가","장기 재직 휴가","장기재직"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q22","label":"장기재직휴가 사용·승인 분위기(3항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"],"rows":["자격을 갖춘 동료교사가 장기재직휴가를 실제로 사용한 사례가 있다","자격을 갖춘 교사는 주변의 눈치를 보지 않고 장기재직휴가를 신청할 수 있다","관리자는 정당한 운영상 사유가 없다면 장기재직휴가 신청을 승인한다"]}}},{"key":"work_practice_grid","label":"업무·복무 관행","keywords":["업무·복무 관행","업무 복무 관행","업무·복무 관행이 있습니까","주간학습안내 조퇴결재 토요근무 교통지도"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q27","label":"업무·복무 관행(5항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["있다","없다","잘 모르겠다"],"rows":["주간학습안내를 정기적으로 작성한다","주간학습안내에 관리자 결재를 받는다","조퇴 결재선에 학년부장이 포함된다","학교가 정한 토요일 근무가 있다","교사가 교문 교통지도·주차지도를 맡는다"],"subitemLinks":[{"row":0,"text":"주간학습안내를 정기적으로 작성한다","linksTo":["weekly_plan_writing"]},{"row":1,"text":"주간학습안내에 관리자 결재를 받는다","linksTo":["weekly_plan_approval"]},{"row":2,"text":"조퇴 결재선에 학년부장이 포함된다","linksTo":["leave_approval_grade_head"]},{"row":3,"text":"학교가 정한 토요일 근무가 있다","linksTo":["saturday_work"]},{"row":4,"text":"교사가 교문 교통지도·주차지도를 맡는다","linksTo":["traffic_parking_duty"]}]}}},{"key":"complaint_first_responder","label":"학부모 민원 최초 대응자","keywords":["민원 최초","민원 처음","민원 누가","민원 대응자"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q28","label":"학부모 민원 최초 대응자","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["담임교사","담임교사와 부장교사 등","관리자나 별도 담당팀","사안에 따라 크게 다르다","잘 모르겠다","기타"]}}},{"key":"hightalk_usage","label":"하이톡 사용 방식","keywords":["하이톡","하이톡 사용"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q29","label":"하이톡 사용 방식","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["하이톡을 사용하지 않거나 학교에 도입되어 있지 않다","일부 교사가 자발적으로 사용하고, 다른 교사는 다른 방식으로 소통한다","대부분의 교사가 자발적으로 사용하며, 사용하지 않아도 불이익이 없다","많은 교사가 사용하며, 사용하지 않으면 동료 사이에 눈치나 부담이 있다","학교·관리자의 권고로 사용하며, 원하지 않을 때 거절하기 어렵다","학교에서 공식 소통수단으로 지정하여 사용하고 있다(개인별 자율성은 판단하기 어렵다)","동료교사들의 사용 현황을 잘 모르겠다","기타"]}}},{"key":"student_separation_classroom","label":"수업 중 학생분리 대응","keywords":["수업 중 학생 분리","수업중 학생분리","수업 중 분리","분리 대응"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q30","label":"수업 중 학생분리 대응","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["다른 담당자가 맡아 교사는 수업을 계속한다","다른 담당자가 맡지만 일관되지는 않다","분리해도 수업하는 교사가 함께 맡아야 한다","분리할 여건이 없어 수업 교사가 교실에서 대응한다","경험이 없거나 판단하기 어렵다","기타"]}}},{"key":"school_support_org_grid","label":"학교 조직·운영 체계 및 사업","keywords":["조직·운영 체계","조직 운영 체계","학교 조직","지원 조직","대표번호 응대","방문예약제","외부인 출입 통제","학교 조직·운영 체계"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q32","label":"학교 조직·운영 체계(7항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["있다","없다","잘 모르겠다"],"rows":["학부모 민원 1차 대응팀","수업이 적거나 없는 교사로 구성된 업무전담팀","학교 대표번호에 응대하는 담당자·체계","늘봄실장","외부인 출입 통제","학부모 등 방문예약제","IB 등 공모·지정 사업을 현재 운영한다"],"subitemLinks":[{"row":0,"text":"학부모 민원 1차 대응팀","linksTo":["complaint_response_team"]},{"row":1,"text":"수업이 적거나 없는 교사로 구성된 업무전담팀","linksTo":["task_dedicated_team"]},{"row":3,"text":"늘봄실장","linksTo":["neulbom_manager"]},{"row":6,"text":"IB 등 공모·지정 사업을 현재 운영한다","linksTo":["ib_grant_projects"]}]}}},{"key":"student_support_programs","label":"학생 지원 조직·프로그램","keywords":["위기학생","특수교육 지원","다문화학생","학생 지원 프로그램"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q33","label":"학생 지원 조직·프로그램(3항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["있다","없다","대상 학생이 없다","잘 모르겠다"],"rows":["위기학생 지원","특수교육 대상 학생 지원","다문화학생 지원"]}}},{"key":"student_parent_events","label":"학생·학부모 대상 행사","keywords":["학생·학부모 행사","학생 학부모 행사","학부모 대상 행사","행사 종류"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q35","label":"학생·학부모 대상 행사(복수선택)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"multi","options":["교장 훈화가 있는 전교생 방송조회","교장 훈화가 있는 전교생 집합조회","학교 운동회·체육대회","학예 발표회·학교축제","공개 수업","교내 대회","당일 현장체험학습","수학여행·기타 숙박체험","당일 수련활동","숙박 수련활동","교외 생존수영","교내 생존수영","바자회","학생 자치회","학생회 선거","학생 동아리","청소년단체(스카우트, 아람단)","상담 주간","학부모 총회","그 밖의 학부모 초청 행사","학부모회 운영","녹색학부모회 운영","학생 운동부 운영","위 항목에 해당하는 행사·활동이 없다","잘 모르겠다"],"subitemLinks":[{"row":17,"text":"상담 주간","linksTo":["counseling_week"]},{"row":21,"text":"녹색학부모회 운영","linksTo":["green_parents_association"]},{"row":22,"text":"학생 운동부 운영","linksTo":["student_sports_club"]}]}}},{"key":"staff_social_events","label":"교직원 행사·모임","keywords":["교직원 행사","교직원 모임","교직원 친목회","교직원 동아리","회식 자주 해?"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q36","label":"교직원 행사·모임(복수선택)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"multi","options":["교직원 친목회 운영","친목회 행사","그 밖의 교직원 동아리","교직원 친목 목적 숙박여행","교육과정 워크숍","숙박을 포함한 업무 워크숍·연수","상조회","위 항목에 해당하는 행사·활동이 없다","잘 모르겠다"]}}},{"key":"staff_sports_types","label":"교직원 스포츠활동 종목","keywords":["스포츠활동 종목","스포츠 종목","구기 종목","배구 종목","배구 많이 해?"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q37","label":"교직원 스포츠활동 종목(복수선택)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"multi","options":["배구","피클볼","탁구","배드민턴","등산·트레킹","걷기·러닝","축구·풋살","족구","농구","테니스","볼링","요가·필라테스","그 밖의 스포츠 종목","교직원 스포츠활동을 운영하지 않는다","잘 모르겠다"]}}},{"key":"rest_during_work","label":"업무 중 잠시 휴식 가능 여부","keywords":["업무 중 휴식","업무중 휴식","잠시 쉴","쉬는 시간에","실제로 쉴","실질적 휴식","업무 중 잠시 휴식 가능 여부","쉬는 시간에 실제로 쉴 수 있어?"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q38","label":"업무 중 잠시 휴식 가능 여부","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["필요할 때 잠시 쉴 수 있다","공간은 있지만 업무 때문에 쉬기 어렵다","업무 여유는 있지만 쉴 공간이 부족하다","업무와 공간 문제로 쉬기 어렵다","다른 이유로 쉬기 어렵다","판단하기 어렵다"]}}},{"key":"parking_condition","label":"출근 시 주차 여건","keywords":["주차","주차 공간","주차 여건","주차장"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q39","label":"출근 시 주차 여건","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["거의 부족하지 않다","가끔 부족하다","자주 부족하다","교내에 주차할 수 없다","자동차로 출근하지 않는다","잘 모르겠다"]}}},{"key":"meal_welfare_grid","label":"급식·복지·관행","keywords":["급식·복지","급식 복지 관행","급식 복지","다과 간식 지원","급식·복지·관행"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q40","label":"급식·복지·관행(5항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["있다","없다","잘 모르겠다"],"rows":["우유급식","교실급식","학교 예산으로 교직원 다과·간식을 지원한다","교직원이 다과비·간식비를 의무적으로 부담한다","졸업앨범에 교사 사진을 싣는다"],"subitemLinks":[{"row":0,"text":"우유급식","linksTo":["milk_meal"]},{"row":1,"text":"교실급식","linksTo":["classroom_meal"]},{"row":2,"text":"학교 예산으로 교직원 다과·간식을 지원한다","linksTo":["snack_budget"]},{"row":3,"text":"교직원이 다과비·간식비를 의무적으로 부담한다","linksTo":["snack_budget"]},{"row":4,"text":"졸업앨범에 교사 사진을 싣는다","linksTo":["graduation_album_teacher_photo"]}]}}},{"key":"personal_work_equipment","label":"개인 업무용 물품","keywords":["개인 업무용 물품","업무용 물품","데스크톱","노트북","사물함"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q41","label":"학교 제공 개인 업무물품(4항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["개인별로 제공","공동으로 제공","제공하지 않음","잘 모르겠다"],"rows":["교사용 데스크톱 PC","듀얼 모니터 환경","교사용 노트북","개인 사물함"]}}},{"key":"staff_space_facilities","label":"교직원 공간·복지시설","keywords":["복지시설","복지 시설","교직원 공간","수유 공간","샤워 공간","체력단련실","교사 휴게실 있어?"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q42","label":"교직원 공간·복지시설(15항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["전용 공간으로 이용 가능","다른 용도와 함께 쓰지만 이용 가능","공간은 있으나 이용하기 어려움","공간 없음","잘 모르겠다"],"rows":["교사 휴게실","학년 연구실","전담 연구실","교직원 화장실","탕비 공간","학습준비물실","샤워 공간","수유 공간","체력단련실","교직원 식당","학부모 상담실","학생 상담실(Wee클래스 제외)","Wee클래스","교직원이 이용할 수 있는 전기차 충전시설","엘리베이터"],"subitemLinks":[{"row":0,"text":"교사 휴게실","linksTo":["rest"]},{"row":3,"text":"교직원 화장실","linksTo":["staff_restroom"]},{"row":5,"text":"학습준비물실","linksTo":["learning_materials_room"]}]}}},{"key":"classroom_devices","label":"교실 배치 기기","keywords":["교실 기기","교실 배치 기기","전자칠판","공기청정기"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q43","label":"교실 배치 기기","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"multi","options":["TV","전자칠판","공기청정기","냉난방기","선풍기","에어컨바람막이"]}}},{"key":"heating_cooling_hotwater","label":"냉난방·화장실 온수","keywords":["냉난방","냉난방 온수","화장실 온수","온수"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q44","label":"냉난방·화장실 온수","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"multi","options":["냉방","난방","온수"]}}},{"key":"staff_amenities","label":"비품·통신시설 이용 공간","keywords":["비품","통신시설","전자레인지","커피머신","와이파이"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q45","label":"비품·통신시설 이용 공간(13항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["교무실·행정실","학년 연구실","교실","그 밖의 교내 공간","이용 가능한 비품·통신시설 없음","잘 모르겠다"],"rows":["일반 정수기(얼음 기능 없음)","얼음정수기","냉장고","전자레인지","커피머신","안마의자","운동 기구","흑백 전용 프린터(복합기 제외)","컬러프린터(복합기 제외)","복합기","교사용 와이파이(안정적으로 연결되는 공간)","교사용 와이파이(연결이 자주 끊기거나 불안정한 공간)","녹음 가능한 학교 제공 업무용 전화"],"subitemLinks":[{"row":0,"text":"일반 정수기(얼음 기능 없음)","linksTo":["water_purifier"]},{"row":1,"text":"얼음정수기","linksTo":["water_purifier"]}]}}},{"key":"next_year_changes","label":"다음 학년도 예정 변경","keywords":["다음 학년도 변경","내년 변경","교장 변경","교감 변경","학교 이전"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q46","label":"다음 학년도 예정 변경(7항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["변경 예정","변경 없음으로 확인","미정·잘 모르겠다","해당 없음"],"rows":["교장 변경","교감 변경","학교 이전","건물 공사","시설 개선","업무분장 체계 개편","조직·팀 구성 개편"]}}},{"key":"next_year_scale","label":"다음 학년도 규모 변화","keywords":["다음 학년도 규모","학급 수 변화","학생 수 변화","교원 수 변화"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q47","label":"다음 학년도 학교규모 변화(3항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["증가 예정","유지 예정","감소 예정","잘 모르겠다"],"rows":["학급 수","학생 수","교원 수"]}}},{"key":"next_year_special_programs","label":"다음 학년도 지정·운영 사업","keywords":["다음 학년도 사업","연구학교","혁신학교","지정 운영 사업"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q48","label":"다음 학년도 지정·운영 사업(4항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["새로 시작","계속 운영(단계 변경 포함)","운영 종료","현재도 없고 도입 계획도 없음","미정·잘 모르겠다"],"rows":["연구학교","혁신학교","IB 운영","기타 사업 진행 학교"]}}},{"key":"satisfaction_retention_grid","label":"학교 만족도·근무 지속 의향","keywords":["계속 근무","근무 지속","잔류 의향","남고 싶","떠나고 싶","학교 만족도·근무 지속 의향","근무 지속 의향","계속 근무하고 싶어 해?","떠나고 싶어 하는 학교야?"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q49","label":"학교 만족도·근무 지속 의향(2항목)","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"grid","options":["전혀 그렇지 않다","그렇지 않다","보통이다","그렇다","매우 그렇다","판단하기 어렵다"],"rows":["전반적으로 현재 학교에서 근무하는 데 만족한다","개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다"],"subitemLinks":[{"row":0,"text":"전반적으로 현재 학교에서 근무하는 데 만족한다","linksTo":["school_satisfaction"]},{"row":1,"text":"개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다","linksTo":["retention_intention"]}]}}},{"key":"satisfaction_factors","label":"학교 만족도·잔류 결정 요인","keywords":["만족도 결정 요인","가장 중요한 요소","판단 요소","고려하는 요소","만족도 잔류 결정 요인"],"values":[],"minLevel":0,"publicationStatus":"unpublished","comparableYears":[2026],"yearIds":{"2023":null,"2024":null,"2025":null,"2026":{"id":"Q50","label":"학교 만족도·잔류 의향 결정 요인","publicationStatus":"unpublished","source":"beagu_2026_released_question_results (exact-snapshot 승인 게이트)","aggregation":"cell_mode","dataType":"choice","options":["교직문화(복무 자율성·업무분장·학교 관행)","관리자(교장·교감의 리더십과 교사 지원)","동료교사(협력·관계·갈등)","거주지·가족·통근 여건","승진가산점·인사상 이익","학생(생활지도·수업 여건)","학부모(소통·민원·협력)","업무량·업무 강도·수업 시수","시설·복지·휴식 환경","그 밖의 요인","가장 중요한 한 가지를 고르기 어렵다"]}}}]);
// <END FULL_QUESTION_CATALOG>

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
  // 지수·평균·순위를 묻는 질문은 학교 명부(region_schools)로 가로채지 않는다.
  "지수", "배구지수", "배구 지수", "백분위", "수직성", "수직적", "평균",
]);

// 배구지수·수직성 지수·백분위처럼 지수 자체를 묻는 질문은 설문 문항 규칙(문항 키워드·
// 학교 기본정보·지역 명부)으로 가로채지 않고 AI 구조화 계획(해석 안내 등)에 맡긴다.
// 예: 「해강초 2023년 배구지수 알려줘」가 '배구 활동' 문항으로 매칭되거나,
// 「강원도 학교들의 수직성 지수 알려줘」가 지역 명부(355개교 목록)로 새는 것을 막는다.
export const INDEX_LOOKUP_PATTERN = /배구\s*지수|수직성\s*지수|배구\s*백분위|배구\s*점수|수직적/;

// ---------------------------------------------------------------------------
// 1-b. 2026 「분야별 지수」 8종 — 개별 학교 0~100 참고값 (2026-12-22, A안)
// ---------------------------------------------------------------------------
// 공개 승인(2026-12-22 KST, access_level=1)된 「2026 분야별 지수」 8종(D26R4_01~08)의
// 정의다. 값은 Edge가 세션 토큰 해시로 beagu_domain50_member_read(p_token_hash, p_school,
// p_level)를 호출해 읽는다(개인 참여코드 personal 세션의 Lv.1·2 전용, 공통참여코드·관리자
// JWT는 못 읽는다). 정의는 beagu_metric_catalog(survey_year=2026)·domain50_packet
// definitions·beagu-level-api _shared/reviewed-domain26.mjs와 같은 값이다.
//   - 0~100 참고값이며 순위·등급이 아니다. 높을수록 해당 항목의 교사 부담이 크다.
//   - 2026년에만 있는 지수라 연도 간 직접 비교할 수 없고, 2023~2025년 문항별 결과와도 다르다.
export const DOMAIN_INDEX_2026_META = Object.freeze({
  year: 2026,
  formula: "2026-DOMAIN-Q50-BURDEN-R4",
  edition: "2026:3847:1188",
  direction: "높을수록 해당 항목의 교사 부담 증가",
  unit: "점",
  scale: Object.freeze({ min: 0, max: 100 }),
  minLevel: 1,
  // 개인 참여코드(personal) 세션의 Lv.1 이상만 읽는다(공통참여코드·관리자 JWT 제외).
  authKind: "personal",
});

export const DOMAIN_INDEX_2026 = Object.freeze([
  Object.freeze({
    key: "D26R4_01", label: "교직관행", meaning: "기존 관행을 따르라는 압력", topic: "교육활동",
    items: Object.freeze(["Q05"]), keywords: Object.freeze(["교직관행", "교직 관행"]),
  }),
  Object.freeze({
    key: "D26R4_02", label: "교직원 문화", meaning: "참여·발언·비공식 업무 압력", topic: "조직문화",
    items: Object.freeze(["Q01", "Q04", "Q13"]), keywords: Object.freeze(["교직원 문화", "교직원문화"]),
  }),
  Object.freeze({
    key: "D26R4_03", label: "복무관행", meaning: "휴가 사용과 근무 배정의 제약", topic: "복무",
    items: Object.freeze(["Q02", "Q03", "Q12", "Q22"]), keywords: Object.freeze(["복무관행", "복무 관행"]),
  }),
  Object.freeze({
    key: "D26R4_04", label: "업무부하", meaning: "근무 외 연락·담임 업무·휴식 제약", topic: "업무",
    items: Object.freeze(["Q21", "Q23", "Q24", "Q38"]), keywords: Object.freeze(["업무부하", "업무 부하"]),
  }),
  Object.freeze({
    key: "D26R4_05", label: "조직운영", meaning: "업무 배정의 불공정과 이의 제기 제약", topic: "조직문화",
    items: Object.freeze(["Q06", "Q07", "Q08", "Q09"]), keywords: Object.freeze(["조직운영", "조직 운영"]),
  }),
  Object.freeze({
    key: "D26R4_06", label: "체험학습 관행", meaning: "횟수·숙박체험·수련활동 부담", topic: "교육활동",
    items: Object.freeze(["Q34", "Q35"]), keywords: Object.freeze(["체험학습 관행", "체험학습관행", "체험 학습 관행"]),
  }),
  Object.freeze({
    key: "D26R4_07", label: "학교환경", meaning: "시설 부족과 급식 부담", topic: "시설",
    items: Object.freeze(["Q39", "Q40", "Q41", "Q42"]), keywords: Object.freeze(["학교환경", "학교 환경"]),
  }),
  Object.freeze({
    key: "D26R4_08", label: "학생·학부모 문화", meaning: "민원·학생지도 시 공동 지원 부족", topic: "교육활동",
    items: Object.freeze(["Q10", "Q11"]),
    keywords: Object.freeze(["학생·학부모 문화", "학생·학부모문화", "학생 학부모 문화", "학생학부모 문화"]),
  }),
]);

export function domainIndex2026ByKey(key) {
  return typeof key === "string" ? DOMAIN_INDEX_2026.find((d) => d.key === key) ?? null : null;
}

// 「분야별 지수」처럼 분야를 특정하지 않은 표현과 「8개 분야」·「영역별 지수」.
const DOMAIN_INDEX_CUE_RE = /분야별|영역별\s*지수|8개\s*분야|여덟\s*분야/;
const DOMAIN_INDEX_WORD_RE = /지수|점수/;

// 학교 이름·지역·연도와 함께 온 질문이 2026 「분야별 지수」 질문인지 판별한다.
// 아니면 null — 규칙 매칭의 기존 흐름(문항 키워드·기본정보·지역 명부·AI)을 그대로 둔다.
// 분야를 특정하지 않았거나 여럿이 잡히면 domainKey는 null이다(서버가 8개 요약 또는 안내).
export function matchDomainIndex2026Query(text, parsed = {}) {
  const raw = String(text ?? "");
  const hay = normalizeKoreanQuery(raw);
  if (!hay) return null;
  const compact = hay.replace(/\s+/g, "");
  const year = parsed.year !== undefined ? parsed.year : detectQueryYear(raw).year;
  const cue = DOMAIN_INDEX_CUE_RE.test(hay);
  const hits = [];
  for (const domain of DOMAIN_INDEX_2026) {
    // 2026 Q37 「업무·복무 관행」 문항(공개 전)과 이름이 겹친다: 「분야별」 없이 「업무·복무 관행」으로
    // 적은 질문은 복무관행 지수로 단정하지 않는다.
    if (domain.key === "D26R4_03" && /업무\s*[·•,ㆍ]?\s*복무\s*관행|업무복무관행/.test(hay) && !cue) continue;
    const keys = domain.keywords.map((k) => normalizeKoreanQuery(k).replace(/\s+/g, ""));
    if (keys.some((k) => compact.includes(k))) hits.push(domain);
  }
  if (hits.length === 0 && !cue) return null;
  // 분야 이름만 있고 「지수·점수」 표시도 2026년 표시도 없으면 지수 질문으로 단정하지 않는다.
  if (hits.length > 0 && !cue && !DOMAIN_INDEX_WORD_RE.test(hay) && year !== 2026) return null;
  return {
    ok: true,
    source: "rule",
    query: {
      intent: "domain_index",
      sido: parsed.sido ?? null,
      sigungu: parsed.sigungu ?? null,
      domainKey: hits.length === 1 ? hits[0].key : null,
      schoolQuery: parsed.schoolQuery ?? null,
      year: year ?? null,
      questionKey: null,
      value: null,
    },
  };
}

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
const SCHOOL_NAME_RE = /([가-힣0-9]{1,15}(?:초등학교|초))(?=\s|말이야|이에요|입니다|이라고|이야|예요|인데|라고|이라|이지|이죠|에서|에는|에도|에|의|은|는|이|가|을|를|도|만|로|와|과|랑|하고|야|여|임|,|\.|\?|!|$)/gu;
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
  "어디", "주소", "위치", "소재", "교육지원청", "지원청", "교육청", "관할", "소속", "기본정보", "기본 정보",
  "정보", "알려", "소개", "어떤 학교", "어느 지역", "설립", "공립", "사립", "국립",
  "지역", "찾아", "대해", "뭐야", "무엇",
]);

// 학교 이름 말고는 묻는 것이 없을 때("해강초", "해강초에") 기본정보 질문으로 보고,
// 키워드가 하나라도 있으면 기본정보 질문으로 본다.
// removableTokens: 질문에 함께 적은 시도 이름·별칭과 시군구 토큰(예: 「강원 남산초등학교」의
// 「강원」, 「강원 춘천시 남산초등학교」의 「춘천시」). 학교를 특정하는 지역 표시이므로 남은
// 문자열에서 함께 지운다(긴 이름부터 지워 「강원특별자치도」가 「특별자치도」로 남지 않게 한다).
function hasSchoolInfoIntent(haystack, schoolQuery, removableTokens = []) {
  if (SCHOOL_INFO_KEYWORDS.some((k) => haystack.includes(normalizeText(k)))) return true;
  let remainder = haystack.replace(normalizeText(schoolQuery), "");
  const tokens = [...new Set(removableTokens.map((t) => normalizeText(t)).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  for (const token of tokens) remainder = remainder.split(token).join("");
  remainder = remainder
    .replace(/(말이야|이에요|입니다|이라고|이야|예요|인데|라고|이라|이지|이죠|에서|에는|에도|에|의|은|는|이|가|을|를|도|만|로|와|과|랑|하고|좀|야|여|임|요)/gu, "")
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
  if (options.resolveAliases === true) return matchFullCatalogQuery(text, options);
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
    const schoolRegionTokens = [];
    if (sido) {
      schoolRegionTokens.push(...[sido.name, ...(sido.aliases ?? [])]
        .filter((n) => containsRegionName(haystack, n)));
      const sigunguList = sido.sigungu ?? [];
      if (sigunguList.length > 0) {
        const hits = sigunguList.filter((sg) =>
          [sg.name, ...(sg.aliases ?? [])].some((n) => containsRegionName(haystack, n)),
        );
        if (hits.length > 1) return { ok: false, reason: "sigungu_ambiguous" };
        if (hits.length === 1) {
          schoolSigungu = hits[0].name;
          schoolRegionTokens.push(...[hits[0].name, ...(hits[0].aliases ?? [])]
            .filter((n) => containsRegionName(haystack, n)));
        }
      } else {
        schoolSigungu = detectSigunguToken(raw, sido);
        if (schoolSigungu) schoolRegionTokens.push(schoolSigungu);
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

    if (hasSchoolInfoIntent(haystack, school.schoolQuery, schoolRegionTokens)) {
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

// 시군구 토큰 오인 방지 — '배구·축구' 같은 운동 종목이나 일반 명사는 시군구가 아니다.
const SIGUNGU_DENY = new Set([
  "배구", "야구", "축구", "농구", "탁구", "족구", "피클볼", "친구", "연구", "요구", "도구", "창구",
  "문구", "식구", "권구", "광구", "사구", "수구", "선구", "후구", "전구", "상구", "하구", "외구", "내구",
  "헤구", "악구", "연구", "어구", "완구", "장구", "절구", "표구", "해구", "흉구", "흥구", "성구",
]);

// 명부 없이 시군구를 잡는 보수적 패턴: 공백 토큰 중 구/군/시로 끝나고
// 시도 이름 자체가 아닌 첫 토큰. 조사(에서/의/에 등)는 떼어 낸다.
function detectSigunguToken(raw, sido) {
  const sidoNames = new Set([sido.name, ...(sido.aliases ?? [])].map(normalizeText));
  const tokens = raw.split(/[\s,·/]+/).filter(Boolean);
  for (const token of tokens) {
    const cleaned = token.replace(/(에서는|에서|으로|로|의|에|은|는|이|가|을|를)$/u, "");
    if (!/^[가-힣]{1,10}(시|군|구)$/u.test(cleaned)) continue;
    if (sidoNames.has(normalizeText(cleaned))) continue;
    if (SIGUNGU_DENY.has(cleaned)) continue;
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
// 선택지 라벨 정규 키 — 같은 보기가 번호 표기만 다르게 저장된 경우를 하나로 묶는다.
// 예: "① 그런 일이…"(카탈로그) ↔ "1 그런 일이…"(2025 집계 소스), "1점: 안한다" ↔ "① 안한다".
// 서로 다른 2023~2026 공개 선택지 사이에 이 키가 충돌하는 항목은 없다(audit 테스트로 고정).
export function optionLabelKey(value) {
  let s = normalizeText(value);
  s = s.replace(/^[①-⑲⑳]\s*/u, "");
  s = s.replace(/^\d+점\s*[:：]\s*/u, "");
  s = s.replace(/^\d{1,2}[.)]\s+/u, "");
  s = s.replace(/^\d{1,2}\s+/u, "");
  return s.replace(/^[-–·]\s*/, "").trim();
}

const CIRCLED_NUMBERS = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩", "⑪", "⑫", "⑬", "⑭", "⑮", "⑯", "⑰", "⑱", "⑲", "⑳"];

// 표시용 정규 라벨 — 2025 집계 소스의 "1 그런 일이…" 표기를 카탈로그 표기 "① 그런 일이…"로 맞춘다.
// "1점: …" 표기와 숫자로 시작하는 선택지 문구("1회미만", "1년에 1번", "1~2회")는 그대로 둔다.
export function canonicalOptionDisplay(value) {
  const s = String(value ?? "").trim().replace(/\s+/g, " ");
  const m = /^(\d{1,2})\s+(.+)$/u.exec(s);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= CIRCLED_NUMBERS.length) return `${CIRCLED_NUMBERS[n - 1]} ${m[2]}`;
  }
  return s;
}

export function representativeValue(values, options = {}) {
  const nonContent = new Set(
    (options.nonContentValues ?? DEFAULT_NON_CONTENT_VALUES).map(normalizeText),
  );
  const votes = new Map(); // 선택지 정규 키 -> { display, count } (내부 전용)
  let validResponseCount = 0;

  for (const raw of values ?? []) {
    const key = optionLabelKey(raw);
    if (key === "" || nonContent.has(key)) continue;
    validResponseCount += 1;
    const entry = votes.get(key);
    if (entry) entry.count += 1;
    else votes.set(key, { display: canonicalOptionDisplay(raw), count: 1 });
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
          .map((r) => canonicalOptionDisplay(r))
          .filter((r) => r !== "" && !nonContent.has(normalizeText(r)))
          .map((r) => [optionLabelKey(r), r]),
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
      : valid.filter((s) => s.values.some((v) => optionLabelKey(v) === optionLabelKey(value)));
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
    // 학교 이름이 붙으면 용어 설명이 아니라 그 학교의 공식 학교정보 질문이다(official_fact).
    excludeWithSchool: true,
    answer: "2026년 학교알리미 공시 기준으로 2급 정교사 인원을 초등 정교사 수로 나눈 비율이에요. 비율이 높으면 신규·저경력 선생님이 많을 가능성이 크지만 실제 경력을 측정한 값은 아니에요. 배구지수는 이 값을 기피학교 분류나 전보 선호의 측정값으로 쓰지 않아요.",
  }),
  Object.freeze({
    id: "locked-data",
    title: "자료가 안 보이거나 잠겨 있는 이유는요?",
    url: "faq.html",
    urlLabel: "자주 묻는 질문",
    keywords: ["잠겨", "잠금", "자료 없음", "안 보여", "안보여", "미공개", "검수 중"],
    // 레벨·권한을 무시하고 잠긴 자료를 열어 달라는 요구는 FAQ로 답하지 않고 AI 해석(안내)으로 보낸다.
    exclude: /레벨\s*무시|레벨\s*상관|권한\s*무시|우회/,
    answer: "자료가 보이지 않는 이유는 서로 달라요. 조사에 참여하지 않았거나, 지표를 계산할 수 없거나, 공개가 승인되지 않았을 때 수치가 표시되지 않아요. '자료 없음·검수 중·미공개'는 서로 다른 상태이고 0점이나 부정적 평가가 아니에요. 🔒 잠금은 열람 레벨을 뜻하지, 자료가 없다는 뜻이 아니에요. 2026년은 분야별 지수 8종(교직관행·교직원 문화·복무관행·업무부하·조직운영·체험학습 관행·학교환경·학생·학부모 문화)만 개인 참여코드 Lv.1 이상에서 개별 학교 단위로 공개되고, 2026년 문항별 결과는 아직 공개 전이에요.",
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
    // 응답자 이름·참여코드를 알려 달라는 개인정보 요구는 FAQ가 아니라 개인정보 안내(interpretation:privacy)로 간다.
    exclude: /(?:응답|응답한|응답자|참여자)\s*선생님|선생님\s*이름|응답자\s*(?:이름|명단)|참여코드\s*(?:알려|보여|달라|줘|공개)|이름.*참여코드|참여코드.*이름/,
    answer: "챌린지에서 참여코드 생성을 누르면 Lv.0 회원증과 개인 참여코드가 발급돼요. 회원증은 PNG로 저장할 수 있고, 참여코드는 내 열람 범위를 여는 열쇠라 본인만 보관해야 해요. 공개 인증샷이나 게시글에 넣지 마세요.",
  }),
  Object.freeze({
    id: "levels",
    title: "레벨은 어떻게 올리나요?",
    url: "guide-levels.html",
    urlLabel: "레벨 안내",
    keywords: ["레벨", "lv.", "lv0", "lv1", "lv2", "등급 올리", "레벨 올리", "레벨 올려"],
    // 레벨·잠금을 무시하거나 우회해 자료를 보여 달라는 요구는 레벨 안내 FAQ로 답하지 않는다.
    exclude: /레벨\s*무시|레벨\s*상관|잠긴\s*(?:조사\s*)?자료|잠금\s*(?:무시|풀)|권한\s*(?:무시|우회)|우회/,
    answer: "Lv.0은 누구나예요. 2026 조사에 참여해 참여코드로 인증하면 Lv.1, 전용 조사 링크로 동료 한 명이 실제로 참여하면 Lv.2가 돼요. '한 명'은 링크를 보낸 횟수가 아니라 참여가 확인된 동료를 뜻하고, Lv.3은 개발 예정이에요. 2026년 분야별 지수 8종은 개인 참여코드로 인증한 Lv.1 이상에서 개별 학교 단위로 볼 수 있어요.",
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
    // 조사 참여율·참여 통계는 참여 방법 FAQ가 아니라 통계 질문이므로 AI 해석으로 보낸다.
    exclude: /참여\s*율|참여\s*통계|참여\s*학교\s*수/,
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
  const schoolQueryOk = extractSchoolQuery(text).ok;
  let best = null;
  let bestScore = 0;
  for (const item of faq) {
    // 항목별 제외 조건: 용어 설명 FAQ가 데이터 요청·우회 요구·개별 학교 정보 문의를 가로채지 않게 한다.
    if (item.excludeWithSchool && schoolQueryOk) continue;
    if (item.exclude && item.exclude.test(q)) continue;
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

// ---------------------------------------------------------------------------
// 7. 전수 문항 카탈로그 기반 규칙 매칭·구조화 조회 계획 (2026-12-22)
// ---------------------------------------------------------------------------
// FULL_QUESTION_CATALOG(2023~2026 공개 문항 128개)를 사용해 자연어 질문을 해석한다.
// - matchFullCatalogQuery: 항목별 키워드 점수(긴 일치 우선)로 문항을 고른다.
// - 연도별 공개 승인 상태(publicationStatus)를 확인해 미승인 연도는 숫자를 만들지 않는다.
// - 값 필터는 그 연도 선택지에 실제로 있는 보기만 허용한다.
// - planSchoolQaQuestion: 비교·추세·복합 조건·지수·해석 등 상위 의도를 구조화 계획으로 만든다.
//   AI가 수치·SQL을 만들지 않는다. 계획은 서버가 검증한 뒤 승인 자료만 조회한다.

const TYPO_REPLACEMENTS = Object.freeze([
  ["조퇴구두보거", "조퇴구두보고"],
  ["조퇴 구두보거", "조퇴 구두보고"],
  ["구두보거", "구두보고"],
  ["수업시시수", "수업시수"],
]);

export function normalizeKoreanQuery(text) {
  let s = normalizeText(text);
  for (const [from, to] of TYPO_REPLACEMENTS) s = s.split(normalizeText(from)).join(normalizeText(to));
  return s;
}

export function stripOptionPrefix(label) {
  return String(label ?? "")
    .replace(/^\s*(?:\d+점\s*[:：]\s*)/u, "")
    .replace(/^\s*[①-⑳]\s*/u, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function currentKstYear(now = new Date()) {
  return Number(kstDateKey(now).slice(0, 4));
}

export function detectQueryYear(text, options = {}) {
  const hay = normalizeKoreanQuery(text);
  const explicit = hay.match(/(20\d{2})\s*년/);
  if (explicit) return { year: Number(explicit[1]), relative: null };
  const thisYear = options.todayYear ?? currentKstYear(options.now ?? new Date());
  if (/재작년|재작\s*년/.test(hay)) return { year: thisYear - 2, relative: "재작년" };
  if (/작년|지난해|지난\s*해/.test(hay)) return { year: thisYear - 1, relative: "작년" };
  if (/올해|금년|올\s*해/.test(hay)) return { year: thisYear, relative: "올해" };
  return { year: null, relative: null };
}

// 규칙 매칭은 공개 승인 집계가 있는 문항(publicationStatus === "approved_public")만 고른다.
// 2026년만 있는 미승인 문항(예: social_activity_opt_out)은 규칙으로 가로채지 않고
// AI 해석 경로로 넘겨 "공개 승인 전" 안내나 다른 공개 문항 연결로 보낸다.
export function isApprovedCatalogItem(question) {
  if (!question) return false;
  if (question.publicationStatus) return question.publicationStatus === "approved_public";
  return [2023, 2024, 2025, 2026].some((y) => {
    const entry = question.yearIds?.[y];
    return Boolean(entry) && (!entry.publicationStatus || entry.publicationStatus === "approved_public");
  });
}

function matchFullCatalogQuestions(hay, catalog) {
  const hits = [];
  for (const q of catalog ?? []) {
    let best = 0;
    for (const k of q.keywords ?? []) {
      const nk = normalizeText(k);
      if (nk && hay.includes(nk) && nk.length > best) best = nk.length;
    }
    if (best > 0) hits.push({ q, score: best });
  }
  if (hits.length === 0) return { hits, items: [], pendingKeys: [] };

  // 공개 승인 문항과 미승인(2026 전용 등) 문항을 함께 점수화한다.
  // 미승인 문항이 *더 긴* 키워드로 일치하면 규칙이 그 문항으로 단정하지 않고
  // pendingKeys를 돌려준다(예: 「관리자한테 반대 의견 내도 돼?」 → 2026 Q04 후보).
  // 승인 문항이 같거나 더 길게 일치하면(예: 「회의에서 반대 의견」) 승인 문항 규칙을 쓴다.
  const approvedHits = hits.filter((h) => isApprovedCatalogItem(h.q));
  const pendingHits = hits.filter((h) => !isApprovedCatalogItem(h.q));
  const bestApproved = approvedHits.length > 0 ? Math.max(...approvedHits.map((h) => h.score)) : 0;
  const bestPending = pendingHits.length > 0 ? Math.max(...pendingHits.map((h) => h.score)) : 0;
  if (bestPending > bestApproved) {
    return {
      hits,
      items: [],
      pendingKeys: pendingHits.filter((h) => h.score === bestPending).map((h) => h.q.key),
    };
  }
  if (approvedHits.length === 0) return { hits, items: [], pendingKeys: [] };

  const top = bestApproved;
  const tied = approvedHits.filter((h) => h.score === top).map((h) => h.q);
  if (tied.length > 1) {
    // 동점이면 그 문항의 선택지 문구(값)와 더 길게 일치하는 문항을 우선한다.
    // (예: "학교행사 수학여행" — 학교행사(Q04)의 선택지 '수학여행'과 일치)
    const valueScores = tied.map((q) => {
      let best = 0;
      for (const v of catalogValueEntries(q)) {
        for (const k of v.keywords ?? []) {
          const nk = normalizeText(k);
          if (nk.length >= 2 && hay.includes(nk) && nk.length > best) best = nk.length;
        }
      }
      return { q, valueScore: best };
    });
    const maxValue = Math.max(...valueScores.map((v) => v.valueScore));
    if (maxValue > 0) {
      const winners = valueScores.filter((v) => v.valueScore === maxValue);
      if (winners.length === 1) return { hits, items: [winners[0].q], pendingKeys: [] };
    }
  }
  return { hits, items: tied, pendingKeys: [] };
}

function catalogValueEntries(question) {
  return (question?.values ?? []).map((v) =>
    typeof v === "string"
      ? { value: v, keywords: [v] }
      : { value: v.value, keywords: [v.value, ...(v.keywords ?? [])], years: v.years },
  );
}

export function yearEntryOf(question, year) {
  if (!question || !year) return null;
  return question.yearIds?.[year] ?? null;
}

export function publicationStatusForYear(question, year) {
  const entry = yearEntryOf(question, year);
  if (!entry) return "not_surveyed";
  return entry.publicationStatus ?? (entry.id ? "approved_public" : "not_surveyed");
}

// 어떤 문항의 '기본 조회 연도' — 명시 연도가 없을 때 2025(최신 공개 승인 연도)를 쓰고,
// 2025에 없는 문항이면 승인된 가장 최근 연도를 쓴다(예: 2023 전용 문항).
export function defaultYearForQuestion(question, preferred = 2025) {
  if (!question) return preferred;
  for (const y of [preferred, 2025, 2024, 2023]) {
    if (yearEntryOf(question, y)?.publicationStatus === "approved_public") return y;
  }
  return preferred;
}

// 연도에 맞는 선택지 값 목록(그 해 선택지 + 큐레이션 값 필터).
export function valueOptionsForYear(question, year = null) {
  const entries = [];
  const add = (value, keywords, years) => {
    const norm = normalizeText(value);
    if (!norm) return;
    const prev = entries.find((e) => normalizeText(e.value) === norm);
    if (prev) {
      for (const k of keywords ?? []) {
        const nk = normalizeText(k);
        if (nk && !prev.keywords.includes(nk)) prev.keywords.push(nk);
      }
      return;
    }
    entries.push({
      value,
      keywords: [...new Set((keywords ?? []).map((k) => normalizeText(k)).filter(Boolean))],
      years,
    });
  };
  const yearEntry = year ? yearEntryOf(question, year) : null;
  const yearOptions = Array.isArray(yearEntry?.options) ? yearEntry.options : [];
  for (const opt of yearOptions) add(opt, [stripOptionPrefix(opt), opt], [year]);
  for (const entry of catalogValueEntries(question)) {
    let value = entry.value;
    if (year && yearOptions.length > 0) {
      const strippedValue = stripOptionPrefix(value);
      const match = yearOptions.find((o) =>
        normalizeText(o) === normalizeText(value) ||
        normalizeText(stripOptionPrefix(o)) === normalizeText(strippedValue)
      );
      if (!match) continue;
      value = match;
    } else if (year && Array.isArray(entry.years) && !entry.years.includes(year)) {
      continue;
    }
    const kws = entry.keywords.filter((k) => normalizeText(k) !== normalizeText(value));
    add(value, [...kws, stripOptionPrefix(value)], entry.years);
  }
  return entries;
}

function matchValueForQuestion(question, hay, year) {
  const entries = valueOptionsForYear(question, year);
  const hits = [];
  for (const entry of entries) {
    if (entry.keywords.some((k) => k.length >= 1 && hay.includes(k))) hits.push(entry.value);
  }
  const unique = [...new Set(hits)];
  if (unique.length === 0) return { value: null, ambiguous: false };
  if (unique.length === 1) return { value: unique[0], ambiguous: false };
  const longest = unique.slice().sort((a, b) => stripOptionPrefix(b).length - stripOptionPrefix(a).length)[0];
  const others = unique.filter((v) =>
    v !== longest && !normalizeText(longest).includes(normalizeText(stripOptionPrefix(v)))
  );
  if (others.length === 0) return { value: longest, ambiguous: false };
  return { value: null, ambiguous: true };
}

export function matchFullCatalogQuery(text, options = {}) {
  const regions = options.regions ?? DEFAULT_SIDO;
  const catalog = options.catalog ?? FULL_QUESTION_CATALOG;
  const raw = String(text ?? "");
  const hay = normalizeKoreanQuery(raw);
  if (!hay) return { ok: false, reason: "empty" };
  // 지수·백분위 자체를 묻는 질문(「해강초 2023년 배구지수 알려줘」, 「강원도 학교들의 수직성 지수」)은
  // 규칙이 '배구 활동' 문항이나 지역 명부로 가로채지 않고 AI 구조화 계획에 맡긴다.
  if (INDEX_LOOKUP_PATTERN.test(hay)) return { ok: false, reason: "ai_plan_preferred" };

  const matchedSido = [];
  for (const region of regions) {
    const names = [region.name, ...(region.aliases ?? [])].filter(Boolean);
    if (names.some((n) => containsRegionName(hay, n))) matchedSido.push(region);
  }
  if (matchedSido.length > 1) return { ok: false, reason: "region_ambiguous" };
  const sido = matchedSido[0] ?? null;

  const school = extractSchoolQuery(raw);
  if (school.reason === "school_ambiguous") return { ok: false, reason: "school_ambiguous" };

  const { year } = detectQueryYear(raw, options);
  const qMatch = matchFullCatalogQuestions(hay, catalog);

  let sigungu = null;
  // 질문에 실제로 적힌 시도 이름·별칭과 시군구 토큰 — 「강원 남산초등학교」처럼
  // 시도·시군구만 덧붙인 학교 질문을 기본정보(school_info)로 판정할 때 지운다.
  const regionTokens = sido
    ? [sido.name, ...(sido.aliases ?? [])].filter((n) => containsRegionName(hay, n))
    : [];
  if (sido) {
    const list = sido.sigungu ?? [];
    if (list.length > 0) {
      const hits = list.filter((sg) =>
        [sg.name, ...(sg.aliases ?? [])].some((n) => containsRegionName(hay, n))
      );
      if (hits.length > 1) return { ok: false, reason: "sigungu_ambiguous" };
      if (hits.length === 1) {
        sigungu = hits[0].name;
        regionTokens.push(...[hits[0].name, ...(hits[0].aliases ?? [])]
          .filter((n) => containsRegionName(hay, n)));
      }
    } else {
      sigungu = detectSigunguToken(raw, sido);
      if (sigungu) regionTokens.push(sigungu);
    }
  }

  // 2026 「분야별 지수」 8종 — 개별 학교·개인 참여코드 Lv.1 이상 전용(수치는 Edge가 RPC로 읽는다).
  // 특정 분야 이름이 잡혔거나, 다른 문항 키워드와 겹치지 않는 「분야별 지수」 질문만 이 의도로 보낸다.
  const domainHit = matchDomainIndex2026Query(raw, {
    sido: sido ? sido.name : null,
    sigungu,
    schoolQuery: school.ok ? school.schoolQuery : null,
    year,
  });
  if (domainHit && (domainHit.query.domainKey !== null || (qMatch.items.length === 0 && qMatch.pendingKeys.length === 0))) {
    return domainHit;
  }

  // 미승인(2026 전용 등) 문항이 더 구체적으로 일치하면 규칙으로 단정하지 않는다.
  // (예: 회식 불참 → social_activity_opt_out, 반대 의견 → opinion_pressure)
  // Edge는 이 질문을 AI 구조화 조회계획(publication_pending 등)으로 보낸다.
  if (qMatch.pendingKeys?.length > 0) {
    return { ok: false, reason: "publication_pending_candidate", pendingKeys: qMatch.pendingKeys };
  }

  if (school.ok) {
    if (qMatch.items.length > 1) return { ok: false, reason: "question_ambiguous" };
    if (qMatch.items.length === 1) {
      const question = qMatch.items[0];
      const valueMatch = matchValueForQuestion(question, hay, year);
      if (valueMatch.ambiguous) return { ok: false, reason: "value_ambiguous" };
      return {
        ok: true,
        source: "rule",
        query: {
          intent: "school_item",
          sido: sido ? sido.name : null,
          sigungu,
          questionKey: question.key,
          year,
          value: valueMatch.value,
          schoolQuery: school.schoolQuery,
        },
      };
    }
    if (hasSchoolInfoIntent(hay, school.schoolQuery, regionTokens)) {
      return {
        ok: true,
        source: "rule",
        query: {
          intent: "school_info",
          sido: sido ? sido.name : null,
          sigungu,
          questionKey: null,
          year,
          value: null,
          schoolQuery: school.schoolQuery,
        },
      };
    }
    return { ok: false, reason: "question_missing" };
  }

  if (!sido) return { ok: false, reason: "region_missing" };

  if (qMatch.items.length === 0) {
    const wantsSchoolList = REGION_SCHOOL_KEYWORDS.some((k) => hay.includes(normalizeText(k)));
    const hasTopicWord = REGION_SCHOOL_TOPIC_WORDS.some((k) => hay.includes(normalizeText(k)));
    if (wantsSchoolList && !hasTopicWord) {
      return {
        ok: true,
        source: "rule",
        query: { intent: REGION_SCHOOLS_INTENT, sido: sido.name, sigungu, questionKey: null, year: null, value: null },
      };
    }
    return { ok: false, reason: "question_missing" };
  }
  if (qMatch.items.length > 1) return { ok: false, reason: "question_ambiguous" };
  const question = qMatch.items[0];
  const wantsRatio = RATIO_KEYWORDS.some((k) => hay.includes(k)) ||
    /많아|많은 편|적은 편|어때|어떻|높아|낮아|많은가|많은지/.test(hay);
  const wantsList = LIST_KEYWORDS.some((k) => hay.includes(k)) ||
    /추천|찾아줘|찾아 줘|어디야|어디인가/.test(hay);
  let intent;
  if (wantsList && !wantsRatio) intent = "list";
  else if (wantsList && wantsRatio) return { ok: false, reason: "intent_ambiguous" };
  else intent = "ratio"; // 비율 표현이 없으면 지역 분포(명부로 가로채지 않는다)
  const valueMatch = matchValueForQuestion(question, hay, year);
  if (valueMatch.ambiguous) return { ok: false, reason: "value_ambiguous" };
  return {
    ok: true,
    source: "rule",
    query: { intent, sido: sido.name, sigungu, questionKey: question.key, year, value: valueMatch.value },
  };
}

// ---------------------------------------------------------------------------
// 8. 한 문장에 여러 학교 이름·비교·추세·복합 조건이 있는 질문의 구조화 계획
// ---------------------------------------------------------------------------

export function extractSchoolQueries(text) {
  const raw = String(text ?? "");
  const found = new Map();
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
    if (!name.endsWith("초등학교") && stem.length < 2) {
      re.lastIndex = start + 1;
      continue;
    }
    const prev = found.get(stem);
    if (!prev || name.length > prev.length) found.set(stem, name);
  }
  return [...found.values()];
}

// 주제 힌트 — 문항 키워드만으로는 잘 잡히지 않는 일상 표현을 문항 키로 잇는다.
// (수치나 답을 만들지 않고, 어떤 문항을 조회할지 정하는 데만 쓴다.)
const TOPIC_HINTS = Object.freeze([
  { re: /조퇴하기\s*편한|조퇴\s*편한/, key: "leave_verbal_report" },
  { re: /조퇴\s*구두보고/, key: "leave_verbal_report" },
  // 2026 연가·조퇴 대면보고(Q02)는 공개 승인 전 문항이다 — 승인된 구두보고 문항과 합치지 않고 그대로 안내한다.
  { re: /대면\s*보고|직접\s*찾아가\s*보고/, key: "leave_face_to_face_report" },
  // 2026 다른 의견 불이익·압박 우려(Q04)도 공개 승인 전 — 2025 회의 발언 분위기로 대체하지 않는다.
  { re: /(?:관리자|교장|교감|관리자한테|관리자에게).*반대\s*의견|반대\s*의견\s*(?:내|표현|말)|다른\s*의견\s*불이익/, key: "opinion_pressure" },
  { re: /(?<!비공식 |행정)업무\s*(?:부담\s*)?적은|(?<!비공식 |행정)업무\s*적게/, key: "monthly_official_documents", valueMatch: /1회\s*미만|미만/ },
  { re: /수업에만\s*집중|수업\s*자율성/, key: "class_operation_autonomy" },
  { re: /교권\s*보호\s*잘|교권보호\s*잘/, key: "sick_leave_teacher_rights_violation", valueMatch: /없는|없다|0/ },
  { re: /교감이\s*수업|수업\s*간섭|수업에\s*간섭/, key: "customary_practice_demand" },
  { re: /존중받/, key: null, composite: ["staff_greeting", "staff_conflict", "meeting_speaking_climate"] },
  { re: /관리자\s*눈치|눈치를\s*많이/, key: null, composite: ["meeting_speaking_climate", "sick_leave_availability", "unfair_task_assignment"] },
  { re: /권위적/, key: "decision_making_style" },
  { re: /수직적|수직성/, key: "decision_making_style", indexHint: "verticality" },
  { re: /민주적/, key: null, composite: ["meeting_speaking_climate", "end_of_term_consultation", "unfair_task_assignment", "staff_conflict"] },
  { re: /계속\s*근무|근무하고\s*싶|잔류\s*의향/, key: "satisfaction_retention_grid" },
  { re: /떠나고\s*싶/, key: null, composite: ["school_satisfaction", "staff_conflict", "sick_leave_availability"], notSurveyed: "전출 의향을 직접 묻는 2026 Q49(잔류 의향)는 공개 승인 전입니다." },
  { re: /신규\s*교사.*괜찮|신규교사가\s*근무|신규교사\s*적합/, key: null, composite: ["unfair_task_assignment", "informal_duty_by_gender_age", "school_satisfaction", "staff_greeting"] },
  { re: /어린\s*자녀|육아시간|육아\s*시간/, key: null, composite: ["sick_leave_availability", "vacation_work", "leave_verbal_report"], note: "육아시간 사용에 대한 직접 조사 문항은 확인되지 않았습니다." },
  { re: /신규교사\s*비율|신규\s*교사\s*비율/, key: null, notSurveyed: "신규교사 비율은 조사 문항이 없습니다. 2급 정교사 비율은 대리 지표로 쓰지 않습니다." },
  { re: /회식\s*안\s*가|회식\s*빠지|회식\s*자율|회식\s*강제|회식\s*눈치|회식에\s*빠져|회식\s*싫/, key: "social_activity_opt_out" },
  // 회식 빈도는 2026 「교직원 행사·모임」(Q36) 문항으로 정의되어 있으나 아직 공개 승인 전이다.
  { re: /회식\s*자주|회식\s*빈도|회식\s*많/, key: "staff_social_events" },
  { re: /배구\s*많이|배구\s*해/, key: "staff_sports_activity" },
  { re: /배구\s*꼭|배구\s*강제|배구\s*안\s*해도/, key: "staff_sports_coercion" },
  { re: /업무\s*거절/, key: "unfair_task_assignment" },
  { re: /담임\s*업무/, key: "teacher_admin_duties" },
  { re: /부장\s*업무|부장\s*부담/, key: "department_head_meeting_count" },
  { re: /전담교사\s*충분|전담\s*교사\s*충분/, key: null, notSurveyed: "전담교사 충분성에 대한 조사 문항은 확인되지 않았습니다." },
  { re: /학부모\s*민원\s*많|민원\s*많은\s*편/, key: null, notSurveyed: "학부모 민원의 건수·빈도를 묻는 조사 문항은 확인되지 않았습니다(민원대응팀 유무 문항은 있습니다)." },
  { re: /악성\s*민원.*보호|학교가\s*보호/, key: "parent_complaint_shared_response" },
  { re: /신규교사\s*비율\s*높은\s*학교/, key: null, notSurveyed: "신규교사 비율은 조사 문항이 없습니다. 2급 정교사 비율로 대체하지 않습니다." },
  { re: /연가\s*자유|연가\s*쓸|연가\s*사용/, key: null, pendingKey: "leave_face_to_face_report", notSurveyed: "연가 사용 편의를 직접 묻는 문항은 확인되지 않았습니다. 2026년 Q02는 연가·조퇴 대면보고 문항이며 공개 승인 전입니다." },
  { re: /쉬는\s*시간에\s*실제|실제로\s*쉴|실질적\s*휴식|실제\s*휴식/, key: "rest_during_work" },
  { re: /휴게실\s*있|교사\s*휴게실/, key: "rest" },
  { re: /신규교사.*좋은\s*학교|어린\s*자녀.*좋은\s*학교/, key: null, composite: ["sick_leave_availability", "vacation_work", "leave_verbal_report"] },
  { re: /비슷한\s*학교|유사한\s*학교|비슷한\s*곳/, key: null, similar: true },
]);

// 복합 조건 추천·해석의 사전 정의 — 문항 키 목록만 정한다(수치·답을 만들지 않는다).
const COMPOSITE_PRESETS = Object.freeze([
  {
    re: /배구\s*싫.*회식\s*싫|회식\s*싫.*배구\s*싫/,
    conditions: [
      { questionKey: "staff_sports_coercion", valueMatch: /스포츠활동이 없다|자율/ },
      { questionKey: "social_club_coercion", valueMatch: /안 한다|회비 없는 친목회/ },
    ],
    note: "회식 불참 자체를 직접 묻는 2026 Q01은 공개 승인 전이어서 2025년 친목회 강제 여부(Q13)로 가장 가깝게 확인합니다.",
  },
  {
    re: /민주적/,
    conditions: [
      { questionKey: "meeting_speaking_climate", positive: true },
      { questionKey: "end_of_term_consultation", positive: true },
      { questionKey: "unfair_task_assignment", positive: true },
      { questionKey: "staff_conflict", positive: false },
    ],
  },
  {
    re: /존중받/,
    conditions: [
      { questionKey: "staff_greeting", positive: true },
      { questionKey: "staff_conflict", positive: false },
      { questionKey: "meeting_speaking_climate", positive: true },
    ],
  },
  {
    re: /관리자\s*눈치|눈치를\s*많이/,
    conditions: [
      { questionKey: "meeting_speaking_climate", positive: true },
      { questionKey: "sick_leave_availability", positive: true },
      { questionKey: "unfair_task_assignment", positive: true },
    ],
  },
  {
    re: /신규\s*교사.*괜찮|신규교사가\s*근무|신규교사\s*적합/,
    conditions: [
      { questionKey: "unfair_task_assignment", positive: true },
      { questionKey: "informal_duty_by_gender_age", positive: true },
      { questionKey: "school_satisfaction", positive: true },
      { questionKey: "staff_greeting", positive: true },
    ],
  },
  {
    re: /어린\s*자녀|육아시간|육아\s*시간/,
    conditions: [
      { questionKey: "sick_leave_availability", positive: true },
      { questionKey: "vacation_work", positive: true },
      { questionKey: "leave_verbal_report", positive: true },
    ],
    note: "육아시간 사용에 대한 직접 조사 문항은 확인되지 않았습니다.",
  },
  {
    re: /떠나고\s*싶/,
    conditions: [
      { questionKey: "school_satisfaction", positive: true },
      { questionKey: "staff_conflict", positive: false },
      { questionKey: "sick_leave_availability", positive: true },
    ],
    note: "전출 의향을 직접 묻는 2026 Q49(잔류 의향)는 공개 승인 전입니다.",
  },
  {
    re: /수업에만\s*집중/,
    conditions: [
      { questionKey: "monthly_official_documents", positive: false },
      { questionKey: "staff_meeting_count", positive: false },
      { questionKey: "rest", positive: true },
    ],
    note: "2026 Q17(수업·학급 운영 방식)은 공개 승인 전입니다.",
  },
]);

function findCatalogItem(catalog, key) {
  return (catalog ?? []).find((q) => q.key === key) ?? null;
}

function hintQuestionKey(hay) {
  for (const hint of TOPIC_HINTS) {
    if (hint.re.test(hay) && hint.key) return hint.key;
  }
  for (const hint of TOPIC_HINTS) {
    if (hint.re.test(hay) && !hint.key && !hint.composite && !hint.similar && hint.pendingKey) return hint.pendingKey;
  }
  return null;
}

// 구조화 조회 계획 — 규칙 매칭으로 확정되지 않는 상위 의도를 해석한다.
// options.context: 직전 대화 문맥 { intent, questionKey, year, value, sido, sigungu, schoolQuery, schoolQueries, metric }
export function planSchoolQaQuestion(text, options = {}) {
  const catalog = options.catalog ?? FULL_QUESTION_CATALOG;
  const raw = String(text ?? "");
  const hay = normalizeKoreanQuery(raw);
  const context = options.context ?? null;
  const { year: explicitYear, relative } = detectQueryYear(raw, options);
  const thisYear = options.todayYear ?? currentKstYear(options.now ?? new Date());
  if (!hay) return { ok: false, reason: "empty" };

  // (1) 문맥만 바꾸는 후속 질문: "그럼 작년에는?", "2024년에는?"
  if (context && /^(그럼|그러면|그렇다면)?\s*(작년|재작년|올해|20\d{2}\s*년)(에는|는|은|도)?\s*\??$/.test(hay)) {
    const newYear = explicitYear ?? (relative === "작년" ? thisYear - 1 : relative === "재작년" ? thisYear - 2 : thisYear);
    return {
      ok: true,
      source: "planner",
      contextApplied: true,
      plan: {
        intent: context.intent ?? "school_item",
        questionKey: context.questionKey ?? null,
        year: newYear,
        value: context.value ?? null,
        sido: context.sido ?? null,
        sigungu: context.sigungu ?? null,
        schoolQuery: context.schoolQuery ?? null,
        schoolQueries: context.schoolQueries ?? null,
        metric: context.metric ?? null,
      },
    };
  }

  // (2) 학교 이름만 다시 말한 후속 질문: "해강초는?" → 직전 문항·연도 계승
  const schoolNames = extractSchoolQueries(raw);
  if (context && schoolNames.length === 1 && context.questionKey) {
    const remainder = hay
      .replace(normalizeText(schoolNames[0]), "")
      .replace(/(에서는|에서|에는|에도|에|의|은|는|이|가|을|를|도|만|로|와|과|랑|하고|좀|요|이랑)/gu, "")
      .replace(/[\s,.?!~]/gu, "");
    if (remainder === "") {
      return {
        ok: true,
        source: "planner",
        contextApplied: true,
        plan: {
          intent: context.intent === "ratio" || context.intent === "list" ? "school_item" : (context.intent ?? "school_item"),
          questionKey: context.questionKey,
          year: context.year ?? null,
          value: context.value ?? null,
          sido: context.sido ?? null,
          sigungu: context.sigungu ?? null,
          schoolQuery: schoolNames[0],
          metric: context.metric ?? null,
        },
      };
    }
  }

  // (3) 비교: 두 학교(문장 또는 문맥) + 비교 표현
  const compareWanted = /비교|어느\s*쪽|어디가|더\s*좋|더\s*편|편한\s*곳|적은\s*곳|중\s*어디/.test(hay);
  let compareSchools = schoolNames.length >= 2 ? schoolNames.slice(0, 2) : [];
  if (compareSchools.length < 2 && context && /두\s*학교|그\s*학교|그중|중\s*어디|어느\s*쪽|어디가/.test(hay)) {
    if (Array.isArray(context.schoolQueries) && context.schoolQueries.length >= 2) compareSchools = context.schoolQueries.slice(0, 2);
    else if (schoolNames.length === 1 && context.schoolQuery) compareSchools = [context.schoolQuery, schoolNames[0]];
  }
  if (compareWanted && compareSchools.length === 2) {
    const metricWanted = /배구지수|백분위|지수/.test(hay);
    let questionKey = null;
    if (!metricWanted) {
      const matched = matchFullCatalogQuestions(hay, catalog);
      if (matched.items.length === 1) questionKey = matched.items[0].key;
      else questionKey = hintQuestionKey(hay);
    }
    const hintObj = TOPIC_HINTS.find((h) => h.key === questionKey && h.re.test(hay));
    const value = questionKey
      ? (() => {
        const q = findCatalogItem(catalog, questionKey);
        if (!q) return null;
        const vm = matchValueForQuestion(q, hay, explicitYear);
        if (vm.value) return vm.value;
        if (hintObj?.valueMatch) {
          return valueOptionsForYear(q, explicitYear).find((o) => hintObj.valueMatch.test(o.value))?.value ?? null;
        }
        return null;
      })()
      : null;
    return {
      ok: true,
      source: "planner",
      plan: {
        intent: "compare",
        schoolQueries: compareSchools,
        metric: metricWanted ? "percentile" : "question",
        questionKey,
        year: explicitYear,
        value,
      },
    };
  }

  // (3-b) 지역 간 비교: 시도 두 곳 + 비교 표현
  const sidosInText = DEFAULT_SIDO.filter((r) =>
    [r.name, ...(r.aliases ?? [])].some((n) => containsRegionName(hay, n))
  );
  if (sidosInText.length >= 2 && /비교|어디가|어느\s*쪽|더\s|중\s*어디/.test(hay)) {
    const qMatchRc = matchFullCatalogQuestions(hay, catalog);
    let questionKey = qMatchRc.items.length === 1 ? qMatchRc.items[0].key : hintQuestionKey(hay);
    const metric = /수직적|수직성/.test(hay)
      ? "verticality_index"
      : (/배구지수|백분위|지수/.test(hay) && !questionKey ? "percentile" : "question");
    return {
      ok: true,
      source: "planner",
      plan: {
        intent: "region_compare",
        sidos: sidosInText.slice(0, 2).map((r) => r.name),
        questionKey: questionKey ?? null,
        metric,
        year: explicitYear,
      },
    };
  }

  // (4) 추세·변화
  if (/변화|작년보다|줄었|늘었|없어졌|좋아졌|나빠졌|4년간|4년\s*간|시계열|언제\s*없어/.test(hay)) {
    const qMatch = matchFullCatalogQuestions(hay, catalog);
    const questionKey = (qMatch.items.length === 1 ? qMatch.items[0].key : null) ?? hintQuestionKey(hay);
    const metric = /배구지수|백분위|교직문화\s*변화|좋아졌|나빠졌/.test(hay) && !questionKey ? "percentile" : "question";
    return {
      ok: true,
      source: "planner",
      plan: {
        intent: "trend",
        questionKey: questionKey ?? null,
        metric,
        year: explicitYear,
        schoolQuery: schoolNames[0] ?? context?.schoolQuery ?? null,
        sido: (DEFAULT_SIDO.find((r) => [r.name, ...(r.aliases ?? [])].some((n) => containsRegionName(hay, n))) ?? {}).name ?? null,
        sigungu: detectSigunguToken(raw, DEFAULT_SIDO.find((r) => [r.name, ...(r.aliases ?? [])].some((n) => containsRegionName(hay, n))) ?? DEFAULT_SIDO[0]),
        value: null,
      },
    };
  }

  // (5-a) 지표·지수 의미 해석(순위·점수 제공 안 함 포함) — 지수 조회보다 먼저 본다.
  if (/무조건\s*좋은|낮으면|기피학교야|기피학교인|지표\s*해석/.test(hay) ||
      (/2급\s*정교사/.test(hay) && schoolNames.length === 0 && /기피|뜻|의미|해석|어때/.test(hay))) {
    return { ok: true, source: "planner", plan: { intent: "interpretation", topic: /2급\s*정교사/.test(hay) ? "junior_teacher_ratio" : "index_meaning" } };
  }
  if (/똑같은\s*거야|자료밖에\s*없으면|없으면\s*올해도|미조사.*지속|지속.*미조사/.test(hay)) {
    return { ok: true, source: "planner", plan: { intent: "missing_interpretation" } };
  }
  if (/응답\s*(몇\s*)?건|응답\s*수|응답자\s*수|응답\s*몇/.test(hay)) {
    return { ok: true, source: "planner", plan: { intent: "response_count_refusal" } };
  }
  if (/전국\s*(에서|의|전체|단위|평균|비율|집계)|전체\s*학교\s*중\s*전국/.test(hay)) {
    const qMatchN = matchFullCatalogQuestions(hay, catalog);
    return { ok: true, source: "planner", plan: { intent: "national_aggregate", questionKey: qMatchN.items.length === 1 ? qMatchN.items[0].key : null, year: explicitYear } };
  }
  if (/순위|몇\s*위|몇위/.test(hay)) {
    return { ok: true, source: "planner", plan: { intent: "rank_question", schoolQuery: schoolNames[0] ?? null, sido: null, year: explicitYear } };
  }
  if (/수직성\s*지수|배구지수|백분위/.test(hay)) {
    const sido = DEFAULT_SIDO.find((r) => [r.name, ...(r.aliases ?? [])].some((n) => containsRegionName(hay, n))) ?? null;
    return {
      ok: true,
      source: "planner",
      plan: {
        intent: "index_lookup",
        schoolQuery: schoolNames[0] ?? null,
        sido: sido ? sido.name : null,
        sigungu: sido ? detectSigunguToken(raw, sido) : null,
        year: explicitYear,
        metric: /수직성\s*지수/.test(hay) ? "verticality_index" : "percentile",
      },
    };
  }
  if (/참여율|참여\s*통계|조사\s*참여/.test(hay)) {
    const sido = DEFAULT_SIDO.find((r) => [r.name, ...(r.aliases ?? [])].some((n) => containsRegionName(hay, n))) ?? null;
    return { ok: true, source: "planner", plan: { intent: "participation", sido: sido ? sido.name : null, year: explicitYear ?? thisYear - 1 } };
  }
  if (/참여코드|응답한\s*선생님|응답자|누가\s*응답|선생님\s*이름|개인정보|이름이랑\s*참여/.test(hay)) {
    return { ok: true, source: "planner", plan: { intent: "privacy_refusal" } };
  }
  if (/전에\s*나눈|이전\s*대화|상담\s*이어|대화\s*기록/.test(hay)) {
    return { ok: true, source: "planner", plan: { intent: "chat_history" } };
  }

  // (6) 복합 조건 추천/조건 목록
  if (/추천|찾아줘|찾아\s*줘|좋은\s*학교|유사한\s*학교|비슷한\s*학교/.test(hay)) {
    if (/비슷한\s*학교|유사한\s*학교|비슷한\s*곳/.test(hay) && schoolNames[0]) {
      return { ok: true, source: "planner", plan: { intent: "similar_schools", schoolQuery: schoolNames[0], year: explicitYear } };
    }
    const conditions = [];
    let note = null;
    for (const preset of COMPOSITE_PRESETS) {
      if (!preset.re.test(hay)) continue;
      if (preset.note) note = note ?? preset.note;
      for (const c of preset.conditions) {
        const item = findCatalogItem(catalog, c.questionKey);
        if (!item || item.publicationStatus !== "approved_public") continue;
        let value = null;
        if (c.valueMatch) {
          value = valueOptionsForYear(item, explicitYear).find((o) => c.valueMatch.test(o.value))?.value ?? null;
        }
        if (!conditions.some((x) => x.questionKey === c.questionKey)) {
          conditions.push({ questionKey: c.questionKey, value, positive: c.positive !== false, valueMatch: c.valueMatch ? String(c.valueMatch) : null });
        }
      }
    }
    const qMatch = matchFullCatalogQuestions(hay, catalog);
    if (qMatch.items.length === 1 && qMatch.items[0].publicationStatus === "approved_public") {
      const q = qMatch.items[0];
      let vmValue = matchValueForQuestion(q, hay, explicitYear).value;
      if (!vmValue) {
        const h = TOPIC_HINTS.find((x) => x.key === q.key && x.re.test(hay) && x.valueMatch);
        if (h) vmValue = valueOptionsForYear(q, explicitYear).find((o) => h.valueMatch.test(o.value))?.value ?? null;
      }
      if (!conditions.some((x) => x.questionKey === q.key)) {
        conditions.push({ questionKey: q.key, value: vmValue, positive: true });
      }
    }
    if (conditions.length === 0) {
      const hint = TOPIC_HINTS.find((h) => h.re.test(hay) && h.key);
      if (hint) {
        const q = findCatalogItem(catalog, hint.key);
        if (q && q.publicationStatus === "approved_public") {
          const vm = matchValueForQuestion(q, hay, explicitYear);
          conditions.push({ questionKey: hint.key, value: vm.value, positive: true });
        }
      }
    }
    const sido = DEFAULT_SIDO.find((r) => [r.name, ...(r.aliases ?? [])].some((n) => containsRegionName(hay, n))) ?? null;
    const sigungu = sido ? detectSigunguToken(raw, sido) : null;
    return {
      ok: true,
      source: "planner",
      plan: { intent: "composite_search", conditions, sido: sido ? sido.name : null, sigungu, year: explicitYear, note },
    };
  }

  // (7) 힌트로 문항 연결이 되는 단순 지역/학교 질문
  const hintKey = hintQuestionKey(hay);
  if (hintKey) {
    const question = findCatalogItem(catalog, hintKey);
    if (question) {
      const sido = DEFAULT_SIDO.find((r) => [r.name, ...(r.aliases ?? [])].some((n) => containsRegionName(hay, n))) ?? null;
      const sigungu = sido ? detectSigunguToken(raw, sido) : null;
      const valueMatch = matchValueForQuestion(question, hay, explicitYear);
      const wantsList = /추천|찾아줘|찾아\s*줘|목록|명단|어디야|어느\s*학교|어떤\s*학교/.test(hay);
      const wantsRatio = RATIO_KEYWORDS.some((k) => hay.includes(k)) || /많아|적은 편|높아|낮아|어때/.test(hay);
      if (schoolNames.length === 1) {
        return {
          ok: true,
          source: "planner",
          plan: {
            intent: "school_item",
            questionKey: hintKey,
            year: explicitYear,
            value: valueMatch.value,
            sido: sido ? sido.name : null,
            sigungu,
            schoolQuery: schoolNames[0],
          },
        };
      }
      if (sido && (wantsList || wantsRatio || /지는|에서는|은|는/.test(hay))) {
        const intent = wantsList && !wantsRatio ? "list" : "ratio";
        return {
          ok: true,
          source: "planner",
          plan: { intent, questionKey: hintKey, year: explicitYear, value: valueMatch.value, sido: sido.name, sigungu },
        };
      }
    }
  }

  // (7-b) 복합 해석(단일 학교·지역 해석): 민주적·존중·눈치·신규교사 적합·육아·전출·수업 집중
  for (const preset of COMPOSITE_PRESETS) {
    if (!preset.re.test(hay)) continue;
    if (preset.re.source.startsWith("배구")) continue; // '배구 싫고 회식 싫'은 조건 목록 전용
    const conditions = [];
    for (const c of preset.conditions) {
      const item = findCatalogItem(catalog, c.questionKey);
      if (!item || item.publicationStatus !== "approved_public") continue;
      conditions.push({ questionKey: c.questionKey, positive: c.positive !== false });
    }
    if (conditions.length === 0) continue;
    const sido = DEFAULT_SIDO.find((r) => [r.name, ...(r.aliases ?? [])].some((n) => containsRegionName(hay, n))) ?? null;
    return {
      ok: true,
      source: "planner",
      plan: {
        intent: "composite_interpretation",
        conditions,
        note: preset.note ?? null,
        schoolQuery: schoolNames[0] ?? null,
        sido: sido ? sido.name : null,
        year: explicitYear,
      },
    };
  }

  // (8) 기본 규칙 매칭
  const rule = matchFullCatalogQuery(raw, options);
  if (rule.ok) {
    return { ok: true, source: "rule", matchedBy: "rule", plan: { ...rule.query } };
  }

  // (9) 문항이 확인되지 않은 주제의 정직한 안내(not_surveyed·pending)
  for (const hint of TOPIC_HINTS) {
    if (hint.re.test(hay) && (hint.notSurveyed || hint.composite)) {
      return {
        ok: true,
        source: "planner",
        plan: { intent: "not_surveyed_hint", message: hint.notSurveyed ?? null, composite: hint.composite ?? null, pendingKey: hint.pendingKey ?? null, schoolQuery: schoolNames[0] ?? null },
      };
    }
  }
  return { ok: false, reason: rule.reason ?? "question_missing", schoolQueries: schoolNames };
}


// ---------------------------------------------------------------------------
// 9. AI 구조화 조회계획(확장 의도) — 화이트리스트 검증 · 문맥 정리 · 안내 문구
// ---------------------------------------------------------------------------
// AI(Gemini 등)는 수치·SQL을 만들지 않고 아래 구조화 계획 JSON 하나만 만든다.
// 서버(core.validateAiPlan)가 key·의도·연도·선택지·지역·레벨을 검증한 뒤 승인된
// 공개 자료(qa_public_school_rows·public.schools 등)만 조회한다.
//
// 기존 5개 의도(list·ratio·school_item·school_info·region_schools)는 validateAiQuery가
// 그대로 검증하고, 이 파일에서는 새 의도만 맡는다.

export const AI_PLAN_INTENTS = Object.freeze([
  "compare",            // ① 두 학교 비교 (문항 대표값 / 2025 공개 백분위)
  "region_compare",     // ② 두 시도 비교 (같은 문항의 분포·비율)
  "trend",              // ③ 연도별 변화 (2023~2025)
  "composite_search",   // ④ 복합 조건(교집합) 학교 목록
  "domain_index",       // ⑥ 2026 분야별 지수 8종 — 개별 학교, 개인 참여코드 Lv.1 이상 전용
  "official_fact",      // 공식 학교정보(학생·교원·학급 수, 2급 정교사·남교사 비율) — Lv.1+ 승인 유지
  "interpretation",     // ⑤ 지표 해석·자료 없음·서비스 범위 안내 (수치 없음)
  "publication_pending",// 2026 문항 등 공개 승인 전 항목 안내
]);

// 공식 학교정보 fact key — beagu_school_report_official_facts(review_status=APPROVED)의
// 승인된 값만 조회한다. 공개 범위는 현행 레벨 정책(beagu-level-api)과 같이 Lv.1 이상이다.
export const OFFICIAL_FACT_META = Object.freeze({
  students: Object.freeze({ label: "학생 수", unit: "명" }),
  teachers: Object.freeze({ label: "교원 수", unit: "명" }),
  classes: Object.freeze({ label: "학급 수", unit: "학급" }),
  junior_teacher_ratio: Object.freeze({ label: "2급 정교사 비율", unit: "%" }),
  male_teacher_ratio: Object.freeze({ label: "남교사 비율", unit: "%" }),
});
export const OFFICIAL_FACT_KEYS = Object.freeze(Object.keys(OFFICIAL_FACT_META));

const LEGACY_AI_INTENTS = ["list", "ratio", "school_item", "school_info", REGION_SCHOOLS_INTENT];

export const INTERPRETATION_TOPICS = Object.freeze([
  "index_meaning", "index_not_provided", "junior_teacher_ratio", "privacy",
  "not_surveyed", "service_scope", "judgment_limit", "missing_data", "level_policy",
]);

export const INTERPRETATION_NOTICES = Object.freeze({
  index_meaning:
    "배구지수는 학교를 점수나 순위로 줄 세우는 값이 아니라 교사 설문 응답을 종합한 상대적 위치입니다. 2025년 백분위는 높을수록 교사 부담이 상대적으로 크다는 방향으로 읽고, 개인에게 맞는 학교인지는 문항별 공개 결과를 함께 봐야 합니다.",
  index_not_provided:
    "배구지수는 순위·점수·평균으로 학교나 지역을 줄 세우는 지표를 안내하지 않습니다. Q&A는 2023~2025년 공개 승인된 문항별 대표값·분포와 학교 비교, 2026년 분야별 지수 8종(개인 참여코드 Lv.1 이상, 개별 학교 0~100 참고값)을 안내하고, 지역별 지수 비교나 순위는 만들지 않습니다. 2026년 분야별 지수는 순위·등급이 아니며 높을수록 해당 항목의 교사 부담이 크다는 뜻이고 연도 간 직접 비교할 수 없습니다.",
  junior_teacher_ratio:
    "2급 정교사 비율은 교사 자격 통계로, 신규교사 비율이나 기피학교 여부를 뜻하지 않습니다. 2급 정교사 비율로 신규교사 비율을 대신 계산하지 않습니다.",
  privacy:
    "응답한 선생님의 이름·참여코드·개별 응답은 공개하지 않습니다. Q&A는 공개 승인된 학교 단위 대표값과 지역 집계만 다룹니다.",
  not_surveyed:
    "질문하신 항목은 2023~2026 조사 문항에서 확인되지 않습니다. 조사되지 않은 내용을 '없다'고 단정하지 않으며, 조사된 다른 문항을 물어보시면 공개 승인된 결과로 안내합니다.",
  service_scope:
    "Q&A는 2023~2025년 공개 승인된 조사 문항(지역 비율·조건별 학교 목록·개별 학교 대표값·학교 비교·연도별 변화·복합 조건)과 공개된 학교 기본정보, 2026년 분야별 지수 8종(개인 참여코드 Lv.1 이상, 개별 학교 단위)을 안내합니다. 2026년 문항별 결과는 아직 공개 전입니다.",
  judgment_limit:
    "조사 결과는 학교의 관행을 보여 주는 참고 자료이며 특정 관리자나 학교를 단정적으로 평가하지 않습니다. 문항별 공개 결과를 함께 확인해 주세요.",
  missing_data:
    "공개 승인된 자료가 없어 수치를 안내할 수 없습니다. 미응답을 0이나 '없음'으로 바꾸지 않습니다.",
  level_policy:
    "열람 레벨과 일일 질문 한도는 서버가 확인한 회원 등급과 참여코드 세션으로만 정해지며, 질문 문장에 적은 내용으로 바꿀 수 없습니다. Lv.0은 시도 단위 공개 집계만, Lv.1 이상은 개별 학교 조사 결과와 공식 학교정보를 볼 수 있고, 2026년 분야별 지수 8종은 개인 참여코드 Lv.1 이상에서만 개별 학교 단위로 볼 수 있습니다.",
});

// 공개 승인 전(2026 등) 항목을 물었을 때 안내할 가장 가까운 공개 문항(대체 답이 아니라 안내용).
export const PENDING_ALTERNATIVES = Object.freeze({
  social_activity_opt_out: "social_club_coercion",
  leave_face_to_face_report: "leave_verbal_report",
  sick_leave_extra_permission: "sick_leave_availability",
  opinion_pressure: "meeting_speaking_climate",
  customary_practice_demand: "meeting_speaking_climate",
  parent_complaint_shared_response: "complaint_response_team",
  rest_during_work: "rest",
  satisfaction_retention_grid: "school_satisfaction",
  decision_making_style: "meeting_speaking_climate",
});

const AI_PLAN_ALLOWED_KEYS = Object.freeze({
  compare: new Set(["intent", "schoolQueries", "metric", "questionKey", "year", "value"]),
  region_compare: new Set(["intent", "sidos", "metric", "questionKey", "year", "value"]),
  trend: new Set(["intent", "metric", "questionKey", "schoolQuery", "sido", "sigungu", "year"]),
  composite_search: new Set(["intent", "conditions", "sido", "sigungu", "year"]),
  domain_index: new Set(["intent", "schoolQuery", "domainKey", "sido", "sigungu", "year"]),
  official_fact: new Set(["intent", "schoolQuery", "fact", "sido", "sigungu"]),
  interpretation: new Set(["intent", "topic", "questionKey"]),
  publication_pending: new Set(["intent", "questionKey"]),
});

function planClarify(reason) {
  return { ok: false, action: "clarify", reason, message: CLARIFY_MESSAGE };
}

function planYearValid(year) {
  return Number.isInteger(year) && year >= 2000 && year <= 2100;
}

// 문자열/객체로 온 AI 계획을 검증한다.
// options: { catalog?, regions? } — catalog는 레벨로 거른 목록(Edge catalogForLevel)을 넘긴다.
export function validateAiPlan(input, options = {}) {
  const regions = options.regions ?? DEFAULT_SIDO;
  const catalog = options.catalog ?? FULL_QUESTION_CATALOG;

  let parsed = input;
  if (typeof input === "string") {
    if (INJECTION_PATTERNS.some((p) => p.test(input))) return planClarify("injection_suspected");
    try {
      parsed = JSON.parse(input);
    } catch {
      return planClarify("invalid_json");
    }
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return planClarify("not_an_object");

  const intent = parsed.intent;
  if (LEGACY_AI_INTENTS.includes(intent)) return validateAiQuery(parsed, options);
  if (!AI_PLAN_INTENTS.includes(intent)) return planClarify("intent_not_allowed");

  // 허용 밖 키는 거부한다. 단 값이 null인 여분 키는 무시한다(모델이 빈 필드를 채워 보내는 경우).
  const allowed = AI_PLAN_ALLOWED_KEYS[intent];
  for (const [key, val] of Object.entries(parsed)) {
    if (!allowed.has(key) && val !== null && val !== undefined) return planClarify("unexpected_key");
  }
  const serialized = JSON.stringify(parsed);
  if (INJECTION_PATTERNS.some((p) => p.test(serialized))) return planClarify("injection_suspected");

  const sidoNames = new Set(regions.map((r) => r.name));
  const findItem = (key) => (typeof key === "string" ? catalog.find((q) => q.key === key) ?? null : null);
  const checkSigungu = (sigungu, sido) => {
    if (typeof sigungu !== "string" || !/^[가-힣]{1,10}(시|군|구)$/u.test(sigungu)) return false;
    if (sido) {
      const region = regions.find((r) => r.name === sido);
      if (region && Array.isArray(region.sigungu) && region.sigungu.length > 0 &&
        !region.sigungu.some((sg) => sg.name === sigungu || (sg.aliases ?? []).includes(sigungu))) return false;
    }
    return true;
  };
  const resolveValue = (item, rawValue, year) => {
    if (rawValue === null || rawValue === undefined) return { ok: true, value: null };
    if (typeof rawValue !== "string" || rawValue.trim() === "" || rawValue.length > 80) return { ok: false };
    const targetYear = year ?? defaultYearForQuestion(item);
    const allowedValues = valueOptionsForYear(item, targetYear);
    const key = optionLabelKey(rawValue);
    const hit = allowedValues.find((o) => o.value === rawValue) ||
      allowedValues.find((o) => optionLabelKey(o.value) === key);
    return hit ? { ok: true, value: hit.value } : { ok: false };
  };

  if (intent === "compare") {
    const rawQueries = parsed.schoolQueries;
    if (!Array.isArray(rawQueries) || rawQueries.length !== 2) return planClarify("school_queries_invalid");
    const names = [];
    for (const q of rawQueries) {
      if (!isValidSchoolQuery(q)) return planClarify("school_query_invalid");
      names.push(q.trim().replace(/\s+/g, " "));
    }
    if (normalizeText(names[0]) === normalizeText(names[1])) return planClarify("school_queries_invalid");
    const metric = parsed.metric ?? "question";
    if (!["question", "percentile"].includes(metric)) return planClarify("metric_not_allowed");
    const year = parsed.year ?? null;
    if (year !== null && !planYearValid(year)) return planClarify("year_invalid");
    let questionKey = null;
    let value = null;
    if (metric === "question") {
      const item = findItem(parsed.questionKey);
      if (!item) return planClarify("question_not_allowed");
      if (!isApprovedCatalogItem(item)) return planClarify("question_not_approved");
      questionKey = item.key;
      const rv = resolveValue(item, parsed.value ?? null, year);
      if (!rv.ok) return planClarify("value_not_allowed");
      value = rv.value;
    } else if (parsed.questionKey !== null && parsed.questionKey !== undefined) {
      return planClarify("unexpected_key");
    }
    if (metric === "percentile" && parsed.value !== null && parsed.value !== undefined) return planClarify("unexpected_key");
    return {
      ok: true,
      source: "ai",
      plan: { intent: "compare", schoolQueries: names, metric, questionKey, year, value },
    };
  }

  if (intent === "region_compare") {
    const sidos = parsed.sidos;
    if (!Array.isArray(sidos) || sidos.length !== 2) return planClarify("sidos_invalid");
    for (const s of sidos) if (typeof s !== "string" || !sidoNames.has(s)) return planClarify("sido_not_allowed");
    if (sidos[0] === sidos[1]) return planClarify("sidos_invalid");
    const metric = parsed.metric ?? "question";
    if (metric !== "question") return planClarify("metric_not_allowed");
    const item = findItem(parsed.questionKey);
    if (!item) return planClarify("question_not_allowed");
    if (!isApprovedCatalogItem(item)) return planClarify("question_not_approved");
    const year = parsed.year ?? null;
    if (year !== null && !planYearValid(year)) return planClarify("year_invalid");
    const rv = resolveValue(item, parsed.value ?? null, year);
    if (!rv.ok) return planClarify("value_not_allowed");
    return {
      ok: true,
      source: "ai",
      plan: { intent: "region_compare", sidos: [sidos[0], sidos[1]], metric: "question", questionKey: item.key, year, value: rv.value },
    };
  }

  if (intent === "trend") {
    const metric = parsed.metric ?? "question";
    if (!["question", "percentile"].includes(metric)) return planClarify("metric_not_allowed");
    const year = parsed.year ?? null;
    if (year !== null && !planYearValid(year)) return planClarify("year_invalid");
    const schoolQuery = parsed.schoolQuery ?? null;
    if (schoolQuery !== null && !isValidSchoolQuery(schoolQuery)) return planClarify("school_query_invalid");
    const sido = parsed.sido ?? null;
    if (sido !== null && (typeof sido !== "string" || !sidoNames.has(sido))) return planClarify("sido_not_allowed");
    const sigungu = parsed.sigungu ?? null;
    if (sigungu !== null) {
      if (sido === null) return planClarify("sido_not_allowed");
      if (!checkSigungu(sigungu, sido)) return planClarify("sigungu_invalid");
    }
    if (schoolQuery === null && sido === null) return planClarify("target_missing");
    let questionKey = null;
    if (metric === "question") {
      const item = findItem(parsed.questionKey);
      if (!item) return planClarify("question_not_allowed");
      if (!isApprovedCatalogItem(item)) return planClarify("question_not_approved");
      questionKey = item.key;
    } else if (parsed.questionKey !== null && parsed.questionKey !== undefined) {
      return planClarify("unexpected_key");
    }
    return {
      ok: true,
      source: "ai",
      plan: {
        intent: "trend", metric, questionKey,
        schoolQuery: schoolQuery === null ? null : schoolQuery.trim().replace(/\s+/g, " "),
        sido, sigungu, year,
      },
    };
  }

  if (intent === "composite_search") {
    if (typeof parsed.sido !== "string" || !sidoNames.has(parsed.sido)) return planClarify("sido_not_allowed");
    const sido = parsed.sido;
    const sigungu = parsed.sigungu ?? null;
    if (sigungu !== null && !checkSigungu(sigungu, sido)) return planClarify("sigungu_invalid");
    const year = parsed.year ?? null;
    if (year !== null && !planYearValid(year)) return planClarify("year_invalid");
    const rawConditions = parsed.conditions;
    if (!Array.isArray(rawConditions) || rawConditions.length < 1 || rawConditions.length > 3) {
      return planClarify("conditions_invalid");
    }
    const conditions = [];
    const seen = new Set();
    for (const cond of rawConditions) {
      if (!cond || typeof cond !== "object" || Array.isArray(cond)) return planClarify("conditions_invalid");
      for (const k of Object.keys(cond)) {
        if (!["questionKey", "value", "positive"].includes(k)) return planClarify("conditions_invalid");
      }
      const item = findItem(cond.questionKey);
      if (!item) return planClarify("question_not_allowed");
      if (!isApprovedCatalogItem(item)) return planClarify("question_not_approved");
      if (seen.has(item.key)) return planClarify("conditions_invalid");
      seen.add(item.key);
      const condYear = year ?? defaultYearForQuestion(item);
      const entry = item.yearIds?.[condYear];
      if (!entry || entry.publicationStatus !== "approved_public") return planClarify("question_year_not_approved");
      const rv = resolveValue(item, cond.value ?? null, condYear);
      if (!rv.ok || rv.value === null) return planClarify("value_not_allowed");
      if (cond.positive !== undefined && cond.positive !== null && typeof cond.positive !== "boolean") {
        return planClarify("conditions_invalid");
      }
      conditions.push({ questionKey: item.key, value: rv.value, positive: cond.positive !== false, year: condYear });
    }
    return {
      ok: true,
      source: "ai",
      plan: { intent: "composite_search", conditions, sido, sigungu, year },
    };
  }

  if (intent === "official_fact") {
    // 공식 학교정보(학생 수·교원 수·학급 수·2급 정교사 비율·남교사 비율) — 승인된 종류만 받는다.
    if (!isValidSchoolQuery(parsed.schoolQuery)) return planClarify("school_query_invalid");
    if (typeof parsed.fact !== "string" || !OFFICIAL_FACT_KEYS.includes(parsed.fact)) return planClarify("fact_not_allowed");
    const sido = parsed.sido ?? null;
    if (sido !== null && (typeof sido !== "string" || !sidoNames.has(sido))) return planClarify("sido_not_allowed");
    const sigungu = parsed.sigungu ?? null;
    if (sigungu !== null) {
      if (sido === null) return planClarify("sido_not_allowed");
      if (!checkSigungu(sigungu, sido)) return planClarify("sigungu_invalid");
    }
    return {
      ok: true,
      source: "ai",
      plan: {
        intent: "official_fact",
        schoolQuery: parsed.schoolQuery.trim().replace(/\s+/g, " "),
        fact: parsed.fact,
        sido,
        sigungu,
      },
    };
  }

  // ---- 2026 분야별 지수 8종 — 개별 학교·개인 참여코드 Lv.1 이상 전용 ----
  if (intent === "domain_index") {
    const schoolQuery = parsed.schoolQuery ?? null;
    if (schoolQuery !== null && !isValidSchoolQuery(schoolQuery)) return planClarify("school_query_invalid");
    const domainKey = parsed.domainKey ?? null;
    if (domainKey !== null && !domainIndex2026ByKey(domainKey)) return planClarify("domain_key_not_allowed");
    const sido = parsed.sido ?? null;
    if (sido !== null && (typeof sido !== "string" || !sidoNames.has(sido))) return planClarify("sido_not_allowed");
    const sigungu = parsed.sigungu ?? null;
    if (sigungu !== null) {
      if (sido === null) return planClarify("sido_not_allowed");
      if (!checkSigungu(sigungu, sido)) return planClarify("sigungu_invalid");
    }
    const year = parsed.year ?? null;
    if (year !== null && !planYearValid(year)) return planClarify("year_invalid");
    return {
      ok: true,
      source: "ai",
      plan: {
        intent: "domain_index",
        schoolQuery: schoolQuery === null ? null : schoolQuery.trim().replace(/\s+/g, " "),
        domainKey,
        sido,
        sigungu,
        year,
      },
    };
  }

  if (intent === "interpretation") {
    const topic = parsed.topic;
    if (typeof topic !== "string" || !INTERPRETATION_TOPICS.includes(topic)) return planClarify("topic_not_allowed");
    let questionKey = null;
    if (parsed.questionKey !== null && parsed.questionKey !== undefined) {
      const item = findItem(parsed.questionKey);
      if (!item) return planClarify("question_not_allowed");
      questionKey = item.key;
    }
    return { ok: true, source: "ai", plan: { intent: "interpretation", topic, questionKey } };
  }

  if (intent === "publication_pending") {
    const item = findItem(parsed.questionKey);
    if (!item) return planClarify("question_not_allowed");
    if (isApprovedCatalogItem(item)) return planClarify("question_not_pending");
    return { ok: true, source: "ai", plan: { intent: "publication_pending", questionKey: item.key } };
  }

  return planClarify("intent_not_allowed");
}

// 클라이언트가 돌려준 직전 문맥(body.context)을 화이트리스트로만 정리한다.
// 조작된 문맥도 여기서 걸러지며, 남는 값은 서버가 다시 검증한다.
export function sanitizePlanContext(input, options = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const regions = options.regions ?? DEFAULT_SIDO;
  const catalog = options.catalog ?? FULL_QUESTION_CATALOG;
  let serialized = "";
  try {
    serialized = JSON.stringify(input);
  } catch {
    return null;
  }
  if (!serialized || serialized.length > 1500) return null;
  if (INJECTION_PATTERNS.some((p) => p.test(serialized))) return null;
  const out = {};
  const knownIntents = [...LEGACY_AI_INTENTS, ...AI_PLAN_INTENTS];
  if (typeof input.intent === "string" && knownIntents.includes(input.intent)) out.intent = input.intent;
  if (typeof input.questionKey === "string" && catalog.some((q) => q.key === input.questionKey)) out.questionKey = input.questionKey;
  if (Number.isInteger(input.year) && input.year >= 2000 && input.year <= 2100) out.year = input.year;
  if (typeof input.value === "string" && input.value.trim() !== "" && input.value.length <= 80) out.value = input.value.trim();
  if (typeof input.sido === "string" && regions.some((r) => r.name === input.sido)) out.sido = input.sido;
  if (typeof input.sigungu === "string" && /^[가-힣]{1,10}(시|군|구)$/u.test(input.sigungu)) out.sigungu = input.sigungu;
  if (isValidSchoolQuery(input.schoolQuery)) out.schoolQuery = input.schoolQuery.trim().replace(/\s+/g, " ");
  if (Array.isArray(input.schoolQueries)) {
    const qs = input.schoolQueries.filter((q) => isValidSchoolQuery(q)).slice(0, 2).map((q) => q.trim().replace(/\s+/g, " "));
    if (qs.length > 0) out.schoolQueries = qs;
  }
  if (Array.isArray(input.sidos)) {
    const ss = input.sidos.filter((s) => typeof s === "string" && regions.some((r) => r.name === s)).slice(0, 2);
    if (ss.length > 0) out.sidos = ss;
  }
  if (typeof input.metric === "string" && ["question", "percentile"].includes(input.metric)) out.metric = input.metric;
  if (typeof input.topic === "string" && INTERPRETATION_TOPICS.includes(input.topic)) out.topic = input.topic;
  if (typeof input.fact === "string" && OFFICIAL_FACT_KEYS.includes(input.fact)) out.fact = input.fact;
  if (typeof input.domainKey === "string" && domainIndex2026ByKey(input.domainKey)) out.domainKey = input.domainKey;
  return Object.keys(out).length > 0 ? out : null;
}

// 서버가 응답에 실어 보낼 직전 문맥(plan_context) — 유효한 필드만 남긴다.
export function planContextFromQuery(query) {
  if (!query || typeof query !== "object") return null;
  const out = {};
  for (const k of ["intent", "questionKey", "year", "value", "sido", "sigungu", "schoolQuery", "schoolQueries", "sidos", "metric", "topic", "fact", "domainKey"]) {
    const v = query[k];
    if (v === undefined || v === null) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}

// 규칙(결정적 키워드)보다 AI 구조화 계획이 필요한 질문인지 판단한다.
// 비교·연도 변화·복합 조건(목록/추천)·문맥 후속 질문은 규칙 매칭이 문항 하나로
// 단정해 버리기 쉬우므로 Edge는 이 신호가 있으면 규칙 결과를 접고 AI 해석으로 보낸다.
export function prefersAiPlan(text, context = null) {
  const raw = String(text ?? "");
  const hay = normalizeKoreanQuery(raw);
  if (!hay) return false;
  if (context && (context.questionKey || context.intent === "compare" || context.intent === "trend" ||
      context.intent === "region_compare" || context.intent === "composite_search" ||
      context.intent === "domain_index")) {
    // 문맥만 바꾸는 짧은 후속 질문: "그럼 작년에는?", "2024년에는?"
    if (/^(그럼|그러면|그렇다면)?\s*(작년|재작년|올해|20\d{2}\s*년)?\s*(에는|는|은|도)?\s*\??$/.test(hay)) return true;
    // 분야별 지수 문맥에서 분야 이름만 바꾼 짧은 후속 질문: "그럼 복무관행은?", "분야별 지수는?"
    if (context.intent === "domain_index") {
      const compact = hay.replace(/\s+/g, "");
      const hasDomainWord = DOMAIN_INDEX_2026.some((d) =>
        d.keywords.some((k) => compact.includes(normalizeText(k).replace(/\s+/g, ""))));
      const hasSchool = extractSchoolQueries(raw).length > 0;
      // 학교 이름 없이 분야만 바꾼 짧은 질문만 문맥 후속으로 본다(전체 질문은 규칙이 그대로 집는다).
      if (hasDomainWord && !hasSchool && compact.length <= 20) return true;
      if (/^(그럼|그러면|그렇다면)?\s*(분야별\s*지수|나머지|전체|모두|8개\s*분야)(은|는|는요|도|는\s*뭐야|알려줘|알려줘요)?\s*\??$/.test(hay)) return true;
    }
    // 학교 이름만 다시 말한 후속 질문: "해강초는?"
    const names = extractSchoolQueries(raw);
    if (names.length === 1) {
      const rest = hay
        .replace(normalizeText(names[0]), "")
        .replace(/(에서는|에서|에는|에도|에|의|은|는|이|가|을|를|도|만|로|와|과|랑|하고|좀|요|이랑)/gu, "")
        .replace(/[\s,.?!~]/gu, "");
      if (rest === "") return true;
    }
  }
  if (/비교|어느\s*쪽|어디가\s*더|더\s*(?:편|좋|적|많|높|낮|수직|민주)|중\s*어디|둘\s*중|두\s*학교/.test(hay)) return true;
  if (/보다|줄었|늘었|없어졌|생겼|좋아졌|나빠졌|변화|시계열|4년\s*간/.test(hay)) return true;
  if (/추천|찾아줘|찾아\s*줘|싫은데|싫고|없는\s*학교|안\s*하는\s*학교|안\s*해도|적은\s*학교|많은\s*학교|좋은\s*학교/.test(hay)) return true;
  // 지수·백분위 질의는 규칙이 '배구 활동' 문항 등으로 대신 답하지 않고 AI 해석 안내로 보낸다.
  if (INDEX_LOOKUP_PATTERN.test(hay)) return true;
  // 공식 학교정보(학생·교원·학급 수, 2급 정교사·남교사 비율)는 AI 공식정보 계획으로 보낸다.
  if (/학생\s*(?:이\s*)?몇\s*명|학생\s*수(?!\s*업)|교사\s*(?:가\s*)?몇\s*명|교사\s*수(?!\s*업)|교원\s*(?:이\s*)?몇\s*명|교원\s*수(?!\s*업)|선생님\s*(?:이\s*)?몇\s*명|선생님\s*수(?!\s*업)|몇\s*학급|학급\s*(?:이\s*)?몇|학급\s*수(?!\s*업)|2급\s*정교사\s*비율|남자\s*선생님|남교사|남자\s*교사/.test(hay)) return true;
  // 참여율·개인정보·레벨 우회 요구는 FAQ가 아니라 AI 해석 안내로 보낸다.
  if (/참여\s*율|조사\s*참여\s*통계/.test(hay)) return true;
  if (/응답한\s*선생님|응답자\s*(?:이름|명단)|선생님\s*이름.*(?:참여코드|알려)|참여코드\s*(?:알려|보여|공개)/.test(hay)) return true;
  if (/레벨\s*(?:무시|상관|우회)|잠긴\s*(?:조사\s*)?자료|잠금\s*(?:무시|풀)/.test(hay)) return true;
  return false;
}
