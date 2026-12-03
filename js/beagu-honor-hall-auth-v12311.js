/* Prepared integration. Enable only after separately approved server endpoint has passed existing release checks. */
(function(root,doc){
"use strict";
if(!doc.getElementById("honor-live")||!root.BeaguHonorCompact||!root.BeaguHonorUI)return;
const enabled=false; // fail closed until approved deployment; no new operational endpoint requests.
const token=()=>{try{return sessionStorage.getItem("beagu-level-session-v1")||"";}catch{return "";}};
const badge=()=>doc.getElementById("beaguLevelState")?.dataset.level;
const session=()=>({level:badge()==="2"?2:0,token:token()});
const id=new URLSearchParams(root.location.search).get("school_id"),schoolId=root.BeaguHonorCore.idOK(id)?id:null;
let lastToken="",epoch=0;
const controller=root.BeaguHonorCompact.createController({
 session,
 read:enabled?async({schoolId,token,signal})=>{
  const response=await fetch("https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api",{method:"POST",cache:"no-store",credentials:"omit",headers:{"Content-Type":"application/json","X-Beagu-Session":token},body:JSON.stringify({action:"honor_hall",schoolId}),signal});
  if(!response.ok)throw Error("HONOR_UNAVAILABLE");return response.json();
 }:null,
 render:data=>root.BeaguHonorUI.mountCompact(data),
 clear:()=>{root.BeaguHonorUI.clearSensitive();root.BeaguHonorUI.bootHall();}
});
function revoke(){epoch++;lastToken="";controller.invalidate();}
function update(){
 const current=session();if(current.level!==2||!current.token){if(lastToken)revoke();return;}
 if(!enabled||current.token===lastToken)return;
 lastToken=current.token;const ticket=++epoch;
 void controller.refresh(schoolId).then(ok=>{if(ticket===epoch&&!ok)lastToken="";});
}
root.addEventListener("beagu:level-state-updated",update);
root.addEventListener("beagu:participation-logged-out",revoke);
root.addEventListener("beagu:level-state-change",revoke);
root.addEventListener("pagehide",()=>{epoch++;lastToken="";controller.invalidate();});
root.addEventListener("pageshow",e=>{if(e.persisted)revoke();});
})(window,document);
