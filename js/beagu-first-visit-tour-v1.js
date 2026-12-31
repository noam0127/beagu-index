/* 첫 방문 선생님을 위한 메뉴 둘러보기 (스포트라이트 안내 · v2.02.44 로컬 후보).
   - 처음 방문한 브라우저에서 한 번만 자동으로 열립니다(localStorage 'beagu_first_visit_tour_v1').
   - 언제든 「화면 둘러보기」([data-beagu-tour-open])로 다시 열 수 있습니다.
   - 안내가 제어권을 갖고 화면을 조작해 보여 줍니다:
     · 모바일(≤768px): 「☰ 메뉴」 버튼을 실제로 눌러 메뉴(서랍)를 연 뒤, 메뉴 항목을 하나씩 스포트라이트 + 화살표로 짚습니다.
     · 데스크탑: #beagu-primary-nav 의 실제 메뉴 항목(브랜드 로고 제외)을 하나씩 짚습니다.
     · 메뉴가 없는 화면(index.html·school-qa.html)은 화면의 제목(h1)을 짚습니다.
   - Esc·화면 탭(바깥 클릭)·×·건너뛰기·마치기 어느 것이든 즉시 닫히고, 연 메뉴는 닫습니다. */
(function(){
'use strict';
if(window.self!==window.top)return;
var KEY='beagu_first_visit_tour_v1';
var STEPS=[
 {key:'chat',href:'index.html',label:'기본대화 · 둘러보기',title:'학교 이야기가 시작되는 곳',
  body:'볼리와 대화하며 학교·지역을 묻고 찾아볼 수 있어요. 「둘러보기」에서는 추천 카드로 학교와 지역을 가볍게 둘러봐요.',
  icon:'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'},
 {key:'region',href:'region-finder.html',label:'지역찾기',title:'시·도 또는 소속 교육지원청으로 찾는 학교',
  body:'시·도 또는 소속 교육지원청을 고르면 그 지역 학교를 한눈에 찾아볼 수 있어요.',
  icon:'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'},
 {key:'compare',href:'statistics.html',label:'지역·학교비교',title:'두 학교를 나란히 놓고 보는 곳',
  body:'지역과 학교를 골라 지표와 연도를 나란히 놓고 비교해 볼 수 있어요.',
  icon:'M3 4h7v16H3zM14 4h7v16h-7z'},
 {key:'stats',href:'survey.html',label:'참여통계',title:'함께 참여한 기록을 보는 곳',
  body:'조사 참여 현황과 지역별 통계를 함께 살펴볼 수 있어요.',
  icon:'M3 21h18M6 17V9m6 8V3m6 14v-6'},
 {key:'report',href:'culture-reports.html',label:'리포트',title:'함께 읽는 교직문화 게시판',
  body:'배구지수가 쓴 교직문화 이야기와 함께 읽을 연구, 실전 가이드를 한 게시판에서 볼 수 있어요.',
  icon:'M5 3h14v18H5zM8 7h8M8 11h8M8 15h5'},
 {key:'guide',href:'guide.html',label:'안내',title:'사용법과 자료 해석 기준을 모은 곳',
  body:'배구지수 사용법, 자료 공개 기준, 자주 묻는 질문을 상황에 맞게 찾아볼 수 있어요.',
  icon:'M12 11v6M12 7h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0'},
 {key:'play',href:'games.html',label:'플레이 · 챌린지 · 명예의 전당',title:'가볍게 쉬어 가는 곳',
  body:'선생님배구로 한 판 즐기거나, 챌린지와 명예의 전당에서 참여 기록을 훈장으로 남겨 볼 수 있어요.',
  icon:'M6 6h12a4 4 0 0 1 4 4v6a3 3 0 0 1-5 2l-3-2h-4l-3 2a3 3 0 0 1-5-2v-6a4 4 0 0 1 4-4zM8 9v6m-3-3h6m5-1h.01m3 3h.01'}
];
var state={open:false,index:0,el:null,lastFocus:null,timer:null,menuTimer:null,openedDrawer:false,phase:'',targetEl:null};
function stored(){try{return localStorage.getItem(KEY);}catch(e){return null;}}
function remember(reason){try{localStorage.setItem(KEY,JSON.stringify({done:true,closedAt:new Date().toISOString(),step:state.index,reason:reason||'done'}));}catch(e){}}
function isMobile(){try{return window.matchMedia('(max-width: 768px)').matches;}catch(e){return window.innerWidth<=768;}}
function reduced(){try{return window.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch(e){return false;}}
function svg(path){var ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','2');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');var p=document.createElementNS(ns,'path');p.setAttribute('d',path);s.appendChild(p);return s;}
function visible(el){if(!el||!el.getBoundingClientRect)return false;var r=el.getBoundingClientRect();if(r.width<=0||r.height<=0)return false;try{var cs=window.getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden')return false;}catch(e){}return true;}
function pocketToggle(){return document.getElementById('beagu-pocket-toggle');}
function pocketDialog(){return document.getElementById('beaguPocketDrawer');}
function isBrand(a){return !!(a&&a.classList&&(a.classList.contains('beagu-unified-brand')||a.classList.contains('beagu-menu-brand')||a.classList.contains('beagu-pocket-brand')));}
/* 실제 메뉴 항목: 열린 모바일 서랍 안 → 데스크탑 사이드바(#beagu-primary-nav) 순으로 찾는다.
   brand(href=index.html) 링크는 메뉴 항목이 아니므로 건너뛴다. */
function findMenuLink(step){
 var dlg=pocketDialog();
 if(dlg&&dlg.open){var d=dlg.querySelectorAll('a[href]');for(var i=0;i<d.length;i++){var a=d[i];if(!isBrand(a)&&a.getAttribute('href')===step.href&&visible(a))return a;}}
 var nav=document.getElementById('beagu-primary-nav');
 if(nav){
  var links=nav.querySelectorAll('a[href]');var j;
  for(j=0;j<links.length;j++){var b=links[j];if(!isBrand(b)&&b.getAttribute('href')===step.href&&visible(b))return b;}
  if(step.key==='stats'){for(j=0;j<links.length;j++){var c=links[j];if(!isBrand(c)&&c.getAttribute('href')==='survey.html'&&visible(c))return c;}}
 }
 return null;
}
/* 메뉴가 없는 화면(index.html·school-qa.html)에서 짚을 화면 요소: 보이는 첫 제목. */
function findPageElement(){
 var list=document.querySelectorAll('main h1, h1');
 for(var i=0;i<list.length;i++){var h=list[i];if(!visible(h))continue;var cls=String(h.className||'');if(/sr-only|visually-hidden/.test(cls))continue;return h;}
 return null;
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
 if(state.openedDrawer&&dlg&&dlg.open){try{dlg.close();}catch(e){}}
 state.openedDrawer=false;
}
function build(){
 var layer=document.createElement('dialog');layer.className='beagu-tour-layer';layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-labelledby','beaguTourTitle');
 var backdrop=document.createElement('div');backdrop.className='beagu-tour-backdrop';
 var spot=document.createElement('div');spot.className='beagu-tour-spot';spot.setAttribute('aria-hidden','true');
 var arrow=document.createElement('div');arrow.className='beagu-tour-arrow';arrow.setAttribute('aria-hidden','true');arrow.hidden=true;arrow.appendChild(svg('M5 12h14M13 6l6 6-6 6'));
 var card=document.createElement('div');card.className='beagu-tour-card';
 var close=document.createElement('button');close.type='button';close.className='beagu-tour-close';close.setAttribute('aria-label','둘러보기 닫기');close.title='닫기';close.textContent='×';
 var head=document.createElement('div');head.className='beagu-tour-head';
 var ic=document.createElement('span');ic.className='beagu-tour-icon';
 var stepLabel=document.createElement('span');stepLabel.className='beagu-tour-step';
 var stop=document.createElement('p');stop.className='beagu-tour-stop';stop.setAttribute('role','note');
 var title=document.createElement('h2');title.id='beaguTourTitle';title.className='beagu-tour-title';
 var body=document.createElement('p');body.className='beagu-tour-body';
 var lead=document.createElement('p');lead.className='beagu-tour-lead';lead.hidden=true;
 head.appendChild(ic);head.appendChild(stepLabel);
 var dots=document.createElement('div');dots.className='beagu-tour-dots';dots.setAttribute('aria-hidden','true');
 for(var i=0;i<STEPS.length;i++){var d=document.createElement('span');d.className='beagu-tour-dot';dots.appendChild(d);}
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
 var el=state.el,t=state.targetEl,mob=isMobile();
 var vw=window.innerWidth,vh=window.innerHeight;
 el.card.classList.toggle('is-mobile',mob);
 if(!t){
  el.spot.hidden=true;el.arrow.hidden=true;el.card.classList.remove('has-spot');
  el.card.style.left='';el.card.style.top='';el.card.style.width='';el.card.style.right='';el.card.style.bottom='';
  return;
 }
 var r=t.getBoundingClientRect(),pad=5;
 el.spot.hidden=false;
 el.spot.style.left=Math.round(r.left-pad)+'px';el.spot.style.top=Math.round(r.top-pad)+'px';
 el.spot.style.width=Math.round(r.width+pad*2)+'px';el.spot.style.height=Math.round(r.height+pad*2)+'px';
 el.card.classList.add('has-spot');
 var cw=Math.min(360,vw-24);
 el.card.style.width=cw+'px';
 var cl,ct;
 if(mob){
  el.card.style.left='50%';el.card.style.right='auto';el.card.style.top='auto';
  el.card.style.bottom='max(14px, env(safe-area-inset-bottom))';
  var ch=el.card.offsetHeight||240;
  var cardTop=vh-14-ch;
  cl=(vw-cw)/2;
  if(r.bottom+10>cardTop){ /* 대상이 카드와 겹치면 카드를 위로 올린다 */
   el.card.style.bottom='auto';el.card.style.top='max(10px, env(safe-area-inset-top))';
   ct=10;
  }else{ct=cardTop;}
 }else{
  el.card.style.bottom='auto';
  var chd=el.card.offsetHeight||250;
  cl=r.right+22;if(cl+cw>vw-12)cl=Math.max(12,vw-cw-12);
  ct=r.top+r.height/2-chd/2;ct=Math.max(12,Math.min(vh-chd-12,ct));
  el.card.style.left=Math.round(cl)+'px';el.card.style.top=Math.round(ct)+'px';
 }
 /* 카드는 left/top 이 transition(.24s) 중이라 지금 잰 사각형은 옛 자리다 — 목표 좌표로 화살표 방향·자리를 정한다. */
 placeArrow(r,{l:cl,t:ct,r:cl+cw,b:ct+(el.card.offsetHeight||0)});
}
function paint(){
 if(!state.el)return;
 var step=STEPS[state.index],el=state.el,mob=isMobile();
 el.icon.replaceChildren(svg(step.icon));
 el.stepLabel.textContent=(state.index+1)+' / '+STEPS.length+' · '+step.label;
 el.title.textContent=step.title;
 el.body.textContent=step.body;
 el.next.textContent=state.index===STEPS.length-1?'마치기':'다음';
 el.prev.disabled=state.index===0;
 el.prev.hidden=state.index===0;
 el.stop.textContent=mob?'화면을 탭하면 안내를 멈춰요':'Esc 또는 화면을 클릭하면 안내를 멈춰요';
 el.stop.classList.toggle('is-mobile',mob);
 if(state.phase==='menu'){el.lead.hidden=false;el.lead.textContent='☰ 메뉴 버튼을 눌러 메뉴를 열어 드릴게요';}
 else{el.lead.hidden=true;}
 var dots=el.dots.children;
 for(var i=0;i<dots.length;i++)dots[i].className='beagu-tour-dot'+(i===state.index?' is-current':(i<state.index?' is-done':''));
 el.card.classList.remove('is-enter');void el.card.offsetWidth;el.card.classList.add('is-enter');
 var t=(state.phase==='menu')?pocketToggle():findMenuLink(step);
 if(!t)t=findPageElement();
 var dlg=pocketDialog();
 if(t&&dlg&&dlg.open&&dlg.contains(t)){try{t.scrollIntoView({block:'center',inline:'nearest'});}catch(e){}}
 state.targetEl=t||null;
 place();
}
function go(delta){
 var n=state.index+delta;
 if(n<0||n>=STEPS.length)return;
 state.index=n;
 /* 새 단계의 대상이 열어 둔 메뉴 밖이면 이전에 연 메뉴를 닫는다 */
 if(state.openedDrawer&&state.phase!=='menu'){
  var dlg=pocketDialog();
  if(dlg&&dlg.open&&!findMenuLink(STEPS[n]))closePocket();
 }
 paint();
 var f=state.el&&state.el.card.querySelector('.beagu-tour-next');if(f&&f.focus)f.focus({preventScroll:true});
}
function finish(reason){
 if(!state.open)return;
 remember(reason);close(true);
}
function close(restoreFocus){
 clearTimeout(state.menuTimer);state.menuTimer=null;
 if(!state.el)return;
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
function onResize(){if(state.open&&state.el){place();}}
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
 var layer=state.el.layer;
 try{if(layer.open)layer.close();}catch(e){}
 var ok=openPocket();
 try{layer.showModal();}catch(e){try{layer.setAttribute('open','');}catch(_){}}
 if(!ok){state.phase='none';paint();return;}
 /* 서랍이 왼쪽에서 미끄러져 들어오는 동안(0.22s)은 좌표가 어긋나므로 다 들어온 뒤에 짚는다. */
 var settle=reduced()?40:260;
 clearTimeout(state.menuTimer);
 state.menuTimer=window.setTimeout(function(){
  state.menuTimer=null;
  if(!state.open||!state.el||state.phase!=='menu')return;
  state.phase='';
  paint();
 },settle);
 try{if(state.el&&state.el.close)state.el.close.focus({preventScroll:true});}catch(e){}
}
function open(reopen){
 if(state.open)return;
 state.index=0;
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
  state.menuTimer=window.setTimeout(function(){state.menuTimer=null;openMenuThenStep();},reduced()?420:950);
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
 window.BeaguFirstVisitTour={open:function(){open(true);},close:function(){close(false);},steps:STEPS.slice()};
 document.addEventListener('click',function(e){
  var t=e.target&&e.target.closest?e.target.closest('[data-beagu-tour-open]'):null;
  if(!t)return;e.preventDefault();open(true);
 });
 if(stored())return;
 // 첫 화면이 자리 잡은 뒤에 조용히 안내를 띄웁니다.
 state.timer=window.setTimeout(function(){state.timer=null;auto();},900);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
