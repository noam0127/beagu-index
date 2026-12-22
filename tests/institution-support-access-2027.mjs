// Synthetic data only. Internal audit outputs must never be published directly.
import {auditSupportAccessCohort,buildDeliberationFollowup} from "../scripts/build-institution-reports.mjs";
function checks(){
 let n=0;
 const check=(ok,label)=>{if(!ok)throw Error("FAIL "+label);n++};
 const scope={programmeId:"P",programmeVersion:"v1",period:"2027-03",asOf:"2027-04-05",definition:"support-access-v1",applicationRequired:true,universeVerified:true,sourceRef:"SYNTHETIC-SCOPE",sourceVersion:"v1",expectedSchoolCodes:["A","B","C","D","E","F","G"]};
 const row=(schoolCode,state)=>({schoolCode,state,programmeId:scope.programmeId,programmeVersion:scope.programmeVersion,period:scope.period,asOf:scope.asOf,definition:scope.definition,approval:"public-approved",withdrawn:false,publicationSafe:true,independentlyReviewed:true,sourceRef:"SYNTHETIC",sourceVersion:"v1"});
 const rows=[row("A","eligible-need-fully-met"),row("B","eligible-need-partly-met"),row("C","eligible-need-applied-unmet"),row("D","eligible-need-nonapplication-barrier"),row("E","eligible-need-nonapplication-voluntary"),row("F","eligible-no-need"),row("G","ineligible")];
 const run=(rr=rows,ss=scope)=>auditSupportAccessCohort(rr,ss);
 const a=run();check(a.status==="audit-only"&&a.eligibleNeed===5,"valid denominator");
 check(a.nonApplicationRate===2/5&&a.barrierNonApplicationRate===1/5&&a.unmetRate===4/5,"distinct rates");
 check(JSON.stringify(run([...rows,rows[0]].reverse()))===JSON.stringify(a),"duplicate and order invariant");
 check(run(rows.slice(1)).reason==="incomplete-school-coverage","missing is not no need");
 check(run([...rows,{...rows[0],state:"eligible-no-need"}]).reason==="conflicting-school-classification","conflict");
 check(run([...rows,{...rows[0],sourceVersion:"other"}]).reason==="conflicting-school-classification","source conflict");
 const change=(i,patch)=>rows.map((r,j)=>i===j?{...r,...patch}:r);
 for(const patch of [{approval:"pending"},{withdrawn:true},{publicationSafe:false},{independentlyReviewed:false},{sourceRef:""},{sourceVersion:""},{programmeId:"Q"},{programmeVersion:"v2"},{period:"2027-04"},{asOf:"2027-04-06"},{definition:"other"},{state:"unknown"},{schoolCode:"X"},{raw:"disallowed"}]){
  const v=run(change(0,patch));check(v.status==="withheld"&&v.counts===null&&v.unmetRate===null,"invalid row "+Object.keys(patch)[0]);
 }
 for(const patch of [{applicationRequired:false},{universeVerified:false},{programmeVersion:""},{sourceRef:""},{sourceVersion:""},{asOf:"2027-02-30"},{asOf:"2027-03-31"},{expectedSchoolCodes:["A","A"]},{expectedSchoolCodes:[]},{extra:"disallowed"}])check(run(rows,{...scope,...patch}).status==="withheld","scope "+Object.keys(patch)[0]);
 for(const state of ["eligibility-unknown","eligible-need-unknown"]){
  const v=run(change(5,{state}));check(v.reason==="eligibility-or-need-unknown"&&v.eligibleNeed===null&&v.nonApplicationRate===null&&v.unmetRate===null,"uncertain denominator "+state);
 }
 const unknownReason=run(change(4,{state:"eligible-need-nonapplication-reason-unknown"}));check(unknownReason.nonApplicationRate===2/5&&unknownReason.barrierNonApplicationRate===null&&unknownReason.unmetRate===4/5,"reason unknown not barrier");
 const unknownOutcome=run(change(2,{state:"eligible-need-applied-outcome-unknown"}));check(unknownOutcome.nonApplicationRate===2/5&&unknownOutcome.unmetRate===null,"outcome unknown not unmet");
 const zero=run(rows.map(r=>({...r,state:"eligible-no-need"})));check(zero.reason==="zero-denominator"&&zero.eligibleNeed===0&&zero.unmetRate===null,"verified zero is not rate zero");
 check(auditSupportAccessCohort([],null).counts===null,"default held");
 const references=["2025-Q19","2025-Q21","2025-Q11","2025-Q13","2025-Q25","2026-H001·H012 관련 분석"].map(id=>({id}));
 for(const level of ["school","office","province","ministry","national"]){
  const p=buildDeliberationFollowup(level,"강원",references);
  const entries=p.entries.filter(e=>["followup-access","followup-access-aggregation"].includes(e.id));
  const measures=p.measures.filter(m=>m.id.startsWith("support-"));
  check(entries.length===2&&entries.every(e=>e.sourceRefs.includes("DD7")&&e.sourceRefs.includes("DD8")&&e.kind==="proposal"),"entries "+level);
  check(measures.length===3&&measures.every(m=>m.observedValue===null&&m.observedNumerator===null&&m.observedDenominator===null&&m.sourceRefs.includes("DD7")&&m.sourceRefs.includes("DD8")),"measures "+level);
  check(p.supportAccessAudit.status==="withheld"&&p.supportAccessAudit.counts===null&&p.sourceRefs.includes("DD7")&&p.sourceRefs.includes("DD8"),"unmeasured "+level);
 }
 const over=buildDeliberationFollowup("school","재외한국학교",references);check(over.entries.find(e=>e.id==="followup-access").text.includes("현지 운영주체"),"overseas boundary");
 return n;
}
console.log("support access cohort: "+checks()+" cases passed");
