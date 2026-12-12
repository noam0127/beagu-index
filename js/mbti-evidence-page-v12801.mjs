/* Registered statistics UI. Server independently authorizes the existing reader.
 * Initial authenticated read, then lifecycle/intent-driven recovery only.
 * No polling or persistent statistics cache. */
import {buildEvidenceView} from './mbti-evidence-view-v12801.mjs';
import {createEvidenceController} from './mbti-evidence-controller-v12801.mjs';
const ENABLE_REVIEW_VIEW=true;
if(ENABLE_REVIEW_VIEW)mount();
function mount(){
 const KEY='beagu-level-session-v1';
 const ENDPOINT='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-school-culture-v1';
 const status=document.getElementById('mbtiEvidenceStatus'),badge=document.getElementById('beaguLevelState');
 if(!status||!badge)return;
 const cards=Array.from(document.querySelectorAll('.mbti-grid details[id]')).filter(el=>/^[EI][SN][TF][JP]$/.test(el.id));
 if(cards.length!==16)return;
 const token=()=>{try{return localStorage.getItem(KEY)||''}catch{return ''}};
 const RETRY_DELAY_MS=15000;
 let epoch=0,verifiedToken='',verified=false,authPending=null,hasFresh=false,lastAttempt=-Infinity;
 function context(){return {level:Number(badge.dataset.level),current:verified&&verifiedToken===token()&&badge.dataset.provisional==='false',visible:!document.hidden,token:token(),epoch,edition:null};}
 function reset(){
  hasFresh=false;
  const level=badge.dataset.level;
  const locked=level==='0'||level==='1';
  for(const card of cards){
   const evidence=card.querySelector('.mbti-evidence');
   if(!evidence)continue;
   evidence.classList.toggle('is-level-locked',locked);
   card.querySelectorAll('[data-mbti-live],[data-mbti-upgrade]').forEach(n=>n.remove());
   card.querySelectorAll('.mbti-kpis dd').forEach(n=>{
    n.removeAttribute('title');
    n.textContent='—';
    if(locked){
     const lock=node('span','🔒');lock.className='mbti-stat-lock';lock.setAttribute('role','img');lock.setAttribute('aria-label','Lv.2 전용 잠금');
     n.replaceChildren(lock);
    }
   });
   const note=evidence.querySelector('.mbti-note');
   if(note)note.textContent=locked?'Lv.2에서 학교유형별 실제 조사 통계를 확인할 수 있어요.':'Lv.2 등록 통계 · 미제공 수치는 0이 아닙니다.';
   if(locked){
    const link=node('a','Lv.2로 레벨업하기 ↑');
    link.className='mbti-stat-upgrade';link.dataset.mbtiUpgrade='';link.href=level==='0'?'levels.html':'challenge.html';
    evidence.append(link);
   }
  }
  status.parentElement.hidden=false;
  status.textContent=locked?'Lv.2에서 등록 통계를 확인할 수 있습니다.':'등록 통계 확인 중 또는 일시적으로 미제공 상태입니다.';
 }
 function node(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
 function paint(view){
  for(const card of cards){
   if(!Object.hasOwn(view.cards,card.id)){const note=card.querySelector('.mbti-evidence .mbti-note');if(note)note.textContent='소규모 집계 또는 자료 부족으로 유형별 수치 미제공';continue;}
   const data=view.cards[card.id],cells=card.querySelectorAll('.mbti-kpis dd');
   if(cells.length!==4)continue;
   [data.schools+'개교',data.share,data.satisfaction?.value??'—',data.retention?.value??'—'].forEach((v,i)=>{cells[i].textContent=v});
   if(data.satisfaction)cells[2].title='유효 학교 '+data.satisfaction.schools+'개교';
   if(data.retention)cells[3].title='유효 학교 '+data.retention.schools+'개교';
   const evidence=card.querySelector('.mbti-evidence');const firstNote=evidence?.querySelector('.mbti-note');if(firstNote)firstNote.textContent='등록 집계 · 제공 가능한 지표를 표시합니다.';
   if(evidence){const note=node('p','등록 자료 기준일 '+view.asOf+' · 학교 가중 평균');note.dataset.mbtiLive='';note.className='mbti-note';evidence.append(note)}
   const research=card.querySelector('.mbti-research'),heading=research?.querySelector('h3');
   if(heading&&data.features.length){
    const list=document.createElement('ul');list.dataset.mbtiLive='';list.className='mbti-live-features';
    for(const f of data.features){const item=node('li',f.question+' · '+f.choice+' — 유형 '+f.value+' / 비교집단 '+f.comparison+' ('+f.kind+', '+f.schools+'개교)');list.append(item)}
    heading.after(list);
   }
  }
  hasFresh=true;
  status.textContent='';
  status.parentElement.hidden=true;
 }
 async function readAggregate(t,signal){
  const response=await fetch(ENDPOINT,{method:'POST',cache:'no-store',credentials:'omit',signal,headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:JSON.stringify({action:'aggregate'})});
  if(!response.ok)throw Error('AGGREGATE_UNAVAILABLE');return response.json();
 }
 const controller=createEvidenceController({readContext:context,readAggregate,buildView:buildEvidenceView,paint,reset,maxAgeMs:300000});
 function invalidate(){epoch++;verified=false;verifiedToken='';authPending=null;controller.invalidate();}
 reset();
 function refreshCurrent(){
  if(document.hidden||Number(badge.dataset.level)!==2||badge.dataset.provisional!=='false'||!token()){invalidate();return;}
  if(authPending)return;
  verified=true;verifiedToken=token();lastAttempt=Date.now();
  const task=controller.refresh();authPending=task;void task.finally(()=>{if(authPending===task)authPending=null;});
 }

 // After removal of the manual refresh control, an intentional type opening
 // can recover expired or failed data. Fresh/pending data never triggers a read.
 for(const card of cards)card.addEventListener('toggle',()=>{
  const c=context();
  if(!card.open||hasFresh||authPending||!c.current||c.level!==2||!c.visible||Date.now()-lastAttempt<RETRY_DELAY_MS)return;
  refreshCurrent();
 });
 for(const event of ['beagu:level-state-change','beagu:participation-logged-out','beagu:challenge-access-granted','beagu:challenge-access-revoked','pagehide'])window.addEventListener(event,invalidate);
 window.addEventListener('beagu:level-state-updated',event=>{if(event.detail?.level!==2||event.detail?.provisional===true){invalidate();return;}if(verifiedToken!==token()){invalidate();refreshCurrent();}});
 window.addEventListener('storage',event=>{if(event.key===KEY||event.key===null)invalidate()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidate();else refreshCurrent();});
 refreshCurrent();
}
