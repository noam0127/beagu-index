/* v1.14.06 navigation drawer. Existing navigation is the no-JS fallback. */
(function(){
'use strict';
var header=document.querySelector('.beagu-unified-header')||document.querySelector('body > header');
if(!header||typeof HTMLDialogElement==='undefined'||!HTMLDialogElement.prototype.showModal||document.getElementById('beagu-site-drawer'))return;
var target=header.querySelector('.beagu-unified-inner')||header;
var toggle=document.createElement('button');toggle.type='button';toggle.className='beagu-drawer-toggle';toggle.textContent='☰';toggle.setAttribute('aria-label','메뉴 열기');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','beagu-site-drawer');
var drawer=document.createElement('dialog');drawer.id='beagu-site-drawer';drawer.setAttribute('aria-label','배구지수 메뉴');
var head=document.createElement('div');head.className='beagu-drawer-head';var brand=document.createElement('span');brand.textContent='BAEGUINDEX';head.append(brand);
var close=document.createElement('button');close.type='button';close.className='beagu-drawer-close';close.setAttribute('aria-label','메뉴 닫기');close.textContent='×';head.append(close);drawer.append(head);
var nav=document.createElement('nav');nav.setAttribute('aria-label','전체 메뉴');
var path=location.pathname.split('/').pop()||'index.html';
if(path==='school-report.html')path='search.html';
function group(name){var label=document.createElement('div');label.className='beagu-drawer-section';label.textContent=name;nav.append(label);}
function link(label,url){var a=document.createElement('a');a.textContent=label;a.href=url;if(url===path)a.setAttribute('aria-current','page');if(url.indexOf('https://')===0){a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',label+' (새 탭)');}nav.append(a);}
link('홈','index.html');link('학교 검색','search.html');link('학교 비교','statistics.html');group('교직문화');link('교직문화 리포트','culture-reports.html');link('Q&A','faq.html');group('함께하기');link('플레이','games.html');link('챌린지','challenge.html');link('커뮤니티 · YouTube','https://www.youtube.com/@CaribeManatee/community');group('안내');link('배구지수 소개','about.html');link('자료 해석 및 AI 활용','ai-guide.html');drawer.append(nav);
document.body.append(drawer);target.prepend(toggle);if(!header.classList.contains('beagu-unified-header'))header.classList.add('beagu-drawer-simple-header');document.documentElement.classList.add('beagu-drawer-enabled');
var previousOverflow='';
function open(){if(drawer.open)return;previousOverflow=document.body.style.overflow;drawer.showModal();document.body.style.overflow='hidden';toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','메뉴 닫기');close.focus();}
function shut(){if(drawer.open)drawer.close();}
toggle.addEventListener('click',function(){drawer.open?shut():open();});close.addEventListener('click',shut);
drawer.addEventListener('click',function(e){if(e.target===drawer){var r=drawer.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)shut();}});
drawer.addEventListener('close',function(){document.body.style.overflow=previousOverflow;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','메뉴 열기');toggle.focus();});
})();
(function(){
'use strict';var input=document.getElementById('beagu-qna-search');if(!input)return;
var count=document.getElementById('beagu-qna-count');
function filter(){var q=input.value.trim().toLocaleLowerCase('ko');var n=0;Array.from(document.querySelectorAll('[data-beagu-qna]')).forEach(function(e){var match=!q||e.textContent.toLocaleLowerCase('ko').includes(q);e.hidden=!match;if(match)n++;});if(count)count.textContent=n+'개 질문';}
input.addEventListener('input',filter);document.addEventListener('beagu-qna-updated',filter);filter();
})();