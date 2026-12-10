// Offline school-level exploratory co-occurrence. Never exports school records or membership.
import {province,schoolTuple} from "./school-worldcup-school-identity-v1.mjs";
import {parseSurveyOffice} from "./school-worldcup-school-profile-audit-v1.mjs";
import {decodeConcreteEvidence,concreteEvidenceFields,auditConcreteEvidence} from "./school-worldcup-concrete-evidence-v1.mjs";
const regions=["경기","서울","부산","경남","인천","경북","대구","충남","전남권(구 전라남도)","전북","충북","강원","대전","광주권(구 광주광역시)","울산","제주","세종","재외한국학교","기타·지역 분류 어려움"];
const header=["B01. 학교가 있는 지역을 선택해 주세요.",...regions.map(x=>"B02. 학교의 관할 교육지원청을 선택해 주세요. ("+x+")"),"B03. 학교의 공식 명칭을 입력해 주세요.","B04. 학교 유형을 선택해 주세요."];
const pairs=Object.freeze([
 ["studyroom_ice_dispenser","mandatory_snack_fee"],
 ["ample_parking","teacher_cctv_management"],
 ["individual_dual_monitor","teacher_printer_management"],
 ["usable_teacher_restroom","nonvoluntary_vacation_rotation"],
 ["toilet_hot_water","inperson_leave_report"],
 ["studyroom_coffee_machine","actual_rest_access"],
 ["complaint_first_response_team","student_separation_support"],
 ["studyroom_massage_chair","actual_rest_access"]
].map(x=>Object.freeze(x)));
const norm=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
const region=x=>x===regions[8]?"전남":x===regions[13]?"광주":province(x);
function verifiedTables(t){
 const all=[t?.identity,t?.practice,t?.facilities];
 if(all.some(x=>!Array.isArray(x?.header)||!Array.isArray(x.rows)||x.firstRow!==2||typeof x.revision!=="string"||!x.revision||!Number.isSafeInteger(x.expectedRows)||x.expectedRows<x.rows.length))throw Error("UNVERIFIED_SOURCE_ALIGNMENT");
 if(all.some(x=>x.revision!==all[0].revision||x.rows.length!==all[0].rows.length||x.expectedRows!==all[0].expectedRows))throw Error("UNVERIFIED_SOURCE_ALIGNMENT");
 if(JSON.stringify(t.identity.header.map(norm))!==JSON.stringify(header))throw Error("UNVERIFIED_IDENTITY_HEADER");
 auditConcreteEvidence(t);
}
const blankPair=()=>({comparable:0,bothSelected:0,firstOnly:0,secondOnly:0,neither:0,discordantSchool:0,insufficientEvidence:0});
function schoolStatus(x,min){
 if(!x)return "insufficient";
 if(x.selected&&x.not_selected)return "discordant";
 if(x.selected+x.not_selected<min)return "insufficient";
 return x.selected?"selected":"not_selected";
}
function summarize(groups,min){
 const out=pairs.map(([a,b])=>{const counts=blankPair();
  for(const g of groups.values()){
   const x=schoolStatus(g[a],min),y=schoolStatus(g[b],min);
   if(x==="discordant"||y==="discordant"){counts.discordantSchool++;continue}
   if(x==="insufficient"||y==="insufficient"){counts.insufficientEvidence++;continue}
   counts.comparable++;
   if(x==="selected"&&y==="selected")counts.bothSelected++;else if(x==="selected")counts.firstOnly++;else if(y==="selected")counts.secondOnly++;else counts.neither++;
  }
  return Object.freeze({first:a,second:b,...counts});
 });return Object.freeze(out);
}
function auditSchoolPairs({index,tables}){
 if(typeof index?.currentTupleStatus!=="function")throw Error("UNVERIFIED_INDEX");
 verifiedTables(tables);
 const keys=[...new Set(pairs.flat())],descriptors=concreteEvidenceFields.filter(x=>keys.includes(x.code));
 const groups=new Map();let candidateRows=0,heldRows=0;
 for(let i=0;i<tables.identity.rows.length;i++){
  const row=tables.identity.rows[i];if(!Array.isArray(row)||row.length>22)throw Error("INVALID_IDENTITY_ROW");
  const p=region(norm(row[0])),n=norm(row[20]),type=norm(row[21]);const branches=regions.map((_,j)=>norm(row[j+1])).map((v,j)=>v?j:-1).filter(j=>j>=0);
  if(!p||!n||!["① 공립초등학교","③ 국립초등학교"].includes(type)||branches.length!==1||region(regions[branches[0]])!==p){heldRows++;continue}
  const o=parseSurveyOffice(p,row[branches[0]+1]);
  if(!o||index.currentTupleStatus(p,o,n)!=="current_candidate"){heldRows++;continue}
  const k=schoolTuple(p,o,n);if(!k){heldRows++;continue}
  if(!groups.has(k))groups.set(k,Object.fromEntries(keys.map(x=>[x,{selected:0,not_selected:0}])));
  const g=groups.get(k);candidateRows++;
  for(const d of descriptors){const r=tables[d.table].rows[i];if(!Array.isArray(r))throw Error("INVALID_EVIDENCE_ROW");const v=decodeConcreteEvidence(d.code,r[d.offset]);if(v==="selected"||v==="not_selected")g[d.code][v]++}
 }
 return Object.freeze({rowsRead:tables.identity.rows.length,candidateRows,heldRows,candidateSchools:groups.size,oneOrMoreDecisiveRows:summarize(groups,1),twoOrMoreDecisiveRows:summarize(groups,2),approvedTradeoffs:null,schoolMembership:null,uniqueRespondentsVerified:false});
}
export {auditSchoolPairs};
