/* Admin link management: backend authorization is mandatory. */
(()=>{"use strict";
const el=id=>document.getElementById(id),section=el("adminLinkRoutingSection");if(!section)return;
const P=window.BeaguLinkPolicy,form=el("linkPolicyForm"),status=el("linkPolicyStatus"),mode=el("linkPolicyMode"),survey=el("linkPolicySurvey"),history=el("linkPolicyHistory"),save=el("linkPolicySave"),reload=el("linkPolicyReload"),restore=el("linkPolicyRestore"),revText=el("linkPolicyRevision");
if(typeof SUPABASE_URL!=="string"||typeof P?.validConfig!=="function")return;
const endpoint=SUPABASE_URL+"/functions/v1/beagu-link-routing-v1";
let mounted=false,busy=false,revision=null,serial=0,versions=[];
const editable=["survey","game-end","archive","legacy"];
const control=k=>el("linkPolicyRoute-"+k);
const message=t=>{status.textContent=t;};
const value=()=>({schema:1,mode:mode.value,surveyUrl:survey.value.trim(),routes:{home:"home",game:"game",...Object.fromEntries(editable.map(k=>[k,control(k).value]))}});
function render(){const active=mounted&&!busy&&revision!==null;save.disabled=!active||!P.validConfig(value());restore.disabled=!active||!versions.some(v=>String(v.revision)===history.value&&v.revision<revision);reload.disabled=!mounted||busy;mode.disabled=survey.disabled=!active;history.disabled=!active;for(const k of editable)control(k).disabled=!active;}
function accept(d){if(!Number.isSafeInteger(d?.revision)||d.revision<1||!P.validConfig(d.config)||!Array.isArray(d.history))throw Error("response");
revision=d.revision;mode.value=d.config.mode;survey.value=d.config.surveyUrl;for(const k of editable)control(k).value=d.config.routes[k];
versions=d.history.filter(v=>Number.isSafeInteger(v.revision)&&v.revision>0&&v.revision<=revision&&typeof v.changedAt==="string");history.replaceChildren();for(const v of versions){const o=document.createElement("option");o.value=String(v.revision);o.textContent="v"+v.revision+" · "+v.changedAt;history.append(o);}revText.textContent="현재 설정 버전: "+revision;}
async function request(action,extra,n){const {data,error}=await supabaseClient.auth.getSession();if(!mounted||n!==serial)return null;if(error||!data?.session?.access_token)throw Error("session");
const res=await fetch(endpoint,{method:"POST",cache:"no-store",credentials:"omit",headers:{"Content-Type":"application/json",apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(12000)});const d=await res.json();if(!mounted||n!==serial)return null;if(res.status===409)throw Error("conflict");if(!res.ok)throw Error("server");return d;}
async function run(action,extra={}){if(!mounted||busy)return;const n=++serial;busy=true;render();message("서버 확인 중");try{const d=await request(action,extra,n);if(!d)return;if(action!=="admin_read"&&d.revision!==extra.expectedRevision+1)throw Error("revision");accept(d);message(action==="admin_read"?"설정을 불러왔습니다.":action==="admin_restore"?"이전 설정을 새 버전으로 복원했습니다.":"저장 완료 · 새 방문부터 적용됩니다.");}catch(e){if(n===serial&&mounted){revision=null;message(e.message==="conflict"?"동시 수정이 감지되었습니다. 다시 불러오세요.":"서버 응답을 확인할 수 없습니다. 운영 연결 승인 전에는 저장할 수 없습니다.");}}finally{if(n===serial&&mounted){busy=false;render();}}}
form.addEventListener("input",render);history.addEventListener("change",render);
reload.addEventListener("click",()=>void run("admin_read"));
form.addEventListener("submit",e=>{e.preventDefault();if(!save.disabled&&window.confirm("외부 유입 목적지를 변경할까요?"))void run("admin_save",{expectedRevision:revision,config:value()});});
restore.addEventListener("click",()=>{if(!restore.disabled&&window.confirm("선택한 설정을 새 버전으로 복원할까요?"))void run("admin_restore",{expectedRevision:revision,restoreRevision:Number(history.value)});});
function reset(){mounted=false;busy=false;++serial;revision=null;versions=[];section.hidden=true;el("adminLinkRoutingNav").hidden=true;form.reset();history.replaceChildren();revText.textContent="";message("관리자 인증 후 표시됩니다.");render();}
window.BeaguLinkRoutingAdmin={mount(role){if(!["owner","admin"].includes(role)){reset();return;}mounted=true;section.hidden=false;el("adminLinkRoutingNav").hidden=false;void run("admin_read");},reset};reset();
})();
