/* DEV-0706: mobile-only drawer; desktop and original home search are unchanged. */
(function(){
'use strict';
if(window.self!==window.top||new URLSearchParams(location.search).get('home_embed')==='1')return;
if(typeof HTMLDialogElement==='undefined'||!HTMLDialogElement.prototype.showModal||!window.matchMedia)return;
const d=document,h=d.documentElement,mobile=window.matchMedia('(max-width: 768px)');
const groups=[['탐색',[['home','홈','index.html','M3 11l9-8 9 8v10h-6v-7H9v7H3z'],['compare','비교','statistics.html','M3 4h7v16H3zM14 4h7v16h-7z'],['stats','참여통계','survey.html','M3 21h18M6 17V9m6 8V3m6 14v-6']]],['함께하기',[['honor','명예의 전당','honor-hall.html','M8 21h8m-4-4v4M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4'],['mbti','학교MBTI','school-mbti.html','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],['play','플레이','games.html','M6 6h12a4 4 0 0 1 4 4v6a3 3 0 0 1-5 2l-3-2h-4l-3 2a3 3 0 0 1-5-2v-6a4 4 0 0 1 4-4zM8 9v6m-3-3h6m5-1h.01m3 3h.01'],['challenge','챌린지','challenge.html','M4 4h16v16H4zM8 12l3 3 5-6']]]];
const page=location.pathname.split('/').pop()||'index.html',active=['index.html','search.html','search-lv1.html','search-lv2.html','school-report.html'].includes(page)?'home':groups.flatMap(x=>x[1]).find(x=>x[2]===page)?.[0];
const elem=(tag,cls,txt)=>{const n=d.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
let teardown=null;
function mount(){
const t=d.getElementById('beagu-nav-toggle');if(!t)return null;
const abort=new AbortController(),on=(target,event,handler,options={})=>target.addEventListener(event,handler,{...options,signal:abort.signal});
const dialog=elem('dialog');dialog.id='beaguPocketDrawer';dialog.setAttribute('aria-labelledby','beaguPocketTitle');
const panel=elem('div','beagu-pocket-panel'),title=elem('h2','','배구지수');title.id='beaguPocketTitle';panel.append(title);
const nav=elem('nav');nav.setAttribute('aria-label','배구지수 메뉴');
for(const [label,items] of groups){const g=elem('section');g.append(elem('h3','',label));for(const [key,name,href,path] of items){const a=elem('a');a.href=href;a.dataset.pocketRoute=key;if(active===key)a.setAttribute('aria-current','page');const svg=d.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);const p=d.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);a.append(svg,d.createTextNode(name));g.append(a);}nav.append(g);}panel.append(nav);
const settings=elem('section','beagu-pocket-settings'),settingsButton=elem('button','beagu-pocket-settings-toggle','⚙ 설정'),settingsBody=elem('div','beagu-pocket-settings-body');
settingsButton.type='button';settingsButton.setAttribute('aria-expanded','false');settingsButton.setAttribute('aria-controls','beaguPocketSettings');settingsBody.id='beaguPocketSettings';settingsBody.hidden=true;
const togglePersonal=elem('button','','개인화 확인 중'),resetPersonal=elem('button','','추천 기록 초기화'),settingsStatus=elem('p','beagu-pocket-settings-status');
togglePersonal.type=resetPersonal.type='button';togglePersonal.disabled=resetPersonal.disabled=true;togglePersonal.setAttribute('role','switch');togglePersonal.setAttribute('aria-label','개인화 추천');settingsStatus.setAttribute('aria-live','polite');
settingsBody.append(elem('p','','이 기기의 학교·지역 열람 기록으로 추천합니다.'),togglePersonal,resetPersonal,settingsStatus);
settings.append(settingsButton,settingsBody);panel.append(settings);
let settingsLoading=null;
function loadSettingsHistory(){
 if(window.BeaguPersonalFeedHistory?.settingsVersion===2)return Promise.resolve(window.BeaguPersonalFeedHistory);
 if(window.BeaguPersonalFeedHistory)return Promise.reject(Error('UPDATE_REQUIRED'));
 if(!settingsLoading)settingsLoading=new Promise((resolve,reject)=>{const script=elem('script');script.src='js/personal-discovery-v1.js?v=20261211-dev0725';script.onload=()=>window.BeaguPersonalFeedHistory?.settingsVersion===2?resolve(window.BeaguPersonalFeedHistory):reject(Error('SETTINGS_UNAVAILABLE'));script.onerror=()=>reject(Error('SETTINGS_UNAVAILABLE'));d.head.append(script);}).catch(e=>{settingsLoading=null;throw e;});
 return settingsLoading;
}
function paintSettings(){const history=window.BeaguPersonalFeedHistory;if(history?.settingsVersion!==2)return;const state=history.read();togglePersonal.setAttribute('aria-checked',String(!state.paused));togglePersonal.textContent=state.paused?'개인화 추천 꺼짐':'개인화 추천 켜짐';togglePersonal.disabled=resetPersonal.disabled=false;}
on(settingsButton,'click',async()=>{const opening=settingsBody.hidden;settingsBody.hidden=!opening;settingsButton.setAttribute('aria-expanded',String(opening));if(!opening)return;settingsStatus.textContent='';try{await loadSettingsHistory();paintSettings();}catch{settingsStatus.textContent='설정을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.';}});
on(togglePersonal,'click',()=>{const history=window.BeaguPersonalFeedHistory;if(!history)return;history.setPaused(!history.read().paused);paintSettings();settingsStatus.textContent=history.read().paused?'추천용 기록 수집을 중지했습니다.':'개인화 추천을 시작합니다.';});
on(resetPersonal,'click',()=>{const history=window.BeaguPersonalFeedHistory;if(!history||!window.confirm('이 기기의 학교·지역 추천 기록을 초기화할까요?'))return;history.clear();paintSettings();settingsStatus.textContent='추천 기록을 초기화했습니다.';});
on(window,'beagu:personal-feed-history',paintSettings);on(window,'storage',e=>{if(e.key===null||window.BeaguPersonalFeedHistory?.ownsKey(e.key))paintSettings();});
const dismiss=elem('button','beagu-pocket-dismiss');dismiss.type='button';dismiss.setAttribute('aria-label','메뉴 닫기');dialog.append(panel,dismiss);d.body.append(dialog);
const toggle=t.cloneNode(false);toggle.id='beagu-pocket-toggle';toggle.textContent='메뉴';toggle.removeAttribute('hidden');toggle.setAttribute('aria-controls',dialog.id);toggle.setAttribute('aria-haspopup','dialog');toggle.setAttribute('aria-expanded','false');t.after(toggle);h.dataset.pocketShell='1';if(d.activeElement===t)toggle.focus({preventScroll:true});
let lastFocus=null,lastPosition=null,epoch=0;
function restorePosition(position){if(position)window.scrollTo({left:position.x,top:position.y,behavior:'instant'});}
function reset(){if(dialog.open)return;const position=lastPosition;lastPosition=null;delete h.dataset.pocketOpen;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','메뉴 열기');if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});lastFocus=null;restorePosition(position);if(position){const ticket=++epoch;window.requestAnimationFrame(()=>{if(ticket===epoch&&!dialog.open&&dialog.isConnected)restorePosition(position);});}}
function open(fromToggle=false){if(!mobile.matches||dialog.open)return;++epoch;lastPosition={x:window.scrollX,y:window.scrollY};lastFocus=fromToggle?toggle:d.activeElement;try{dialog.showModal();}catch{lastFocus=null;lastPosition=null;return;}h.dataset.pocketOpen='1';toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','메뉴 닫기');(nav.querySelector('[aria-current="page"]')||nav.querySelector('a'))?.focus({preventScroll:true});restorePosition(lastPosition);}
function close(){if(dialog.open)dialog.close();reset();}
// A native pointer focus can move the document before click saves its position.
// Keyboard activation remains native; opening explicitly focuses the menu item.
on(toggle,'pointerdown',e=>{if(e.isPrimary&&e.button===0)e.preventDefault();});
on(toggle,'click',()=>dialog.open?close():open(true));
// Keep pointer dismissal from moving native focus to the full-height backdrop button.
on(dismiss,'pointerdown',e=>{if(e.button===0)e.preventDefault();});
on(dismiss,'wheel',e=>e.preventDefault(),{passive:false});
on(dismiss,'touchmove',e=>e.preventDefault(),{passive:false});
on(dismiss,'click',close);on(dialog,'cancel',e=>{e.preventDefault();close();});on(dialog,'close',reset);
// Home is a normal native link, including when currently on the home page: it resets search and filters. Dismissal is a separate action.
let start=null;on(d,'touchstart',e=>{const p=e.touches[0];start=mobile.matches&&e.touches.length===1&&p&&(dialog.open||p.clientX<18)&&!e.target.closest?.('input,textarea,select,[contenteditable]')?{x:p.clientX,y:p.clientY}:null;},{passive:true});
on(d,'touchend',e=>{if(!start)return;const p=e.changedTouches[0];if(!p){start=null;return;}const dx=p.clientX-start.x,dy=p.clientY-start.y;start=null;if(Math.abs(dy)>40||Math.abs(dx)<75)return;if(dialog.open&&dx<0)close();else if(!dialog.open&&dx>0)open();},{passive:true});on(d,'touchcancel',()=>{start=null;},{passive:true});on(window,'pagehide',()=>{if(dialog.open)close();});
return ()=>{const hadFocus=dialog.contains(d.activeElement)||d.activeElement===toggle;close();abort.abort();dialog.remove();toggle.remove();delete h.dataset.pocketShell;delete h.dataset.pocketOpen;if(hadFocus&&t.isConnected)t.focus({preventScroll:true});};
}
function sync(){if(mobile.matches){if(!teardown)teardown=mount();}else if(teardown){teardown();teardown=null;}}
if(mobile.addEventListener)mobile.addEventListener('change',sync);else mobile.addListener(sync);
sync();
})();
