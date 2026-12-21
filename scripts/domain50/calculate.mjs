// Offline school-by-item counts only. No response records, network access or writes.
import assert from 'node:assert/strict';
import {groups,questions,weights,id,formula,blocks} from './catalog.mjs';
export const scored=groups.filter(g=>g.scored.length);
const sum=a=>a.reduce((v,n)=>v+n,0);
const mean=a=>sum(a)/a.length;
function check(c,width,n){
 assert.ok(Array.isArray(c)&&c.length===width&&c.every(x=>Number.isSafeInteger(x)&&x>=0)&&sum(c)<=n,'Invalid frequency vector');
}
function component(k,c,n){
 const w=weights[k];
 check(c,w.length,n);
 const valid=sum(c.map((x,j)=>w[j]===null?0:x));
 return {valid,mean:valid?sum(c.map((x,j)=>x*(w[j]??0)))/valid:null};
}
export function calculate(n,base,leave,extra={}){
 assert.ok(Number.isSafeInteger(n)&&n>0&&base.length===13&&leave.length===3);
 // The first Q22 row is an observed occurrence, not a measure of discretion.
 const table=new Map(base.map((c,i)=>[i+1,[component(i+1,c,n)]]));
 table.set(22,[component(22,leave[1],n),component(22,leave[2],n)]);
 for(const k of [21,23,24,34,38,39,40,41,42]){
  if(!extra[k])continue;
  assert.equal(extra[k].length,questions[k-1].parts.length||1);
  const rows=(k===40?extra[k].slice(0,2):extra[k]).map(c=>component(k,c,n));
  table.set(k,k===41||k===42?rows.filter(x=>x.valid>0):rows);
 }
 if(extra[35]){
  const [answered,c]=extra[35];
  assert.ok(Number.isSafeInteger(answered)&&answered>=0&&answered<=n&&c.length===25&&c.every(x=>Number.isSafeInteger(x)&&x>=0&&x<=answered));
  const valid=answered-c[24];
  const compatible=c[23]<=valid&&c.slice(0,23).every(x=>x<=valid-c[23])&&sum(c)>=answered;
  // Five marginal prevalences, not an inferred union or five additional trips.
  if(compatible)table.set(35,[{valid,mean:valid?mean(weights[35].map(i=>100*c[i-1]/valid)):null}]);
 }
 return scored.map((g,index)=>{
  const items=g.scored.map(i=>table.get(i));
  const absent=items.some(r=>!r?.length||r.some(x=>x.valid===0));
  if(absent)return {key:g.key,value:null,joint:null};
  const valid=items.flat().map(x=>x.valid);
  const groups=blocks[index+1]||g.scored.map(i=>[i]);
  const value=mean(groups.map(ks=>mean(ks.map(k=>mean(table.get(k).map(r=>r.mean))))));
  // Overlap cannot be identified from two incomplete marginal distributions.
  const joint=valid.filter(k=>k<n).length>1?null:Math.min(...valid);
  return {key:g.key,value,joint};
 });
}
export function distribution(n,k,rows){
 assert.ok([23,24,34,41,42].includes(k));
 const item=questions[k-1];
 assert.equal(rows.length,item.parts.length||1);
 return rows.map(c=>{
  check(c,item.options.length,n);
  const counts=c.slice(0,k===41?3:4);
  return sum(counts)>0?{counts,denominator:sum(counts)}:null;
 });
}
// These non-scoring semantics deliberately cannot yield numeric domain values.
// If Q27.1 and Q27.2 cannot be linked, there is no usable conditional observation.
export function dependent27(regular,approval){
 return regular==='있다'&&['있다','없다'].includes(approval)?approval:null;
}
export function locations(k,oneBased){
 assert.ok([43,44,45].includes(k));
 if(!Array.isArray(oneBased)||!oneBased.length)return null;
 const unique=[...new Set(oneBased)];
 if(!unique.every(i=>Number.isInteger(i)&&i>=1&&i<=questions[k-1].options.length))return null;
 if(k===45&&unique.some(i=>i>4))return unique.length===1&&unique[0]===5?[]:null;
 return unique;
}
export function catalogRows(matrix,version){
 assert.ok(/^[a-f0-9]{64}$/.test(matrix)&&/^2026:[1-9]\d*:[1-9]\d*$/.test(version));
 return scored.map((g,index)=>({
  survey_year:2026,question_id:g.key,label:g.name,meaning:g.focus,
  interpretation:g.type+' · 2026년 해당 항목에 한함. 연도 간 직접 비교 불가',
  direction:'높을수록 해당 항목의 교사 부담 증가',unit:'점',spatial_scope:'학교',source_ref:formula,
  scoring:{formula,items:g.scored.map(id),weights:'equal_block',blocks:blocks[index+1]||g.scored.map(i=>[i]),require_all:true,scale:g.scored.map(i=>weights[i]),
    q22_rows:g.scored.includes(22)?[2,3]:[],release_version:version,matrix_sha256:matrix},
  value_type:'number',minimum:0,maximum:100,access_level:2,verified:false,verification_evidence:null
 }));
}
