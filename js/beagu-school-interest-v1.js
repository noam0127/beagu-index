/* Public NEW at Lv.0; verified rank shifts at Lv.1+. No activity counts. Home rotates
 * the existing top 10 by 3 seconds; all rows come from the official API. */
(() => {
  'use strict';
  const root=document.getElementById('beaguInterest');
  if(!root||root.dataset.interestInitialized==='true')return;
  const carousel=root.dataset.interestCarousel==='true';
  const topTen=root.dataset.interestTopTen==='true'||root.dataset.interestTopFive==='true';
  const list=root.querySelector('[data-interest-list]');
  const message=root.querySelector('[data-interest-status]');
  const more=root.querySelector('[data-interest-more]');
  if(!list||!message||(!carousel&&!topTen&&!more))return;
  root.dataset.interestInitialized='true';
  const endpoint='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-school-interest-v1';
  const key='beagu-level-session-v1';
  const idPattern=/^[0-9]{7}$/;
  let schools=[],expanded=false,activeIndex=0,requestId=0,lastLoadedAt=0,lastToken='';
  const getToken=()=>{try{return verifiedLevel()>=1?(localStorage.getItem(key)||localStorage.getItem('beagu-member-login-session-v2')||''):''}catch(_){return ''}};
  const el=(tag,cls='',value)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(value!==undefined)node.textContent=String(value);
    return node;
  };
  const valid=row=>row&&idPattern.test(String(row.school_id||''))&&
    typeof row.school_name==='string'&&row.school_name.length>0&&row.school_name.length<=120;
  const verifiedLevel=()=>{
    const level=document.getElementById('beaguLevelState')?.dataset.level;
    return level==='1'||level==='2'?Number(level):0;
  };
  const destination=school=>'school-report.html?school_id='+encodeURIComponent(school.school_id);
  let hasPresentedRanking=false;
  let pendingLoad=null;
  const rankingDay=()=>Math.floor((Date.now()+32400000)/86400000);
  let activeDay=rankingDay();
  function resetDay(){
    const next=rankingDay();if(next===activeDay)return false;
    activeDay=next;++requestId;pendingLoad?.controller.abort();pendingLoad=null;
    schools=[];activeIndex=0;expanded=false;lastLoadedAt=0;hasPresentedRanking=false;
    return true;
  }
  function render(animate=false){
    resetDay();
    list.replaceChildren();
    const visible=carousel?(schools.length?[schools[activeIndex%schools.length]]:[]):
      (topTen||expanded?schools:schools.slice(0,5));
    for(const school of visible){
      const item=el('li','beagu-interest-item');
      const link=el('a','beagu-interest-link');
      link.href=destination(school);
      link.setAttribute('aria-label',school.school_name+' 학교 상세페이지 보기');
      const rank=el('span','beagu-interest-rank',schools.indexOf(school)+1);
      const detail=el('span','beagu-interest-school');
      const displayName=root.dataset.interestHome==='true'?school.school_name.replace(/초등학교$/u,'초'):school.school_name;
      const region=el('small','',school.region||'');
      detail.append(el('strong','',displayName),region);
      link.append(rank,detail);
      const mark=window.BeaguRankingSnapshot?.rankMeta(school,lastToken===getToken()&&!!lastToken&&verifiedLevel()>=1);
      if(mark){const tag=el('span','beagu-interest-change '+mark.kind,mark.text);tag.setAttribute('aria-label',mark.label);if(root.dataset.interestHome==='true'){region.append(tag);}else{link.append(tag);}link.setAttribute('aria-label',school.school_name+' 학교 상세페이지 보기 · '+mark.label);}
      link.addEventListener('click',event=>{
        const level=verifiedLevel();
        const source=root.dataset.interestHome==='true'?(level===2?'search-lv2':level===1?'search-lv1':'search'):(carousel?'home-rising':'search-rising');
        window.BeaguSearchTelemetry?.selected(String(school.school_id),level,source,event);
      });
      if(animate===true&&!carousel&&topTen&& !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){
        item.classList.add('beagu-rank-arrival');
        item.style.setProperty('--beagu-rank-delay',String((schools.indexOf(school))*60)+'ms');
      }
      item.append(link);window.BeaguHonorUI?.historicalList(item,String(school.school_id),verifiedLevel());list.append(item);
      if(root.dataset.interestHome==='true'&&topTen)window.BeaguHonorUI?.publicListTrophies(item,String(school.school_id));
      else window.BeaguHonorUI?.listTrophies(item,String(school.school_id),verifiedLevel(),verifiedLevel);
    }
    message.hidden=schools.length>0;
    if(!schools.length)message.textContent='오늘 집계된 학교가 아직 없습니다.';
    if(more){
      more.hidden=schools.length<=5;
      more.textContent=expanded?'접기':'TOP 10 전체보기';
    }
  }
  if(more)more.addEventListener('click',()=>{expanded=!expanded;render()});
  function request(token,signal){
    const headers={'Content-Type':'application/json'};
    if(token)headers['X-Beagu-Session']=token;
    return fetch(endpoint,{method:'POST',cache:'no-store',headers,body:'{}',signal});
  }
  async function load({force=false,quiet=false,animate=true}={}){
    if(resetDay())render();
    const token=getToken();
    if(!force&&token===lastToken&&Date.now()-lastLoadedAt<2700000)return;
    const level=verifiedLevel();
    // Join only an in-flight read for the same session and visible authorization level.
    if(pendingLoad&&pendingLoad.token===token&&pendingLoad.level===level)return;
    const seq=++requestId;
    pendingLoad?.controller.abort();
    const controller=new AbortController();
    pendingLoad={token,level,controller};
    const timeout=setTimeout(()=>controller.abort(),12000);
    if(!quiet||!schools.length){
      if(!quiet)list.replaceChildren();
      message.hidden=false;
      message.textContent='실시간 급상승 학교를 확인하는 중입니다.';
    }
    try{
      const snapshot=window.BeaguRankingSnapshot?await window.BeaguRankingSnapshot.read(token):null;
      let result;
      if(snapshot)result={rising:snapshot.schools};
      else{const response=await request('',controller.signal);if(!response.ok)throw Error('RANKING_UNAVAILABLE');result=await response.json();}
      if(resetDay()){render();if(shouldRefresh())void load({force:true});return;}
      if(seq!==requestId||getToken()!==token)return;
      const seen=new Set();
      schools=(Array.isArray(result.rising)?result.rising:[]).filter(row=>{if(!valid(row)||seen.has(String(row.school_id)))return false;seen.add(String(row.school_id));return true;}).slice(0,10).map(row=>({school_id:String(row.school_id),school_name:row.school_name,region:typeof row.region==='string'?row.region.slice(0,60):'',is_new:snapshot!==null&&row.is_new===true,...(snapshot&&token&&Number.isInteger(row.rank_shift)?{rank_shift:row.rank_shift}:{})}));
      activeIndex=activeIndex%Math.max(1,schools.length);
      lastToken=token;lastLoadedAt=Date.now();
      const present=shouldRefresh()&&schools.length>0;
      render(present&&(animate||!hasPresentedRanking));
      if(present)hasPresentedRanking=true;
    }catch(_){
      if(resetDay()){render();if(shouldRefresh())void load({force:true});return;}
      if(seq!==requestId)return;
      if(schools.length&&quiet){
        schools=schools.map(({school_id,school_name,region})=>({school_id,school_name,region}));
        list.querySelectorAll('.beagu-interest-change').forEach(n=>n.remove());
        list.querySelectorAll('.beagu-interest-link').forEach((n,i)=>{const school=carousel?schools[activeIndex%schools.length]:schools[i];if(school)n.setAttribute('aria-label',school.school_name+' 학교 상세페이지 보기');});
        message.hidden=false;
        message.textContent='급상승 학교를 새로 불러오지 못했습니다.';
      }else{
        schools=[];list.replaceChildren();
        message.hidden=false;
        message.textContent='급상승 학교를 불러오지 못했습니다. 다시 확인해 주세요.';
      }
    }finally{
      clearTimeout(timeout);
      if(seq===requestId)pendingLoad=null;
    }
  }
  const shouldRefresh=()=>!document.hidden&&!root.hidden;
  setInterval(()=>{if(shouldRefresh())void load({force:true,quiet:true})},2700000);
  window.BeaguRankingSnapshot?.scheduleDayReset(()=>{if(resetDay())render();if(shouldRefresh())void load({force:true});});
  if(carousel){
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;
    if(!reduced)setInterval(()=>{
      if(!shouldRefresh()||schools.length<2||root.contains(document.activeElement)||
         root.matches(':hover'))return;
      activeIndex=(activeIndex+1)%schools.length;render();
    },3000);
  }
  document.addEventListener('visibilitychange',()=>{if(shouldRefresh())void load()});
  window.addEventListener('focus',()=>{if(shouldRefresh())void load()});
  window.addEventListener('beagu:level-state-updated',()=>{render();if(getToken()!==lastToken)void load({force:true,quiet:true,animate:false});});
  window.addEventListener('beagu:level-state-change',()=>{lastLoadedAt=0;render();void load({force:true,quiet:true,animate:false})});
  window.addEventListener('pageshow',event=>{if(event.persisted){lastLoadedAt=0;void load({force:true})}});
  void load();
})();
