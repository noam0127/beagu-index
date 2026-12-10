/* v1.15.00 phase 1: one static navigation; mobile disclosure enhances it. */
(function(){
'use strict';
var header=document.querySelector('.beagu-unified-header'),nav=header&&header.querySelector('#beagu-primary-nav');
if(!nav||document.getElementById('beagu-nav-toggle')||typeof window.matchMedia!=='function')return;
var inner=header.querySelector('.beagu-unified-inner'),narrow=window.matchMedia('(max-width: 768px)');
if(!inner)return;
// Human presentation only; retain every original static crawlable link.
var primary=['index.html','statistics.html','games.html','challenge.html'];
var links=Array.from(nav.querySelectorAll(':scope > a[href]'));
var home=links.find(function(a){return a.getAttribute('href')==='index.html';});
var compare=links.find(function(a){return a.getAttribute('href')==='statistics.html';});
var play=links.find(function(a){return a.getAttribute('href')==='games.html';});
var challenge=links.find(function(a){return a.getAttribute('href')==='challenge.html';});
var community=links.find(function(a){return a.classList.contains('beagu-community-link')||a.getAttribute('href')==='https://www.youtube.com/@CaribeManatee/community';});
if(!community){community=document.createElement('a');community.href='https://www.youtube.com/@CaribeManatee/community';community.className='beagu-community-link';community.target='_blank';community.rel='noopener noreferrer';nav.appendChild(community);links.push(community);}
var brand=inner.querySelector(':scope > a.beagu-unified-brand');
if(brand&&!brand.classList.contains('beagu-wordmark')){brand.classList.add('beagu-wordmark');brand.classList.remove('mbti-brand');brand.setAttribute('aria-label','배구지수 BAEGUINDEX 홈으로 이동');var word=document.createElement('span');word.className='beagu-unified-name';word.textContent='BAEGU';var accent=document.createElement('span');accent.className='beagu-unified-name-accent';accent.textContent='INDEX';word.append(accent);brand.replaceChildren(word);}
if(home){home.textContent='검색';home.setAttribute('aria-label','검색 · 홈');if(brand)brand.setAttribute('href',home.getAttribute('href'));}
if(compare)compare.textContent='비교';
if(play){play.textContent='플레이';play.classList.remove('beagu-human-nav-extra');}

if(challenge)challenge.textContent='챌린지';
// Rename existing survey navigation only; keep form CTA and route unchanged.
links.forEach(function(a){if(a.getAttribute('href')==='survey.html'){a.textContent='참여•통계';a.setAttribute('aria-label','참여•통계');}});
if(community&&!community.querySelector('.beagu-community-text')){
  var label=document.createElement('span');label.className='beagu-community-text';
  var name=document.createElement('span');name.textContent='커뮤니티';
  var detail=document.createElement('small');detail.textContent='카리브해매너티 · YouTube';
  label.append(name,detail);community.replaceChildren(label);
}
links.forEach(function(a){a.classList.toggle('beagu-human-nav-extra',!primary.includes(a.getAttribute('href'))&&a!==community);});
[home,compare,play,challenge,community].filter(Boolean).reverse().forEach(function(a){nav.prepend(a);});
inner.classList.add('beagu-human-nav');
/* v1.29.07.02: one menu contract across desktop and mobile. Original secondary links remain crawlable. */
var mobileRoutes=[['index.html','학교·지역찾기'],['statistics.html','비교'],['games.html','게임'],['challenge.html','챌린지'],['survey.html','참여•통계']];
function mobileMenu(){
 inner.dataset.v120Mobile=String(compact());
 if(inner.dataset.beaguMenuUnified==='true')return;
 inner.dataset.beaguMenuUnified='true';
 var originalLinks=Array.from(nav.querySelectorAll(':scope > a[href]'));
 originalLinks.forEach(function(a){a.classList.add('beagu-human-nav-extra');});
 mobileRoutes.forEach(function(route){
  var a=originalLinks.find(function(link){return link.getAttribute('href')===route[0];});
  if(!a){a=document.createElement('a');a.setAttribute('href',route[0]);if(location.pathname.endsWith('/'+route[0]))a.setAttribute('aria-current','page');}
  a.textContent=route[1];a.setAttribute('aria-label',route[1]);a.classList.remove('beagu-human-nav-extra');a.dataset.v120Menu='card';nav.appendChild(a);
 });
 if(community){community.classList.remove('beagu-human-nav-extra');community.dataset.v120Menu='community';nav.appendChild(community);}
}

// v1.20.02: launcher motion only; no changes to authentication or content visibility.
if(/^(?:|index\.html|search\.html|search-lv1\.html|school-report\.html|statistics\.html|games\.html|challenge\.html|culture-reports\.html|faq\.html|about\.html|ai-guide\.html|levels\.html|research\.html|methodology\.html|survey\.html|release-policy\.html|school-culture\.html|work-environment\.html|democratic-culture\.html|arcade-history\.html)$/i.test(location.pathname.split('/').pop()||'')){document.body.dataset.beaguMotion='v1';if(!document.body.classList.contains('beagu-minimal-home'))document.body.dataset.beaguHomeTheme='v1';}
var minimalHome=document.body.classList.contains('beagu-minimal-home');
function compact(){return true;}
var toggle=document.createElement('button');toggle.type='button';toggle.id='beagu-nav-toggle';toggle.className='beagu-nav-toggle';toggle.textContent='메뉴';toggle.setAttribute('aria-label','메뉴 열기');toggle.setAttribute('aria-controls',nav.id);
inner.insertBefore(toggle,nav);

/* v2.00.01: mobile push navigation. Desktop/static routes stay unchanged. */
var drawer=null,drawerLinks=[],drawerLevel=null,root=document.documentElement;
var mobileGroups=[
 ['탐색',[
 ['index.html','홈','M3 11 12 3l9 8v10h-6v-7H9v7H3z'],
 ['index.html?view=search','검색','M16 16l5 5M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z'],
 ['statistics.html','비교','M3 4h7v16H3zM14 4h7v16h-7z'],
 ['survey.html','참여통계','M3 20h18M6 16v-5M12 16V4M18 16V8']
 ]],
 ['함께하기',[
 ['honor-hall.html','명예의 전당','M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 5 4m9-7h4v3a4 4 0 0 1-5 4M12 15v5m-4 1h8'],
 ['school-mbti.html','학교MBTI','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'],
 ['games.html','플레이','M7 7h10a5 5 0 0 1 4.8 4l1 4a3 3 0 0 1-5 2l-3-2h-5l-3 2a3 3 0 0 1-5-2l1-4A5 5 0 0 1 7 7ZM7 9v6m-3-3h6m5-1h.01m3 2h.01'],
 ['challenge.html','챌린지','M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 9 3 3 7-7']
 ]]
];
function activeRoute(){
 var p=location.pathname.split('/').pop()||'index.html',q=new URLSearchParams(location.search);
 if(p==='index.html')return q.get('view')==='search'||q.get('q')?'index.html?view=search':'index.html';
 if(['search.html','search-lv1.html','search-lv2.html','school-report.html'].includes(p))return 'index.html?view=search';
 return p;
}
function markCurrent(){var active=activeRoute();drawerLinks.forEach(function(a){if(a.getAttribute('href')===active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});}
function makeIcon(path){
 var ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','24');svg.setAttribute('height','24');svg.setAttribute('aria-hidden','true');
 p.setAttribute('d',path);p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.8');p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');svg.append(p);return svg;
}
function syncDrawerLevel(){var badge=document.getElementById('beaguLevelState');if(drawerLevel)drawerLevel.textContent=badge?.textContent?.trim()||'열람 레벨';}
function setExpanded(open){toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'메뉴 닫기':'메뉴 열기');}
function installMobileDrawer(){
 if(window.self!==window.top||typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return;
 // Only enable on pages that have loaded the matching stylesheet.
 if(!document.querySelector('link[href*="beagu-mobile-court-v20001.css"]'))return;
 drawer=document.createElement('dialog');drawer.id='beagu-mobile-court';drawer.setAttribute('aria-label','배구지수 주요 메뉴');
 var panel=document.createElement('div');panel.className='beagu-mobile-court-panel';
 var title=document.createElement('h2');title.className='beagu-mobile-court-title';title.textContent='배구지수';panel.append(title);
 var menu=document.createElement('div');menu.className='beagu-mobile-court-menu';menu.setAttribute('role','navigation');menu.setAttribute('aria-label','주요 메뉴');
 mobileGroups.forEach(function(group){
  var section=document.createElement('div');section.className='beagu-mobile-court-group';section.setAttribute('role','group');section.setAttribute('aria-label',group[0]);
  var label=document.createElement('h3');label.textContent=group[0];section.append(label);
  group[1].forEach(function(route){
   var a=document.createElement('a');a.setAttribute('href',route[0]);a.append(makeIcon(route[2]),document.createTextNode(route[1]));section.append(a);drawerLinks.push(a);
   a.addEventListener('click',function(e){var path=location.pathname.split('/').pop()||'index.html',target=route[0].split('?')[0];if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&path===target&&activeRoute()===route[0]){e.preventDefault();close(true);}});
  });menu.append(section);
 });panel.append(menu);
 var footer=document.createElement('div');footer.className='beagu-mobile-court-footer';
 drawerLevel=document.createElement('a');drawerLevel.href='levels.html';drawerLevel.setAttribute('aria-label','열람 레벨 안내');footer.append(drawerLevel);panel.append(footer);
 var dismiss=document.createElement('button');dismiss.type='button';dismiss.className='beagu-mobile-court-dismiss';dismiss.setAttribute('aria-label','메뉴 닫기');dismiss.addEventListener('click',function(){close(true);});
 drawer.append(panel,dismiss);document.body.append(drawer);markCurrent();syncDrawerLevel();
 var badge=document.getElementById('beaguLevelState');if(badge&&typeof MutationObserver==='function')new MutationObserver(syncDrawerLevel).observe(badge,{attributes:true,childList:true,subtree:true,characterData:true});
 window.addEventListener('beagu:level-state-updated',syncDrawerLevel);window.addEventListener('beagu:discovery-view-change',markCurrent);window.addEventListener('popstate',markCurrent);
 drawer.addEventListener('cancel',function(e){e.preventDefault();close(true);});
 drawer.addEventListener('close',function(){if(drawer.open)return;root.classList.remove('beagu-mobile-court-open');if(narrow.matches)setExpanded(false);});
 var start=null;
 panel.addEventListener('pointerdown',function(e){if(e.pointerType==='touch')start={x:e.clientX,y:e.clientY,id:e.pointerId};});
 panel.addEventListener('pointercancel',function(){start=null;});
 panel.addEventListener('pointerup',function(e){if(!start||start.id!==e.pointerId)return;var dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(dx < -65&&Math.abs(dx)>Math.abs(dy)*1.5)close(true);});
 window.addEventListener('pagehide',function(){if(drawer.open)setOpen(false);});
}
installMobileDrawer();
function setOpen(open){
 var mobile=!!drawer&&narrow.matches;
 root.classList.toggle('beagu-mobile-court-enabled',mobile);
 toggle.setAttribute('aria-controls',mobile?drawer.id:nav.id);
 if(mobile){
  nav.classList.add('beagu-nav-collapsed');
  if(open){
   markCurrent();syncDrawerLevel();
   try{if(!drawer.open)drawer.showModal();root.classList.add('beagu-mobile-court-open');setExpanded(true);return;}
   catch(_){root.classList.remove('beagu-mobile-court-open','beagu-mobile-court-enabled');toggle.setAttribute('aria-controls',nav.id);}
  }else{
   root.classList.remove('beagu-mobile-court-open');if(drawer.open)drawer.close();setExpanded(false);return;
  }
 }
 if(drawer?.open)drawer.close();root.classList.remove('beagu-mobile-court-open');setExpanded(open);nav.classList.toggle('beagu-nav-collapsed',!open&&compact());
}
function isOpen(){return toggle.getAttribute('aria-expanded')==='true';}
function close(restoreFocus){if(!compact()||!isOpen())return;setOpen(false);if(restoreFocus)toggle.focus({preventScroll:true});}
function sync(){var active=document.activeElement,focusWasInNav=nav.contains(active)||!!drawer?.contains(active),focusWasOnToggle=active===toggle;mobileMenu();var badge=inner.querySelector(':scope > .beagu-level-state-container');inner.classList.toggle('beagu-nav-compact',compact());if(minimalHome){if(badge&&badge.nextElementSibling!==toggle)inner.insertBefore(badge,toggle);if(toggle.nextElementSibling!==nav)inner.insertBefore(toggle,nav);if(badge&&badge.nextElementSibling!==toggle)inner.insertBefore(badge,toggle);if(nav!==inner.lastElementChild)inner.appendChild(nav);if(badge&&toggle.nextElementSibling!==badge)inner.insertBefore(toggle,badge);}else if(compact()&&inner.firstElementChild!==toggle)inner.prepend(toggle);if(badge){if(!minimalHome&&compact()){if(badge!==inner.lastElementChild)inner.appendChild(badge);}else if(!minimalHome&&!compact()&&nav.nextElementSibling!==badge)nav.after(badge);if(badge.contains(active)&&document.activeElement!==active)active.focus();}if(compact()&&badge&&toggle.nextElementSibling!==badge)inner.insertBefore(toggle,badge);toggle.hidden=!compact();setOpen(!compact());if(compact()&&focusWasInNav)toggle.focus({preventScroll:true});else if(!compact()&&focusWasOnToggle)(nav.querySelector('[aria-current="page"]:not(.beagu-human-nav-extra)')||nav.querySelector('a[href]:not(.beagu-human-nav-extra)'))?.focus();}
toggle.addEventListener('click',function(){setOpen(toggle.getAttribute('aria-expanded')!=='true');});
header.addEventListener('keydown',function(e){if(e.key==='Escape'&&compact()&&isOpen()){e.preventDefault();close(true);}});
// A single disclosure: outside taps and keyboard departure must not leave it open.
document.addEventListener('click',function(e){if(!drawer?.open&&!header.contains(e.target))close(nav.contains(document.activeElement));});
header.addEventListener('focusout',function(e){if(!drawer?.open&&e.relatedTarget&&!header.contains(e.relatedTarget))close(false);});
nav.addEventListener('click',function(e){if(!e.target.closest('a[href]'))return;
// Let the native anchor activation finish before hiding its ancestor or moving focus.
setTimeout(function(){close(nav.contains(document.activeElement));},0);});
if(narrow.addEventListener)narrow.addEventListener('change',sync);else if(narrow.addListener)narrow.addListener(sync);
sync();
if(!inner.querySelector(':scope > .beagu-level-state-container')){var badgeContainer=document.querySelector('.beagu-level-state-container');if(badgeContainer){inner.insertBefore(badgeContainer,nav);sync();}}
})();
(function(){
'use strict';var input=document.getElementById('beagu-qna-search');if(!input)return;
var count=document.getElementById('beagu-qna-count');
function filter(){var q=input.value.trim().toLocaleLowerCase('ko');var n=0;Array.from(document.querySelectorAll('[data-beagu-qna]')).forEach(function(e){var match=!q||e.textContent.toLocaleLowerCase('ko').includes(q);e.hidden=!match;if(match)n++;});if(count)count.textContent=n+'개 질문';}
input.addEventListener('input',filter);document.addEventListener('beagu-qna-updated',filter);filter();
})();
/* Fixed light presentation: ignore old saved preferences and OS color mode.
   Reuse the existing same-origin stylesheet media normalization; no new requests. */
