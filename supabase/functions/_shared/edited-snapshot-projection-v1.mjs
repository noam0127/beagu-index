// Only the already approved closed-choice format is sent to the school API.
// No response counts, raw text or verification metadata leave the archive.
import {validateEditedSnapshot} from './edited-snapshot-v1.mjs';
import {isNonAnswer2026,normalizeSchoolTime2026} from './closed-choice-privacy.mjs';
export function projectEditedSnapshot(matrix,metadata,catalog,basics,options){
 const verification=validateEditedSnapshot(matrix,metadata,catalog,basics,options);
 const rows=matrix.slice(1).map(r=>{
  const questions=[];
  for(let i=0;i<50;i++){
   const id='Q'+String(i+1).padStart(2,'0');
   if(['Q31','Q50'].includes(id))continue;
   const c=catalog[id],groups=JSON.parse(r[27+i]),options=c.kind==='grid'?c.columns:c.options;
   groups.forEach((g,j)=>{
    if(!g.n)return;
    let values;
    if(c.kind==='time'){const n=Math.round(g.sum/g.n);const clock=String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');const value=normalizeSchoolTime2026(id,clock);values=value?[value]:[];}
    else if(c.kind==='multi'||id==='Q45')values=options.filter((v,k)=>v!=='기타'&&g.c[k]>0);
    else {const max=Math.max(...g.c);values=options.filter((v,k)=>v!=='기타'&&max>0&&g.c[k]===max);}
    values=values.filter(v=>!isNonAnswer2026(v));
    if(values.length)questions.push({questionId:id,row:c.kind==='grid'?j:-1,values});
   });
  }
  return {school_id:r[0],percentile:r[14]??null,questions};
 });
 return {rows,verification};
}
