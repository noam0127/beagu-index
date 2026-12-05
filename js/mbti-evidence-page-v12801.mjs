/* R9 isolated browser integration. Default disabled; not a publication control.
 * Server must independently authorize the response in the existing SQL reader.
 * No request on page load, no polling, no persistent statistics cache. */
import {buildEvidenceView} from './mbti-evidence-view-v12801.mjs';
import {createEvidenceController} from './mbti-evidence-controller-v12801.mjs';
const ENABLE_REVIEW_VIEW=false;
if(ENABLE_REVIEW_VIEW)mount();
function mount(){
 const KEY='beagu-level-session-v1';
 const ENDPOINT='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-school-culture-v1';
 const button=document.getElementById('mbtiEvidenceRefresh'),status=document.getElementById('mbtiEvidenceStatus'),badge=document.getElementById('beaguLevelState');
 if(!button||!status||!badge)return;
 const cards=Array.from(document.querySelectorAll('.mbti-grid details[id]')).filter(el=>/^[EI][SN][TF][JP]$/.test(el.id));
 if(cards.length!==16)return;
 const token=()=>{try{return localStorage.getItem(KEY)||''}catch{return ''}};
 let epoch=0,verifiedToken='',verified=false,authPending=null;
 function context(){return {level:Number(badge.dataset.level),current:verified&&verifiedToken===token()&&badge.dataset.provisional==='false',visible:!document.hidden,token:token(),epoch,edition:null};}
 function reset(){
  for(const card of cards){
   card.querySelectorAll('.mbti-kpis dd').forEach(n=>{n.textContent='—';n.removeAttribute('title')});
   card.querySelectorAll('[data-mbti-live]').forEach(n=>n.remove());
  }
  status.textContent='승인된 통계를 조회할 수 있을 때만 표시합니다.';
 }
 function node(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
 function paint(view){
  for(const card of cards){
   if(!Object.hasOwn(view.cards,card.id))continue;
   const data=view.cards[card.id],cells=card.querySelectorAll('.mbti-kpis dd');
   if(cells.length!==4)continue;
   [data.schools+'개교',data.share,data.satisfaction?.value??'—',data.retention?.value??'—'].forEach((v,i)=>{cells[i].textContent=v});
   if(data.satisfaction)cells[2].title='유효 학교 '+data.satisfaction.schools+'개교';
   if(data.retention)cells[3].title='유효 학교 '+data.retention.schools+'개교';
   const evidence=card.querySelector('.mbti-evidence');
   if(evidence){const note=node('p','등록 자료 기준일 '+view.asOf+' · 승인 범위 내 학교 가중 평균');note.dataset.mbtiLive='';note.className='mbti-note';evidence.append(note)}
   const research=card.querySelector('.mbti-research'),heading=research?.querySelector('h3');
   if(heading&&data.features.length){
    const list=document.createElement('ul');list.dataset.mbtiLive='';list.className='mbti-live-features';
    for(const f of data.features){const item=node('li',f.question+' · '+f.choice+' — 유형 '+f.value+' / 비교집단 '+f.comparison+' ('+f.kind+', '+f.schools+'개교)');list.append(item)}
    heading.after(list);
   }
  }
  status.textContent='승인된 등록 통계 · 기준일 '+view.asOf+' · 최대 30초 표시';
 }
 async function readAggregate(t,signal){
  const response=await fetch(ENDPOINT,{method:'POST',cache:'no-store',credentials:'omit',signal,headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:JSON.stringify({action:'aggregate'})});
  if(!response.ok)throw Error('AGGREGATE_UNAVAILABLE');return response.json();
 }
 const controller=createEvidenceController({readContext:context,readAggregate,buildView:buildEvidenceView,paint,reset});
 function invalidate(){epoch++;verified=false;verifiedToken='';authPending=null;controller.invalidate();}
 button.hidden=false;reset();
 button.addEventListener('click',()=>{
  if(authPending)return;
  invalidate();const seq=epoch,t=token();
  if(document.hidden||!t||!window.BeaguVerifyLevelSession)return;
  const task=(async()=>{
   try{
    const r=await window.BeaguVerifyLevelSession(t);
    if(!r.ok)return;
    const auth=await r.json();
    if(seq!==epoch||t!==token()||document.hidden||auth?.level!==2||auth.provisional===true)return;
    verified=true;verifiedToken=t;
    await controller.refresh();
   }catch{if(seq===epoch)invalidate();}
  })();
  authPending=task;void task.finally(()=>{if(authPending===task)authPending=null});
 });
 for(const event of ['beagu:level-state-change','beagu:participation-logged-out','beagu:challenge-access-granted','beagu:challenge-access-revoked','pagehide','blur','pageshow'])window.addEventListener(event,invalidate);
 window.addEventListener('beagu:level-state-updated',event=>{if(event.detail?.level!==2||event.detail?.provisional===true||verifiedToken!==token())invalidate()});
 window.addEventListener('storage',event=>{if(event.key===KEY||event.key===null)invalidate()});
 document.addEventListener('visibilitychange',invalidate);
}
