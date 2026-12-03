// Isolated server candidate. This module is not a public aggregate reader.
import {prepareEditedRegistration,TYPES} from './mbti-edited-source.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const idOk=v=>typeof v==='string'&&/^[A-Z0-9]{7}$/.test(v);
const forbidden=new Set(['Q19','Q20','Q31','Q50','Q51']);
const validNum=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys.slice().sort().join(',');
const core=new Set(['Q01','Q04','Q05','Q06','Q07','Q10','Q11','Q49_1','Q49_2']);
const fail=()=>{throw Error('MBTI_PRIVATE_AGGREGATE_INVALID')};
export function makePrivateAggregateDraft(input){
 const ids=input?.matrix?.slice(1).map(r=>r[0]);
 if(!Array.isArray(ids)||!ids.length||ids.some(x=>!idOk(x))||new Set(ids).size!==ids.length||typeof input.isNonAnswer2026!=='function')fail();
 // Existing projector executes once; no research input and no client-selected policy.
 const result=prepareEditedRegistration({...input,eligibleSchoolIds:ids,policy:{aggregateEnabled:true,minSchools:10,minCell:5}});
 const d=result.mbtiDraft, aggregates=Object.fromEntries(Object.entries(d.aggregates).filter(([,a])=>d.schoolCount-a.schools>=10)), classified=Object.values(d.schools).filter(s=>s.status==='published').length;
 const typeCounts=Object.fromEntries(TYPES.map(t=>[t,Object.values(d.schools).filter(s=>s.type===t).length]));
 for(const [t,a] of Object.entries(aggregates)){
  if(!TYPES.includes(t)||!exact(a,['status','year','edition','asOf','type','schools','classifiedSchools','metrics','questions'])||a.status!=='published'||a.year!==2026||a.edition!==null||a.asOf!==d.asOf||a.type!==t||a.schools!==typeCounts[t]||a.schools<10||a.classifiedSchools!==classified||!a.metrics||Array.isArray(a.metrics)||!Array.isArray(a.questions))fail();
  for(const [key,m] of Object.entries(a.metrics))if(!core.has(key)||!exact(m,['schools','mean','overall'])||!Number.isInteger(m.schools)||!validNum(m.schools,10,a.schools)||!validNum(m.mean,1,5)||!validNum(m.overall,1,5))fail();
  const seen=new Set();for(const q of a.questions){const c=input.catalog[q.questionId],key=q.questionId+':'+q.row;
   if(!exact(q,['questionId','row','kind','schools','choices'])||!/^Q(?:0[1-9]|[1-4][0-9])$/.test(q.questionId)||forbidden.has(q.questionId)||!c||c.kind==='time'||!Number.isInteger(q.row)||(c.kind==='grid'?(q.row<0||q.row>=c.rows.length):q.row!==-1)||seen.has(key)||q.kind!==((c.kind==='multi'||q.questionId==='Q45')?'school_weighted_selection_rate':'school_weighted_choice_rate')||!Number.isInteger(q.schools)||!validNum(q.schools,10,a.schools)||!Array.isArray(q.choices)||!q.choices.length)fail();seen.add(key);
   const options=c.kind==='grid'?c.columns:c.options,labels=new Set();for(const v of q.choices){if(!exact(v,['label','mean','overall'])||!options.includes(v.label)||v.label==='기타'||/^기타(?:\s|[:(])/.test(v.label)||input.isNonAnswer2026(v.label)||labels.has(v.label)||!validNum(v.mean,0,100)||!validNum(v.overall,0,100))fail();labels.add(v.label)}
  }
 }
 const privateDraft={source:'registered_2026_edited_sheet',year:2026,edition:null,asOf:d.asOf,schoolCount:d.schoolCount,scope:[...ids].sort(),publication:'BLOCKED_PENDING_REVIEW',aggregates};
 // R6e publication wrapper still sees exactly its existing no-aggregate contract.
 const schoolDraft={...d,aggregates:{},policy:{...d.policy,aggregateEnabled:false}};
 return {rows:result.rows,verification:result.verification,schoolDraft,privateDraft};
}
export async function registerWithPrivateAggregate({actor,session,input,comparisons=null,rpc}={}){
 if(!uuid(actor)||!uuid(session)||typeof rpc!=='function')throw Error('MBTI_REGISTRATION_AUTH');
 const p=makePrivateAggregateDraft(input);
 const {data,error}=await rpc('beagu_2026_edited_publish_mbti_r6f',{p_actor:actor,p_session:session,p_rows:p.rows,p_comparisons:comparisons,p_draft:p.schoolDraft,p_private:p.privateDraft});
 if(error||data?.ok!==true||data.schools!==p.verification.schools||typeof data.edition!=='string'||!/^2026:[1-9]\d*:[1-9]\d*$/.test(data.edition)||Number(data.edition.split(':')[2])!==data.schools)throw Error('MBTI_REGISTRATION_REJECTED');
 // Do not return private group counts or payload in the registration response.
 return {ok:true,schools:data.schools,eligible:p.verification.eligible,edition:data.edition};
}
