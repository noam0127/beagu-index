/* 첫 방문 선생님을 위한 메뉴 둘러보기 (스포트라이트 안내).
   - 처음 방문한 브라우저에서 한 번만 자동으로 열립니다(localStorage).
   - 언제든 「화면 둘러보기」([data-beagu-tour-open])로 다시 열 수 있습니다.
   - ×, 건너뛰기, ESC, 바깥 배경 클릭으로 어느 단계에서든 바로 닫힙니다. */
(function(){
'use strict';
if(window.self!==window.top)return;
var KEY='beagu_first_visit_tour_v1';
var STEPS=[
 {key:'chat',href:'index.html',label:'기본대화 · 둘러보기',title:'학교 이야기가 시작되는 곳',
  body:'볼리와 대화하며 학교·지역을 묻고 찾아볼 수 있어요. 「둘러보기」에서는 추천 카드로 학교와 지역을 가볍게 둘러봐요.',
  icon:'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'},
 {key:'compare',href:'statistics.html',label:'지역·학교비교',title:'두 학교를 나란히 놓고 보는 곳',
  body:'지역과 학교를 골라 지표와 연도를 나란히 놓고 비교해 볼 수 있어요.',
  icon:'M3 4h7v16H3zM14 4h7v16h-7z'},
 {key:'region',href:'region-finder.html',label:'지역찾기',title:'시·도에서 교육지원청으로 이어지는 학교 찾기',
  body:'시·도를 고르고 교육지원청을 선택하면 그 지역 학교를 한눈에 찾아볼 수 있어요.',
  icon:'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'},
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
var state={open:false,index:0,el:null,lastFocus:null,timer:null};
function stored(){try{return localStorage.getItem(KEY);}catch(e){return null;}}
function remember(reason){try{localStorage.setItem(KEY,JSON.stringify({done:true,closedAt:new Date().toISOString(),step:state.index,reason:reason||'done'}));}catch(e){}}
function isMobile(){try{return window.matchMedia('(max-width: 768px)').matches;}catch(e){return window.innerWidth<=768;}}
function svg(path){var ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.8');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');var p=document.createElementNS(ns,'path');p.setAttribute('d',path);s.appendChild(p);return s;}
function target(step){
 if(isMobile())return null;
 var nav=document.getElementById('beagu-primary-nav');if(!nav)return null;
 var links=nav.querySelectorAll('a[href]');
 for(var i=0;i<links.length;i++){
  var a=links[i];
  if(a.getAttribute('href')===step.href&&a.offsetParent!==null&&a.getBoundingClientRect().width>0)return a;
 }
 if(step.key==='stats'){for(var j=0;j<links.length;j++){var b=links[j];if(b.getAttribute('href')==='survey.html'&&b.offsetParent!==null&&b.getBoundingClientRect().width>0)return b;}}
 return null;
}
function build(){
 var layer=document.createElement('div');layer.className='beagu-tour-layer';layer.setAttribute('role','dialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-labelledby','beaguTourTitle');
 var backdrop=document.createElement('div');backdrop.className='beagu-tour-backdrop';
 var spot=document.createElement('div');spot.className='beagu-tour-spot';spot.setAttribute('aria-hidden','true');
 var card=document.createElement('div');card.className='beagu-tour-card';
 var close=document.createElement('button');close.type='button';close.className='beagu-tour-close';close.setAttribute('aria-label','둘러보기 닫기');close.title='닫기';close.textContent='×';
 var head=document.createElement('div');head.className='beagu-tour-head';
 var ic=document.createElement('span');ic.className='beagu-tour-icon';
 var stepLabel=document.createElement('span');stepLabel.className='beagu-tour-step';
 var title=document.createElement('h2');title.id='beaguTourTitle';title.className='beagu-tour-title';
 var body=document.createElement('p');body.className='beagu-tour-body';
 head.appendChild(ic);head.appendChild(stepLabel);
 var dots=document.createElement('div');dots.className='beagu-tour-dots';dots.setAttribute('aria-hidden','true');
 for(var i=0;i<STEPS.length;i++){var d=document.createElement('span');d.className='beagu-tour-dot';dots.appendChild(d);}
 var foot=document.createElement('div');foot.className='beagu-tour-foot';
 var skip=document.createElement('button');skip.type='button';skip.className='beagu-tour-btn beagu-tour-skip';skip.textContent='건너뛰기';
 var prev=document.createElement('button');prev.type='button';prev.className='beagu-tour-btn beagu-tour-prev';prev.textContent='이전';
 var next=document.createElement('button');next.type='button';next.className='beagu-tour-btn beagu-tour-next';
 var nav=document.createElement('div');nav.className='beagu-tour-nav';nav.appendChild(prev);nav.appendChild(next);
 foot.appendChild(skip);foot.appendChild(dots);foot.appendChild(nav);
 card.appendChild(close);card.appendChild(head);card.appendChild(title);card.appendChild(body);card.appendChild(foot);
 layer.appendChild(backdrop);layer.appendChild(spot);layer.appendChild(card);
 return {layer:layer,backdrop:backdrop,spot:spot,card:card,close:close,icon:ic,stepLabel:stepLabel,title:title,body:body,dots:dots,skip:skip,prev:prev,next:next};
}
function place(){
 if(!state.el)return;
 var step=STEPS[state.index],el=state.el,t=target(step);
 el.card.classList.toggle('is-mobile',isMobile());
 if(t){
  var r=t.getBoundingClientRect(),pad=6;
  el.spot.hidden=false;el.spot.style.left=(r.left-pad)+'px';el.spot.style.top=(r.top-pad)+'px';
  el.spot.style.width=(r.width+pad*2)+'px';el.spot.style.height=(r.height+pad*2)+'px';
  el.card.classList.add('has-spot');
  var vw=window.innerWidth,vh=window.innerHeight;
  var cw=Math.min(360,vw-24);
  el.card.style.width=cw+'px';
  var ch=el.card.offsetHeight||260;
  var left=r.right+18; if(left+cw>vw-12)left=Math.max(12,vw-cw-12);
  var top=r.top+r.height/2-ch/2; top=Math.max(12,Math.min(vh-ch-12,top));
  el.card.style.left=left+'px';el.card.style.top=top+'px';
  el.card.style.right='auto';el.card.style.bottom='auto';
 }else{
  el.spot.hidden=true;el.card.classList.remove('has-spot');
  el.card.style.left='';el.card.style.top='';el.card.style.width='';
  el.card.style.right='';el.card.style.bottom='';
 }
}
function paint(){
 if(!state.el)return;
 var step=STEPS[state.index],el=state.el;
 el.icon.replaceChildren(svg(step.icon));
 el.stepLabel.textContent=step.label;
 el.title.textContent=step.title;
 el.body.textContent=step.body;
 el.next.textContent=state.index===STEPS.length-1?'마치기':'다음';
 el.prev.disabled=state.index===0;
 el.prev.hidden=state.index===0;
 var dots=el.dots.children;
 for(var i=0;i<dots.length;i++)dots[i].className='beagu-tour-dot'+(i===state.index?' is-current':(i<state.index?' is-done':''));
 el.card.classList.remove('is-enter');void el.card.offsetWidth;el.card.classList.add('is-enter');
 place();
}
function go(delta){
 var n=state.index+delta;
 if(n<0||n>=STEPS.length)return;
 state.index=n;paint();
 var f=state.el&&state.el.card.querySelector('.beagu-tour-next');if(f&&f.focus)f.focus({preventScroll:true});
}
function finish(reason){
 if(!state.open)return;
 remember(reason);close(true);
}
function close(restoreFocus){
 if(!state.el)return;
 window.removeEventListener('keydown',onKey,true);
 window.removeEventListener('resize',place);
 if(state.el.layer.parentNode)state.el.layer.parentNode.removeChild(state.el.layer);
 state.el=null;state.open=false;
 document.documentElement.removeAttribute('data-beagu-tour-open');
 if(restoreFocus&&state.lastFocus&&state.lastFocus.focus){try{state.lastFocus.focus({preventScroll:true});}catch(e){}}
 state.lastFocus=null;
}
function onKey(e){
 if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish('escape');return;}
 if(e.key==='ArrowRight'){e.preventDefault();if(state.index<STEPS.length-1)go(1);else finish('done');return;}
 if(e.key==='ArrowLeft'){e.preventDefault();go(-1);return;}
 if(e.key==='Tab'&&state.el){ /* 작은 카드 안에서 포커스가 돌도록 */ var f=state.el.card.querySelectorAll('button:not([disabled])');if(f.length){var first=f[0],last=f[f.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}} }
}
function open(reopen){
 if(state.open)return;
 if(reopen)state.index=0;
 else state.index=0;
 var el=build();state.el=el;state.open=true;
 state.lastFocus=document.activeElement;
 el.backdrop.addEventListener('click',function(){finish('backdrop');});
 el.close.addEventListener('click',function(){finish('close');});
 el.skip.addEventListener('click',function(){finish('skip');});
 el.prev.addEventListener('click',function(){go(-1);});
 el.next.addEventListener('click',function(){if(state.index===STEPS.length-1)finish('done');else go(1);});
 document.body.appendChild(el.layer);
 document.documentElement.setAttribute('data-beagu-tour-open','1');
 window.addEventListener('keydown',onKey,true);
 window.addEventListener('resize',place);
 paint();
 try{el.close.focus({preventScroll:true});}catch(e){}
}
var attempts=0;
function auto(){
 if(state.open)return;
 if(stored())return;
 var dlg=document.querySelector('dialog[open]');
 if(dlg&&attempts<40){ // 다른 안내 팝업이 열려 있으면 끝날 때까지 잠시 기다립니다.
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
