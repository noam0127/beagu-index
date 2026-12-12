// #592 development only: two historical public snapshots, no production write.
// Methodological reference: ABS, Treating aggregate data, 2021-11-08.
// https://www.abs.gov.au/statistics/understanding-statistics/data-confidentiality-guide/treating-aggregate-data
// Overlapping releases can disclose more than each release alone. This is an audit trigger,
// not a statistical disclosure-control guarantee, new threshold, or publication permission.
import fs from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {verifyPublicRow} from "./stage-institution-reports.mjs";

export function auditHistoricalApprovalTransition(previous,current) {
 const years=[2023,2024,2025];
 const allowed=new Set(["VERIFIED_LEGACY_RESTORATION","EXISTING_PUBLIC_VALUE_PRESERVED","VETTED_2025_EMPIRICAL_PERCENTILE"]);
 const validId=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
 const fail=()=>{throw Error("PUBLIC_APPROVAL_INPUT_INVALID")};
 const normalize=s=>{
  if(!s||!s.history||!s.percentiles||s.percentiles.publication_status!=="LV0_EXISTING_PUBLIC_SCOPE"||!Array.isArray(s.percentiles.years)||s.percentiles.years.join(",")!==years.join(",")||!Array.isArray(s.percentiles.rows))fail();
  const records=years.map(y=>{
   const ids=s.history.schoolIdsByYear?.[y];
   if(!Array.isArray(ids)||!ids.every(validId)||new Set(ids).size!==ids.length)fail();
   return new Set(ids);
  });
  const values=years.map(()=>new Map()), seen=new Set();
  for(const row of s.percentiles.rows){
   if(!row||!validId(row.school_id)||seen.has(row.school_id)||!Array.isArray(row.statuses)||row.statuses.length!==3||!Array.isArray(row.percentiles)||row.percentiles.length!==3)fail();
   seen.add(row.school_id);
   for(let i=0;i<years.length;i++){
    if(!allowed.has(row.statuses[i]))continue;
    const v=row.percentiles[i];
    if(!records[i].has(row.school_id)||typeof v!=="number"||!Number.isFinite(v)||v<0||v>100)fail();
    values[i].set(row.school_id,v);
   }
  }
  return {records,values};
 };
 const a=normalize(previous),b=normalize(current);
 const checks=years.map((year,i)=>{
  const oldRecords=a.records[i],newRecords=b.records[i],oldValues=a.values[i],newValues=b.values[i];
  return {year,recordAdded:[...newRecords].some(id=>!oldRecords.has(id)),recordRemoved:[...oldRecords].some(id=>!newRecords.has(id)),approvalAdded:[...newValues.keys()].some(id=>!oldValues.has(id)),approvalRemoved:[...oldValues.keys()].some(id=>!newValues.has(id)),approvedValueChanged:[...oldValues].some(([id,v])=>newValues.has(id)&&newValues.get(id)!==v)};
 });
 const withdrawalOrCorrection=checks.some(c=>c.recordRemoved||c.approvalRemoved||c.approvedValueChanged);
 const addition=checks.some(c=>c.recordAdded||c.approvalAdded);
 return {schema:"beagu.historical-approval-transition-audit.v1",status:withdrawalOrCorrection?"withdrawal-or-correction-review":addition?"additions-review":"no-transition-detected",requiresCrossReleaseReview:withdrawalOrCorrection||addition,years:checks,scope:"2023–2025 public record membership and approved Lv0 historical percentile values only; no school identifiers, values, cell counts or individual deductions in output",limitation:"No-transition is not proof of anonymity, current remote approval, or safety of any aggregate. Review overlapping reports and previously saved copies independently. This audit does not change school publication eligibility or authorize release."};
}

export async function loadHistoricalPublicSnapshot(root){
 const read=async p=>JSON.parse(await fs.readFile(path.join(root,"data",p),"utf8"));
 return {history:await read("public-2023-2025-school-records-v2.json"),percentiles:await read("public-lv0-percentiles-v1.2.json")};
}

/** Compare only verified public 2026 certificates, not school-level survey responses. */
export function classifyPublicParticipationTransition(previous,current){
 const bad=()=>{throw Error("PUBLIC_2026_TRANSITION_INPUT_INVALID")};
 const check=x=>{
  if(!x||typeof x.updatedAt!=="string"||!Number.isFinite(Date.parse(x.updatedAt)))bad();
  const c=x.certificate;
  if(c?.year!==2026||c.scope!=="public_valid_school_participation_v1"||c.status!=="complete"||typeof c.revision!=="string"||!/^[a-f0-9]{32}$/.test(c.revision)||!Array.isArray(c.schoolIds)||!c.schoolIds.length||!c.schoolIds.every(id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id))||new Set(c.schoolIds).size!==c.schoolIds.length)bad();
  return new Set(c.schoolIds);
 };
 const a=check(previous),b=check(current);
 if(Date.parse(current.updatedAt)<Date.parse(previous.updatedAt))throw Error("PUBLIC_2026_TRANSITION_TIME_REVERSED");
 const membershipAdded=[...b].some(id=>!a.has(id)),membershipRemoved=[...a].some(id=>!b.has(id));
 const revisionChanged=previous.certificate.revision!==current.certificate.revision;
 if((membershipAdded||membershipRemoved)&&!revisionChanged)throw Error("PUBLIC_2026_TRANSITION_REVISION_INCONSISTENT");
 const status=membershipRemoved?"withdrawal-or-membership-correction-review":membershipAdded?"additions-review":revisionChanged?"revision-only-review":"no-transition-detected";
 return {schema:"beagu.public-participation-transition-audit.v1",year:2026,status,membershipAdded,membershipRemoved,revisionChanged,requiresCrossReleaseReview:status!=="no-transition-detected",scope:"public school-record certificate membership only; no identifiers, scores or cell counts",limitation:"Membership changes do not establish their cause. A certificate cannot establish current permission for individual survey fields, field-level withdrawals, anonymity, or safety of historical PDF copies. Review independently; no change to existing eligibility or release permission."};
}

// A previous capture is checked at its recorded observation time; the current capture
// must also pass the existing production-public certificate freshness and MD5 checks now.
// Observation metadata supplied by the caller is not a signed capture or release authorization.
export function auditPublicParticipationTransition(previousCapture,currentRows,now=Date.now()){
 const observed=Date.parse(previousCapture?.observedAt);
 if(!Number.isFinite(observed)||!Number.isFinite(now)||observed>now)throw Error("PUBLIC_2026_PREVIOUS_CAPTURE_TIME_INVALID");
 const previous=verifyPublicRow(previousCapture.rows,observed);
 const current=verifyPublicRow(currentRows,now);
 return classifyPublicParticipationTransition(previous,current);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);
 if(args[0]==="--participation-2026"){
  if(args.length!==3)throw Error("Usage: node scripts/audit-institution-approval-transitions.mjs --participation-2026 <previous public capture JSON> <current public rows JSON>");
  const previous=JSON.parse(await fs.readFile(args[1],"utf8")),current=JSON.parse(await fs.readFile(args[2],"utf8"));
  console.log(JSON.stringify(auditPublicParticipationTransition(previous,current),null,2));
 }else{
  if(args.length!==2||args[0]===args[1])throw Error("Usage: node scripts/audit-institution-approval-transitions.mjs <previous public source root> <current public source root>");
  const previous=await loadHistoricalPublicSnapshot(args[0]),current=await loadHistoricalPublicSnapshot(args[1]);
  console.log(JSON.stringify(auditHistoricalApprovalTransition(previous,current),null,2));
 }
}
