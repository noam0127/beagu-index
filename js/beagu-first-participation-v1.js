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
 ].map(s=>Object.freeze({...s,schoolName:s.name,region:({2023:'대전',2024:'경남 양산',2025:'인천',2026:'인천'})[s.year]})));
 const entries=new WeakMap(),halls=new WeakMap(),attributes=['data-beagu-first-participation','data-beagu-first-school','data-beagu-first-rings','data-beagu-first-tone','data-beagu-first-visible'];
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
  if(active){const entry=active.entry;entry.suppressed=suppress;entry.badge.setAttribute('aria-expanded','false');describe(entry.badge,tooltip.id,false);describe(entry.host,tooltip.id,false);}
  active=null;
  if(tooltip){tooltip.hidden=true;delete tooltip.dataset.schoolId;tipTitle.textContent='';tipSchool.textContent='';tipDescription.textContent='';}
 }
 function maybeHide(){
  cancelHide();
  hideTimer=root.setTimeout(()=>{hideTimer=null;if(active&&!active.pinned&&!active.entry.hovered&&doc.activeElement!==active.entry.badge)hide();},100);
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
  tipTitle.textContent=entry.record.title;tipSchool.textContent=entry.record.name+' · '+entry.record.year+'년';tipDescription.textContent=entry.record.description;
  tooltip.dataset.schoolId=entry.record.schoolId;tooltip.hidden=false;
  entry.badge.setAttribute('aria-expanded','true');describe(entry.badge,tooltip.id,true);describe(entry.host,tooltip.id,true);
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
  doc.addEventListener('focusin',event=>{if(active&&event.target!==active.entry.badge&&!tooltip.contains(event.target))hide();},true);
  doc.addEventListener('keydown',event=>{if(event.key==='Escape'&&active){hide(true);event.preventDefault();event.stopPropagation();}},true);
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
 function icon(){
  const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 28');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  for(const [tag,attrs] of [['path',{d:'M5 1h6l4 9-6 2z M13 1h6l-4 11-6-2z',fill:'#a57722'}],['circle',{cx:12,cy:17,r:9,fill:'#e4bd5c',stroke:'#916414','stroke-width':1.1}],['circle',{cx:12,cy:17,r:6.5,fill:'none',stroke:'#fff6ce','stroke-width':1}],['path',{d:'M12 12.7l1.2 2.8 3 .3-2.3 2 0.7 3-2.6-1.5-2.6 1.5.7-3-2.3-2 3-.3z',fill:'#fff9e8'}]]){const n=doc.createElementNS(ns,tag);for(const [key,value] of Object.entries(attrs))n.setAttribute(key,String(value));svg.append(n);}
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
  badge.setAttribute('aria-label',record.title+' · '+record.year+'년 첫 참여 훈장 안내');badge.setAttribute('aria-expanded','false');badge.setAttribute('aria-controls',tooltip.id);
  const words=el('span','beagu-first-participation-badge-words');words.append(el('strong','beagu-first-participation-badge-year',record.year),el('span','beagu-first-participation-badge-label','첫 참여'));
  badge.append(icon(),words);
  const name=heading.querySelector(detail?'#schoolName':'.school-name-text');if(afterHeading)heading.after(badge);else if(name)name.after(badge);else heading.append(badge);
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
 function mountHall(host){
  if(!doc||!host?.append)return null;
  const previous=halls.get(host);
  if(previous?.list.parentNode===host&&previous.cards.every(card=>previous.list.contains(card)&&card.querySelector('.beagu-first-participation-badge')))return previous.list;
  if(previous){for(const card of previous.cards){const entry=entries.get(card);if(entry)clear(entry);}previous.list.remove();}
  Array.from(host.children).filter(n=>n.hasAttribute('data-beagu-first-hall')).forEach(n=>n.remove());
  const list=el('ol','beagu-first-participation-hall-list'),cards=[];list.setAttribute('data-beagu-first-hall','1');
  for(const record of schools){
   const item=el('li','beagu-first-participation-hall-item'),card=el('article','beagu-first-participation-hall-card honor-school-panel');card.dataset.schoolId=record.schoolId;
   const context=el('p','beagu-first-participation-hall-context',record.year+'년 · '+record.region);
   const heading=el('h3','school-name'),link=el('a','school-name-text',record.schoolName);link.href='school-report.html?school_id='+encodeURIComponent(record.schoolId);link.setAttribute('aria-label',record.schoolName+' 학교 상세 보기');heading.append(link);
   const title=el('p','beagu-first-participation-hall-title',record.title),copy=el('p','beagu-first-participation-hall-description',record.description);
   const actions=el('div','beagu-first-participation-hall-actions'),photo=el('button','honor-share-action honor-photo-action');photo.type='button';photo.append(el('span','','인증샷'),el('small','','특별훈장 · 학교명 포함'));photo.setAttribute('aria-label',record.schoolName+' 특별훈장 인증샷 만들기');actions.append(photo);
   card.append(context,heading,title,copy,actions);decorate(card,record.schoolId);item.append(card);list.append(item);cards.push(card);
  }
  host.append(list);halls.set(host,{list,cards});return list;
 }
 root.BeaguFirstParticipation=Object.freeze({decorate,get,list:()=>schools,schools,mountHall});
})(typeof window!=='undefined'?window:globalThis,typeof document!=='undefined'?document:null);
