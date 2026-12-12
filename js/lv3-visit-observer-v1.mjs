// DEV-0757 candidate only; not mounted or enabled in production.
export function createLv3VisitObserver({transport,readVerifiedSession,readPolicy,now=()=>performance.now(),minIntervalMs=60000,onEligible=()=>{}}){
 if(!transport||!["activate","invalidate","getAuthEpoch","request"].every(k=>typeof transport[k]==="function")||![readVerifiedSession,readPolicy,now,onEligible].every(x=>typeof x==="function")||!Number.isInteger(minIntervalMs)||minIntervalMs<1000||minIntervalMs>120000)throw TypeError("INVALID_VISIT_OBSERVER");
 let generation=0,epoch=null,session="",visible=false,verified=false,opened=false,eligible=false,suspended=false,busy=false,last=-Infinity;
 const policy=()=>readPolicy()===true;
 const result=()=>({eligible,visible,verified,suspended,busy});
 const invalidate=()=>{generation++;epoch=null;session="";verified=false;opened=false;eligible=false;busy=false;last=-Infinity;transport.invalidate();};
 const suspend=()=>{suspended=true;invalidate();};
 // Only explicit, policy-approved restart, never an automatic retry after withdrawal.
 const resume=()=>{if(!policy())return false;suspended=false;return true;};
 const setVisible=v=>{const next=v===true;if(!next){visible=false;invalidate();return;}if(!visible){visible=true;opened=false;}};
 const current=(g,e,s)=>g===generation&&e===epoch&&visible&&verified&&!suspended&&policy()&&readVerifiedSession()===s&&transport.getAuthEpoch()===e;
 async function observe(){
  if(!policy()){invalidate();return false;}
  if(!visible||!verified||suspended||eligible||busy)return false;
  if(readVerifiedSession()!==session||transport.getAuthEpoch()!==epoch){invalidate();return false;}
  const t=now();if(!Number.isFinite(t)||t<last||t-last<minIntervalMs)return false;
  last=t;busy=true;const g=generation,e=epoch,s=session;
  try{
   const r=await transport.request({action:"observe"});
   if(!current(g,e,s))return false;
   if(!r||![1,2].includes(r.visit_count)||r.eligible!==(r.visit_count===2))return false;
   if(r.eligible){eligible=true;try{onEligible();}catch{}}
   return true;
  }catch{return false;}
  finally{if(g===generation)busy=false;}
 }
 // Call only for the existing fresh server-verified individual Lv2 event.
 // No event payload token, client-provided timestamp, visit counter or new identifier.
 function verifiedOpening(){
  if(!visible||suspended||!policy()){invalidate();return Promise.resolve(false);}
  const s=readVerifiedSession();if(typeof s!=="string"||!/^[0-9a-f]{64}$/.test(s)){invalidate();return Promise.resolve(false);}
  if(session!==s){invalidate();session=s;if(!transport.activate()){invalidate();return Promise.resolve(false);}epoch=transport.getAuthEpoch();}
  if(epoch===null||epoch===undefined){invalidate();return Promise.resolve(false);}
  verified=true;if(opened)return Promise.resolve(false);opened=true;return observe();
 }
 // Genuine foreground interaction only. No timer, background poll, scroll history,
 // action category, page name, or pointer coordinates are transmitted.
 function activity(event){if(event?.isTrusted!==true)return Promise.resolve(false);return observe();}
 return {verifiedOpening,activity,setVisible,invalidate,suspend,resume,snapshot:result};
}
export function bindLv3VisitObserver({observer,eventTarget,doc,isVerifiedEvent}){
 if(!observer||!eventTarget||!doc||typeof isVerifiedEvent!=="function")throw TypeError("INVALID_VISIT_BINDING");
 const clean=[];const listen=(t,n,f)=>{t.addEventListener(n,f);clean.push(()=>t.removeEventListener(n,f));};
 const visible=()=>observer.setVisible(doc.visibilityState==="visible");
 const verified=e=>{if(doc.visibilityState!=="visible"||isVerifiedEvent(e)!==true){observer.invalidate();return;}void observer.verifiedOpening();};
 const activity=e=>{if(doc.visibilityState==="visible")void observer.activity(e);};
 listen(eventTarget,"beagu:level-state-updated",verified);
 for(const n of ["beagu:participation-logged-out","beagu:challenge-access-revoked","beagu:level-state-change"])listen(eventTarget,n,()=>observer.invalidate());
 listen(eventTarget,"storage",e=>{if(e.key==="beagu-level-session-v1"||e.key===null)observer.invalidate();});
 listen(eventTarget,"beagu:lv3-withdrawn",()=>observer.suspend());
 listen(eventTarget,"pagehide",()=>observer.setVisible(false));
 listen(eventTarget,"pageshow",visible);
 listen(doc,"visibilitychange",visible);
 for(const n of ["pointerdown","keydown","wheel","touchstart"])listen(doc,n,activity);
 visible();
 return ()=>{for(const remove of clean)remove();observer.suspend();};
}
