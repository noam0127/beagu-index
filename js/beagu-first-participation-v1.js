/* Public first-participation honors. School identity and survey year only.
 * This presentation module never requests or stores survey responses. */
(function(root,doc){
 'use strict';
 if(root.BeaguFirstParticipation)return;
 const schools=Object.freeze([
  {schoolId:'7441058',name:'대전대흥초등학교',year:2023,title:'첫 코트를 연 학교',description:'2023년, 첫 배구지수 조사에 가장 먼저 참여한 학교입니다. 배구지수의 시작을 함께 열어 준 특별한 학교입니다.',rings:3,tone:'gold'},
  {schoolId:'9151139',name:'가양초등학교',year:2024,title:'2024 첫 참여 학교',description:'2024년 배구지수 조사에 가장 먼저 참여한 학교입니다. 그해의 교직문화 기록을 가장 먼저 시작한 학교를 기립니다.',rings:1,tone:'gold'},
  {schoolId:'7321046',name:'인천용현남초등학교',year:2025,title:'2025 첫 참여 학교',description:'2025년 배구지수 조사에 가장 먼저 참여한 학교입니다. 그해의 교직문화 기록을 가장 먼저 시작한 학교를 기립니다.',rings:1,tone:'gold'},
  {schoolId:'7331195',name:'인천부현초등학교',year:2026,title:'다시 코트를 연 학교',description:'2026년 배구지수를 다시 시작할 때 가장 먼저 참여한 학교입니다. 다시 열린 코트의 시작을 함께한 특별한 학교입니다.',rings:2,tone:'gold'}
 ].map(s=>Object.freeze({...s,schoolName:s.name,kind:s.year===2023?'first-ever':'first-year',label:s.year===2023?'역대 최초':'연도별 최초',region:({2023:'대전',2024:'경남 양산',2025:'인천',2026:'인천'})[s.year]})));
 const entries=new WeakMap(),attributes=['data-beagu-first-participation','data-beagu-first-school','data-beagu-first-rings','data-beagu-first-tone','data-beagu-first-visible'];
 const controlSelector='a,button,input,select,textarea,label,summary,details,[role="button"],[role="link"],[contenteditable],[title]';
 let tooltip=null,tipTitle=null,tipSchool=null,tipDescription=null,active=null,hideTimer=null,installed=false,visibilityObserver=null;
 const get=id=>schools.find(s=>s.schoolId===String(id??'').trim())||null;
 function el(tag,cls,text){const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;}
 function describe(node,id,add){
  const ids=new Set(String(node.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));
  if(add)ids.add(id);else ids.delete(id);
  if(ids.size)node.setAttribute('aria-describedby',[...ids].join(' '));else node.removeAttribute('aria-describedby');
 }
 function cancelHide(){if(hideTimer!==null){root.clearTimeout(hideTimer);hideTimer=null;}}
 function hide(suppress=false){
  cancelHide();
  if(active){
   const entry=active.entry;entry.suppressed=suppress;
   if(!entry.inline){entry.badge.setAttribute('aria-expanded','false');describe(entry.badge,tooltip.id,false);describe(entry.host,tooltip.id,false);}
  }
  active=null;
  if(tooltip){tooltip.hidden=true;delete tooltip.dataset.schoolId;tipTitle.textContent='';tipSchool.textContent='';tipDescription.textContent='';}
 }
 function maybeHide(){
  cancelHide();
  hideTimer=root.setTimeout(()=>{hideTimer=null;if(active&&!active.pinned&&!active.entry.hovered&&doc.activeElement!==(active.entry.inline?active.entry.host:active.entry.badge))hide();},100);
 }
 function ensureTooltip(){
  if(tooltip)return tooltip;
  tooltip=el('div','beagu-first-participation-tooltip');
  let id='beagu-first-participation-tooltip',suffix=1;
  while(doc.getElementById(id))id='beagu-first-participation-tooltip-'+suffix++;
  tooltip.id=id;tooltip.hidden=true;tooltip.setAttribute('role','tooltip');
  tipTitle=el('strong','beagu-first-participation-tooltip-title');
  tipSchool=el('span','beagu-first-participation-tooltip-school');
  tipDescription=el('p','beagu-first-participation-tooltip-copy');
  tooltip.append(tipTitle,tipSchool,tipDescription);(doc.body||doc.documentElement).append(tooltip);
  tooltip.addEventListener('pointerenter',cancelHide);
  tooltip.addEventListener('pointerleave',maybeHide);
  return tooltip;
 }
 function position(entry,point){
  const width=doc.documentElement.clientWidth||root.innerWidth,height=root.innerHeight||doc.documentElement.clientHeight;
  const box=entry.badge.getBoundingClientRect(),size=tooltip.getBoundingClientRect(),gap=12;
  const mouse=point&&Number.isFinite(point.x)&&Number.isFinite(point.y);
  let left=mouse?point.x+gap:box.left,top=mouse?point.y+gap:box.bottom+8;
  if(top+size.height>height-gap)top=(mouse?point.y:box.top)-size.height-8;
  left=Math.max(gap,Math.min(left,width-size.width-gap));top=Math.max(gap,Math.min(top,height-size.height-gap));
  tooltip.style.left=Math.round(left)+'px';tooltip.style.top=Math.round(top)+'px';
 }
 function show(entry,source,point){
  if(!entry.host.isConnected||!entry.host.contains(entry.badge))return;
  if(source==='hover'&&(entry.suppressed||active?.pinned))return;
  cancelHide();ensureTooltip();
  const pinned=source==='press'||active?.entry===entry&&active.pinned;
  if(active?.entry!==entry)hide();
  entry.suppressed=false;active={entry,pinned};
  tipTitle.textContent=entry.record.title;tipSchool.textContent='첫참여훈장 · '+entry.record.name+' · '+entry.record.year+'년';tipDescription.textContent=entry.record.description;
  tooltip.dataset.schoolId=entry.record.schoolId;tooltip.hidden=false;
  if(!entry.inline){entry.badge.setAttribute('aria-expanded','true');describe(entry.badge,tooltip.id,true);describe(entry.host,tooltip.id,true);}
  position(entry,point);
 }
 function otherControl(target,entry){
  if(!target?.closest||entry.badge.contains(target))return false;
  const control=target.closest(controlSelector);return !!control&&control!==entry.host&&entry.host.contains(control);
 }
 function watch(entry){
  if(!entry.host.isConnected||entry.observed)return;
  if(visibilityObserver){entry.observed=true;visibilityObserver.observe(entry.host);}
  else entry.host.setAttribute('data-beagu-first-visible','1');
 }
 function unwatch(entry){
  if(entry.observed){visibilityObserver?.unobserve(entry.host);entry.observed=false;}
  entry.host.removeAttribute('data-beagu-first-visible');
 }
 function motionNodes(node,changed){
  if(node.nodeType!==1)return;
  const add=host=>{const entry=entries.get(host);if(entry)changed.add(entry);};
  if(node.matches('[data-beagu-first-participation]'))add(node);
  node.querySelectorAll('[data-beagu-first-participation]').forEach(add);
 }
 function install(){
  if(installed)return;installed=true;
  if(root.IntersectionObserver)visibilityObserver=new root.IntersectionObserver(items=>{
   for(const item of items){
    const entry=entries.get(item.target);if(!entry||!entry.observed)continue;
    if(!entry.host.isConnected){unwatch(entry);continue;}
    if(item.isIntersecting&&item.intersectionRatio>0)entry.host.setAttribute('data-beagu-first-visible','1');
    else entry.host.removeAttribute('data-beagu-first-visible');
   }
  });
  doc.addEventListener('pointerdown',event=>{if(active&&!active.entry.badge.contains(event.target)&&!tooltip.contains(event.target))hide(true);},true);
  doc.addEventListener('focusin',event=>{if(active&&event.target!==(active.entry.inline?active.entry.host:active.entry.badge)&&!tooltip.contains(event.target))hide();},true);
  doc.addEventListener('keydown',event=>{if(event.key==='Escape'&&active){const option=active.entry.inline;hide(true);if(!option){event.preventDefault();event.stopPropagation();}}},true);
  const close=()=>hide(true);
  root.addEventListener('scroll',close,{capture:true,passive:true});root.addEventListener('resize',close,{passive:true});root.addEventListener('pagehide',close);
  const visibility=()=>{if(doc.hidden){doc.documentElement.setAttribute('data-beagu-first-motion','paused');hide(true);}else doc.documentElement.removeAttribute('data-beagu-first-motion');};
  doc.addEventListener('visibilitychange',visibility);visibility();
  root.visualViewport?.addEventListener('resize',close,{passive:true});root.visualViewport?.addEventListener('scroll',close,{passive:true});
  if(root.MutationObserver)new root.MutationObserver(records=>{
   if(active&&(!active.entry.host.isConnected||!active.entry.host.contains(active.entry.badge)))hide();
   // Cards may be decorated before mounting, moved, or removed by feed rendering.
   const changed=new Set();
   for(const record of records){record.addedNodes.forEach(node=>motionNodes(node,changed));record.removedNodes.forEach(node=>motionNodes(node,changed));}
   for(const entry of changed)if(entry.host.isConnected)watch(entry);else unwatch(entry);
  }).observe(doc.documentElement,{childList:true,subtree:true});
 }
 // A crown marks the first survey. Each later year's first school gets a
 // star with a blue ribbon. Paths are self-contained for the photo export.
 function icon(kind){
  if(!doc||!['first-ever','first-year'].includes(kind))return null;
  const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 32 38');svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');svg.setAttribute('data-first-kind',kind);
  function shape(tag,attrs){
   const n=doc.createElementNS(ns,tag);
   for(const [key,value] of Object.entries(attrs))n.setAttribute(key,String(value));
   svg.append(n);
  }
  const first=kind==='first-ever';
  shape('path',{d:'M3 1h10l9 16-10 4Z',fill:first?'#832343':'#225287'});
  shape('path',{d:'M19 1h10L19 21 9 17Z',fill:first?'#c04455':'#468ac2'});
  shape('path',{d:'M6 1h2l7 13h-2Zm17 0h2l-7 13h-2Z',fill:'#fff2bc'});
  if(first)shape('path',{d:'M16 9l4 3 5-.2 1 5 4 3-1.6 4.7.6 5-4.5 2.2L22 36l-6-1-6 1-2.5-4.3L3 29.5l.6-5L2 20l4-3 1-5 5 .2Z',fill:'#d59527',stroke:'#875211','stroke-width':1});
  shape('circle',{cx:16,cy:23,r:first?11:12,fill:'#ffda71',stroke:'#97621b','stroke-width':1.3});
  shape('circle',{cx:16,cy:23,r:first?9.4:9.8,fill:first?'#842843':'#255581',stroke:'#fff3bf','stroke-width':1});
  if(first){
   shape('path',{d:'M9.3 19.4 13 22l3-5 3 5 3.7-2.6-1.7 7H11Z M11 27.4h10v1.4H11Z',fill:'#ffdf82'});
  }else{
   shape('path',{d:'M16 15.4l2.2 4.8 5.3.6-4 3.7 1.1 5.2-4.6-2.6-4.6 2.6 1.1-5.2-4-3.7 5.3-.6Z',fill:'#ffdf82'});
  }
  return svg;
 }
 function clear(entry){
  if(active?.entry===entry)hide();
  for(const [node,type,handler] of entry.listeners)node.removeEventListener(type,handler);
  unwatch(entry);entry.sheen.remove();entry.badge.remove();for(const name of attributes)entry.host.removeAttribute(name);
  entries.delete(entry.host);
 }
 function clearOrphanBadges(host,heading){
  host.querySelectorAll('.beagu-first-participation-badge').forEach(n=>{if(n.parentNode===heading||n.previousElementSibling===heading||n.closest('[data-beagu-first-participation]')===host)n.remove();});
 }
 function clearOrphanSheens(host,keep){
  Array.from(host.children).forEach(n=>{if(n!==keep&&n.classList.contains('beagu-first-participation-sheen'))n.remove();});
 }
 function mark(host,record){
  host.setAttribute('data-beagu-first-participation',String(record.year));host.setAttribute('data-beagu-first-school',record.schoolId);host.setAttribute('data-beagu-first-rings',String(record.rings));host.setAttribute('data-beagu-first-tone',record.tone);
 }
 function decorate(host,schoolId,{detail=false}={}){
  if(!doc||!host?.querySelector||!host?.addEventListener)return null;
  const record=get(schoolId),previous=entries.get(host);
  const heading=host.querySelector(detail?'.beagu-report-name-row':'.school-name,.honor-school-heading')||host;
  const afterHeading=heading.matches('.honor-school-heading')&&!heading.matches('.school-name'),parent=afterHeading?heading.parentNode:heading;
  if(previous&&record&&previous.record.schoolId===record.schoolId&&previous.detail===!!detail&&previous.badge.parentNode===parent&&previous.sheen.parentNode===host&&previous.sheen.querySelector('.beagu-first-participation-glint')){mark(host,record);clearOrphanSheens(host,previous.sheen);watch(previous);return previous.badge;}
  if(previous)clear(previous);
  clearOrphanSheens(host);
  if(!record){clearOrphanBadges(host,heading);for(const name of attributes)host.removeAttribute(name);return null;}
  install();ensureTooltip();
  // A caller may replace a heading or clone a card before decorating it again.
  clearOrphanBadges(host,heading);
  const badge=el('button','beagu-first-participation-badge');badge.type='button';
  badge.setAttribute('aria-label',record.label+' · '+record.year+'년 첫참여훈장 안내');badge.setAttribute('aria-expanded','false');badge.setAttribute('aria-controls',tooltip.id);
  badge.append(icon(record.kind));
  const name=heading.querySelector(detail?'#schoolName':'.school-name-text');if(afterHeading)heading.after(badge);else if(name)name.after(badge);else heading.append(badge);
  root.BeaguHonorUI?.alignHeading?.(heading);
  mark(host,record);
  const sheen=el('span','beagu-first-participation-sheen');sheen.setAttribute('aria-hidden','true');sheen.append(el('span','beagu-first-participation-glint'));host.append(sheen);
  const entry={host,badge,sheen,record,detail:!!detail,hovered:false,suppressed:false,observed:false,listeners:[]};entries.set(host,entry);watch(entry);
  const on=(node,type,handler)=>{node.addEventListener(type,handler);entry.listeners.push([node,type,handler]);};
  on(host,'pointerover',event=>{
   if(event.pointerType&&event.pointerType!=='mouse')return;
   entry.hovered=true;
   if(otherControl(event.target,entry)){if(active?.entry===entry&&!active.pinned)hide();return;}
   show(entry,'hover',{x:event.clientX,y:event.clientY});
  });
  on(host,'pointerleave',()=>{entry.hovered=false;entry.suppressed=false;if(active?.entry===entry)maybeHide();});
  on(badge,'focus',()=>{if(!entry.suppressed)show(entry,'focus');});
  on(badge,'blur',()=>{entry.suppressed=false;if(active?.entry===entry)hide();});
  on(badge,'click',event=>{event.preventDefault();event.stopPropagation();if(active?.entry===entry&&active.pinned){hide(true);return;}entry.suppressed=false;show(entry,'press');});
  return badge;
 }
 // A suggestion already is a button/link. Focus the row for keyboard users,
 // and consume only presses on the glyph so the school name still navigates.
 const inlineTips=new WeakMap();
 function explain(host,badge,record){
  if(!host||!badge||!record)return;
  install();
  if(!inlineTips.has(host)){
   host.addEventListener('focus',()=>{const tip=inlineTips.get(host);if(host.matches(':focus-visible'))show(tip,'focus');});
   host.addEventListener('blur',()=>{if(active?.entry===inlineTips.get(host))hide();});
  }
  const entry={host,badge,record,inline:true};
  inlineTips.set(host,entry);
  badge.addEventListener('pointerenter',event=>{
   if(event.pointerType!=='mouse')return;
   entry.hovered=true;show(entry,'hover',{x:event.clientX,y:event.clientY});
  });
  badge.addEventListener('pointerleave',()=>{entry.hovered=false;entry.suppressed=false;if(active?.entry===entry)maybeHide();});
  badge.addEventListener('click',event=>{
   event.preventDefault();event.stopPropagation();
   if(active?.entry===entry&&active.pinned)hide(true);else show(entry,'press');
  });
 }
 root.BeaguFirstParticipation=Object.freeze({decorate,get,icon,explain,list:()=>schools,schools});
})(typeof window!=='undefined'?window:globalThis,typeof document!=='undefined'?document:null);
