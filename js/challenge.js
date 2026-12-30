(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const status = byId('status'), capture = byId('capture'), retry = byId('retry');
  const participantNo = byId('participantNo');
  // v2.01.59: 회원증 영역은 member-card.html로 분리되었다. challenge.html에는 없는 요소가 있으므로 null 안전하게 다룬다.
  const identityCode = byId('identityCode'), copyIdentityCode = byId('copyIdentityCode');
  const identityCopyFeedback = byId('identityCopyFeedback');
  const setText=(el,text)=>{if(el)el.textContent=text;};
  const identityEndpoint = SUPABASE_URL + '/functions/v1/beagu-challenge-identity';
  const levelSessionKey = 'beagu-level-session-v1';
  const memberSessionKey = 'beagu-member-login-session-v2'; // v2.02.33c(배치 34차): 회원증과 같이 두 저장 키를 모두 읽는다
  let imageUrl = null, imageBlob = null, participant = null, personalCode = null, busy = false, accessGranted = false, certificateRefreshPending = false;
  let epoch=0, certificateRevision=0, activeSession="", boundIdentity=false, referralVerified=false, earnedVerified=false;
  let personalVerified=false;
  // v2.02.38p(로컬 배치 45차): 자체설문 1스테이지(Lv.1 이상) 신규 개인회원의 챌린지 참여 순번(949번~) — 회원 세션으로 소유가 확인된 순번.
  let memberIdentity=false;
  const verifiedTier=()=>Number(byId("challengeAccessPanel")?.getAttribute("data-challenge-verified-level")||0);
  const requiresPersonal=()=>verifiedTier()===2;
  function loggedCode(){const p=byId('challengeAccessPanel');
    if(!accessGranted||!activeSession||currentSession()!==activeSession||p?.getAttribute('data-challenge-verified-level')!=='2'||p.dataset.accountLevel==='3'||p.dataset.provisional==='true')return '';
    return personalVerified?personalCode||'':'';
  }
  function paintLoginCode(){const target=byId('challengeLoginCode');if(!target)return;
    const code=loggedCode();target.textContent=code;
    const unavailable=byId('challengeLoginCodeUnavailable');if(unavailable)unavailable.hidden=!!code;
  }
  const currentSession=()=>{try{return localStorage.getItem(levelSessionKey)||localStorage.getItem(memberSessionKey)||"";}catch(_){return "";}};
  function renderMilestone(n){
    const card=byId("certificateMilestone"),title=byId("certificateMilestoneTitle");
    const medals=window.BeaguChallengeClean?.medals(n)||[];
    if(card&&title){
      title.replaceChildren(...medals.map(m=>window.BeaguChallengeClean.renderOrdinal(document,n,m)));
      card.hidden=medals.length===0;
    }
    byId("certificate")?.classList.toggle("has-milestone",medals.some(m=>m.kind==="special"));
  }
  function invalidateImage(){certificateRevision++;capture.disabled=true;if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl=null;imageBlob=null;}
  function resetIdentity(){participant=null;personalCode=null;personalVerified=false;boundIdentity=false;memberIdentity=false;referralVerified=false;earnedVerified=false;paintLoginCode();if(participantNo)participantNo.textContent="순번 확인 중";setText(identityCode,"고유번호 확인 중");if(copyIdentityCode)copyIdentityCode.disabled=true;setText(identityCopyFeedback,"");renderMilestone(null);invalidateImage();syncMemberCard();}
  const deadline = (promise, ms, message) => {
    let timer;
    return Promise.race([Promise.resolve(promise), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    })]).finally(() => clearTimeout(timer));
  };

  async function prepare() {
    if (!accessGranted || busy) return;
    const mine=epoch;const tokenAtStart=activeSession;
    const valid=()=>accessGranted&&epoch===mine&&currentSession()===tokenAtStart;
    busy = true;
    capture.disabled = true;
    retry.hidden = true;
    retry.textContent='다시 시도하기';
    retry.disabled = true;
    try {
      if (participant === null || personalCode === null) {
        status.textContent = '참여 순번을 확인하고 있습니다.';
        setText(identityCode,'고유번호 확인 중');
        let sessionToken = '';
        try { sessionToken = localStorage.getItem(levelSessionKey) || localStorage.getItem(memberSessionKey) || ''; } catch (_) {}
        if (!sessionToken) throw new Error('레벨1 인증이 필요합니다. 다시 인증해 주세요.');
        const personal=requiresPersonal();
        if(personal&&byId('challengeAccessPanel')?.dataset.provisional==='true')throw new Error('기존 개인 Lv.2 회원번호로 다시 인증해 주세요.');
        const response = await deadline(fetch(identityEndpoint, {
          method: 'POST', cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': sessionToken },
          body: JSON.stringify({ action: 'issue', ...(!personal&&window.beaguVisitor&&/^[a-f0-9]{64}$/.test(localStorage.getItem('beagu-referral-device-secret-v1')||'') ?
            {visitor: window.beaguVisitor,deviceSecret:localStorage.getItem('beagu-referral-device-secret-v1')} : {}) })
        }), 15000, '연결이 지연되고 있습니다. 다시 시도해주세요.');
        if (!valid()) return;
        if (response.status === 403) { const noRecord = new Error('이 회원번호에는 2026 배구지수 조사 참여 기록이 확인되지 않았어요. 2026 조사에 참여하면 참여 순번과 인증서가 생겨요. 내 회원번호와 배구공은 나의 페이지 › 회원증에서 확인해요.'); noRecord.noChallengeRecord = true; throw noRecord; }
        if (response.status === 401) throw new Error('레벨1 인증이 만료되었습니다. 다시 인증해 주세요.');
        if (!response.ok) throw new Error('고유번호 발급에 실패했습니다. 다시 시도해주세요.');
        const data = await response.json();
        if (!valid()) return;
        if((personal||requiresPersonal())&&data.lv2Access!==true&&!byId('goMemberCard'))throw new Error('개인 참여 기록의 소유자를 확인할 수 없습니다. 다시 인증해 주세요.');
        const n = Number(data.participantNo);
        const code = data.identityCode;
        const visitor = data.visitorId;
        if (typeof visitor !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(visitor)) throw new Error('참여자 확인에 실패했습니다. 다시 인증해 주세요.');
        if (!Number.isSafeInteger(n) || n < 1 ||
            typeof code !== 'string' || !/^(?:BG26-(?:[A-F0-9]{4}-){4}[A-F0-9]{4}|BG26-[A-HJ-NP-Z2-9]{6}-[A-HJ-NP-Z2-9]{6}|[A-HJ-NP-Z2-9]{10})$/.test(code)) {
          throw new Error('발급 결과를 확인하지 못했습니다. 다시 시도해주세요.');
        }
        participant = n;
        personalCode = code;
        personalVerified=data.personalCode===true;
        memberIdentity=data.memberBound===true;
        boundIdentity=data.lv2Access===true;paintLoginCode();
        participantNo.textContent = n.toLocaleString('ko-KR') + '번째';
        renderMilestone(n);
        syncMemberCard();
        // Referral display is separate from the certificate PNG and requires a validated session.
        window.dispatchEvent(new CustomEvent('beagu:identity-ready', {
          detail: { visitor, code: personalCode, bound: boundIdentity, memberBound: memberIdentity }
        }));
        if (window.BeaguChallengeProgress) await window.BeaguChallengeProgress.refresh();
      }
      if (!valid()) return;
      if(requiresPersonal()&&!memberIdentity&&(!boundIdentity||!referralVerified)){
        status.textContent='개인 추천 기록을 확인한 뒤 인증 이미지를 저장할 수 있습니다.';return;
      }
      status.textContent = '인증 이미지를 준비하고 있습니다.';
      if (typeof html2canvas !== 'function') throw new Error('이미지 기능을 불러오지 못했습니다. 페이지를 새로고침해주세요.');
      if (document.fonts) await deadline(document.fonts.ready, 10000, '글꼴 로딩이 지연되고 있습니다. 다시 시도해주세요.');
      if (!valid()) return;
      // Strictly capture only public information. Never serialize the whole page.
      const root=byId('certificate');
      if(!root || root.querySelector('#identityCode,#challengeReferralLink,#challengeReferralPanel,#challengeIdentityPanel,#challengeLoginCodePanel,#challengeLoginCode,#challengeAccessCode,#togetherCopyFallback,[data-referral-secret],input,textarea,form') ||
         (personalCode && root.textContent.includes(personalCode)) || (loggedCode() && root.textContent.includes(loggedCode())))
        throw new Error('개인 코드 노출 위험으로 인증 이미지 생성을 차단했습니다.');
      const revision=certificateRevision;
      const canvas = await deadline(html2canvas(root, {
        scale: 2, backgroundColor: '#ffffff', logging: false
      }), 20000, '이미지 생성이 지연되고 있습니다. 다시 시도해주세요.');
      const blob = await deadline(new Promise(resolve => canvas.toBlob(resolve, 'image/png')), 10000, '이미지 변환에 실패했습니다. 다시 시도해주세요.');
      if (!blob) throw new Error('이미지를 생성하지 못했습니다. 다시 시도해주세요.');
      if (!valid()||revision!==certificateRevision||(requiresPersonal()&&!memberIdentity&&(!boundIdentity||!referralVerified))) return;
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      imageBlob=blob;
      imageUrl = URL.createObjectURL(blob);
      capture.disabled = false;
      status.textContent = '';
    } catch (error) {
      if(!valid())return;
      if (participant === null) participantNo.textContent = error && error.noChallengeRecord ? '순번 없음' : '순번 조회 실패';
      if (personalCode === null && identityCode) {
        identityCode.textContent = '고유번호 발급 실패';
        if(copyIdentityCode)copyIdentityCode.disabled = true;
      }
      syncMemberCard();
      status.textContent = error.message === 'STORAGE_UNAVAILABLE'
        ? '브라우저 저장 공간을 허용한 뒤 페이지를 새로고침해주세요.'
        : error.message || '처리하지 못했습니다. 다시 시도해주세요.';
      retry.hidden = !!(error && error.noChallengeRecord);
      if(requiresPersonal()&&byId('challengeAccessPanel')?.dataset.provisional==='true')retry.textContent='개인 Lv.2 회원번호로 재인증';
      // v2.02.25: 참여 인증서 발급이 막히면(2026 챌린지 참여 기록이 확인되지 않는 회원번호 등)
      // 전용 조사 링크·유효 추천 횟수 패널이 '불러오고 있어요'에서 멈추지 않게 이유를 알린다.
      if(participant===null)window.dispatchEvent(new CustomEvent('beagu:identity-unavailable',{detail:{message:status.textContent}}));
    } finally {
      if(mine!==epoch)return;
      busy = false;
      retry.disabled = false;
      if(certificateRefreshPending && accessGranted){
        certificateRefreshPending=false;
        void prepare();
      }
    }
  }

  capture.addEventListener('click', () => {
    if (!accessGranted || !imageUrl || currentSession()!==activeSession || (requiresPersonal()&&!memberIdentity&&(!boundIdentity||!referralVerified))) return;
    try {
      // Single click: initiate clipboard PNG write and file download together,
      // without an in-page preview. Clipboard failure never blocks the download.
      const actions=window.BeaguChallengeShot?.saveAndCopy({url:imageUrl,blob:imageBlob});
      if(actions){
        const revision=certificateRevision,session=activeSession;
        const current=()=>accessGranted&&currentSession()===session&&certificateRevision===revision;
        if(current())status.textContent=actions.downloadRequested
          ?'PNG 다운로드를 요청했습니다. 이미지 클립보드 복사 결과를 확인 중입니다.'
          :'PNG 다운로드를 요청하지 못했습니다. 이미지 클립보드 복사 결과를 확인 중입니다.';
        void actions.clipboard.then(copied=>{
          if(!current())return; // Do not report success after a level/session change.
          if(actions.downloadRequested){
            status.textContent=copied
              ?'PNG 다운로드를 요청했고 인증샷 이미지를 클립보드에 복사했습니다.'
              :'PNG 다운로드를 요청했습니다. 이미지 복사는 브라우저 지원 또는 권한 설정을 확인해 주세요.';
          }else{
            status.textContent=copied
              ?'인증샷 이미지를 클립보드에 복사했습니다. PNG 다운로드는 실패했습니다.'
              :'PNG 다운로드 및 이미지 복사에 실패했습니다. 다시 시도해 주세요.';
          }
        });
        return;
      }
      const link = document.createElement('a');
      link.href = imageUrl;
      link.download = '2026-배구지수-챌린지.png';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      status.textContent = 'PNG 다운로드를 요청했습니다. 이 브라우저에서는 이미지 클립보드 복사를 이용할 수 없습니다.';
    } catch (_) {
      status.textContent = '이미지 저장에 실패했습니다. 다시 시도해주세요.';
    }
  });

  // Only export the active private card. Never capture the page or read a
  // placeholder, shared login, referral URL or masked code from its text.
  const saveMember=byId('saveMemberCard'),copyLogin=byId('copyChallengeLoginCode');
  function member(){
    const access=byId('challengeAccessPanel');
    if(!accessGranted||!activeSession||activeSession!==currentSession()||byId('challengeProtected').hidden||!verifiedTier())return null;
    const loginPanel=byId('challengeLoginCodePanel');if(!loginPanel)return null;
    const login=!loginPanel.hidden;
    const identityPanel=byId('challengeIdentityPanel');if(!identityPanel)return null;
    const earned=earnedVerified&&!login&&identityPanel.dataset.referralState==='earned';
    const code=access.dataset.accountLevel==='3'?'':login?loggedCode():personalVerified?personalCode||'':'';
    const medals=window.BeaguChallengeClean?.medals(participant).map(m=>m.label)||[];
    const colleague=byId('certificateColleagueGratitude');
    if(colleague&&!colleague.hidden&&byId('certificateColleagueTitle').textContent)medals.push(byId('certificateColleagueTitle').textContent);
    return {level:earned?2:verifiedTier(),code,login,medals};
  }
  function syncMemberCard(){
    if(!saveMember||!copyLogin)return;
    const card=member(),code=card?.code||'';
    byId('challengeIdentityPanel').dataset.personalOwned=String(Boolean(code&&!card.login));
    if(card?.login)identityCode.textContent='';
    else identityCode.textContent = code;
    copyIdentityCode.disabled=!code||card.login;
    if(code&&!card.login)copyIdentityCode.hidden=false;
    if(code&&!card.login){byId('challengeIdentityTitle').textContent='나의 Lv.'+card.level+' 회원번호';byId('challengeIdentityTag').textContent='개인 회원번호';}
    copyLogin.disabled=!code||!card.login;
    saveMember.disabled=!card;
    byId('memberCodeNotice').hidden=!!code;
    const honors=byId('memberHonors');
    honors.replaceChildren(...(card?.medals||[]).map(label=>{
      const badge=document.createElement('span');badge.textContent='🏅 '+label;return badge;
    }));
    honors.hidden=!honors.childElementCount;
    if(card)byId('togetherCurrentAuth').textContent='Lv.'+card.level;
    identityCopyFeedback.textContent='';
  }
  // Referral and login listeners update the selected panel in the same event.
  for(const type of ['beagu:challenge-access-granted','beagu:challenge-verified-level-changed','beagu:referral-status-changed','beagu:challenge-identity-reset'])
    window.addEventListener(type,()=>queueMicrotask(syncMemberCard));

  async function copyMemberCode(event){
    const card=member(),mine=epoch;
    if(!card?.code||event.currentTarget.disabled||card.login!==(event.currentTarget===copyLogin))return;
    const valid=()=>mine===epoch&&member()?.code===card.code;
    try{
      await navigator.clipboard.writeText(card.code);
      if(valid())identityCopyFeedback.textContent='회원번호를 복사했습니다. 개인적으로 보관해 주세요.';
    }catch{
      if(valid())identityCopyFeedback.textContent='복사하지 못했습니다. 회원번호를 길게 누르거나 선택해 직접 복사해 주세요.';
    }
  }
  if(copyIdentityCode)copyIdentityCode.addEventListener('click',copyMemberCode);
  if(copyLogin)copyLogin.addEventListener('click',copyMemberCode);

  function memberPng(card){
    const canvas=document.createElement('canvas'),lines=card.code.match(/.{1,24}/g)||['회원번호 없음'];
    const height=280+lines.length*38+card.medals.length*42;
    canvas.width=1200;canvas.height=height*2;
    const ctx=canvas.getContext('2d');
    ctx.scale(2,2);
    const premium=card.level===2;
    const bg=ctx.createLinearGradient(0,0,600,height);
    bg.addColorStop(0,premium?'#302049':'#153667');bg.addColorStop(1,premium?'#61388c':'#265bbb');
    ctx.fillStyle=bg;ctx.fillRect(0,0,600,height);
    const gold='#ffe09a';
    const label=(value,x,y,size,color='#fff',weight=700,font='system-ui, "Apple SD Gothic Neo", "Noto Sans CJK KR", sans-serif')=>{
      ctx.font=weight+' '+size+'px '+font;ctx.fillStyle=color;ctx.fillText(value,x,y,510);
    };
    label('BAEGU INDEX',40,54,16,gold);
    label('배구지수 회원증',40,108,34);
    label('Lv.'+card.level,478,108,30,gold);
    ctx.fillStyle='#ffffff38';ctx.fillRect(40,137,520,1);
    label('개인 회원번호',40,178,17,gold);
    lines.forEach((line,i)=>label(line,40,218+i*38,28,'#fff',700,card.code?'monospace':undefined));
    card.medals.forEach((title,i)=>{
      const y=228+lines.length*38+i*42;
      ctx.fillStyle=gold;ctx.beginPath();ctx.arc(54,y-7,12,0,2*Math.PI);ctx.fill();
      label('★',46,y-1,16,'#704614');label(title,80,y,20);
    });
    label('회원번호는 다른 사람에게 공개하지 마세요.',40,height-34,16,'#fff',500);
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG')),'image/png'));
  }
  // Reuse the existing private-card renderer for Lv0, outside the public certificate.
  window.BeaguMemberCardImage=memberPng;
  if(saveMember)saveMember.addEventListener('click',async()=>{
    const card=member(),mine=epoch;
    if(!card||saveMember.disabled)return;
    const valid=()=>mine===epoch&&JSON.stringify(member())===JSON.stringify(card);
    saveMember.disabled=true;identityCopyFeedback.textContent='회원증을 준비하고 있습니다.';
    try{
      if(document.fonts)await deadline(document.fonts.ready,5000,'FONT');
      if(!valid())return;
      const blob=await deadline(memberPng(card),10000,'PNG');
      if(!valid())return;
      const name='배구지수-회원증.png';
      if(/iPad|iPhone|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1){
        const files=[new File([blob],name,{type:'image/png'})];
        if(navigator.share&&navigator.canShare?.({files})){
          try{
            await navigator.share({files});
            if(valid())identityCopyFeedback.textContent='회원증 저장 메뉴를 닫았습니다.';
            return;
          }catch(error){
            if(!valid())return;
            if(error.name==='AbortError'){identityCopyFeedback.textContent='회원증 저장을 취소했습니다.';return;}
          }
        }
      }
      const link=document.createElement('a'),url=URL.createObjectURL(blob);
      try{link.href=url;link.download=name;link.hidden=true;document.body.append(link);link.click();}
      finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
      if(valid())identityCopyFeedback.textContent='회원증 PNG 다운로드를 요청했습니다.';
    }catch{
      if(valid())identityCopyFeedback.textContent='회원증을 저장하지 못했습니다. 다시 시도해 주세요.';
    }finally{
      if(mine===epoch)saveMember.disabled=!member();
    }
  });

  retry.addEventListener('click',()=>{
    if(requiresPersonal()&&byId('challengeAccessPanel')?.dataset.provisional==='true'){
      window.dispatchEvent(new CustomEvent('beagu:participation-open',{detail:{rebind:true,targetLevel:2}}));return;
    }
    void prepare();
  });
  // 뒤로가기로 복원되는 페이지에서는 이미지 URL을 유지합니다.
  window.addEventListener('pagehide', event => {
    if (!event.persisted && imageUrl) URL.revokeObjectURL(imageUrl);
  });
  window.addEventListener('beagu:challenge-access-revoked', () => {
    accessGranted=false;activeSession="";epoch++;busy=false;certificateRefreshPending=false;resetIdentity();
    status.textContent="";retry.hidden=true;
  });
  function refreshBoundIdentity(){
    if(!accessGranted||currentSession()!==activeSession)return;
    if((requiresPersonal()&&!boundIdentity&&!memberIdentity)||(!requiresPersonal()&&boundIdentity)||(requiresPersonal()&&byId('challengeAccessPanel')?.dataset.provisional==='true'&&boundIdentity)){
      epoch++;busy=false;certificateRefreshPending=false;resetIdentity();
      window.dispatchEvent(new Event('beagu:challenge-identity-reset'));
      void prepare();
    }
  }
  window.addEventListener('beagu:challenge-verified-level-changed',()=>{paintLoginCode();if(byId('challengeAccessPanel')?.dataset?.accountLevel==='3'&&personalCode){setText(identityCode,personalCode.slice(0,2)+'*'.repeat(personalCode.length-2));if(copyIdentityCode)copyIdentityCode.disabled=true;}refreshBoundIdentity();});
  window.addEventListener('beagu:referral-status-changed', event => {
    if(!accessGranted||currentSession()!==activeSession)return;
    if(typeof event.detail?.verified==='boolean')earnedVerified=event.detail.verified&&event.detail.level===2;
    if(event.detail?.verified===true)referralVerified=event.detail.bound===true&&boundIdentity;
    else if(event.detail?.verified===false)referralVerified=false;
    invalidateImage();
    if(busy){certificateRefreshPending=true;return;}
    void prepare();
  });
  window.addEventListener('beagu:challenge-access-granted', () => {
    const token=currentSession();
    if(!token)return;
    if(token!==activeSession){epoch++;busy=false;certificateRefreshPending=false;activeSession=token;resetIdentity();}
    else if(accessGranted&&participant!==null&&((requiresPersonal()&&!boundIdentity&&!memberIdentity)||(!requiresPersonal()&&boundIdentity)||(requiresPersonal()&&byId('challengeAccessPanel')?.dataset.provisional==='true'))){refreshBoundIdentity();return;}
    accessGranted=true;paintLoginCode();
    if(busy){certificateRefreshPending=true;return;}
    const grantEpoch=epoch;
    // Let verified access UI settle before requesting optional certificate data.
    setTimeout(()=>{
      if(!accessGranted||epoch!==grantEpoch||currentSession()!==token)return;
      void prepare();
    },0);
  });
})();

