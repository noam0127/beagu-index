import { assertQualitativeHeader, scanQualitativeRanges, reviewedEventStatus } from "../lib/school-worldcup-research-v1.mjs";
let n=0;
const assert=(x,l)=>{if(!x)throw Error("ASSERT "+l);n++};
const eq=(a,b,l)=>assert(JSON.stringify(a)===JSON.stringify(b),l);
const throws=(fn,code)=>{try{fn()}catch(e){eq(e.message,code,"expected "+code);return}throw Error("Expected "+code)};
for(const year of [2023,2024,2025,2026])assertQualitativeHeader(year,year===2026?"Q51. 학교에 대한 추가적인 정보를 써주세요.":year===2025?"51. 학교에 대한 추가적인 정보를 써주세요. (주관식)":"15. 학교에 대한 추가적인 정보를 써주세요. (주관식)");
throws(()=>assertQualitativeHeader(2023,""),"UNVERIFIED_QUALITATIVE_HEADER");
throws(()=>assertQualitativeHeader(2026,"개선되었으면 하는 점"),"UNVERIFIED_QUALITATIVE_HEADER");
const base={year:2026,header:"Q51. 학교에 대한 추가적인 정보를 써주세요.",first:2,last:12};
const audit=scanQualitativeRanges({...base,ranges:[{lo:2,hi:6,rows:[["쥐가 나왔다. 뱀은 없다."],["천장 누수"],["없음"],[],["누수"]]},{lo:7,hi:9,rows:null},{lo:11,hi:12,rows:[["합성 테스트: 난방은 잘 됩니다."]]}]});
eq(audit.gridRows,11,"grid capacity");
eq(audit.requestedRows,10,"requested capacity");
eq(audit.returnedRows,6,"actual returned rows");
eq(audit.explicitBlankRows,1,"explicit blank");
eq(audit.unreturnedRows,1,"unreturned row not asserted blank");
eq(audit.unreadRows,4,"failure and gap");
eq(audit.unreadRanges,[[7,9],[10,10]],"ranges retained");
eq(audit.nonblankComments,5,"nonempty");
eq(audit.nonanswers,1,"nonanswer");
eq(Object.fromEntries(Object.keys(audit.lexicalCandidates).slice(0,5).map(k=>[k,audit.lexicalCandidates[k]])),{rat_sightings:1,snake_sightings:1,water_leaks:2,pest_problems:0,poor_heating_cooling:1},"candidate matches include negation/positive language");
eq(audit.status,"needs_context_review","not findings");
eq(audit.approvedTradeoffs,null,"no catalog output");
assert(!JSON.stringify(audit).includes("쥐가")&&!JSON.stringify(audit).includes("천장 누수"),"no raw notes returned");
assert(Object.isFrozen(audit)&&Object.isFrozen(audit.lexicalCandidates),"immutable audit");
throws(()=>scanQualitativeRanges({...base,ranges:[{lo:2,hi:4,rows:[]},{lo:4,hi:6,rows:[]}]}),"INVALID_AUDIT_RANGE");
throws(()=>scanQualitativeRanges({...base,ranges:[{lo:2,hi:2,rows:[["x","y"]]}]}),"INVALID_AUDIT_ROWS");
throws(()=>scanQualitativeRanges({...base,ranges:[{lo:2,hi:2,rows:[[],[]]}]}),"INVALID_AUDIT_ROWS");
const empty=scanQualitativeRanges({...base,ranges:[{lo:2,hi:12,rows:[]}]});
eq(empty.unreturnedRows,11,"empty returned data is unverified");
const reviewed={code:"water_leaks",correctionsResolved:true,schoolLinkVerified:true,duplicateResolved:true,context:"observed",independentReviewAgreed:true,temporalStatus:"current_verified"};
eq(reviewedEventStatus(reviewed),"reviewed_candidate","manual evidence candidate only");
for(const field of ["correctionsResolved","schoolLinkVerified","duplicateResolved","independentReviewAgreed"])eq(reviewedEventStatus({...reviewed,[field]:false}),"unresolved","requires "+field);
eq(reviewedEventStatus({...reviewed,withdrawn:true}),"excluded","withdrawal overrides");
for(const context of ["negated","hypothetical","unrelated"])eq(reviewedEventStatus({...reviewed,context}),"excluded","context "+context);
eq(reviewedEventStatus({...reviewed,temporalStatus:"past_resolved"}),"historical_only","past not current");
eq(reviewedEventStatus({...reviewed,temporalStatus:"unknown"}),"time_uncertain","unknown currentness");
eq(reviewedEventStatus({...reviewed,code:"raw private text"}),"unresolved","unsupported code");

