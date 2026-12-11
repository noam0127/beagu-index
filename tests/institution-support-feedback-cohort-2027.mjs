// Synthetic fixtures only; no live school records.
import {auditSupportFeedbackCohort} from "../scripts/build-institution-reports.mjs";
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
return n;
}
console.log("support feedback cohort: "+checks()+" cases passed");
