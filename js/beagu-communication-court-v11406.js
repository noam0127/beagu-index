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
var community=links.find(function(a){return a.classList.contains('beagu-community-link');});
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
var mobileRoutes=[['index.html','학교검색'],['search.html','지역검색'],['statistics.html','비교'],['games.html','게임'],['challenge.html','챌린지'],['survey.html','참여•통계']];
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
function setOpen(open){toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'메뉴 닫기':'메뉴 열기');nav.classList.toggle('beagu-nav-collapsed',!open&&compact());}
function isOpen(){return toggle.getAttribute('aria-expanded')==='true';}
function close(restoreFocus){if(!compact()||!isOpen())return;setOpen(false);if(restoreFocus)toggle.focus();}
function sync(){var active=document.activeElement,focusWasInNav=nav.contains(active),focusWasOnToggle=active===toggle;mobileMenu();var badge=inner.querySelector(':scope > .beagu-level-state-container');inner.classList.toggle('beagu-nav-compact',compact());if(minimalHome){if(badge&&badge.nextElementSibling!==toggle)inner.insertBefore(badge,toggle);if(toggle.nextElementSibling!==nav)inner.insertBefore(toggle,nav);if(badge&&badge.nextElementSibling!==toggle)inner.insertBefore(badge,toggle);if(nav!==inner.lastElementChild)inner.appendChild(nav);if(badge&&toggle.nextElementSibling!==badge)inner.insertBefore(toggle,badge);}else if(compact()&&inner.firstElementChild!==toggle)inner.prepend(toggle);if(badge){if(!minimalHome&&compact()){if(badge!==inner.lastElementChild)inner.appendChild(badge);}else if(!minimalHome&&!compact()&&nav.nextElementSibling!==badge)nav.after(badge);if(badge.contains(active)&&document.activeElement!==active)active.focus();}if(compact()&&badge&&toggle.nextElementSibling!==badge)inner.insertBefore(toggle,badge);toggle.hidden=!compact();setOpen(!compact());if(compact()&&focusWasInNav)toggle.focus();else if(!compact()&&focusWasOnToggle)(nav.querySelector('[aria-current="page"]:not(.beagu-human-nav-extra)')||nav.querySelector('a[href]:not(.beagu-human-nav-extra)'))?.focus();}
toggle.addEventListener('click',function(){setOpen(toggle.getAttribute('aria-expanded')!=='true');});
header.addEventListener('keydown',function(e){if(e.key==='Escape'&&compact()&&isOpen()){e.preventDefault();close(true);}});
// A single disclosure: outside taps and keyboard departure must not leave it open.
document.addEventListener('click',function(e){if(!header.contains(e.target))close(nav.contains(document.activeElement));});
header.addEventListener('focusout',function(e){if(e.relatedTarget&&!header.contains(e.relatedTarget))close(false);});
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
/* v1.31.00: local-only theme preference; honor legacy same-origin color-scheme
   media rules without cloning stylesheets, polling, or modifying access controls. */
(function(){
'use strict';
var root=document.documentElement,key='beagu-ui-theme-v1',system=matchMedia('(prefers-color-scheme: dark)'),allowed=['light','dark','system'],originals=new WeakMap(),mode='system';
try{var saved=localStorage.getItem(key);if(allowed.includes(saved))mode=saved;}catch(_){}
function setMedia(media){if(!media)return;var original=originals.get(media)||media.mediaText;if(!/prefers-color-scheme\s*:/i.test(original))return;originals.set(media,original);var next=mode==='system'?original:original.replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi,function(_,color){return color.toLowerCase()===mode?'(min-width: 0px)':'(max-width: 0px) and (min-width: 1px)';});try{if(media.mediaText!==next)media.mediaText=next;}catch(_){}}
function scanRules(rules){for(var i=0;i<rules.length;i++){var rule=rules[i];if(rule.media)setMedia(rule.media);try{if(rule.styleSheet)scanSheet(rule.styleSheet);else if(rule.cssRules)scanRules(rule.cssRules);}catch(_){}}}
function scanSheet(sheet){try{setMedia(sheet.media);scanRules(sheet.cssRules);}catch(_){}}
function apply(){root.dataset.beaguTheme=mode==='system'?(system.matches?'dark':'light'):mode;root.dataset.beaguThemePreference=mode;root.style.colorScheme=root.dataset.beaguTheme;for(var i=0;i<document.styleSheets.length;i++)scanSheet(document.styleSheets[i]);var select=document.getElementById('beaguThemeMode');if(select)select.value=mode;}
function install(){var nav=document.querySelector('#beagu-primary-nav');if(!nav||document.getElementById('beaguThemeMode'))return;var row=document.createElement('label');row.className='beagu-theme-setting';row.htmlFor='beaguThemeMode';var label=document.createElement('span');label.textContent='화면 설정';var select=document.createElement('select');select.id='beaguThemeMode';select.setAttribute('aria-label','화면 모드 선택');for(var item of [['system','시스템'],['light','라이트'],['dark','다크']]){var option=document.createElement('option');option.value=item[0];option.textContent=item[1];select.append(option);}select.value=mode;select.addEventListener('change',function(){if(!allowed.includes(select.value))return;mode=select.value;try{localStorage.setItem(key,mode);}catch(_){}apply();});row.append(label,select);nav.append(row);}
apply();install();
document.addEventListener('DOMContentLoaded',function(){apply();install();},{once:true});
document.addEventListener('load',function(e){if(e.target?.matches?.('link[rel="stylesheet"]')&&e.target.sheet)scanSheet(e.target.sheet);},true);
function onSystem(){if(mode==='system')apply();}if(system.addEventListener)system.addEventListener('change',onSystem);else system.addListener(onSystem);
window.addEventListener('storage',function(e){if(e.key===key||e.key===null){mode=allowed.includes(e.newValue)?e.newValue:'system';apply();}});
window.addEventListener('pageshow',function(){try{var v=localStorage.getItem(key);mode=allowed.includes(v)?v:'system';}catch(_){}apply();});
})();
