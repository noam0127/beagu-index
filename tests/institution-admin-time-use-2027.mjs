import {auditAdminTimeUse,buildAdminTimeUsePlan,buildAdminWorkPlan,adminUpperEntries} from "../scripts/build-institution-reports.mjs";
let n=0;const check=(ok,label)=>{if(!ok)throw Error("FAIL "+label);n++};
const scope={approval:"public-approved",withdrawn:false,publicationSafe:true,sameTaskDefinitions:true,comparableSchoolCalendar:true,comparableParticipantExposure:true,exclusiveCategoriesVerified:true,independentReview:true,sourceRef:"fixture",sourceVersion:"synthetic"};
const period=(admin,prep,support,teaching,collab,other,teacherWeeks,outsideHours)=>({categories:{administration:admin,lessonPreparation:prep,studentSupport:support,teaching,collaboration:collab,otherWork:other},totalMinutes:admin+prep+support+teaching+collab+other,teacherWeeks,outsideHours});
const a=period(120,60,30,180,20,10,2,60),b=period(60,90,40,180,20,10,2,30);
const r=auditAdminTimeUse(scope,a,b);
check(r.status==="descriptive-audit-only"&&r.adminMinutesChangePerTeacherWeek===-30&&r.educationMinutesChangePerTeacherWeek===20&&r.totalMinutesChangePerTeacherWeek===-10&&r.outsideHoursChangePerTeacherWeek===-15&&r.causalEffect===null,"descriptive deltas");
const rest=auditAdminTimeUse(scope,a,period(60,60,30,180,20,10,2,30));check(rest.educationMinutesChangePerTeacherWeek===0&&rest.totalMinutesChangePerTeacherWeek===-30,"reduced total work not failure");
const extra=auditAdminTimeUse(scope,a,period(60,180,60,180,20,10,2,120));check(extra.educationMinutesChangePerTeacherWeek>0&&extra.totalMinutesChangePerTeacherWeek>0&&extra.outsideHoursChangePerTeacherWeek>0,"additional workload visible");
const double=period(240,120,60,360,40,20,4,120);check(auditAdminTimeUse(scope,a,double).totalMinutesChangePerTeacherWeek===0,"teacher-week normalization");
for(const [key,val] of Object.entries({approval:"pending",withdrawn:true,publicationSafe:false,sameTaskDefinitions:false,comparableSchoolCalendar:false,comparableParticipantExposure:false,exclusiveCategoriesVerified:false,independentReview:false,sourceRef:"",sourceVersion:""}))check(auditAdminTimeUse({...scope,[key]:val},a,b).status==="withheld",key);
for(const p of [{...b,teacherWeeks:0},{...b,totalMinutes:b.totalMinutes+1},{...b,outsideHours:b.totalMinutes+1},{...b,categories:{...b.categories,extra:0}},{...b,categories:{...b.categories,administration:-1}},{...b,teacherWeeks:1.5},null])check(auditAdminTimeUse(scope,a,p).status==="withheld","invalid period");
const p=buildAdminTimeUsePlan();check(p.actualAudit.status==="withheld"&&p.actualChoiceRespect===null&&p.metrics.every(m=>m.observedValue===null&&m.observedNumerator===null&&m.observedDenominator===null),"no measured values");
check(buildAdminWorkPlan({id:"AAAAAAA",region:"재외한국학교"}).timeUse.sourceRefs.includes("AWM4"),"overseas methodology only");
const s={schools:1,adminWorkCoverage:{regional:0,nationalOnly:1,overseas:0,regionalBySource:{},actualHoursSaved:null,actualTransfers:null,actualCost:null,timeUsePlanSchools:1,actualEducationMinutes:null,actualChoiceRespect:null}};
check(adminUpperEntries(s).some(e=>e.kind==="derived-proposal-count"&&e.text.includes("환류 측정계획 연결 1개교")),"upper plan count");
for(const x of [{...s.adminWorkCoverage,timeUsePlanSchools:0},{...s.adminWorkCoverage,actualEducationMinutes:0}]){let failed=false;try{adminUpperEntries({...s,adminWorkCoverage:x})}catch{failed=true}check(failed,"invalid upper coverage");}
console.log("admin time use: "+n+" cases passed");
