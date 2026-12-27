(()=>{"use strict";
const root=document.getElementById("adminAuto2026");if(!root)return;
// Read and discard the private fragment before loading third-party scripts.
// No storage, fetching, OAuth or publishing until the existing owner controls run.
function takeHandoff(){
 const h=window.location?.hash||"";
 if(!h.startsWith("#adminReview2026Section/ww500/"))return null;
 window.history.replaceState(null,"","#adminReview2026Section");
 const m=/^#adminReview2026Section\/ww500\/([1-9][0-9]{3,4})\/([A-Za-z0-9_-]{20,160})\/([a-f0-9]{64})$/.exec(h);
 if(!m||+m[1]<2000||+m[1]>50000||+m[1]%500)return null;
 return {n:+m[1],id:m[2],pin:m[3]};
}
let handoff=takeHandoff();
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
 AUTO_DISABLED:"자동 발행 기능 미활성 · 비공개 문항 저장 결과는 별도로 확인하세요.",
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
 const details=el("ul");sources.append(details);const notes=el("p","간편 업데이트는 프로그램에만 적용됩니다. 학교별 결과는 검수와 별도 승인 후 공개됩니다. 편집본 반영률은 자동 집계 학교 중 편집본에 포함된 학교 비율입니다. 실제 열람 가능률은 공개 철회·레벨 권한에 따라 다를 수 있습니다.");notes.className="subtle";
 const reload=el("button","현황 새로고침");reload.type="button";reload.className="secondary";
 panel.append(summary,metrics,warning,sources,notes,reload);
 const num=v=>Number.isSafeInteger(v)&&v>=0?v.toLocaleString("ko-KR"):"미확인";
 const date=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString("ko-KR",{timeZone:"Asia/Seoul",hour12:false}):"미확인";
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
// Only reconcile edition counts here. The server still validates every field on publication.
function previewCounts(matrix,metadata){
 const check=ok=>{if(!ok)throw Error("등록검증과 등록정보의 형식 또는 합계가 맞지 않습니다. 원본 편집본을 확인하세요.");};
 const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=50000;
 const [header,...rows]=matrix;
 check(header?.length===79&&header[0]==="school_id"&&header[10]==="matched_response_count"&&rows.length>0);
 check(metadata[0]?.[0]==="key"&&metadata[0][1]==="value");
 const meta=new Map();
 for(const [key,value] of metadata.slice(1)){
  check(typeof key==="string"&&!meta.has(key));meta.set(key,value);
 }
 check(meta.get("schema_version")==="BEAGU_2026_EDITED_V1"&&meta.get("survey_year")===2026&&
  meta.get("vi13_method")==="VERTICAL_EXACT_VI13_MIN9_A4_P2_R1_V1"&&
  meta.get("status")==="PRIVATE_VALIDATION_ONLY"&&meta.get("publication")==="NOT_REGISTERED");
 const schools=new Set();let matched=0,single=0;
 for(const row of rows){
  const id=row[0],n=row[10];
  check(row.length===79&&typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id)&&!schools.has(id)&&count(n)&&n>0);
  schools.add(id);matched+=n;if(n===1)single++;
 }
 const submitted=meta.get("submitted"),official=meta.get("official"),pre=meta.get("pre"),unmatched=meta.get("unmatched");
 check([submitted,official,pre,unmatched].every(count)&&submitted===official+pre&&meta.get("source_end_row")===submitted+1);
 check(official===matched+unmatched&&matched===meta.get("matched")&&schools.size===meta.get("schools"));
 const boundary=official-official%500,next=boundary+500;
 const fmt=n=>n.toLocaleString("ko-KR");
 const milestone=boundary?fmt(boundary)+"건 경계 도달":"첫 500건 미만";
 return [
  "공식 응답 "+fmt(official)+"건 (전체 "+fmt(submitted)+"건 중 사전 응답 "+fmt(pre)+"건 제외)",
  milestone+" · 다음 "+fmt(next)+"건까지 "+fmt(next-official)+"건",
  "학교 매칭 "+fmt(matched)+"건 · 미배정 "+fmt(unmatched)+"건",
  "편집본 "+fmt(schools.size)+"개교 · 이 중 응답 1건인 학교 "+fmt(single)+"개교"
 ];
}
// The selected packet stays on the server. Only the owner can preview its receipt.
function domainReviewPanel(g){
 const panel=el("details");panel.className="ranking-card";panel.id="adminDomainReview2026";
 const status=el("p","검토를 마친 자료를 불러오세요.");status.setAttribute("role","status");
 const stamp=el("code");stamp.style.overflowWrap="anywhere";
 const preview=el("button","검토본 확인"),apply=el("button","승인 대기로 등록"),undo=el("button","대기 등록 철회");
 for(const b of [preview,apply,undo]){b.type="button";b.className="secondary";}
 const note=el("p","2026년 24문항 · 8개 분야 · 개인회원 Lv.1 이상 대상. 품질 검토와 유효 범위가 확인된 점수만 등록합니다. 공개 심사와 소표본 보호는 별도로 유지됩니다.");
 note.className="subtle";
 panel.append(el("summary","2026 분야별 지수 일괄 검토 · R4"),note,preview,status,stamp,apply,undo);
 let batch=null,busy=false;
 const current=()=>owner&&g===generation&&panel.isConnected;
 function controls(){
  preview.disabled=busy;
  apply.hidden=apply.disabled=busy||batch?.state!=="READY";
  undo.hidden=undo.disabled=busy||batch?.state!=="PENDING";
 }
 async function call(step,pin){
  const {data}=await supabaseClient.auth.getSession(),token=data?.session?.access_token;
  if(!current()||!token)throw Error();
  const res=await fetch(SUPABASE_URL+"/functions/v1/beagu-2026-review-admin",{
   method:"POST",cache:"no-store",redirect:"error",headers:{"content-type":"application/json",
    authorization:"Bearer "+token,apikey:typeof SUPABASE_PUBLISHABLE_KEY==="string"?SUPABASE_PUBLISHABLE_KEY:""},
   body:JSON.stringify({action:"domain50_owner",step,...(pin?{digest:pin}:{})})});
  if(!res.ok)throw Error();
  const r=await res.json();
  if(step==="preview"&&r?.state==="EMPTY")return null;
  if(!["READY","PENDING","RETRACTED"].includes(r?.state)||typeof r.digest!=="string"||
     !/^[a-f0-9]{64}$/.test(r.digest)||!Number.isSafeInteger(r.schools)||r.schools<1||r.schools>1188||
     !Number.isSafeInteger(r.items)||r.items<r.schools||r.items>8*r.schools)throw Error();
  return {state:r.state,digest:r.digest,schools:r.schools,items:r.items};
 }
 function match(a,b,state){
  if(!a||a.state!==state||a.digest!==b.digest||a.items!==b.items||a.schools!==b.schools)throw Error();
 }
 async function run(step){
  if(!current()||busy)return;
  const prior=batch,write=step!=="preview",reg=step==="register";
  if(write){
   if(prior?.state!==(reg?"READY":"PENDING"))return;
   if(!window.confirm(prior.schools+"개교 · "+prior.items+"건 · 지문 "+prior.digest+"\n"+
    (reg?"검토 기록과 지문이 일치하는 이 묶음을 승인 대기로 등록할까요? 등록해도 공개되지 않습니다.":"이 묶음의 대기 등록만 철회할까요?")))return;
  }
  batch=null;busy=true;controls();stamp.textContent="";status.textContent="서버 기록을 확인하고 있습니다.";
  try{
   let r=await call(step,write?prior.digest:null);
   if(write){
    const state=reg?"PENDING":"RETRACTED";
    match(r,prior,state);
    r=await call("preview",null);match(r,prior,state);
   }
   if(!current())return;
   if(!r){status.textContent="등록할 검토본이 없습니다.";return;}
   batch=r;
   const state={READY:"검토본 확인",PENDING:"승인 대기 · 미공개",RETRACTED:"대기 등록 철회 완료"};
   status.textContent=state[r.state]+" · "+r.schools+"개교 · "+r.items+"건";
   stamp.textContent="검토본 지문 "+r.digest;
  }catch{
   if(current())status.textContent=write?"처리 결과 미확인. 다시 등록하기 전에 검토본을 조회하세요.":"검토본 조회 실패. 소유자 인증과 서버 검토 상태를 확인하세요.";
  }finally{busy=false;if(current())controls();}
 }
 controls();
 preview.onclick=()=>run("preview");apply.onclick=()=>run("register");undo.onclick=()=>run("retract");
 return panel;
}
// The owner must review the private evidence outside this public bundle.
// No request on mount, no more than one mutation per confirmation.
function editedBurdenPanel(g){
 const panel=el("details");panel.className="ranking-card";panel.id="adminBurdenB2026";
 const status=el("p","서버의 검토 상태를 확인하세요.");status.setAttribute("role","status");
 const stamp=el("code");stamp.style.overflowWrap="anywhere";
 const control=(name)=>{const b=el("button",name);b.type="button";b.className="secondary";return b;};
 const view=control("B안 상태 확인"),stage=control("B안 비공개 등록"),approve=control("B안 공개 승인"),withdraw=control("B안 철회");
 const review=el("label","검토 기록 SHA-256 "),proof=el("input");
 proof.autocomplete="off";proof.spellcheck=false;proof.maxLength=64;review.append(proof);
 panel.append(el("summary","2026 교사 부담 지표 · B안"),el("p","3기준과 8분야를 개인회원 Lv.1·2에 제공합니다. 비공개 등록 뒤 별도로 공개를 승인합니다. 기존 R4와 편집본은 유지합니다."),view,status,stamp,review,stage,approve,withdraw);
 let batch=null,busy=false;
 const current=()=>owner&&g===generation&&panel.isConnected;
 const hash=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
 function sync(){
  view.disabled=busy;
  stage.hidden=stage.disabled=busy||batch?.state!=="READY";
  review.hidden=approve.hidden=busy||batch?.state!=="PENDING";
  approve.disabled=approve.hidden||!hash(proof.value.trim());
  withdraw.hidden=withdraw.disabled=busy||!["PENDING","APPROVED"].includes(batch?.state);
 }
 async function call(step,pin,evidence){
  const {data}=await supabaseClient.auth.getSession(),token=data?.session?.access_token;
  if(!current()||!token)throw Error();
  const res=await fetch(SUPABASE_URL+"/functions/v1/beagu-2026-review-admin",{
   method:"POST",cache:"no-store",redirect:"error",headers:{"content-type":"application/json",
    authorization:"Bearer "+token,apikey:typeof SUPABASE_PUBLISHABLE_KEY==="string"?SUPABASE_PUBLISHABLE_KEY:""},
   body:JSON.stringify({action:"kr3x8_owner",step,...(pin?{digest:pin}:{}),...(evidence?{review:evidence}:{})})});
  if(!current()||!res.ok)throw Error();
  const r=await res.json();
  if(!current()||!["READY","PENDING","APPROVED","RETRACTED"].includes(r?.state)||
    !hash(r.digest)||(pin&&r.digest!==pin)||!Number.isSafeInteger(r.schools)||!Number.isSafeInteger(r.items)||
    (r.state!=="RETRACTED"&&(r.schools<1||r.schools>1188||r.items<r.schools||r.items>11*r.schools))||
    (r.state==="APPROVED"&&!Number.isFinite(Date.parse(r.visible_after))))throw Error();
  return r;
 }
 async function run(step){
  if(!current()||busy)return;
  const prior=batch,write=step!=="preview",key=step==="approve"?proof.value.trim():null;
  const expect={register:"PENDING",approve:"APPROVED",retract:"RETRACTED"}[step];
  if(write){
   if((step==="register"&&prior?.state!=="READY")||(step==="approve"&&(prior?.state!=="PENDING"||!hash(key)))||
      (step==="retract"&&!["PENDING","APPROVED"].includes(prior?.state)))return;
   const ask={register:"이 묶음을 비공개로 등록할까요?",approve:"이 검토 기록과 해당 학교·항목의 공개 범위, 소표본과 다른 자료의 결합 노출, 철회 여부를 확인했나요? 승인 후 24시간이 지나야 열람할 수 있습니다.",retract:"이 묶음의 등록 또는 공개 승인을 철회할까요?"};
   if(!window.confirm(prior.schools+"개교 · "+prior.items+"개 지표\n"+prior.digest+"\n"+ask[step]))return;
  }
  busy=true;batch=null;proof.value="";stamp.textContent="";status.textContent="처리 상태를 확인하고 있습니다.";sync();
  try{
   if(write){
    const receipt=await call(step,prior.digest,key);
    if(receipt.state!==expect)throw Error();
   }
   const next=await call("preview");
   if(write&&(next.digest!==prior.digest||next.state!==expect||next.items!==prior.items||next.schools!==prior.schools))throw Error();
   if(!current())return;
   const label={READY:"검토본 준비",PENDING:"비공개 등록 · 승인 대기",APPROVED:"승인 기록 확인",RETRACTED:"철회됨"}[next.state];
   status.textContent=label+" · "+next.schools+"개교 · "+next.items+"개 지표"+(next.state==="APPROVED"?" · 열람 가능 시각 "+new Date(next.visible_after).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" (한국 시간)":"");
   stamp.textContent="검토본 지문 "+next.digest;batch=next;
  }catch{
   if(current())status.textContent=write?"처리 결과를 확인하지 못했습니다. 다시 실행하기 전에 B안 상태를 확인하세요.":"B안 상태를 확인하지 못했습니다. 소유자 인증과 서버 연결을 확인하세요.";
  }finally{busy=false;if(current())sync();}
 }
 proof.oninput=sync;view.onclick=()=>run("preview");stage.onclick=()=>run("register");
 approve.onclick=()=>run("approve");withdraw.onclick=()=>run("retract");sync();return panel;
}
function mount(role){
 const target=handoff;handoff=null;
 owner=role==="owner";const g=++generation;root.hidden=!owner;root.replaceChildren();if(!owner)return;
 const publication=openCourtStatusPanel(g);root.append(publication.panel);void publication.refresh();
 root.append(domainReviewPanel(g),editedBurdenPanel(g));
 const link=el("input");link.type="url";link.placeholder="https://docs.google.com/spreadsheets/d/.../edit#gid=0";link.setAttribute("aria-label","2026 최종 스프레드시트 링크");
 const config=el("details"),cid=el("input");cid.type="text";cid.autocomplete="off";cid.setAttribute("aria-label","Google 웹 OAuth 클라이언트 ID");cid.placeholder="…apps.googleusercontent.com";
 let saved="";try{saved=localStorage.getItem(clientKey)||"";}catch{}
 cid.value=window.BEAGU_GOOGLE_SHEETS_CLIENT_ID||saved;config.open=!window.BeaguEditedSheet.validClientId(cid.value);
 config.append(el("summary","Google 읽기 연결 설정 (최초 1회)"),el("p","Sheets API가 활성화된 웹 OAuth 클라이언트 ID만 입력하세요. 비밀번호나 클라이언트 비밀키는 입력하지 않습니다."),cid);
 const status=el("p","Google 인증 준비 중…");status.setAttribute("role","status");
 const syncStatus=el("p","");syncStatus.setAttribute("role","status");
 const review=el("label"),reviewBox=el("input");reviewBox.type="checkbox";review.append(reviewBox,document.createTextNode(" 전국·지역 비교 통계 공개 검토 완료 (소표본 보류는 유지)"));
 const button=el("button","2026 편집본 등록 및 공개");button.type="button";button.className="secondary";button.disabled=true;
 const preview=el("button","편집본 집계 미리보기");preview.type="button";preview.className="secondary";preview.disabled=true;
 const totals=el("ul");totals.setAttribute("aria-label","편집본 응답 집계");totals.hidden=true;
 const manual=el("details");manual.className="ranking-card";manual.append(el("summary","비상 복구용 수동 편집본 등록"),el("p","미리보기는 두 등록 탭의 응답 수만 대조합니다. 등록 및 공개를 누르면 편집본 전체가 교체됩니다. 기존 공개중단 및 접근권한은 유지됩니다."),link,preview,totals,status,review,button,syncStatus,config);root.append(manual);
 if(target){
  link.value="https://docs.google.com/spreadsheets/d/"+target.id+"/edit";
  link.readOnly=true;
  manual.open=true;
  for(const id of ["adminManagementDetails","admin2026Box"]){
   const details=document.getElementById(id);if(details)details.open=true;
  }
  manual.prepend(el("p","공식 "+target.n.toLocaleString("ko-KR")+"건 편집본입니다. 등록 및 공개를 누르기 전까지는 공개되지 않습니다."));
  manual.scrollIntoView({block:"center"});
 }
 function verifyTarget(ref,matrix,metadata){
  if(!target)return;
  previewCounts(matrix,metadata);
  const meta=new Map(metadata);
  if(ref.id!==target.id||meta.get("official")!==target.n||meta.get("manifest_sha256")!==target.pin)
   throw Error("선택한 편집본의 경계 또는 등록정보가 달라 공개를 중단했습니다.");
 }
 function clearPreview(){totals.replaceChildren();totals.hidden=true;}
 function busy(value){button.disabled=preview.disabled=link.disabled=cid.disabled=reviewBox.disabled=value;}
 function invalidate(){if(!totals.hidden){clearPreview();status.textContent="편집본을 다시 확인하세요.";}}
 link.oninput=cid.oninput=invalidate;
 window.BeaguEditedSheet.prepare().then(()=>{if(owner&&g===generation){busy(false);status.textContent=target?"비공개 편집본 링크가 준비됐습니다.":"최종 편집본 링크를 입력하세요.";}}).catch(e=>{if(owner&&g===generation)status.textContent=e.message;});
 preview.onclick=async()=>{
  if(!owner||g!==generation||preview.disabled)return;
  busy(true);clearPreview();
  try{
   const ref=window.BeaguEditedSheet.source(link.value),client=cid.value.trim();
   if(!window.BeaguEditedSheet.validClientId(client)){config.open=true;throw Error("Google 웹 OAuth 클라이언트 ID를 설정하세요.");}
   status.textContent="등록검증과 등록정보의 응답 수를 대조합니다.";
   const token=await window.BeaguEditedSheet.authorize(client);
   if(!owner||g!==generation)return;
   const [matrix,metadata]=await window.BeaguEditedSheet.read(ref,token,false);
   if(!owner||g!==generation)return;
   verifyTarget(ref,matrix,metadata);
   const lines=previewCounts(matrix,metadata);
   totals.replaceChildren(...lines.map(line=>el("li",line)));totals.hidden=false;
   status.textContent="응답 합계만 확인했습니다. 등록·공개하지 않았습니다. 공개 시 원본을 다시 읽습니다.";
  }catch(e){if(owner&&g===generation)status.textContent=String(e.message||"집계 확인 실패");}
  finally{if(owner&&g===generation)busy(false);}
 };
 button.onclick=async()=>{
  if(!owner||g!==generation||button.disabled)return;
  busy(true);clearPreview();syncStatus.textContent="";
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
   verifyTarget(ref,matrix,metadata);
   if(matrix.length<2)throw Error("자료 행이 없습니다.");
   const {data}=await supabaseClient.auth.getSession();const token=data?.session?.access_token;if(!token||!owner||g!==generation)throw Error("관리자 인증 필요");
   const body=JSON.stringify({action:"edited_2026_publish_snapshot",matrix,metadata,...(includeComparisons?{national,regional,comparisonReview:"CONFIRM_REVIEWED_COMPARISONS"}:{})});
   if(new TextEncoder().encode(body).length>7900000)throw Error("공개 집계 파일이 너무 큽니다.");
   const r=await fetch(SUPABASE_URL+"/functions/v1/beagu-2026-review-admin",{method:"POST",cache:"no-store",headers:{"content-type":"application/json","authorization":"Bearer "+token,"apikey":typeof SUPABASE_PUBLISHABLE_KEY==="string"?SUPABASE_PUBLISHABLE_KEY:""},body});
   const result=await r.json().catch(()=>({}));if(!r.ok||result.ok!==true)throw Error("편집본 검사 또는 저장 실패: "+String(result.error||r.status));
   if(owner&&g===generation){const receipt=r8AdminReceipt(result);if(!receipt)throw Error("등록 응답 미확인 · 재등록 전 관리자 확인 필요");status.textContent=receipt.registration;syncStatus.textContent=receipt.sync;void publication.refresh();}
  }catch(e){if(owner&&g===generation)status.textContent=String(e.message||"반영 실패");}finally{if(owner&&g===generation)busy(false);}
 };
}
window.Beagu2026ReviewAdmin={mount,reset(){handoff=null;owner=false;generation++;root.hidden=true;root.replaceChildren();}};
})();
