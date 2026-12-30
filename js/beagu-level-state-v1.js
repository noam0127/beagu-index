(() => {
  'use strict';
  // UI status only; all protected data are authorized by the server.
  try { if (window.self !== window.top) return; } catch (_) { return; }
  const indicator=document.getElementById('beaguLevelState');
  if (!indicator) return;
  // Move the existing badge inside the shared header; no duplicate badge or authentication.
  // CSS grid aligns it with the logo, while menu links occupy their own mobile row.
  const badgeContainer=indicator.closest('.beagu-level-state-container');
  const headerInner=document.querySelector('.beagu-unified-header .beagu-unified-inner');
  if(badgeContainer&&headerInner&&badgeContainer.parentElement!==headerInner)
    headerInner.appendChild(badgeContainer);
  indicator.setAttribute('href','levels.html');
  const KEY='beagu-level-session-v1',MEMBER_KEY='beagu-member-login-session-v2';
  const VERIFY_URL='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  // Share only concurrent server verification; never cache a completed result.
  // Each consumer gets its own response body; tokens never cross request groups.
  const verifying=new Map();
  window.BeaguVerifyLevelSession=async(token)=>{
    let pending=verifying.get(token);
    if(!pending){
      const controller=new AbortController();
      let timer;
      const deadline=new Promise((_,reject)=>{
        timer=setTimeout(()=>{reject(Error('AUTH_TIMEOUT'));controller.abort();},12000);
      });
      const operation=Promise.resolve().then(async()=>{
        const storedAtStart=getToken();
        const transmit=()=>fetch(VERIFY_URL,{
          method:'POST',cache:'no-store',signal:controller.signal,
          headers:{'Content-Type':'application/json','X-Beagu-Session':token},
          body:JSON.stringify({action:'verify'})
        });
        let response=await transmit();
        // A verify is read-only. Retry only a temporary 503, once, within the original deadline.
        if(response.status===503&&getToken()===storedAtStart&&!controller.signal.aborted){
          await response.arrayBuffer();
          await new Promise(resolve=>setTimeout(resolve,350+Math.floor(Math.random()*350)));
          if(getToken()!==storedAtStart||controller.signal.aborted)throw Error('STALE_AUTH_VERIFY');
          response=await transmit();
        }
        // Bound the body as well as the response headers. Keep independent bodies for consumers.
        await response.clone().arrayBuffer();
        return response;
      });
      pending=Promise.race([operation,deadline]).finally(()=>{
        clearTimeout(timer);
        if(verifying.get(token)===pending)verifying.delete(token);
      });
      verifying.set(token,pending);
    }
    return (await pending).clone();
  };
  let generation=0;
  let lastValidatedToken='';
  let lastVerifiedAt=-Infinity;
  const getToken=()=>{
    try { return localStorage.getItem(KEY)||localStorage.getItem(MEMBER_KEY)||''; } catch (_) { return ''; }
  };
  // v2.02.38p(로컬 배치 45차): 1일 1회 출석 체크 — 배구공 +5개(EXP 0, KST 하루 1회).
  //  · 로그인한 개인회원(Lv.0 이상)이 사이트에 들어오면 서버 verify 뒤 한 번 호출한다.
  //  · 서버가 (reason=ATTENDANCE, source_type=attendance, source_id=YYYY-MM-DD:<member_id>) 멱등을 보장한다.
  //  · 오늘 처음 출석(awarded=true)일 때만 가벼운 토스트를 띄운다. 같은 날 재방문은 호출·토스트 모두 생략.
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
      const res=await fetch(VERIFY_URL,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':token},body:JSON.stringify({action:'daily_attendance'})});
      if(getToken()!==token)return;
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
  let observedToken=getToken();
  let reloading=false;
  const lockAndReload=()=>{
    if(reloading)return;
    reloading=true;++generation;
    // Never leave an old identity's protected DOM or pending callbacks visible.
    document.documentElement.style.visibility='hidden';
    window.location.reload();
  };
  // The same auth card remains in place at Lv.0, Lv.1 and Lv.2.
  // Use only the server-verified badge event; never upgrade from a typed code alone.
  const syncLevelCards=(raw,provisional)=>{
    const tier=/^[012]$/.test(raw)?Number(raw):null;
    const badgeLabel=tier===0?'미인증':tier===1?'✓ Lv1 · 설문 참여 완료'
      :tier===2?'♛ Lv2 · 챌린지 달성'
      :raw==='checking'?'확인 중':'확인 불가';
    const cards=[
      ['lv1QuickAuth','lv1QuickBadge'],
      ['loginPanel',null],
      ['compareLv1AuthPanel','compareLv1Badge'],
      ['challengeAccessPanel','challengeAccessBadge'],
      [null,null]
    ];
    for(const [id,badgeId] of cards){
      const card=id?document.getElementById(id):document.querySelector('.beagu-levelup-status');
      if(!card)continue;
      card.dataset.authLevel=tier===null?raw:String(tier);
      card.dataset.provisional=provisional?'true':'false';
      const badge=badgeId?document.getElementById(badgeId):
        card.querySelector('.beagu-auth-badge,.tier-pill');
      if(badge){
        badge.textContent=badgeLabel;
        badge.classList.toggle('is-authenticated',tier!==null&&tier>=1);
      }

    }
  };
  const setState=(level,label,aria,provisional=false,accountLevel=0,authKind='guest',memberId=null,expLevel=0)=>{
    if(level==='0'||level==='1'||level==='2')memberSignedIn=Number(level)>=1||(authKind!=='guest'&&authKind!=='public');
    applyMemberGate();
    indicator.dataset.accountLevel=String(accountLevel===3?3:Number(level)||0);
    indicator.dataset.authKind=authKind;
    indicator.dataset.provisional=provisional?'true':'false';
    indicator.dataset.level=level;
    // v2.02.28s: 레벨 3(경험치 400 EXP)은 서버 verify 응답의 expLevel 로만 표시한다(열람 권한 등급 level 은 0/1/2 그대로).
    indicator.dataset.expLevel=String(Number.isInteger(expLevel)&&expLevel>=0?expLevel:0);
    indicator.textContent=label;
    indicator.setAttribute('aria-label',aria);
    indicator.title=aria;
    syncLevelCards(level,provisional);
    window.dispatchEvent(new CustomEvent('beagu:level-state-updated', {detail:{level:Number.isInteger(Number(level))?Number(level):null,status:level,provisional,authKind,memberId,accountLevel:accountLevel===3?3:Number(level)||0,expLevel:Number.isInteger(expLevel)?expLevel:0}}));
  };
  // v2.02.25: 「나의 기록」처럼 회원번호로 로그인한 회원(Lv.0부터)에게만 보여야 하는 메뉴·링크.
  // 표시만 담당하고 열람 권한은 서버가 그대로 판정한다. 로그아웃·만료·확인 불가 시 숨긴다.
  let memberSignedIn=false;
  const applyMemberGate=()=>{
    try{
      document.documentElement.dataset.beaguMember=memberSignedIn?'1':'0';
      for(const el of document.querySelectorAll('[data-beagu-member-only]')){
        if(memberSignedIn){el.hidden=false;el.style.removeProperty('display');}
        else{el.hidden=true;el.style.setProperty('display','none','important');}
      }
    }catch(_){}
  };
  window.BeaguMemberGate=Object.freeze({isMember:()=>memberSignedIn,apply:applyMemberGate});
  async function refresh(){
    if(reloading)return;
    const seq=++generation;
    const token=getToken();
    const previous=observedToken;observedToken=token;
    if(!token){
      try{sessionStorage.removeItem('beagu-login-code-mask-v1');}catch(_){}
      lastValidatedToken='';
      setState('0','비회원','비회원 · 회원번호 입력');
      if(previous)window.dispatchEvent(new Event('beagu:participation-logged-out'));
      return;
    }
    if(token!==lastValidatedToken){
      setState('checking','확인 중','인증 상태를 확인하는 중');
    }
    try{
      const response=await window.BeaguVerifyLevelSession(token);
      if(seq!==generation||getToken()!==token)return;
      if(response.status===401||response.status===403){
        lastValidatedToken='';
        try{if(getToken()===token){localStorage.removeItem(KEY);localStorage.removeItem(MEMBER_KEY);}sessionStorage.removeItem('beagu-login-code-mask-v1');}catch(_){}
        observedToken='';
        const reason=response.status===403?'열람 권한 없음':'인증 만료 또는 해제';
        const action=indicator.getAttribute('role')==='button'?'회원번호 입력':'레벨 안내 보기';
        const aria='비회원 · '+reason+' · '+action;
        setState('0','비회원',aria);
        const remaining=getToken();
        if(remaining&&remaining!==token)return;
        window.dispatchEvent(remaining?new Event('beagu:participation-logged-out'):
          new CustomEvent('beagu:participation-logged-out',{detail:{status:response.status}}));
        // The shared sign-in dialog may relabel the badge while handling the level change.
        if(!getToken()&&indicator.dataset.level==='0'){
          indicator.setAttribute('aria-label',aria);
          indicator.title=aria;
        }
        return;
      }
      if(!response.ok)throw Error('AUTH_CHECK_UNAVAILABLE');
      const result=await response.json();
      if(seq!==generation||getToken()!==token)return;
      // A malformed success response is not proof of expiry or revocation.
      // Preserve the stored credential, but never grant protected access from it.
      if(![0,1,2].includes(result?.level)||(result.level===0&&(result.authKind!=='personal'||!/^[-a-f0-9]{36}$/i.test(result.memberId||''))))throw Error('INVALID_LEVEL');
      lastValidatedToken=token;
      lastVerifiedAt=Date.now();
      const tier=result.level;
      const expLevel=Number.isInteger(result.expLevel)&&result.expLevel>=0&&result.expLevel<=3?result.expLevel:0;
      const provisional=tier===2&&result.provisional===true;
      const accountLevel=result.accountLevel===3?3:tier;
      const label='Lv.'+(expLevel>=3?3:accountLevel);
      setState(String(tier),label,'현재 '+label+' · 레벨 안내 보기',provisional,accountLevel,result.authKind||'legacy',result.memberId||null,expLevel);
      // v2.02.38p(배치 45차): 개인회원(Lv.0 이상)이면 1일 1회 출석 체크(배구공 +5 · EXP 0).
      if(result.authKind==='personal'&&/^[-a-f0-9]{36}$/i.test(String(result.memberId||'')))void claimDailyAttendance(token);
    }catch(_){
      if(seq!==generation||getToken()!==token)return;
      lastValidatedToken='';
      setState('error','확인 불가','인증 상태 확인 불가 · 레벨 안내 보기');
    }
  }
  // Coalesce passive browser event bursts only. Never reuse a completed
  // verification response or change authorization of protected data.
  let passiveTimer=null;
  const cancelPassive=()=>{if(passiveTimer!==null){clearTimeout(passiveTimer);passiveTimer=null;}};
  const refreshNow=()=>{cancelPassive();return refresh();};
  const refreshIfVisible=()=>{
    if(document.hidden){cancelPassive();return;}
    if(passiveTimer!==null)return;
    passiveTimer=setTimeout(()=>{
      passiveTimer=null;
      if(document.hidden)return;
      const token=getToken();
      // A successful badge refresh just completed in this event burst.
      if(token&&token===lastValidatedToken&&Date.now()-lastVerifiedAt<500)return;
      void refresh();
    },120);
  };
  window.addEventListener('beagu:level-state-change',refreshNow);
  window.addEventListener('storage',event=>{
    if(event.storageArea===localStorage&&([KEY,MEMBER_KEY].includes(event.key)||event.key===null)){
      try{sessionStorage.removeItem('beagu-login-code-mask-v1');}catch(_){}
      // A focus verification can observe the new token before the storage event.
      // The event's old/new values still identify the identity boundary.
      if(([KEY,MEMBER_KEY].includes(event.key)&&event.oldValue!==event.newValue)||getToken()!==observedToken||
         (event.key===null&&(observedToken||lastValidatedToken)))lockAndReload();
    }
  });
  // A grant emitted immediately after the same token's verification is a UI event, not a new auth request.
  window.addEventListener('beagu:challenge-access-granted',()=>{
    const token=getToken();
    if(token&&token===lastValidatedToken&&Date.now()-lastVerifiedAt<500)return;
    void refreshNow();
  });
  window.addEventListener('beagu:challenge-access-revoked',refreshNow);
  window.addEventListener('pageshow',event=>{if(event.persisted){if(getToken()!==observedToken)lockAndReload();else void refreshNow();}});
  window.addEventListener('focus',refreshIfVisible);
  document.addEventListener('visibilitychange',refreshIfVisible);

  // Shared Lv1/Lv2 participation dialog observes this server-verified event;
  // data.provisional is retained for legacy access restrictions.
  void refresh();
})();

/* Homecourt vocabulary: presentation only, original routes and auth unchanged. */
(()=>{const rename=()=>{document.querySelectorAll('.beagu-unified-nav:not(#beagu-primary-nav) a').forEach(a=>{const route=(a.getAttribute('href')||'').split('?')[0];const labels={'index.html':'홈','search.html':'검색','search-lv1.html':'검색','statistics.html':'비교','games.html':'플레이','challenge.html':'챌린지'};if(labels[route])a.textContent=labels[route];});};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',rename,{once:true});else rename();})();
