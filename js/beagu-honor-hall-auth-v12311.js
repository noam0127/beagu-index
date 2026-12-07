/* Isolated hall auth adapter. Never migrate tokens or choose a fallback store. */
(function(root,doc){
"use strict";
const KEY="beagu-level-session-v1";
function createSession({mode,stores,verify,now=()=>Date.now(),onRevoke=()=>{}}){
 let state=null,generation=0,outcome='checking';
 const store=()=>mode==="local"?stores.local:mode==="session"?stores.session:null;
 const token=()=>{try{const value=store()?.getItem(KEY)||"";return /^[a-f0-9]{64}$/.test(value)?value:"";}catch{return "";}};
 function revoke(){generation++;state=null;outcome='checking';onRevoke();}
 function session(){
  if(!state||state.token!==token()||state.expiresAt<=now())return {level:0,token:""};
  return {level:2,token:state.token};
 }
 async function authenticate(){
  revoke();const t=token(),ticket=generation;if(!t){outcome='locked';return false;}if(typeof verify!=='function'){outcome='error';return false;}
  try{
   const res=await verify(t);
   const expiry=Date.parse(res?.expires_at);
   if(ticket!==generation||token()!==t)return false;
   if(![1,2].includes(res?.level)||!Number.isFinite(expiry)){outcome='error';return false;}
   if(expiry<=now()||res.level!==2||res.provisional===true){outcome='locked';return false;}
   if(res.provisional!==false){outcome='error';return false;}
   state={token:t,expiresAt:expiry};outcome='ready';return true;
  }catch(e){if(ticket===generation&&token()===t)outcome=e?.status===401||e?.status===403?'locked':'error';return false;}
 }
 function storageChanged(event){
  if(mode!=="local"||event.storageArea!==stores.local||!(event.key===KEY||event.key===null))return false;
  if(event.key===KEY&&event.oldValue===event.newValue)return false;
  revoke();return true;
 }
 return Object.freeze({session,authenticate,revoke,storageChanged,outcome:()=>outcome,expiresAt:()=>state?.expiresAt??null});
}
root.BeaguHonorSession=Object.freeze({createSession});
if(!doc.getElementById("honor-live")||!root.BeaguHonorUI)return;
const id=new URLSearchParams(root.location.search).get("school_id"),schoolId=root.BeaguHonorCore.idOK(id)?id:null;
// No selected school: the static catalog needs no private combined honor_hall read.
if(!schoolId){root.BeaguHonorUI.setHallStatus("locked");return;}
// Public badges and official game trophies do not use the disabled combined hall read.
if(doc.documentElement.dataset.honorMode==="public"){
 let pageActive=true;
 const renderPublic=()=>{if(pageActive)root.BeaguHonorUI.setHallStatus("checking");};
 // The UI's earlier listeners clear sensitive content before this public-only rebuild.
 root.addEventListener('beagu:participation-logged-out',renderPublic);
 root.addEventListener('beagu:level-state-change',renderPublic);
 root.addEventListener('pagehide',()=>{pageActive=false;});
 root.addEventListener('pageshow',e=>{pageActive=true;if(e.persisted)renderPublic();});
 renderPublic();return;
}
if(!root.BeaguHonorCompact)return;
// Current site uses the existing local 30-day session; no fallback or token migration.
const mode=doc.documentElement.dataset.honorSessionStore;
let stores;try{stores={local:root.localStorage,session:root.sessionStorage};}catch{return;}
let controller,expiryTimer=null,epoch=0,pending=false,queued=false,pageActive=true;
const auth=createSession({mode,stores,verify:async token=>{
 if(typeof root.BeaguVerifyLevelSession!=="function")throw Error("VERIFY_UNAVAILABLE");
 const response=await root.BeaguVerifyLevelSession(token);if(!response.ok){const e=Error('VERIFY_FAILED');e.status=response.status;throw e;}return response.json();
},onRevoke:()=>{if(expiryTimer!==null)clearTimeout(expiryTimer);expiryTimer=null;controller?.invalidate();}});
controller=root.BeaguHonorCompact.createController({
 session:auth.session,
 read:async({schoolId,token,signal})=>{
  const response=await fetch("https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api",{method:"POST",cache:"no-store",credentials:"omit",headers:{"Content-Type":"application/json","X-Beagu-Session":token},body:JSON.stringify({action:"honor_hall",schoolId}),signal});
  if(!response.ok){const e=Error('HONOR_UNAVAILABLE');e.status=response.status;throw e;}return response.json();
 },
 render:data=>root.BeaguHonorUI.mountCompact(data),
 clear:()=>root.BeaguHonorUI.clearSensitive(),
 status:state=>root.BeaguHonorUI.setHallStatus(state)
});
function revoke(){epoch++;queued=false;auth.revoke();}
function scheduleExpiry(){
 const delay=auth.expiresAt()-Date.now();
 if(delay<=0){revoke();root.BeaguHonorUI.setHallStatus('locked');return;}
 expiryTimer=setTimeout(()=>{if(auth.session().level!==2){revoke();root.BeaguHonorUI.setHallStatus('locked');}else scheduleExpiry();},Math.min(delay,2147483647));
}
async function update(){
 if(!pageActive)return;
 if(pending){queued=true;return;}
 const ticket=++epoch;pending=true;
 try{
  root.BeaguHonorUI.setHallStatus('checking');
  const verification=auth.authenticate();root.BeaguHonorUI.setHallStatus('checking');
  const ok=await verification;if(ticket!==epoch)return;
  if(!ok){root.BeaguHonorUI.setHallStatus(auth.outcome());return;}
  scheduleExpiry();await controller.refresh(schoolId);
 }finally{pending=false;if(queued&&pageActive){queued=false;void update();}}
}
root.addEventListener('beagu:level-state-updated',e=>{
 const status=e.detail?.status;
 if(status==='checking')return;
 if(e.detail?.level===2&&e.detail?.provisional===false){if(!pending&&auth.session().level!==2)void update();}
 else {revoke();root.BeaguHonorUI.setHallStatus(status==='error'?'error':'locked');}
});
root.addEventListener('beagu:honor-retry',()=>{if(!pending&&pageActive)void update();});
root.addEventListener('beagu:participation-logged-out',()=>{revoke();root.BeaguHonorUI.setHallStatus('locked');});
root.addEventListener('beagu:level-state-change',()=>{revoke();root.BeaguHonorUI.setHallStatus('checking');void update();});
root.addEventListener('storage',e=>{if(auth.storageChanged(e)){epoch++;queued=false;root.BeaguHonorUI.setHallStatus('checking');void update();}});
root.addEventListener('pagehide',()=>{pageActive=false;revoke();});
root.addEventListener('pageshow',e=>{pageActive=true;if(e.persisted){revoke();void update();}});
// Defer until the shared verify helper is initialized; its first verified event can also start the read.
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',()=>{if(!pending&&auth.session().level!==2)void update();},{once:true});
else if(!pending)void update();
})(window,document);
