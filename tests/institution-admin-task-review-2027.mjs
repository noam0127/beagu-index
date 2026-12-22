import {screenAdminTaskReview,buildAdminTaskReview,buildAdminWorkPlan,adminSchoolEntries,adminUpperEntries} from "../scripts/build-institution-reports.mjs";
let n=0;function check(ok,label){if(!ok)throw Error(label);n++}
const x={approval:"public-approved",withdrawn:false,publicationSafe:true,independentReview:true,sourceRef:"synthetic",sourceVersion:"fixture",obligation:"optional",safeguard:"ordinary",authorityVerified:true,affectedRolesConsulted:true,dissentProtected:true,serviceContinuityVerified:true,transferRiskReviewed:true,burden:"high",educationalContribution:"low",otherPublicValue:"low"};
const run=p=>screenAdminTaskReview({...x,...p});
check(run({}).status==="discontinuation-review-candidate","optional candidate");
check(run({obligation:"mandatory"}).status==="preserve-duty-review-process","mandatory");
check(run({safeguard:"protected"}).status==="preserve-duty-review-process","safety");
for(const k of ["authorityVerified","affectedRolesConsulted","dissentProtected","serviceContinuityVerified","transferRiskReviewed"])check(run({[k]:false}).status==="withheld",k);
for(const p of [{approval:"private"},{withdrawn:true},{publicationSafe:false},{independentReview:false},{sourceVersion:""},{obligation:"unknown"},{safeguard:"unknown"},{otherPublicValue:"unknown"}])check(run(p).status==="withheld","hold "+JSON.stringify(p));
check(run({otherPublicValue:"high"}).status==="simplification-review","public value");
check(run({educationalContribution:"high",burden:"low"}).status==="retain-review","educational value");
check(run({}).actualDecision===null&&run({}).actualEffect===null,"no measured result");
const p=buildAdminWorkPlan({id:"AAAAAAA",region:"경북"}),q=buildAdminTaskReview({id:"BBBBBBB",region:"재외한국학교"});
check(p.taskReview.sourceRefs.includes("AW1")&&!q.sourceRefs.includes("AW1"),"jurisdiction");
check(p.taskReview.metrics.every(m=>m.observedValue===null&&m.observedNumerator===null&&m.observedDenominator===null),"unmeasured");
check(adminSchoolEntries(p).some(e=>e.text.includes("숙의 결정대장 제안")&&e.sourceRefs.includes("AWM5")),"school provenance");
const cov={regional:0,nationalOnly:1,overseas:0,regionalBySource:{},actualHoursSaved:null,actualTransfers:null,actualCost:null,timeUsePlanSchools:1,actualEducationMinutes:null,actualChoiceRespect:null,taskReviewPlanSchools:1,actualTaskDecisions:null};
check(adminUpperEntries({schools:1,adminWorkCoverage:cov}).some(e=>e.text.includes("결정대장 제안 연결 1개교")&&e.kind==="derived-proposal-count"),"upper coverage");
for(const patch of [{taskReviewPlanSchools:0},{actualTaskDecisions:0}]){let failed=false;try{adminUpperEntries({schools:1,adminWorkCoverage:{...cov,...patch}})}catch{failed=true}check(failed,"coverage fail closed")}
console.log("admin task review: "+n+" assertions passed");
