/* v1.15.00 phase 1: one static navigation; mobile disclosure enhances it. */
(function(){
'use strict';
var header=document.querySelector('.beagu-unified-header'),nav=header&&header.querySelector('#beagu-primary-nav');
if(!nav||document.getElementById('beagu-nav-toggle')||typeof window.matchMedia!=='function')return;
var inner=header.querySelector('.beagu-unified-inner'),narrow=window.matchMedia('(max-width: 768px)');
if(!inner)return;
// Human presentation only; retain every original static crawlable link.
var newRoutes=[['school-mbti.html','MBTI 유형'],['honor-hall.html','명예의 전당']];
newRoutes.forEach(function(route){var a=Array.from(nav.querySelectorAll(':scope > a[href]')).find(function(link){return link.getAttribute('href')===route[0];});if(!a){a=document.createElement('a');a.href=route[0];a.textContent=route[1];nav.appendChild(a);}if(location.pathname.split('/').pop()===route[0])a.setAttribute('aria-current','page');});
var primary=['index.html','statistics.html','games.html','challenge.html','school-mbti.html','honor-hall.html'];
var links=Array.from(nav.querySelectorAll(':scope > a[href]'));
links.forEach(function(a){if(a.getAttribute('href')==='survey.html'){a.textContent='참여•통계';a.setAttribute('aria-label','참여•통계');}});
var home=links.find(function(a){return a.getAttribute('href')==='index.html';});
var compare=links.find(function(a){return a.getAttribute('href')==='statistics.html';});
var play=links.find(function(a){return a.getAttribute('href')==='games.html';});
var challenge=links.find(function(a){return a.getAttribute('href')==='challenge.html';});
var community=links.find(function(a){return a.classList.contains('beagu-community-link');});
var brand=inner.querySelector(':scope > a.beagu-unified-brand');
if(home){home.textContent='검색';home.setAttribute('aria-label','검색 · 홈');if(brand)brand.setAttribute('href',home.getAttribute('href'));}
if(compare)compare.textContent='비교';
if(play){play.textContent='플레이';play.classList.remove('beagu-human-nav-extra');}

if(challenge)challenge.textContent='챌린지';
if(community&&!community.querySelector('.beagu-community-text')){
  var label=document.createElement('span');label.className='beagu-community-text';
  var name=document.createElement('span');name.textContent='커뮤니티';
  var detail=document.createElement('small');detail.textContent='카리브해매너티 · YouTube';
  label.append(name,detail);community.replaceChildren(label);
}
links.forEach(function(a){a.classList.toggle('beagu-human-nav-extra',!primary.includes(a.getAttribute('href'))&&a!==community);});
[home,compare,play,challenge,community].filter(Boolean).reverse().forEach(function(a){nav.prepend(a);});
inner.classList.add('beagu-human-nav');
/* V20 mobile: same anchors, mobile order only; restore exact desktop presentation. */
var originalNodes=Array.from(nav.childNodes);
var originalLinks=Array.from(nav.querySelectorAll(':scope > a[href]')).map(function(a){
 return {a:a,nodes:Array.from(a.childNodes),extra:a.classList.contains('beagu-human-nav-extra')};
});
var mobileRoutes=[['index.html','학교검색'],['search.html','지역검색'],['statistics.html','비교'],['games.html','게임'],['challenge.html','챌린지'],['survey.html','참여•통계'],['school-mbti.html','MBTI 유형'],['honor-hall.html','명예의 전당']];
var surveyFallback=null;
function mobileMenu(){
 var mobile=narrow.matches;
 if((inner.dataset.v120Mobile==='true')===mobile)return;
 if(!mobile){
  delete inner.dataset.v120Mobile;
  if(surveyFallback){surveyFallback.remove();surveyFallback=null;}
  originalLinks.forEach(function(o){o.a.replaceChildren.apply(o.a,o.nodes);o.a.classList.toggle('beagu-human-nav-extra',o.extra);delete o.a.dataset.v120Menu;});
  originalNodes.forEach(function(n){nav.appendChild(n);});
  return;
 }
 inner.dataset.v120Mobile='true';
 originalLinks.forEach(function(o){o.a.classList.add('beagu-human-nav-extra');});
 mobileRoutes.forEach(function(route){
  var item=originalLinks.find(function(o){return o.a.getAttribute('href')===route[0];});
  var a=item&&item.a;
  if(!a&&route[0]==='survey.html'){a=document.createElement('a');a.setAttribute('href','survey.html');if(location.pathname.endsWith('/survey.html'))a.setAttribute('aria-current','page');surveyFallback=a;}
  if(!a)return;
  a.textContent=route[1];a.classList.remove('beagu-human-nav-extra');a.dataset.v120Menu='card';nav.appendChild(a);
 });
 var community=originalLinks.find(function(o){return o.a.classList.contains('beagu-community-link');});
 if(community){community.a.classList.remove('beagu-human-nav-extra');community.a.dataset.v120Menu='community';nav.appendChild(community.a);}
}


// v1.20.02: launcher motion only; no changes to authentication or content visibility.
if(/^(?:|index\.html|search\.html|search-lv1\.html|school-report\.html|statistics\.html|games\.html|challenge\.html|culture-reports\.html|faq\.html|about\.html|ai-guide\.html|levels\.html|research\.html|methodology\.html|survey\.html|release-policy\.html|school-culture\.html|work-environment\.html|democratic-culture\.html|arcade-history\.html)$/i.test(location.pathname.split('/').pop()||'')){document.body.dataset.beaguMotion='v1';if(!document.body.classList.contains('beagu-minimal-home'))document.body.dataset.beaguHomeTheme='v1';}
var minimalHome=document.body.classList.contains('beagu-minimal-home');
function compact(){return minimalHome||narrow.matches;}
var toggle=document.createElement('button');toggle.type='button';toggle.id='beagu-nav-toggle';toggle.className='beagu-nav-toggle';toggle.textContent='메뉴';toggle.setAttribute('aria-controls',nav.id);
inner.insertBefore(toggle,nav);
function setOpen(open){toggle.setAttribute('aria-expanded',String(open));nav.classList.toggle('beagu-nav-collapsed',!open&&compact());}
function isOpen(){return toggle.getAttribute('aria-expanded')==='true';}
function close(restoreFocus){if(!compact()||!isOpen())return;setOpen(false);if(restoreFocus)toggle.focus();}
function sync(){var active=document.activeElement,focusWasInNav=nav.contains(active),focusWasOnToggle=active===toggle;mobileMenu();if(play&&!narrow.matches)play.textContent=compact()?'게임':'플레이';var badge=inner.querySelector(':scope > .beagu-level-state-container');inner.classList.toggle('beagu-nav-compact',compact());if(minimalHome){if(badge&&badge.nextElementSibling!==toggle)inner.insertBefore(badge,toggle);if(toggle.nextElementSibling!==nav)inner.insertBefore(toggle,nav);if(badge&&badge.nextElementSibling!==toggle)inner.insertBefore(badge,toggle);if(nav!==inner.lastElementChild)inner.appendChild(nav);if(badge&&toggle.nextElementSibling!==badge)inner.insertBefore(toggle,badge);}else if(compact()&&inner.firstElementChild!==toggle)inner.prepend(toggle);if(badge){if(!minimalHome&&compact()){if(badge!==inner.lastElementChild)inner.appendChild(badge);}else if(!minimalHome&&!compact()&&nav.nextElementSibling!==badge)nav.after(badge);if(badge.contains(active)&&document.activeElement!==active)active.focus();}if(compact()&&badge&&toggle.nextElementSibling!==badge)inner.insertBefore(toggle,badge);toggle.hidden=!compact();setOpen(!compact());if(compact()&&focusWasInNav)toggle.focus();else if(!compact()&&focusWasOnToggle)(nav.querySelector('[aria-current="page"]:not(.beagu-human-nav-extra)')||nav.querySelector('a[href]:not(.beagu-human-nav-extra)'))?.focus();}
toggle.addEventListener('click',function(){setOpen(toggle.getAttribute('aria-expanded')!=='true');});
header.addEventListener('keydown',function(e){if(e.key==='Escape'&&compact()&&isOpen()){e.preventDefault();close(true);}});
// A single disclosure: outside taps and keyboard departure must not leave it open.
document.addEventListener('click',function(e){if(!header.contains(e.target))close(nav.contains(document.activeElement));});
header.addEventListener('focusout',function(e){if(e.relatedTarget&&!header.contains(e.relatedTarget))close(false);});
nav.addEventListener('click',function(e){if(!e.target.closest('a[href]'))return;
// Let the native anchor activation finish before hiding its ancestor or moving focus.
if(minimalHome){setTimeout(function(){close(nav.contains(document.activeElement));},0);return;}
close(nav.contains(document.activeElement));});
if(narrow.addEventListener)narrow.addEventListener('change',sync);else if(narrow.addListener)narrow.addListener(sync);
sync();
})();
(function(){
'use strict';var input=document.getElementById('beagu-qna-search');if(!input)return;
var count=document.getElementById('beagu-qna-count');
function filter(){var q=input.value.trim().toLocaleLowerCase('ko');var n=0;Array.from(document.querySelectorAll('[data-beagu-qna]')).forEach(function(e){var match=!q||e.textContent.toLocaleLowerCase('ko').includes(q);e.hidden=!match;if(match)n++;});if(count)count.textContent=n+'개 질문';}
input.addEventListener('input',filter);document.addEventListener('beagu-qna-updated',filter);filter();
})();