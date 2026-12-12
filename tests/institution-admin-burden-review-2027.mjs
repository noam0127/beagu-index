import {screenAdminBurdenReview,buildAdminBurdenReview,buildAdminWorkPlan,adminSchoolEntries,adminUpperEntries} from "../scripts/build-institution-reports.mjs";
export function run(){
 let n=0;const check=(x,m)=>{if(!x)throw Error(m);n++};
 const s={approval:"public-approved",withdrawn:false,publicationSafe:true,sameTaskScope:true,comparablePeriods:true,comparableParticipants:true,allAffectedRolesReviewed:true,independentReview:true,thresholdsPrespecified:true,sourceRef:"SYNTHETIC",sourceVersion:"fixture"};
 const d={teacherTime:"better",perceivedBurden:"better",otherStaffBurden:"same",providerBurden:"same",rework:"same",delay:"same",instructionalDisruption:"same",unmetNeed:"same"};
 const f=(p={},q={})=>screenAdminBurdenReview({...s,...p},{...d,...q});
 check(f().status==="candidate-for-independent-evaluation"&&f().causalEffect===null,"not causal");
 check(f({},{perceivedBurden:"same"}).status==="mixed-or-no-improvement","time alone insufficient");
 for(const k of Object.keys(d))check(f({},{[k]:"worse"}).status==="reconsider-with-affected-staff","adverse "+k);
 for(const k of ["publicationSafe","sameTaskScope","comparablePeriods","comparableParticipants","allAffectedRolesReviewed","independentReview","thresholdsPrespecified"])check(f({[k]:false}).status==="withheld","guard "+k);
 check(f({withdrawn:true}).status==="withheld","withdrawal");
 check(f({approval:"pending"}).status==="withheld","unapproved");
 check(f({sourceVersion:""}).status==="withheld","source version");
 check(f({},{unmetNeed:null}).status==="withheld","missing evidence");
 check(f({},{extra:"same"}).status==="withheld","unknown key");
 const plan=buildAdminWorkPlan({id:"AAAAAAA",region:"재외한국학교"});
 check(plan.burdenReview.actualReview.status==="withheld"&&plan.burdenReview.observedDirections===null,"unmeasured");
 check(plan.metrics.some(m=>m.id==="AW-Q15-PERCEPTION"&&m.measureType==="outcome"&&m.observedValue===null),"new perception metric");
 check(!plan.sourceRefs.includes("AW1"),"overseas jurisdiction");
 check(adminSchoolEntries(plan).some(e=>e.sourceRefs.includes("AWM2")&&e.sourceRefs.includes("AWM3")),"school source parity");
 const upper=adminUpperEntries({schools:1,adminWorkCoverage:{regional:0,nationalOnly:0,overseas:1,regionalBySource:{},actualHoursSaved:null,actualTransfers:null,actualCost:null}});
 check(upper.some(e=>e.sourceRefs.includes("AWM2")&&e.sourceRefs.includes("AWM3")&&e.text.includes("미제공")),"upper evidence");
 return n;
}
console.log("admin burden review: "+run()+" checks passed");
