/* First visit covers the main tasks. Manual replay walks all visible menu rows.
 * Shared route keys keep labels, icons and spotlight targets in sync on every page. */
(function(){
'use strict';
if(window.self!==window.top)return;
var KEY='beagu_first_visit_tour_v1';
var menu=window.BeaguSchoolMenu;
if(!menu||new URLSearchParams(location.search).get('home_embed')==='1')return;
var copy={
 home:['어느 학교가 궁금하세요?', '학교 이름으로 검색하거나 추천 카드에서 관심 가는 학교를 골라 보세요.'],
 region:['지역부터 정해 보세요', '시도와 교육지원청을 차례로 고르면 그 안의 학교를 볼 수 있어요.'],
 compare:['후보를 나란히 비교해 보세요', '학교끼리 또는 지역끼리 같은 연도와 항목을 골라 차이를 살펴보세요.'],
 chat:['볼리에게 질문해 보세요', '학교나 지역이 궁금할 때 AI 볼리에게 물어보세요. 중요한 수치는 학교 카드에서도 확인해 주세요.'],
 ask:['우리 학교 이야기를 들려주세요', '설문 기간에 학교를 선택하고 선생님이 직접 겪은 교직문화에 대해 답해 주세요.'],
 stats:['어떤 결과가 나왔을까요?', '연도별 설문 결과와 지역별 참여 현황을 확인해 보세요.'],
 report:['교직문화 이야기를 읽어 보세요', '설문 자료를 해석한 글과 국내외 연구를 주제별로 읽을 수 있어요.'],
 member:['회원증은 메뉴 맨 위에 있어요', '회원증을 열어 내 레벨과 회원 정보를 확인하세요.'],
 recent:['관심 있는 학교를 다시 찾으세요', '최근 본 곳과 좋아요를 누른 곳, 구독한 학교를 한곳에서 볼 수 있어요.'],
 guide:['설명이 다시 필요할 때', '이용 방법과 자료 해석 기준을 확인하세요. ‘메뉴 안내 다시 보기’를 누르면 모든 메뉴를 짚어 드려요.'],
 more:['다른 기능은 여기에 있어요', '더보기를 펼치면 참여 인증과 동료 초대, 미니게임, 훈장과 순위, 학교 유형, 상점이 나와요.'],
 challenge:['참여 인증과 동료 초대', '설문 참여를 인증하거나 동료 선생님을 초대할 수 있어요.'],
 play:['잠깐 쉬어 가세요', '선생님배구 등 원하는 게임을 골라 즐겨 보세요.'],
 honor:['훈장과 순위를 확인하세요', '학교가 받은 훈장과 게임 순위를 볼 수 있어요.'],
 mbti:['학교마다 분위기가 달라요', '학교 유형은 재미로 참고해 주세요. 학교를 고를 때는 설문 결과도 함께 살펴보세요.'],
 store:['모은 배구공을 사용해 보세요', '배구공으로 이용할 수 있는 아이템을 둘러보세요.']
};
var STEPS=[];
var state={open:false,index:0,el:null,lastFocus:null,timer:null,menuTimer:null,openedDrawer:false,phase:'',targetEl:null,
 replay:false,saved:new Map(),frame:0};
function getNav(){
 return document.querySelector('#beaguPocketDrawer[open] [data-school-menu]')||
  document.querySelector('#beagu-primary-nav[data-school-menu], #bollySideMenu[data-school-menu], #beaguPocketDrawer [data-school-menu]');
}
function stepsFor(nav,replay){
 if(!nav)return [];
 var keys=['home','region','compare','chat','ask','stats','report'];
 if(replay)keys.push('member','recent');
 keys.push('guide','more');
 if(replay)keys.push(...menu.extra);
 return keys.filter(key=>{
  var item=nav.querySelector('[data-school-route="'+key+'"]');
  return item&&!item.hidden&&item.style.display!=='none';
 }).map(key=>({...menu.byKey[key],title:copy[key][0],body:copy[key][1]}));
}
function stored(){try{return localStorage.getItem(KEY);}catch(e){return null;}}
function remember(reason){try{localStorage.setItem(KEY,JSON.stringify({done:true,closedAt:new Date().toISOString(),step:state.index,reason:reason||'done'}));}catch(e){}}
/* 모바일 안내는 서랍이 실제로 있고 메뉴가 모바일 배치일 때만이다 — 데스크탑에서 남은 서랍 하나로
   카드가 모바일 배치(하단 중앙)로 떨어지지 않도록 메뉴와 같은 판정(BeaguMobileLayout)을 함께 본다. */
function isMobile(){if(!pocketDialog())return false;try{return (window.BeaguMobileLayout||window.matchMedia('(max-width: 768px)')).matches;}catch(e){return true;}}
function reduced(){try{return window.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){return false;}}
function svg(path){var ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','2');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');var p=document.createElementNS(ns,'path');p.setAttribute('d',path);s.appendChild(p);return s;}
function visible(el){if(!el||!el.getBoundingClientRect)return false;var r=el.getBoundingClientRect();if(r.width<=0||r.height<=0)return false;try{var cs=window.getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden')return false;}catch(e){}return true;}
function pocketToggle(){return document.getElementById('beagu-pocket-toggle')||document.getElementById('bollyMenuToggle');}
function pocketDialog(){return document.getElementById('beaguPocketDrawer');}
function findMenuLink(step){
 var nav=getNav();
 if(!nav)return null;
 var more=nav.querySelector('.bsm-more'),scroll=nav.closest('.beagu-pocket-panel')||nav;
 if(!state.saved.has(nav))state.saved.set(nav,{more:more.open,top:scroll.scrollTop,scroll:scroll});
 more.open=step.key==='more'||menu.extra.includes(step.key);
 var t=nav.querySelector('[data-school-route="'+step.key+'"]');
 if(!visible(t))return null;
 var r=t.getBoundingClientRect(),box=scroll.getBoundingClientRect();
 var top=box.top+nav.querySelector('.bsm-head').offsetHeight+5;
 var bottom=Math.min(box.bottom,window.innerHeight)-6;
 if(step.key==='member'||step.key==='home')scroll.scrollTop=0;
 else if(r.top<top)scroll.scrollTop+=Math.floor(r.top-top);
 else if(r.bottom>bottom)scroll.scrollTop+=Math.ceil(r.bottom-bottom);
 return t;
}
function openPocket(){
 var t=pocketToggle(),dlg=pocketDialog();
 if(!t||!dlg||dlg.open)return false;
 try{t.click();}catch(e){}
 if(dlg.open)state.openedDrawer=true;
 return !!dlg.open;
}
function closePocket(){
 var dlg=pocketDialog();
 if(state.openedDrawer&&dlg&&dlg.open)dlg.querySelector('.bsm-close').click();
 state.openedDrawer=false;
}
function build(){
 var layer=document.createElement('dialog');layer.className='beagu-tour-layer';layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-labelledby','beaguTourTitle');layer.setAttribute('aria-describedby','beaguTourBody');
 var backdrop=document.createElement('div');backdrop.className='beagu-tour-backdrop';
 var spot=document.createElement('div');spot.className='beagu-tour-spot';spot.setAttribute('aria-hidden','true');
 var arrow=document.createElement('div');arrow.className='beagu-tour-arrow';arrow.setAttribute('aria-hidden','true');arrow.hidden=true;arrow.appendChild(svg('M5 12h14M13 6l6 6-6 6'));
 var card=document.createElement('div');card.className='beagu-tour-card';
 var close=document.createElement('button');close.type='button';close.className='beagu-tour-close';close.setAttribute('aria-label','메뉴 안내 닫기');close.title='닫기';close.textContent='×';
 var head=document.createElement('div');head.className='beagu-tour-head';
 var ic=document.createElement('span');ic.className='beagu-tour-icon';
 var stepLabel=document.createElement('span');stepLabel.className='beagu-tour-step';
 var stop=document.createElement('p');stop.className='beagu-tour-stop';stop.setAttribute('role','note');
 var title=document.createElement('h2');title.id='beaguTourTitle';title.className='beagu-tour-title';
 var body=document.createElement('p');body.className='beagu-tour-body';body.id='beaguTourBody';body.setAttribute('aria-live','polite');
 var lead=document.createElement('p');lead.className='beagu-tour-lead';lead.hidden=true;
 head.appendChild(ic);head.appendChild(stepLabel);
 var dots=document.createElement('div');dots.className='beagu-tour-dots';dots.setAttribute('aria-hidden','true');
 var foot=document.createElement('div');foot.className='beagu-tour-foot';
 var skip=document.createElement('button');skip.type='button';skip.className='beagu-tour-btn beagu-tour-skip';skip.textContent='건너뛰기';
 var prev=document.createElement('button');prev.type='button';prev.className='beagu-tour-btn beagu-tour-prev';prev.textContent='이전';
 var next=document.createElement('button');next.type='button';next.className='beagu-tour-btn beagu-tour-next';
 var nav=document.createElement('div');nav.className='beagu-tour-nav';nav.appendChild(prev);nav.appendChild(next);
 foot.appendChild(skip);foot.appendChild(dots);foot.appendChild(nav);
 card.appendChild(close);card.appendChild(head);card.appendChild(stop);card.appendChild(title);card.appendChild(body);card.appendChild(lead);card.appendChild(foot);
 layer.appendChild(backdrop);layer.appendChild(spot);layer.appendChild(arrow);layer.appendChild(card);
 return {layer:layer,backdrop:backdrop,spot:spot,arrow:arrow,card:card,close:close,icon:ic,stepLabel:stepLabel,stop:stop,title:title,body:body,lead:lead,dots:dots,skip:skip,prev:prev,next:next};
}
function placeArrow(r,cr){
 var el=state.el,arrow=el.arrow;
 var vw=window.innerWidth,vh=window.innerHeight,S=30,gap=10;
 var tcx=r.left+r.width/2,tcy=r.top+r.height/2,x,y,rot,show=true;
 if(cr.t>=r.bottom-2){rot=-90;x=tcx-S/2;y=r.bottom+gap;}            /* 카드가 아래 → 대상 아래에서 위를 가리킨다 */
 else if(cr.b<=r.top+2){rot=90;x=tcx-S/2;y=r.top-gap-S;}          /* 카드가 위 → 대상 위에서 아래를 가리킨다 */
 else if(cr.l>=r.right-2){rot=180;x=r.right+gap;y=tcy-S/2;}         /* 카드가 오른쪽 → 왼쪽을 가리킨다 */
 else if(cr.r<=r.left+2){rot=0;x=r.left-gap-S;y=tcy-S/2;}          /* 카드가 왼쪽 → 오른쪽을 가리킨다 */
 else{show=false;}
 if(!show){arrow.hidden=true;return;}
 x=Math.max(4,Math.min(vw-S-4,x));y=Math.max(4,Math.min(vh-S-4,y));
 arrow.hidden=false;arrow.style.left=Math.round(x)+'px';arrow.style.top=Math.round(y)+'px';arrow.style.transform='rotate('+rot+'deg)';
}
function place(){
 if(!state.el)return;
 var el=state.el,t=state.targetEl;
 var vw=window.innerWidth,vh=window.innerHeight;
 if(!t){el.spot.hidden=el.arrow.hidden=true;el.card.classList.remove('has-spot','is-mobile');return;}
 var r=t.getBoundingClientRect(),pad=3;
 el.spot.hidden=false;
 el.spot.style.left=Math.round(r.left-pad)+'px';el.spot.style.top=Math.round(r.top-pad)+'px';
 el.spot.style.width=Math.round(r.width+pad*2)+'px';el.spot.style.height=Math.round(r.height+pad*2)+'px';
 el.card.classList.add('has-spot');
 var side=vw-r.right>=346&&state.phase!=='menu';
 var left=!side&&state.phase!=='menu'&&r.left>=346; /* 데스크탑에서 대상이 오른쪽에 있어도 모바일 카드로 떨어뜨리지 않고 왼쪽에 둔다 */
 var cw=Math.min(360,side?vw-r.right-58:left?r.left-58:vw-24);
 var cl=side?r.right+46:left?r.left-cw-46:(vw-cw)/2,ct=0;
 var below=vh-r.bottom>=r.top;
 el.card.classList.toggle('is-mobile',!side&&!left);
 el.card.style.width=cw+'px';
 el.card.style.maxHeight=Math.max(80,(side||left)?vh-24:Math.max(r.top,vh-r.bottom)-56)+'px';
 var ch=el.card.offsetHeight;
 if(side||left)ct=Math.max(12,Math.min(vh-ch-12,r.top+r.height/2-ch/2));
 else ct=below?Math.max(r.bottom+44,vh-12-ch):Math.min(12,r.top-ch-44);
 el.card.style.left=Math.round(cl)+'px';
 el.card.style.top=Math.max(0,Math.round(ct))+'px';
 placeArrow(r,{l:cl,t:ct,r:cl+cw,b:ct+ch});
}
function paint(){
 if(!state.el)return;
 var el=state.el,mob=isMobile(),old=STEPS[state.index];
 STEPS=stepsFor(getNav(),state.replay);
 if(!STEPS.length){close(true);return;}
 var idx=STEPS.findIndex(s=>s.key===old?.key);
 state.index=idx<0?Math.min(state.index,STEPS.length-1):idx;
 var step=STEPS[state.index];
 el.icon.replaceChildren(menu.icon(step.key==='member'?'card':step.key));
 el.stepLabel.textContent=(state.index+1)+' / '+STEPS.length+' · '+step.label;
 el.title.textContent=step.title;
 el.body.textContent=step.body;
 el.next.textContent=state.index===STEPS.length-1?'마치기':'다음';
 el.prev.disabled=el.prev.hidden=state.index===0;
 el.stop.textContent=mob?'안내창 바깥을 누르면 안내가 끝나요':'Esc를 누르거나 안내창 바깥을 클릭하면 끝나요';
 el.stop.classList.toggle('is-mobile',mob);
 el.lead.hidden=state.phase!=='menu';
 if(!el.lead.hidden)el.lead.textContent='☰ 메뉴를 열어 드릴게요';
 if(el.dots.children.length!==STEPS.length){
  el.dots.replaceChildren(...STEPS.map(()=>document.createElement('span')));
 }
 Array.from(el.dots.children).forEach((dot,i)=>{dot.className='beagu-tour-dot'+(i===state.index?' is-current':(i<state.index?' is-done':''));});
 state.targetEl=state.phase==='menu'?pocketToggle():findMenuLink(step);
 if(!state.targetEl){close(true);return;}
 el.card.scrollTop=0;
 place();
}
function go(delta){
 var n=state.index+delta;
 if(n<0||n>=STEPS.length)return;
 state.index=n;
 if(state.phase==='menu')openMenuThenStep();else paint();
 state.el?.next.focus({preventScroll:true});
}
function finish(reason){
 if(!state.open)return;
 remember(reason);close(true);
}
function close(restoreFocus){
 clearTimeout(state.menuTimer);state.menuTimer=null;
 if(!state.el)return;
 window.cancelAnimationFrame(state.frame);
 state.saved.forEach((saved,nav)=>{
  if(!nav.isConnected)return;
  nav.querySelector('.bsm-more').open=saved.more;
  saved.scroll.scrollTop=saved.top;
 });
 state.saved.clear();
 window.removeEventListener('keydown',onKey,true);
 window.removeEventListener('resize',onResize);
 var layer=state.el.layer;
 try{if(layer.open)layer.close();}catch(e){}
 if(layer.parentNode)layer.parentNode.removeChild(layer);
 state.el=null;state.open=false;state.phase='';state.targetEl=null;
 document.documentElement.removeAttribute('data-beagu-tour-open');
 closePocket();
 if(restoreFocus&&state.lastFocus&&state.lastFocus.focus){try{state.lastFocus.focus({preventScroll:true});}catch(e){}}
 state.lastFocus=null;
}
function onResize(){
 window.cancelAnimationFrame(state.frame);
 state.frame=window.requestAnimationFrame(()=>{
  if(!state.open)return;
  if(isMobile()&&!pocketDialog().open){state.phase='menu';openMenuThenStep();}
  else{state.phase='';paint();}
 });
}
function onKey(e){
 if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish('escape');return;}
 if(e.key==='ArrowRight'){e.preventDefault();if(state.index<STEPS.length-1)go(1);else finish('done');return;}
 if(e.key==='ArrowLeft'){e.preventDefault();go(-1);return;}
 if(e.key==='Tab'&&state.el){var f=state.el.card.querySelectorAll('button:not([disabled])');if(f.length){var first=f[0],last=f[f.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}
}
/* 모바일: ① 메뉴 버튼(☰ 메뉴)을 실제로 눌러 서랍을 연 뒤 ② 우리 레이어를 다시 서랍 위(top layer)로 올려
   메뉴 항목을 스포트라이트한다. (먼저 연 모달이 top layer 아래로 가므로 순서를 지킨다.) */
function openMenuThenStep(){
 if(!state.open||state.phase!=='menu'||!state.el)return;
 clearTimeout(state.menuTimer);
 var layer=state.el.layer;
 if(layer.open)layer.close();
 if(!openPocket()){close(true);return;}
 layer.showModal();
 state.phase='';
 paint();
 state.el?.next.focus({preventScroll:true});
}
function open(reopen){
 if(state.open)return;
 state.index=0;
 state.replay=!!reopen;
 STEPS=stepsFor(getNav(),state.replay);
 if(!STEPS.length)return;
 var el=build();state.el=el;state.open=true;
 state.lastFocus=document.activeElement;
 el.layer.addEventListener('click',function(e){if(e.target&&e.target.closest&&e.target.closest('.beagu-tour-card'))return;finish('backdrop');});
 el.layer.addEventListener('cancel',function(e){e.preventDefault();finish('escape');});
 el.close.addEventListener('click',function(){finish('close');});
 el.skip.addEventListener('click',function(){finish('skip');});
 el.prev.addEventListener('click',function(){go(-1);});
 el.next.addEventListener('click',function(){if(state.index===STEPS.length-1)finish('done');else go(1);});
 document.body.appendChild(el.layer);
 document.documentElement.setAttribute('data-beagu-tour-open','1');
 window.addEventListener('keydown',onKey,true);
 window.addEventListener('resize',onResize);
 try{if(el.layer.showModal)el.layer.showModal();else el.layer.setAttribute('open','');}catch(e){try{el.layer.setAttribute('open','');}catch(_){}}
 var mob=isMobile(),tgl=pocketToggle(),dlg=pocketDialog();
 if(mob&&tgl&&dlg&&!dlg.open){
  state.phase='menu';
  paint();
  clearTimeout(state.menuTimer);
  state.menuTimer=window.setTimeout(function(){state.menuTimer=null;openMenuThenStep();},reduced()?100:650);
 }else{
  state.phase='';
  paint();
 }
 try{el.close.focus({preventScroll:true});}catch(e){}
}
var attempts=0;
function auto(){
 if(state.open)return;
 if(stored())return;
 var dlg=document.querySelector('dialog[open]');
 if(dlg&&attempts<40){ /* 다른 안내 팝업이 열려 있으면 끝날 때까지 잠시 기다립니다. */
  attempts++;
  state.timer=window.setTimeout(function(){state.timer=null;auto();},700);
  return;
 }
 if(dlg)return;
 if(document.visibilityState==='hidden'){window.addEventListener('visibilitychange',function once(){if(document.visibilityState==='visible'){window.removeEventListener('visibilitychange',once);auto();}});return;}
 open(false);
}
function start(){
 if(window.BeaguFirstVisitTour)return;
 window.BeaguFirstVisitTour={open:function(){open(true);},close:function(){close(false);},get steps(){return state.open?STEPS.slice():stepsFor(getNav(),true);}};
 document.addEventListener('click',function(e){
  var t=e.target&&e.target.closest?e.target.closest('button[data-beagu-tour-open]'):null;
  if(!t)return;e.preventDefault();open(true);
 });
 if(stored())return;
 // 첫 화면이 자리 잡은 뒤에 조용히 안내를 띄웁니다.
 state.timer=window.setTimeout(function(){state.timer=null;auto();},900);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
