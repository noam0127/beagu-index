// v1.28.05 열린 코트 R4. Server-only reconciliation and publication orchestration; no runtime activation.
const idOK=s=>typeof s==='string'&&/^[A-Z0-9]{7}$/.test(s);
const fail=s=>{throw Error('OPEN_COURT_'+s)};
export function reconcileOpenCourtSources({vi13Rows,editionRows,questionRows=[],vi13At,questionAt,editionAt,now=Date.now()}){
 const timestamp=v=>{const n=Date.parse(v);if(!Number.isFinite(n)||n>now+60000)fail('SOURCE_TIME');return n};
 const vt=timestamp(vi13At),et=timestamp(editionAt),qt=questionAt==null?null:timestamp(questionAt);
 const map=(rows,why)=>{
  if(!Array.isArray(rows)||rows.length>10000)fail(why);
  const m=new Map();
  for(const r of rows){const id=r?.school_id;if(!idOK(id)||m.has(id))fail(why);m.set(id,r)}
  return m;
 };
 const v=map(vi13Rows,'VI13_IDS'),e=map(editionRows,'EDITION_IDS'),q=map(questionRows,'QUESTION_IDS');
 const freshVI13=now-vt<=48*3600000&&vt>=et;
 const freshQuestion=qt!==null&&qt>=et&&now-qt<=48*3600000;
 const ids=[...new Set([...v.keys(),...e.keys(),...q.keys()])].sort();
 const counts={autoOnly:0,editionOnly:0,common:0,questionOnly:0,staleQuestion:0,questionReady:0};
 const schools=ids.map(school_id=>{
  const a=v.get(school_id),b=e.get(school_id),c=q.get(school_id);
  const source=a&&b?'common':a?'autoOnly':b?'editionOnly':'questionOnly';counts[source]++;
  const percentile=a&&freshVI13&&typeof a.percentile==='number'&&Number.isFinite(a.percentile)&&a.percentile>=0&&a.percentile<=100?a.percentile:null;
  const questionReady=!!c&&freshQuestion&&c.school_match_status==='EXACT_REGION_OFFICE_NAME';
  if(questionReady)counts.questionReady++;else if(c)counts.staleQuestion++;
  return {school_id,source,percentileCandidate:percentile,retainExisting:!!b,questionReady};
 });
 return {schools,counts,freshVI13,freshQuestion};
}
export function reconcileCompleteEdition({plan,prepared,matrix,scopePolicy,catalog,filterEdited2026Results,heldIds=[]}){
 // Complete, fresh, privately generated matrix only. Never synthesize MBTI or raw responses.
 if(!plan?.freshVI13||!Array.isArray(plan.schools)||!Array.isArray(matrix)||!Array.isArray(prepared?.rows)||!scopePolicy||typeof filterEdited2026Results!=='function')fail('COMPLETE_SOURCE_REQUIRED');
 const rows=prepared.rows,byId=new Map(rows.map(r=>[r.school_id,r])),matrixById=new Map(matrix.slice(1).map(r=>[r[0],r]));
 if(byId.size!==rows.length||matrixById.size!==rows.length)fail('DUPLICATE_EDITION');
 const held=new Set(heldIds),planById=new Map(plan.schools.map(s=>[s.school_id,s]));
 const missing=plan.schools.filter(s=>(s.retainExisting||s.percentileCandidate!==null)&&!byId.has(s.school_id)&&!held.has(s.school_id));
 if(missing.length)fail('COMPLETE_SOURCE_MISSING_SCHOOLS');
 const allowed=new Set(scopePolicy.questionIds||[]),rules=scopePolicy.questionRules||{};
 const factual=new Set(['Q19','Q20','Q32','Q33','Q35','Q36','Q37','Q42','Q46','Q47','Q48']);
 // Never treat a generic scope or minimum count alone as proof of safety.
 // The verified policy must explicitly enable fixed-choice output and temporal release.
 // In absence of field-specific rules, omit only that item.
 const output=rows.map(row=>{
  const raw=matrixById.get(row.school_id);if(!raw)fail('MATRIX_SCOPE');
  const p=planById.get(row.school_id);
  // VI13 ranking and matrix must share a comparison cohort; no hybrid percentile calculation.
  if(p?.percentileCandidate!==null&&p?.percentileCandidate!==undefined&&row.percentile!==p.percentileCandidate)fail('PERCENTILE_COHORT_MISMATCH');
  const questions=raw[25]>0?[]:filterEdited2026Results(row.questions).flatMap(q=>{
   const rule=rules[q.questionId],meta=catalog[q.questionId];
   if(!allowed.has(q.questionId)||!meta||!rule||rule.temporalSafe!==true||!Number.isSafeInteger(rule.minValid)||rule.minValid<1||(rule.minValid===1&&!(rule.kind==='school_fact'&&factual.has(q.questionId))))return [];
   const i=Number(q.questionId.slice(1));let groups;try{groups=JSON.parse(raw[26+i])}catch{return []}
   const g=groups?.[meta.kind==='grid'?q.row:0];
   if(!Number.isSafeInteger(g?.n)||g.n<rule.minValid)return [];
   // Q19/Q20 use the existing normalized school-time representation only.
   if(meta.kind==='time')return rule.kind==='school_fact'&&rule.allowTime===true&&q.values.length===1?[q]:[];
   if(meta.kind==='multi'||q.questionId==='Q45'){
    if(rule.allowMulti!==true||!Number.isSafeInteger(rule.minCell)||rule.minCell<2||!Array.isArray(g.c))return [];
    const opts=meta.kind==='grid'?meta.columns:meta.options;
    const values=q.values.filter(v=>{const k=opts.indexOf(v);return k>=0&&g.c[k]>=rule.minCell&&g.n-g.c[k]>=rule.minCell;});
    return values.length?[{...q,values}]:[];
   }
   return q.values.length===1?[q]:[];
  });
  return {school_id:row.school_id,percentile:raw[25]===0&&scopePolicy.percentile===true&&scopePolicy.percentileTemporalSafe===true?row.percentile:null,questions};
 });
 const schools=Object.fromEntries(output.map(row=>{
  const s=prepared.schoolDraft.schools[row.school_id],raw=matrixById.get(row.school_id);
  return [row.school_id,raw[25]===0&&scopePolicy.mbti===true&&scopePolicy.mbtiTemporalSafe===true&&Number.isSafeInteger(scopePolicy.mbtiMinComplete)&&scopePolicy.mbtiMinComplete>=1&&raw[16]>=scopePolicy.mbtiMinComplete?s:{status:'not_published'}];
 }));
 // Private type aggregates from a different membership cannot be carried across.
 // Keep them private and recompute after the field/scope projection is consistent.
 const schoolDraft={...prepared.schoolDraft,schools,aggregates:{}};
 const allTypesPreserved=Object.keys(schools).every(id=>JSON.stringify(schools[id])===JSON.stringify(prepared.schoolDraft.schools[id]));
 const privateDraft={...prepared.privateDraft,aggregates:allTypesPreserved?prepared.privateDraft.aggregates:{}};
 return {...prepared,rows:output,schoolDraft,privateDraft,verification:{...prepared.verification,eligible:output.filter(r=>r.percentile!==null).length}};
}
export async function runOpenCourtHourly({now=Date.now(),lastSuccessAt=null,readSources,readCompleteMatrix,prepare,register,scopePolicy,verifiedScopeRevision,catalog,filterEdited2026Results,buildComparisons,hash}){
 if(typeof readSources!=='function'||typeof readCompleteMatrix!=='function'||typeof prepare!=='function'||typeof register!=='function'||typeof hash!=='function')fail('DEPENDENCIES');
 if(lastSuccessAt!==null&&(!Number.isFinite(Date.parse(lastSuccessAt))||Date.parse(lastSuccessAt)>now))fail('LAST_SUCCESS_TIME');
 if(lastSuccessAt!==null&&now-Date.parse(lastSuccessAt)<3600000)return {status:'SKIPPED_HOURLY'};
 const source=await readSources();
 const plan=reconcileOpenCourtSources({...source,now});
 if(!scopePolicy||scopePolicy.revision!==verifiedScopeRevision)return {status:'SCOPE_UNCONFIRMED',counts:plan.counts};
 if(!plan.freshVI13)return {status:'VI13_STALE',counts:plan.counts};
 const full=await readCompleteMatrix();
 if(!full||!Number.isFinite(Date.parse(full.generatedAt))||Date.parse(full.generatedAt)>now+60000||now-Date.parse(full.generatedAt)>3600000||Date.parse(full.generatedAt)<Math.max(Date.parse(source.vi13At),Date.parse(source.editionAt)))return {status:'QUESTION_SOURCE_STALE',counts:plan.counts};
 const prepared=prepare(full);
 const candidate=reconcileCompleteEdition({plan,prepared,matrix:full.matrix,scopePolicy,catalog,filterEdited2026Results,heldIds:source.heldIds});
 // No loss of existing published comparisons or MBTI research on a routine refresh.
 // R5 integration must provide a consistent recomputation or keep old edition active.
 const comparisons=typeof buildComparisons==='function'?buildComparisons([full.matrix[0],...full.matrix.slice(1).filter(r=>r[25]===0)],scopePolicy):null;
 // Missing safe comparison values do not block school-level publication.
 // Do not carry an old comparison cohort forward under a new edition ID.
 const comparisonState=Array.isArray(comparisons)&&comparisons.length?'CURRENT':'NO_SAFE_COMPARISON';
 const sourceRevision=await hash(JSON.stringify([scopePolicy.revision,candidate.rows,candidate.schoolDraft.schools,candidate.privateDraft.aggregates,comparisons]));
 if(sourceRevision===source.lastSourceRevision)return {status:'UNCHANGED',counts:plan.counts};
 const result=await register({prepared:candidate,scopePolicy,verifiedScopeRevision,sourceRevision,expectedEdition:source.expectedEdition,comparisons});
 return {status:'PUBLISHED',counts:plan.counts,edition:result.edition,schools:result.schools,comparisonState};
}
