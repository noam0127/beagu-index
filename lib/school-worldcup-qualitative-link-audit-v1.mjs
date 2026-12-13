// Private exploratory cross-check. No text, row keys, school IDs or assignments returned.
import {province,schoolTuple} from "./school-worldcup-school-identity-v1.mjs";
import {parseSurveyOffice} from "./school-worldcup-school-profile-audit-v1.mjs";
import {culturePilotHeader} from "./school-worldcup-cluster-pilot-v1.mjs";
import {scanContext} from "./school-worldcup-qualitative-context-v1.mjs";
import {tradeoffVocabulary} from "./school-worldcup-tradeoffs-v1.mjs";
import {concreteEvidenceFields,decodeConcreteEvidence} from "./school-worldcup-concrete-evidence-v1.mjs";
const norm=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
const regions=["경기","서울","부산","경남","인천","경북","대구","충남","전남권(구 전라남도)","전북","충북","강원","대전","광주권(구 광주광역시)","울산","제주","세종","재외한국학교","기타·지역 분류 어려움"];
const region=x=>x===regions[8]?"전남":x===regions[13]?"광주":province(x);
const codes=Object.freeze(Object.values(tradeoffVocabulary).flatMap(x=>Object.keys(x)));
const direct=Object.freeze(["studyroom_massage_chair","studyroom_ice_dispenser","studyroom_coffee_machine","ample_parking","individual_dual_monitor","usable_teacher_restroom","toilet_hot_water","teacher_cctv_management","complaint_first_response_team"]);
const fields=direct.map(code=>{const f=concreteEvidenceFields.find(x=>x.code===code);if(!f||!codes.includes(code))throw Error("UNVERIFIED_DIRECT_CODE");return {...f,offset:f.offset+(f.table==="facilities"?51:0)}});
const prompts=Object.freeze({additional:{offset:109,header:"Q51. 학교에 대한 추가적인 정보를 써주세요."},improvement:{offset:110,header:"현재 근무하고 계신 학교에서 개선되었으면 하는 점을 알려주세요."}});
const statuses=["selected","not_selected","neutral","unknown","not_applicable","conflict","unrecognized","missing"];
const count=()=>({selected:0,not_selected:0,neutral:0,unknown:0,not_applicable:0,conflict:0,unrecognized:0,missing:0});
const schoolCounts=()=>({selectedOnly:0,notSelectedOnly:0,mixed:0,insufficient:0});
function classifySchoolEvidence(s,min){
 if(!s||![1,2].includes(min)||!statuses.every(k=>Number.isSafeInteger(s[k])&&s[k]>=0))throw Error("INVALID_EVIDENCE");
 if(s.selected&&s.not_selected)return "mixed";
 if(s.selected+s.not_selected<min)return "insufficient";
 return s.selected?"selectedOnly":"notSelectedOnly";
}
function runQualitativeLinkAudit({index,culture,responses}){
 const c=culture,r=responses;
 if(typeof index?.currentTupleStatus!=="function"||[c,r].some(t=>!Array.isArray(t?.header)||!Array.isArray(t.rows)||t.firstRow!==2||!t.revision||!Number.isSafeInteger(t.expectedRows)||t.expectedRows<t.rows.length)||c.revision!==r.revision||c.expectedRows!==r.expectedRows||c.rows.length!==r.rows.length)throw Error("UNVERIFIED_ALIGNMENT");
 if(JSON.stringify(c.header.map(norm))!==JSON.stringify(culturePilotHeader)||r.header.length!==111||fields.some(f=>norm(r.header[f.offset])!==f.header)||Object.values(prompts).some(p=>norm(r.header[p.offset])!==p.header))throw Error("UNVERIFIED_HEADER");
 for(let j=0;j<11;j++)if(norm(c.header[23+j])!==norm(r.header[j]))throw Error("UNVERIFIED_OVERLAP");
 const groups=new Map();let candidateRows=0,heldRows=0;
 const aggregates=Object.fromEntries(codes.map(code=>[code,Object.fromEntries(Object.keys(prompts).map(kind=>[kind,{matchedRows:0,cautionRows:0,unflaggedRows:0,matchedSchools:0,unflaggedSchools:0}]))]));
 const cross=Object.fromEntries(direct.map(code=>[code,Object.fromEntries(Object.keys(prompts).map(kind=>[kind,{sameRow:count(),sameRowUnflagged:count(),schoolOneRow:schoolCounts(),schoolTwoRows:schoolCounts()}]))]));
 const coverage=Object.fromEntries(Object.keys(prompts).map(kind=>[kind,{comments:0,matchedComments:0,nonanswers:0,blank:0}]));
 for(let i=0;i<c.rows.length;i++){
  const a=c.rows[i],b=r.rows[i];if(!Array.isArray(a)||a.length>34||!Array.isArray(b)||b.length>111)throw Error("INVALID_ROW");
  for(let j=0;j<11;j++)if(norm(a[23+j])!==norm(b[j]))throw Error("OVERLAP_MISMATCH");
  const rp=region(norm(a[0])),n=norm(a[20]),type=norm(a[21]),chosen=regions.map((_,j)=>norm(a[j+1])?j:-1).filter(j=>j>=0);
  if(!rp||!n||!["① 공립초등학교","③ 국립초등학교"].includes(type)||chosen.length!==1||region(regions[chosen[0]])!==rp){heldRows++;continue}
  const o=parseSurveyOffice(rp,a[chosen[0]+1]);if(!o||index.currentTupleStatus(rp,o,n)!=="current_candidate"){heldRows++;continue}
  const key=schoolTuple(rp,o,n);if(!key){heldRows++;continue}
  if(!groups.has(key))groups.set(key,{objective:Object.fromEntries(direct.map(x=>[x,count()])),mentions:Object.fromEntries(Object.keys(prompts).map(x=>[x,new Set()])),unflagged:Object.fromEntries(Object.keys(prompts).map(x=>[x,new Set()]))});
  const g=groups.get(key);candidateRows++;
  const rowStatus={};
  for(const f of fields){const status=decodeConcreteEvidence(f.code,b[f.offset]);if(!statuses.includes(status))throw Error("INVALID_OBJECTIVE_STATUS");g.objective[f.code][status]++;rowStatus[f.code]=status}
  for(const [kind,p] of Object.entries(prompts)){
   const q=scanContext({year:2026,kind,header:r.header[p.offset],first:2,last:2,ranges:[{lo:2,hi:2,rows:[[b[p.offset]]]}]});
   for(const k of Object.keys(coverage[kind]))coverage[kind][k]+=q[k];
   for(const [code,v] of Object.entries(q.codeCounts)){
    if(!v.matched)continue;
    const s=aggregates[code][kind];s.matchedRows++;s.cautionRows+=v.caution;s.unflaggedRows+=v.unflagged;
    g.mentions[kind].add(code);if(v.unflagged)g.unflagged[kind].add(code);
    if(Object.hasOwn(cross,code)){const x=cross[code][kind];x.sameRow[rowStatus[code]]++;if(v.unflagged)x.sameRowUnflagged[rowStatus[code]]++}
   }
  }
 }
 for(const g of groups.values())for(const kind of Object.keys(prompts))for(const code of g.mentions[kind]){
  const s=aggregates[code][kind];s.matchedSchools++;if(g.unflagged[kind].has(code))s.unflaggedSchools++;
  if(Object.hasOwn(cross,code)){
   const x=cross[code][kind];x.schoolOneRow[classifySchoolEvidence(g.objective[code],1)]++;x.schoolTwoRows[classifySchoolEvidence(g.objective[code],2)]++;
  }
 }
 return Object.freeze({rowsRead:c.rows.length,candidateRows,heldRows,candidateSchools:groups.size,coverage,lexicalCodes:codes.length,directCodes:direct.length,lexicalAggregates:aggregates,objectiveCrossChecks:cross,independentReview:false,uniqueRespondentsVerified:false,schoolFactsVerified:false,approvedMembership:null,approvedTradeoffs:null,status:"review_queue_only"});
}
export {classifySchoolEvidence,runQualitativeLinkAudit};
