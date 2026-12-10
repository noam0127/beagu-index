import {filterEdited2026Results} from './closed-choice-privacy.mjs';
const ID=/^[A-Z0-9]{7}$/;
export function validPatternScope(body){
 if(!body||Object.keys(body).some(k=>!['action','schoolId','candidateIds'].includes(k))||body.action!=='similar-pattern'||typeof body.schoolId!=='string'||!ID.test(body.schoolId))return false;
 const ids=body.candidateIds;
 return Array.isArray(ids)&&ids.length>=1&&ids.length<=19&&ids.every(x=>typeof x==='string'&&ID.test(x)&&x!==body.schoolId)&&new Set(ids).size===ids.length;
}
function vector(row){
 const byQuestion=new Map(),seen=new Set(),invalid=new Set();
 if(!Array.isArray(row?.questions))return byQuestion;
 for(const q of filterEdited2026Results(row.questions)){
  if(['Q19','Q20','Q31','Q50','Q51'].includes(q.questionId))continue;
  const key=q.questionId+':'+q.row;
  if(seen.has(key)){invalid.add(q.questionId);continue;}
  seen.add(key);
  const m=byQuestion.get(q.questionId)||new Map();m.set(q.row,new Set(q.values));byQuestion.set(q.questionId,m);
 }
 for(const id of invalid)byQuestion.delete(id);
 return byQuestion;
}
function similarity(a,b){
 let count=0,total=0;
 for(const [id,x] of a){
  const y=b.get(id);if(!y)continue;
  let rows=0,sum=0;
  for(const [key,v] of x){const w=y.get(key);if(!w)continue;const union=new Set([...v,...w]);if(!union.size)continue;
   sum+=[...v].filter(s=>w.has(s)).length/union.size;rows++;}
  if(!rows||rows/Math.max(x.size,y.size)<0.6)continue;
  count++;total+=sum/rows;
 }
 if(count<8||count/Math.max(a.size,b.size)<0.6)return null;
 return total/count;
}
export function patternMatches(body,edited){
 if(!validPatternScope(body)||edited?.active!==true||!edited.schools||typeof edited.schools!=='object'||Array.isArray(edited.schools))return [];
 const ids=new Set([body.schoolId,...body.candidateIds]);
 if(Object.keys(edited.schools).some(id=>!ids.has(id)))return [];
 if(!Object.hasOwn(edited.schools,body.schoolId))return [];
 const a=vector(edited.schools[body.schoolId]);if(a.size<8)return [];
 const ranked=[];
 for(const id of body.candidateIds){
  if(!Object.hasOwn(edited.schools,id))continue;
  const score=similarity(a,vector(edited.schools[id]));
  if(score!==null&&score>=0.75)ranked.push({id,score});
 }
 // Never release per-question values, exact scores, counts or source rows.
 return ranked.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,5).map(x=>({schoolId:x.id}));
}
