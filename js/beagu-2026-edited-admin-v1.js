(()=>{"use strict";
const root=document.getElementById("adminAuto2026");if(!root)return;
let owner=false,generation=0,controller=null;
const el=(t,s)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;return n;};
const labels={GOOGLE_SERVICE_ACCOUNT_NOT_CONFIGURED:"서버의 Google 읽기 전용 서비스 계정 설정이 필요합니다.",GOOGLE_READ_PERMISSION:"편집본을 서비스 계정에 뷰어로 공유했는지 확인하세요.",GOOGLE_FORMULA_REJECTED:"수식이 포함된 편집본은 등록할 수 없습니다.",DIRECTORY_MISMATCH:"학교 명부와 편집본의 정보가 일치하지 않습니다.",INVALID_SHEET_URL:"정상 Google 스프레드시트 주소를 입력하세요.",archive_unavailable:"편집본 저장 서버가 아직 준비되지 않았습니다.",selection_failed:"복원 실패 · 최신 이력을 다시 확인하세요."};
function mount(role){
 if(controller)controller.abort();controller=null;
 owner=role==="owner";const g=++generation;root.hidden=!owner;root.replaceChildren();if(!owner)return;
 const form=el("form"),label=el("label","Google 스프레드시트 주소"),link=el("input");
 link.id="editedSnapshotLink";label.htmlFor=link.id;link.type="url";link.required=true;link.maxLength=500;link.autocomplete="off";link.placeholder="https://docs.google.com/spreadsheets/d/…/edit";
 const button=el("button","검증 및 비공개 저장");button.type="submit";button.className="secondary";
 const status=el("p","편집본 주소를 입력하세요.");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const result=el("div");result.className="metrics";
 const summary=el("p","비공개 편집본 관리 · 실제 공개자료 연결은 별도 전환 검증 후 활성화");
 const registration=el("button","공개 편집본 적용 (전환 검증 대기)");registration.type="button";registration.disabled=true;
 const history=el("div"),historyStatus=el("p","저장 이력을 조회하세요."),refresh=el("button","등록 이력 새로고침"),prev=el("button","이전"),next=el("button","다음");
 for(const b of [refresh,prev,next]){b.type="button";b.className="secondary";}
 prev.disabled=true;next.disabled=true;historyStatus.setAttribute("role","status");
 form.append(label,link,button);
 root.append(el("h4","2026 배구지수 편집본 관리"),el("p","등록검증·등록정보 탭만 서버에서 읽고 한 번 저장합니다. 비공개 선택·복원은 현재 공개자료를 변경하지 않습니다."),summary,form,status,result,registration,el("h4","편집본 등록 이력"),refresh,historyStatus,history,prev,next);
 let offset=0,busy=false;
 const current=()=>owner&&g===generation;
 const validHash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 async function call(body,signal){
   const {data,error}=await supabaseClient.auth.getSession();
   const token=data?.session?.access_token;if(error||!token||!current())throw Error("MFA");
   const r=await fetch(SUPABASE_URL+"/functions/v1/beagu-2026-review-admin",{method:"POST",cache:"no-store",signal,headers:{"content-type":"application/json","authorization":"Bearer "+token,"apikey":typeof SUPABASE_PUBLISHABLE_KEY==="string"?SUPABASE_PUBLISHABLE_KEY:""},body:JSON.stringify(body)});
   const d=await r.json().catch(()=>({}));if(!r.ok||d.ok!==true||d.publicationAuthorized!==false)throw Error(d.error||"VALIDATION_FAILED");return d;
 }
 function lock(v){busy=v;button.disabled=v;link.disabled=v;refresh.disabled=v;prev.disabled=true;next.disabled=true;for(const b of history.querySelectorAll("button"))b.disabled=v;}
 async function load(signal){
   const d=await call({action:"edited_2026_history",offset},signal);
   if(!current())return;
   const s=d.selection;if(!s||s.publicationAuthorized!==false||!Number.isSafeInteger(s.revision)||s.revision<0||(s.edition_sha256!==null&&!validHash(s.edition_sha256))||!Array.isArray(d.items)||d.items.length>20)throw Error("INVALID_RESPONSE");
   const cards=[];
   for(const item of d.items){
    if(!validHash(item.edition_sha256)||typeof item.release_name!=="string"||typeof item.created_at!=="string")throw Error("INVALID_RESPONSE");
    const card=el("article"),active=s.edition_sha256===item.edition_sha256;card.className="ranking-card";
    card.append(el("strong",item.release_name),el("p",active?"현재 비공개 선택본":"보존 편집본"),el("p",String(item.created_at)));
    if(Number.isSafeInteger(item.schools)&&Number.isSafeInteger(item.matched))card.append(el("p",item.schools+"개교 · "+item.matched+"건"));
    if(!active){
     const restore=el("button","비공개 선택·복원");restore.type="button";restore.className="secondary";
     restore.addEventListener("click",()=>{if(busy||!current()||!window.confirm("이 편집본을 비공개 선택본으로 복원하시겠습니까? 현재 공개자료는 변경하지 않습니다."))return;void execute(async sig=>{await call({action:"edited_2026_restore_private",edition:item.edition_sha256,revision:s.revision,confirmation:"RESTORE_PRIVATE_EDITION"},sig);if(current())historyStatus.textContent="비공개 선택본 복원 완료";await load(sig);},historyStatus);});card.append(restore);
    }
    cards.push(card);
   }
   history.replaceChildren(...cards);historyStatus.textContent=s.edition_sha256?"비공개 선택본 있음 · 변경 번호 "+s.revision:"비공개 선택본 없음";
   prev.dataset.available=offset>0?"yes":"no";next.dataset.available=d.items.length===20?"yes":"no";
 }
 async function execute(fn,out){
   if(busy||!current())return;lock(true);
   const c=new AbortController();controller=c;
   try{await fn(c.signal);}
   catch(e){if(current())out.textContent=labels[e.message]||"처리 실패 · 관리자 인증, 서버 설정 또는 편집본 구조를 확인하세요.";}
   finally{if(current()){lock(false);prev.disabled=prev.dataset.available!=="yes";next.disabled=next.dataset.available!=="yes";}if(controller===c)controller=null;}
 }
 refresh.onclick=()=>{if(!busy)void execute(load,historyStatus);};
 prev.onclick=()=>{if(!busy&&offset>0){offset-=20;void execute(load,historyStatus);}};
 next.onclick=()=>{if(!busy){offset+=20;void execute(load,historyStatus);}};
 link.addEventListener("input",()=>{result.replaceChildren();status.textContent="편집본 주소를 입력하세요.";});
 form.addEventListener("submit",event=>{
   event.preventDefault();if(busy||!current())return;
   const currentLink=link.value.trim();result.replaceChildren();
   void execute(async signal=>{
    const u=new URL(currentLink);if(u.origin!=="https://docs.google.com"||!/^\/spreadsheets\/d\/[A-Za-z0-9_-]{20,128}(?:\/edit)?\/?$/.test(u.pathname))throw Error("INVALID_SHEET_URL");
    status.textContent="서버에서 편집본을 읽고 검증 및 비공개 저장합니다.";
    const d=await call({action:"edited_2026_stage_link",link:currentLink},signal);
    if(d.status!=="STRUCTURAL_PASS_PRIVATE_ONLY"||!validHash(d.archive?.edition_sha256)||d.archive.publicationAuthorized!==false)throw Error("INVALID_RESPONSE");
    if(!current())return;
    const metrics=[["학교 수",d.schools],["매칭 응답",d.matched],["백분위 산출 학교",d.eligible],["검토 필요 학교",d.schools_needing_row_or_choice_review]];
    for(const [name,value] of metrics){if(!Number.isSafeInteger(value)||value<0)throw Error("INVALID_RESPONSE");const card=el("article");card.append(el("h4",name),el("strong",value.toLocaleString("ko-KR")));result.append(card);}
    status.textContent=d.archive.created?"비공개 저장 완료 · 공개자료 유지":"동일 편집본이 이미 보존되어 있습니다 · 공개자료 유지";
    offset=0;try{await load(signal);}catch{if(current())historyStatus.textContent="저장은 완료되었으나 이력 조회 실패 · 새로고침하세요.";}
   },status);
 });
}
window.Beagu2026ReviewAdmin={mount,reset(){owner=false;generation++;if(controller)controller.abort();controller=null;root.hidden=true;root.replaceChildren();}};
})();
