/* v1.15.00 phase 1: one static navigation; mobile disclosure enhances it. */
(function(){
'use strict';
var header=document.querySelector('.beagu-unified-header'),nav=header&&header.querySelector('#beagu-primary-nav');
if(!nav||document.getElementById('beagu-nav-toggle')||typeof window.matchMedia!=='function')return;
var inner=header.querySelector('.beagu-unified-inner'),narrow=window.matchMedia('(max-width: 768px)');
if(!inner)return;
// Human presentation only; retain every original static crawlable link.
var primary=['search.html','statistics.html','challenge.html'];
Array.from(nav.querySelectorAll('a[href]')).forEach(function(a){a.classList.toggle('beagu-human-nav-extra',!primary.includes(a.getAttribute('href'))&&!a.classList.contains('beagu-community-link'));});
inner.classList.add('beagu-human-nav');
var minimalHome=document.body.classList.contains('beagu-minimal-home');
function compact(){return minimalHome||narrow.matches;}
var toggle=document.createElement('button');toggle.type='button';toggle.id='beagu-nav-toggle';toggle.className='beagu-nav-toggle';toggle.textContent='메뉴';toggle.setAttribute('aria-controls',nav.id);
inner.insertBefore(toggle,nav);
function setOpen(open){toggle.setAttribute('aria-expanded',String(open));nav.classList.toggle('beagu-nav-collapsed',!open&&compact());}
function isOpen(){return toggle.getAttribute('aria-expanded')==='true';}
function close(restoreFocus){if(!compact()||!isOpen())return;setOpen(false);if(restoreFocus)toggle.focus();}
function sync(){var active=document.activeElement,focusWasInNav=nav.contains(active),focusWasOnToggle=active===toggle;var badge=inner.querySelector(':scope > .beagu-level-state-container');inner.classList.toggle('beagu-nav-compact',compact());if(minimalHome){if(badge&&badge.nextElementSibling!==toggle)inner.insertBefore(badge,toggle);if(toggle.nextElementSibling!==nav)inner.insertBefore(toggle,nav);if(badge&&badge.nextElementSibling!==toggle)inner.insertBefore(badge,toggle);if(nav!==inner.lastElementChild)inner.appendChild(nav);if(badge&&toggle.nextElementSibling!==badge)inner.insertBefore(toggle,badge);}else if(compact()&&inner.firstElementChild!==toggle)inner.prepend(toggle);if(badge){if(!minimalHome&&compact()){if(badge!==inner.lastElementChild)inner.appendChild(badge);}else if(!minimalHome&&!compact()&&nav.nextElementSibling!==badge)nav.after(badge);if(badge.contains(active)&&document.activeElement!==active)active.focus();}if(compact()&&badge&&toggle.nextElementSibling!==badge)inner.insertBefore(toggle,badge);toggle.hidden=!compact();setOpen(!compact());if(compact()&&focusWasInNav)toggle.focus();else if(!compact()&&focusWasOnToggle)(nav.querySelector('[aria-current="page"]:not(.beagu-human-nav-extra)')||nav.querySelector('a[href]:not(.beagu-human-nav-extra)'))?.focus();}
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