/* DEV-0723: protected type recommendation. The server independently checks the current session and edition. */
(function(root,doc){
"use strict";
const core=root.BeaguPersonalFeedCore,history=root.BeaguPersonalFeedHistory,badge=doc.getElementById("beaguLevelState");
if(!core||!history||!badge)return;
const ENDPOINT="https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-school-culture-v1",KEY="beagu-level-session-v1";
let active=null,dirPromise=null,serial=0;
const token=()=>{try{const t=localStorage.getItem(KEY);return /^[a-f0-9]{64}$/.test(t||"")?t:"";}catch{return ""}};
const current=t=>!!t&&token()===t&&!doc.hidden&&badge.dataset.level==="2"&&badge.dataset.provisional==="false";
const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
function directory(){
 if(!dirPromise)dirPromise=fetch("data/public-compare-school-directory-v1.json?v=20261122-directory1",{cache:"default"}).then(r=>{if(!r.ok)throw Error("DIRECTORY");return r.json()}).then(core.directoryIndex).catch(e=>{dirPromise=null;throw e});
 return dirPromise;
}
function close(){
 serial++;if(!active)return;
 active.controller.abort();clearTimeout(active.expiry);active.button.setAttribute("aria-expanded","false");active.panel.hidden=true;active.panel.replaceChildren();active=null;
}
function validEnvelope(data,type){
 return data?.status==="ready"&&data.level===2&&data.year===2026&&data.type===type&&/^2026:[1-9]\d*:[1-9]\d*$/.test(data.edition)&&Array.isArray(data.schoolIds)&&data.schoolIds.length<=15&&new Set(data.schoolIds).size===data.schoolIds.length&&data.schoolIds.every(id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id));
}
function render(panel,dir,ids,seed){
 const allowed=new Set(ids),h=history.read();
 const rows=core.rankSchools({directory:dir,history:h,level:0,seed}).filter(row=>allowed.has(row.id)),seen=new Set(rows.map(row=>row.id));
 const tail=ids.filter(id=>!seen.has(id)&&dir.has(id)).map(id=>dir.get(id));
 const chosen=[...rows,...tail].slice(0,5);
 panel.replaceChildren();
 if(!chosen.length){panel.append(el("p","mbti-note","추천할 수 있는 학교가 아직 없습니다."));return;}
 const list=el("ul","beagu-interest-list");list.setAttribute("aria-label","이 유형의 추천 학교");
 for(const [i,row] of chosen.entries()){
  const item=el("li","beagu-interest-item beagu-rank-arrival");item.style.setProperty("--beagu-rank-delay",String(i*60)+"ms");
  const a=el("a","beagu-interest-link");a.href="school-report.html?school_id="+encodeURIComponent(row.id);
  const icon=el("span","beagu-interest-rank","🏫");icon.setAttribute("aria-hidden","true");
  const info=el("span","beagu-interest-school");info.append(el("strong","",row.name),el("small","",[row.region,row.office].filter(Boolean).join(" ")));
  a.append(icon,info);a.addEventListener("click",()=>history.recordSchool(row.id));item.append(a);list.append(item);
 }
 panel.append(list);
}
async function toggle(card,button,panel){
 if(active?.button===button){close();return;}
 close();const t=token(),type=card.id;
 if(!current(t)){panel.hidden=false;panel.replaceChildren(el("p","mbti-note","Lv.2 인증 후 추천 학교를 확인할 수 있습니다."));button.setAttribute("aria-expanded","true");active={button,panel,controller:new AbortController(),expiry:null};return;}
 const controller=new AbortController(),seq=serial;
 const entry={button,panel,controller,expiry:null};active=entry;
 const valid=()=>active===entry&&seq===serial&&current(t)&&card.open&&panel.isConnected&&!controller.signal.aborted;
 button.setAttribute("aria-expanded","true");panel.hidden=false;panel.replaceChildren(el("p","mbti-note","추천 학교 확인 중…"));
 entry.expiry=setTimeout(()=>{if(active===entry)close()},30000);
 try{
  const seed=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");
  const response=await fetch(ENDPOINT,{method:"POST",cache:"no-store",credentials:"omit",signal:controller.signal,headers:{"Content-Type":"application/json","X-Beagu-Session":t},body:JSON.stringify({action:"discover-type",type,seed})});
  if(!valid())return;
  if(response.status===401||response.status===403){close();return;}
  if(!response.ok)throw Error("SOURCE");
  const data=await response.json();if(!valid())return;
  if(!validEnvelope(data,type))throw Error("SCOPE");
  const dir=await directory();if(!valid())return;
  render(panel,dir,data.schoolIds,history.seed()+"|"+seed);
 }catch{if(valid())panel.replaceChildren(el("p","mbti-note","검증된 추천 학교를 불러오지 못했습니다. 다시 선택해 주세요."));}
}
for(const card of doc.querySelectorAll(".mbti-grid details[id]")){
 if(!/^[EI][SN][TF][JP]$/.test(card.id))continue;
 const evidence=card.querySelector(".mbti-evidence"),heading=evidence?.querySelector("h3");if(!heading)continue;
 const button=el("button","mbti-type-discover-button","2026년 조사 결과");button.type="button";button.setAttribute("aria-expanded","false");button.setAttribute("aria-label","2026년 조사 결과 · "+card.id+" 학교 추천");
 const panel=el("div","honor-discovery-results beagu-interest mbti-type-discovery");panel.hidden=true;panel.id="mbti-discovery-"+card.id;panel.setAttribute("aria-live","polite");button.setAttribute("aria-controls",panel.id);
 heading.replaceChildren(button);evidence.after(panel);
 button.addEventListener("click",e=>{e.stopPropagation();void toggle(card,button,panel)});
 evidence.addEventListener("click",e=>{if(e.target.closest("button,a,input,select,textarea"))return;void toggle(card,button,panel)});
 card.addEventListener("toggle",()=>{if(!card.open&&active?.button===button)close()});
}
for(const event of ["beagu:level-state-change","beagu:participation-logged-out","beagu:challenge-access-granted","beagu:challenge-access-revoked","pagehide"])root.addEventListener(event,close);
root.addEventListener("beagu:level-state-updated",e=>{if(e.detail?.level!==2||e.detail?.provisional===true)close()});
root.addEventListener("storage",e=>{if(e.key===KEY||e.key===null)close()});
doc.addEventListener("visibilitychange",()=>{if(doc.hidden)close()});
})(window,document);
