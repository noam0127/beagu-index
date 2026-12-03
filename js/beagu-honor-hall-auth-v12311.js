/* Isolated hall auth adapter. Never migrate tokens or choose a fallback store. */
(function(root,doc){
"use strict";
const KEY="beagu-level-session-v1";
function createSession({mode,stores,verify,now=()=>Date.now(),onRevoke=()=>{}}){
 let state=null,generation=0;
 const store=()=>mode==="local"?stores.local:mode==="session"?stores.session:null;
 const token=()=>{try{const value=store()?.getItem(KEY)||"";return /^[a-f0-9]{64}$/.test(value)?value:"";}catch{return "";}};
 function revoke(){generation++;state=null;onRevoke();}
 function session(){
  if(!state||state.token!==token()||state.expiresAt<=now())return {level:0,token:""};
  return {level:2,token:state.token};
 }
 async function authenticate(){
  revoke();const t=token(),ticket=generation;if(!t||typeof verify!=="function")return false;
  try{
   const res=await verify(t);
   const expiry=Date.parse(res?.expires_at);
   if(ticket!==generation||token()!==t||res?.level!==2||res.provisional!==false||!Number.isFinite(expiry)||expiry<=now())return false;
   state={token:t,expiresAt:expiry};return true;
  }catch{return false;}
 }
 function storageChanged(event){
  if(mode!=="local"||event.storageArea!==stores.local||!(event.key===KEY||event.key===null))return false;
  if(event.key===KEY&&event.oldValue===event.newValue)return false;
  revoke();return true;
 }
 return Object.freeze({session,authenticate,revoke,storageChanged,expiresAt:()=>state?.expiresAt??null});
}
root.BeaguHonorSession=Object.freeze({createSession});
if(!doc.getElementById("honor-live")||!root.BeaguHonorCompact||!root.BeaguHonorUI)return;
// The independent branch still uses the original store. Flip explicitly to local only
// after v1.23.09 is integrated, and enable transport only after server approval.
const enabled=false;
if(!enabled)return;
const mode=doc.documentElement.dataset.honorSessionStore;
let stores;try{stores={local:root.localStorage,session:root.sessionStorage};}catch{return;}
const id=new URLSearchParams(root.location.search).get("school_id"),schoolId=root.BeaguHonorCore.idOK(id)?id:null;
let controller,expiryTimer=null,epoch=0,pending=false,queued=false,pageActive=true;
const auth=createSession({mode,stores,verify:async token=>{
 if(typeof root.BeaguVerifyLevelSession!=="function")throw Error("VERIFY_UNAVAILABLE");
 const response=await root.BeaguVerifyLevelSession(token);if(!response.ok)throw Error("VERIFY_DENIED");return response.json();
},onRevoke:()=>{if(expiryTimer!==null)clearTimeout(expiryTimer);expiryTimer=null;controller?.invalidate();}});
controller=root.BeaguHonorCompact.createController({
 session:auth.session,
 read:async({schoolId,token,signal})=>{
  const response=await fetch("https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api",{method:"POST",cache:"no-store",credentials:"omit",headers:{"Content-Type":"application/json","X-Beagu-Session":token},body:JSON.stringify({action:"honor_hall",schoolId}),signal});
  if(!response.ok)throw Error("HONOR_UNAVAILABLE");return response.json();
 },
 render:data=>root.BeaguHonorUI.mountCompact(data),
 clear:()=>{root.BeaguHonorUI.clearSensitive();root.BeaguHonorUI.bootHall();}
});
function revoke(){epoch++;queued=false;auth.revoke();}
function scheduleExpiry(){
 const delay=auth.expiresAt()-Date.now();
 if(delay<=0){revoke();return;}
 expiryTimer=setTimeout(()=>{if(auth.session().level!==2)revoke();else scheduleExpiry();},Math.min(delay,2147483647));
}
async function update(){
 if(!pageActive)return;
 if(pending){queued=true;return;}
 const ticket=++epoch;pending=true;
 try{
  const ok=await auth.authenticate();if(ticket!==epoch||!ok)return;
  scheduleExpiry();await controller.refresh(schoolId);
 }finally{pending=false;if(queued&&pageActive){queued=false;void update();}}
}
root.addEventListener("beagu:level-state-updated",e=>{if(e.detail?.level===2&&e.detail?.provisional===false){void update();}else revoke();});
root.addEventListener("beagu:participation-logged-out",revoke);
root.addEventListener("beagu:level-state-change",revoke);
root.addEventListener("storage",e=>{if(auth.storageChanged(e)){epoch++;queued=false;}});
root.addEventListener("pagehide",()=>{pageActive=false;revoke();});
root.addEventListener("pageshow",e=>{pageActive=true;if(e.persisted)revoke();});
})(window,document);
