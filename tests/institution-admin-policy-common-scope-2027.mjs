import {auditCommonAdminPolicy,buildCommonAdminPolicyPlan} from "../scripts/build-institution-reports.mjs";
function checks(){
 let n=0;const check=(ok,label)=>{if(!ok)throw Error("FAIL "+label);n++};
 const approval={approval:"public-approved",withdrawn:false,publicationSafe:true,independentReview:true};
 const p=(issuerCode,policyCode,schoolCodes,decisionVersion="V1")=>({...approval,issuerCode,policyCode,schoolCodes,decisionVersion});
 const s={...approval,completeCohort:true,outputApproved:true,period:"2027-Q1",definition:"D1",sourceRef:"FIXTURE",sourceVersion:"V1",policies:[p("A","X",["AAAAAAA","BBBBBBB"]),p("B","X",["AAAAAAA"])]};
 const r=(issuerCode,schoolCode,status="confirmed-concern")=>({...approval,issuerCode,policyCode:"X",decisionVersion:"V1",schoolCode,status,period:s.period,definition:s.definition,sourceRef:s.sourceRef,sourceVersion:s.sourceVersion});
 const rows=[r("A","AAAAAAA"),r("A","BBBBBBB"),r("B","AAAAAAA")];
 const run=(rs=rows,ss=s)=>auditCommonAdminPolicy(rs,ss);
 const a=run();check(a.status==="descriptive-audit-only"&&a.uniquePolicies===2&&a.sharedPolicies===1&&a.policySchoolPairs===3&&a.schoolsWithConfirmedConcern===2,"different units");
 check(a.actualSavings===null&&a.causalEffect===null,"no effects");
 check(JSON.stringify(run([...rows].reverse()))===JSON.stringify(a),"order independent");
 check(run(rows.slice(1)).reason==="incomplete-cohort","missing pair");
 check(run([...rows,rows[0]]).reason==="unexpected-or-duplicate-pair","duplicate pair");
 check(run([...rows,r("C","AAAAAAA")]).reason==="unexpected-or-duplicate-pair","unknown issuer");
 check(run(rows,{...s,outputApproved:false}).reason==="unverified-scope","output approval");
 check(run(rows,{...s,withdrawn:true}).status==="withheld","scope withdrawal");
 check(run(rows,{...s,policies:[...s.policies,p("A","X",["AAAAAAA"],"V2")]}).reason==="conflicting-policy-version","version conflict");
 check(run(rows,{...s,policies:[p("A","X",["AAAAAAA","AAAAAAA"])]}).reason==="invalid-policy-roster","duplicate roster");
 for(const patch of [{withdrawn:true},{publicationSafe:false},{independentReview:false},{approval:"private"},{period:"2027-Q2"},{sourceVersion:"V2"},{originalText:"private"},{decisionVersion:"V2"}])check(run([{...rows[0],...patch},...rows.slice(1)]).status==="withheld","invalid row "+JSON.stringify(patch));
 check(run([{...rows[0],status:"unknown"},...rows.slice(1)]).reason==="unknown-outcome","unknown not absence");
 const no=run(rows.map(x=>({...x,status:"confirmed-no-concern"})));check(no.uniquePolicies===0&&no.sharedPolicies===0&&no.policySchoolPairs===0,"verified zero");
 const one=run([{...rows[0],status:"confirmed-no-concern"},...rows.slice(1)]);check(one.sharedPolicies===0&&one.uniquePolicies===2,"single school not shared");
 const plan=buildCommonAdminPolicyPlan();check(plan.actualAudit.status==="withheld"&&plan.metrics.every(x=>x.observedValue===null&&x.observedNumerator===null&&x.observedDenominator===null),"public plan unmeasured");
 return n;
}
console.log("common policy: "+checks()+" cases passed");
