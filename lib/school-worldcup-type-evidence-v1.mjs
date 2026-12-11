// Research-only group description screening. Never releases school or group assignments.
import {scanContext} from "./school-worldcup-qualitative-context-v1.mjs";
import {tradeoffVocabulary} from "./school-worldcup-tradeoffs-v1.mjs";
import {concreteEvidenceFields,decodeConcreteEvidence} from "./school-worldcup-concrete-evidence-v1.mjs";
const codes=Object.freeze(Object.values(tradeoffVocabulary).flatMap(x=>Object.keys(x)));
const direct=Object.freeze(["studyroom_massage_chair","studyroom_ice_dispenser","studyroom_coffee_machine","ample_parking","individual_dual_monitor","usable_teacher_restroom","toilet_hot_water","teacher_cctv_management","complaint_first_response_team"]);
const modelInputs=new Set(["individual_dual_monitor","usable_teacher_restroom","toilet_hot_water"]);
const fields=direct.map(code=>{const f=concreteEvidenceFields.find(x=>x.code===code);if(!f||!codes.includes(code))throw Error("UNVERIFIED_DIRECT_CODE");return {...f,offset:f.offset+(f.table==="facilities"?51:0)}});
const prompts=Object.freeze({additional:{offset:109,header:"Q51. 학교에 대한 추가적인 정보를 써주세요."},improvement:{offset:110,header:"현재 근무하고 계신 학교에서 개선되었으면 하는 점을 알려주세요."}});
const norm=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
function assertEvidenceHeader(header){
 if(!Array.isArray(header)||header.length!==111||fields.some(f=>norm(header[f.offset])!==f.header)||Object.values(prompts).some(p=>norm(header[p.offset])!==p.header))throw Error("UNVERIFIED_EVIDENCE_HEADER");
}
function newEvidence(){
 return {comments:{additional:0,improvement:0},mentions:{additional:new Set(),improvement:new Set()},unflagged:new Set(),objective:Object.fromEntries(direct.map(k=>[k,{selected:0,not_selected:0}]))};
}
function observeEvidence(g,row,header){
 assertEvidenceHeader(header);
 if(!Array.isArray(row)||row.length>111)throw Error("INVALID_EVIDENCE_ROW");
 for(const f of fields){const s=decodeConcreteEvidence(f.code,row[f.offset]);if(s==="selected"||s==="not_selected")g.objective[f.code][s]++}
 for(const [kind,p] of Object.entries(prompts)){
  const q=scanContext({year:2026,kind,header:header[p.offset],first:2,last:2,ranges:[{lo:2,hi:2,rows:[[row[p.offset]]]}]});
  g.comments[kind]+=q.comments;
  for(const [code,v] of Object.entries(q.codeCounts))if(v.matched){g.mentions[kind].add(code);if(kind==="additional"&&v.unflagged)g.unflagged.add(code)}
 }
}
function selectedOnly(e,code,min){
 const a=e.objective[code];
 return a.selected>=min&&a.not_selected===0;
}
function summarizeTypeEvidence(bins){
 if(!Array.isArray(bins)||!bins.length||bins.some(b=>!Array.isArray(b)||!b.length||b.some(p=>!p?.evidence||!Number.isSafeInteger(p.evidence.comments.additional)||!(p.evidence.mentions.additional instanceof Set)||!(p.evidence.mentions.improvement instanceof Set)||!(p.evidence.unflagged instanceof Set)||direct.some(k=>!p.evidence.objective[k]))))throw Error("INVALID_EVIDENCE_GROUPS");
 const all=bins.flat(),report={groups:bins.length,schools:all.length,groupsWithFiveCommentSchools:0,groupsWithAnyLexicalCandidate:0,groupsWithAnyRepeatedUnflaggedCandidate:0,groupsWithAnyOneRowCrosscheck:0,groupsWithAnyTwoRowCrosscheck:0,groupsWithAnyNonInputCrosscheck:0,lexicalCodesObserved:new Set(),repeatedUnflaggedCodes:new Set(),oneRowCodes:new Set(),twoRowCodes:new Set(),nonInputCodes:new Set(),improvementCodes:new Set()};
 for(const group of bins){
  const es=group.map(p=>p.evidence),commentSchools=es.filter(e=>e.comments.additional>0).length;
  if(commentSchools>=5)report.groupsWithFiveCommentSchools++;
  let lexical=false,repeated=false,one=false,two=false,nonInput=false;
  for(const code of codes){
   const mentions=es.filter(e=>e.mentions.additional.has(code));
   if(mentions.length){lexical=true;report.lexicalCodesObserved.add(code)}
   if(es.some(e=>e.mentions.improvement.has(code)))report.improvementCodes.add(code);
   // At least 2 distinct candidate schools, not 2 submission rows.
   const clean=mentions.filter(e=>e.unflagged.has(code));
   if(commentSchools<5||clean.length<2)continue;
   repeated=true;report.repeatedUnflaggedCodes.add(code);
   if(!direct.includes(code))continue;
   if(clean.filter(e=>selectedOnly(e,code,1)).length>=2){one=true;report.oneRowCodes.add(code);if(!modelInputs.has(code)){nonInput=true;report.nonInputCodes.add(code)}}
   if(clean.filter(e=>selectedOnly(e,code,2)).length>=2){two=true;report.twoRowCodes.add(code)}
  }
  if(lexical)report.groupsWithAnyLexicalCandidate++;if(repeated)report.groupsWithAnyRepeatedUnflaggedCandidate++;if(one)report.groupsWithAnyOneRowCrosscheck++;if(two)report.groupsWithAnyTwoRowCrosscheck++;if(nonInput)report.groupsWithAnyNonInputCrosscheck++;
 }
 const out=Object.fromEntries(Object.entries(report).map(([k,v])=>[k,v instanceof Set?v.size:v]));
 return Object.freeze({...out,additionalCommentSchools:all.filter(p=>p.evidence.comments.additional>0).length,improvementCommentSchools:all.filter(p=>p.evidence.comments.improvement>0).length,lexicalVocabulary:codes.length,directVocabulary:direct.length,minimumCommentSchools:5,minimumUnflaggedSchools:2,independentContextReview:false,approvedTradeoffs:null,approvedMembership:null,status:"review_queue_only"});
}
export {assertEvidenceHeader,newEvidence,observeEvidence,summarizeTypeEvidence};
