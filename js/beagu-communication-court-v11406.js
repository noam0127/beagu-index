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
var menu=window.BeaguSchoolMenu;
if(!menu)return;
var links=Array.from(nav.querySelectorAll(':scope > a[href]'));
var community=links.find(function(a){return a.classList.contains('beagu-community-link')||a.getAttribute('href')==='https://www.youtube.com/@CaribeManatee/community';});
if(!community){community=document.createElement('a');community.href='https://www.youtube.com/@CaribeManatee/community';community.className='beagu-community-link';community.target='_blank';community.rel='noopener noreferrer';nav.appendChild(community);links.push(community);}
var brand=inner.querySelector(':scope > a.beagu-unified-brand');
if(brand&&!brand.classList.contains('beagu-wordmark')){brand.classList.add('beagu-wordmark');brand.classList.remove('mbti-brand');brand.setAttribute('aria-label','배구지수 BAEGUINDEX 홈으로 이동');var word=document.createElement('span');word.className='beagu-unified-name';word.textContent='BAEGU';var accent=document.createElement('span');accent.className='beagu-unified-name-accent';accent.textContent='INDEX';word.append(accent);brand.replaceChildren(word);}
if(community&&!community.querySelector('.beagu-community-text')){
  var label=document.createElement('span');label.className='beagu-community-text';
  var name=document.createElement('span');name.textContent='커뮤니티';
  var detail=document.createElement('small');detail.textContent='카리브해매너티 · YouTube';
  label.append(name,detail);community.replaceChildren(label);
}
inner.classList.add('beagu-human-nav');
var mobileRoutes=menu.routes.filter(r=>r.href).map(r=>[r.href,r.label]);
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
const icon=menu.icon;
const routes=menu.routes.filter(r=>r.href).map(r=>[r.href,r.label,r.key]);
const services=routes.map(([href,label,key])=>{
 const link=elem('a','beagu-home-service-link');
 link.href=href;link.dataset.homeService=key;link.dataset.v120Menu='card';
 if(key==='recent'){link.dataset.beaguMemberOnly='';link.hidden=true;}
 link.setAttribute('aria-label',label);link.title=label;
 if(key===menu.active)link.setAttribute('aria-current','page');
 link.append(icon(key),elem('span','beagu-home-service-label',label));
 return link;
});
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
  e.preventDefault();collapsed=true;userSized=true;sidebar();nav.querySelector('[data-school-route=home]')?.focus({preventScroll:true});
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
const brandEl=inner.querySelector('a.beagu-unified-brand');
function placeServices(){
 const active=doc.activeElement,wasDesktop=active===desktopToggle||nav.contains(active)||(restoreMobileFocus&&active===doc.body);
 restoreMobileFocus=false;
 if(narrow.matches){
  delete html.dataset.serviceSidebar;
  delete nav.dataset.schoolMenu;
  if(brandEl&&brandEl.parentElement!==inner)inner.insertBefore(brandEl,inner.querySelector('#beagu-primary-nav')||nav);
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
  if(brandEl)brandEl.remove();
  menu.build(nav,'desktop');
  html.dataset.serviceSidebar='1';
  if(active===toggle||active.id==='beagu-pocket-toggle'||active.closest?.('#beaguPocketDrawer'))nav.querySelector('[data-school-route=home]')?.focus({preventScroll:true});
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
  link.textContent = '메뉴 상단의 회원증';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', '메뉴 상단 회원증 열기 (새 탭)');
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

// Optional enhancement. Never wait for the social service to render existing navigation.
if (window.self === window.top && !location.pathname.endsWith('/tweet.html') &&
    !location.pathname.includes('/admin') && document.querySelector('script[src*="beagu-bolly-widget-v1"]')) {
  const script = document.createElement('script');
  script.src = 'js/tweets.js?v=20270102-tweets4';
  document.head.append(script);
}
