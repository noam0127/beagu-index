/* DEV-0706: mobile-only drawer; desktop and original home search are unchanged. */
(function(){
'use strict';
if(window.self!==window.top||new URLSearchParams(location.search).get('home_embed')==='1')return;
if(typeof HTMLDialogElement==='undefined'||!HTMLDialogElement.prototype.showModal||!window.matchMedia)return;
const d=document,h=d.documentElement,mobile=window.BeaguMobileLayout||window.matchMedia('(max-width: 768px)');
const groups=[['',[['chat','기본대화','index.html','M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 10.5h.01M12 10.5h.01M16 10.5h.01'],['home','둘러보기','home.html','M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.8 8.2l-2.1 5.5-5.5 2.1 2.1-5.5z'],['ask','설문참여','participate.html','M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5']]],['나의 페이지',[['recent','나의 기록','recent-schools.html','M3 12a9 9 0 1 0 2.64-6.36L3 8M3 3v5h5M12 7v5l4 2'],['challenge','챌린지','challenge.html','M4 4h16v16H4zM8 12l3 3 5-6'],['member','회원증','member-card.html','M3 5h18v14H3zM8 11a2 2 0 1 0 0 4 2 2 0 0 0 0-4M5.5 17c.4-1.5 4.6-1.5 5 0M13 10h5M13 14h5'],['store','스토어','store.html','M6 7h12l1 13H5zM9 7a3 3 0 0 1 6 0']]],['',[['region','지역찾기','region-finder.html','M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],['compare','지역·학교비교','statistics.html','M3 4h7v16H3zM14 4h7v16h-7z'],['stats','통계','survey.html','M3 21h18M6 17V9m6 8V3m6 14v-6'],['honor','명예의 전당','honor-hall.html','M8 21h8m-4-4v4M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4'],['mbti','학교 MBTI','school-mbti.html','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],['play','플레이','games.html','M6 6h12a4 4 0 0 1 4 4v6a3 3 0 0 1-5 2l-3-2h-4l-3 2a3 3 0 0 1-5-2v-6a4 4 0 0 1 4-4zM8 9v6m-3-3h6m5-1h.01m3 3h.01'],['report','리포트','culture-reports.html','M5 3h14v18H5zM8 7h8M8 11h8M8 15h5'],['guide','안내','guide.html','M12 11v6M12 7h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0']]]];
const page=location.pathname.split('/').pop()||'index.html',active=['index.html','school-qa.html'].includes(page)?'chat':['home.html','search.html','search-lv1.html','search-lv2.html','school-report.html'].includes(page)?'home':(page.startsWith('guide')||page==='about.html')?'guide':groups.flatMap(x=>x[1]).find(x=>x[2]===page)?.[0];
const elem=(tag,cls,txt)=>{const n=d.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
let teardown=null;
function mount(){
const t=d.getElementById('beagu-nav-toggle');if(!t)return null;
const abort=new AbortController(),on=(target,event,handler,options={})=>target.addEventListener(event,handler,{...options,signal:abort.signal});
const dialog=elem('dialog');dialog.id='beaguPocketDrawer';dialog.setAttribute('aria-label','배구지수 메뉴');
const panel=elem('div','beagu-pocket-panel');
const nav=elem('nav');nav.setAttribute('aria-label','배구지수 메뉴');
for(const [label,items] of groups){
 const g=elem('section');
 if(label){
  g.append(elem('h3','',label));
 }
 for(const [key,name,href,path] of items){const a=elem('a');a.href=href;a.dataset.pocketRoute=key;if(key==='recent')a.dataset.beaguMemberOnly='';if(active===key)a.setAttribute('aria-current','page');const svg=d.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);const p=d.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);a.append(svg,d.createTextNode(name));g.append(a);}nav.append(g);
 if(label&&window.BeaguSubscriptionSection)nav.append(window.BeaguSubscriptionSection());
}
const brand=elem('a','beagu-pocket-brand');brand.href='index.html';brand.setAttribute('aria-label','배구지수 홈');brand.append(elem('strong','','배구지수'),elem('small','','BAEGUINDEX'));panel.append(brand,nav);
const dismiss=elem('button','beagu-pocket-dismiss');dismiss.type='button';dismiss.setAttribute('aria-label','메뉴 닫기');dialog.append(panel,dismiss);d.body.append(dialog);
try{if(window.BeaguMemberGate)window.BeaguMemberGate.apply();}catch(_){}
const toggle=t.cloneNode(false);toggle.id='beagu-pocket-toggle';toggle.textContent='☰ 메뉴';toggle.removeAttribute('hidden');toggle.setAttribute('aria-controls',dialog.id);toggle.setAttribute('aria-haspopup','dialog');toggle.setAttribute('aria-expanded','false');t.after(toggle);h.dataset.pocketShell='1';if(d.activeElement===t||h.dataset.beaguMenuFocus==='1')toggle.focus({preventScroll:true});delete h.dataset.beaguMenuFocus;
let lastFocus=null,lastPosition=null,epoch=0;
function restorePosition(position){if(position)window.scrollTo({left:position.x,top:position.y,behavior:'instant'});}
function reset(){if(dialog.open)return;const position=lastPosition;lastPosition=null;delete h.dataset.pocketOpen;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','메뉴 열기');toggle.classList.remove('is-hidden');toggle.removeAttribute('aria-hidden');void toggle.offsetWidth;if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});lastFocus=null;restorePosition(position);if(position){const ticket=++epoch;window.requestAnimationFrame(()=>{if(ticket===epoch&&!dialog.open&&dialog.isConnected)restorePosition(position);});}}
function open(fromToggle=false){if(!mobile.matches||dialog.open)return;++epoch;lastPosition={x:window.scrollX,y:window.scrollY};lastFocus=fromToggle?toggle:d.activeElement;try{dialog.showModal();}catch{lastFocus=null;lastPosition=null;return;}h.dataset.pocketOpen='1';toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','메뉴 닫기');toggle.classList.add('is-hidden');toggle.setAttribute('aria-hidden','true');const current=nav.querySelector('[aria-current="page"]')||nav.querySelector('a');if(current)current.focus({preventScroll:true});restorePosition(lastPosition);}
function close(){if(dialog.open)dialog.close();reset();}
// Prevent mouse focus from scrolling before click saves the position.
// Cancelling touch pointerdown also suppresses the subsequent tap in WebKit.
on(toggle,'pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0)e.preventDefault();});
on(toggle,'click',()=>dialog.open?close():open(true));
// Keep pointer dismissal from moving native focus to the full-height backdrop button.
on(dismiss,'pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0)e.preventDefault();});
on(dismiss,'wheel',e=>e.preventDefault(),{passive:false});
on(dismiss,'touchmove',e=>e.preventDefault(),{passive:false});
on(dismiss,'click',close);on(dialog,'cancel',e=>{e.preventDefault();close();});on(dialog,'close',reset);
// Preserve native navigation, including modifier clicks and same-page links.
on(panel,'click',event=>{if(event.target.closest('a[href]'))close();});
let start=null;on(d,'touchstart',e=>{const p=e.touches[0];start=mobile.matches&&e.touches.length===1&&p&&(dialog.open||(p.clientX<18&&!d.querySelector('dialog[open]')))&&!e.target.closest?.('input,textarea,select,[contenteditable]')?{x:p.clientX,y:p.clientY}:null;},{passive:true});
on(d,'touchend',e=>{if(!start)return;const p=e.changedTouches[0];if(!p){start=null;return;}const dx=p.clientX-start.x,dy=p.clientY-start.y;start=null;if(Math.abs(dy)>40||Math.abs(dx)<75)return;if(dialog.open&&dx<0)close();else if(!dialog.open&&dx>0)open();},{passive:true});on(d,'touchcancel',()=>{start=null;},{passive:true});on(window,'pagehide',()=>{start=null;if(dialog.open)close();});
return ()=>{const hadFocus=dialog.contains(d.activeElement)||d.activeElement===toggle;close();abort.abort();dialog.remove();toggle.remove();delete h.dataset.pocketShell;delete h.dataset.pocketOpen;if(hadFocus&&t.isConnected)t.focus({preventScroll:true});};
}
function sync(){if(mobile.matches){if(!teardown)teardown=mount();}else if(teardown){teardown();teardown=null;}}
if(mobile.addEventListener)mobile.addEventListener('change',sync);else mobile.addListener(sync);
window.addEventListener('pageshow',sync);
sync();
})();
