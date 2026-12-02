/* v1.15.00 phase 1: one static navigation; mobile disclosure enhances it. */
(function(){
'use strict';
var header=document.querySelector('.beagu-unified-header'),nav=header&&header.querySelector('#beagu-primary-nav');
if(!nav||document.getElementById('beagu-nav-toggle')||typeof window.matchMedia!=='function')return;
var inner=header.querySelector('.beagu-unified-inner'),narrow=window.matchMedia('(max-width: 768px)');
if(!inner)return;
var toggle=document.createElement('button');toggle.type='button';toggle.id='beagu-nav-toggle';toggle.className='beagu-nav-toggle';toggle.textContent='메뉴';toggle.setAttribute('aria-controls',nav.id);
inner.insertBefore(toggle,nav);
function setOpen(open){toggle.setAttribute('aria-expanded',String(open));nav.classList.toggle('beagu-nav-collapsed',!open&&narrow.matches);}
function isOpen(){return toggle.getAttribute('aria-expanded')==='true';}
function close(restoreFocus){if(!narrow.matches||!isOpen())return;setOpen(false);if(restoreFocus)toggle.focus();}
function sync(){var active=document.activeElement,focusWasInNav=nav.contains(active),focusWasOnToggle=active===toggle;var badge=inner.querySelector(':scope > .beagu-level-state-container');inner.classList.toggle('beagu-nav-compact',narrow.matches);if(badge){if(narrow.matches&&badge.nextElementSibling!==toggle)inner.insertBefore(badge,toggle);else if(!narrow.matches&&nav.nextElementSibling!==badge)nav.after(badge);if(badge.contains(active)&&document.activeElement!==active)active.focus();}toggle.hidden=!narrow.matches;setOpen(!narrow.matches);if(narrow.matches&&focusWasInNav)toggle.focus();else if(!narrow.matches&&focusWasOnToggle)(nav.querySelector('[aria-current="page"]')||nav.querySelector('a[href]'))?.focus();}
toggle.addEventListener('click',function(){setOpen(toggle.getAttribute('aria-expanded')!=='true');});
header.addEventListener('keydown',function(e){if(e.key==='Escape'&&narrow.matches&&isOpen()){e.preventDefault();close(true);}});
// A single disclosure: outside taps and keyboard departure must not leave it open.
document.addEventListener('click',function(e){if(!header.contains(e.target))close(nav.contains(document.activeElement));});
header.addEventListener('focusout',function(e){if(e.relatedTarget&&!header.contains(e.relatedTarget))close(false);});
nav.addEventListener('click',function(e){if(e.target.closest('a[href]'))close(nav.contains(document.activeElement));});
if(narrow.addEventListener)narrow.addEventListener('change',sync);else if(narrow.addListener)narrow.addListener(sync);
sync();
})();
(function(){
'use strict';var input=document.getElementById('beagu-qna-search');if(!input)return;
var count=document.getElementById('beagu-qna-count');
function filter(){var q=input.value.trim().toLocaleLowerCase('ko');var n=0;Array.from(document.querySelectorAll('[data-beagu-qna]')).forEach(function(e){var match=!q||e.textContent.toLocaleLowerCase('ko').includes(q);e.hidden=!match;if(match)n++;});if(count)count.textContent=n+'개 질문';}
input.addEventListener('input',filter);document.addEventListener('beagu-qna-updated',filter);filter();
})();