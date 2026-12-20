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
const openCourtReasons={
 AUTO_DISABLED:"자동 발행 기능 미활성 · 최신 서버 코드와 기존 Apps Script 연결 상태 확인",
 SCOPE_CONFIG_MISSING:"설문 공개 항목 설정 미연결 · 기존에 확인된 조사 안내문과 항목 설정 연결 (학교별 승인은 아님)",
 VI13_UNAVAILABLE:"VI13 자료원 조회 실패 · 기존 수신 API와 자동 집계 시트 연결 확인",
 VI13_DELAYED:"VI13 갱신 2시간 초과 · 기존 집계 실행 기록과 수신 결과 확인",
 QUESTION_SOURCE_DELAYED:"문항별 원천 갱신 2시간 초과 · 기존 문항 집계 전송 함수 실행 상태 확인",
 EDITION_UNAVAILABLE:"현재 편집본 조회 실패 · 기존 편집본 등록 서버 연결 확인",
 EDITION_NOT_SYNCED:"자동 수집 학교 일부 편집본 미포함 · 최신 원천으로 자동 편집본 갱신 필요"
};
function openCourtStatusPanel(g){
 const panel=el("article");panel.className="ranking-card";panel.append(el("h4","2026 자동 공개 현황"));
 const summary=el("p","자동 집계 및 편집본 등록 상태 확인 중");summary.setAttribute("role","status");summary.className="tidy-status";
 const metrics=el("div");metrics.className="pill-list";
 const warning=el("div");warning.className="tidy-warning";warning.hidden=true;
 const warningTitle=el("strong","점검이 필요한 항목");const warningList=el("ul");warning.append(warningTitle,warningList);
 const sources=el("details");sources.className="tidy-sources";sources.append(el("summary","원천별 갱신 시각 · 상세 정보"));
 const details=el("ul");sources.append(details);const notes=el("p","편집본 반영률은 자동 집계 학교 중 편집본에 포함된 학교 비율입니다. 실제 열람 가능률은 공개 철회·레벨 권한에 따라 다를 수 있습니다.");notes.className="subtle";
 const reload=el("button","현황 새로고침");reload.type="button";reload.className="secondary";
 panel.append(summary,metrics,warning,sources,notes,reload);
 const num=v=>Number.isSafeInteger(v)&&v>=0?v.toLocaleString("ko-KR"):"미확인";
 const date=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false}):"미확인";
 const lookup=el('button','비공개 후보 확인'),stage=el('button','검토본 비공개 보관');
 const receipt=el('p','검수를 마친 후보만 보관할 수 있습니다. 공개판은 바뀌지 않습니다.');
 lookup.type=stage.type='button';lookup.className=stage.className='secondary';
 receipt.setAttribute('role','status');stage.hidden=true;
 panel.append(el('h4','물길 · 승인 대기'),receipt,lookup,stage);
 let current=null;
 async function privateCandidate(save){
  if(!owner||g!==generation||lookup.disabled||(save&&!current))return;
  const item=current;current=null;lookup.disabled=true;stage.hidden=true;
  receipt.textContent=save?'비공개 보관 중입니다.':'후보를 확인하고 있습니다.';
  try{
   const {data}=await supabaseClient.auth.getSession(),token=data?.session?.access_token;
   if(!token||!owner||g!==generation)throw Error();
   const action=save?{action:'waterway_501_stage',revision:item.revision,digest:item.digest}:{action:'waterway_501_status'};
   const response=await fetch(SUPABASE_URL+'/functions/v1/beagu-2026-review-admin',{
    method:'POST',cache:'no-store',redirect:'error',headers:{'content-type':'application/json',
     authorization:'Bearer '+token,apikey:typeof SUPABASE_PUBLISHABLE_KEY==='string'?SUPABASE_PUBLISHABLE_KEY:''},body:JSON.stringify(action)});
   const r=await response.json();
   if(!response.ok||r.publicationAuthorized!==false)throw Error();
   if(!owner||g!==generation)return;
   if(r.status==='HOLD'){receipt.textContent='보관할 수 있는 검수 완료 후보가 없습니다.';return;}
   if(r.ok!==true||!['AWAITING_501','STAGED'].includes(r.status)||!Number.isSafeInteger(r.target)||
      r.target<2000||r.target%1000||!Number.isSafeInteger(r.revision)||!Number.isSafeInteger(r.carry)||
      r.carry<0||!/^[a-f0-9]{64}$/.test(r.digest)||(save&&(r.status!=='STAGED'||r.digest!==item.digest||r.revision!==item.revision)))throw Error();
   receipt.textContent=num(r.target)+'건 · 다음 회차 이월 '+num(r.carry)+'건 · '+(r.status==='STAGED'?'비공개 보관 완료':'검토 대기')+' · 공개 꺼짐';
   if(r.status==='AWAITING_501'){current=r;stage.hidden=false;}
  }catch(_){if(owner&&g===generation)receipt.textContent='후보 상태를 확인할 수 없습니다. 관리자 인증과 서버 연결을 확인해 주세요.';}
  finally{if(owner&&g===generation)lookup.disabled=false;}
 }
 lookup.onclick=()=>void privateCandidate(false);
 stage.onclick=()=>void privateCandidate(true);
 async function refresh(){
  if(!owner||g!==generation||reload.disabled)return;
  reload.disabled=true;summary.textContent="현재 운영 기록을 조회합니다.";metrics.replaceChildren();details.replaceChildren();warningList.replaceChildren();warning.hidden=true;
  try{
   const {data}=await supabaseClient.auth.getSession(),token=data?.session?.access_token;
   if(!token||!owner||g!==generation)throw Error("AUTH");
   const r=await fetch(SUPABASE_URL+"/functions/v1/beagu-2026-review-admin",{method:"POST",cache:"no-store",headers:{"content-type":"application/json","authorization":"Bearer "+token,"apikey":typeof SUPABASE_PUBLISHABLE_KEY==="string"?SUPABASE_PUBLISHABLE_KEY:""},body:JSON.stringify({action:"open_court_status"})});
   const body=await r.json().catch(()=>({}));if(!r.ok||body?.status?.version!==2)throw Error(body?.error==="invalid_action"?"SERVER_VERSION":"READ");
   if(!owner||g!==generation)return;
   const s=body.status;
   metrics.replaceChildren();details.replaceChildren();warningList.replaceChildren();warning.hidden=true;
   for(const [label,value] of [["자동 집계",num(s.collected)+"개교"],["편집본 등록",num(s.registered)+"개교"],["자동 발행 기록",num(s.automatic)+"개교"],["자동 집계 반영률",typeof s.coverage==="number"&&s.coverage>=0&&s.coverage<=100?s.coverage.toFixed(2)+"%":"미확인"],["자동 집계만",num(s.autoOnly)+"개교"],["편집본만",num(s.editionOnly)+"개교"]]){
    const item=el("span",label+" · "+value);item.className="pill";metrics.append(item);
   }
   for(const [label,value] of [["VI13 최근 갱신",date(s.vi13At)],["문항별 집계",num(s.questionCount)+"개교 · "+date(s.questionAt)],["QA 수신",num(s.qaCount)+"개교 · "+date(s.qaAt)],["편집본 등록 시각",date(s.editionAt)]]){
    details.append(el("li",label+" · "+value));
   }
   if(Array.isArray(s.reasons))for(const reason of s.reasons)if(Object.hasOwn(openCourtReasons,reason))warningList.append(el("li",openCourtReasons[reason]));
   warning.hidden=warningList.childElementCount===0;
   summary.textContent=(s.automaticEnabled===true?"자동 발행 설정 켜짐":s.automaticEnabled===false?"자동 발행 설정 꺼짐":"자동 발행 설정 미확인")+" · "+date(s.checkedAt)+" 조회 기준";
  }catch(e){if(owner&&g===generation){metrics.replaceChildren();details.replaceChildren();warningList.replaceChildren();warning.hidden=true;summary.textContent=e.message==="SERVER_VERSION"?"자동 공개 현황 API가 아직 운영 서버에 반영되지 않았습니다.":"자동 공개 현황 조회 실패 · 관리자 인증 또는 서버 연결을 확인하세요."}}
  finally{if(owner&&g===generation)reload.disabled=false;}
 }
 reload.onclick=()=>void refresh();
 return {panel,refresh};
}
function mount(role){
 owner=role==="owner";const g=++generation;root.hidden=!owner;root.replaceChildren();if(!owner)return;
 const publication=openCourtStatusPanel(g);root.append(publication.panel);void publication.refresh();
 const link=el("input");link.type="url";link.placeholder="https://docs.google.com/spreadsheets/d/.../edit#gid=0";link.setAttribute("aria-label","2026 최종 스프레드시트 링크");
 const config=el("details"),cid=el("input");cid.type="text";cid.autocomplete="off";cid.setAttribute("aria-label","Google 웹 OAuth 클라이언트 ID");cid.placeholder="…apps.googleusercontent.com";
 let saved="";try{saved=localStorage.getItem(clientKey)||"";}catch{}
 cid.value=window.BEAGU_GOOGLE_SHEETS_CLIENT_ID||saved;config.open=!window.BeaguEditedSheet.validClientId(cid.value);
 config.append(el("summary","Google 읽기 연결 설정 (최초 1회)"),el("p","Sheets API가 활성화된 웹 OAuth 클라이언트 ID만 입력하세요. 비밀번호나 클라이언트 비밀키는 입력하지 않습니다."),cid);
 const status=el("p","Google 인증 준비 중…");status.setAttribute("role","status");
 const syncStatus=el("p","");syncStatus.setAttribute("role","status");
 const review=el("label"),reviewBox=el("input");reviewBox.type="checkbox";review.append(reviewBox,document.createTextNode(" 전국·지역 비교 통계 공개 검토 완료 (소표본 보류는 유지)"));
 const button=el("button","2026 편집본 등록 및 공개");button.type="button";button.className="secondary";button.disabled=true;
 const manual=el("details");manual.className="ranking-card";manual.append(el("summary","비상 복구용 수동 편집본 등록"),el("p","자동 발행과 별개인 비상 복구 경로입니다. 기존 공개중단 및 접근권한을 유지합니다."),link,review,button,status,syncStatus,config);root.append(manual);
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
   if(owner&&g===generation){const receipt=r8AdminReceipt(result);if(!receipt)throw Error("등록 응답 미확인 · 재등록 전 관리자 확인 필요");status.textContent=receipt.registration;syncStatus.textContent=receipt.sync;void publication.refresh();}
  }catch(e){if(owner&&g===generation)status.textContent=String(e.message||"반영 실패");}finally{if(owner&&g===generation)button.disabled=false;}
 };
}
window.Beagu2026ReviewAdmin={mount,reset(){owner=false;generation++;root.hidden=true;root.replaceChildren();}};
})();
