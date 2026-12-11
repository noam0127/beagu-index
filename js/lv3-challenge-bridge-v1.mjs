// DEV-0757: guarded participation-session transport. No local elevation or profile persistence.
export function createLv3SessionTransport({projectUrl,readVerifiedSession,fetchImpl=fetch,timeoutMs=8000,makeAbort=()=>new AbortController(),makeDecoder=()=>new TextDecoder("utf-8",{fatal:true}),setTimer=setTimeout,clearTimer=clearTimeout}){
 if(typeof projectUrl!=="string"||!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(projectUrl)||typeof readVerifiedSession!=="function"||!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>15000)throw Error("INVALID_LV3_ADAPTER");
 const endpoint=projectUrl+"/functions/v1/beagu-lv3-core-v1";
 let token="",epoch=0;const pending=new Set();
 function invalidate(){token="";epoch++;for(const a of pending)a.abort();pending.clear();}
 function activate(){const next=readVerifiedSession();if(typeof next!=="string"||!/^[0-9a-f]{64}$/.test(next)){invalidate();return false;}if(token!==next){invalidate();token=next;}return true;}
 function getAuthEpoch(){return token&&readVerifiedSession()===token?epoch:null;}
 async function request(body){
  const e=getAuthEpoch(),session=token;
  if(e===null||!body||typeof body!=="object"||Array.isArray(body)||!["status","catalog","save","withdraw","visit_status","observe"].includes(body.action))throw Error("LV3_UNAVAILABLE");
  const serialized=JSON.stringify(body);if(serialized.length>4096)throw Error("LV3_UNAVAILABLE");
  const abort=makeAbort();pending.add(abort);const timer=setTimer(()=>abort.abort(),timeoutMs);
  try{
   const response=await fetchImpl(endpoint,{method:"POST",cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",headers:{"Content-Type":"application/json","X-Beagu-Session":session},body:serialized,signal:abort.signal});
   if(abort.signal.aborted||getAuthEpoch()!==e||!response.ok||!/^application\/json\b/i.test(response.headers.get("content-type")||""))throw Error("LV3_UNAVAILABLE");
   const reader=response.body?.getReader();if(!reader)throw Error("LV3_UNAVAILABLE");
   let bytes=0,raw="";const decoder=makeDecoder();
   try{while(true){const p=await reader.read();if(abort.signal.aborted||getAuthEpoch()!==e)throw Error("LV3_UNAVAILABLE");if(p.done)break;bytes+=p.value.byteLength;if(bytes>65536)throw Error("LV3_UNAVAILABLE");raw+=decoder.decode(p.value,{stream:true});}raw+=decoder.decode();}
   finally{try{void Promise.resolve(reader.cancel()).catch(()=>{});}catch{}try{reader.releaseLock();}catch{}}
   const result=JSON.parse(raw);if(abort.signal.aborted||getAuthEpoch()!==e||!result||typeof result!=="object"||Array.isArray(result))throw Error("LV3_UNAVAILABLE");return result;
  }catch{throw Error("LV3_UNAVAILABLE");}
  finally{clearTimer(timer);pending.delete(abort);}
 }
 return {activate,invalidate,getAuthEpoch,request};
}
export function bindLv3ChallengeMember({root,projectUrl,readVerifiedSession,eventTarget,doc,createController,mountProfile,confirmWithdrawal,fetchImpl}){
 if(!root||root.dataset.lv3CoreEnabled!=="true")return ()=>{};
 const transport=createLv3SessionTransport({projectUrl,readVerifiedSession,fetchImpl});
 const controller=createController({request:transport.request,getAuthEpoch:transport.getAuthEpoch});
 const unmount=mountProfile(root,controller,{confirmWithdrawal});
 const listeners=[];const listen=(target,name,fn)=>{target.addEventListener(name,fn);listeners.push(()=>target.removeEventListener(name,fn));};
 let running=false,disposed=false;
 const clear=()=>{transport.invalidate();controller.invalidate();running=false;};
 const refresh=()=>{if(disposed)return;if(doc.visibilityState!=="visible"||!transport.activate()){clear();return;}if(running)return;running=true;const epoch=transport.getAuthEpoch();void Promise.resolve(controller.refresh()).catch(()=>{}).finally(()=>{if(transport.getAuthEpoch()===epoch)running=false;});};
 const authChanged=()=>{clear();refresh();};
 listen(eventTarget,"beagu:challenge-access-granted",authChanged);
 listen(eventTarget,"beagu:challenge-verified-level-changed",authChanged);
 listen(eventTarget,"beagu:challenge-access-revoked",clear);
 listen(eventTarget,"beagu:participation-logged-out",clear);
 listen(eventTarget,"storage",e=>{if(e.key==="beagu-level-session-v1"||e.key===null)clear();});
 listen(eventTarget,"pagehide",clear);
 listen(eventTarget,"pageshow",e=>{if(!e.persisted)refresh();});
 listen(doc,"visibilitychange",()=>{if(doc.visibilityState==="visible")refresh();else clear();});
 refresh();
 return ()=>{disposed=true;clear();for(const remove of listeners)remove();unmount();};
}
