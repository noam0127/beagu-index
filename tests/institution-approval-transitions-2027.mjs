// #592 synthetic approval-transition regression; no production access.
import {auditHistoricalApprovalTransition,classifyPublicParticipationTransition,auditPublicParticipationTransition} from "../scripts/audit-institution-approval-transitions.mjs";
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

import assert from "node:assert/strict";
import {createHash} from "node:crypto";
function run2026TransitionTests(classify){
 let n=0;const check=(ok,label)=>{if(!ok)throw Error("FAIL "+label);n++};
 const make=(ids=["A000001","A000002"],rev="a".repeat(32),at="2026-12-10T03:00:00Z")=>({updatedAt:at,certificate:{year:2026,scope:"public_valid_school_participation_v1",status:"complete",revision:rev,schoolIds:ids}});
 const later="2026-12-10T04:00:00Z",r="b".repeat(32);
 const a=make();
 check(classify(a,make()).status==="no-transition-detected","same");
 check(classify(a,make(["A000001","A000002"],"a".repeat(32),later)).status==="no-transition-detected","time only");
 check(classify(a,make(["A000001","A000002","A000003"],r,later)).status==="additions-review","add");
 check(classify(a,make(["A000001"],r,later)).status==="withdrawal-or-membership-correction-review","remove");
 const mixed=classify(a,make(["A000002","A000003"],r,later));
 check(mixed.membershipAdded&&mixed.membershipRemoved&&mixed.requiresCrossReleaseReview,"mixed");
 check(classify(a,make(["A000002","A000001"],r,later)).status==="revision-only-review","order change");
 const reject=(b,msg)=>{try{classify(a,b)}catch(e){return e.message===msg}return false};
 check(reject(make(["A000001"],"a".repeat(32),later),"PUBLIC_2026_TRANSITION_REVISION_INCONSISTENT"),"inconsistent");
 check(reject(make(["A000001"],r,"2026-12-09T00:00:00Z"),"PUBLIC_2026_TRANSITION_TIME_REVERSED"),"rollback");
 check(reject(make(["A000001","A000001"],r,later),"PUBLIC_2026_TRANSITION_INPUT_INVALID"),"duplicate");
 check(reject(make([],r,later),"PUBLIC_2026_TRANSITION_INPUT_INVALID"),"empty");
 check(reject(make(["private"],r,later),"PUBLIC_2026_TRANSITION_INPUT_INVALID"),"invalid id");
 const wrong=make();wrong.certificate.scope="private";
 check(reject(wrong,"PUBLIC_2026_TRANSITION_INPUT_INVALID"),"scope");
 check(!JSON.stringify(mixed).includes("A00000")&&!JSON.stringify(mixed).includes("schoolIds"),"safe output");
 return n;
}
console.log("2026 public participation transition core cases passed: "+run2026TransitionTests(classifyPublicParticipationTransition));
const captureRows=(ids,updated)=>[{id:1,updated_at:updated,survey_detail_v1:{participation2026:{year:2026,scope:"public_valid_school_participation_v1",status:"complete",schoolIds:ids,revision:createHash("md5").update("["+ids.map(id=>JSON.stringify(id)).join(", ")+"]").digest("hex")}}}];
const prev={observedAt:"2026-12-09T04:00:00Z",rows:captureRows(["A000001","A000002"],"2026-12-09T03:00:00Z")},now=Date.parse("2026-12-10T04:00:00Z"),current=captureRows(["A000002"],"2026-12-10T03:00:00Z");
assert.equal(auditPublicParticipationTransition(prev,current,now).status,"withdrawal-or-membership-correction-review");
const bad=structuredClone(current);bad[0].survey_detail_v1.participation2026.revision="0".repeat(32);
assert.throws(()=>auditPublicParticipationTransition(prev,bad,now),/PUBLIC_CERTIFICATE_DIGEST_MISMATCH/);
assert.throws(()=>auditPublicParticipationTransition(prev,captureRows(["A000002"],"2026-12-08T03:00:00Z"),now),/PUBLIC_CERTIFICATE_STALE/);
assert.throws(()=>auditPublicParticipationTransition({...prev,observedAt:"2026-12-11T00:00:00Z"},current,now),/PUBLIC_2026_PREVIOUS_CAPTURE_TIME_INVALID/);
console.log("2026 public participation verified-wrapper cases passed: 4");
