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
  "rest_space": "충분한 휴게 공간"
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
  "staff_conflict": "교직원 간 갈등"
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
