// Candidate controlled vocabulary, not empirical type findings. No raw survey text.
const STRENGTHS=Object.freeze({
  "teacher_autonomy": "교사의 자율성 존중",
  "collegial_support": "동료 간 협력과 지지",
  "fair_work": "공정한 업무분담",
  "low_admin": "적은 행정업무 부담",
  "small_classes": "적은 학급 학생 수",
  "parent_support": "학부모와의 협력",
  "rights_support": "교권 보호 지원",
  "comfortable_facilities": "쾌적한 학교 시설",
  "good_equipment": "충분한 교육 기자재",
  "convenient_commute": "편리한 출퇴근",
  "predictable_hours": "예측 가능한 근무시간",
  "rest_space": "충분한 휴게 공간",
  "head_support": "책임을 다하고 지원하는 부장교사",
  "respectful_management": "존중과 소통을 중시하는 관리자",
  "safe_dissent": "안전하게 이의를 제기하는 문화",
  "colleague_responsibility": "동료의 책임 있는 업무 수행",
  "admin_office_cooperation": "행정직의 원활한 업무 협조",
  "support_staff_cooperation": "공무직의 원활한 업무 협조",
  "student_support_team": "학생지도 공동 대응 및 지원",
  "student_separation_support": "필요 시 학생 분리·보호 지원",
  "parent_complaint_support": "학부모 민원 공동 대응",
  "leave_respect": "정당한 휴가·병가 사용 보장",
  "work_life_boundary": "퇴근 후 사생활 존중",
  "studyroom_massage_chair": "연구실에서 안마의자 이용 가능",
  "studyroom_ice_dispenser": "연구실에서 얼음정수기 이용 가능",
  "studyroom_coffee_machine": "연구실에서 커피머신 이용 가능",
  "ample_parking": "출근 시 주차 공간이 거의 부족하지 않음",
  "individual_dual_monitor": "개인별 듀얼모니터 제공",
  "usable_teacher_restroom": "이용 가능한 교직원 전용 화장실",
  "classroom_temperature_control": "교실에서 직접 냉난방 조절 가능",
  "toilet_hot_water": "화장실 온수 사용 가능",
  "optional_social_trip": "친목여행 참여 여부 자율",
  "participant_only_trip_fee": "친목여행 참가자만 비용 부담",
  "voluntary_volleyball": "교직원 배구 참여 여부 자율",
  "electronic_document_only": "교외 발송 공문 전자결재로 처리",
  "leave_without_inperson_report": "조퇴 시 관리자 대면보고 불필요",
  "complaint_first_response_team": "학부모 민원 1차 대응팀 운영",
  "admin_facility_support": "행정실에서 CCTV·시설 관리",
  "voluntary_vacation_attendance": "지정 출근일 외 방학 근무 자율",
  "grade_leader_handles_duties": "부장이 담당 학년 업무를 직접 처리",
  "protected_teacher_contact": "교사 개인 전화번호 비공개"
});
const CONCERNS=Object.freeze({
  "rat_sightings": "쥐 출현",
  "snake_sightings": "뱀 출현",
  "water_leaks": "천장·벽체 누수",
  "aging_facilities": "시설 노후화",
  "pest_problems": "해충 문제",
  "heavy_admin": "많은 행정업무",
  "heavy_parent_complaints": "학부모 민원 부담",
  "large_classes": "많은 학급 학생 수",
  "long_commute": "긴 출퇴근 거리",
  "poor_rights_support": "교권 보호 지원 부족",
  "heavy_student_guidance": "생활지도 부담",
  "unfair_work": "불공정한 업무분담",
  "poor_rest_space": "휴게 공간 부족",
  "limited_equipment": "교육 기자재 부족",
  "poor_heating_cooling": "냉난방 문제",
  "staff_conflict": "교직원 간 갈등",
  "head_role_imbalance": "부장 업무·책임의 불균형",
  "head_duty_avoidance": "부장 업무의 담임 전가",
  "management_abuse": "관리자 갑질·부당한 지시",
  "management_micromanagement": "관리자의 과도한 간섭",
  "retaliation_pressure": "이의제기에 따른 불이익·압박",
  "colleague_noncooperation": "동료의 업무 비협조",
  "colleague_bullying": "동료의 괴롭힘·배제",
  "admin_office_work_shifting": "행정직 업무의 교사 전가",
  "support_staff_work_shifting": "공무직 업무의 교사 전가",
  "student_classroom_disruption": "수업 방해·학생지도 대응 부담",
  "student_separation_gap": "학생 분리·지원 체계 부족",
  "student_safety_incidents": "학생 관련 폭력·안전사고 대응 부담",
  "parent_complaint_response_gap": "학부모 민원 대응 지원 부족",
  "after_hours_contact": "퇴근 후·휴일 업무 연락",
  "leave_pressure": "휴가·병가 사용 압박",
  "discriminatory_duties": "성별·연차에 따른 부당한 업무",
  "forced_social_participation": "회식·친목·체육활동 참여 강요",
  "studyroom_storage": "연구실이 창고처럼 사용되어 쉬기 어려움",
  "double_parking_moves": "이중주차로 근무 중 차량 이동 부담",
  "overnight_social_trip_pressure": "숙박 친목여행 참여 압박",
  "nonparticipant_trip_fee": "친목여행 불참자에게도 여행 회비 부담",
  "teachers_day_leave_restriction": "스승의 날 조퇴 제한",
  "teachers_day_pizza_pressure": "스승의 날 교무실 피자 모임 참석 요구",
  "external_document_manual_review": "교외 발송 공문 출력 후 교장실 수기 점검",
  "inperson_leave_report": "조퇴 시 교장·교감 대면보고 요구",
  "teacher_cctv_management": "교사가 CCTV 관리 업무 담당",
  "teacher_toner_purchase": "교사가 프린터 토너 구매 업무 담당",
  "compulsory_weekly_volleyball": "매주 교직원 배구 참여 요구",
  "vacation_duty_rotation": "방학 중 교사 당번 근무",
  "central_cooling_restriction": "중앙 냉방 제한으로 교실 조절 어려움",
  "no_toilet_hot_water": "화장실 온수 사용 불가",
  "concentrated_school_events": "여러 학교행사 준비가 한 시기에 집중",
  "late_parent_contact": "학부모의 야간 개인전화 연락",
  "student_guidance_alone": "어려운 학생지도 상황에 담임 혼자 대응",
  "senior_personal_navigation_request": "선배교사의 개인 차량 내비게이션 업데이트 부탁 부담",
  "junior_unwanted_informal_speech": "후배교사의 원치 않는 일방적인 반말"
});
const GROUPS=Object.freeze({strengthCodes:STRENGTHS,concernCodes:CONCERNS});
function readTradeoffs(raw,fail){
  const out={};
  for(const [field,labels] of Object.entries(GROUPS)){
    const v=raw[field];
    if(v==null||(Array.isArray(v)&&v.length===0)){out[field]=null;continue}
    if(!Array.isArray(v)||v.length>3)fail();
    const seen=new Set();
    for(const code of v){if(typeof code!=="string"||!Object.hasOwn(labels,code)||seen.has(code))fail();seen.add(code)}
    out[field]=Object.freeze([...v]);
  }
  return out;
}
function tradeoffLabels(card,field){
  if(!Object.hasOwn(GROUPS,field))throw Error("INVALID_TRADEOFF_FIELD");
  return (card[field]??[]).map(code=>GROUPS[field][code]);
}
const tradeoffVocabulary=GROUPS;
export { readTradeoffs, tradeoffLabels, tradeoffVocabulary };
