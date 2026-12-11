// Synthetic fixtures only; no live school records.
import {auditSupportFeedbackCohort,auditSupportFeedbackStability} from "../scripts/build-institution-reports.mjs";
function checks(){
const scope={period:"2027-03",asOf:"2027-04-10",definition:"due-cohort-v1",expectedSchoolCodes:["A","B"]};
const a={schoolCode:"A",period:scope.period,asOf:scope.asOf,definition:scope.definition,approval:"public-approved",withdrawn:false,publicationSafe:true,completeSchoolCohort:true,deduplicatedRequests:true,sourceRef:"SYNTHETIC",sourceVersion:"fixture-v1",due:10,final:6,onTime:4,open:3,withdrawnAfterDue:1};
const b={...a,schoolCode:"B",due:5,final:2,onTime:1,open:3,withdrawnAfterDue:0};
let n=0;
const check=(condition,label)=>{if(!condition)throw Error("FAIL "+label);n++};
const run=(rows,sc=scope)=>auditSupportFeedbackCohort(rows,sc);
const valid=run([a,b,a]);
check(valid.status==="audit-only","valid");
check(valid.counts.due===15&&valid.counts.final===8&&valid.counts.onTime===5&&valid.counts.open===6&&valid.counts.withdrawnAfterDue===1,"pooled counts");
check(valid.finalRate===8/15&&valid.onTimeRate===5/15,"ratio of sums");
check(JSON.stringify(valid)===JSON.stringify(run([b,a])),"duplicate and order invariant");
check(run([a]).reason==="incomplete-school-coverage","missing is not zero");
check(run([a,b,{...a,onTime:3}]).reason==="conflicting-school-total","conflict");
check(run([a,b],{...scope,expectedSchoolCodes:["A","A","B"]}).reason==="duplicate-expected-school","duplicate scope");
for(const patch of [{withdrawn:true},{approval:"pending"},{publicationSafe:false},{completeSchoolCohort:false},{deduplicatedRequests:false},{sourceRef:""},{sourceVersion:""},{period:"2027-04"},{asOf:"2027-04-11"},{definition:"other"},{onTime:7},{due:11},{open:-1},{due:1.5},{raw:"synthetic disallowed field"}]){
 const x=run([a,{...b,...patch}]);check(x.status==="withheld"&&x.counts===null&&x.finalRate===null&&x.onTimeRate===null,"fail closed "+Object.keys(patch)[0]);
}
check(run([a,b],{...scope,asOf:"2027-02-30"}).status==="withheld","invalid date");
check(run([a,b],{...scope,asOf:"2027-03-31"}).status==="withheld","incomplete cohort period");
const z={...a,due:0,final:0,onTime:0,open:0,withdrawnAfterDue:0};
check(run([z,{...z,schoolCode:"B"}]).reason==="zero-denominator","verified zero denominator withheld");
check(run([a,{...z,schoolCode:"B"}]).finalRate===0.6,"verified zero contributes no requests");
check(run([],null).counts===null,"default no observation");
const later={...scope,asOf:"2027-04-20"};
const laterA={...a,asOf:later.asOf,final:7,open:2}, laterB={...b,asOf:later.asOf};
const review=(r,n)=>({schoolCode:r.schoolCode,period:scope.period,definition:scope.definition,beforeAsOf:scope.asOf,afterAsOf:later.asOf,beforeSourceRef:r.sourceRef,beforeSourceVersion:r.sourceVersion,afterSourceRef:n.sourceRef,afterSourceVersion:n.sourceVersion,approval:"public-approved",withdrawn:false,publicationSafe:true,independentlyReviewed:true,sameOriginalRequests:true,sourceRef:"SYNTHETIC-REVIEW",sourceVersion:"fixture-review-v1"});
const reviews=[review(a,laterA),review(b,laterB)];
const stability=(after=[laterA,laterB],s=later,before=[a,b],o=scope,rv=reviews)=>auditSupportFeedbackStability(before,after,o,s,rv);
check(stability().status==="audit-only","late reply with fixed cohort");
check(stability([laterB,laterA,laterA]).status==="audit-only","duplicate/order invariant stability");
check(stability([{...laterA,due:11,open:3},{...laterB,due:4,open:2}]).reason==="school-denominator-drift","offsetting school drift");
check(stability([{...laterA,onTime:5},laterB]).reason==="timeliness-revision-review","late response not retrospectively timely");
check(stability([{...laterA,final:5,open:4},laterB]).reason==="revision-or-reopening-review","reopen requires review");
check(stability([{...laterA,withdrawnAfterDue:0,open:3},laterB]).reason==="revision-or-reopening-review","withdrawal revision");
check(stability([laterA,{...laterB,schoolCode:"C"}],{...later,expectedSchoolCodes:["A","C"]}).reason==="changed-school-coverage","changed cohort school membership");
check(stability([a,b],scope).reason==="incomparable-snapshots","same date");
check(stability([laterA]).reason==="unverified-snapshot","missing school");
check(stability([laterA,{...laterB,withdrawn:true}]).reason==="unverified-snapshot","revoked approval");
check(stability(undefined,undefined,undefined,undefined,null).reason==="request-identity-unverified","identical totals are not identity proof");
check(stability(undefined,undefined,undefined,undefined,[reviews[0]]).reason==="incomplete-identity-review","missing school attestation");
check(stability(undefined,undefined,undefined,undefined,[...reviews,reviews[0]]).reason==="invalid-identity-review","duplicate attestation");
for(const patch of [{sameOriginalRequests:false},{independentlyReviewed:false},{withdrawn:true},{approval:"pending"},{publicationSafe:false},{afterSourceVersion:"other"},{beforeAsOf:"2027-04-09"},{afterAsOf:"2027-04-21"},{schoolCode:"C"},{sourceRef:""},{sourceVersion:""},{requestIds:["synthetic-disallowed"]}]){
 check(stability(undefined,undefined,undefined,undefined,[reviews[0],{...reviews[1],...patch}]).reason==="invalid-identity-review","identity fail closed "+Object.keys(patch)[0]);
}
check(stability([{...laterA,sourceVersion:"new"},laterB]).reason==="invalid-identity-review","revised source requires new review");
check(stability(undefined,undefined,undefined,undefined,[...reviews].reverse()).status==="audit-only","review order invariant");
return n;
}
console.log("support feedback cohort: "+checks()+" cases passed");
