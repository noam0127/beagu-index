import {auditConcreteEvidence,decodeConcreteEvidence} from "../lib/school-worldcup-concrete-evidence-v1.mjs";
let n=0;const eq=(a,b,l)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error("ASSERT "+l+" "+a+" != "+b);n++};
const samples=[
 ["studyroom_massage_chair","② 학년 연구실","selected"],["studyroom_massage_chair","④ 그 밖의 교내 공간","not_selected"],["studyroom_ice_dispenser","① 교무실·행정실, ② 학년 연구실","selected"],["studyroom_coffee_machine","① 교무실·행정실, ⑤ 이용 가능한 비품·통신시설 없음","conflict"],["studyroom_massage_chair","⑤ 이용 가능한 비품·통신시설 없음, ⑥ 잘 모르겠다","conflict"],["studyroom_massage_chair","⑥ 잘 모르겠다","unknown"],["studyroom_massage_chair","","missing"],["studyroom_massage_chair","② 학년 연구실, ② 학년 연구실","conflict"],["studyroom_massage_chair","② 학년 연구실 메모","unrecognized"],
 ["ample_parking","① 거의 부족하지 않다","selected"],["ample_parking","⑤ 자동차로 출근하지 않는다","not_applicable"],["ample_parking","⑥ 잘 모르겠다","unknown"],
 ["individual_dual_monitor","① 개인별로 제공","selected"],["individual_dual_monitor","② 공동으로 제공","not_selected"],["usable_teacher_restroom","② 다른 용도와 함께 쓰지만 이용 가능","not_selected"],["usable_teacher_restroom","① 전용 공간으로 이용 가능","selected"],
 ["toilet_hot_water","① 냉방, ② 난방, ③ 온수","selected"],["toilet_hot_water","① 냉방, ② 난방","not_selected"],["toilet_hot_water","","missing"],
 ["teacher_cctv_management","⑰ CCTV 관리, ⑲ 프린터 관리","selected"],["teacher_cctv_management","⑳ 위 업무 중 교사가 담당하는 업무가 없다","not_selected"],["teacher_cctv_management","⑰ CCTV 관리, ㉑ 잘 모르겠다","conflict"],["teacher_cctv_management","⑰ CCTV 관리, ⑳ 위 업무 중 교사가 담당하는 업무가 없다","conflict"],["teacher_printer_management","⑲ 프린터 관리","selected"],
 ["inperson_leave_report","③ 보통이다","neutral"],["inperson_leave_report","⑤ 매우 그렇다","selected"],["inperson_leave_report","② 그렇지 않다","not_selected"],
 ["nonvoluntary_vacation_rotation","② 희망자만 참여한다","not_selected"],["nonvoluntary_vacation_rotation","③ 희망과 관계없이 배정하지만 조정할 수 있다","selected"],
 ["weekly_plan_approval","① 있다","selected"],["mandatory_snack_fee","② 없다","not_selected"],["complaint_first_response_team","③ 잘 모르겠다","unknown"],
 ["student_separation_support","① 다른 담당자가 맡아 교사는 수업을 계속한다","selected"],["student_separation_support","② 다른 담당자가 맡지만 일관되지는 않다","neutral"],["student_separation_support","⑤ 경험이 없거나 판단하기 어렵다","unknown"],["student_separation_support","④ 분리할 여건이 없어 수업 교사가 교실에서 대응한다","not_selected"]
];
for(const [code,input,expected] of samples)eq(decodeConcreteEvidence(code,input),expected,code+" "+input);
let fail=false;try{decodeConcreteEvidence("teacher_toner_purchase","⑲ 프린터 관리")}catch(e){fail=e.message==="UNKNOWN_INDICATOR"}eq(fail,true,"printer management not toner purchase");
fail=false;try{auditConcreteEvidence({})}catch(e){fail=e.message==="UNVERIFIED_SOURCE_RANGE"}eq(fail,true,"source required");
console.log("School World Cup concrete evidence: "+n+" assertions passed (synthetic fixtures)");
