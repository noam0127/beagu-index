// Research-only response auditing. No cross-year score or approved membership.
// Whitelist observed closed response labels; never return free-text or school IDs.
// 2023/24 numeric code meaning is unverified, so keep raw code frequencies only.
const norm=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
const ordinal=Object.freeze({"① 전혀 그렇지 않다":"disagree_strong","② 그렇지 않다":"disagree","③ 보통이다":"neutral","④ 그렇다":"agree","⑤ 매우 그렇다":"agree_strong","⑥ 판단하기 어렵다":"unknown"});
const numeric=Object.freeze(Object.fromEntries(Array.from({length:6},(_,i)=>[String(i+1),"legacy_"+(i+1)])));
const legacy=(header)=>({header,labels:numeric,construct:"legacy_codebook_unverified"});
const field=(header,labels,construct)=>({header,labels,construct});
const specs={
  2023:{
    oral:legacy("3. 조퇴시 관리자에게 구두보고를 해야하는가?"),
    unfair:legacy("9. 학기초 업무분장에서 원칙없이 저연차 교사나 마음씨 좋은 교사가 고강도 업무를 맡는가?"),
    rest:legacy("11. 학교 근무 중 교사가 쉴 수 있는 곳이 있는가?"),
    lessons:legacy("14. 담임교사 일주일 평균시수를 선택해주세요."),
    documents:legacy("13. 담임교사가 기안하는 공문의 개수를 선택 해주세요. (★한달 평균)")
  },
  2024:{
    oral:legacy("2. 조퇴시 관리자에게 구두보고를 하는가?"),
    unfair:legacy("9. 학기초 업무분장에서 원칙없이 전입교사, 저연차 교사, 마음씨 좋은 교사가 고강도 업무를 맡는가?"),
    rest:legacy("11. 학교 근무 중 교사가 쉴 수 있는 곳이 있는가?"),
    lessons:legacy("14. 담임교사의 실제 일주일 평균시수를 선택해주세요.(고학년 기준)"),
    documents:legacy("13. 담임교사가 기안하는 공문의 개수를 선택 해주세요. (★한달 평균)")
  },
  2025:{
    oral:field("1. [조퇴 구두보고 강제여부] 조퇴 시 관리자에게 구두보고를 하는가?",{"① 그런 일이 존재한다는 게 믿을 수 없다":"absent","② 나는 하지 않는데 가끔 누가 한다(자율)":"voluntary_some","③ 모두 하는 편이다(자율)":"voluntary_common","④ 안 하면 누가 하라고 시킨다(강요)":"pressure","⑤ 구두보고 없이 조퇴할 수 없다(강요)":"required"},"early_leave_reporting_practice"),
    unfair:field("11. [비합리적 업무분장] 원칙없이 신규·저연차 교사가 고강도 업무를 맡는가?",{"① 원칙이 분명하고 지켜진다":"rules_observed","② 원칙은 있으나 지켜지지 않는다":"rules_not_observed","③ 원칙이 없다":"no_rules","④ 원칙이 없이 소수에 의해 정해진다":"minority_control","⑤ 힘없는 신규·저연차가 기피 업무를 당연히 맡는다":"targeted_assignment"},"assignment_rules_and_practice"),
    rest:field("20. [교사 휴식여건] 교내에 교사가 쉴 수 있는 곳이 있는가?",{"① 학년연구실 외 다양한 공간이 있다":"various_spaces","② 모든 학년에 연구실이 있다":"all_grade_rooms","③ 일부 학년에만 연구실이 있다":"some_grade_rooms","④ 연구실이 있으나 창고 수준이다":"poor_grade_rooms","⑤ 늘봄교실로 인해 교실에서도 쉴 수 없다":"classroom_rest_unavailable"},"rest_space_conditions"),
    lessons:field("7. [담임교사 평균시수] 담임교사의 실제 주당 평균 시수는 얼마인가?",{"① 19시간 이하":"le19","② 20시간":"eq20","③ 21시간":"eq21","④ 22시간":"eq22","⑤ 23시간 이상":"ge23"},"average_homeroom_lessons"),
    documents:field("15. [담임교사 공문량] 담임교사가 한 달 평균 기안하는 공문 수는 몇 회인가?",{"① 1회미만":"lt1","② 1회":"eq1","③ 2~3회":"2to3","④ 4~5회":"4to5","⑤ 6회 이상":"ge6"},"average_homeroom_documents"),
    satisfaction:field("17. [학교 만족도] 학교 만족도는 어느 정도인가?",{"① ★★★★★ (매우 만족)":"satisfied_strong","② ★★★★☆":"satisfied","③ ★★★☆☆":"neutral","④ ★★☆☆☆":"dissatisfied","⑤ ★☆☆☆☆(매우 불만족)":"dissatisfied_strong"},"school_satisfaction")
  },
  2026:{
    oral:field("Q02. 연가·조퇴를 사용할 때 관리자에게 직접 찾아가 보고해야 한다.",ordinal,"leave_and_early_leave_in_person_reporting"),
    unfair:field("Q08. 신규·전입·저연차라는 이유만으로 특정 업무(학년·교과 교육과정 계획 포함)를 우선 맡긴다.",ordinal,"targeted_assignment_agreement"),
    rest:field("Q38. 근무 중 업무에서 벗어나 잠시 쉴 수 있습니까?",{"① 필요할 때 잠시 쉴 수 있다":"can_rest","② 공간은 있지만 업무 때문에 쉬기 어렵다":"work_barrier","③ 업무 여유는 있지만 쉴 공간이 부족하다":"space_barrier","④ 업무와 공간 문제로 쉬기 어렵다":"both_barriers","⑤ 다른 이유로 쉬기 어렵다":"other_barrier","⑥ 판단하기 어렵다":"unknown"},"actual_rest_access"),
    restRoom:field("Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [① 교사 휴게실]",{"① 전용 공간으로 이용 가능":"dedicated_access","② 다른 용도와 함께 쓰지만 이용 가능":"shared_access","③ 공간은 있으나 이용하기 어려움":"space_inaccessible","④ 공간 없음":"no_space","⑤ 잘 모르겠다":"unknown"},"teacher_rest_room_access"),
    lessons:field("Q23. 담임교사인 본인의 주당 정규 수업 시수는 얼마입니까?",{"① 19시간 이하":"le19","② 20~21시간":"20to21","③ 22시간":"eq22","④ 23시간 이상":"ge23","⑤ 담임교사가 아니다":"not_applicable","⑥ 잘 모르겠다":"unknown"},"own_regular_homeroom_lessons"),
    documents:field("Q24. 담임교사인 본인이 한 달에 작성하는 공문은 몇 건입니까?",{"① 월평균 1건 미만":"lt1","② 월평균 1~2건":"1to2","③ 월평균 3~5건":"3to5","④ 월평균 6건 이상":"ge6","⑤ 담임교사가 아니다":"not_applicable","⑥ 잘 모르겠다":"unknown"},"own_homeroom_documents"),
    satisfaction:field("Q49. 현재 학교에 대한 종합평가를 알려 주세요. [① 전반적으로 현재 학교에서 근무하는 데 만족한다]",ordinal,"school_satisfaction_agreement"),
    stay:field("Q49. 현재 학교에 대한 종합평가를 알려 주세요. [② 개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다]",ordinal,"intention_to_stay")
  }
};
function specFor(year,key,header){
  if(!Object.hasOwn(specs,year)||!Object.hasOwn(specs[year],key))throw Error("UNVERIFIED_FIELD");
  const spec=specs[year][key];
  if(norm(header)!==norm(spec.header))throw Error("UNVERIFIED_HEADER");
  return spec;
}
function auditScale({year,key,header,first,last,ranges}){
  const spec=specFor(year,key,header);
  if(!Number.isSafeInteger(first)||first<2||!Number.isSafeInteger(last)||last<first||!Array.isArray(ranges))throw Error("INVALID_RANGE");
  const counts=Object.fromEntries([...new Set(Object.values(spec.labels))].map(x=>[x,0]));
  let prior=first-1,returned=0,missing=0,other=0,unread=0,unreturned=0;
  for(const {lo,hi,rows} of ranges){
    if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||lo<=prior||lo<first||hi<lo||hi>last)throw Error("INVALID_RANGE");
    unread+=lo-prior-1;prior=hi;const size=hi-lo+1;
    if(rows===null){unread+=size;continue}
    if(!Array.isArray(rows)||rows.length>size)throw Error("INVALID_ROWS");
    unreturned+=size-rows.length;returned+=rows.length;
    for(const row of rows){
      if(!Array.isArray(row)||row.length>1)throw Error("INVALID_ROWS");
      const v=norm(row[0]);if(!v){missing++;continue}
      if(Object.hasOwn(spec.labels,v))counts[spec.labels[v]]++;else other++;
    }
  }
  unread+=last-prior;
  const unknown=counts.unknown??0,notApplicable=counts.not_applicable??0,neutral=counts.neutral??0;
  const closedCount=Object.values(counts).reduce((a,b)=>a+b,0);
  return Object.freeze({year,key,construct:spec.construct,gridRows:last-first+1,returned,missing,other,unknown,notApplicable,neutral,closedCount,substantiveCount:spec.construct==="legacy_codebook_unverified"?null:closedCount-unknown-notApplicable,unread,unreturned,counts:Object.freeze(counts),crossYearScore:null,approved:false});
}
function classifyScaleResponse(year,key,header,value){
 const spec=specFor(year,key,header),v=norm(value);
 if(!v)return "missing";
 return Object.hasOwn(spec.labels,v)?spec.labels[v]:"other";
}
export {auditScale,classifyScaleResponse};
