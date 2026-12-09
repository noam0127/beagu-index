/* Admin link management: backend authorization is mandatory. */
(()=>{"use strict";
const el=id=>document.getElementById(id),section=el("adminLinkRoutingSection");if(!section)return;
const P=window.BeaguLinkPolicy,form=el("linkPolicyForm"),status=el("linkPolicyStatus"),mode=el("linkPolicyMode"),survey=el("linkPolicySurvey"),history=el("linkPolicyHistory"),save=el("linkPolicySave"),reload=el("linkPolicyReload"),restore=el("linkPolicyRestore"),revText=el("linkPolicyRevision");
const endpoint=SUPABASE_URL+"/functions/v1/beagu-link-routing-v1";
let mounted=false,busy=false,revision=null,serial=0,versions=[],confirmedConfig=null,policyCheckedAt=null;
const editable=["survey","game-end","archive","legacy"];
const control=k=>el("linkPolicyRoute-"+k);
const message=t=>{status.textContent=t;};
const value=()=>({schema:1,mode:mode.value,surveyUrl:survey.value.trim(),routes:{home:"home",game:"game",...Object.fromEntries(editable.map(k=>[k,control(k).value]))}});
function renderInventory(){
 const checked=el("linkControlPolicyCheckedAt");
 if(checked)checked.textContent="서버 정책 확인 시각: "+(policyCheckedAt===null?"미확인":new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(policyCheckedAt)+" KST · "+(revision===null?"이전 확인 기록 (현재 상태 미확인)":busy?"갱신 중 · 직전 확인 기록":"저장 정책 확인 · 외부 접수 및 접근은 별도"));
 const rows=el("linkControlInventoryRows"),notice=el("linkControlInventoryStatus"),pending=el("linkControlPending");
 if(!rows||!notice||!pending)return;
 rows.replaceChildren();pending.textContent="";
 if(!mounted||revision===null||!confirmedConfig){notice.textContent="저장된 서버 설정 미확인 · 완료로 표시하지 않습니다.";return;}
 const cfg=confirmedConfig;
 const modeNames={"survey-open":"조사 진행","home":"홈페이지 유입","survey-closed":"조사 종료","individual":"개별 설정"};
 notice.textContent="저장된 정책 v"+revision+" · "+modeNames[cfg.mode]+" (실제 외부 양식 접수 상태와 별개)";
 const dest=k=>{const url=P.resolve(k,cfg);return url===P.HOME?"홈페이지":url===P.HOME+"teacher-volleyball.html"?"배구게임":"공식 설문";};
 const refDestination=(cfg.mode==="survey-open"||cfg.mode==="individual"&&cfg.routes.survey==="survey")&&[P.FORM,"https://docs.google.com/forms/d/e/1FAIpQLSf3fY3b4amMyIpBLpU4tK69Bf3ZNVQ2r7eH2vBUUn0gxz7lYQ/viewform"].includes(cfg.surveyUrl)?"공식 추천 설문":"홈페이지";
 const list=[
 ["홈페이지 /go/",dest("home"),"고정"],
 ["게임 시작 /go/game/",dest("game"),"고정"],
 ["일반 조사 /go/survey/",dest("survey"),"전체 모드·개별 설정"],
 ["학교별 조사 QR · 일반 조사 안내",dest("survey"),"안내 내 참여 버튼 /go/survey/"],
 ["게임 종료 /go/game-end/",dest("game-end"),"전체 모드·개별 설정"],
 ["역대 자료 /go/archive/",dest("archive"),"전체 모드·개별 설정"],
 ["과거 링크 /go/legacy/",dest("legacy"),"전체 모드·개별 설정"],
 ["개인 추천 단축·긴 링크",refDestination,"동일 웹 정책 · 서명 검사 유지"],
 ["신규 추천 발급·공유",refDestination==="홈페이지"?"중단 설정":"활성 설정","기존 확인 실적과 인증 보존"],
 ["추천 제출 인정",cfg.mode==="survey-closed"?"종료 시각 이후 불인정 설정":"기존 검증 유지","실제 Form 제출시각 기준"],
 ["구글폼즈 직접 응답 주소","외부 접수 상태 미확인","양식 소유자 설정"],
 ["외부 원본·게시글·영상","개별 검증 필요","외부 권한·링크 점검"]
 ];
 for(const values of list){const tr=document.createElement("tr");for(const v of values){const td=document.createElement("td");td.textContent=v;tr.append(td);}rows.append(tr);}
 if(value().mode!==cfg.mode||value().surveyUrl!==cfg.surveyUrl||editable.some(k=>value().routes[k]!==cfg.routes[k]))pending.textContent="아래 입력값은 아직 저장되지 않았습니다. 저장된 정책의 현재 연결만 위에 표시합니다.";
}
function render(){renderInventory();const active=mounted&&!busy&&revision!==null;save.disabled=!active||!P.validConfig(value());restore.disabled=!active||!versions.some(v=>String(v.revision)===history.value&&v.revision<revision);reload.disabled=!mounted||busy;mode.disabled=survey.disabled=!active;history.disabled=!active;for(const k of editable)control(k).disabled=!active;}
function accept(d){if(!Number.isSafeInteger(d?.revision)||d.revision<1||!P.validConfig(d.config)||!Array.isArray(d.history))throw Error("response");
revision=d.revision;confirmedConfig=d.config;policyCheckedAt=new Date();mode.value=d.config.mode;survey.value=d.config.surveyUrl;for(const k of editable)control(k).value=d.config.routes[k];
versions=d.history.filter(v=>Number.isSafeInteger(v.revision)&&v.revision>0&&v.revision<=revision&&typeof v.changedAt==="string");history.replaceChildren();for(const v of versions){const o=document.createElement("option");o.value=String(v.revision);o.textContent="v"+v.revision+" · "+v.changedAt;history.append(o);}revText.textContent="현재 설정 버전: "+revision;}
async function request(action,extra,n){const {data,error}=await supabaseClient.auth.getSession();if(!mounted||n!==serial)return null;if(error||!data?.session?.access_token)throw Error("session");
const res=await fetch(endpoint,{method:"POST",cache:"no-store",credentials:"omit",headers:{"Content-Type":"application/json",apikey:SUPABASE_PUBLISHABLE_KEY,Authorization:"Bearer "+data.session.access_token},body:JSON.stringify({action,...extra}),signal:AbortSignal.timeout(12000)});const d=await res.json();if(!mounted||n!==serial)return null;if(res.status===409)throw Error("conflict");if(!res.ok)throw Error("server");return d;}
async function run(action,extra={}){if(!mounted||busy)return;const n=++serial;busy=true;render();message("서버 확인 중");try{const d=await request(action,extra,n);if(!d)return;if(action!=="admin_read"&&d.revision!==extra.expectedRevision+1)throw Error("revision");accept(d);message(action==="admin_read"?"설정을 불러왔습니다.":action==="admin_restore"?"이전 설정을 새 버전으로 복원했습니다.":"저장 완료 · 새 방문부터 적용됩니다.");}catch(e){if(n===serial&&mounted){revision=null;message(e.message==="conflict"?"동시 수정이 감지되었습니다. 다시 불러오세요.":"서버 응답을 확인할 수 없습니다. 운영 연결 승인 전에는 저장할 수 없습니다.");}}finally{if(n===serial&&mounted){busy=false;render();}}}
form.addEventListener("input",render);history.addEventListener("change",render);
reload.addEventListener("click",()=>void run("admin_read"));
form.addEventListener("submit",e=>{e.preventDefault();if(!save.disabled&&window.confirm("외부 유입 목적지를 변경할까요?"))void run("admin_save",{expectedRevision:revision,config:value()});});
restore.addEventListener("click",()=>{if(!restore.disabled&&window.confirm("선택한 설정을 새 버전으로 복원할까요?"))void run("admin_restore",{expectedRevision:revision,restoreRevision:Number(history.value)});});
function reset(){mounted=false;busy=false;++serial;revision=null;confirmedConfig=null;policyCheckedAt=null;versions=[];section.hidden=true;el("adminLinkRoutingNav").hidden=true;form.reset();history.replaceChildren();revText.textContent="";message("관리자 인증 후 표시됩니다.");render();}
window.BeaguLinkRoutingAdmin={mount(role){if(!["owner","admin"].includes(role)){reset();return;}mounted=true;section.hidden=false;el("adminLinkRoutingNav").hidden=false;void run("admin_read");},reset};reset();
})();
