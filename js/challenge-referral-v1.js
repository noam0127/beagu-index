(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const panel = get('challengeReferralPanel');
  const linkField = get('challengeReferralLink');
  const copyButton = get('copyChallengeReferral');
  const status = get('challengeReferralStatus');
  const progress = get('challengeReferralProgress');
  const referralCount = get('challengeReferralCount');
  const retry = get('challengeReferralRetry');
  const share = get('shareChallengeReferral'), countHint=get('challengeReferralCountHint'), meter=get('challengeMilestoneProgress');
  const fallback=get('togetherCopyFallback'),stateLabel=get('togetherReferralState');
  const title = get('challengeReferralTitle');
  const tag = get('challengeReferralTag');
  const identityPanel = get('challengeIdentityPanel');
  const identityTitle = get('challengeIdentityTitle');
  const identityTag = get('challengeIdentityTag');
  const identityReward = get('challengeIdentityReward');
  const copyIdentityCode = get('copyIdentityCode');
  const vipMedal = get('challengeVipMedal');
  const certificateLevelBanner = get('certificateLevelBanner');
  const certificate = get('certificate');
  const certificateMedal = get('certificateMedal');
  const certificateThanks = get('certificateThanks');
  if (![panel, linkField, copyButton, status, progress, title, tag, referralCount].every(Boolean)) return;
  // v2.01.59: 회원증(개인 코드 카드)이 member-card.html로 분리되어 identity 패널 요소가 없을 수 있다.
  // challenge.html에는 전용 조사 링크·유효 추천만 남으므로 identity 요소는 null 안전하게 다룬다.

  const endpoint = SUPABASE_URL + '/functions/v1/beagu-referral-link-v1';
  const sessionKey = 'beagu-level-session-v1';
  const memberSessionKey = 'beagu-member-login-session-v2';
  // v2.02.33c(배치 34차 #117·#120): 회원증과 같이 두 저장 키를 모두 읽는다(Lv.0 저장 키에 있던 승급 회원 포함).
  const tokenNow = () => { try { return localStorage.getItem(sessionKey) || localStorage.getItem(memberSessionKey) || ''; } catch (_) { return ''; } };
  const levelApi = SUPABASE_URL + '/functions/v1/beagu-level-api';
  const deviceKey = 'beagu-referral-device-secret-v1';
  let active = false;
  let generation = 0;
  let currentLink = '';
  let lastIdentity = null;
  let upgraded = false;
  let lastReferrals = 0;
  let countKnown = false;
  let lastSnapshot = '', activeToken='';
  function renderMeter(count,known=true){
    if(countHint)countHint.textContent=known?'서버 확인 완료 기준':'현재 확인 중 · 숫자 미확정';
    if(meter){if(known)meter.setAttribute('aria-valuenow',String(Math.min(1,count)));else meter.removeAttribute('aria-valuenow');meter.dataset.complete=known&&count>=1?'true':'false';}
  }
  function renderCertificateGratitude(tier,count){
    const model=window.BeaguChallengeClean;
    const view=model?.certificate(tier,count,countKnown)||{display:false,thanks:"",gold:false,title:"",icon:null};
    const colleagues=get("certificateColleagues"),number=get("certificateColleagueCount"),web=get("challengeReferralThanks");
    if(colleagues)colleagues.hidden=!view.display;
    if(number)number.textContent=view.display?view.count.toLocaleString("ko-KR")+"명":"";
    if(certificateThanks){certificateThanks.hidden=!view.display;certificateThanks.textContent=view.thanks;certificateThanks.dataset.gold=String(view.gold);}const symbol=get("certificateColleagueGratitude");if(symbol){symbol.hidden=!view.display;symbol.dataset.gold=String(view.gold);}const colleagueTitle=get("certificateColleagueTitle");if(colleagueTitle)colleagueTitle.textContent=view.display?view.title:"";const iconPath=get("certificateColleagueIconPath");if(iconPath)iconPath.setAttribute("d",view.icon?.path||"");if(symbol)symbol.dataset.tone=view.icon?.tone||"";if(colleagues)colleagues.dataset.gold=String(view.gold);const root=get("certificate");if(root)root.classList.toggle("clean-with-colleagues",view.display);
    if(web){web.hidden=!countKnown;web.textContent=countKnown?(model?.thanks(count)||""):"";}
  }
  function clearUnverifiedGratitude(){
    if(!countKnown)return;
    countKnown=false;lastSnapshot="";
    if(get("missionCount"))get("missionCount").textContent="";
    referralCount.textContent="확인 중";renderMeter(lastReferrals,false);
    renderCertificateGratitude(Number(certificate?.dataset.level),lastReferrals);
    window.dispatchEvent(new CustomEvent("beagu:referral-status-changed",{detail:{verified:false}}));
  }
  function renderState(earned,count=lastReferrals) {
    upgraded = earned === true;
    // Verified Lv.2 login can show its visual tier, but cannot activate a
    // separate personal code without a server-confirmed referral.
    const verifiedLoginLevel=Number(get('challengeAccessPanel')?.getAttribute?.('data-challenge-verified-level') || get('challengeAccessPanel')?.getAttribute?.('data-auth-level') || 0);
    const premiumVisual=upgraded || verifiedLoginLevel>=2;
    const account3=verifiedLoginLevel===2&&get('challengeAccessPanel')?.dataset?.accountLevel==='3';
    const visualTier=premiumVisual?2:1;
    if(document.body)document.body.dataset.challengeTier=String(visualTier);
    // An actual Lv.2 login always shows the entered-code membership card.
    // A Lv.1 session upgraded through verified referrals may retain its earned card.
    let upgradedFromLv1=false;
    try{const saved=JSON.parse(sessionStorage.getItem('beagu-login-code-mask-v1')||'null');upgradedFromLv1=saved?.token===activeToken&&saved.level===1;}catch(_){}
    const steps=get('courtLevels');
    const current=account3?3:verifiedLoginLevel>=2||upgraded?2:verifiedLoginLevel===1?1:0;
    // v2.02.33c(배치 34차 · 석담님 지시 #117): 초대 한도 표시(3회·15회·30회) 삭제 — 초대 한도 없음.
    if(steps){
      Array.from(steps.children).forEach((step,i)=>{
        step.dataset.state=i<current?'달성':i===current?'현재':'잠금';
        step.querySelector('span').textContent=step.dataset.state;
      });
      get('missionCount').textContent=countKnown&&Number.isInteger(count)?'('+count+'명 / 목표 1명)':'';
    }
    const loginCard=verifiedLoginLevel>=2&&(account3||!upgraded||!upgradedFromLv1);
    if(identityPanel)identityPanel.hidden=loginCard;
    const loginPanel=get('challengeLoginCodePanel');if(loginPanel)loginPanel.hidden=!loginCard;
    const benefits=get('togetherBenefitsTitle'),list=get('togetherBenefitsList');
    if(benefits&&list){benefits.textContent='Lv.2 전용 혜택';
      const items=['확장 학교 상세자료 열람','최신 조사자료 열람','행정동 공동주택 평균 공시가격 열람'];
      list.replaceChildren(...items.map(item=>{const li=document.createElement('li');li.textContent=item;return li;}));}
    if(identityPanel){identityPanel.classList.toggle('is-lv2', upgraded);identityPanel.dataset.referralState = upgraded ? 'earned' : 'pending';}
    if(identityTitle)identityTitle.textContent = upgraded ? '추천으로 발급된 개인 Lv.2 회원번호' :
      premiumVisual ? 'Lv.2 회원번호 확인 중' : 'Lv.2 회원번호(비활성)';
    if(identityTag)identityTag.textContent = upgraded ? '✓ Lv.2 인증 완료' :
      premiumVisual ? 'Lv.2 로그인 완료 · 개인 코드 미확정' : '승급 대기';
    if(certificateLevelBanner)certificateLevelBanner.textContent = 'Lv.'+visualTier+' 챌린지 달성';
    if(certificate)certificate.dataset.level = String(visualTier);
    const medalTitle=certificateMedal?.querySelector?.('strong');if(medalTitle)medalTitle.textContent='LV.2 CHALLENGE HONOR';
    if(stateLabel){stateLabel.hidden=!!currentLink&&count<1&&verifiedLoginLevel<2&&!upgraded;stateLabel.textContent=verifiedLoginLevel>=2?'Lv.2 인증 완료':upgraded?'Lv.2 회원번호 활성화 · 회원증에서 확인':!currentLink?'추천 확인 중':count>=1?'권한 활성화 확인 중':'';}
    if(meter)meter.hidden=premiumVisual;
    if(copyIdentityCode){copyIdentityCode.hidden = account3||!upgraded;copyIdentityCode.disabled = account3||!upgraded || !lastIdentity;}
    if(vipMedal)vipMedal.hidden=!upgraded;
    if(certificateMedal)certificateMedal.hidden=true;
    renderCertificateGratitude(visualTier,count);
    if(identityReward){identityReward.hidden = !upgraded;identityReward.textContent = upgraded
      ? '🏅 공식 Lv.2 회원번호가 활성화되었습니다. 함께해 주셔서 감사합니다.'
      : '';}
    if(copyIdentityCode)copyIdentityCode.textContent = '회원번호 복사하기';

    // Invitation links must remain visible and copyable after promotion.
    title.textContent = '나의 전용 조사 링크';
    tag.textContent = '링크 공유하기';
    referralCount.textContent = countKnown ? count.toLocaleString('ko-KR') + '건' : '확인 중';
    panel.dataset.state = upgraded ? 'earned' : 'pending';
    linkField.value = currentLink;
    linkField.setAttribute('aria-label', '내 전용 조사 링크');
    copyButton.textContent = '링크 복사';
    renderMeter(count,countKnown);
    if(share){share.hidden=!currentLink;share.disabled=!currentLink;}
  }
  function reset() {
    ++generation;
    currentLink = '';
    linkField.value = '';
    linkField.hidden = true;
    copyButton.hidden = true;
    copyButton.disabled = true;
    progress.textContent = '';progress.hidden=true;
    if(fallback){fallback.hidden=true;fallback.value='';}
    lastReferrals=0;lastSnapshot='';countKnown=false;
    if(retry)retry.hidden=true;
    renderState(false,0);
    referralCount.textContent = '확인 중';renderMeter(0,false);
    status.textContent = '전용 조사 링크를 불러오고 있어요.';
  }
  function deviceSecret() {
    const existing = localStorage.getItem(deviceKey);
    if (existing && /^[a-f0-9]{64}$/.test(existing)) return existing;
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const created = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(deviceKey, created);
    return created;
  }
  async function load(detail) {
    if (!active) return;
    const seq = ++generation;
    const token = tokenNow();
    if (!/^[a-f0-9]{64}$/.test(token)||token!==activeToken) return;
    if (!detail || typeof detail.visitor !== 'string' ||
        typeof detail.code !== 'string') return;
    const personal=Number(get('challengeAccessPanel')?.getAttribute('data-challenge-verified-level')||0)===2;
    if(personal&&detail.bound!==true){reset();lastIdentity=null;return;}
    lastIdentity = {visitor: detail.visitor, code: detail.code, bound: detail.bound===true};
    if (!upgraded) status.textContent = '추천 현황 확인 중이에요.';
    try {
      const response = await fetch(endpoint, {
        method: 'POST', cache: 'no-store',
        headers: {'Content-Type': 'application/json', 'X-Beagu-Session': token},
        body: JSON.stringify({
          action: 'issue', visitor: detail.visitor, identityCode: detail.code,
          ...(!detail.bound?{deviceSecret:(()=>{try{return deviceSecret();}catch{return '';}})()}:{})
        })
      });
      if (!active || seq !== generation || tokenNow()!==token) return;
      const payload = await response.json().catch(() => ({}));
      if (!active || seq !== generation || tokenNow()!==token) return;
      if (response.status === 503 && payload.error === 'REFERRAL_NOT_READY') {
        if(detail.bound===true){reset();window.dispatchEvent(new CustomEvent('beagu:referral-status-changed',{detail:{verified:false}}));}
        else clearUnverifiedGratitude();
        status.textContent = '설문 연결을 확인 중이에요.';
        if(retry)retry.hidden=false;
        return;
      }
      if (!response.ok) {const error=Error(payload.error || 'UNAVAILABLE');error.status=response.status;throw error;}
      if (typeof payload.link !== 'string' ||
          !/^https:\/\/baeguindex\.com\/survey\.html\?ref=[a-f0-9]{64}$/.test(payload.link))
        throw Error('INVALID_LINK');
      const rawCount=payload.validReferrals;
      if(typeof rawCount!=='number'||!Number.isSafeInteger(rawCount)||rawCount<0)throw Error('INVALID_REFERRAL_COUNT');
      const count=rawCount;
      if(detail.bound===true&&(Number(payload.level)!==2||payload.provisional!==true||count<1||typeof payload.shortLink!=='string'||!/^https:\/\/baeguindex\.com\/r\/#[A-Za-z0-9_-]{8}$/.test(payload.shortLink)))throw Error('UNVERIFIED_PERSONAL_REFERRAL');
      if(Number(get('challengeAccessPanel')?.getAttribute('data-challenge-verified-level')||0)===2&&!detail.bound)return;
      currentLink = typeof payload.shortLink === 'string' &&
        /^https:\/\/baeguindex\.com\/r\/#[A-Za-z0-9_-]{8}$/.test(payload.shortLink)
        ? payload.shortLink : payload.link;
      linkField.hidden = false;
      if(retry)retry.hidden=true;
      copyButton.hidden = false;
      copyButton.disabled = false;

      // Only a server-approved, credited referral can upgrade the PERSONAL CODE.
      // A link visit, self-declared level, or incomplete payload cannot do so.
      const promoted = Number(payload.level) === 2 &&
        count >= 1 && payload.provisional === true;
      const newlyPromoted = promoted && !upgraded && !detail.bound;
      lastReferrals=count;countKnown=true;
      renderState(promoted,count);
      if (newlyPromoted) window.dispatchEvent(new Event('beagu:level-state-change'));
      if(!active||seq!==generation||tokenNow()!==token)return;
      progress.hidden=true;
      progress.textContent = promoted?'Lv.2 달성 · 누적 유효 추천 '+count.toLocaleString('ko-KR')+'건':'유효한 추천 '+count.toLocaleString('ko-KR')+' / 1건 · '+(count>=1?'활성화 확인 중':'1건부터 Lv.2 활성화');
      const snapshot=(detail.bound?'bound:':'device:')+(promoted?'2':'1')+':'+count;
      if(snapshot!==lastSnapshot){
        lastSnapshot=snapshot;
        window.dispatchEvent(new CustomEvent('beagu:referral-status-changed',
          {detail:{level:promoted?2:1,validReferrals:count,verified:true,bound:detail.bound===true}}));
      }
      const loginLevel = Number(get('challengeAccessPanel')?.getAttribute('data-auth-level') || 0);
      status.textContent = promoted
        ? 'Lv.2 회원번호와 전용 조사 링크가 확인되었습니다.'
        : loginLevel >= 2
          ? '동료의 설문 참여가 확인되면 추천이 누적됩니다.'
          : '동료에게 링크를 보내 1명 이상 참여하면 Lv.2로 레벨업됩니다.';
    } catch (error) {
      if (!active || seq !== generation || tokenNow()!==token) return;
      if(error?.status===401||error?.status===403||detail.bound===true){reset();window.dispatchEvent(new CustomEvent('beagu:referral-status-changed',{detail:{verified:false}}));}
      else {if(countHint&&lastSnapshot)countHint.textContent='마지막으로 확인된 실적 · 새로고침 필요';clearUnverifiedGratitude();}
      if(retry)retry.hidden=false;
      if(error?.status===403)status.textContent=detail.bound?'개인 추천 기록의 소유자를 확인하지 못했습니다. 회원번호를 다시 인증해 주세요.':'소유자 확인에 실패했습니다. 처음 코드를 발급받은 브라우저에서 확인하거나 저장 설정을 확인해 주세요.';
      else if(error?.status===401)status.textContent='인증이 만료되었습니다. 다시 인증한 뒤 링크를 확인해 주세요.';
      else status.textContent='전용 조사 링크를 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요.';
    }
  }
  retry?.addEventListener('click',()=>{if(active&&lastIdentity)void load(lastIdentity)});
  copyButton.addEventListener('click', async () => {
    if (!active || !currentLink || tokenNow()!==activeToken) return;
    try {
      await navigator.clipboard.writeText(currentLink);
      status.textContent = '전용 조사 링크를 복사했습니다.';
    } catch (_) {
      linkField.focus();
      linkField.select();
      status.textContent = '링크를 선택했습니다. 직접 복사해 주세요.';
    }
  });
  share?.addEventListener('click',async()=>{
    if(!active||!currentLink||tokenNow()!==activeToken)return;
    const url=currentLink,token=activeToken;
    const stillCurrent=()=>active&&currentLink===url&&activeToken===token&&tokenNow()===token;
    const text='2026 배구지수 조사에 함께해 주세요!\n\n선생님들의 참여로 전국 초등학교의 근무환경을 함께 기록하고 있습니다.\n\n아래 링크를 통해 조사에 참여하실 수 있습니다.\n\n'+url;
    try{
      if(!navigator.clipboard?.writeText)throw Error('UNAVAILABLE');
      await navigator.clipboard.writeText(text);
      if(!stillCurrent())return;
      status.textContent='공유 문구를 복사했습니다.';
      if(fallback){fallback.value='';fallback.hidden=true;}
    }catch(_){
      if(!stillCurrent())return;
      if(fallback){fallback.value=text;fallback.hidden=false;fallback.focus();fallback.select();}
      status.textContent='공유 문구를 선택했습니다. 직접 복사해 주세요.';
    }
  });
  window.addEventListener('beagu:challenge-access-granted', () => {const token=tokenNow();if(token!==activeToken){lastIdentity=null;activeToken=token;reset();}active=true;renderState(upgraded,lastReferrals);});
  window.addEventListener('beagu:challenge-access-revoked', () => {
    active = false; activeToken=''; lastIdentity = null; reset();
  });
  window.addEventListener('beagu:challenge-verified-level-changed',()=>{
    if(!active||tokenNow()!==activeToken)return;
    const before=certificate?.dataset.level;
    renderState(upgraded,lastReferrals);
    if(before!==certificate?.dataset.level)window.dispatchEvent(new Event('beagu:referral-status-changed'));
  });
  window.addEventListener('beagu:challenge-identity-reset',()=>{lastIdentity=null;reset();});
  // v2.02.38p(로컬 배치 45차): 자체설문 1스테이지(Lv.1 이상) 신규 개인회원도 챌린지 참여 순번(949번~)을 받는다.
  //  이 회원에게는 레거시 추천 프로필(challenge_referral_profiles)이 없으므로, 예전처럼 회원번호 기반 설문 초대 링크
  //  (beagu-level-api referral_code → participate.html?ref=CODE)를 「나의 전용 조사 링크」로 보여 준다.
  function showMemberIdentityInvite(token) {
    ++generation;
    currentLink='';lastSnapshot='';countKnown=false;lastReferrals=0;
    if(linkField){linkField.value='';linkField.hidden=true;}
    if(copyButton){copyButton.hidden=true;copyButton.disabled=true;}
    if(share){share.hidden=true;share.disabled=true;}
    if(progress){progress.hidden=true;progress.textContent='';}
    if(retry)retry.hidden=true;
    if(countHint)countHint.textContent='';
    if(meter){meter.hidden=true;meter.removeAttribute('aria-valuenow');}
    if(stateLabel){stateLabel.hidden=true;stateLabel.textContent='';}
    referralCount.textContent='—';
    panel.dataset.state='member_link';
    const seq=generation;
    if (token === activeToken && /^[a-f0-9]{64}$/.test(token)) {
      status.textContent = '회원번호 설문 초대 링크를 준비하고 있어요.';
      void loadMemberInvite(token).then((code) => {
        if (!active || seq !== generation || tokenNow() !== token) return;
        if (code) { showMemberInvite(code); return; }
        status.textContent='전용 조사 링크를 만들지 못했어요. 회원증에서 내 초대 링크를 확인해 주세요.';
      });
      return;
    }
    status.textContent='전용 조사 링크를 만들지 못했어요. 회원증에서 내 초대 링크를 확인해 주세요.';
  }
  window.addEventListener('beagu:identity-ready', e => {
    const d=e.detail||{};
    if (d.memberBound===true) { if (!active) return; showMemberIdentityInvite(tokenNow()); return; }
    void load(d);
  });
  // v2.02.25: 2026 챌린지 참여 기록을 확인할 수 없는 회원번호면 참여 인증서 발급이 막힌다(403 등).
  // 그때 링크·추천 횟수가 '불러오고 있어요'/'확인 중'에서 멈추지 않도록 이유와 다음 길을 보여 준다.
  // v2.02.33c(배치 34차 #117·#120): 2026 챌린지 참여 기록(레거시 visitor·identity)이 없는 개인 회원도
  // 회원증과 같은 회원번호 기반 설문 초대 링크(beagu-level-api referral_code)를 「나의 전용 조사 링크」로 받는다.
  async function loadMemberInvite(token) {
    try {
      const res = await fetch(levelApi, {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': token },
        body: JSON.stringify({ action: 'referral_code', issue: true })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || data.ok === false) return '';
      const code = typeof data.code === 'string' ? data.code : '';
      return /^[A-HJ-NP-Z2-9]{10}$/.test(code) ? code : '';
    } catch (_) { return ''; }
  }
  function showMemberInvite(code) {
    currentLink = 'https://baeguindex.com/participate.html?ref=' + encodeURIComponent(code);
    linkField.value = currentLink;
    linkField.hidden = false;
    copyButton.hidden = false;
    copyButton.disabled = false;
    if (share) { share.hidden = false; share.disabled = false; }
    if (retry) retry.hidden = true;
    panel.dataset.state = 'member_link';
    status.textContent = '동료가 이 링크로 2026 조사에 참여하면 유효 추천으로 확인돼요.';
  }
  window.addEventListener('beagu:identity-unavailable', () => {
    if(!active)return;
    ++generation;
    currentLink='';lastSnapshot='';countKnown=false;lastReferrals=0;
    if(linkField){linkField.value='';linkField.hidden=true;}
    if(copyButton){copyButton.hidden=true;copyButton.disabled=true;}
    if(share){share.hidden=true;share.disabled=true;}
    if(progress){progress.hidden=true;progress.textContent='';}
    if(retry)retry.hidden=true;
    if(countHint)countHint.textContent='';
    if(meter){meter.hidden=true;meter.removeAttribute('aria-valuenow');}
    if(stateLabel){stateLabel.hidden=true;stateLabel.textContent='';}
    referralCount.textContent='—';
    panel.dataset.state='unavailable';
    const token = tokenNow();
    const seq = generation;
    if (token === activeToken && /^[a-f0-9]{64}$/.test(token)) {
      status.textContent = '회원번호 설문 초대 링크를 준비하고 있어요.';
      void loadMemberInvite(token).then((code) => {
        if (!active || seq !== generation || tokenNow() !== token) return;
        if (code) { showMemberInvite(code); return; }
        status.textContent='이 회원번호로는 2026 챌린지 참여 기록을 확인할 수 없어 전용 조사 링크를 만들 수 없어요. 2026 조사에 참여한 회원번호로 인증하시거나, 회원증에서 내 초대 링크를 확인해 주세요.';
      });
      return;
    }
    status.textContent='이 회원번호로는 2026 챌린지 참여 기록을 확인할 수 없어 전용 조사 링크를 만들 수 없어요. 2026 조사에 참여한 회원번호로 인증하시거나, 회원증에서 내 초대 링크를 확인해 주세요.';
  });
  window.addEventListener('focus', () => {
    if (active && lastIdentity) void load(lastIdentity);
  });
  document.addEventListener('visibilitychange', () => {
    if (active && lastIdentity && !document.hidden) void load(lastIdentity);
  });
  setInterval(() => {
    if (active && lastIdentity && !document.hidden) void load(lastIdentity);
  }, 60000);
  reset();
})();
