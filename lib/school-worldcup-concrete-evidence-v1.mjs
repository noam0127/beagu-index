// Private/offline research only. Exact closed-option evidence counts, never a type assignment.
const norm=v=>String(v??"").normalize("NFC").trim().replace(/\s+/gu," ");
const outcomes=["selected","not_selected","neutral","unknown","not_applicable","conflict","unrecognized","missing","unreturned"];
const yesNo={"① 있다":"selected","② 없다":"not_selected","③ 잘 모르겠다":"unknown"};
const space={"① 전용 공간으로 이용 가능":"selected","② 다른 용도와 함께 쓰지만 이용 가능":"not_selected","③ 공간은 있으나 이용하기 어려움":"not_selected","④ 공간 없음":"not_selected","⑤ 잘 모르겠다":"unknown"};
const location=["① 교무실·행정실","② 학년 연구실","③ 교실","④ 그 밖의 교내 공간","⑤ 이용 가능한 비품·통신시설 없음","⑥ 잘 모르겠다"];
const utilities=["① 냉방","② 난방","③ 온수"];
const duties=["① 교과서 구입","② 물품 구입","③ 예산 품의","④ 강사 채용","⑤ 강사 급여 관리","⑥ 방과후 자유수강권 관리","⑦ 학생 통신비 지원","⑧ 학교운영위원회 운영","⑨ 정보공시","⑩ 평생교육","⑪ 민방위훈련","⑫ 유무선 네트워크 관리","⑬ 전산실 관리","⑭ 하드디스크 파기","⑮ 업무 메신저 관리","⑯ 학교 홈페이지 관리","⑰ CCTV 관리","⑱ 정보기기 관리·불용처리(프린터 제외)","⑲ 프린터 관리","⑳ 위 업무 중 교사가 담당하는 업무가 없다","㉑ 잘 모르겠다"];
function closed(labels,v){const s=norm(v);if(!s)return "missing";return Object.hasOwn(labels,s)?labels[s]:"unrecognized"}
function multi(labels,v,{target,none=null,unknown=null}){
 const s=norm(v);if(!s)return "missing";
 const a=s.split(",").map(norm),set=new Set(a);
 if(a.some(x=>!labels.includes(x)))return "unrecognized";
 if(set.size!==a.length)return "conflict";
 if(a.length>1&&((none&&set.has(none))||(unknown&&set.has(unknown))))return "conflict";
 if(unknown&&set.has(unknown))return "unknown";
 return set.has(target)?"selected":"not_selected";
}
const q45=(n,label,offset,code)=>({code,table:"facilities",offset,header:"Q45. 교직원이 학교의 비품·통신시설을 이용할 수 있는 공간은 어디입니까? ["+n+" "+label+"]",decode:v=>multi(location,v,{target:location[1],none:location[4],unknown:location[5]})});
const q27=(n,label,offset,code)=>({code,table:"practice",offset,header:"Q27. 다음 업무·복무 관행이 있습니까? ["+n+" "+label+"]",decode:v=>closed(yesNo,v)});
const q32=(n,label,offset,code)=>({code,table:"practice",offset,header:"Q32. 다음 학교 조직·운영 체계 및 사업이 있습니까? ["+n+" "+label+"]",decode:v=>closed(yesNo,v)});
const specs=[
 q45("⑥","안마의자",33,"studyroom_massage_chair"),
 q45("②","얼음정수기",29,"studyroom_ice_dispenser"),
 q45("⑤","커피머신",32,"studyroom_coffee_machine"),
 {code:"ample_parking",table:"facilities",offset:1,header:"Q39. 출근할 때 주차 공간은 어떻습니까?",decode:v=>closed({"① 거의 부족하지 않다":"selected","② 가끔 부족하다":"not_selected","③ 자주 부족하다":"not_selected","④ 교내에 주차할 수 없다":"not_selected","⑤ 자동차로 출근하지 않는다":"not_applicable","⑥ 잘 모르겠다":"unknown"},v)},
 {code:"individual_dual_monitor",table:"facilities",offset:8,header:"Q41. 학교가 제공하는 개인 업무용 물품은 어떻습니까? [② 듀얼 모니터 환경]",decode:v=>closed({"① 개인별로 제공":"selected","② 공동으로 제공":"not_selected","③ 제공하지 않음":"not_selected","④ 잘 모르겠다":"unknown"},v)},
 {code:"usable_teacher_restroom",table:"facilities",offset:14,header:"Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [④ 교직원 화장실]",decode:v=>closed(space,v)},
 {code:"toilet_hot_water",table:"facilities",offset:27,header:"Q44. 냉난방과 화장실 온수 사용은 어떻습니까?",decode:v=>multi(utilities,v,{target:utilities[2]})},
 {code:"actual_rest_access",table:"facilities",offset:0,header:"Q38. 근무 중 업무에서 벗어나 잠시 쉴 수 있습니까?",decode:v=>closed({"① 필요할 때 잠시 쉴 수 있다":"selected","② 공간은 있지만 업무 때문에 쉬기 어렵다":"not_selected","③ 업무 여유는 있지만 쉴 공간이 부족하다":"not_selected","④ 업무와 공간 문제로 쉬기 어렵다":"not_selected","⑤ 다른 이유로 쉬기 어렵다":"not_selected","⑥ 판단하기 어렵다":"unknown"},v)},
 {code:"mandatory_snack_fee",table:"facilities",offset:5,header:"Q40. 다음 급식·복지·관행이 있습니까? [④ 교직원이 다과비·간식비를 의무적으로 부담한다]",decode:v=>closed(yesNo,v)},
 {code:"teacher_cctv_management",table:"practice",offset:27,header:"Q26. 현재 학교에서 교사가 담당하는 행정업무를 모두 선택해 주세요.",decode:v=>multi(duties,v,{target:duties[16],none:duties[19],unknown:duties[20]})},
 {code:"teacher_printer_management",table:"practice",offset:27,header:"Q26. 현재 학교에서 교사가 담당하는 행정업무를 모두 선택해 주세요.",decode:v=>multi(duties,v,{target:duties[18],none:duties[19],unknown:duties[20]})},
 {code:"inperson_leave_report",table:"practice",offset:1,header:"Q02. 연가·조퇴를 사용할 때 관리자에게 직접 찾아가 보고해야 한다.",decode:v=>closed({"① 전혀 그렇지 않다":"not_selected","② 그렇지 않다":"not_selected","③ 보통이다":"neutral","④ 그렇다":"selected","⑤ 매우 그렇다":"selected","⑥ 판단하기 어렵다":"unknown"},v)},
 {code:"nonvoluntary_vacation_rotation",table:"practice",offset:11,header:"Q12. 방학 중 교사 근무조·당번을 어떻게 운영합니까?",decode:v=>closed({"① 운영하지 않는다":"not_selected","② 희망자만 참여한다":"not_selected","③ 희망과 관계없이 배정하지만 조정할 수 있다":"selected","④ 희망과 관계없이 배정하고 조정하기 어렵다":"selected","⑤ 잘 모르겠다":"unknown"},v)},
 q27("②","주간학습안내에 관리자 결재를 받는다",29,"weekly_plan_approval"),
 q27("③","조퇴 결재선에 학년부장이 포함된다",30,"leave_grade_head_approval"),
 q27("④","학교가 정한 토요일 근무가 있다",31,"saturday_work"),
 q27("⑤","교사가 교문 교통지도·주차지도를 맡는다",32,"teacher_traffic_duty"),
 q32("①","학부모 민원 1차 대응팀",37,"complaint_first_response_team"),
 q32("②","수업이 적거나 없는 교사로 구성된 업무전담팀",38,"dedicated_work_team"),
 {code:"student_separation_support",table:"practice",offset:35,header:"Q30. 수업 중 학생 분리가 필요하면 어떻게 대응합니까?",decode:v=>closed({"① 다른 담당자가 맡아 교사는 수업을 계속한다":"selected","② 다른 담당자가 맡지만 일관되지는 않다":"neutral","③ 분리해도 수업하는 교사가 함께 맡아야 한다":"not_selected","④ 분리할 여건이 없어 수업 교사가 교실에서 대응한다":"not_selected","⑤ 경험이 없거나 판단하기 어렵다":"unknown"},v)}
];
function decodeConcreteEvidence(code,v){const s=specs.find(x=>x.code===code);if(!s)throw Error("UNKNOWN_INDICATOR");return s.decode(v)}
function auditConcreteEvidence(tables){
 const report={};
 for(const s of specs){
  const t=tables?.[s.table];if(!Array.isArray(t?.header)||norm(t.header[s.offset])!==s.header||!Array.isArray(t.rows)||!Number.isSafeInteger(t.expectedRows)||t.expectedRows<t.rows.length)throw Error("UNVERIFIED_SOURCE_RANGE");
  const counts=Object.fromEntries(outcomes.map(x=>[x,0]));counts.unreturned=t.expectedRows-t.rows.length;
  for(const row of t.rows){if(!Array.isArray(row))throw Error("INVALID_ROW");counts[s.decode(row[s.offset])]++}
  report[s.code]=Object.freeze({...counts,returned:t.rows.length,decisive:counts.selected+counts.not_selected,selectedShare:counts.selected+counts.not_selected?counts.selected/(counts.selected+counts.not_selected):null});
 }
 return Object.freeze({indicators:Object.freeze(report),approvedTradeoffs:null,schoolMembership:null,uniqueRespondentsVerified:false,sourceJoinUsed:false});
}
const concreteEvidenceFields=Object.freeze(specs.map(({code,table,offset,header})=>Object.freeze({code,table,offset,header})));
export {auditConcreteEvidence,decodeConcreteEvidence,concreteEvidenceFields};
