/* Modal mobile navigation and the responsive Bolly sidebar. */
(function(){
'use strict';
if(window.self!==window.top||new URLSearchParams(location.search).get('home_embed')==='1')return;
const menu=window.BeaguSchoolMenu;
if(!menu)return;
const d=document,h=d.documentElement,chat=d.getElementById('bollySideMenu');
const mobile=window.BeaguMobileLayout||window.matchMedia('(max-width: 768px)');
const dialogs=typeof HTMLDialogElement!=='undefined'&&!!HTMLDialogElement.prototype.showModal;
if(!dialogs){
 // Preserve the inline Bolly fallback on older browsers without modal dialogs.
 if(chat){
  const trigger=d.getElementById('bollyMenuToggle');
  const setOpen=value=>{chat.classList.toggle('open',value);trigger.setAttribute('aria-expanded',String(value));};
  trigger.addEventListener('click',()=>setOpen(!chat.classList.contains('open')));
  d.addEventListener('keydown',e=>{if(e.key==='Escape')setOpen(false);});
  d.addEventListener('click',e=>{if(!chat.contains(e.target)&&e.target!==trigger)setOpen(false);});
 }
 return;
}
const elem=(tag,cls,txt)=>{const n=d.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
let teardown=null;
function mount(){
const t=d.getElementById(chat?'bollyMenuToggle':'beagu-nav-toggle');if(!t)return null;
const abort=new AbortController(),on=(target,event,handler,options={})=>target.addEventListener(event,handler,{...options,signal:abort.signal});
const dialog=elem('dialog');dialog.id='beaguPocketDrawer';dialog.setAttribute('aria-label','배구지수 메뉴');
const panel=elem('div','beagu-pocket-panel');
const nav=chat||elem('nav');
nav.setAttribute('aria-label','배구지수 메뉴');
if(chat)nav.classList.remove('bolly-side');
panel.append(nav);
const dismiss=elem('button','beagu-pocket-dismiss');
dismiss.type='button';dismiss.setAttribute('aria-label','메뉴 바깥 닫기');dismiss.tabIndex=-1;
dialog.append(panel,dismiss);d.body.append(dialog);
menu.build(nav,chat?'bolly':'pocket',close);
window.BeaguChatMenuGate?.();
const toggle=chat?t:t.cloneNode(false);
if(!chat){toggle.id='beagu-pocket-toggle';toggle.textContent='☰ 메뉴';toggle.removeAttribute('hidden');t.after(toggle);}
toggle.setAttribute('aria-controls',dialog.id);toggle.setAttribute('aria-haspopup','dialog');
toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','메뉴 열기');h.dataset.pocketShell='1';
if(d.activeElement===t||h.dataset.beaguMenuFocus==='1')toggle.focus({preventScroll:true});
delete h.dataset.beaguMenuFocus;
let lastFocus=null,lastPosition=null,epoch=0;
function restorePosition(position){if(position)window.scrollTo({left:position.x,top:position.y,behavior:'instant'});}
function reset(){if(dialog.open)return;const position=lastPosition;lastPosition=null;delete h.dataset.pocketOpen;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','메뉴 열기');toggle.classList.remove('is-hidden');toggle.removeAttribute('aria-hidden');void toggle.offsetWidth;if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});lastFocus=null;restorePosition(position);if(position){const ticket=++epoch;window.requestAnimationFrame(()=>{if(ticket===epoch&&!dialog.open&&dialog.isConnected)restorePosition(position);});}}
function open(fromToggle=false){
 if(!mobile.matches||dialog.open)return;
 ++epoch;lastPosition={x:window.scrollX,y:window.scrollY};lastFocus=fromToggle?toggle:d.activeElement;
 menu.refresh();
 const more=nav.querySelector('.bsm-more');
 more.open=!!more.querySelector('[aria-current="page"]');
 try{dialog.showModal();}catch{lastFocus=null;lastPosition=null;return;}
 h.dataset.pocketOpen='1';toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','메뉴 닫기');
 toggle.classList.add('is-hidden');toggle.setAttribute('aria-hidden','true');
 panel.scrollTop=0;
 const current=nav.querySelector('[aria-current="page"]:not([hidden])')||nav.querySelector('[data-school-route="home"]');
 current.focus({preventScroll:true});
 if(current.getBoundingClientRect().bottom>panel.getBoundingClientRect().bottom)
  panel.scrollTop+=current.getBoundingClientRect().bottom-panel.getBoundingClientRect().bottom+8;
 restorePosition(lastPosition);
}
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
let start=null;on(d,'touchstart',e=>{const p=e.touches[0];start=!h.hasAttribute('data-beagu-tour-open')&&mobile.matches&&e.touches.length===1&&p&&(dialog.open||(p.clientX<18&&!d.querySelector('dialog[open]')))&&!e.target.closest?.('input,textarea,select,[contenteditable]')?{x:p.clientX,y:p.clientY}:null;},{passive:true});
on(d,'touchend',e=>{if(!start)return;const p=e.changedTouches[0];if(!p){start=null;return;}const dx=p.clientX-start.x,dy=p.clientY-start.y;start=null;if(Math.abs(dy)>40||Math.abs(dx)<75)return;if(dialog.open&&dx<0)close();else if(!dialog.open&&dx>0)open();},{passive:true});on(d,'touchcancel',()=>{start=null;},{passive:true});on(window,'pagehide',()=>{start=null;if(dialog.open)close();});
return ()=>{
 const hadFocus=dialog.contains(d.activeElement)||d.activeElement===toggle;
 close();abort.abort();
 if(chat){nav.classList.add('bolly-side');t.after(nav);toggle.setAttribute('aria-controls',nav.id);}
 else toggle.remove();
 dialog.remove();delete h.dataset.pocketShell;delete h.dataset.pocketOpen;
 if(hadFocus&&!chat&&t.isConnected&&t.getClientRects().length)t.focus({preventScroll:true});
};
}
function sync(){
 if(mobile.matches){if(!teardown)teardown=mount();}
 else {
  if(teardown){teardown();teardown=null;}
  if(chat&&(!chat.dataset.schoolMenu||chat.querySelector('.bsm-close'))){
   menu.build(chat,'bolly');window.BeaguChatMenuGate?.();
  }
 }
}
if(mobile.addEventListener)mobile.addEventListener('change',sync);else mobile.addListener(sync);
window.addEventListener('pageshow',sync);
sync();
})();
