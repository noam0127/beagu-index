// #592 synthetic approval-transition regression; no production access.
import {auditHistoricalApprovalTransition} from "../scripts/audit-institution-approval-transitions.mjs";
function runChecks(audit){
 const approved="VERIFIED_LEGACY_RESTORATION";
 const make=()=>({history:{schoolIdsByYear:{2023:["A000001","A000002"],2024:["A000001"],2025:[]}},percentiles:{publication_status:"LV0_EXISTING_PUBLIC_SCOPE",years:[2023,2024,2025],rows:[{school_id:"A000001",statuses:[approved,approved,"PENDING"],percentiles:[30,40,null]},{school_id:"A000002",statuses:[approved,"PENDING","PENDING"],percentiles:[60,null,null]}]}});
 let n=0; const check=(condition,name)=>{if(!condition)throw Error("FAIL "+name);n++};
 const scenario=(change)=>{const a=make(),b=make();change(b);return audit(a,b)};
 const rejects=(change)=>{try{scenario(change)}catch(e){return e.message==="PUBLIC_APPROVAL_INPUT_INVALID"}return false};
 check(scenario(()=>{}).status==="no-transition-detected","same");
 check(scenario(x=>x.percentiles.rows.reverse()).status==="no-transition-detected","row order");
 check(scenario(x=>x.history.schoolIdsByYear[2025].push("A000003")).status==="additions-review","record addition only");
 check(scenario(x=>{x.history.schoolIdsByYear[2023].push("A000003");x.percentiles.rows.push({school_id:"A000003",statuses:[approved,"PENDING","PENDING"],percentiles:[10,null,null]})}).years[0].approvalAdded,"approved addition");
 check(scenario(x=>{x.history.schoolIdsByYear[2023].pop();x.percentiles.rows.pop()}).status==="withdrawal-or-correction-review","withdrawal record and approval");
 check(scenario(x=>x.percentiles.rows[1].statuses[0]="PENDING").years[0].approvalRemoved,"approval withdrawal only");
 check(scenario(x=>x.percentiles.rows[0].percentiles[0]=31).years[0].approvedValueChanged,"approved correction");
 check(scenario(x=>x.percentiles.rows[0].percentiles[2]=99).status==="no-transition-detected","pending values ignored");
 check(scenario(x=>x.percentiles.rows[0].statuses[0]="EXISTING_PUBLIC_VALUE_PRESERVED").status==="no-transition-detected","approved status alias");
 check(rejects(x=>x.history.schoolIdsByYear[2023].pop()),"stale approval");
 check(rejects(x=>x.percentiles.rows.push(x.percentiles.rows[0])),"duplicate rows");
 check(rejects(x=>x.history.schoolIdsByYear[2023].push("A000001")),"duplicate records");
 check(rejects(x=>x.percentiles.rows[0].percentiles[0]=101),"invalid score");
 check(rejects(x=>x.percentiles.publication_status="PRIVATE"),"nonpublic scope");
 check(rejects(x=>x.percentiles.years=[2025,2024,2023]),"wrong years");
 const result=scenario(x=>x.percentiles.rows[0].percentiles[0]=31);
 check(!JSON.stringify(result).includes("A000001")&&!JSON.stringify(result).includes('"percentiles"')&&result.requiresCrossReleaseReview===true,"safe output");
 return n;
}
console.log("historical approval transition cases passed: "+runChecks(auditHistoricalApprovalTransition));
