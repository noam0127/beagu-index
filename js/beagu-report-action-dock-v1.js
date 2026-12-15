/* DEV-0775: school-detail action dock. Only existing handlers/routes.
 * Never fetch, store tokens, decide authorization or clone protected data. */
(function(root){
'use strict';
const idOK=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
function model(context,preparedId){
 const visible=idOK(context?.schoolId)&&context.schoolId===preparedId&&context.demo===false&&
  context.pending===false&&context.mainVisible===true&&context.documentHidden===false;
 return {visible,aiLocked:!visible||context.aiAllowed!==true,share:visible&&context.shareId===context.schoolId};
}
function mount({doc,readContext,selectPanel,likes}){
 const $=id=>doc.getElementById(id),dock=$('reportActionDock'),slot=$('reportDockLike'),more=$('reportDockMoreDialog');
 if(!dock||!slot||!more||typeof readContext!=='function'||typeof selectPanel!=='function')return null;
 let preparedId='',closedPage=false;
 const current=()=>model(readContext(),preparedId);
 const closeMore=()=>{if(more.open)more.close();};
 const mobile=root.matchMedia?.('(max-width:768px)');
 mobile?.addEventListener?.('change',()=>sync());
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
  $('reportDockShare').disabled=!view.share;
  $('reportDockShare').setAttribute('aria-label',view.share?'학교별 조사 참여 링크 복사':'학교별 조사 링크 공유 기간 종료 또는 미확인');
  $('reportDockMoreQr').hidden=false;
  const history=$('reportDockHistory'),locked=doc.querySelector('#reportDetailJumps [href="#reportHistory"]')?.dataset.locked==='true';
  history.dataset.locked=String(locked);
  history.setAttribute('aria-label',locked?'역대자료 · Lv.1 잠금':'역대자료');
  const list=more.querySelector('.report-dock-more-list');
  if(Boolean(mobile?.matches)!==list.contains(slot)){
   closeMore();
   if(mobile?.matches)list.prepend(slot,$('reportDockCompare'),$('reportDockQuestion'),$('reportDockShare'));
   else{ai.before($('reportDockCompare'));ai.after($('reportDockQuestion'),slot,$('reportDockShare'));}
  }
  const original=$('reportParticipationCta'),link=$('reportDockMoreParticipation');
  const href=original?.getAttribute('href');
  link.hidden=!['challenge.html','/go/survey/'].includes(href);
  if(!link.hidden){link.setAttribute('href',href);link.textContent=href==='challenge.html'?'추천 챌린지':'설문 참여';if(href==='/go/survey/')link.target='_blank';else link.removeAttribute('target');}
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
  // Preserve modified/native navigation to the existing comparison page.
  if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.defaultPrevented)return;
  const metric=$('reportPublicBasics2026')?.querySelector('button.beagu-metric-link');
  if(metric&&!metric.disabled&&panel('#reportSchoolBasics')){event.preventDefault();metric.click();}
 });
 $('reportDockAI').addEventListener('click',()=>{
  if(!usable()||!panel('#schoolAiTools'))return;
  goto($('schoolAiTools'),$('schoolAiQuestions')?.querySelector('summary'));
 });
 function record(action){
  if(!usable()||!current().share)return;
  const host=$('schoolRecordShare'),target=$(action);
  if(!host||host.hidden||!target||target.disabled)return;
  goto(host,target);target.click();
 }
 $('reportDockShare').addEventListener('click',()=>record('schoolRecordShareButton'));
 $('reportDockMore').addEventListener('click',()=>{
  if(!usable()||typeof more.showModal!=='function')return;sync();if(!more.open){more.showModal();$('reportDockMore').setAttribute('aria-expanded','true');}
 });
 $('reportDockMore').disabled=typeof more.showModal!=='function';
 more.addEventListener('close',()=>$('reportDockMore').setAttribute('aria-expanded','false'));
 $('reportDockMoreClose').addEventListener('click',closeMore);
 $('reportDockMoreSearch').addEventListener('click',()=>{if(!usable())return;closeMore();goto($('schoolInput'),$('schoolInput'));});
 $('reportDockMoreFlag').addEventListener('click',()=>{if(!usable())return;closeMore();const host=$('reportDataFlag');const b=host?.querySelector('button.school-data-report');if(host&&!host.hidden&&b&&!b.disabled){goto(host,b);b.click();}});
 $('reportDockMoreQr').addEventListener('click',()=>{if(!usable())return;closeMore();$('reportDevelopment').showModal();});
 $('reportDockMoreHelp').addEventListener('click',()=>{if(!usable())return;closeMore();$('comparisonHelp')?.click();});
 for(const id of ['reportDockMoreParticipation','reportDockMoreGame'])$(id).addEventListener('click',event=>{if(!usable()||$(id).hidden)event.preventDefault();else closeMore();});
 function suspend(){closedPage=true;sync();}
 function resume(){closedPage=false;sync();}
 return Object.freeze({prepareLike,sync,suspend,resume});
}
const api=Object.freeze({model,mount});
if(typeof module==='object'&&module.exports)module.exports=api;else root.BeaguReportActionDock=api;
})(typeof window==='object'?window:globalThis);
