/* DEV-0775: school-detail action dock. Only existing handlers/routes.
 * Never fetch, store tokens, decide authorization or clone protected data. */
(function(root){
'use strict';
const idOK=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
function model(context,preparedId){
 const visible=idOK(context?.schoolId)&&context.schoolId===preparedId&&context.demo===false&&
  context.pending===false&&context.mainVisible===true&&context.documentHidden===false;
 return {visible,aiLocked:!visible||context.aiAllowed!==true};
}
function mount({doc,readContext,selectPanel,likes,sharing=root.BeaguSchoolShare}){
 const $=id=>doc.getElementById(id),dock=$('reportActionDock'),slot=$('reportDockLike'),more=$('reportDockMoreDialog');
 if(!dock||!slot||!more||typeof readContext!=='function'||typeof selectPanel!=='function')return null;
 let preparedId='',closedPage=false;
 const current=()=>model(readContext(),preparedId);
 // The report binds before the deferred header runs. Match its phone landscape rule.
 const mobile=root.matchMedia?.('(max-width: 768px), (pointer: coarse) and (orientation: landscape) and (max-width: 1024px) and (max-height: 540px)');
 const trigger=$('reportDockMore'),handle=$('reportDockHandle'),desktopClose=$('reportDockMoreClose');
 let position=null,drag=null;
 function resetDrag(){
  drag=null;
  more.style?.removeProperty('transform');
 }
 function restore(){
  if(more.open)return;
  trigger.setAttribute('aria-expanded','false');
  resetDrag();
  if(!position)return;
  const {left,top}=position;position=null;
  if(!dock.hidden&&!closedPage)trigger.focus({preventScroll:true});
  root.scrollTo?.({left,top,behavior:'instant'});
 }
 function closeMore(){
  if(!more.open)return;
  more.close();restore();
 }
 mobile?.addEventListener?.('change',()=>{closeMore();sync();});
 const usable=()=>!closedPage&&current().visible&&!dock.hidden;
 const goto=(host,focus)=>{host?.scrollIntoView?.({block:'start',behavior:'auto'});focus?.focus?.({preventScroll:true});};
 const panel=hash=>{
  const link=$('reportDetailJumps')?.querySelector('a[href="'+hash+'"]');
  if(!link||link.hidden)return false;
  selectPanel(link);return true;
 };
 function prepareLike(id,demo){
  closeMore();dock.hidden=true;doc.body.classList.remove('beagu-report-dock-active');slot.replaceChildren();preparedId='';
  if(demo||!idOK(id)||typeof likes?.create!=='function')return;
  const b=likes.create(id);
  b.classList.add('report-dock-heart');
  // The shared likes controller continues to paint the original count and pressed state.
  const icon=$('reportDockHeartIcon').content;
  if(icon)b.prepend(icon.cloneNode(true));

  slot.append(b);preparedId=id;
  // The original header refreshCards(actions) already requests this same
  // school id. Its paint routine updates all nodes carrying that id.
 }
 function sync(){
  const view=current(),visible=view.visible&&!closedPage;
  dock.hidden=!visible;doc.body.classList.toggle('beagu-report-dock-active',visible);
  if(!visible){closeMore();return;}
  const ai=$('reportDockAI');ai.dataset.locked=String(view.aiLocked);
  ai.setAttribute('aria-label',view.aiLocked?'AI 상담 · Lv.2 잠금':'AI 상담');
  const lock=ai.querySelector('.report-dock-lock');if(lock)lock.hidden=!view.aiLocked;
  const {schoolName,year}=readContext();
  $('reportDockMoreTitle').textContent=schoolName||preparedId;
  const selected=[2023,2024,2025,2026].includes(Number(year))?Number(year):2026;
  const compare='statistics.html?compare='+encodeURIComponent(preparedId+':'+selected);
  $('reportDockCompare').setAttribute('href',compare);
  $('reportDockMoreCompare').setAttribute('href',compare);
  const history=$('reportDockHistory'),locked=doc.querySelector('#reportDetailJumps [href="#reportHistory"]')?.dataset.locked==='true';
  history.dataset.locked=String(locked);
  history.setAttribute('aria-label',locked?'역대자료 · Lv.1 잠금':'역대자료');
  const list=more.querySelector('.report-dock-more-list');
  if(Boolean(mobile?.matches)!==list.contains(slot)){
   closeMore();
   if(mobile?.matches){
    desktopClose.remove();
    $('reportDockMoreGame').after($('reportDockMoreCompare'));
    list.prepend(slot,$('reportDockCompare'),$('reportDockQuestion'),$('reportDockShare'));
   }else{
    $('reportDockMoreTitle').after(desktopClose);
    $('reportDockMoreSearch').after($('reportDockMoreCompare'));
    ai.before($('reportDockCompare'));ai.after($('reportDockQuestion'),slot,$('reportDockShare'));
   }
  }
  const original=$('reportParticipationCta'),link=$('reportDockMoreParticipation');
  // The phone shortcut uses the existing public challenge entry. Leave the
  // contextual survey/participation CTA and the desktop route unchanged.
  const href=mobile?.matches?'challenge.html':original?.getAttribute('href');
  link.hidden=!['challenge.html','/go/survey/'].includes(href);
  if(!link.hidden){link.setAttribute('href',href);link.querySelector('span').textContent=href==='challenge.html'?'조사 추천 챌린지':'조사 참여';if(href==='/go/survey/')link.target='_blank';else link.removeAttribute('target');}
  const flag=$('reportDataFlag')?.querySelector('button.school-data-report');$('reportDockMoreFlag').hidden=!flag||$('reportDataFlag').hidden;
  const game=$('reportExperienceLink'),gameLink=$('reportDockMoreGame');
  const gameHref=game?.getAttribute('href');
  gameLink.hidden=!game||game.hidden||gameHref!=='teacher-volleyball.html?school_id='+preparedId;
  if(!gameLink.hidden)gameLink.setAttribute('href',gameHref);
 }
 for(const [name,target] of [['Basic','reportSchoolBasics'],['History','reportHistory']]){
  $('reportDock'+name).addEventListener('click',()=>{if(usable())doc.querySelector('#reportDetailJumps [href="#'+target+'"]')?.click();});
 }
 for(const action of [slot,$('reportDockCompare'),$('reportDockShare'),$('reportDockQuestion')])action.addEventListener('click',closeMore,true);
 $('reportDockCompare').addEventListener('click',event=>{
  if(!usable()){event.preventDefault();return;}
  // The sheet opens the public regional comparison without changing the
  // selected panel or stealing focus from the dock when the comparison closes.
  if(mobile?.matches&&root.BeaguPublicMetricCompare?.open){
   event.preventDefault();
   root.BeaguPublicMetricCompare.open(preparedId,'student_count',2026,trigger);
   return;
  }
  // Preserve modified/native navigation to the existing comparison page.
  if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.defaultPrevented)return;
  const metric=$('reportPublicBasics2026')?.querySelector('button.beagu-metric-link');
  if(metric&&!metric.disabled&&panel('#reportSchoolBasics')){event.preventDefault();metric.click();}
  else if(root.BeaguPublicMetricCompare?.open){
   event.preventDefault();
   root.BeaguPublicMetricCompare.open(preparedId,'student_count',2026,$('reportDockCompare'));
  }
 });
 $('reportDockAI').addEventListener('click',()=>{
  if(!usable()||!panel('#schoolAiTools'))return;
  goto($('schoolAiTools'),$('schoolAiQuestions')?.querySelector('summary'));
 });
 $('reportDockShare').addEventListener('click',()=>{if(usable())sharing.open();});
 function measureSheet(){
  if(more.open&&mobile?.matches)more.classList.toggle('report-dock-fits',more.scrollHeight<=more.clientHeight+1);
 }
 if(root.ResizeObserver){
  const observer=new root.ResizeObserver(measureSheet);
  observer.observe(more);
  observer.observe(more.querySelector('.report-dock-more-list'));
 }
 trigger.addEventListener('click',()=>{
  if(!usable()||trigger.disabled||more.open)return;
  sync();
  position={left:root.scrollX,top:root.scrollY};
  more.showModal();
  trigger.setAttribute('aria-expanded','true');
  if(mobile?.matches){
   more.scrollTop=0;measureSheet();
   $('reportDockMoreTitle').focus({preventScroll:true});
  }
 });
 trigger.disabled=typeof more.showModal!=='function';
 more.addEventListener('cancel',event=>{event.preventDefault();closeMore();});
 more.addEventListener('close',restore);
 desktopClose.addEventListener('click',closeMore);

 // Backdrop events target the dialog. Avoid dismissing on padding or a drag
 // that started inside, and let a short viewport scroll the menu normally.
 const outside=e=>{
  const r=more.getBoundingClientRect();
  return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;
 };
 let backdrop=false;
 more.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  backdrop=e.target===more&&outside(e);
  if(backdrop||!mobile?.matches)return;
  if(e.target!==handle&&!more.classList.contains('report-dock-fits'))return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,distance:0};
 });
 more.addEventListener('click',e=>{
  if(backdrop&&e.target===more&&outside(e))closeMore();
  backdrop=false;
 });
 more.addEventListener('pointermove',e=>{
  if(e.pointerId!==drag?.id)return;
  const dy=e.clientY-drag.y;
  if(!drag.distance){
   if(dy<7||dy<Math.abs(e.clientX-drag.x))return;
   more.setPointerCapture(e.pointerId);
  }
  drag.distance=Math.max(1,dy);
  more.style.transform='translateY('+drag.distance+'px)';
 });
 more.addEventListener('pointerup',e=>{
  if(e.pointerId!==drag?.id)return;
  if(drag.distance>=Math.min(60,more.clientHeight*.2))closeMore();
  else resetDrag();
 });
 more.addEventListener('pointercancel',resetDrag);
 more.addEventListener('lostpointercapture',e=>{if(e.target===more)resetDrag();});
 $('reportDockMoreSearch').addEventListener('click',()=>{if(!usable())return;closeMore();goto($('schoolInput'),$('schoolInput'));});
 $('reportDockMoreFlag').addEventListener('click',()=>{if(!usable())return;closeMore();const host=$('reportDataFlag');const b=host?.querySelector('button.school-data-report');if(host&&!host.hidden&&b&&!b.disabled){b.click();}});
 $('reportDockMoreQr').addEventListener('click',()=>{if(!usable())return;closeMore();sharing.openQr();});
 $('reportDockMoreHelp').addEventListener('click',()=>{if(!usable())return;closeMore();$('comparisonHelp')?.click();});
 for(const id of ['reportDockMoreCompare','reportDockMoreParticipation','reportDockMoreGame'])$(id).addEventListener('click',event=>{if(!usable()||$(id).hidden)event.preventDefault();else closeMore();});
 function suspend(){closedPage=true;sync();}
 function resume(){closedPage=false;sync();}
 return Object.freeze({prepareLike,sync,suspend,resume});
}
const api=Object.freeze({model,mount});
if(typeof module==='object'&&module.exports)module.exports=api;else root.BeaguReportActionDock=api;
})(typeof window==='object'?window:globalThis);
