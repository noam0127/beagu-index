(() => {
  'use strict';
  const SESSION_KEY='beagu-level-session-v1';
  const MEMBER_SESSION_KEY='beagu-member-login-session-v2'; // v2.02.33c(배치 34차): 회원증과 같이 두 저장 키를 모두 읽는다
  const endpoint=`${SUPABASE_URL}/functions/v1/beagu-level-api`;
  const panel=document.getElementById('challengeAccessPanel');
  const form=document.getElementById('challengeAccessForm');
  const input=document.getElementById('challengeAccessCode');
  const button=document.getElementById('challengeAccessSubmit');
  const feedback=document.getElementById('challengeAccessFeedback');
  const protectedArea=document.getElementById('challengeProtected');
  const logoutButton=document.getElementById('challengeLogout');
  const badge=document.getElementById('challengeAccessBadge');
  const toggle=document.getElementById('challengeAccessToggle');
  let activeToken='';
  let recoveryToken='';
  let requestSerial=0;

  const session=()=>{
    try{return localStorage.getItem(SESSION_KEY)||localStorage.getItem(MEMBER_SESSION_KEY)||'';}catch(_){return '';}
  };
  // v2.02.33c: 지금 확인하던 토큰과 같은 저장 키만 지운다(다른 키의 살아 있는 세션은 건드리지 않음).
  const clearSaved=(tok='')=>{
    try{
      if(!tok||localStorage.getItem(SESSION_KEY)===tok)localStorage.removeItem(SESSION_KEY);
      if(!tok||localStorage.getItem(MEMBER_SESSION_KEY)===tok)localStorage.removeItem(MEMBER_SESSION_KEY);
      sessionStorage.removeItem('beagu-login-code-mask-v1');
    }catch(_){}
  };
  const save=(token)=>{
    try{localStorage.setItem(SESSION_KEY,token);}catch(_){}
  };
  const message=(text)=>{feedback.textContent=text;};
  function resetCodeVisibility(){
    input.type='password';
    toggle.textContent='표시';
    toggle.setAttribute('aria-pressed','false');
    toggle.setAttribute('aria-label','회원번호 표시');
  }
  function authState(level,accountLevel=level,provisional=false){
    const display=level;
    const preview=document.getElementById('challengePublicPreview');
    if(preview)preview.hidden=level!==0;
    if(preview)panel.classList.toggle('clean-public-active',level===0&&!recoveryToken);
    const heading=document.querySelector?.('#main-content>h1');
    if(heading&&preview)heading.textContent=level===0?'챌린지':'2026 배구지수 챌린지';
    panel.dataset.accountLevel=String(Number(level)===2&&Number(accountLevel)===3?3:Number(level)||0);
    panel.dataset.provisional=String(provisional===true);
    const verified=Number(level)>=1;
    badge.textContent=level==='checking'?'확인 중':verified?'Lv.'+display+' 인증 완료':'Lv.0 · 미인증';
    const accountStatus=document.getElementById('togetherCurrentAuth');
    if(accountStatus)accountStatus.textContent=level==='checking'?'확인 중':verified?'Lv.'+display:'Lv.0';
    badge.classList.toggle('is-authenticated',verified);
    panel.setAttribute('data-auth-level',verified?String(level):'0');
    panel.setAttribute('data-challenge-verified-level',verified?String(level):'0');
  }
  toggle.addEventListener('click',()=>{
    const reveal=input.type==='password';
    input.type=reveal?'text':'password';
    toggle.textContent=reveal?'숨기기':'표시';
    toggle.setAttribute('aria-pressed',String(reveal));
    toggle.setAttribute('aria-label',reveal?'회원번호 숨기기':'회원번호 표시');
  });
  function lock(text='',retryable=false){
    activeToken='';
    recoveryToken=retryable?session():'';
    delete panel.dataset.beaguAuthRecovery;
    protectedArea.hidden=true;
    panel.hidden=false;
    form.hidden=false;
    logoutButton.hidden=true;
    input.value='';
    resetCodeVisibility();
    authState(0);
    button.disabled=false;
    message(text);
    if(recoveryToken){
      panel.dataset.beaguAuthRecovery='true';
      const token=recoveryToken,serial=requestSerial;
      const retry=document.createElement('button');retry.type='button';retry.textContent='인증 다시 확인';
      retry.addEventListener('click',()=>{
        if(serial!==requestSerial||recoveryToken!==token||session()!==token)return;
        retry.disabled=true;void verifyStored();
      },{once:true});
      feedback.append(' ',retry);
    }
    window.dispatchEvent(new Event('beagu:challenge-access-revoked'));
  }
  function unlock(token,level=1,accountLevel=level,provisional=false){
    if(!token)return;
    activeToken=token;
    recoveryToken='';
    delete panel.dataset.beaguAuthRecovery;
    panel.hidden=false;
    form.hidden=true;
    protectedArea.hidden=false;
    logoutButton.hidden=false;
    input.value='';
    resetCodeVisibility();
    authState(level,accountLevel,provisional);
    message('');
    window.dispatchEvent(new Event('beagu:challenge-access-granted'));
  }
  async function api(action,payload={},token=''){
    const response=action==='verify'&&token&&Object.keys(payload).length===0&&typeof window.BeaguVerifyLevelSession==='function'
      ?await window.BeaguVerifyLevelSession(token):await fetch(endpoint,{
      method:'POST',cache:'no-store',
      headers:{'Content-Type':'application/json','X-Beagu-Session':token},
      body:JSON.stringify({action,...payload})
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok){
      const error=new Error('ACCESS_CHECK_FAILED');
      error.status=response.status;
      throw error;
    }
    return result;
  }
  function isLevelOne(result){
    const level=Number(result?.level);
    return Number.isInteger(level)&&level>=1;
  }
  // v2.02.25: 만료·해제(401/403)와 구분한다. 인증은 살아 있으나 아직 Lv.1이 아닌 회원(Lv.0)이면
  // 저장된 회원번호 세션을 지우지 않는다(챌린지 열람은 Lv.1부터).
  function isValidMemberSession(result){
    const expiry=Date.parse(result?.expires_at);
    if(!Number.isFinite(expiry)||expiry<=Date.now())return false;
    const level=Number(result?.level);
    return level===0&&result?.authKind==='personal'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(result?.memberId||''));
  }
  async function verifyStored(){
    const token=session();
    if(!token){lock('');return;}
    const serial=++requestSerial;
    panel.hidden=false;
    protectedArea.hidden=true;
    form.hidden=true;
    logoutButton.hidden=true;
    authState('checking');
    message('Lv.1 인증 상태 확인 중…');
    try{
      const result=await api('verify',{},token);
      if(serial!==requestSerial||session()!==token)return;
      if(!isLevelOne(result)){
        if(!isValidMemberSession(result))clearSaved(token);
        lock('Lv.1 인증이 필요합니다.');
        return;
      }
      unlock(token,Number(result.level),result.accountLevel,result.provisional===true);
    }catch(error){
      if(serial!==requestSerial||session()!==token)return;
      if(error.status===401||error.status===403){
        clearSaved(token);
        lock('인증이 만료되었습니다. 회원번호를 입력해 주세요.');
      }else{
        lock('인증 상태를 확인할 수 없습니다. 기존 인증은 유지됩니다. 연결을 확인하고 다시 시도해 주세요.',true);
      }
    }
  }

  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const code=input.value.trim();
    if(!code)return;
    const serial=++requestSerial;
    button.disabled=true;
    message('인증 중…');
    const loading=window.BeaguLoading?.start('Lv.1 회원번호를 확인하는 중…');
    try{
      const result=await api('login',{code});
      if(serial!==requestSerial)return;
      if(!isLevelOne(result)||typeof result.token!=='string'||!result.token){
        lock('Lv.1 회원번호를 입력해 주세요.');
        return;
      }
      save(result.token);
      try{sessionStorage.setItem('beagu-login-code-mask-v1',JSON.stringify({token:result.token,level:Number(result.level),mask:code.slice(0,2)+'*'.repeat(code.length-2)}))}catch(_){}
      unlock(result.token,Number(result.level),result.accountLevel,result.provisional===true);
    }catch(error){
      if(serial!==requestSerial)return;
      button.disabled=false;
      message(error.status===401||error.status===403
        ? '회원번호를 확인해 주세요.'
        : error.status===429
          ? '인증 요청이 많습니다. 잠시 후 다시 시도해 주세요.'
          : '서버에 연결할 수 없습니다. 다시 시도해 주세요.');
    }finally{window.BeaguLoading?.finish(loading);}
  });

  logoutButton.addEventListener('click',async()=>{
    const token=activeToken;
    ++requestSerial;
    clearSaved();
    lock('');
    if(token){
      try{await api('logout',{},token);}catch(_){
        // Always remove local access; server session also expires independently.
      }
    }
  });
  window.addEventListener('storage',event=>{
    if(event.key!==SESSION_KEY&&event.key!==MEMBER_SESSION_KEY&&event.key!==null)return;
    if(session()===activeToken)return;
    ++requestSerial;lock('');if(session())void verifyStored();
  });
  window.addEventListener('pageshow',event=>{
    if(event.persisted)void verifyStored();
  });
  window.addEventListener('beagu:participation-authenticated',event=>{
    const next=event.detail;
    if(next&&Number(next.level)>=1&&typeof next.token==='string'){
      ++requestSerial;
      unlock(next.token,Number(next.level),next.accountLevel,next.provisional===true);
    }
  });
  window.addEventListener('beagu:participation-logged-out',()=>{
    ++requestSerial;
    lock('');
  });
  window.addEventListener('beagu:level-state-updated',event=>{
    if(!activeToken){
      const tier=event.detail?.level;
      if(recoveryToken&&session()===recoveryToken&&(tier===1||tier===2)){
        ++requestSerial;unlock(recoveryToken,tier,event.detail?.accountLevel,event.detail?.provisional===true);
      }else if(recoveryToken&&!session()){
        ++requestSerial;lock('인증이 만료되었습니다. 회원번호를 입력해 주세요.');
      }
      return;
    }
    if(event.detail?.status==='error'){++requestSerial;lock('서버 연결을 확인해 주세요. 기존 인증정보는 유지됩니다.',true);return;}
    if(event.detail?.status==='0' && !session()){
      ++requestSerial;lock('인증이 만료되었습니다. 회원번호를 입력해 주세요.');return;
    }
    if(session()!==activeToken)return;
    const tier=event.detail?.status;
    const account=event.detail?.accountLevel===3?3:Number(tier);
    const provisional=event.detail?.provisional===true;
    if((tier==='1'||tier==='2')&&(panel.getAttribute('data-challenge-verified-level')!==tier||panel.dataset.accountLevel!==String(account)||panel.dataset.provisional!==String(provisional))){
      authState(Number(tier),account,provisional);
      window.dispatchEvent(new Event('beagu:challenge-verified-level-changed'));
    }
  });
  document.getElementById('challengePublicAuth')?.addEventListener('click',()=>{
    if(document.getElementById('challengePublicPreview')?.hidden!==false)return;
    if(document.getElementById('beaguParticipationCode'))window.dispatchEvent(new Event('beagu:participation-open'));
    else {panel.classList.remove('clean-public-active');panel.scrollIntoView({block:'center'});input.focus();}
  });
  void verifyStored();
})();
