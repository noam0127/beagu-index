(()=>{"use strict";
const root=document.getElementById("adminAuto2026");if(!root)return;
let owner=false,generation=0;
const el=(t,s)=>{const n=document.createElement(t);if(s!==undefined)n.textContent=s;return n;};
const clientKey="beagu.edited.google.webClientId";
function r8EditionMeta(value){
 if(!value||typeof value.editionId!=='string'||!/^e2026_[0-9a-f]{32}$/.test(value.editionId)||typeof value.registeredAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value.registeredAt))return null;
 const ms=Date.parse(value.registeredAt);
 if(!Number.isFinite(ms))return null;
 const canonical=value.registeredAt.includes('.')?value.registeredAt:value.registeredAt.replace(/Z$/,'.000Z');
 if(new Date(ms).toISOString()!==canonical)return null;
 return {editionId:value.editionId,registeredAt:canonical};
}
function r8AdminReceipt(result){
 if(result?.ok!==true||!Number.isSafeInteger(result.schools)||result.schools<1||result.schools>7000)return null;
 const m=r8EditionMeta(result);
 return {registration:result.schools+'개교 편집본 등록 완료 · 기존 공개중단 유지',sync:m?'편집본 '+m.editionId+' · 서버 등록 시각(UTC) '+m.registeredAt+' · AI 상담사는 다음 복사 시 조회 · 실제 동기화 검증 전':'편집본 식별자·등록일 미확인 · AI 상담사는 다음 복사 시 조회 · 실제 동기화 검증 전'};
}
function mount(role){
 owner=role==="owner";const g=++generation;root.hidden=!owner;root.replaceChildren();if(!owner)return;
 const link=el("input");link.type="url";link.placeholder="https://docs.google.com/spreadsheets/d/.../edit#gid=0";link.setAttribute("aria-label","2026 최종 스프레드시트 링크");
 const config=el("details"),cid=el("input");cid.type="text";cid.autocomplete="off";cid.setAttribute("aria-label","Google 웹 OAuth 클라이언트 ID");cid.placeholder="…apps.googleusercontent.com";
 let saved="";try{saved=localStorage.getItem(clientKey)||"";}catch{}
 cid.value=window.BEAGU_GOOGLE_SHEETS_CLIENT_ID||saved;config.open=!window.BeaguEditedSheet.validClientId(cid.value);
 config.append(el("summary","Google 읽기 연결 설정 (최초 1회)"),el("p","Sheets API가 활성화된 웹 OAuth 클라이언트 ID만 입력하세요. 비밀번호나 클라이언트 비밀키는 입력하지 않습니다."),cid);
 const status=el("p","Google 인증 준비 중…");status.setAttribute("role","status");
 const syncStatus=el("p","");syncStatus.setAttribute("role","status");
 const review=el("label"),reviewBox=el("input");reviewBox.type="checkbox";review.append(reviewBox,document.createTextNode(" 전국·지역 비교 통계 공개 검토 완료 (소표본 보류는 유지)"));
 const button=el("button","2026 편집본 등록 및 공개");button.type="button";button.className="secondary";button.disabled=true;
 root.append(el("h4","2026 배구지수 편집본 등록"),el("p","Google 스프레드시트 편집본 주소를 입력하세요. 등록검증·등록정보 탭을 한 번 읽어 검증 후 Lv.2 상세조회와 역대 배구지수에 반영합니다. 기존 연도와 공개중단은 유지됩니다. AI 상담사는 다음 복사 요청에서 승인 자료를 조회합니다."),link,review,button,status,syncStatus,config);
 window.BeaguEditedSheet.prepare().then(()=>{if(owner&&g===generation){button.disabled=false;status.textContent="최종 편집본 링크를 입력하세요.";}}).catch(e=>{if(owner&&g===generation)status.textContent=e.message;});
 button.onclick=async()=>{
  if(!owner||g!==generation||button.disabled)return;
  button.disabled=true;syncStatus.textContent="";
  try{
   const ref=window.BeaguEditedSheet.source(link.value);
   const client=cid.value.trim();if(!window.BeaguEditedSheet.validClientId(client)){config.open=true;throw Error("Google 웹 OAuth 클라이언트 ID를 설정하세요.");}
   try{localStorage.setItem(clientKey,client);}catch{}
   status.textContent="Google 읽기 권한을 확인합니다.";
   // Starts directly from this user action, not from a timer or a background sync.
   const googleToken=await window.BeaguEditedSheet.authorize(client);
   if(!owner||g!==generation)return;
   status.textContent="최종 편집본을 불러옵니다.";
   const includeComparisons=reviewBox.checked;
   const [matrix,metadata,national,regional]=await window.BeaguEditedSheet.read(ref,googleToken,includeComparisons);
   if(!owner||g!==generation)return;
   if(matrix.length<2)throw Error("자료 행이 없습니다.");
   const {data}=await supabaseClient.auth.getSession();const token=data?.session?.access_token;if(!token||!owner||g!==generation)throw Error("관리자 인증 필요");
   const body=JSON.stringify({action:"edited_2026_publish_snapshot",matrix,metadata,...(includeComparisons?{national,regional,comparisonReview:"CONFIRM_REVIEWED_COMPARISONS"}:{})});
   if(new TextEncoder().encode(body).length>7900000)throw Error("공개 집계 파일이 너무 큽니다.");
   const r=await fetch(SUPABASE_URL+"/functions/v1/beagu-2026-review-admin",{method:"POST",cache:"no-store",headers:{"content-type":"application/json","authorization":"Bearer "+token,"apikey":typeof SUPABASE_PUBLISHABLE_KEY==="string"?SUPABASE_PUBLISHABLE_KEY:""},body});
   const result=await r.json().catch(()=>({}));if(!r.ok||result.ok!==true)throw Error("편집본 검사 또는 저장 실패: "+String(result.error||r.status));
   if(owner&&g===generation){const receipt=r8AdminReceipt(result);if(!receipt)throw Error("등록 응답 미확인 · 재등록 전 관리자 확인 필요");status.textContent=receipt.registration;syncStatus.textContent=receipt.sync;}
  }catch(e){if(owner&&g===generation)status.textContent=String(e.message||"반영 실패");}finally{if(owner&&g===generation)button.disabled=false;}
 };
}
window.Beagu2026ReviewAdmin={mount,reset(){owner=false;generation++;root.hidden=true;root.replaceChildren();}};
})();
