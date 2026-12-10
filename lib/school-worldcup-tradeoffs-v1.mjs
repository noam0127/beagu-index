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
  "work_life_boundary": "퇴근 후 사생활 존중"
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
  "forced_social_participation": "회식·친목·체육활동 참여 강요"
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
export { readTradeoffs, tradeoffLabels };