const roleSamples=[["head_role_imbalance","물부장"],["head_duty_avoidance","부장이 업무를 담임에게 떠넘김"],["management_abuse","관리자의 갑질이 심함"],["management_micromanagement","교감이 사사건건 간섭함"],["retaliation_pressure","다른 의견에 대한 불이익"],["colleague_noncooperation","빌런동료"],["colleague_bullying","동료 간 괴롭힘"],["admin_office_work_shifting","행정직이 업무를 교사에게 떠넘김"],["support_staff_work_shifting","공무직이 교사에게 업무 전가"],["student_classroom_disruption","어려운 학생 지도"],["student_separation_gap","학생 분리 공간이 부족함"],["student_safety_incidents","학생 관련 폭력 대응"],["parent_complaint_response_gap","학부모 민원에 교사가 혼자 대응"],["after_hours_contact","퇴근 후 업무 연락"],["leave_pressure","병가 사용 눈치"],["discriminatory_duties","저연차에 기피 업무"],["forced_social_participation","친목회 강요"],["head_support","부장이 책임지고 처리"],["respectful_management","교장과 소통"],["safe_dissent","반대 의견을 존중함"],["colleague_responsibility","동료가 책임감 있게 업무 수행"],["admin_office_cooperation","행정직의 협조"],["support_staff_cooperation","공무직의 협조"],["student_support_team","위기학생 지원"],["student_separation_support","학생 분리 지원"],["parent_complaint_support","학부모 민원 공동 대응"],["leave_respect","연가 사용 보장"],["work_life_boundary","퇴근 후 연락 없음"]];
for(const [code,example] of roleSamples){
 const r=scanQualitativeRanges({...base,first:2,last:2,ranges:[{lo:2,hi:2,rows:[[example]]}]});
 eq(r.lexicalCandidates[code],1,"role vocabulary "+code);
 eq(r.approvedTradeoffs,null,"lexical search is not approval "+code);
 eq(reviewedEventStatus({...reviewed,code}),"unresolved","behavior and privacy review required "+code);
 eq(reviewedEventStatus({...reviewed,code,behaviorEvidenceVerified:true,nonIdentifyingSummaryVerified:true}),"reviewed_candidate","review candidate "+code);
}
eq(reviewedEventStatus({...reviewed,code:"head_role_imbalance",behaviorEvidenceVerified:true}),"unresolved","no slang-only or identifying approval");
eq(reviewedEventStatus({...reviewed,code:"management_abuse",behaviorEvidenceVerified:true,nonIdentifyingSummaryVerified:true,context:"negated"}),"excluded","negated allegation excluded");
eq(reviewedEventStatus({...reviewed,code:"student_classroom_disruption",behaviorEvidenceVerified:true,nonIdentifyingSummaryVerified:true,withdrawn:true}),"excluded","withdrawal wins");
const concreteSamples=[["studyroom_massage_chair","연구실에 안마의자 있음"],["studyroom_ice_dispenser","연구실에 얼음정수기 있음"],["studyroom_coffee_machine","연구실에 커피머신 있음"],["ample_parking","주차장이 넉넉함"],["individual_dual_monitor","개인별 듀얼 모니터 제공"],["usable_teacher_restroom","교직원 전용 화장실"],["classroom_temperature_control","교실 냉난방 직접 조절"],["toilet_hot_water","화장실 온수"],["optional_social_trip","친목회 여행 참여 자율"],["participant_only_trip_fee","친목여행 참가자만 비용 부담"],["voluntary_volleyball","배구 안 해도 됨"],["electronic_document_only","교외 공문 전자결재"],["leave_without_inperson_report","조퇴 대면보고 불필요"],["complaint_first_response_team","민원 1차 대응팀"],["admin_facility_support","행정실 CCTV 관리"],["voluntary_vacation_attendance","방학 자율 근무"],["grade_leader_handles_duties","부장 학년 업무 직접 처리"],["protected_teacher_contact","개인 전화번호 비공개"],["studyroom_storage","연구실이 창고로 쓰임"],["double_parking_moves","이중주차 때문에 차를 뺌"],["overnight_social_trip_pressure","친목회 2박 3일 제주도 여행 참여 강요"],["nonparticipant_trip_fee","친목회 여행 안 가도 회비 내야 함"],["teachers_day_leave_restriction","스승의 날 조퇴 금지"],["teachers_day_pizza_pressure","스승의 날 교무실 피자파티"],["external_document_manual_review","교외 발송 공문 출력 후 교장실에서 수기 점검"],["inperson_leave_report","조퇴시 교장에게 직접 보고"],["teacher_cctv_management","교사가 CCTV 관리"],["teacher_toner_purchase","교사가 프린터 토너 구매"],["compulsory_weekly_volleyball","매주 수요일 배구 필참"],["vacation_duty_rotation","방학 중 교사 당번 근무"],["central_cooling_restriction","중앙 냉방 제한"],["no_toilet_hot_water","화장실 온수 안 나옴"],["concentrated_school_events","운동회 학예회 수학여행 한꺼번에"],["late_parent_contact","학부모가 밤늦게 개인 전화로 연락"],["student_guidance_alone","수업 방해 상황에서 담임 혼자 대응"]];
for(const [code,example] of concreteSamples){
 const r=scanQualitativeRanges({...base,first:2,last:2,ranges:[{lo:2,hi:2,rows:[[example]]}]});
 eq(r.lexicalCandidates[code],1,"concrete candidate "+code);
 eq(r.approvedTradeoffs,null,"not a finding "+code);
 eq(reviewedEventStatus({...reviewed,code}),"unresolved","concrete detail needs evidence "+code);
 eq(reviewedEventStatus({...reviewed,code,behaviorEvidenceVerified:true,nonIdentifyingSummaryVerified:true}),"reviewed_candidate","eligible for review "+code);
}
const plainTrip=scanQualitativeRanges({...base,first:2,last:2,ranges:[{lo:2,hi:2,rows:[["친목회 2박 3일 제주도 여행"]]}]});
eq(plainTrip.lexicalCandidates.overnight_social_trip_pressure,0,"a trip alone does not prove coercion");
const pizza=scanQualitativeRanges({...base,first:2,last:2,ranges:[{lo:2,hi:2,rows:[["스승의 날 교무실 피자파티"]]}]});
eq(pizza.lexicalCandidates.teachers_day_leave_restriction,0,"party does not prove leave restriction");
eq(reviewedEventStatus({...reviewed,code:"teachers_day_pizza_pressure",behaviorEvidenceVerified:false,nonIdentifyingSummaryVerified:true}),"unresolved","party does not prove attendance pressure");
eq(reviewedEventStatus({...reviewed,code:"studyroom_massage_chair",behaviorEvidenceVerified:true,nonIdentifyingSummaryVerified:true,context:"negated"}),"excluded","no equipment from negative mention");
for(const [code,example] of [["senior_personal_navigation_request","선배교사가 네비게이션 업데이트를 부탁함"],["senior_personal_navigation_request","선배 교사가 내비게이션 업데이트 부탁"],["junior_unwanted_informal_speech","후배교사가 반말함"]]){
 const x=scanQualitativeRanges({...base,first:2,last:2,ranges:[{lo:2,hi:2,rows:[[example]]}]});
 eq(x.lexicalCandidates[code],1,"new concrete candidate "+code);
 eq(x.approvedTradeoffs,null,"no automatic conclusion");
 const evidence={...reviewed,code,behaviorEvidenceVerified:true,nonIdentifyingSummaryVerified:true};
 eq(reviewedEventStatus(evidence),"unresolved","unwanted boundary not verified");
 eq(reviewedEventStatus({...evidence,unwantedBoundaryVerified:true}),"reviewed_candidate","evidence-gated candidate");
 eq(reviewedEventStatus({...evidence,unwantedBoundaryVerified:false}),"unresolved","voluntary or mutually agreed context not a disadvantage");
 eq(reviewedEventStatus({...evidence,unwantedBoundaryVerified:true,context:"negated"}),"excluded","negation");
}
const ordinary=scanQualitativeRanges({...base,first:2,last:2,ranges:[{lo:2,hi:2,rows:[["교실 컴퓨터 업데이트를 부탁함"]]}]});
eq(ordinary.lexicalCandidates.senior_personal_navigation_request,0,"ordinary work request separate");
console.log("School World Cup research: "+n+" assertions passed (synthetic audit fixtures)");
