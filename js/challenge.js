(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const status = byId('status'), capture = byId('capture'), retry = byId('retry');
  const participantNo = byId('participantNo');
  const identityCode = byId('identityCode'), copyIdentityCode = byId('copyIdentityCode');
  const identityCopyFeedback = byId('identityCopyFeedback');
  const identityEndpoint = SUPABASE_URL + '/functions/v1/beagu-challenge-identity';
  const levelSessionKey = 'beagu-level-session-v1';
  let imageUrl = null, participant = null, personalCode = null, busy = false, accessGranted = false, certificateRefreshPending = false;
  let epoch=0, certificateRevision=0, activeSession="", boundIdentity=false, referralVerified=false;
  const verifiedTier=()=>Number(byId("challengeAccessPanel")?.getAttribute("data-challenge-verified-level")||0);
  const requiresPersonal=()=>verifiedTier()===2;
  function loggedCode(){const p=byId('challengeAccessPanel');
    if(!accessGranted||!activeSession||currentSession()!==activeSession||p?.getAttribute('data-challenge-verified-level')!=='2'||p.dataset.accountLevel==='3')return '';
    try{const saved=JSON.parse(sessionStorage.getItem('beagu-login-code-mask-v1')||'null');return saved?.token===activeSession&&saved.level===2&&typeof saved.code==='string'&&/^[A-Za-z0-9-]{8,120}$/.test(saved.code)?saved.code:'';}catch(_){return '';}
  }
  function paintLoginCode(){const target=byId('challengeLoginCode');if(!target)return;
    const code=loggedCode();target.textContent=code;
    const unavailable=byId('challengeLoginCodeUnavailable');if(unavailable)unavailable.hidden=!!code;
  }
  const currentSession=()=>{try{return localStorage.getItem(levelSessionKey)||"";}catch(_){return "";}};
  function renderMilestone(n){
    const card=byId("certificateMilestone"),title=byId("certificateMilestoneTitle");
    const medals=window.BeaguChallengeClean?.medals(n)||[];
    if(card&&title){
      title.replaceChildren(...medals.map(m=>{const el=document.createElement("span");el.className="clean-ordinal-medal "+m.kind;const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 100 110");svg.setAttribute("width","82");svg.setAttribute("height","90");svg.setAttribute("aria-hidden","true");svg.setAttribute("xmlns",ns);svg.setAttribute("font-family","Arial, sans-serif");const add=(tag,attrs,value)=>{const node=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));if(value!==undefined)node.textContent=value;svg.append(node);};const tier=n<=10?10:n<=100?100:n<=500?500:1000,special=m.kind==="special",metal=special?"#b39a5e":tier===10?"#bd963f":tier===100?"#8f7949":tier===500?"#8195a7":"#b58767",face=special?"#fff8e9":tier===500?"#edf3f8":tier===1000?"#f8eadc":"#fff3d1";if(!special)add("path",{d:"M30 65 L20 104 L42 94 L50 108 L58 94 L80 104 L70 65",fill:metal});const points=(k,r1,r2)=>Array.from({length:k*2},(_,i)=>{const a=-Math.PI/2+i*Math.PI/k,r=i%2?r2:r1;return (50+Math.cos(a)*r).toFixed(2)+","+(46+Math.sin(a)*r).toFixed(2)}).join(" ");if(special||tier===10)add("polygon",{points:points(special?4:12,46,special?35:38),fill:metal});else if(tier===100)add("polygon",{points:points(5,45,38),fill:metal});else add("circle",{cx:50,cy:46,r:43,fill:metal});add("circle",{cx:50,cy:46,r:33,fill:face,stroke:metal,"stroke-width":2});add("circle",{cx:50,cy:46,r:28,fill:"none",stroke:metal,"stroke-dasharray":"1 3"});const number=special?String(n).padStart(4,"0"):String(tier);add("text",{x:50,y:52,"text-anchor":"middle","font-size":number.length>6?11:number.length>4?15:20,"font-weight":800,fill:metal},number);if(!special){for(let i=0;i<5;i++){const y=25+i*10,edge=23+Math.abs(i-2)*2;add("ellipse",{cx:edge,cy:y,rx:2.5,ry:5,fill:metal,transform:"rotate("+(-25+i*12)+" "+edge+" "+y+")"});add("ellipse",{cx:100-edge,cy:y,rx:2.5,ry:5,fill:metal,transform:"rotate("+(25-i*12)+" "+(100-edge)+" "+y+")"});}}if(!special)add("text",{x:50,y:66,"text-anchor":"middle","font-size":8,"letter-spacing":1,fill:metal},"FIRST");const label=document.createElement("span");label.className="clean-medal-label";label.textContent=m.label;el.append(svg,label);return el;}));
      card.hidden=medals.length===0;
    }
    byId("certificate")?.classList.toggle("has-milestone",medals.some(m=>m.kind==="special"));
  }
  function invalidateImage(){certificateRevision++;capture.disabled=true;if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl=null;}
  function resetIdentity(){if(byId("togetherIdentityDetails"))byId("togetherIdentityDetails").open=false;participant=null;personalCode=null;boundIdentity=false;referralVerified=false;paintLoginCode();participantNo.textContent="순번 확인 중";identityCode.textContent="고유번호 확인 중";copyIdentityCode.disabled=true;identityCopyFeedback.textContent="";renderMilestone(null);invalidateImage();}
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
        if(byId('challengeAccessPanel')?.dataset?.accountLevel==='3')identityCode.textContent=code.slice(0,2)+'*'.repeat(code.length-2);
        else identityCode.textContent = code;
        copyIdentityCode.disabled = byId('challengeIdentityPanel')?.dataset.referralState !== 'earned';
        identityCopyFeedback.textContent = '';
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
      const link = document.createElement('a');
      link.href = imageUrl;
      link.download = '2026-배구지수-챌린지.png';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      status.textContent = '이미지 저장을 요청했습니다. 브라우저의 다운로드 목록에서 확인해 주세요.';
    } catch (_) {
      status.textContent = '이미지 저장에 실패했습니다. 다시 시도해주세요.';
    }
  });

  copyIdentityCode.addEventListener('click', async () => {
    if (byId('challengeAccessPanel')?.dataset?.accountLevel==='3'||!accessGranted || currentSession()!==activeSession || !personalCode || byId('challengeIdentityPanel')?.dataset.referralState !== 'earned') return;
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('UNAVAILABLE');
      await navigator.clipboard.writeText(personalCode);
      const confirmedLv2 = byId('challengeIdentityPanel')?.dataset.referralState === 'earned';
      identityCopyFeedback.textContent = confirmedLv2
        ? 'Lv2 참여코드를 복사했습니다. 개인적으로 보관해 주세요.'
        : '고유번호를 복사했습니다. 개인적으로 보관해 주세요.';
    } catch (_) {
      identityCopyFeedback.textContent = '복사가 지원되지 않습니다. 번호를 길게 눌러 직접 복사해 주세요.';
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
    if((requiresPersonal()&&!boundIdentity)||(!requiresPersonal()&&boundIdentity)||(requiresPersonal()&&byId('challengeAccessPanel')?.dataset.provisional==='true'&&boundIdentity)){
      epoch++;busy=false;certificateRefreshPending=false;resetIdentity();
      window.dispatchEvent(new Event('beagu:challenge-identity-reset'));
      void prepare();
    }
  }
  window.addEventListener('beagu:challenge-verified-level-changed',()=>{paintLoginCode();if(byId('challengeAccessPanel')?.dataset?.accountLevel==='3'&&personalCode){identityCode.textContent=personalCode.slice(0,2)+'*'.repeat(personalCode.length-2);copyIdentityCode.disabled=true;}refreshBoundIdentity();});
  window.addEventListener('beagu:referral-status-changed', event => {
    if(!accessGranted||currentSession()!==activeSession)return;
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

