/* One reusable participation-code control on every public page.
 * Server is authoritative: client-side levels never authorize protected data.
 * Lv0 uses its own storage key and never enters protected level-session consumers. */
(() => {
 'use strict';
 try { if(window.self !== window.top) return; } catch (_) { return; }
 const KEY='beagu-level-session-v1',MEMBER_KEY='beagu-member-login-session-v2';
 const ENDPOINT='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
 const survey='/go/survey/';
 const badge=document.getElementById('beaguLevelState');
 if(!badge||document.getElementById('beaguParticipationOverlay'))return;
 let cardSelected=false,cardRevision=0,dialogRevision=0;
 let requestedLevel=0,rebindRequested=false,busy=false,lastFocus=null,lastLevel=0,verifiedToken='',verifiedLevel=null,verifiedProvisional=null,verifiedAccount=0;
 let authRevision=0,clearingRejectedSession=false,verifiedKind='guest';
 const el=(tag,cls,text)=>{
  const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;
 };
 const modal=el('div','beagu-participation-overlay');
 modal.id='beaguParticipationOverlay';
 modal.hidden=true;
 modal.setAttribute('role','presentation');
 modal.innerHTML=`
 <section class="beagu-participation-dialog" role="dialog" aria-modal="true"
   aria-labelledby="beaguParticipationTitle">
  <button class="beagu-participation-close" type="button" data-beagu-close aria-label="닫기">×</button>
  <div class="beagu-participation-eyebrow">BAEGU INDEX · PARTICIPATION</div>
  <h2 id="beaguParticipationTitle">회원번호 입력</h2>
  <p id="beaguParticipationDescription" hidden></p>
  <div id="beaguParticipationDetail" class="beagu-participation-detail" hidden>
   <div class="beagu-participation-detail-row">
    <strong id="beaguParticipationTier"></strong>
    <button type="button" id="beaguParticipationLogout">인증 해제</button>
   </div>
   <a id="beaguParticipationChallengeLink" class="beagu-participation-challenge-link" href="challenge.html" hidden>챌린지 바로가기 →</a>
  </div>
  <form id="beaguParticipationForm" autocomplete="off">
   <label id="beaguParticipationCodeLabel" for="beaguParticipationCode">회원번호</label>
   <div class="beagu-participation-field">
    <input id="beaguParticipationCode" type="password" minlength="8" maxlength="120"
       placeholder="회원번호 입력 (적립코드도 여기서 등록)" autocomplete="off" autocapitalize="off"
       spellcheck="false" required>
    <button type="button" id="beaguParticipationToggle" aria-pressed="false">표시</button>
   </div>
   <button type="submit" id="beaguParticipationSubmit">로그인</button>
   <button type="button" id="beaguParticipationCardButton" aria-describedby="beaguParticipationCardHint"
    style="width:100%;min-height:44px;border:1px solid #c9d8f1;border-radius:12px;background:#f4f8ff;color:#28599f;font:inherit;font-size:14px;font-weight:700;cursor:pointer">회원증 업로드</button>
   <input id="beaguParticipationCardUpload" type="file" accept="image/png,.png" hidden style="display:none">
   <small id="beaguParticipationCardHint" style="font-size:12px;color:#526680;line-height:1.5;word-break:keep-all">저장한 회원증 PNG에서 이 기기로만 코드를 읽어요. 이미지는 전송되지 않아요.</small>
   <div id="beaguParticipationCreateRow" style="display:grid;gap:6px;margin-top:2px;padding-top:12px;border-top:1px solid #dbe5f3">
    <button type="button" id="beaguParticipationCreateLv0" style="width:100%;min-height:46px;border:1px solid #c9d8f1;border-radius:12px;background:#f4f8ff;color:#28599f;font:inherit;font-size:14px;font-weight:800;cursor:pointer">회원번호가 없나요? Lv.0 바로 만들기</button>
    <small id="beaguParticipationCreateLv0Hint" style="font-size:12px;color:#526680;line-height:1.5;word-break:keep-all">버튼 한 번으로 회원증(회원번호)이 만들어지고 바로 로그인돼요. 회원증이 있으면 Lv.0부터 학교 구독 같은 개인 기능을 쓸 수 있어요. 설문 1스테이지를 마치면 경험치 100 EXP와 배구공 100개(Lv.1)가 열려요.</small>
   </div>
   <div id="beaguLegacyRecoverRow" style="display:grid;gap:6px;margin-top:2px;padding-top:12px;border-top:1px solid #dbe5f3">
    <button type="button" id="beaguLegacyRecoverToggle" style="width:100%;min-height:44px;border:1px solid #dbe5f3;border-radius:12px;background:#fff;color:#17325c;font:inherit;font-size:14px;font-weight:700;cursor:pointer">🔗 예전 초대링크로 회원번호 찾기</button>
    <div id="beaguLegacyRecoverPanel" hidden style="gap:6px">
     <input id="beaguLegacyRef" type="password" maxlength="300" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="옛 초대링크 주소 또는 8자리 코드" aria-label="옛 초대링크 주소 또는 8자리 코드" style="width:100%;min-height:44px;padding:0 12px;border:1px solid #c9d8f1;border-radius:12px;font:inherit;font-size:14px;box-sizing:border-box">
     <button type="button" id="beaguLegacyRecoverSubmit" style="width:100%;min-height:44px;border:1px solid #28599f;border-radius:12px;background:#28599f;color:#fff;font:inherit;font-size:14px;font-weight:800;cursor:pointer">회원번호 되찾기</button>
     <small id="beaguLegacyRecoverHint" style="font-size:12px;color:#526680;line-height:1.5;word-break:keep-all">같은 기기에 남아 있는 예전 참여 기록과 그때 동료에게 보냈던 옛 초대링크가 모두 일치할 때만 기존 회원번호를 되찾을 수 있어요. 기기를 바꾸셨거나 브라우저 기록을 지우셨다면 예전 회원번호는 되찾을 수 없고, 설문에 참여한 학교와 대략적인 시기를 알려 주시면 새 회원번호를 발급해 드려요. (볼리에게 「회원번호 재발급」이라고 말해 보세요.)</small>
    </div>
   </div>
  </form>
  <p id="beaguParticipationMessage" role="status" aria-live="polite"></p>
  <button id="beaguParticipationRetry" type="button" hidden>인증 다시 확인</button>
  <nav class="beagu-participation-links" aria-label="참여 및 승급">
   <a id="beaguParticipationGetLv1" href="${survey}" target="_blank" rel="noopener noreferrer">Lv.1 회원번호 받기</a>
   <a id="beaguParticipationGetLv2" href="challenge.html">Lv.2 회원번호 받기</a>
   <a href="levels.html" class="beagu-level-guide-link">레벨별 안내 →</a>
  </nav>
 </section>`;
 document.body.append(modal);
 const heading=modal.querySelector('#beaguParticipationTitle');
 const description=modal.querySelector('#beaguParticipationDescription');
 const label=modal.querySelector('#beaguParticipationCodeLabel');
 const form=modal.querySelector('#beaguParticipationForm');
 const code=modal.querySelector('#beaguParticipationCode');
 const submit=modal.querySelector('#beaguParticipationSubmit');
 const cardInput=modal.querySelector('#beaguParticipationCardUpload');
 const cardButton=modal.querySelector('#beaguParticipationCardButton');
 // v2.02.28m: 회원번호가 없는 비회원도 이 창에서 Lv.0 회원번호를 바로 만들어 로그인한다.
 const createLv0=modal.querySelector('#beaguParticipationCreateLv0');
 const message=modal.querySelector('#beaguParticipationMessage');
 const retry=modal.querySelector('#beaguParticipationRetry');
 const detail=modal.querySelector('#beaguParticipationDetail');
 const tierText=modal.querySelector('#beaguParticipationTier');
 const toggle=modal.querySelector('#beaguParticipationToggle');
 const closeButton=modal.querySelector('[data-beagu-close]');
 const logout=modal.querySelector('#beaguParticipationLogout');
 const hosts=[...document.querySelectorAll('#lv1QuickAuth,#loginPanel,#compareLv1AuthPanel,#challengeAccessPanel')];
 const header=badge.closest('.beagu-level-state-container');
 const core=document.body.matches('.beagu-page-home,.beagu-page-search,.beagu-page-lv1,.beagu-page-compare,.beagu-page-playground,.beagu-page-challenge');
 // A single shared dialog owns participation-code entry. The header is an entry button only.
 const headerReady=!!(header&&document.querySelector('.beagu-unified-header'));
 if(headerReady){
  header.classList.add('beagu-header-auth');
  header.removeAttribute('aria-live');badge.setAttribute('aria-live','polite');
  if(core)document.body.classList.add('beagu-header-auth-only');
 }
 const gameForms=[...document.querySelectorAll('[data-game-lv1-form],#tierCodeForm')];
 const labelFor=n=>n>=2?'♛ Lv.2 · 챌린지 달성':n>=1?'✓ Lv.1 · 설문 참여 완료':'회원번호 입력';
 function stored(){try{return localStorage.getItem(KEY)||localStorage.getItem(MEMBER_KEY)||''}catch(_){return ''}}
 // v2.02.38p(로컬 배치 45차): 1일 1회 출석 체크 — 배구공 +5개(EXP 0, KST 하루 1회).
 //  · index.html·school-qa.html 처럼 beagu-level-state-v1.js 없이 이 스크립트만 있는 화면에서도
 //    서버 verify 뒤 출석을 한 번 호출한다(같은 날 재방문은 localStorage 로 생략 · 서버도 멱등).
 const ATTENDANCE_DAY_KEY='beagu-attendance-day-v1';
 let attendanceBusy=false;
 const attendanceKstDay=()=>new Date(Date.now()+9*3600*1000).toISOString().slice(0,10);
 function showAttendanceToast(count){
  try{
   const old=document.getElementById('beaguAttendanceToast');if(old)old.remove();
   if(!document.getElementById('beaguAttendanceToastStyle')){
    const st=document.createElement('style');st.id='beaguAttendanceToastStyle';
    st.textContent='@keyframes beaguAttendanceIn{from{opacity:0;transform:translate(-50%,10px)}to{opacity:1;transform:translate(-50%,0)}}@media(prefers-reduced-motion:reduce){#beaguAttendanceToast{animation:none!important}}';
    document.head.appendChild(st);
   }
   const el=document.createElement('div');
   el.id='beaguAttendanceToast';el.setAttribute('role','status');el.setAttribute('aria-live','polite');
   el.textContent='오늘 첫 출석! 🏐 배구공 +'+(Number(count)||5)+'개 받았어요';
   el.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483000;max-width:calc(100vw - 32px);box-sizing:border-box;padding:12px 18px;border-radius:999px;background:#17325c;color:#fff;font:700 14px/1.4 system-ui,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;box-shadow:0 10px 24px rgba(15,30,60,.28);text-align:center;word-break:keep-all;animation:beaguAttendanceIn .28s ease-out';
   document.body.appendChild(el);
   setTimeout(()=>{try{if(el.isConnected)el.remove();}catch(_){}},4200);
  }catch(_){}
 }
 async function claimDailyAttendance(token){
  if(attendanceBusy||!token)return;
  const today=attendanceKstDay();
  try{if(localStorage.getItem(ATTENDANCE_DAY_KEY)===today)return;}catch(_){}
  attendanceBusy=true;
  try{
   const res=await fetch(ENDPOINT,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':token},body:JSON.stringify({action:'daily_attendance'})});
   if(stored()!==token)return;
   if(!res.ok)return;
   const data=await res.json().catch(()=>({}));
   if(data&&data.ok===true){
    try{localStorage.setItem(ATTENDANCE_DAY_KEY,today);}catch(_){}
    if(data.awarded===true){
     showAttendanceToast(data.delta||data.points_per_day||5);
     window.dispatchEvent(new CustomEvent('beagu:attendance-awarded',{detail:data}));
    }
   }
  }catch(_){}
  finally{attendanceBusy=false;}
 }
 // v2.01.59: 비회원이 적립코드를 등록하면 서버가 이 설문/기기 토큰 해시로 회원(회원번호)을 자동 발급한다.
 const SURVEY_TOKEN_KEY='beagu_self_survey_token_v1';
 function ensureSurveyToken(){
  try{
   const saved=localStorage.getItem(SURVEY_TOKEN_KEY)||'';
   if(/^[a-f0-9]{64}$/.test(saved))return saved;
   const arr=new Uint8Array(32);crypto.getRandomValues(arr);
   const made=Array.from(arr,b=>b.toString(16).padStart(2,'0')).join('');
   localStorage.setItem(SURVEY_TOKEN_KEY,made);return made;
  }catch(_){return ''}
 }
 function paint(level){
  retry.hidden=true;
  lastLevel=level;
  const shared=verifiedKind==='shared'&&verifiedToken===stored()&&!!stored();
  const personal=verifiedKind==='personal'&&verifiedToken===stored()&&!!stored();
  const text=personal?'Lv.'+verifiedAccount+' 회원번호':shared?'Lv.'+level+' 적립코드':labelFor(level);
  const accountLevel=level===2&&verifiedAccount===3?3:level;
  // v2.02.04: 우측 상단 레벨 배지는 비회원 / Lv.0 / Lv.1 / Lv.2 만 표시한다(인증 kind·세션 로직은 그대로).
  const levelText=(level||personal)?'Lv.'+Math.max(accountLevel,verifiedAccount||0):'비회원';
  const canRebind=level===2&&((rebindRequested&&verifiedProvisional===true)||(requestedLevel===2&&verifiedProvisional!==false))&&accountLevel!==3&&verifiedToken===stored();
  badge.dataset.level=String(level);badge.textContent=levelText;
  badge.setAttribute('aria-label',level===1?'Lv.1 인증 완료 · Lv.2 회원번호 입력':level?'인증 정보 및 해제 · '+levelText:'회원번호 입력');
  badge.title=level===1?'Lv.2 회원번호 입력 또는 인증 해제':level?'인증 정보 확인 및 인증 해제':'회원번호 입력';
  if(shared||personal){
   badge.dataset.authKind=verifiedKind;
   badge.title=shared?levelText+' · 회원번호 발급·전환':levelText+' · 인증 정보 확인 및 해제';
   badge.setAttribute('aria-label',badge.title);
  }
  badge.classList.toggle('beagu-participation-earned',level>=2);
  for(const host of hosts)host.dataset.beaguParticipationLevel=String(level);
  for(const item of document.querySelectorAll('[data-beagu-participation-game-trigger]'))
   item.hidden=level>=1;
  detail.hidden=level<1&&!personal;
  modal.querySelector('#beaguParticipationChallengeLink').hidden=level<2;
  modal.querySelector('#beaguParticipationGetLv1').hidden=level>=1;
  modal.querySelector('#beaguParticipationGetLv2').hidden=level>=2;
  // 개인 회원·적립코드 세션이 이미 있으면 새 Lv.0 회원번호 만들기 버튼을 감춘다(비회원에게만 보인다).
  if(createLv0)createLv0.hidden=!(level===0&&!personal&&!shared);
  // Lv.1 must retain a code field so an earned Lv.2 code can upgrade in place.
  form.hidden=level>=2&&!canRebind;
  heading.textContent=level>=2?'회원번호 인증 정보':'회원번호 입력';
  description.hidden=level<2;
  description.textContent=canRebind?'개인 Lv.2 회원번호로 다시 인증해 주세요.':level>=2?'Lv.2 인증이 완료되었습니다.':'';
  modal.querySelector('[role="dialog"]').dataset.level=String(level);
  label.textContent='회원번호';
  code.placeholder='회원번호 입력 (적립코드도 여기서 등록)';
  submit.textContent='로그인';
  if(requestedLevel>0&&!form.hidden){
   heading.textContent='회원번호 입력';
   description.hidden=true;
   description.textContent='';
   label.textContent='회원번호';
   code.placeholder='회원번호 입력 (적립코드도 여기서 등록)';
   submit.textContent='로그인';
  }
  // One unified field accepts both the common code and a personal code.
  // A shared session can switch or be issued a personal Lv.1 code here;
  // a personal Lv.0 can be promoted by entering the common code.
  if((shared||(personal&&level===0))&&!requestedLevel&&!rebindRequested){
   form.hidden=false;
   heading.textContent='회원번호 입력';
   description.hidden=true;
   description.textContent='';
   label.textContent='회원번호';
   code.placeholder='회원번호 입력 (적립코드도 여기서 등록)';
   submit.textContent='로그인';
   modal.querySelector('#beaguParticipationGetLv1').hidden=shared?false:true;
  }
  if(personal&&level===1&&!requestedLevel&&!rebindRequested){
   description.hidden=false;
   description.textContent='이미 개인 Lv.1로 로그인돼 있어요. Lv.2로 승급한 회원번호가 있으면 입력해 주세요.';
  }
  if(level>=1||personal){
   tierText.textContent=text;
  }
 }
 function paintVerificationProblem(checking=false){
  heading.textContent='인증 상태 확인';
  description.hidden=true;description.textContent='';
  detail.hidden=false;tierText.textContent='저장된 인증 확인 필요';
  form.hidden=true;retry.hidden=checking;
  modal.querySelector('#beaguParticipationChallengeLink').hidden=true;
  modal.querySelector('#beaguParticipationGetLv1').hidden=true;
  modal.querySelector('#beaguParticipationGetLv2').hidden=true;
  if(createLv0)createLv0.hidden=true;
  message.textContent=checking?'인증 상태 확인 중…':'서버 연결이 원활하지 않습니다. 기존 인증을 유지한 채 다시 확인해 주세요.';
 }
 function resetCard(){
  ++cardRevision;cardSelected=false;
  if(cardInput)cardInput.value='';
 }
 function close(){
  ++dialogRevision;resetCard();
  rebindRequested=false;requestedLevel=0;
  modal.hidden=true;
  document.body.classList.remove('beagu-participation-open');
  message.textContent='';
  code.value='';code.type='password';toggle.textContent='표시';toggle.setAttribute('aria-pressed','false');
  lastFocus?.focus?.();
 }
 function open(event){
  ++dialogRevision;resetCard();code.value='';
  // Legacy personalOnly dispatchers open this same unified field.
  rebindRequested=event?.detail?.rebind===true;
  requestedLevel=[1,2].includes(event?.detail?.targetLevel)?event.detail.targetLevel:0;
  lastFocus=document.activeElement;
  const token=stored();
  const known=token&&verifiedToken===token&&([1,2].includes(verifiedLevel)||(verifiedLevel===0&&verifiedKind==='personal'));
  if(!token)paint(0);
  else if(known)paint(verifiedLevel);
  else paintVerificationProblem(true);
  modal.hidden=false;
  document.body.classList.add('beagu-participation-open');
  if(token){
   // Share a fresh check with the badge and protected-page recovery listeners.
   window.dispatchEvent(new Event('beagu:level-state-change'));
   void verifyCurrent();
   if(form.hidden)logout.focus();
   else code.focus();
  }else code.focus();
 }
 const button=(label,className,action=open)=>{
  const b=el('button',className,label);b.type='button';
  b.addEventListener('click',action);
  return b;
 };
 for(const host of hosts){
  host.classList.add('beagu-participation-host');
  const legacy=host.querySelector('form');
  if(legacy){
   legacy.classList.add('beagu-participation-legacy');
   legacy.setAttribute('aria-hidden','true');
   legacy.inert=true;
  }
  if(core&&headerReady)host.classList.add('beagu-retired-auth-card');
 }
 for(const legacy of gameForms){
  legacy.classList.add('beagu-participation-legacy');
  legacy.inert=true;
  const action=button('회원번호 입력','beagu-participation-game-trigger');
  action.dataset.beaguParticipationGameTrigger='';
  legacy.before(action);
 }
 async function request(action,payload={},token='',timeoutMs=12000){
  const controller=new AbortController();
  let timer;
  const deadline=new Promise((_,reject)=>{
   timer=setTimeout(()=>{reject(Error('AUTH_TIMEOUT'));controller.abort();},timeoutMs);
  });
  const operation=(async()=>{
   const res=action==='verify'&&token&&Object.keys(payload).length===0&&typeof window.BeaguVerifyLevelSession==='function'
      ?await window.BeaguVerifyLevelSession(token):await fetch(ENDPOINT,{
    method:'POST',cache:'no-store',signal:controller.signal,keepalive:action==='logout',
    headers:{'Content-Type':'application/json',...(token?{'X-Beagu-Session':token}:{}),...(action==='login'?(()=>{const t=ensureSurveyToken();return /^[a-f0-9]{64}$/.test(t)?{'X-Beagu-Survey-Token':t}:{};})():{})},
    body:JSON.stringify({action,...payload})
   });
   const data=await res.json().catch(()=>({}));
   if(!res.ok){
    const e=new Error(data.error||'AUTH_FAILED');e.status=res.status;throw e;
   }
   return data;
  })();
  try{return await Promise.race([operation,deadline]);}
  finally{clearTimeout(timer);}
 }
 async function verifyCurrent(){
  const token=stored();
  const revision=authRevision;
  if(!token)return 'missing';
  try{
   const result=await request('verify',{},token);
   if(stored()!==token||revision!==authRevision)return 'changed';
   const level=result?.level;
   if(!Number.isInteger(level)||level<0||level>2||(level===0&&(result.authKind!=='personal'||!/^[-a-f0-9]{36}$/i.test(result.memberId||''))))throw Error('INVALID_LEVEL');
   verifiedKind=result.authKind||'legacy';verifiedToken=token;verifiedLevel=level;verifiedProvisional=typeof result.provisional==='boolean'?result.provisional:null;verifiedAccount=result.accountLevel===3?3:verifiedLevel;
   if(verifiedKind==='personal'&&/^[-a-f0-9]{36}$/i.test(String(result.memberId||'')))void claimDailyAttendance(token);
   // The level-state module also rechecks on every route/focus.
   if(!modal.hidden){message.textContent='';paint(level);}
   return 'verified';
  }catch(e){
   // A late error belongs only to the session that was checked.
   if(stored()!==token||revision!==authRevision){
    // The shared badge may already have removed this same rejected session.
    // An explicit logout or another tab's identity change still cancels the attempt.
    if((e.status===401||e.status===403)&&!stored()&&verifiedLevel===0&&revision===authRevision)return 'invalid';
    return 'changed';
   }
   if(e.status===401||e.status===403){
    try{localStorage.removeItem(KEY);localStorage.removeItem(MEMBER_KEY);sessionStorage.removeItem('beagu-login-code-mask-v1')}catch(_){}
    verifiedKind='guest';verifiedToken='';verifiedLevel=0;verifiedProvisional=null;verifiedAccount=0;
    clearingRejectedSession=true;
    try{window.dispatchEvent(new Event('beagu:level-state-change'));}
    finally{clearingRejectedSession=false;}
    if(!modal.hidden){
     paint(0);
     message.textContent=e.status===403?'열람 권한이 확인되지 않습니다. 회원번호를 다시 입력해 주세요.':
      '인증이 만료되었거나 해제되었습니다. 회원번호를 다시 입력해 주세요.';
    }
    return stored()?'changed':'invalid';
   }
   verifiedToken='';verifiedLevel=null;verifiedProvisional=null;verifiedAccount=0;lastLevel=0;
   if(!modal.hidden)paintVerificationProblem();
   return 'unavailable';
  }
 }
 retry.addEventListener('click',async()=>{
  if(busy||retry.disabled)return;
  retry.disabled=true;message.textContent='인증 상태 확인 중…';
  // Badge and page recovery share this concurrent verification, not a cached grant.
  window.dispatchEvent(new Event('beagu:level-state-change'));
  try{await verifyCurrent();}finally{retry.disabled=false;}
 });
 // Lock surfaces anywhere on the page open this same dialog at the tier
 // they name. Interactive ancestors keep their own behavior (tier buttons,
 // AI unlock, MBTI chip already dispatch beagu:participation-open).
 document.addEventListener('click',event=>{
  const target=event.target?.closest?.('[data-beagu-lock-level],.d50-locked,.tier-locked,.compare-price-callout,.report-reference-value');
  if(!target||modal.contains(target))return;
  if(target.closest('a,button,summary,select,label,[role="button"]')&&!target.hasAttribute('data-beagu-lock-level'))return;
  const named=Number(target.dataset?.beaguLockLevel);
  const level=[1,2].includes(named)?named:/Lv\.2/.test(target.textContent||'')?2:1;
  if(target.classList?.contains('report-reference-value')&&!/🔒/.test(target.textContent||''))return;
  open({detail:{targetLevel:level}});
 });
 badge.setAttribute('role','button');
 badge.addEventListener('click',e=>{e.preventDefault();open()});
 badge.addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();open()}});
 modal.addEventListener('click',e=>{if(e.target===modal)close()});
 closeButton.addEventListener('click',close);
 document.addEventListener('keydown',e=>{
  if(modal.hidden)return;
  if(e.key==='Escape'){e.preventDefault();close()}
  if(e.key==='Tab'){
   const focusable=[...modal.querySelectorAll('button:not([disabled]):not([hidden]),input:not([disabled]):not([hidden]),a[href]')]
    .filter(x=>x.getClientRects().length);
   if(!focusable.length)return;
   const first=focusable[0],last=focusable[focusable.length-1];
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  }
 });
 toggle.addEventListener('click',()=>{
  const visible=code.type==='password';
  code.type=visible?'text':'password';
  toggle.textContent=visible?'숨기기':'표시';
  toggle.setAttribute('aria-pressed',String(visible));
 });
 // The server's firstLevelUp grant is consumed once per personal Lv.2 identity.
 // This dialog never creates or changes authorization and is not shown on ordinary visits.
 function showLevel2Welcome(){
  if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return Promise.resolve();
  const dialog=el('dialog','beagu-level2-welcome');
  dialog.setAttribute('aria-labelledby','beaguLevel2WelcomeTitle');
  dialog.innerHTML=`
   <style>
    .beagu-level2-welcome{box-sizing:border-box;width:min(430px,calc(100% - 32px));max-height:90dvh;border:1px solid #d5e0f0;border-radius:20px;padding:0;background:white;color:#17304e;box-shadow:0 24px 64px #0c23445c;overflow:auto;font-family:inherit}
    .beagu-level2-welcome::backdrop{background:#132745a6}
    .beagu-level2-welcome [hidden]{display:none!important}
    .beagu-level2-welcome .bl2-celebration{position:relative;overflow:hidden;min-height:230px;display:grid;place-content:center;text-align:center;background:radial-gradient(ellipse at center,#695126 0%,#20375b 47%,#142747 80%);color:#fff;padding:20px}
    .beagu-level2-welcome .bl2-glow{position:absolute;top:50%;left:50%;width:110px;height:110px;margin:-55px;border:2px solid #ffd978;border-radius:50%;animation:bl2-ring 1.1s .3s both;pointer-events:none}
    .beagu-level2-welcome .bl2-star{position:absolute;top:50%;left:50%;width:7px;height:7px;background:#ffe28b;border-radius:2px;animation:bl2-spark 1.15s .3s both;pointer-events:none}
    .beagu-level2-welcome .bl2-celebration strong{font-size:30px;line-height:1.2;color:#ffe49a;z-index:1;text-shadow:0 2px 8px #4f330d}
    .beagu-level2-welcome .bl2-celebration p{font-size:15px;color:white;z-index:1;margin:10px 0}
    .beagu-level2-welcome .bl2-lock{font-size:30px;z-index:1;animation:bl2-lock .8s both}
    .beagu-level2-welcome .bl2-guide{padding:20px}
    .beagu-level2-welcome h2{font-size:21px;line-height:1.4;margin:0 0 7px;color:#17304e;letter-spacing:-.03em}
    .beagu-level2-welcome .bl2-guide>p{font-size:13px;line-height:1.55;color:#586d85;margin:0 0 14px}
    .beagu-level2-welcome ul{list-style:none;margin:0 0 16px;padding:0;display:grid;gap:7px}
    .beagu-level2-welcome li{display:grid;gap:3px;padding:9px 11px;border-radius:9px;background:#f4f7fc;font-size:14px;line-height:1.4;word-break:keep-all}
    .beagu-level2-welcome li span{color:#53677e;font-size:12px}
    .beagu-level2-welcome .bl2-continue{display:block;width:100%;min-height:46px;border:0;border-radius:10px;background:#285ed0;color:white;font-size:14px;font-weight:800;cursor:pointer}
    .beagu-level2-welcome .bl2-continue:focus-visible,.beagu-level2-welcome .bl2-skip:focus-visible{outline:3px solid #91b7ff;outline-offset:2px}
    .beagu-level2-welcome .bl2-skip{position:absolute;right:8px;top:8px;z-index:2;min-height:32px;padding:4px 10px;border:1px solid #a8b5c9;border-radius:8px;background:#20375b;color:white;font-size:12px;cursor:pointer}
    @keyframes bl2-ring{0%{opacity:0;transform:scale(.3)}20%{opacity:.9}100%{opacity:0;transform:scale(2.3)}}
    @keyframes bl2-spark{0%{opacity:0;transform:scale(.5)}20%{opacity:1}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(90deg) scale(.2)}}
    @keyframes bl2-lock{0%{transform:scale(.8)}45%{transform:scale(1.3)}100%{transform:scale(1)}}
    @media(prefers-reduced-motion:reduce){.beagu-level2-welcome *{animation:none!important}}
   </style>
   <section class="bl2-celebration" aria-label="Lv.2 레벨업 축하">
    <button type="button" class="bl2-skip">건너뛰기</button>
    <span class="bl2-glow" aria-hidden="true"></span><span class="bl2-lock" aria-hidden="true">🔒</span>
    <strong>LEVEL UP!</strong><p>Lv.2 달성! 새로운 열람 권한이 열렸습니다.</p>
   </section>
   <section class="bl2-guide" hidden>
    <h2 id="beaguLevel2WelcomeTitle" tabindex="-1">Lv.2 달성을 축하합니다!</h2>
    <p>동료 선생님과 함께 만들어 주신 변화입니다. 이제 다음 기능을 이용할 수 있어요.</p>
    <ul>
     <li><strong>2026년 배구지수 상세조회</strong><span>최신 교직문화 조사에서 공개된 학교별 상세 결과를 확인하세요.</span></li>
     <li><strong>4개년 배구지수 그래프</strong><span>2023~2026년 조사 기록으로 학교의 변화를 살펴보세요.</span></li>
     <li><strong>학교 주변 공동주택 공시가격</strong><span>행정동 공동주택 평균 공시가격을 확인하고 지역찾기에서 정렬할 수 있어요.</span></li>
     <li><strong>Lv.2 학교정보로 AI 분석</strong><span>Lv.2 학교정보를 복사하고, 공개된 학교 MBTI와 함께 평소 사용하는 AI에서 분석하세요.</span></li>
     <li><strong>학교에 좋아요 누르기</strong><span>마음에 드는 학교에 학교당 한 번 좋아요를 남길 수 있어요.</span></li>
    </ul>
    <button type="button" class="bl2-continue">배구지수 이용 시작하기</button>
   </section>`;
  const celebration=dialog.querySelector('.bl2-celebration'),guide=dialog.querySelector('.bl2-guide'),lock=dialog.querySelector('.bl2-lock');
  const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;
  let revealTimer=0,lockTimer=0,shown=false;
  const reveal=()=>{
   if(shown)return;shown=true;clearTimeout(revealTimer);clearTimeout(lockTimer);
   celebration.hidden=true;guide.hidden=false;dialog.querySelector('h2').focus();
  };
  if(!reduce)for(let i=0;i<12;i++){const p=el('i','bl2-star'),angle=i*Math.PI/6,d=65+(i%3)*15;p.setAttribute('aria-hidden','true');p.style.setProperty('--x',Math.round(Math.cos(angle)*d)+'px');p.style.setProperty('--y',Math.round(Math.sin(angle)*d)+'px');celebration.append(p);}
  return new Promise(resolve=>{
   dialog.addEventListener('close',()=>{clearTimeout(revealTimer);clearTimeout(lockTimer);dialog.remove();resolve();},{once:true});
   dialog.querySelector('.bl2-skip').addEventListener('click',reveal);
   dialog.querySelector('.bl2-continue').addEventListener('click',()=>dialog.close());
   dialog.addEventListener('cancel',event=>{if(!shown){event.preventDefault();reveal();}});
   document.body.append(dialog);
   try{dialog.showModal();}catch(_){dialog.remove();resolve();return;}
   if(reduce)reveal();else{lockTimer=setTimeout(()=>{lock.textContent='🔓';},350);revealTimer=setTimeout(reveal,2000);}
  });
 }

 // Common-code entry issues (guest) or promotes (Lv.0) a personal Lv.1 code
 // on the server. This dialog only displays the code the server returned;
 // it never invents one, and the value is cleared when the dialog closes.
 function showLevel1Issued(issuedCode,promoted){
  if(typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return Promise.resolve();
  const dialog=el('dialog','beagu-level1-issued');
  dialog.setAttribute('aria-labelledby','beaguLevel1IssuedTitle');
  dialog.innerHTML=`
   <style>
    .beagu-level1-issued{box-sizing:border-box;width:min(430px,calc(100% - 32px));max-height:90dvh;border:1px solid #d5e0f0;border-radius:20px;padding:0;background:white;color:#17304e;box-shadow:0 24px 64px #0c23445c;overflow:auto;font-family:inherit}
    .beagu-level1-issued::backdrop{background:#132745a6}
    .beagu-level1-issued [hidden]{display:none!important}
    .beagu-level1-issued .bl1-celebration{position:relative;overflow:hidden;min-height:230px;display:grid;place-content:center;text-align:center;background:radial-gradient(ellipse at center,#695126 0%,#20375b 47%,#142747 80%);color:#fff;padding:20px}
    .beagu-level1-issued .bl1-glow{position:absolute;top:50%;left:50%;width:110px;height:110px;margin:-55px;border:2px solid #ffd978;border-radius:50%;animation:bl1-ring 1.1s .3s both;pointer-events:none}
    .beagu-level1-issued .bl1-star{position:absolute;top:50%;left:50%;width:7px;height:7px;background:#ffe28b;border-radius:2px;animation:bl1-spark 1.15s .3s both;pointer-events:none}
    .beagu-level1-issued .bl1-celebration strong{font-size:30px;line-height:1.2;color:#ffe49a;z-index:1;text-shadow:0 2px 8px #4f330d}
    .beagu-level1-issued .bl1-celebration p{font-size:15px;color:white;z-index:1;margin:10px 0}
    .beagu-level1-issued .bl1-lock{font-size:30px;z-index:1;animation:bl1-lock .8s both}
    .beagu-level1-issued .bl1-guide{padding:22px 20px 20px}
    .beagu-level1-issued .bl1-eyebrow{font-size:11px;font-weight:800;letter-spacing:.14em;color:#8a6d1f;margin:0 0 6px}
    .beagu-level1-issued h2{font-size:21px;line-height:1.4;margin:0 0 7px;color:#17304e;letter-spacing:-.03em}
    .beagu-level1-issued .bl1-guide>p{font-size:13.5px;line-height:1.6;color:#586d85;margin:0 0 16px;word-break:keep-all}
    .beagu-level1-issued .bl1-codebox{display:flex;align-items:center;gap:10px;padding:14px 14px 14px 18px;border:1.5px dashed #c9a94e;border-radius:14px;background:#fffaf0}
    .beagu-level1-issued .bl1-codebox code{flex:1;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:20px;font-weight:700;letter-spacing:.12em;color:#17304e;word-break:break-all}
    .beagu-level1-issued .bl1-copy{min-height:42px;padding:0 16px;border:0;border-radius:10px;background:#204b83;color:white;font:inherit;font-size:13.5px;font-weight:800;cursor:pointer;white-space:nowrap}
    .beagu-level1-issued .bl1-copied{font-size:12.5px;color:#1c7a3d;min-height:18px;margin:8px 2px 0}
    .beagu-level1-issued .bl1-note{display:grid;gap:3px;padding:11px 13px;border-radius:10px;background:#f4f7fc;font-size:13.5px;line-height:1.55;word-break:keep-all;margin:6px 0 16px}
    .beagu-level1-issued .bl1-note span{color:#53677e;font-size:12.5px}
    .beagu-level1-issued .bl1-close{display:block;width:100%;min-height:48px;border:0;border-radius:11px;background:#285ed0;color:white;font-size:14.5px;font-weight:800;cursor:pointer}
    .beagu-level1-issued .bl1-close:focus-visible,.beagu-level1-issued .bl1-copy:focus-visible,.beagu-level1-issued .bl1-skip:focus-visible{outline:3px solid #91b7ff;outline-offset:2px}
    .beagu-level1-issued .bl1-skip{position:absolute;right:8px;top:8px;z-index:2;min-height:32px;padding:4px 10px;border:1px solid #a8b5c9;border-radius:8px;background:#20375b;color:white;font-size:12px;cursor:pointer}
    @keyframes bl1-ring{0%{opacity:0;transform:scale(.3)}20%{opacity:.9}100%{opacity:0;transform:scale(2.3)}}
    @keyframes bl1-spark{0%{opacity:0;transform:scale(.5)}20%{opacity:1}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(90deg) scale(.2)}}
    @keyframes bl1-lock{0%{transform:scale(.8)}45%{transform:scale(1.3)}100%{transform:scale(1)}}
    @media(prefers-reduced-motion:reduce){.beagu-level1-issued *{animation:none!important}}
   </style>
   <section class="bl1-celebration" aria-label="Lv.1 레벨업 축하">
    <button type="button" class="bl1-skip">건너뛰기</button>
    <span class="bl1-glow" aria-hidden="true"></span><span class="bl1-lock" aria-hidden="true">🔒</span>
    <strong>LEVEL UP!</strong><p></p>
   </section>
   <section class="bl1-guide" hidden>
    <p class="bl1-eyebrow">BAEGU INDEX · LV.1</p>
    <h2 id="beaguLevel1IssuedTitle" tabindex="-1"></h2>
    <p class="bl1-intro"></p>
    <div class="bl1-codebox"><code aria-label="발급된 Lv.1 회원번호"></code>
     <button type="button" class="bl1-copy">코드 복사</button></div>
    <p class="bl1-copied" role="status" aria-live="polite"></p>
    <div class="bl1-note"><strong>앞으로는 이 회원번호로 로그인해 주세요.</strong>
     <span>적립코드는 모두가 함께 쓰는 코드라 내 기록이 남지 않아요. 회원번호로 들어오면 구독·대화 저장 같은 개인 기능이 열리고, 다음에 또 발급받을 필요도 없어요. 코드는 개인적으로 보관해 주세요.</span></div>
    <button type="button" class="bl1-close">회원번호로 시작하기</button>
   </section>`;
  dialog.querySelector('.bl1-celebration p').textContent=promoted?'Lv.0에서 Lv.1로 승급했어요.':'Lv.1 회원번호가 발급됐어요.';
  dialog.querySelector('h2').textContent=promoted?'Lv.0에서 Lv.1로 승급했어요':'Lv.1 회원번호가 발급됐어요';
  dialog.querySelector('.bl1-intro').textContent=promoted
   ?'쓰시던 회원번호가 그대로 Lv.1 회원번호가 됐어요. 코드는 바뀌지 않았어요.'
   :'적립코드로 들어오신 김에, 선생님만의 회원번호를 만들어 드렸어요.';
  const codeEl=dialog.querySelector('.bl1-codebox code');
  codeEl.textContent=issuedCode;
  const celebration=dialog.querySelector('.bl1-celebration'),guide=dialog.querySelector('.bl1-guide'),lock=dialog.querySelector('.bl1-lock');
  const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;
  let revealTimer=0,lockTimer=0,shown=false;
  const reveal=()=>{
   if(shown)return;shown=true;clearTimeout(revealTimer);clearTimeout(lockTimer);
   celebration.hidden=true;guide.hidden=false;dialog.querySelector('h2').focus();
  };
  if(!reduce)for(let i=0;i<12;i++){const star=el('i','bl1-star'),angle=i*Math.PI/6,d=65+(i%3)*15;star.setAttribute('aria-hidden','true');star.style.setProperty('--x',Math.round(Math.cos(angle)*d)+'px');star.style.setProperty('--y',Math.round(Math.sin(angle)*d)+'px');celebration.append(star);}
  dialog.querySelector('.bl1-copy').addEventListener('click',async()=>{
   const note=dialog.querySelector('.bl1-copied');
   try{await navigator.clipboard.writeText(issuedCode);note.textContent='회원번호를 복사했어요. 개인적으로 보관해 주세요.';}
   catch(_){
    const range=document.createRange?.();const selection=window.getSelection?.();
    if(range&&selection){range.selectNodeContents(codeEl);selection.removeAllRanges();selection.addRange(range);}
    note.textContent='코드를 선택했어요. 직접 복사해 주세요.';
   }
  });
  return new Promise(resolve=>{
   dialog.addEventListener('close',()=>{clearTimeout(revealTimer);clearTimeout(lockTimer);codeEl.textContent='';dialog.remove();resolve();},{once:true});
   dialog.querySelector('.bl1-skip').addEventListener('click',reveal);
   dialog.querySelector('.bl1-close').addEventListener('click',()=>dialog.close());
   dialog.addEventListener('cancel',event=>{if(!shown){event.preventDefault();reveal();}});
   document.body.append(dialog);
   try{dialog.showModal();}catch(_){codeEl.textContent='';dialog.remove();resolve();return;}
   if(reduce)reveal();else{lockTimer=setTimeout(()=>{lock.textContent='🔓';},350);revealTimer=setTimeout(reveal,2000);}
  });
 }
 // Ask the member server to issue (guest) or promote (Lv.0) using the
 // just-verified shared Lv.1 session as proof of the common code, plus a
 // device member credential. A fresh credential is stored first, exactly
 // like Lv.0 creation, so a retry returns the same member instead of
 // minting another one. No code value is stored or logged here.
 async function issueLevel1(sharedToken,memberProof){
  const get=name=>{try{return localStorage.getItem(name)||''}catch(_){return ''}};
  let proof=memberProof||get('beagu-member-card-credential-v1');
  const freshProof=()=>{
   const value=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
   try{localStorage.setItem('beagu-member-card-credential-v1',value);}catch(_){throw Error('STORAGE_UNAVAILABLE');}
   if(get('beagu-member-card-credential-v1')!==value)throw Error('STORAGE_UNAVAILABLE');
   return value;
  };
  if(!/^[a-f0-9]{64}$/.test(proof))proof=freshProof();
  for(let attempt=0;attempt<2;attempt++){
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),12000);
   let res,data;
   try{
    res=await fetch('https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-member-v1',{
     method:'POST',cache:'no-store',credentials:'omit',signal:controller.signal,
     headers:{'Content-Type':'application/json','X-Beagu-Session':sharedToken,'X-Beagu-Member':proof},
     body:JSON.stringify({action:'issue_lv1'})
    });
    data=await res.json().catch(()=>null);
   }finally{clearTimeout(timer);}
   if(res.ok&&data?.available===true&&data.level===1&&
      /^[A-HJ-NP-Z2-9]{10}$/.test(data.code||'')&&
      typeof data.token==='string'&&/^[a-f0-9]{64}$/.test(data.token)&&
      /^[0-9a-f-]{36}$/i.test(data.memberId||'')){
    const checked=await request('verify',{},data.token);
    if(checked?.authKind==='personal'&&checked.level===1&&
       /^[0-9a-f-]{36}$/i.test(checked.memberId||''))
     return {token:data.token,checked,code:data.code,promoted:data.promoted===true};
    try{await request('logout',{},data.token)}catch(_){}
    return null;
   }
   // A revoked/expired device credential cannot be promoted; the common
   // code the user just entered authorizes a fresh member instead.
   if(data?.error==='MEMBER_AUTH_EXPIRED'&&!memberProof&&attempt===0){proof=freshProof();continue;}
   return null;
  }
  return null;
 }
 // Read only the printed code on the original PNG made by challenge.js/memberPng.
 // No image, file name, recognized code or recognition result is persisted here.
 // The user submits separately. Only the verified server response grants access.
 async function readMemberCard(file){
  const invalid=()=>{throw Error('INVALID_CARD')};
  if(!file||file.size<24||file.size>8*1024*1024)invalid();
  const header=new DataView(await file.slice(0,24).arrayBuffer());
  const height=header.getUint32(20);
  // v2.01.59: challenge.html 카드(280+38n+42k)와 member-card.html 카드(300+40n+42k+34)를 모두 읽는다.
  // v2.02.28o: member-card.html 카드가 보유 배구공·경험치 안내 두 줄로 높아졌다(340+40n+42k+34).
  // 코드 줄 위치·글자 크기는 그대로이고 높이만 다르며, 300+2줄과 340+1줄처럼 높이가 겹치는 배치가 있어
  // 가능한 줄 수 후보를 차례로 시도해 읽히는 하나를 쓴다.
  const candidates=[];
  const add=(lines,glyphPx)=>{if(lines&&!candidates.some(c=>c.lines===lines&&c.glyphPx===glyphPx))candidates.push({lines,glyphPx});};
  add([1,2].find(n=>height>=560+76*n&&(height-560-76*n)%84===0),28);
  for(const n of [1,2])add(height>=748+80*n&&(height-748-80*n)%84===0?n:0,30);
  for(const n of [1,2])add(height>=668+80*n&&(height-668-80*n)%84===0?n:0,30);
  if(header.getUint32(0)!==0x89504e47||header.getUint32(4)!==0x0d0a1a0a||
     header.getUint32(8)!==13||header.getUint32(12)!==0x49484452||
     header.getUint32(16)!==1200||height>2400||!candidates.length)invalid();
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-';
  const cardCode=/^(?:[A-HJ-NP-Z2-9]{10}|BG26-[A-HJ-NP-Z2-9]{6}-[A-HJ-NP-Z2-9]{6}|BG26-(?:[A-F0-9]{4}-){4}[A-F0-9]{4}|M0-[A-F0-9]{32})$/;
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const image=await createImageBitmap(file);
  try{
   if(image.width!==1200||image.height!==height)invalid();
   for(const {lines,glyphPx} of candidates){
    try{
     // The card prints at 2× scale in white on a dark background. Ignore medals,
     // level, badge text and the public certificate. Compare the glyphs locally.
     canvas.width=1024;canvas.height=76*lines;
     ctx.setTransform(1,0,0,1,0,0);
     ctx.drawImage(image,-80,-380);
     const ink=()=>{
      const {data,width,height}=ctx.getImageData(0,0,canvas.width,canvas.height);
      const mask=new Uint8Array(width*height);
      for(let i=0,k=0;i<data.length;i+=4,k++)
       mask[k]=data[i]>168&&data[i+1]>168&&data[i+2]>168&&data[i+3]>144?1:0;
      return {mask,width};
     };
     const pixels=ink();
     canvas.width=64*alphabet.length;canvas.height=68;
     ctx.setTransform(1,0,0,1,0,0);
     ctx.scale(2,2);ctx.font='700 '+glyphPx+'px monospace';ctx.fillStyle='#fff';
     const step=ctx.measureText('A').width*2;
     if(step<26||step>42)throw Error('INVALID_CARD');
     for(let i=0;i<alphabet.length;i++)ctx.fillText(alphabet[i],i*32,28);
     const sample=ink();
     const glyph=({mask,width},left,right,top)=>{
      left++;right--;
      let x0=right,x1=left,y0=68,y1=0;
      for(let y=0;y<68;y++)for(let x=left;x<right;x++){
       if(!mask[(top+y)*width+x])continue;
       x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      }
      const w=x1-x0+1,h=y1-y0+1;
      if(w<4||h<3)throw Error('INVALID_CARD');
      const shape=new Uint8Array(18*26);
      for(let y=0;y<26;y++)for(let x=0;x<18;x++)
       shape[y*18+x]=mask[(top+y0+Math.floor((y+.5)*h/26))*width+x0+Math.floor((x+.5)*w/18)];
      return {shape,w,h};
     };
     const templates=Array.from(alphabet,(_,i)=>glyph(sample,i*64,i*64+Math.round(step),0));
     const recognize=letter=>{
      let best=Infinity,second=Infinity,found='';
      templates.forEach((template,i)=>{
       let score=4*(Math.abs(letter.w-template.w)+Math.abs(letter.h-template.h));
       for(let k=0;k<letter.shape.length;k++)score+=letter.shape[k]^template.shape[k];
       if(score<best){second=best;best=score;found=alphabet[i];}
       else if(score<second)second=score;
      });
      if(best>112||second-best<9)throw Error('INVALID_CARD');
      return found;
     };
     let result='';
     for(let line=0;line<lines;line++){
      const top=line*76;
      let end=0;
      for(let y=top;y<top+68;y++)for(let x=end;x<pixels.width;x++)if(pixels.mask[y*pixels.width+x])end=x+1;
      const count=lines===1?(end<14*step?10:18):line===0?24:end<8*step?5:11;
      if(Math.abs(end-count*step)>step*.7)throw Error('INVALID_CARD');
      for(let i=0;i<count;i++)
       result+=recognize(glyph(pixels,Math.round(i*step),Math.round((i+1)*step),top));
     }
     if(!cardCode.test(result))throw Error('INVALID_CARD');
     return result;
    }catch(_){/* 이 배치가 아니면 다음 줄 수 후보를 시도한다 */}
   }
   invalid();
  }finally{image.close?.();}
 }
 code.addEventListener('input',resetCard);
 cardButton?.addEventListener('click',()=>{if(!busy)cardInput?.click();});
 cardInput?.addEventListener('change',async()=>{
  const file=cardInput.files?.[0];
  resetCard();
  if(!file||busy||modal.hidden||form.hidden)return;
  const revision=cardRevision,token=stored(),auth=authRevision;
  const current=()=>revision===cardRevision&&token===stored()&&auth===authRevision&&!busy&&!modal.hidden&&!form.hidden;
  code.value='';code.type='password';toggle.textContent='표시';toggle.setAttribute('aria-pressed','false');
  message.textContent='이 기기에서 회원증을 읽고 있어요.';
  try{
   const value=await readMemberCard(file);
   if(!current())return;
   cardSelected=true;code.value=value;
   message.textContent='회원증을 읽었어요. 본인 코드가 맞는지 확인한 뒤 인증해 주세요.';
   submit.focus();
  }catch(_){
   if(!current())return;
   message.textContent='회원증을 읽지 못했어요. 회원번호가 표시된 원본 PNG를 선택하거나 직접 입력해 주세요.';
   code.focus();
  }
 });
 // A personal code itself is never stored on the device. What the device
 // may hold is (a) the registered referral proof (visitor + device secret)
 // that the challenge identity endpoint already accepts to show the member
 // card code, or (b) the Lv.0 member-card credential. Reuse both, in that
 // order, and never persist or log any code value.
 async function resolveDevicePersonal(sharedToken){
  const get=name=>{try{return localStorage.getItem(name)||''}catch(_){return ''}};
  const visitor=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(window.beaguVisitor||'')?window.beaguVisitor:get('beagu-visitor-v1');
  const device=get('beagu-referral-device-secret-v1');
  if(/^[0-9a-f-]{36}$/i.test(visitor)&&/^[a-f0-9]{64}$/.test(device)&&/^[a-f0-9]{64}$/.test(sharedToken)){
   try{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),8000);
    let data=null;
    try{
     const res=await fetch('https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-challenge-identity',{
      method:'POST',cache:'no-store',signal:controller.signal,
      headers:{'Content-Type':'application/json','X-Beagu-Session':sharedToken},
      body:JSON.stringify({action:'issue',visitor,deviceSecret:device})
     });
     if(res.ok)data=await res.json().catch(()=>null);
    }finally{clearTimeout(timer);}
    const personalCode=typeof data?.identityCode==='string'?data.identityCode:'';
    if(/^(?:BG26-(?:[A-F0-9]{4}-){4}[A-F0-9]{4}|BG26-[A-HJ-NP-Z2-9]{6}-[A-HJ-NP-Z2-9]{6}|[A-HJ-NP-Z2-9]{10})$/.test(personalCode)){
     const issued=await request('login',{code:personalCode});
     if(typeof issued.token==='string'&&/^[a-f0-9]{64}$/.test(issued.token)){
      const checked=await request('verify',{},issued.token);
      if(checked?.authKind==='personal'&&/^[0-9a-f-]{36}$/i.test(checked.memberId||''))
       return {token:issued.token,checked};
      try{await request('logout',{},issued.token)}catch(_){}
     }
    }
   }catch(_){/* fall through to the stored member credential */}
  }
  const credential=get('beagu-member-card-credential-v1');
  if(/^[a-f0-9]{64}$/.test(credential)&&credential!==sharedToken){
   try{
    const checked=await request('verify',{},credential);
    if(checked?.authKind==='personal'&&/^[0-9a-f-]{36}$/i.test(checked.memberId||''))
     return {token:credential,checked,fromCredential:true};
   }catch(_){/* no usable stored personal credential */}
  }
  return null;
 }
 function showCouponResult(coupon){
  const total=Number(coupon.total_points)||0;
  const personalCode=typeof coupon.personal_code==='string'?coupon.personal_code:[];
  const fmt=n=>Number(n||0).toLocaleString('ko-KR');
  const loadCelebration=()=>new Promise(resolve=>{
   if(window.BeaguLevelUp)return resolve();
   try{
    if(!document.querySelector('link[href*="beagu-levelup-celebration-v1.css"]')){const css=document.createElement('link');css.rel='stylesheet';css.href='styles/beagu-levelup-celebration-v1.css?v=20261226-v202228i';document.head.append(css);}
    const sc=document.createElement('script');sc.src='js/beagu-levelup-celebration-v1.js?v=20261226-v202228i';
    sc.onload=()=>resolve();sc.onerror=()=>resolve();document.head.append(sc);
    setTimeout(resolve,2500);
   }catch(_){resolve();}
  });
  void loadCelebration().then(()=>{
   const L=window.BeaguLevelUp;if(!L)return;
   if(coupon.level_up===true){L.celebrate({from:Number(coupon.level_before)||0,to:Number(coupon.level)||1,total,personalCode,reason:'coupon'});return;}
   if(coupon.coupon_granted===true){L.notice({tone:'levelup',title:'적립코드가 등록됐어요 🎟️',message:'배구공 '+fmt(coupon.awarded_points)+'개를 받았어요. 지금 보유 배구공은 '+fmt(total)+'개예요.',total,personalCode});return;}
   if(coupon.outcome==='already_coupon'){L.notice({title:'이미 등록한 적립코드예요',message:'적립코드는 회원당 1회만 적립돼요. 지금 보유 배구공은 '+fmt(total)+'개예요.',total,personalCode});return;}
   L.notice({title:'이미 Lv.'+(Number(coupon.level)||1)+' 이상이에요',message:'적립코드는 중복 적립되지 않아요. 지금 보유 배구공은 '+fmt(total)+'개예요.',total,personalCode});
  });
 }
 async function authenticate(code,submit,message){
  if(busy)return;
  const dialog=dialogRevision;
  ++cardRevision;
  const revision=authRevision;
  let startToken=stored();
  if(startToken&&(verifiedToken!==startToken||verifiedLevel===null)){
   busy=true;submit.disabled=true;message.textContent='인증 상태 확인 중…';
   let outcome;
   try{outcome=await verifyCurrent();}finally{busy=false;submit.disabled=false;}
   if(outcome==='invalid'&&!stored())startToken='';
   else if(stored()!==startToken||verifiedToken!==startToken||verifiedLevel===null){message.textContent='인증 상태를 확인할 수 없습니다. 다시 시도하세요.';return;}
  }
  if(dialog!==dialogRevision)return;
  const minimum=verifiedLevel??0;
  const startPersonal=!!startToken&&startToken===verifiedToken&&verifiedKind==='personal';
  const targetLevel=requestedLevel;
  // A normal shared-to-personal switch is separate from a challenge rebind.
  const rebinding=minimum===2&&(verifiedProvisional===true||(targetLevel===2&&verifiedProvisional!==false))&&verifiedAccount!==3&&verifiedToken===startToken;
  // A shared Lv.2 session may still switch identity to a personal code;
  // a personal Lv.2 session has nothing to switch to here.
  if(minimum>=2&&!rebinding&&startPersonal){message.textContent='이미 Lv.2 이상으로 인증되었습니다.';return;}
  const value=code.value.trim();
  if(!/^[A-Za-z0-9-]{8,120}$/.test(value)){
   message.textContent='회원번호 형식을 확인해 주세요.';return;
  }
  busy=true;submit.disabled=true;message.textContent='회원번호를 확인하고 있습니다.';
  let issuedToken='',accepted=false,supersededSharedToken='';
  try{
   const welcomeCapable=typeof HTMLDialogElement!=='undefined'&&typeof HTMLDialogElement.prototype.showModal==='function';
   let result=await request('login',{code:value});
   if(result&&result.coupon){
    // v2.01.59 적립코드(구 공통참여코드): 회원번호 자동 확보 + 배구공 보충 + 레벨업 축하·회원증 안내.
    if(typeof result.token!=='string'||!/^[a-f0-9]{64}$/.test(result.token))throw Error('INVALID_SESSION');
    issuedToken=result.token;
    const couponChecked=await request('verify',{},result.token);
    const couponLevel=couponChecked?.level;
    if(!Number.isInteger(couponLevel)||couponLevel<0||couponLevel>2)throw Error('INVALID_LEVEL');
    if(stored()!==startToken)return;
    if(revision!==authRevision)return;
    try{localStorage.setItem(KEY,result.token);localStorage.removeItem(MEMBER_KEY);}catch(_){throw Error('STORAGE_UNAVAILABLE')}
    if(stored()!==result.token)throw Error('STORAGE_UNAVAILABLE');
    accepted=true;
    verifiedKind=couponChecked.authKind||'personal';verifiedToken=result.token;verifiedLevel=couponLevel;verifiedProvisional=typeof couponChecked.provisional==='boolean'?couponChecked.provisional:null;verifiedAccount=couponChecked.accountLevel===3?3:couponLevel;
    message.textContent='';paint(couponLevel);
    if(!modal.hidden)close();
    if(startToken&&startToken!==result.token)try{await request('logout',{},startToken)}catch(_){}
    window.dispatchEvent(new CustomEvent('beagu:participation-authenticated',{detail:{token:result.token,level:couponLevel,authKind:verifiedKind,accountLevel:couponChecked.accountLevel??couponLevel,provisional:couponChecked.provisional===true,firstLevelUp:false,coupon:result.coupon}}));
    window.dispatchEvent(new Event('beagu:level-state-change'));
    showCouponResult(result.coupon);
    return;
   }
   if(typeof result.token!=='string'||!/^[a-f0-9]{64}$/.test(result.token))
    throw Error('INVALID_SESSION');
   issuedToken=result.token;
   let checked=await request('verify',{},result.token);
   let sharedGuide=false,issuedLv1=null;
   let level=checked?.level;
   if(!Number.isInteger(level)||level<0||level>2||(level===0&&(checked.authKind!=='personal'||!/^[-a-f0-9]{36}$/i.test(checked.memberId||''))))throw Error('INVALID_LEVEL');
   if(stored()!==startToken)return;
   if(revision!==authRevision)return;
   if(checked.authKind==='shared'&&startPersonal&&minimum>=1){
    // A personal Lv.1+ member re-entering the common code keeps their
    // session: guide them to their personal code and, at Lv.1, to the
    // Lv.2 promotion path instead of issuing or downgrading anything.
    paint(minimum);
    message.textContent=minimum===1
     ?'이미 개인 Lv.1로 로그인돼 있어요. 적립코드 대신 본인의 회원번호를 입력해 주세요. 아직 Lv.2로 승급하지 않은 회원번호라면 아래 챌린지에서 Lv.2 승급을 진행해 보세요.'
     :'이미 개인 Lv.2로 로그인돼 있어요. 적립코드 대신 본인의 회원번호를 입력해 주세요.';
    return;
   }
   if(checked.authKind==='shared'&&minimum>=2&&!rebinding){
    message.textContent='이미 Lv.2로 인증되었습니다. 회원번호를 입력하면 개인으로 바꿀 수 있어요.';
    return;
   }
   if(checked.authKind==='shared'&&level===1&&targetLevel!==2&&!rebinding){
    // Common Lv.1 code in the unified field. Device personal Lv.1+ enters
    // as-is; a device Lv.0 is promoted with its existing code; a guest is
    // issued a new personal Lv.1 code. Only a server-issued code is shown.
    message.textContent='이 기기에 저장된 회원번호가 있는지 확인하고 있어요.';
    let personal=null,memberProof='';
    if(startPersonal&&minimum===0)memberProof=startToken;
    else{
     personal=await resolveDevicePersonal(result.token);
     if(personal&&personal.checked.level===0){memberProof=personal.token;personal=null;}
    }
    if(stored()!==startToken||revision!==authRevision){
     if(personal&&personal.token!==result.token&&personal.token!==startToken)
      try{await request('logout',{},personal.token)}catch(_){}
     return;
    }
    if(personal&&personal.checked.level>=1){
     supersededSharedToken=result.token;
     result={token:personal.token};checked=personal.checked;issuedToken=personal.fromCredential||personal.token===startToken?'':personal.token;
     level=checked.level;
    }else{
     message.textContent=memberProof?'Lv.1로 승급하고 있어요.':'Lv.1 회원번호를 발급하고 있어요.';
     issuedLv1=await issueLevel1(result.token,memberProof).catch(()=>null);
     if(stored()!==startToken||revision!==authRevision){
      if(issuedLv1)try{await request('logout',{},issuedLv1.token)}catch(_){}
      return;
     }
     if(issuedLv1){
      supersededSharedToken=result.token;
      result={token:issuedLv1.token};checked=issuedLv1.checked;issuedToken=issuedLv1.token;
      level=1;
     }else sharedGuide=true;
    }
   }
   if(checked.authKind==='personal'&&!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i).test(checked.memberId||'')){
    message.textContent='회원번호가 확인되지 않았어요. 본인의 회원번호를 입력해 주세요.';
    return;
   }
   if(targetLevel===2&&(level!==2||checked.provisional!==false)){
    message.textContent=level===1&&checked.authKind==='personal'
     ?'입력한 회원번호는 아직 Lv.2로 승급되지 않았어요. 기존 인증은 유지됩니다. 아래 챌린지에서 동료 추천 등 승급 조건을 달성하면 Lv.2로 올라갈 수 있어요.'
     :'Lv.2 회원번호가 확인되지 않았습니다. 기존 인증은 유지됩니다.';
    return;
   }
   if(targetLevel===1&&level<1){message.textContent='Lv.1 회원번호를 확인해 주세요.';return;}
   if(rebinding&&(level!==2||checked.provisional!==false)){message.textContent='개인 Lv.2 회원번호가 확인되지 않았습니다. 기존 인증은 유지됩니다.';return;}
   if(startPersonal&&minimum===1&&level<2){
    message.textContent=level===1&&checked.authKind==='personal'
     ?'입력한 회원번호는 아직 Lv.2로 승급되지 않았어요. 기존 Lv.1 인증은 유지됩니다. 아래 챌린지에서 동료 추천 등 승급 조건을 달성하면 Lv.2로 올라갈 수 있어요.'
     :'Lv.2 권한이 확인되지 않았습니다. 기존 Lv.1 인증은 유지됩니다.';
    return;
   }
   try{localStorage.setItem(level===0?MEMBER_KEY:KEY,result.token);localStorage.removeItem(level===0?KEY:MEMBER_KEY);}catch(_){throw Error('STORAGE_UNAVAILABLE')}
   if(stored()!==result.token)throw Error('STORAGE_UNAVAILABLE');
   accepted=true;
   const maskSource=issuedLv1?issuedLv1.code:value;
   try{sessionStorage.setItem('beagu-login-code-mask-v1',JSON.stringify({token:result.token,level,mask:maskSource.slice(0,2)+'*'.repeat(maskSource.length-2)}))}catch(_){}
   verifiedKind=checked.authKind||'legacy';verifiedToken=result.token;verifiedLevel=level;verifiedProvisional=typeof checked.provisional==='boolean'?checked.provisional:null;verifiedAccount=checked.accountLevel===3?3:level;
   message.textContent='';paint(level);
   if(sharedGuide){
    // Entered with the common code: keep the dialog open once to show how
    // to get a personal code. Closing it (건너뛰기) keeps the common entry.
    message.textContent='지금은 Lv.1 회원번호를 발급할 수 없어 적립코드로 들어왔어요. 회원번호가 있으면 이 창에 입력해 바로 바꿀 수 있고, 잠시 후 적립코드를 다시 입력하면 발급을 다시 시도해요.';
   }else if(!modal.hidden)close();
   if(supersededSharedToken&&supersededSharedToken!==result.token)
    void request('logout',{},supersededSharedToken).catch(()=>{});
   // Commit the server-verified identity to every page before optional cleanup or celebration.
   // Neither an old logout request nor a welcome dialog may hold a successful login hostage.
   window.dispatchEvent(new CustomEvent('beagu:participation-authenticated',{
    detail:{token:result.token,level,authKind:verifiedKind,accountLevel:checked.accountLevel??level,provisional:checked.provisional===true,firstLevelUp:false,...(targetLevel?{targetLevel}:{})}
   }));
   window.dispatchEvent(new Event('beagu:level-state-change'));
   // Old pages may retain higher-level content after a downgrade to a personal Lv.0.
   // Rebuild those pages with only the newly verified credential.
   if(startToken&&startToken!==result.token&&level<minimum&&typeof window.location?.reload==='function'){
    void request('logout',{},startToken).catch(()=>{});
    document.documentElement.style.visibility='hidden';
    window.location.reload();
    return;
   }
   if(startToken&&startToken!==result.token)try{await request('logout',{},startToken)}catch(_){}
   let firstLevelUp=false;
   if(welcomeCapable&&level===2&&checked.provisional===false&&stored()===result.token){
    try{
     const grant=await request('claim_level2_welcome',{welcomeVersion:1},result.token,1400);
     firstLevelUp=grant.firstLevelUp===true&&stored()===result.token;
     if(firstLevelUp)await showLevel2Welcome();
    }catch(_){/* Optional celebration never prevents successful authentication. */}
   }
   if(issuedLv1&&stored()===result.token)await showLevel1Issued(issuedLv1.code,issuedLv1.promoted);
   if(stored()!==result.token)return;
   if(!sharedGuide&&level>=1&&document.body.classList.contains('beagu-page-search')){
    const target=new URL('search-lv1.html',location.href);const q=document.getElementById('searchInput')?.value.trim().slice(0,80);if(q)target.searchParams.set('q',q);window.location.assign(target.href);
   }
  }catch(err){
   message.textContent=err.message==='AUTH_TIMEOUT'||err.status>=500?'서버 응답이 지연됩니다. 기존 인증은 유지되며 잠시 후 다시 시도해 주세요.':err.status===429?'인증 요청이 많습니다. 잠시 후 다시 시도해 주세요.':
    err.status===401||err.status===403?'회원번호를 확인해 주세요.':
    err.message==='STORAGE_UNAVAILABLE'?'브라우저의 저장 기능을 허용해 주세요.':
    '인증할 수 없습니다. 연결 상태를 확인하고 다시 시도해 주세요.';
  }finally{
   if(issuedToken&&!accepted&&stored()!==issuedToken)try{await request('logout',{},issuedToken)}catch(_){}
   if(supersededSharedToken&&!accepted&&stored()!==supersededSharedToken)try{await request('logout',{},supersededSharedToken)}catch(_){}
   busy=false;submit.disabled=false;code.value='';resetCard();
  }
 }
 form.addEventListener('submit',e=>{e.preventDefault();return authenticate(code,submit,message);});
 // v2.02.28m: 비회원이 「회원번호가 없나요? Lv.0 바로 만들기」를 누르면 beagu-level-api issue_lv0 로
 // 새 Lv.0 회원번호와 30일 세션을 받아 곧바로 로그인한다(저장 키는 Lv.0 전용 MEMBER_KEY).
 async function createLv0Member(){
  if(busy)return;
  const dialog=dialogRevision,revision=authRevision,startToken=stored();
  busy=true;if(createLv0)createLv0.disabled=true;
  message.textContent='Lv.0 회원번호를 만들고 있어요.';
  let issuedToken='',accepted=false;
  try{
   const result=await request('issue_lv0',{});
   if(typeof result?.token!=='string'||!/^[a-f0-9]{64}$/.test(result.token))throw Error('INVALID_SESSION');
   issuedToken=result.token;
   const checked=await request('verify',{},result.token);
   if(!Number.isInteger(checked?.level)||checked.level!==0||checked.authKind!=='personal'||!/^[-a-f0-9]{36}$/i.test(checked.memberId||''))throw Error('INVALID_LEVEL');
   if(stored()!==startToken||revision!==authRevision||dialog!==dialogRevision)return;
   try{localStorage.setItem(MEMBER_KEY,result.token);localStorage.removeItem(KEY);}catch(_){throw Error('STORAGE_UNAVAILABLE');}
   if(stored()!==result.token)throw Error('STORAGE_UNAVAILABLE');
   accepted=true;
   verifiedKind='personal';verifiedToken=result.token;verifiedLevel=0;verifiedProvisional=false;verifiedAccount=0;
   message.textContent='';paint(0);
   if(!modal.hidden)close();
   if(startToken&&startToken!==result.token)try{await request('logout',{},startToken)}catch(_){}
   window.dispatchEvent(new CustomEvent('beagu:participation-authenticated',{detail:{token:result.token,level:0,authKind:'personal',accountLevel:0,provisional:false,memberNumber:typeof result.member_number==='string'?result.member_number:'',createdLv0:true}}));
   window.dispatchEvent(new Event('beagu:level-state-change'));
  }catch(err){
   message.textContent=err?.status===429||err?.message==='RATE_LIMITED'?'잠시 요청이 많아요. 1분 뒤에 다시 시도해 주세요.':err?.message==='STORAGE_UNAVAILABLE'?'브라우저의 저장 기능을 허용해 주세요.':'회원번호를 만들지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.';
  }finally{
   if(issuedToken&&!accepted&&stored()!==issuedToken)try{await request('logout',{},issuedToken)}catch(_){}
   busy=false;if(createLv0)createLv0.disabled=false;
  }
 }
 if(createLv0)createLv0.addEventListener('click',()=>{void createLv0Member();});
 // v2.02.31d(2026-12-28) 잠금: 같은 기기 visitor_id(UUID)와 옛 초대링크(주소 전체·8자리 코드)가
 // 모두 있고 서버에서 일치할 때만 레거시 회원을 되찾는다. 기기를 바꿨거나 기록을 지웠으면
 // 예전 회원번호는 되찾을 수 없고 설문 학교·시기로 새 회원번호를 재발급받는다.
 const legacyToggle=modal.querySelector('#beaguLegacyRecoverToggle');
 const legacyPanel=modal.querySelector('#beaguLegacyRecoverPanel');
 const legacyRef=modal.querySelector('#beaguLegacyRef');
 const legacySubmit=modal.querySelector('#beaguLegacyRecoverSubmit');
 const legacyVisitor=()=>{try{const v=String(localStorage.getItem('beagu-visitor-v1')||'').trim().toLowerCase();return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)?v:'';}catch(_){return '';}};
 const legacyExtract=(text)=>{const raw=String(text||'').trim().slice(0,400);if(!raw)return '';let m=raw.match(/[?&](?:ref|invite)=([A-Za-z0-9_-]{8}|[a-fA-F0-9]{64})(?![A-Za-z0-9_-])/);if(m)return m[1];m=raw.match(/#([A-Za-z0-9_-]{8}|[a-fA-F0-9]{64})(?![A-Za-z0-9_-])/);if(m)return m[1];m=raw.match(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/);if(m)return m[0].toLowerCase();m=raw.match(/\b[a-fA-F0-9]{64}\b/);if(m)return m[0].toLowerCase();if(/^[A-Za-z0-9_-]{8}$/.test(raw)&&/[0-9]/.test(raw)&&/[A-Za-z]/.test(raw))return raw;return '';};
 if(legacyToggle&&legacyPanel){legacyToggle.addEventListener('click',()=>{legacyPanel.hidden=!legacyPanel.hidden;legacyPanel.style.display=legacyPanel.hidden?'':'grid';if(!legacyPanel.hidden&&legacyRef)try{legacyRef.focus();}catch(_){}});}
 async function recoverLegacyInModal(payload){
  if(busy)return;
  const dialog=dialogRevision,revision=authRevision,startToken=stored();
  busy=true;if(legacySubmit)legacySubmit.disabled=true;
  message.textContent='예전 기록을 찾고 있어요.';
  try{
   const res=await fetch(ENDPOINT,{method:'POST',cache:'no-store',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({action:'legacy_recover'},payload))});
   const data=await res.json().catch(()=>null);
   if(stored()!==startToken||revision!==authRevision||dialog!==dialogRevision)return;
   if(!res.ok||!data||data.ok!==true||typeof data.token!=='string'||!/^[a-f0-9]{64}$/.test(data.token)||!data.member_number){throw Object.assign(Error('LEGACY_RECOVER'),{code:String((data&&data.error)||'') ,status:res.status});}
   const level=Number(data.level)||0;
   try{if(level>=1){localStorage.setItem(KEY,data.token);localStorage.removeItem(MEMBER_KEY);}else{localStorage.setItem(MEMBER_KEY,data.token);localStorage.removeItem(KEY);}}catch(_){throw Error('STORAGE_UNAVAILABLE');}
   if(stored()!==data.token)throw Error('STORAGE_UNAVAILABLE');
   verifiedKind='personal';verifiedToken=data.token;verifiedLevel=level;verifiedProvisional=false;verifiedAccount=Number(data.accountLevel)||level;
   message.textContent='';paint(level);
   if(!modal.hidden)close();
   if(startToken&&startToken!==data.token)try{await request('logout',{},startToken)}catch(_){}
   window.dispatchEvent(new CustomEvent('beagu:participation-authenticated',{detail:{token:data.token,level,authKind:'personal',accountLevel:Number(data.accountLevel)||level,provisional:false,memberNumber:data.member_number,recoveredLegacy:true,mode:data.mode||'invite_link'}}));
   window.dispatchEvent(new Event('beagu:level-state-change'));
   window.alert('이 기기 기록과 옛 초대링크가 일치해서 회원번호를 되찾았어요.\n새 회원번호 '+data.member_number+' · 경험치 '+Number(data.exp_points??0).toLocaleString('ko-KR')+' EXP · 배구공 '+Number(data.total_points??0).toLocaleString('ko-KR')+'개 · Lv.'+level+'\n이 번호로 바로 로그인됐어요. 꼭 적어 두거나 기억해 주세요.');
  }catch(err){
   const code=err?.code||err?.message||'';
   message.textContent=code==='REF_NOT_FOUND'?'그 링크로는 예전 기록을 찾지 못했어요. 옛 초대링크가 맞는지, 이 기기가 그때 쓰던 기기인지 확인해 주세요. 기기를 바꾸셨다면 설문에 참여한 학교와 시기로 새 회원번호를 재발급받아 주세요.':code==='REF_REQUIRED'?'옛 회원번호를 되찾으려면 옛 초대링크와 이 기기에 남아 있던 예전 참여 기록이 모두 있어야 해요. 기기를 바꾸셨다면 설문에 참여한 학교와 시기로 새 회원번호를 발급받아 주세요.':code==='RATE_LIMITED'||err?.status===429?'잠시 요청이 많아요. 1분 뒤에 다시 시도해 주세요.':code==='STORAGE_UNAVAILABLE'?'브라우저의 저장 기능을 허용해 주세요.':'지금은 예전 기록을 확인할 수 없어요. 잠시 후 다시 시도해 주세요.';
  }finally{busy=false;if(legacySubmit)legacySubmit.disabled=false;}
 }
 if(legacySubmit)legacySubmit.addEventListener('click',()=>{const raw=legacyRef?legacyRef.value:'';const ref=legacyExtract(raw)||String(raw||'').trim();const visitor=legacyVisitor();if(!visitor){message.textContent='이 기기에는 예전 참여 기록이 남아 있지 않아 예전 회원번호를 되찾을 수 없어요. 설문에 참여한 학교와 대략적인 시기를 알려 주시면 새 회원번호를 발급해 드려요. (볼리에게 「회원번호 재발급」이라고 말해 보세요.)';return;}if(!ref){message.textContent='옛 초대링크 주소나 8자리 코드를 알려 주세요.';return;}void recoverLegacyInModal({ref,visitor_id:visitor});});
 if(legacyRef)legacyRef.addEventListener('keydown',(event)=>{if(event.key==='Enter'){event.preventDefault();if(legacySubmit)legacySubmit.click();}});
 logout.addEventListener('click',async()=>{
  const token=stored();
  try{localStorage.removeItem(KEY);localStorage.removeItem(MEMBER_KEY);sessionStorage.removeItem('beagu-login-code-mask-v1')}catch(_){}
  verifiedKind='guest';verifiedToken='';verifiedLevel=0;verifiedProvisional=null;verifiedAccount=0;paint(0);close();
  window.dispatchEvent(new Event('beagu:participation-logged-out'));
  window.dispatchEvent(new Event('beagu:level-state-change'));
  if(token)try{await request('logout',{},token)}catch(_){
   if(!stored()){open();message.textContent='이 브라우저의 인증은 해제했습니다. 서버 인증 해제는 확인되지 않았습니다.';}
  }
 });
 // Only auto-open on initial entry to the challenge page after Lv.0 is known.
 // Mark the entry handled before focusing: focus can trigger another level refresh.
 let challengeEntryHandled=false;
 function handleChallengeEntry(level){
  if(challengeEntryHandled||!document.body.classList.contains('beagu-page-challenge'))return;
  // Deferred account deep links use normal challenge entry authentication.
  if(level===0&&!stored()){
   challengeEntryHandled=true;
   if(modal.hidden&&!document.getElementById('challengePublicPreview'))open();
  }else if(level===1||level===2){challengeEntryHandled=true;}
 }
 window.addEventListener('beagu:level-state-updated',event=>{
  const n=event.detail?.level;
  if(Number.isInteger(n)&&n>=0&&n<=2){verifiedKind=event.detail?.authKind||'legacy';verifiedToken=stored();verifiedLevel=n;verifiedProvisional=typeof event.detail?.provisional==='boolean'?event.detail.provisional:null;verifiedAccount=event.detail?.accountLevel===3?3:n;paint(n);handleChallengeEntry(n);}
  else {
   if(verifiedToken!==stored()||event.detail?.status==='error'){verifiedLevel=null;verifiedToken='';verifiedProvisional=null;verifiedAccount=0;lastLevel=0;}
   badge.textContent=event.detail?.status==='checking'?'확인 중':'확인 불가';
   if(stored()&&!modal.hidden&&(event.detail?.status==='error'||verifiedLevel===null))paintVerificationProblem(event.detail?.status==='checking');
  }
 });
 window.addEventListener('beagu:participation-open',open);
 window.addEventListener('beagu:participation-logged-out',event=>{
  if(!clearingRejectedSession&&event.detail?.status!==401&&event.detail?.status!==403)++authRevision;
 });
 window.addEventListener('storage',event=>{
  if(event.storageArea===localStorage&&([KEY,MEMBER_KEY].includes(event.key)||event.key===null))++authRevision;
 });
 const level=Number(badge.dataset.level);
 if(Number.isInteger(level)&&level>=0&&level<=2){verifiedKind=badge.dataset.authKind||'legacy';verifiedToken=stored();verifiedLevel=level;verifiedProvisional=badge.dataset.provisional==='true'?true:badge.dataset.provisional==='false'?false:null;verifiedAccount=level===2&&badge.dataset.accountLevel==='3'?3:level;paint(level);handleChallengeEntry(level);}
 else if(!stored()){verifiedLevel=0;paint(0);handleChallengeEntry(0);}
 // v2.02.38p(로컬 배치 45차): 1일 1회 출석 체크 — 페이지를 열 때 로그인 토큰이 있으면 바로 한 번 시도한다.
 //  (level-state 가 없는 index·school-qa 등에서도 로그인한 개인회원이 방문만으로 출석한다. 레거시·공유 토큰은
 //   서버가 MEMBER_REQUIRED 로 거절하고, 같은 날 키·서버 멱등(source_id)이 중복 지급을 막는다.)
 try{const bootToken=stored();if(bootToken)void claimDailyAttendance(bootToken);}catch(_){}
})();
