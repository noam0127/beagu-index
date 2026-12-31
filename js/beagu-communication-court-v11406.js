/* v1.15.00 phase 1: one static navigation; mobile disclosure enhances it. */
(function(){
'use strict';
var header=document.querySelector('.beagu-unified-header'),nav=header&&header.querySelector('#beagu-primary-nav');
if(!nav||document.getElementById('beagu-nav-toggle')||typeof window.matchMedia!=='function')return;
var inner=header.querySelector('.beagu-unified-inner'),narrow=window.matchMedia('(max-width: 768px), (pointer: coarse) and (orientation: landscape) and (max-width: 1024px) and (max-height: 540px)');
// Keep the same menu on phones rotated past the tablet breakpoint.
window.BeaguMobileLayout=narrow;
if(!inner)return;
// Human presentation only; retain every original static crawlable link.
var primary=['index.html','home.html','statistics.html','games.html','challenge.html','member-card.html'];
var links=Array.from(nav.querySelectorAll(':scope > a[href]'));
// v2.02.28f: 정적 내비도 현행 구조(기본대화→index.html, 둘러보기→home.html)로 바로 서므로
// 링크를 주소만으로 찾지 않고 라벨까지 함께 본다(예전 정적 HTML과도 호환).
var chat=links.find(function(a){return a.getAttribute('href')==='school-qa.html';})||links.find(function(a){return a.getAttribute('href')==='index.html'&&/기본대화/.test(a.textContent);});
var home=links.find(function(a){return a.getAttribute('href')==='home.html';})||links.find(function(a){return a.getAttribute('href')==='index.html'&&/둘러보기/.test(a.textContent);});
var compare=links.find(function(a){return a.getAttribute('href')==='statistics.html';});
var play=links.find(function(a){return a.getAttribute('href')==='games.html';});
var challenge=links.find(function(a){return a.getAttribute('href')==='challenge.html';});
var community=links.find(function(a){return a.classList.contains('beagu-community-link')||a.getAttribute('href')==='https://www.youtube.com/@CaribeManatee/community';});
if(!community){community=document.createElement('a');community.href='https://www.youtube.com/@CaribeManatee/community';community.className='beagu-community-link';community.target='_blank';community.rel='noopener noreferrer';nav.appendChild(community);links.push(community);}
var brand=inner.querySelector(':scope > a.beagu-unified-brand');
if(brand&&!brand.classList.contains('beagu-wordmark')){brand.classList.add('beagu-wordmark');brand.classList.remove('mbti-brand');brand.setAttribute('aria-label','배구지수 BAEGUINDEX 홈으로 이동');var word=document.createElement('span');word.className='beagu-unified-name';word.textContent='BAEGU';var accent=document.createElement('span');accent.className='beagu-unified-name-accent';accent.textContent='INDEX';word.append(accent);brand.replaceChildren(word);}
if(chat){chat.textContent='기본대화';chat.setAttribute('aria-label','기본대화');chat.setAttribute('href','index.html');}
if(home){home.textContent='둘러보기';home.setAttribute('aria-label','둘러보기 · 홈');home.setAttribute('href','home.html');if(brand)brand.setAttribute('href','index.html');}
if(compare)compare.textContent='지역·학교비교';
if(play){play.textContent='플레이';play.classList.remove('beagu-human-nav-extra');}

if(challenge)challenge.textContent='챌린지';
// Rename existing survey navigation only; keep form CTA and route unchanged.
links.forEach(function(a){if(a.getAttribute('href')==='survey.html'){a.textContent='통계';a.setAttribute('aria-label','통계');}});
if(community&&!community.querySelector('.beagu-community-text')){
  var label=document.createElement('span');label.className='beagu-community-text';
  var name=document.createElement('span');name.textContent='커뮤니티';
  var detail=document.createElement('small');detail.textContent='카리브해매너티 · YouTube';
  label.append(name,detail);community.replaceChildren(label);
}
links.forEach(function(a){a.classList.toggle('beagu-human-nav-extra',!primary.includes(a.getAttribute('href'))&&a!==community);});
[chat,home,compare,play,challenge,community].filter(Boolean).reverse().forEach(function(a){nav.prepend(a);});
inner.classList.add('beagu-human-nav');
/* v1.29.07.02: one menu contract across desktop and mobile. Original secondary links remain crawlable. */
var mobileRoutes=[['index.html','기본대화'],['home.html','둘러보기'],['participate.html','설문참여'],['recent-schools.html','나의 기록'],['region-finder.html','지역찾기'],['statistics.html','지역·학교비교'],['games.html','플레이'],['challenge.html','챌린지'],['member-card.html','회원증'],['store.html','스토어'],['survey.html','통계'],['culture-reports.html','리포트'],['guide.html','안내']];
function mobileMenu(){
 inner.dataset.v120Mobile=String(compact());
 if(inner.dataset.beaguMenuUnified==='true')return;
 inner.dataset.beaguMenuUnified='true';
 var originalLinks=Array.from(nav.querySelectorAll(':scope > a[href]'));
 originalLinks.forEach(function(a){a.classList.add('beagu-human-nav-extra');});
 mobileRoutes.forEach(function(route){
  var a=originalLinks.find(function(link){return link.getAttribute('href')===route[0];});
  if(!a){a=document.createElement('a');a.setAttribute('href',route[0]);if(location.pathname.endsWith('/'+route[0]))a.setAttribute('aria-current','page');}
  a.textContent=route[1];a.setAttribute('aria-label',route[1]);a.classList.remove('beagu-human-nav-extra');a.dataset.v120Menu='card';if(route[0]==='recent-schools.html')a.dataset.beaguMemberOnly='';
  if(route[0]==='recent-schools.html'){
   // The same outline history icon as the mobile drawer; independent of emoji fonts.
   a.style.setProperty('--app-icon','url("data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8M3 3v5h5M12 7v5l4 2"/></svg>')+'")');
   a.style.setProperty('--app-icon-color','currentColor');
   if(location.pathname.endsWith('/recent-schools.html'))a.setAttribute('aria-current','page');
  }
  nav.appendChild(a);
 });
 if(community){community.classList.remove('beagu-human-nav-extra');community.dataset.v120Menu='community';nav.appendChild(community);}
}

// v1.20.02: launcher motion only; no changes to authentication or content visibility.
if(/^(?:|index\.html|search\.html|search-lv1\.html|school-report\.html|statistics\.html|games\.html|challenge\.html|culture-reports\.html|faq\.html|about\.html|ai-guide\.html|levels\.html|research\.html|methodology\.html|survey\.html|participate\.html|release-policy\.html|school-culture\.html|work-environment\.html|democratic-culture\.html|arcade-history\.html)$/i.test(location.pathname.split('/').pop()||'')){document.body.dataset.beaguMotion='v1';if(!document.body.classList.contains('beagu-minimal-home'))document.body.dataset.beaguHomeTheme='v1';}
var minimalHome=document.body.classList.contains('beagu-minimal-home');
function compact(){return true;}
var toggle=document.createElement('button');toggle.type='button';toggle.id='beagu-nav-toggle';toggle.className='beagu-nav-toggle';toggle.textContent='☰ 메뉴';toggle.setAttribute('aria-label','메뉴 열기');toggle.setAttribute('aria-controls',nav.id);
inner.insertBefore(toggle,nav);
function setOpen(open){toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'메뉴 닫기':'메뉴 열기');nav.classList.toggle('beagu-nav-collapsed',!open&&compact());}
function isOpen(){return toggle.getAttribute('aria-expanded')==='true';}
function close(restoreFocus){if(!compact()||!isOpen())return;setOpen(false);if(restoreFocus)toggle.focus();}
function sync(){var active=document.activeElement,focusWasInNav=nav.contains(active),focusWasOnToggle=active===toggle;mobileMenu();var badge=inner.querySelector(':scope > .beagu-level-state-container');inner.classList.toggle('beagu-nav-compact',compact());if(minimalHome){if(badge&&badge.nextElementSibling!==toggle)inner.insertBefore(badge,toggle);if(toggle.nextElementSibling!==nav)inner.insertBefore(toggle,nav);if(badge&&badge.nextElementSibling!==toggle)inner.insertBefore(badge,toggle);if(nav!==inner.lastElementChild)inner.appendChild(nav);if(badge&&toggle.nextElementSibling!==badge)inner.insertBefore(toggle,badge);}else if(compact()&&inner.firstElementChild!==toggle)inner.prepend(toggle);if(badge){if(!minimalHome&&compact()){if(badge!==inner.lastElementChild)inner.appendChild(badge);}else if(!minimalHome&&!compact()&&nav.nextElementSibling!==badge)nav.after(badge);if(badge.contains(active)&&document.activeElement!==active)active.focus();}if(compact()&&badge&&toggle.nextElementSibling!==badge)inner.insertBefore(toggle,badge);toggle.hidden=!compact();setOpen(!compact());if(compact()&&focusWasInNav)toggle.focus();else if(!compact()&&focusWasOnToggle)(nav.querySelector('[aria-current="page"]:not(.beagu-human-nav-extra)')||nav.querySelector('a[href]:not(.beagu-human-nav-extra)'))?.focus();}
toggle.addEventListener('click',function(){setOpen(toggle.getAttribute('aria-expanded')!=='true');});
header.addEventListener('keydown',function(e){if(e.key==='Escape'&&narrow.matches&&isOpen()){e.preventDefault();close(true);}});
// A single disclosure: outside taps and keyboard departure must not leave it open.
document.addEventListener('click',function(e){if(!header.contains(e.target))close(nav.contains(document.activeElement));});
header.addEventListener('focusout',function(e){if(e.relatedTarget&&!header.contains(e.relatedTarget))close(false);});
nav.addEventListener('click',function(e){if(!e.target.closest('a[href]'))return;
// Let the native anchor activation finish before hiding its ancestor or moving focus.
setTimeout(function(){close(nav.contains(document.activeElement));},0);});
// Share one set of desktop links across all pages. Swap children on the
// existing navigation node at the breakpoint so mobile keeps its own links.
sync();
if(!inner.querySelector(':scope > .beagu-level-state-container')){var badgeContainer=document.querySelector('.beagu-level-state-container');if(badgeContainer){inner.insertBefore(badgeContainer,nav);sync();}}
if(window.self===window.top){
const doc=document,html=doc.documentElement,roomy=window.matchMedia('(min-width:1280px)');
const elem=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const paths={chat:'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 10.5h.01M12 10.5h.01M16 10.5h.01',compass:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.8 8.2l-2.1 5.5-5.5 2.1 2.1-5.5z',settings:'M4 7h4m4 0h8M4 17h8m4 0h4M8 4v6M16 14v6M4 12h10m4 0h2M14 9v6',menu:'M4 6h16M4 12h16M4 18h16',home:'M3 11l9-8 9 8v10h-6v-7H9v7H3z',history:'M3 12a9 9 0 1 0 2.64-6.36L3 8M3 3v5h5M12 7v5l4 2',compare:'M3 4h7v16H3zM14 4h7v16h-7z',finder:'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',chart:'M3 21h18M6 17V9m6 8V3m6 14v-6',report:'M5 3h14v18H5zM8 7h8M8 11h8M8 15h5',trophy:'M8 21h8m-4-4v4M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4',type:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',play:'M6 6h12a4 4 0 0 1 4 4v6a3 3 0 0 1-5 2l-3-2h-4l-3 2a3 3 0 0 1-5-2v-6a4 4 0 0 1 4-4zM8 9v6m-3-3h6m5-1h.01m3 3h.01',check:'M4 4h16v16H4zM8 12l3 3 5-6',card:'M3 5h18v14H3zM8 11a2 2 0 1 0 0 4 2 2 0 0 0 0-4M5.5 17c.4-1.5 4.6-1.5 5 0M13 10h5M13 14h5',info:'M12 11v6M12 7h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',ask:'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5',search:'M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16m6 14 4 4',video:'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2m5 4 6 3-6 3z',bag:'M6 7h12l1 13H5zM9 7a3 3 0 0 1 6 0'};
function icon(name){const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v]of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'}))svg.setAttribute(k,v);const p=doc.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[name]||paths.info);svg.append(p);return svg;}
const routes=[["index.html", "기본대화", "chat"], ["home.html", "둘러보기", "compass"], ["participate.html", "설문참여", "ask"], ["recent-schools.html", "나의 기록", "history"], ["challenge.html", "챌린지", "check"], ["member-card.html", "회원증", "card"], ["store.html", "스토어", "bag"], ["region-finder.html", "지역찾기", "finder"], ["statistics.html", "지역·학교비교", "compare"], ["survey.html", "통계", "chart"], ["honor-hall.html", "명예의 전당", "trophy"], ["school-mbti.html", "학교 MBTI", "type"], ["games.html", "플레이", "play"], ["culture-reports.html", "리포트", "report"], ["guide.html", "안내", "info"]];

const page=location.pathname.split('/').pop()||'index.html';
function serviceFor(file){
 if(/^search(?:-lv[12])?\.html$/.test(file)||file==='school-report.html')return 'home.html';
 if(file==='school-qa.html')return 'index.html';
 if(file==='region-honor-hall.html')return 'honor-hall.html';
 if(file==='about.html')return 'guide.html';
 if(/^guide(?:-|\.html)/.test(file))return 'guide.html';
 if(/^teacher-(run|volleyball)|^arcade-history/.test(file))return 'games.html';
 return file;
}
const services=routes.map(([href,label,key])=>{
 const link=elem('a','beagu-home-service-link');
 link.href=href;link.dataset.homeService=key;link.dataset.v120Menu='card';if(href==='recent-schools.html')link.dataset.beaguMemberOnly='';
 link.setAttribute('aria-label',label);link.title=label;
 if(href===serviceFor(page))link.setAttribute('aria-current','page');
 link.append(icon(key),elem('span','beagu-home-service-label',label));
 return link;
});
// The mobile drawer and desktop sidebar show the same private subscription list.
// v2.02.28m: 회원증(개인 회원번호)이 있으면 Lv.0부터 구독한다. 잠금 상태(비회원·적립코드)에서는
// 다른 잠금 항목과 같은 「🔒 Lv.0」 표시 하나만 두고, 누르면 회원번호 입력(참여 인증) 창을 연다.
function openSubscriptionLock(){
 if(document.getElementById('beaguParticipationOverlay')){
  window.dispatchEvent(new CustomEvent('beagu:participation-open',{detail:{targetLevel:0}}));
  return;
 }
 // 참여 인증 창을 싣지 않은 읽기 페이지에서는 회원증 화면의 로그인으로 이어 준다.
 window.location.href='member-card.html';
}
function subscriptionLockNode(){
 const a=elem('a','beagu-home-service-link beagu-sub-lock','🔒 Lv.0');
 a.href='#subscription-lv0';a.setAttribute('role','button');
 a.setAttribute('aria-label','구독 · Lv.0 잠금 · 눌러서 회원번호 입력');
 a.title='회원증(회원번호)이 있으면 Lv.0부터 학교를 구독할 수 있어요. 눌러서 로그인하거나 회원번호를 만드세요.';
 // 일반 메뉴 항목처럼 보이게 한다(파란 글씨·밑줄 링크 금지).
 a.setAttribute('style','text-decoration:none;color:#222b36');
 a.dataset.subscriptionLock='1';
 a.addEventListener('click',function(event){event.preventDefault();openSubscriptionLock();});
 return a;
}
window.BeaguSubscriptionLock=Object.freeze({open:openSubscriptionLock,node:subscriptionLockNode});
function subscriptionSection(){
 const section=elem('section','beagu-subscription-section');
 const content=elem('div');section.append(elem('h3','','구독'),content);
 if(window.BeaguSchoolSubscription)window.BeaguSchoolSubscription.mount(content);
 else{
  // Pages without school cards load the private list only on explicit request.
  content.append(subscriptionLockNode());
  let signedIn=false;
  // v2.02.28m: Lv.0 개인 회원 세션은 beagu-member-login-session-v2 에 저장된다 — 둘 다 본다.
  try{signedIn=/^[a-f0-9]{64}$/.test(localStorage.getItem('beagu-level-session-v1')||localStorage.getItem('beagu-member-login-session-v2')||'');}catch{}
  // v2.02.28: 로그인 상태면 클릭을 기다리지 않고 구독 학교 목록을 바로 불러와 보여 준다.
  if(signedIn){
   if(window.BeaguSchoolSubscription){window.BeaguSchoolSubscription.mount(content);}
   else{
    const script=document.createElement('script');
    script.src='js/beagu-school-subscription-v1.js?v=20261227-v202228m';
    script.onload=()=>window.BeaguSchoolSubscription.mount(content);
    script.onerror=()=>{content.textContent='구독 목록을 불러오지 못했어요. 새로고침해 주세요.';};
    document.head.append(script);
   }
  }
 }
 return section;
}
window.BeaguSubscriptionSection=subscriptionSection;
const mobileClass=nav.className,mobileLabel=nav.getAttribute('aria-label');
let mobileNodes=Array.from(nav.children);
if(minimalHome){
 // Preserve the original fallback when the mobile dialog is unavailable.
 const originals=mobileNodes,used=new Set(originals.filter(a=>routes.some(([href])=>a.getAttribute('href')===href)));
 const secondary=elem('details','beagu-home-service-more'),summary=elem('summary');summary.setAttribute('aria-label','안내 및 자료');summary.title='안내 및 자료';summary.append(icon('info'),elem('span','beagu-home-service-label','안내 및 자료'));secondary.append(summary);
for(const a of originals){if(used.has(a))continue;const href=a.getAttribute('href'),label=(a.getAttribute('aria-label')||a.textContent||'안내').replace(/\s+/g,' ').trim();a.classList.remove('beagu-human-nav-extra');a.classList.add('beagu-home-service-link');a.dataset.v120Menu='card';a.title=label;a.setAttribute('aria-label',label);a.replaceChildren(icon(href?.includes('youtube.com')?'video':href==='search.html'?'search':'info'),elem('span','beagu-home-service-label',label));secondary.append(a);}
 mobileNodes=[...services,secondary];
 window.BeaguHomeServiceIcon=icon;
}
const desktopToggle=elem('button','beagu-home-sidebar-toggle');desktopToggle.id='beaguHomeSidebarToggle';desktopToggle.type='button';desktopToggle.append(icon('menu'));desktopToggle.setAttribute('aria-controls',nav.id);inner.prepend(desktopToggle);

let userSized=false,collapsed=false;
// v2.01.53: the Bolly-style sidebar stays open like the Bolly menu; the desktop toggle is no longer shown.
function sidebar(){
 if(narrow.matches){delete html.dataset.homeSidebarCollapsed;return;}
 collapsed=false;
 html.dataset.homeSidebarCollapsed='0';
 desktopToggle.setAttribute('aria-expanded','true');
 desktopToggle.setAttribute('aria-label','서비스 메뉴 펼침');
 desktopToggle.title='메뉴';
}
desktopToggle.addEventListener('click',()=>{collapsed=!collapsed;userSized=true;sidebar();});
nav.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!narrow.matches&&!collapsed){
  e.preventDefault();collapsed=true;userSized=true;sidebar();desktopToggle.focus({preventScroll:true});
 }
});
function measure(){
 if(minimalHome||!narrow.matches)html.style.setProperty('--beagu-home-topbar-height',Math.ceil(header.getBoundingClientRect().height)+'px');
}
// The media query can hide the focused button before its change event.
let restoreMobileFocus=false;
desktopToggle.addEventListener('blur',event=>{
 restoreMobileFocus=narrow.matches&&html.dataset.serviceSidebar==='1'&&!event.relatedTarget;
});
let menuBrand=null;
function placeServices(){
 const active=doc.activeElement,wasDesktop=active===desktopToggle||nav.contains(active)||(restoreMobileFocus&&active===doc.body);
 restoreMobileFocus=false;
 let brandEl=inner.querySelector('a.beagu-unified-brand');
 if(brandEl&&brandEl.parentElement!==inner&&brandEl.parentElement!==nav)brandEl=null;
 if(narrow.matches){
  delete html.dataset.serviceSidebar;
  if(brandEl&&brandEl.parentElement===nav)inner.insertBefore(brandEl,inner.querySelector('#beagu-primary-nav')||nav);
  nav.className=mobileClass;
  nav.setAttribute('aria-label',mobileLabel);
  nav.replaceChildren(...mobileNodes);
  sync();
  try{window.BeaguMemberGate?.apply();}catch(_){}
  if(wasDesktop){html.dataset.beaguMenuFocus='1';const focusMenu=()=>{const mt=doc.getElementById('beagu-pocket-toggle')||toggle;mt.focus({preventScroll:true});};focusMenu();requestAnimationFrame(focusMenu);}
 }else{
  inner.classList.remove('beagu-nav-compact');inner.dataset.v120Mobile='false';
  setOpen(false);
  nav.className='beagu-home-service-nav';
  nav.setAttribute('aria-label','배구지수 서비스 메뉴');
  const heading=elem('h3','beagu-home-service-label','나의 페이지');
  // v2.01.53: Bolly-style grouped sidebar — brand, main, 나의 페이지, 구독, services.
  const group=(...nodes)=>{const section=elem('section','beagu-menu-group');section.append(...nodes);return section;};
  const brandNode=brandEl||menuBrand||(menuBrand=elem('a','beagu-menu-brand'));
  // v2.02.20 메뉴 상단 브랜드 통일: 머리글에 브랜드가 없는 화면(둘러보기)도 다른 화면과 같은 BAEGUINDEX 워드마크로 그린다.
  if(!brandEl){brandNode.href='index.html';brandNode.setAttribute('aria-label','배구지수 BAEGUINDEX 홈으로 이동');var bWord=elem('span','beagu-menu-wordmark','BAEGU');bWord.append(elem('span','beagu-menu-wordmark-accent','INDEX'));brandNode.replaceChildren(bWord);}
  nav.replaceChildren(brandNode,group(...services.slice(0,3)),group(heading,...services.slice(3,7)),subscriptionSection(),group(...services.slice(7)));
  html.dataset.serviceSidebar='1';
  if(active===toggle||active.id==='beagu-pocket-toggle'||active.closest?.('#beaguPocketDrawer'))desktopToggle.focus({preventScroll:true});
 }
 if(!userSized)collapsed=false;
 sidebar();measure();
 try{window.BeaguMemberGate?.apply();}catch(_){}
}
function onChange(media,handler){
 if(media.addEventListener)media.addEventListener('change',handler);else media.addListener(handler);
}
onChange(narrow,placeServices);
window.addEventListener('pageshow',()=>{
 if(narrow.matches===html.hasAttribute('data-service-sidebar'))placeServices();
});
onChange(roomy,()=>{sidebar();});
if(window.ResizeObserver)new ResizeObserver(measure).observe(header);
else window.addEventListener('resize',measure);
placeServices();
// v2.02.25: 「나의 기록」 메뉴는 회원번호 로그인(Lv.0부터)에게만 — 공용 게이트를 적용한다.
window.BeaguMemberGate?.apply();
}else if(narrow.addEventListener)narrow.addEventListener('change',sync);else if(narrow.addListener)narrow.addListener(sync);
})();
(function(){
'use strict';var input=document.getElementById('beagu-qna-search');if(!input)return;
var count=document.getElementById('beagu-qna-count');
function filter(){var q=input.value.trim().toLocaleLowerCase('ko');var n=0;Array.from(document.querySelectorAll('[data-beagu-qna]')).forEach(function(e){var match=!q||e.textContent.toLocaleLowerCase('ko').includes(q);e.hidden=!match;if(match)n++;});if(count)count.textContent=n+'개 질문';}
input.addEventListener('input',filter);document.addEventListener('beagu-qna-updated',filter);filter();
})();

