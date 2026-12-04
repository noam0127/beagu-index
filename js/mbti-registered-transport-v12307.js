(function(root){'use strict';
 const idOk=x=>typeof x==='string'&&/^[A-Z0-9]{7}$/.test(x),typeOk=x=>typeof x==='string'&&/^[EI][SN][TF][JP]$/.test(x),editionOk=x=>typeof x==='string'&&/^2026:[1-9]\d*:[1-9]\d*$/.test(x);
 function parse(body,ids){const values=Object.create(null);if(body?.status!=='ready'||!editionOk(body.edition)||![1,2].includes(body.level))return {edition:null,level:0,values};
  for(const id of ids){const r=body.values?.[id];if(r?.status==='published'&&r.schoolId===id&&r.year===2026&&r.edition===body.edition&&typeOk(r.type))values[id]={status:'published',schoolId:id,year:2026,edition:body.edition,type:r.type};}
  return {edition:body.edition,level:body.level,values};}
 const pending=new Map();
 async function read(ids,token){if(!Array.isArray(ids)||ids.length<1||ids.length>20||new Set(ids).size!==ids.length||!ids.every(idOk)||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return parse(null,[]);
  const key=JSON.stringify([token,[...ids].sort()]);
  if(pending.has(key))return pending.get(key);
  const task=(async()=>{
   const response=await fetch(SUPABASE_URL+'/functions/v1/beagu-school-culture-v1',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':token},body:JSON.stringify({action:'batch',schoolIds:ids})});
   if(!response.ok)throw Error('MBTI_UNAVAILABLE');return parse(await response.json(),ids);
  })();
  pending.set(key,task);const release=()=>{if(pending.get(key)===task)pending.delete(key);};void task.then(release,release);return task;}
 // Current context is read at request start AND again before painting. A superseded
 // school, token, level or edition can never paint a previously authorized value.
 function detailController({hero,context,onUnlock,readBatch=read}){let ticket=0,stamp='',current=null,edition=null,pendingRead=false,nextRead=0;const slot=root.BeaguMBTIDetailFooterCandidate.create({hero,readContext:()=>({...context(),edition}),onUnlock});
  function clear(){ticket++;stamp='';current=null;edition=null;pendingRead=false;nextRead=0;slot?.reset();}
  async function refresh(){if(!slot)return;const c=context(),key=JSON.stringify([c.schoolId,c.level,c.session,c.generation,c.demo]);if(key===stamp&&(pendingRead||Date.now()<nextRead))return;clear();stamp=key;const seq=ticket;const eligible=!c.demo&&idOk(c.schoolId)&&[1,2].includes(c.level)&&c.session;
   slot.mount(slot.begin(),c.schoolId,null);if(!eligible){nextRead=Infinity;return;}pendingRead=true;
   const same=()=>seq===ticket&&key===JSON.stringify((()=>{const n=context();return [n.schoolId,n.level,n.session,n.generation,n.demo]})());
   try{const r=await readBatch([c.schoolId],c.session);if(!same())return;edition=r.edition;current=r.level>=c.level?r.values[c.schoolId]||null:null;slot.mount(slot.begin(),c.schoolId,current);nextRead=Date.now()+60000;}catch{if(same()){current=null;edition=null;nextRead=Date.now()+15000;slot.mount(slot.begin(),c.schoolId,null);}}finally{if(same())pendingRead=false;}
  }
  return {refresh,clear};}
 const api=Object.freeze({read,parse,detailController});if(typeof module==='object'&&module.exports)module.exports=api;else root.BeaguRegisteredMBTI=api;
})(typeof window==='object'?window:globalThis);
