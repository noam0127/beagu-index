(() => {
  'use strict';
  const byId=id=>document.getElementById(id),panel=byId('memberStatusPanel')||byId('memberEnrollment');
  if(!panel)return;
  const create=byId('createMemberCode'),feedback=byId('memberEnrollmentFeedback'),card=byId('lv0MemberCard'),currentLevel=byId('memberCurrentLevel');
  const key='beagu-member-card-credential-v1',levelKey='beagu-level-session-v1',memberKey='beagu-member-login-session-v2';
  const endpoint=SUPABASE_URL+'/functions/v1/beagu-member-v1';
  let state=null,config=null,busy=false,generation=0,widget=null,scriptLoad=null,existingMember=false,verifiedLevel=null;
  const get=name=>{try{return localStorage.getItem(name)||'';}catch{return '';}};
  const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
  const clear=()=>{state=null;card.hidden=true;byId('lv0MemberCode').textContent='';};
  const hasLocalCredential=()=>!!(get(key)||get(levelKey)||get(memberKey));
  // The enrollment form and the existing Lv.0 card are separate. Never
  // infer a guest from level zero alone or while either status is pending.
  const enrollment=byId('memberEnrollment');
  let statusReady=false;
  function syncEnrollment(){
    if(!enrollment||panel===enrollment)return;
    const badge=byId('beaguLevelState');
    const guest=badge?.dataset.authKind==='guest'&&badge.dataset.level==='0';
    enrollment.hidden=!statusReady||!guest||!!state||existingMember;
    panel.hidden=!statusReady||(!state&&enrollment.hidden);
  }
  const hidePanel=()=>{statusReady=false;panel.hidden=true;if(enrollment)enrollment.hidden=true;};
  function paintCurrentLevel(){
    if(!currentLevel)return;
    currentLevel.hidden=!existingMember;
    if(!existingMember){currentLevel.textContent='';return;}
    currentLevel.textContent=verifiedLevel===null||verifiedLevel===0
      ?'이미 회원입니다. 현재 레벨을 확인하고 있습니다.'
      :'이미 회원입니다. 현재 Lv.'+verifiedLevel+'입니다.';
  }
  const message=error=>({MEMBER_AUTH_EXPIRED:'회원증 인증 기간이 끝났거나 해제되었습니다. 저장한 참여코드로 다시 로그인해 주세요.',
    AUTH_REQUIRED:'기존 참여코드 인증을 다시 확인해 주세요.',OWNERSHIP_CONFLICT:'서로 다른 회원의 인증 정보가 있습니다. 기존 개인 참여코드로 다시 인증해 주세요.',
    RATE_LIMITED:'현재 발급 요청이 많습니다. 잠시 후 다시 시도해 주세요.',STORAGE_UNAVAILABLE:'회원증을 다시 확인하려면 브라우저 저장 공간을 허용해 주세요.',
    CHALLENGE_FAILED:'자동 발급 방지 확인을 완료한 뒤 다시 시도해 주세요.'}[error]||'지금은 회원증을 확인하거나 발급할 수 없습니다. 잠시 후 다시 시도해 주세요.');
  async function request(action,extra={}){
    const session=get(levelKey)||get(memberKey),credential=session?'':get(key),visitor=window.beaguVisitor,device=get('beagu-referral-device-secret-v1');
    const proof=/^[a-f0-9-]{36}$/i.test(visitor||'')&&/^[a-f0-9]{64}$/.test(device)?{visitor,deviceSecret:device}:{};
    const response=await fetch(endpoint,{method:'POST',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000),
      headers:{'Content-Type':'application/json',...(credential?{'X-Beagu-Member':credential}:{}),...(session?{'X-Beagu-Session':session}:{})},
      body:JSON.stringify({action,...proof,...extra})});
    const data=await response.json();if(!response.ok||data.error)throw Error(data.error||'UNAVAILABLE');return data;
  }
  function paint(data){
    if(data.shortCode!==undefined)data={...data,code:data.shortCode};
    clear();existingMember=data.existing===true;panel.hidden=false;
    if(data.available===true){
      if(![0,1].includes(data.level)||!/^(?:M0-[A-F0-9]{32}|[A-HJ-NP-Z2-9]{10})$/.test(data.code||'')||!/^[-a-f0-9]{36}$/.test(data.memberId||''))throw Error('INVALID_CARD');
      if(data.loginCompatible&&!get(levelKey)&&!get(memberKey)&&get(key)){
        try{localStorage.setItem(memberKey,get(key));window.dispatchEvent(new Event('beagu:level-state-change'));}catch{}
      }
      state={...data,credential:get(levelKey)||get(memberKey)||get(key)};card.hidden=false;byId('lv0MemberCode').textContent=data.code;
    }
    byId('memberGuestNotice').hidden=!!state||existingMember;create.hidden=!!state||existingMember;paintCurrentLevel();
    statusReady=true;syncEnrollment();
    create.disabled=busy||!config?.creationReady||!navigator.locks;
    feedback.textContent=state?(state.level===1?'Lv.1 회원증을 확인했습니다. 참여코드를 복사하거나 회원증을 저장해 주세요.':'Lv.0 회원증을 확인했습니다. 참여코드를 복사하거나 회원증을 저장해 주세요. 열람 권한은 비회원과 같습니다.'):existingMember?'':config?.creationReady?'':'참여코드 생성 기능을 준비하고 있습니다.';
    const tag=card.querySelector('.challenge-identity-tag');if(tag&&state)tag.textContent='Lv.'+state.level+' 회원';
    if(state)card.setAttribute('aria-label','나의 Lv.'+state.level+' 회원증');
  }
  async function refresh(){
    if(busy)return;const mine=++generation;clear();existingMember=false;hidePanel();create.disabled=true;
    try{const data=await request('status');if(mine!==generation)return;config=data;paint(data);}
    catch(error){if(mine===generation){clear();existingMember=false;paintCurrentLevel();
      // A stored credential means this browser is (or was) a member: never
      // flash the guest create flow on a transient status error.
      feedback.textContent=message(error.message);if(hasLocalCredential()){hidePanel();}
      else{panel.hidden=false;byId('memberGuestNotice').hidden=false;create.hidden=false;syncEnrollment();}}}
  }
  async function challenge(credential){
    if(!scriptLoad)scriptLoad=window.turnstile?Promise.resolve():new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async=true;script.onload=resolve;script.onerror=()=>{scriptLoad=null;reject(Error('CHALLENGE_UNAVAILABLE'));};document.head.append(script);
    });
    await scriptLoad;
    const cData=await digest(credential);
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('CHALLENGE_FAILED')),120000);
      widget=window.turnstile.render('#memberBotCheck',{sitekey:config.siteKey,action:'member_create',cData,
        callback:token=>{clearTimeout(timer);resolve(token);},'error-callback':()=>{clearTimeout(timer);reject(Error('CHALLENGE_FAILED'));},
        'expired-callback':()=>{clearTimeout(timer);reject(Error('CHALLENGE_FAILED'));}});
    });
  }
  create.addEventListener('click',async()=>{
    if(busy||create.disabled||!navigator.locks)return;
    busy=true;create.disabled=true;const mine=++generation;
    feedback.textContent='자동 발급 방지 확인 후 참여코드를 생성합니다.';
    try{
      await navigator.locks.request('beagu-member-create-v1',async()=>{
        if(mine!==generation)return;
        // Cross-tab check inside the lock, before generating any new capability.
        let current=await request('status');if(mine!==generation)return;
        config=current;if(current.available||current.existing){paint(current);return;}
        if(!current.creationReady)throw Error('CREATION_UNAVAILABLE');
        let credential=get(key);
        if(!credential){credential=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
          try{localStorage.setItem(key,credential);}catch{throw Error('STORAGE_UNAVAILABLE');}
          if(get(key)!==credential)throw Error('STORAGE_UNAVAILABLE');}
        const token=await challenge(credential);if(mine!==generation)return;
        current=await request('create',{challenge:token});if(mine===generation)paint(current);
      });
    }catch(error){if(mine===generation)feedback.textContent=message(error.message);}
    finally{busy=false;if(widget!==null){window.turnstile?.remove(widget);widget=null;}create.disabled=!config?.creationReady||!navigator.locks;if(mine!==generation)void refresh();}
  });
  const valid=s=>s&&s===state&&s.credential===(get(levelKey)||get(memberKey)||get(key))&&Date.parse(s.expiresAt)>Date.now();
  byId('copyLv0MemberCode').addEventListener('click',async()=>{
    const current=state;if(!valid(current)){clear();return;}
    try{await navigator.clipboard.writeText(current.code);if(valid(current))feedback.textContent='참여코드를 복사했습니다. 개인적으로 보관해 주세요.';}
    catch{if(valid(current))feedback.textContent='참여코드를 선택해 직접 복사해 주세요.';}
  });
  byId('saveLv0MemberCard').addEventListener('click',async event=>{
    const current=state;if(!valid(current))return;event.currentTarget.disabled=true;
    try{
      const blob=await window.BeaguMemberCardImage({level:current.level,code:current.code,medals:[]});if(!valid(current))return;
      const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='배구지수-회원증.png';
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      feedback.textContent='회원증 PNG 다운로드를 요청했습니다.';
    }catch{if(valid(current))feedback.textContent='회원증을 저장하지 못했습니다. 다시 시도해 주세요.';}
    finally{byId('saveLv0MemberCard').disabled=false;}
  });
  for(const type of ['beagu:participation-authenticated','beagu:challenge-access-granted'])window.addEventListener(type,()=>{generation++;clear();hidePanel();void refresh();});
  window.addEventListener('beagu:level-state-updated',event=>{
    const level=event.detail?.accountLevel;
    verifiedLevel=Number.isInteger(level)&&level>=0&&level<=3?level:null;
    syncEnrollment();
    if(existingMember&&!panel.hidden)paintCurrentLevel();
  });
  window.addEventListener('beagu:participation-logged-out',()=>{
    generation++;clear();existingMember=false;hidePanel();create.disabled=true;
    // Keep the revoked capability as a tombstone: logout must not silently issue another member.
    if(get(key))void request('logout').catch(()=>{feedback.textContent='로그아웃을 다시 시도해 주세요.';}).finally(refresh);else void refresh();
  });
  window.addEventListener('storage',event=>{if([key,levelKey,memberKey].includes(event.key)){generation++;clear();hidePanel();void refresh();}});
  window.addEventListener('pagehide',()=>{generation++;clear();hidePanel();});
  window.addEventListener('pageshow',refresh);
  hidePanel();void refresh();
})();
