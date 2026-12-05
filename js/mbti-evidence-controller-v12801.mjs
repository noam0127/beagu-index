/* R9 isolated UI lifecycle; no automatic request, no persistent cache. */
export function createEvidenceController({readContext,readAggregate,buildView,paint,reset,now=Date.now,arm=(fn,ms)=>setTimeout(fn,ms),disarm=clearTimeout,makeAbort=()=>new AbortController(),maxAgeMs=30000}={}){
 let generation=0,pending=null,controller=null,timer=null;
 const same=(a,b)=>a?.level===2&&b?.level===2&&a.current===true&&b.current===true&&a.visible===true&&b.visible===true&&a.token===b.token&&a.epoch===b.epoch&&a.edition===b.edition;
 const eligible=c=>c?.level===2&&c.current===true&&c.visible===true&&typeof c.token==='string'&&/^[a-f0-9]{64}$/.test(c.token)&&Number.isSafeInteger(c.epoch);
 function clear(){generation++;pending=null;controller?.abort();controller=null;if(timer!==null)disarm(timer);timer=null;reset();}
 function refresh(){
  const c=readContext();if(!eligible(c)){clear();return Promise.resolve(false);}
  if(pending&&same(c,pending.context))return pending.task;
  clear();const seq=generation,started=now(),local=makeAbort();controller=local;
  const task=Promise.resolve().then(()=>readAggregate(c.token,local.signal)).then(response=>{
   if(seq!==generation)return false;
   if(!same(c,readContext())||now()-started>=maxAgeMs){clear();return false;}
   const view=buildView(response,{level:2,current:true,edition:c.edition??response?.edition});
   if(view?.status!=='ready'){clear();return false;}
   paint(view);
   timer=arm(()=>{if(seq===generation)clear();},Math.max(0,started+maxAgeMs-now()));
   return true;
  }).catch(()=>{if(seq===generation)clear();return false;}).finally(()=>{if(seq===generation){pending=null;controller=null;}});
  pending={context:c,task};return task;
 }
 return {refresh,invalidate:clear};
}
