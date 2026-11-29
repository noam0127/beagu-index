(()=>{"use strict";
const root=document.getElementById("adminAuto2026");if(!root)return;
let owner=false,generation=0,controller=null;
const el=(t,s)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;return n;};
const labels={GOOGLE_SERVICE_ACCOUNT_NOT_CONFIGURED:"서버의 Google 읽기 전용 서비스 계정 설정이 필요합니다.",GOOGLE_READ_PERMISSION:"편집본을 서비스 계정에 뷰어로 공유했는지 확인하세요.",GOOGLE_FORMULA_REJECTED:"수식이 포함된 편집본은 등록할 수 없습니다.",DIRECTORY_MISMATCH:"학교 명부와 편집본의 정보가 일치하지 않습니다.",INVALID_SHEET_URL:"정상 Google 스프레드시트 주소를 입력하세요."};
function mount(role){
 if(controller)controller.abort();controller=null;
 owner=role==="owner";const g=++generation;root.hidden=!owner;root.replaceChildren();if(!owner)return;
 const form=el("form"),label=el("label","Google 스프레드시트 주소"),link=el("input");
 link.id="editedSnapshotLink";label.htmlFor=link.id;link.type="url";link.required=true;link.maxLength=500;link.autocomplete="off";link.placeholder="https://docs.google.com/spreadsheets/d/…/edit";
 const button=el("button","편집본 검증");button.type="submit";button.className="secondary";
 const status=el("p","편집본 주소를 입력하세요.");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 const result=el("div");result.className="metrics";
 const summary=el("p","검증 전용 후보 · 공개/복원은 서버 전환 검증 완료 후 활성화");
 const registration=el("button","검증된 편집본 등록");registration.type="button";registration.disabled=true;
 form.append(label,link,button);
 root.append(el("h4","2026 배구지수 편집본 관리"),el("p","등록검증·등록정보 탭만 서버에서 읽습니다. 공개자료는 이번 검증으로 변경되지 않습니다."),summary,form,status,result,registration);
 function clear(){result.replaceChildren();status.textContent="편집본 주소를 입력하세요.";}
 link.addEventListener("input",clear);
 form.addEventListener("submit",async event=>{
  event.preventDefault();if(!owner||g!==generation||button.disabled)return;
  const current=link.value.trim();button.disabled=true;link.disabled=true;result.replaceChildren();
  const c=new AbortController();controller=c;
  try{
   const u=new URL(current);if(u.origin!=="https://docs.google.com"||!/^\/spreadsheets\/d\/[A-Za-z0-9_-]{20,128}(?:\/edit)?\/?$/.test(u.pathname))throw Error("INVALID_SHEET_URL");
   const {data,error}=await supabaseClient.auth.getSession();
   const token=data?.session?.access_token;if(error||!token||!owner||g!==generation)throw Error("MFA");
   status.textContent="서버에서 편집본을 읽고 검증합니다.";
   const r=await fetch(SUPABASE_URL+"/functions/v1/beagu-2026-review-admin",{method:"POST",cache:"no-store",signal:c.signal,headers:{"content-type":"application/json","authorization":"Bearer "+token,"apikey":typeof SUPABASE_PUBLISHABLE_KEY==="string"?SUPABASE_PUBLISHABLE_KEY:""},body:JSON.stringify({action:"edited_2026_validate_link",link:current})});
   const d=await r.json().catch(()=>({}));if(!r.ok||d.ok!==true||d.status!=="STRUCTURAL_PASS_PRIVATE_ONLY"||d.publicationAuthorized!==false)throw Error(d.error||"VALIDATION_FAILED");
   if(!owner||g!==generation)return;
   const metrics=[["학교 수",d.schools],["매칭 응답",d.matched],["백분위 산출 학교",d.eligible],["검토 필요 학교",d.schools_needing_row_or_choice_review]];
   for(const [name,value] of metrics){if(!Number.isSafeInteger(value)||value<0)throw Error("INVALID_RESPONSE");const card=el("article");card.append(el("h4",name),el("strong",value.toLocaleString("ko-KR")));result.append(card);}
   status.textContent="구조 검증 통과 · 기존 공개자료 유지 · 공개 적격성 및 서버 전환 검증 대기";
  }catch(e){if(owner&&g===generation){result.replaceChildren();status.textContent=labels[e.message]||"검증 실패 · 관리자 인증, 서버 설정 또는 편집본 구조를 확인하세요."}}
  finally{if(owner&&g===generation){button.disabled=false;link.disabled=false;}if(controller===c)controller=null;}
 });
}
window.Beagu2026ReviewAdmin={mount,reset(){owner=false;generation++;if(controller)controller.abort();controller=null;root.hidden=true;root.replaceChildren();}};
})();