(function(){
'use strict';
var root=document.documentElement,mode='light',originals=new WeakMap();
function setMedia(media){if(!media)return;var original=originals.get(media)||media.mediaText;if(!/prefers-color-scheme\s*:/i.test(original))return;originals.set(media,original);var next=original.replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi,function(_,color){return color.toLowerCase()===mode?'(min-width: 0px)':'(max-width: 0px) and (min-width: 1px)';});try{if(media.mediaText!==next)media.mediaText=next;}catch(_){}}
function scanRules(rules){for(var i=0;i<rules.length;i++){var rule=rules[i];if(rule.media)setMedia(rule.media);try{if(rule.styleSheet)scanSheet(rule.styleSheet);else if(rule.cssRules)scanRules(rule.cssRules);}catch(_){}}}
function scanSheet(sheet){try{setMedia(sheet.media);scanRules(sheet.cssRules);}catch(_){}}
function apply(){root.dataset.beaguTheme=mode;root.dataset.beaguThemePreference=mode;root.style.colorScheme=mode;for(var i=0;i<document.styleSheets.length;i++)scanSheet(document.styleSheets[i]);document.querySelectorAll('.beagu-theme-setting').forEach(function(row){row.remove();});}
apply();
document.addEventListener('DOMContentLoaded',apply,{once:true});
document.addEventListener('load',function(e){if(e.target?.matches?.('link[rel="stylesheet"]')&&e.target.sheet)scanSheet(e.target.sheet);},true);
window.addEventListener('pageshow',apply);
})();
