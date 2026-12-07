/* Never infer the audience from a page or UI badge. The endpoint derives it from the session. */
(()=>{"use strict";
if(window.self!==window.top)return;
const by=id=>document.getElementById(id),common=by("beaguHomeNoticeBody"),tier=by("beaguTierNotice"),label=by("beaguTierNoticeLabel"),body=by("beaguTierNoticeBody"),error=by("beaguNoticeError"),section=common?.closest("[data-notice-state]");if(!section||!tier||!label||!body||!error)return;
const endpoint=SUPABASE_URL+"/functions/v1/beagu-notice-audience-v1",key="beagu-level-session-v1",freshMs=30000;let generation=0,controller,pending=null,freshUntil=0,freshToken="",freshLevel=null;
const token=()=>{try{return localStorage.getItem(key)||""}catch{return ""}};
function clear(){common.textContent="";body.textContent="";label.textContent="";common.hidden=tier.hidden=error.hidden=true;section.hidden=false;error.textContent="공지사항 확인 중";error.hidden=false;section.dataset.noticeState="loading";}
function invalidate(){++generation;controller?.abort();pending=null;freshUntil=0;freshToken="";freshLevel=null;clear();}
function refresh(force=false){
 if(document.hidden){invalidate();return Promise.resolve();}
 const startToken=token();
 // Share the active read and the briefly fresh DOM only within the same session.
 // Auth changes bypass freshness; no protected response is persisted or replayed.
 if(!force&&pending?.token===startToken)return pending.promise;
 if(!force&&freshToken===startToken&&Date.now()<freshUntil)return Promise.resolve();
 if(force||pending||freshToken!==startToken)invalidate();
 const operation=load();
 const request={token:startToken,promise:operation};pending=request;
 void operation.finally(()=>{if(pending===request)pending=null;});
 return operation;
}
async function load(){
 const seq=++generation,start=token();controller?.abort();controller=new AbortController();const requestController=controller,signal=requestController.signal;const startedAt=Date.now(),timer=setTimeout(()=>requestController.abort(),10000);clear();
 const current=()=>seq===generation&&token()===start&&!signal.aborted;
 try{
 const headers={apikey:SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"};if(start)headers["X-Beagu-Session"]=start;
 const read=()=>fetch(endpoint,{method:"POST",headers,body:JSON.stringify({action:"public_read"}),cache:"no-store",signal});
 let res=await read();if(signal.aborted)throw Error("notice");if(!current())return;
 // One read-only retry for a transient service failure, within the original deadline.
 // Never retry 429, auth denial, or a revoked/hidden session; share the same flight.
 if(res.status===503&&Date.now()-startedAt<=8500){
  await new Promise(resolve=>setTimeout(resolve,300));
  if(signal.aborted)throw Error("notice");if(!current())return;
  res=await read();if(signal.aborted)throw Error("notice");if(!current())return;
 }
 if(!res.ok)throw Error("notice");const data=await res.json();if(!current())return;
 if(![0,1,2].includes(data.level)||!Array.isArray(data.notices)||(!start&&data.level!==0))throw Error("response");
 const render=(audience,node)=>{const n=data.notices.find(x=>x.audience===audience&&typeof x.body==="string"&&x.body.trim());node.textContent=n?.body||"";return !!n;};
 const hasCommon=render("all",common),hasTier=render(String(data.level),body);common.hidden=!hasCommon;tier.hidden=!hasTier;
 if(hasTier){label.textContent="Lv."+data.level+" 공지사항";tier.dataset.level=String(data.level);}
 section.hidden=false;error.textContent=hasCommon||hasTier?"":"등록된 공지사항이 없습니다.";error.hidden=hasCommon||hasTier;section.dataset.noticeState=hasCommon||hasTier?"published":"empty";
 freshToken=start;freshLevel=data.level;freshUntil=Date.now()+freshMs;
 }catch{if(seq!==generation||token()!==start)return;freshUntil=0;clear();error.textContent="공지사항을 확인하지 못했습니다.";error.hidden=false;section.hidden=false;section.dataset.noticeState="unavailable";}finally{clearTimeout(timer)}
}
for(const e of ["beagu:level-state-change","beagu:challenge-access-granted","beagu:challenge-access-revoked"])window.addEventListener(e,()=>void refresh(true));
// Repeated verification of the same audience does not invalidate a fresh read.
// This event can only trigger/skip a read; the endpoint alone selects the audience.
window.addEventListener("beagu:level-state-updated",event=>void refresh(!(event.detail&&event.detail.level===freshLevel&&token()===freshToken)));
window.addEventListener("focus",()=>{if(!document.hidden)void refresh();});
window.addEventListener("pageshow",event=>{if(!document.hidden)void refresh(event.persisted===true);});
window.addEventListener("storage",event=>{if(event.storageArea===localStorage&&(event.key===key||event.key===null))void refresh(true);});
document.addEventListener("visibilitychange",()=>{if(document.hidden)invalidate();else void refresh();});
void refresh();
})();
