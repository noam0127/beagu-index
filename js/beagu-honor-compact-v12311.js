/* Compact hall projection validator and lifecycle, independent of backend activation. */
(function(root){
"use strict";
const core=root.BeaguHonorCore;if(!core)return;
const keys=core.categories;
function validate(payload,id=null){
 if(payload?.scope!=="verified_honor_compact_v1"||payload.level!==2||!/^[a-f0-9]{64}$/.test(payload.editionId||"")||!Array.isArray(payload.top)||payload.top.length>100||!Number.isSafeInteger(payload.omittedTies)||payload.omittedTies<0||payload.omittedTies>10000||(payload.omittedTies>0&&payload.top.length!==100))return null;
 function row(r){
  if(!r||!core.idOK(r.schoolId)||typeof r.name!=="string"||!r.name.trim()||r.name.length>100||!Array.isArray(r.years)||r.years.some(y=>![2023,2024,2025,2026].includes(y))||new Set(r.years).size!==r.years.length||!Array.isArray(r.awards)||r.awards.length>4)return null;
  const awards=[];const seen=new Set();
  for(const a of r.awards){if(!keys.includes(a?.key)||seen.has(a.key)||!Number.isSafeInteger(a.rank)||a.rank<1||a.rank>10)return null;seen.add(a.key);awards.push({key:a.key,rank:a.rank});}
  const participationPoints=[0,10,30,60,100][r.years.length],gamePoints=awards.reduce((s,a)=>s+core.weight(a.rank),0)/4,score=participationPoints+gamePoints;
  if(r.participationPoints!==participationPoints||r.gamePoints!==gamePoints||r.score!==score||(score===0?r.rank!==null:(!Number.isSafeInteger(r.rank)||r.rank<1||r.rank>10000)))return null;
  return {schoolId:r.schoolId,name:r.name.trim(),years:[...r.years].sort(),awards,participationPoints,gamePoints,score,rank:r.rank};
 }
 const top=payload.top.map(row);if(top.some(r=>!r||r.rank>10||r.score<=0)||new Set(top.map(r=>r.schoolId)).size!==top.length)return null;
 const uniqueAwards=new Set();for(const r of top)for(const a of r.awards){const key=a.key+":"+a.rank;if(uniqueAwards.has(key))return null;uniqueAwards.add(key);}
 for(let i=0;i<top.length;i++){const r=top[i],p=top[i-1];if(r.rank!==(p&&p.score===r.score?p.rank:i+1)||(p&&p.score<r.score))return null;}
 if(payload.selected!==null&&(!core.idOK(id)||payload.selected?.schoolId!==id))return null;
 const selected=payload.selected===null?null:row(payload.selected);if(payload.selected!==null&&!selected)return null;
 if(selected){const listed=top.find(r=>r.schoolId===selected.schoolId);if(listed&&JSON.stringify(listed)!==JSON.stringify(selected))return null;if(!listed&&selected.rank!==null&&selected.rank<=10&&!payload.omittedTies)return null;}
 return {top,selected,omittedTies:payload.omittedTies,editionId:payload.editionId};
}
function createController({read,session,render,clear,status=()=>{},timeoutMs=8000}){
 let generation=0,abort=null,activeToken=null;
 function invalidate(){generation++;if(abort)abort.abort();abort=null;activeToken=null;clear();}
 async function refresh(id){
  invalidate();const auth=session();if(auth?.level!==2||typeof auth.token!=="string"||!/^[a-f0-9]{64}$/.test(auth.token)||typeof read!=="function")return false;
  const ticket=generation;activeToken=auth.token;const ctrl=new AbortController();abort=ctrl;let timer;
  const current=()=>{const now=session();return ticket===generation&&now?.level===2&&now.token===auth.token;};
  status('loading');
  try{
   const raw=await Promise.race([Promise.resolve().then(()=>read({schoolId:id,token:auth.token,signal:ctrl.signal})),new Promise((_,reject)=>{timer=setTimeout(()=>{ctrl.abort();reject(Error("HONOR_TIMEOUT"));},timeoutMs);})]);
   if(!current())return false;
   const data=validate(raw,id);if(!data){activeToken=null;status('invalid');return false;}render(data);return true;
  }catch(e){if(current()){activeToken=null;status(e?.status===401||e?.status===403?'locked':e?.status===429?'limited':'error');}return false;}finally{clearTimeout(timer);if(abort===ctrl)abort=null;}
 }
 return Object.freeze({refresh,invalidate,active:()=>activeToken!==null});
}
root.BeaguHonorCompact=Object.freeze({validate,createController});
})(globalThis);
