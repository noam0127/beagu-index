import {auditAdminPolicyFollowup,buildAdminPolicyFollowup,buildAdminWorkPlan,adminSchoolEntries} from "../scripts/build-institution-reports.mjs";
function checks(){
 let n=0;const ok=(x,l)=>{if(!x)throw Error(l);n++};
 const s={approval:"public-approved",withdrawn:false,publicationSafe:true,independentReview:true,completeCohort:true,outputApproved:true,policyKey:"FIXTURE",decisionVersion:"v1",period:"fixture-period",definition:"v1",sourceRef:"fixture",sourceVersion:"v1",schoolCodes:["AAAAAAA","BBBBBBB"]};
 const r=(schoolCode,changes={})=>({schoolCode,policyKey:s.policyKey,decisionVersion:s.decisionVersion,period:s.period,definition:s.definition,sourceRef:s.sourceRef,sourceVersion:s.sourceVersion,approval:"public-approved",withdrawn:false,publicationSafe:true,completeSchoolCohort:true,deduplicatedActions:true,semanticReview:true,due:10,notImplemented:2,implementedNoRecurrence:5,implementedRecurrence:2,implementedLegitimateRefresh:1,unknown:0,withdrawnAfterDue:0,...changes});
 const rows=s.schoolCodes.map(x=>r(x)),run=(rr=rows,ss=s)=>auditAdminPolicyFollowup(rr,ss);
 const a=run();ok(a.status==="descriptive-audit-only"&&a.eligibleOpportunities===20&&a.implementedOpportunities===16,"distinct denominators");
 ok(a.recurrenceNumerator===4&&a.recurrenceDenominator===16&&a.recurrenceRate===0.25&&a.implementationRate===0.8&&a.causalEffect===null,"refresh not recurrence");
 ok(JSON.stringify(run([...rows].reverse()))===JSON.stringify(a),"order invariant");
 for(const patch of [{withdrawn:true},{approval:"draft"},{publicationSafe:false},{outputApproved:false},{completeCohort:false},{independentReview:false},{schoolCodes:["AAAAAAA","AAAAAAA"]},{sourceVersion:"v2"}])ok(run(rows,{...s,...patch}).status==="withheld","scope fail closed");
 for(const patch of [{withdrawn:true},{semanticReview:false},{deduplicatedActions:false},{decisionVersion:"v2"},{period:"other"},{sourceRef:"other"},{due:11},{implementedRecurrence:-1},{extra:"raw"},{unknown:1,implementedNoRecurrence:4},{withdrawnAfterDue:1,implementedNoRecurrence:4}])ok(run([r("AAAAAAA",patch),rows[1]]).status==="withheld","row fail closed");
 ok(run([rows[0]]).reason==="incomplete-cohort","missing school");
 ok(run([rows[0],rows[0]]).status==="withheld","duplicate school");
 ok(run(s.schoolCodes.map(x=>r(x,{due:10,notImplemented:10,implementedNoRecurrence:0,implementedRecurrence:0,implementedLegitimateRefresh:0}))).reason==="zero-denominator","no implementation");
 const p=buildAdminPolicyFollowup();ok(p.actualAudit.recurrenceRate===null&&p.metrics.every(m=>m.observedValue===null),"no school observations");
 const plan=buildAdminWorkPlan({id:"AAAAAAA",region:"경기"});ok(plan.sourceRefs.includes("AWM9")&&adminSchoolEntries(plan).filter(e=>e.sourceRefs.includes("AWM9")).length>=3,"school report references");
 return n;
}
console.log("admin policy followup: "+checks()+" cases passed");
