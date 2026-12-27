(() => {
  'use strict';
  const indicator=document.getElementById('beaguLevelState');
  const current=document.getElementById('levelGuideCurrent');
  const status=document.getElementById('levelGuideStatus');
  if(!indicator || !current || !status)return;
  const cards=[...document.querySelectorAll('.beagu-level-guide-card[data-tier]')];
  const refresh=()=>{
    const raw=indicator.dataset.level;
    const tier=/^[0-3]$/.test(raw)?Number(raw):null;
    // v2.02.28s: Lv.3은 경험치 400 EXP(서버 verify 의 expLevel)로만 표시한다.
    const exp=Number(indicator.dataset.expLevel);
    const level=Number.isInteger(exp)&&exp>=3&&tier!==null?3:tier;
    current.textContent=level===null?(raw==='error'?'인증 상태 확인 불가':'인증 확인 중'):'현재 Lv.'+level;
    status.textContent=level===null?'레벨 확인 후 이용 가능한 자료가 표시됩니다.':(level>=3?'Lv.3 전용 역대 주관식 정보·댓글과 네온 회원증 디자인(네온 스매시)을 이용할 수 있습니다.':level===2?'Lv.2 공개 가능 확장자료와 학교 MBTI, 9·4 참여율, 좋아요 누르기, AI 상담을 이용할 수 있습니다.':level===1?'역대자료과 공개 가능한 2026년 상세자료를 이용할 수 있습니다.':'기본 공개자료를 이용할 수 있습니다.');
    cards.forEach(card=>{
      if(card.hidden)return;
      const tier=Number(card.dataset.tier);
      const isCurrent=level===tier;
      card.classList.toggle('is-current',isCurrent);
      const flag=card.querySelector('.beagu-level-guide-state');
      if(flag){
        flag.hidden=level===null;
        if(level!==null)flag.textContent=isCurrent?'현재 레벨':tier<level?'이용 가능':'다음 단계';
      }
    });
  };
  document.querySelector('[data-guide-auth="1"]')?.addEventListener('click',event=>{
    const badge=document.getElementById('beaguLevelState');
    if(!badge||!window.BeaguVerifyLevelSession)return;
    event.preventDefault();
    window.dispatchEvent(new CustomEvent('beagu:participation-open',{detail:{targetLevel:1}}));
  });
  window.addEventListener('beagu:level-state-updated',refresh);
  refresh();
})();