// The shared-code hint is presentation only. The existing badge opens the
// existing dialog, which owns all sign-in, sign-out and focus handling.
document.addEventListener('DOMContentLoaded', () => {
  const badge = document.getElementById('beaguLevelState');
  const detail = document.getElementById('beaguParticipationDetail');
  if (!badge || !detail || document.getElementById('beaguSharedCodeGuide')) return;

  const label = document.createElement('span');
  label.id = 'beaguSharedCodeLabel';
  label.hidden = true;
  badge.after(label);
  const guide = document.createElement('section');
  guide.id = 'beaguSharedCodeGuide';
  guide.hidden = true;
  const title = document.createElement('h3');
  title.textContent = 'Lv.2로 승급했는데 표시되지 않나요?';
  const steps = document.createElement('ol');
  const device = document.createElement('li');
  device.textContent = '추천 링크를 발급한 기기에서 회원번호로 로그인하세요.';
  const card = document.createElement('li');
  const link = document.createElement('a');
  link.href = 'member-card.html';
  link.textContent = '나의 페이지 › 회원증';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', '나의 페이지 회원증 열기 (새 탭)');
  card.append(link, '에서 회원번호를 확인해 보관하세요.');
  const login = document.createElement('li');
  login.textContent = '이 창에서 회원번호를 입력하거나 회원증 PNG를 선택한 뒤 코드를 확인하고 로그인하세요.';
  steps.append(device, card, login);
  guide.append(title, steps);
  detail.append(guide);

  function clear() {
    guide.hidden = true;
    badge.removeAttribute('data-shared-hint');
    if (badge.getAttribute('aria-labelledby') === label.id) badge.removeAttribute('aria-labelledby');
  }
  function render() {
    const {level, accountLevel, authKind} = badge.dataset;
    if (authKind !== 'shared' || !['1','2'].includes(level) || accountLevel !== level) {
      clear();
      return;
    }
    // Keep the badge's original text node intact for the shared level controller.
    // v2.02.04: 우측 상단 레벨 배지는 Lv.N 하나만 표시한다(적립코드 로그인 문구 제거).
    label.textContent = 'Lv.' + level;
    badge.setAttribute('aria-labelledby', label.id);
    badge.removeAttribute('data-shared-hint');
    guide.hidden = false;
  }
  window.addEventListener('beagu:level-state-updated', render);
  window.addEventListener('beagu:participation-logged-out', clear);
  window.addEventListener('beagu:participation-authenticated', clear);
  render();
}, {once:true});
