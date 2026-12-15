(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const status = byId('status'), capture = byId('capture'), retry = byId('retry');
  const participantNo = byId('participantNo');
  const identityCode = byId('identityCode'), copyIdentityCode = byId('copyIdentityCode');
  const identityCopyFeedback = byId('identityCopyFeedback');
  const identityEndpoint = SUPABASE_URL + '/functions/v1/beagu-challenge-identity';
  const levelSessionKey = 'beagu-level-session-v1';
  let imageUrl = null, imageBlob = null, participant = null, personalCode = null, busy = false, accessGranted = false, certificateRefreshPending = false;
  let epoch=0, certificateRevision=0, activeSession="", boundIdentity=false, referralVerified=false, earnedVerified=false;
  const verifiedTier=()=>Number(byId("challengeAccessPanel")?.getAttribute("data-challenge-verified-level")||0);
  const requiresPersonal=()=>verifiedTier()===2;
  // A private Lv.1 code is read from the verified server session only.
  // It is held in page memory, never written into browser storage.
  let lv1MemberCode='',lv1MemberStatus='idle',lv1MemberSerial=0,lv1ClaimRetried=false;
  function clearLv1MemberCode(){lv1MemberSerial++;lv1MemberCode='';lv1MemberStatus='idle';lv1ClaimRetried=false;}
  async function refreshLv1MemberCode(){
    if(!accessGranted||verifiedTier()!==1||!activeSession||activeSession!==currentSession()||document.hidden)return;
    if(lv1MemberStatus==='loading'||lv1MemberStatus==='ready'||lv1MemberStatus==='unavailable')return;
    const serial=++lv1MemberSerial,token=activeSession;
    lv1MemberStatus='loading';paintLoginCode();
    const valid=()=>serial===lv1MemberSerial&&accessGranted&&!document.hidden&&verifiedTier()===1&&activeSession===token&&currentSession()===token;
    try{
      // Existing referral device secret is a cryptographic proof, not a UUID
      // alone. Do not generate or change it here.
      let proof={};try{const secret=localStorage.getItem('beagu-referral-device-secret-v1'),visitor=window.beaguVisitor;if(/^[a-f0-9]{64}$/.test(secret||'')&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(visitor||''))proof={visitor,deviceSecret:secret};}catch(_){}
      const response=await deadline(fetch(SUPABASE_URL+'/functions/v1/beagu-level-api',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Beagu-Session':token},body:JSON.stringify({action:'lv1_personal_member_code',...proof})}),10000,'MEMBER_CODE_TIMEOUT');
      if(!valid())return;
      if(!response.ok)throw Error('MEMBER_CODE_UNAVAILABLE');
      const result=await response.json();
      if(!valid())return;
      if(result.available===true&&typeof result.code==='string'&&/^[A-Za-z0-9-]{8,120}$/.test(result.code)){lv1MemberCode=result.code;lv1MemberStatus='ready';}
      else{lv1MemberCode='';lv1MemberStatus='unavailable';}
    }catch(_){if(valid()){lv1MemberCode='';lv1MemberStatus='error';}}
    if(valid()){paintLoginCode();syncMemberCard();if(lv1MemberStatus==='unavailable'&&lv1ClaimRetried==='pending'){lv1ClaimRetried=true;lv1MemberStatus='idle';void refreshLv1MemberCode();}}
  }
  function loggedCode(){const p=byId('challengeAccessPanel');
    if(accessGranted&&activeSession&&currentSession()===activeSession&&verifiedTier()===1&&!document.hidden)return lv1MemberCode;
    if(!accessGranted||!activeSession||currentSession()!==activeSession||p?.getAttribute('data-challenge-verified-level')!=='2'||p.dataset.accountLevel==='3'||p.dataset.provisional==='true')return '';
    try{const saved=JSON.parse(sessionStorage.getItem('beagu-login-code-mask-v1')||'null');return saved?.token===activeSession&&saved.level===2&&typeof saved.code==='string'&&/^[A-Za-z0-9-]{8,120}$/.test(saved.code)?saved.code:'';}catch(_){return '';}
  }
  function paintLoginCode(){const target=byId('challengeLoginCode');if(!target)return;
    const code=loggedCode();target.textContent=code;
    const unavailable=byId('challengeLoginCodeUnavailable'),panel=byId('challengeLoginCodePanel'),tier=verifiedTier();
    panel?.classList.toggle('is-lv2',tier===2);
    byId('challengeLoginCodeTitle').textContent=tier===1?'나의 Lv.1 참여코드':'나의 Lv.2 참여코드';
    const label=panel?.querySelector('.challenge-identity-tag');if(label)label.textContent='✓ Lv.'+(tier===1?1:2)+' 인증 완료';
    if(unavailable){unavailable.hidden=!!code;unavailable.textContent=tier===1
      ?lv1MemberStatus==='loading'?'개인 참여코드를 확인하고 있습니다.':lv1MemberStatus==='error'?'개인 참여코드 확인에 실패했습니다. 새로고침하여 다시 시도해 주세요.':'현재 인증 또는 기존 기기의 인증정보에서 개인 참여코드를 확인할 수 없습니다. 공통 참여코드는 표시하지 않습니다. 기존 개인 참여코드가 있다면 해당 코드로 인증해 주세요.'
      :'이전에 입력한 코드는 확인할 수 없습니다. 필요할 때 로그아웃 후 참여코드로 인증하면 표시됩니다.';}
  }
  const currentSession=()=>{try{return localStorage.getItem(levelSessionKey)||"";}catch(_){return "";}};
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
  function resetIdentity(){clearLv1MemberCode();participant=null;personalCode=null;boundIdentity=false;referralVerified=false;earnedVerified=false;paintLoginCode();participantNo.textContent="순번 확인 중";identityCode.textContent="고유번호 확인 중";copyIdentityCode.disabled=true;identityCopyFeedback.textContent="";renderMilestone(null);invalidateImage();syncMemberCard();}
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
        status.textContent = '참여 순번과 고유번호를 확인하고 있습니다.';
        identityCode.textContent = '고유번호 확인 중';
        let sessionToken = '';
        try { sessionToken = localStorage.getItem(levelSessionKey) || ''; } catch (_) {}
        if (!sessionToken) throw new Error('레벨1 인증이 필요합니다. 다시 인증해 주세요.');
        const personal=requiresPersonal();
        if(personal&&byId('challengeAccessPanel')?.dataset.provisional==='true')throw new Error('기존 개인 Lv.2 참여코드로 다시 인증해 주세요.');
        const response = await deadline(fetch(identityEndpoint, {
          method: 'POST', cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': sessionToken },
          body: JSON.stringify({ action: 'issue', ...(!personal&&window.beaguVisitor ? {visitor: window.beaguVisitor} : {}) })
        }), 15000, '연결이 지연되고 있습니다. 다시 시도해주세요.');
        if (!valid()) return;
        if (response.status === 401 || response.status === 403) throw new Error('레벨1 인증이 만료되었습니다. 다시 인증해 주세요.');
        if (!response.ok) throw new Error('고유번호 발급에 실패했습니다. 다시 시도해주세요.');
        const data = await response.json();
        if (!valid()) return;
        if((personal||requiresPersonal())&&data.lv2Access!==true)throw new Error('개인 참여 기록의 소유자를 확인할 수 없습니다. 다시 인증해 주세요.');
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
        boundIdentity=data.lv2Access===true;paintLoginCode();
        participantNo.textContent = n.toLocaleString('ko-KR') + '번째';
        renderMilestone(n);
        syncMemberCard();
        // Referral display is separate from the certificate PNG and requires a validated session.
        window.dispatchEvent(new CustomEvent('beagu:identity-ready', {
          detail: { visitor, code: personalCode, bound: boundIdentity }
        }));
        if (window.BeaguChallengeProgress) await window.BeaguChallengeProgress.refresh();
      }
      if (!valid()) return;
      if(requiresPersonal()&&(!boundIdentity||!referralVerified)){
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
      if (!valid()||revision!==certificateRevision||(requiresPersonal()&&(!boundIdentity||!referralVerified))) return;
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      imageBlob=blob;
      imageUrl = URL.createObjectURL(blob);
      capture.disabled = false;
      status.textContent = '';
    } catch (error) {
      if(!valid())return;
      if (participant === null) participantNo.textContent = '순번 조회 실패';
      if (personalCode === null) {
        identityCode.textContent = '고유번호 발급 실패';
        copyIdentityCode.disabled = true;
      }
      syncMemberCard();
      status.textContent = error.message === 'STORAGE_UNAVAILABLE'
        ? '브라우저 저장 공간을 허용한 뒤 페이지를 새로고침해주세요.'
        : error.message || '처리하지 못했습니다. 다시 시도해주세요.';
      retry.hidden = false;
      if(requiresPersonal()&&byId('challengeAccessPanel')?.dataset.provisional==='true')retry.textContent='개인 Lv.2 참여코드로 재인증';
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
    if (!accessGranted || !imageUrl || currentSession()!==activeSession || (requiresPersonal()&&(!boundIdentity||!referralVerified))) return;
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
    const login=!byId('challengeLoginCodePanel').hidden;
    const earned=earnedVerified&&!login&&byId('challengeIdentityPanel').dataset.referralState==='earned';
    const code=access.dataset.accountLevel==='3'?'':login?loggedCode():earned?personalCode||'':'';
    const medals=window.BeaguChallengeClean?.medals(participant).map(m=>m.label)||[];
    const colleague=byId('certificateColleagueGratitude');
    if(colleague&&!colleague.hidden&&byId('certificateColleagueTitle').textContent)medals.push(byId('certificateColleagueTitle').textContent);
    return {level:earned?2:verifiedTier(),code,login,medals};
  }
  function syncMemberCard(){
    if(!saveMember||!copyLogin)return;
    paintLoginCode();const card=member(),code=card?.code||'';
    if(card?.login)identityCode.textContent='';
    else identityCode.textContent = code;
    copyIdentityCode.disabled=!code||card.login;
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
      if(valid())identityCopyFeedback.textContent='참여코드를 복사했습니다. 개인적으로 보관해 주세요.';
    }catch{
      if(valid())identityCopyFeedback.textContent='복사하지 못했습니다. 참여코드를 길게 누르거나 선택해 직접 복사해 주세요.';
    }
  }
  copyIdentityCode.addEventListener('click',copyMemberCode);
  copyLogin.addEventListener('click',copyMemberCode);

  function memberPng(card){
    const canvas=document.createElement('canvas'),lines=card.code.match(/.{1,24}/g)||['참여코드 없음'];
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
    label('개인 참여코드',40,178,17,gold);
    lines.forEach((line,i)=>label(line,40,218+i*38,28,'#fff',700,card.code?'monospace':undefined));
    card.medals.forEach((title,i)=>{
      const y=228+lines.length*38+i*42;
      ctx.fillStyle=gold;ctx.beginPath();ctx.arc(54,y-7,12,0,2*Math.PI);ctx.fill();
      label('★',46,y-1,16,'#704614');label(title,80,y,20);
    });
    label('참여코드는 다른 사람에게 공개하지 마세요.',40,height-34,16,'#fff',500);
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG')),'image/png'));
  }
  saveMember.addEventListener('click',async()=>{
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
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){clearLv1MemberCode();paintLoginCode();syncMemberCard();}
    else void refreshLv1MemberCode();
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
    if((requiresPersonal()&&!boundIdentity)||(!requiresPersonal()&&boundIdentity)||(requiresPersonal()&&byId('challengeAccessPanel')?.dataset.provisional==='true'&&boundIdentity)){
      epoch++;busy=false;certificateRefreshPending=false;resetIdentity();
      window.dispatchEvent(new Event('beagu:challenge-identity-reset'));
      void prepare();
    }
  }
  window.addEventListener('beagu:challenge-verified-level-changed',()=>{clearLv1MemberCode();paintLoginCode();void refreshLv1MemberCode();if(byId('challengeAccessPanel')?.dataset?.accountLevel==='3'&&personalCode){identityCode.textContent=personalCode.slice(0,2)+'*'.repeat(personalCode.length-2);copyIdentityCode.disabled=true;}refreshBoundIdentity();});
  window.addEventListener('beagu:referral-status-changed', event => {
    if(!accessGranted||currentSession()!==activeSession)return;
    if(typeof event.detail?.verified==='boolean')earnedVerified=event.detail.verified&&event.detail.level===2;
    // Successful referral setup may have just registered the existing device
    // proof. Recheck at most once; neither a failed nor unverified event can authorize.
    if(verifiedTier()===1&&event.detail?.verified===true&&!lv1ClaimRetried){
      if(lv1MemberStatus==='loading')lv1ClaimRetried='pending';
      else if(lv1MemberStatus==='unavailable'){lv1ClaimRetried=true;lv1MemberStatus='idle';void refreshLv1MemberCode();}
    }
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
    else if(accessGranted&&participant!==null&&((requiresPersonal()&&!boundIdentity)||(!requiresPersonal()&&boundIdentity)||(requiresPersonal()&&byId('challengeAccessPanel')?.dataset.provisional==='true'))){refreshBoundIdentity();return;}
    accessGranted=true;paintLoginCode();void refreshLv1MemberCode();
    if(busy){certificateRefreshPending=true;return;}
    const grantEpoch=epoch;
    // Let verified access UI settle before requesting optional certificate data.
    setTimeout(()=>{
      if(!accessGranted||epoch!==grantEpoch||currentSession()!==token)return;
      void prepare();
    },0);
  });
})();

