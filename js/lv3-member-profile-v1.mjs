// Unmounted Lv3 v2.xx component candidate. Server auth epoch + RPC adapter required.
// No storage, network endpoint, account credentials, or locally granted tier.
export const FIELDS=Object.freeze(["region","support_office","school_size","school_mbti","school_type64","beagu_grade"]);
const LABELS=Object.freeze({"region":"지역","support_office":"교육지원청·관할","school_size":"학교 규모","school_mbti":"학교 MBTI","school_type64":"64유형","beagu_grade":"배구지수 등급"});
const VERSION=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const exact=(x,keys)=>object(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(x,k));
const label=x=>typeof x==="string"&&x.length>0&&x.length<=80&&x.trim()===x&&!/[\u0000-\u001f\u007f]/.test(x);
export const emptyProfile=()=>Object.fromEntries(FIELDS.map(k=>[k,null]));
export function normalizeCatalog(record,status){
 if(!object(record)||record.enabled!==true||record.catalog_version!==status.catalog_version||record.consent_version!==status.consent_version||!VERSION.test(status.catalog_version)||!VERSION.test(status.consent_version))return null;
 const c=record.catalog;if(!object(c)||c.version!==status.catalog_version||!exact(c.values,FIELDS.filter(x=>x!=="support_office"))||!object(c.officesByRegion))return null;
 const validList=a=>Array.isArray(a)&&a.length<=100&&a.every(label)&&new Set(a).size===a.length;
 if(!Object.values(c.values).every(validList)||!c.values.region.length||!exact(c.officesByRegion,c.values.region)||!Object.values(c.officesByRegion).every(validList))return null;
 return {version:c.version,consentVersion:record.consent_version,values:Object.fromEntries(Object.entries(c.values).map(([k,v])=>[k,v.slice()])),officesByRegion:Object.fromEntries(Object.entries(c.officesByRegion).map(([k,v])=>[k,v.slice()]))};
}
export function optionsFor(c,p,k){
 if(!FIELDS.includes(k))return [];
 if(k==="support_office")return p.region!==null&&Object.prototype.hasOwnProperty.call(c.officesByRegion,p.region)?c.officesByRegion[p.region].slice():[];
 return c.values[k].slice();
}
export function validProfile(c,p){
 return exact(p,FIELDS)&&FIELDS.every(k=>p[k]===null||optionsFor(c,p,k).includes(p[k]));
}
export function selectInterest(c,p,k,value){
 if(!validProfile(c,p)||!FIELDS.includes(k)||(value!==null&&!optionsFor(c,p,k).includes(value)))throw Error("INVALID_SELECTION");
 const next={...p,[k]:value};
 if(k==="region"&&p.region!==value)next.support_office=null;
 return next;
}
export function buildSave(status,c,p,consent,method="manual",offered=null){
 if(status.eligible!==true||!UUID.test(status.revision||"")||!VERSION.test(status.consent_version||"")||status.catalog_version!==c.version||status.consent_version!==c.consentVersion||consent!==true||!validProfile(c,p)||FIELDS.every(k=>p[k]===null))return null;
 if(method!=="manual"&&(method!=="confirmed_prediction"||!validProfile(c,offered)||FIELDS.some(k=>offered[k]!==p[k])))return null;
 return {action:"save",revision:status.revision,input:{schema_version:1,catalog_version:c.version,consent_version:status.consent_version,consent:true,selection_method:method,profile:Object.fromEntries(FIELDS.map(k=>[k,p[k]]))}};
}
export function createLv3ProfileController({request,loadCatalog=async()=>request({action:'catalog'}),getAuthEpoch}){
 if(![request,loadCatalog,getAuthEpoch].every(f=>typeof f==="function"))throw TypeError("INVALID_ADAPTER");
 let generation=0,epoch=null,status=null,catalog=null,profile=emptyProfile(),offer=null,method="manual",consent=false,phase="hidden",message="";
 const subscribers=new Set();
 const snapshot=()=>({phase,message,eligible:status?.eligible===true,lv3:phase==="active"&&status?.lv3===true,profile:{...profile},consent,method,canSave:phase==="edit"&&!!buildSave(status,catalog,profile,consent,method,offer),options:catalog?Object.fromEntries(FIELDS.map(k=>[k,optionsFor(catalog,profile,k)])):Object.fromEntries(FIELDS.map(k=>[k,[]]))});
 const notify=()=>{const s=snapshot();for(const cb of subscribers)cb(s);};
 const current=(g,e)=>generation===g&&epoch===e&&getAuthEpoch()===e&&e!==null&&e!==undefined;
 const clear=()=>{status=null;catalog=null;profile=emptyProfile();offer=null;method="manual";consent=false;};
 const fail=()=>{clear();phase="error";message="정보를 확인하지 못했습니다. 다시 확인해 주세요.";notify();};
 const invalidate=()=>{generation++;epoch=null;clear();phase="hidden";message="";notify();};
 function adopt(s,c){
  if(!object(s)||s.eligible!==true||typeof s.lv3!=="boolean"||!UUID.test(s.revision||"")||!VERSION.test(s.catalog_version||"")||!VERSION.test(s.consent_version||"")||s.catalog_version!==c.version||s.consent_version!==c.consentVersion)return false;
  if(s.lv3&&(!validProfile(c,s.profile)||FIELDS.every(k=>s.profile[k]===null)))return false;
  if(!s.lv3&&s.profile!==null)return false;
  status={eligible:true,lv3:s.lv3,revision:s.revision,catalog_version:s.catalog_version,consent_version:s.consent_version};
  catalog=c;profile=s.lv3?{...s.profile}:emptyProfile();offer=null;consent=false;method="manual";phase=s.lv3?"active":"edit";
  message=s.lv3?"저장된 관심 유형입니다. 맞춤 피드 실제 적용 여부는 아직 확인되지 않았습니다.":s.needs_review===true?"분류 또는 동의 기준이 변경되었습니다. 관심 유형을 다시 선택하고 동의해 주세요.":"추천 예측이 아직 확인되지 않았습니다. 직접 선택할 수 있습니다.";
  return true;
 }
 async function refresh(){
  const e=getAuthEpoch();const g=++generation;epoch=e;clear();phase=e===null||e===undefined?"hidden":"loading";message="";notify();if(phase==="hidden")return;
  try{
   const s=await request({action:"status"});if(!current(g,e))return;
   if(s?.eligible===false&&s.lv3===false){phase="ineligible";message="두 번째 방문부터 Lv3를 이용할 수 있습니다.";notify();return;}
   if(s?.eligible!==true)throw Error("STATUS");
   const record=await loadCatalog(s.catalog_version,s.consent_version);if(!current(g,e))return;
   const c=normalizeCatalog(record,s);
   if(!c||!adopt(s,c))throw Error("CATALOG");
   notify();
  }catch{if(current(g,e))fail();}
 }
 function edit(){if(phase!=="active"||!current(generation,epoch))return;phase="edit";consent=false;method="manual";notify();}
 function choose(k,v){if(phase!=="edit"||!current(generation,epoch))return;profile=selectInterest(catalog,profile,k,v);method="manual";offer=null;consent=false;notify();}
 function agree(v){if(phase!=="edit"||!current(generation,epoch))return;consent=v===true;notify();}
 async function save(){
  if(phase!=="edit"||!current(generation,epoch))return;
  const payload=buildSave(status,catalog,profile,consent,method,offer);if(!payload)return;
  const e=epoch,g=++generation,c=catalog;phase="saving";notify();
  try{const s=await request(payload);if(!current(g,e))return;if(s?.lv3!==true||!adopt(s,c))throw Error("SAVE");notify();}
  catch{if(current(g,e))fail();}
 }
 async function withdraw(){
  if(!current(generation,epoch)||["loading","saving","withdrawing","hidden"].includes(phase))return;
  const e=epoch,g=++generation;clear();phase="withdrawing";notify();
  try{const s=await request({action:"withdraw"});if(!current(g,e))return;if(s?.withdrawn!==true||s.lv3!==false)throw Error("WITHDRAW");phase="withdrawn";message="개인화 동의를 철회했습니다.";notify();}
  catch{if(current(g,e))fail();}
 }
 return {refresh,edit,choose,agree,save,withdraw,invalidate,snapshot,subscribe(fn){subscribers.add(fn);fn(snapshot());return()=>subscribers.delete(fn);}};
}
export function mountLv3MemberProfile(root,controller,{confirmWithdrawal}={}){
 if(!root||typeof root.replaceChildren!=="function"||typeof confirmWithdrawal!=="function")throw TypeError("INVALID_MOUNT");
 const d=root.ownerDocument;const el=(tag,text,cls)=>{const n=d.createElement(tag);if(text!==null)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,action,cls)=>{const n=el("button",text,cls);n.type="button";n.addEventListener("click",action);return n;};
 const unsub=controller.subscribe(s=>{
  root.replaceChildren();root.hidden=["hidden","ineligible"].includes(s.phase);if(root.hidden)return;
  root.classList.add("beagu-lv3-member-profile");
  const heading=el("h3",s.lv3?"Lv3 · 나의 관심 유형":"나의 관심 유형");root.append(heading);
  const info=el("p","추천을 위한 관심 정보입니다. 실제 근무학교나 개인 MBTI를 등록하지 않습니다.");root.append(info);
  const statusNode=el("p",s.message,"beagu-lv3-status");statusNode.setAttribute("role","status");root.append(statusNode);
  if(s.phase==="active"||s.phase==="edit"){
   const fields=el("div",null,"beagu-lv3-field-grid");root.append(fields);
   for(const k of FIELDS){
    const wrap=el("label",LABELS[k],"beagu-lv3-field");fields.append(wrap);
    if(s.phase==="active"){wrap.append(el("span",s.profile[k]??"미확인"));continue;}
    const select=el("select",null);const unknown=el("option","미확인");unknown.value="";select.append(unknown);
    for(const v of s.options[k]){const option=el("option",v);option.value=v;select.append(option);}
    select.value=s.profile[k]??"";select.disabled=s.options[k].length===0;
    select.addEventListener("change",()=>controller.choose(k,select.value||null));wrap.append(select);
   }
   if(s.phase==="edit"){
    const lab=el("label","관심 정보를 저장해 추천에 활용하는 데 동의합니다.","beagu-lv3-consent");
    const check=el("input",null);check.type="checkbox";check.checked=s.consent;check.addEventListener("change",()=>controller.agree(check.checked));lab.prepend(check);root.append(lab);
    const save=btn("OK! Lv3 관심 유형 저장",()=>void controller.save(),"beagu-lv3-primary");save.disabled=!s.canSave;root.append(save);
   }else root.append(btn("관심 유형 수정",()=>controller.edit()));
  }
  if(["error","withdrawn"].includes(s.phase))root.append(btn("다시 확인",()=>void controller.refresh()));
  if(["active","edit","error"].includes(s.phase))root.append(btn("개인화 동의 철회",()=>{if(confirmWithdrawal()===true)void controller.withdraw();},"beagu-lv3-withdraw"));
 });
 return ()=>{unsub();controller.invalidate();root.replaceChildren();root.hidden=true;};
}
