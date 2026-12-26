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
   card.querySelectorAll('[data-mbti-live]').forEach(n=>n.remove());
   card.querySelectorAll('.mbti-kpis dd').forEach(n=>{
    n.removeAttribute('title');
    n.textContent='—';
    if(locked){
     const lock=node('span','🔒 LV.2');lock.className='mbti-stat-lock';lock.setAttribute('role','img');lock.setAttribute('aria-label','LV.2 전용 잠금');
     n.replaceChildren(lock);
    }
   });
   const note=evidence.querySelector('.mbti-note');
   if(note){note.hidden=locked;note.textContent=locked?'':'Lv.2 등록 통계 · 미제공 수치는 0이 아닙니다.';}
  }
  status.parentElement.hidden=locked;
  status.textContent=locked?'':'등록 통계 확인 중 또는 일시적으로 미제공 상태입니다.';
  if(locked)clearTypeSchools();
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
  for(const card of cards)if(card.open)void ensureTypeSchools(card);
 }
 async function readAggregate(t,signal){
  const response=await fetch(ENDPOINT,{method:'POST',cache:'no-store',credentials:'omit',signal,headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:JSON.stringify({action:'aggregate'})});
  if(!response.ok)throw Error('AGGREGATE_UNAVAILABLE');return response.json();
 }
 // v2.02.28: 유형별 학교 목록 — Lv.2 검증 뒤에만, 10곳씩, 시·도·교육지원청·학교명 가나다순.
 const TYPE_SCHOOLS_PAGE=10;
 const typeSchoolsState=new Map();
 let directoryPromise=null;
 function typeSchoolsSection(card){
  let sec=card.querySelector('.mbti-type-schools');
  if(sec)return sec;
  sec=document.createElement('section');sec.className='mbti-type-schools';sec.dataset.typeSchools=card.id;
  sec.setAttribute('aria-label',card.id+' 유형 학교 목록');
  const research=card.querySelector('.mbti-research'),evidence=card.querySelector('.mbti-evidence');
  if(research&&research.parentNode)research.after(sec);else if(evidence&&evidence.parentNode)evidence.after(sec);else card.querySelector('.mbti-desc')?.append(sec);
  return sec;
 }
 function loadDirectory(){
  if(!directoryPromise)directoryPromise=fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1',{cache:'default'})
   .then(r=>{if(!r.ok)throw Error('DIRECTORY');return r.json();})
   .then(d=>{const m=new Map();for(const row of Array.isArray(d?.rows)?d.rows:[]){if(Array.isArray(row)&&/^[A-Z0-9]{7}$/.test(String(row[0])))m.set(String(row[0]),{name:String(row[1]||''),sido:String(row[2]||''),office:String(row[3]||'')});}return m;})
   .catch(()=>{directoryPromise=null;return new Map();});
  return directoryPromise;
 }
 async function readTypeSchools(t,type){
  const response=await fetch(ENDPOINT,{method:'POST',cache:'no-store',credentials:'omit',headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:JSON.stringify({action:'type_schools',type})});
  if(!response.ok)throw Error('TYPE_SCHOOLS_UNAVAILABLE');const data=await response.json();
  if(data?.status!=='ready'||data.level!==2||data.type!==type||!Array.isArray(data.schoolIds)||data.schoolIds.length>7000||data.schoolIds.some(id=>typeof id!=='string'||!/^[A-Z0-9]{7}$/.test(id)))throw Error('INVALID_TYPE_SCHOOLS');
  return data.schoolIds;
 }
 function paintTypeSchools(card){
  const type=card.id,sec=typeSchoolsSection(card),st=typeSchoolsState.get(type);
  sec.replaceChildren();
  const heading=document.createElement('h3');heading.textContent='이 유형의 학교 목록';
  const note=document.createElement('p');note.className='mbti-note';
  if(!st||st.status!=='ready'){
   note.textContent=st?.status==='error'?'유형별 학교 목록을 불러오지 못했어요.':'유형별 학교 목록을 불러오는 중이에요…';
   sec.append(heading,note);sec.hidden=false;return;
  }
  if(!st.items.length){note.textContent='공개된 '+type+' 유형 학교가 없어요.';sec.append(heading,note);sec.hidden=false;return;}
  const total=st.items.length,pages=Math.max(1,Math.ceil(total/TYPE_SCHOOLS_PAGE));
  const page=Math.min(pages,Math.max(1,st.page||1));st.page=page;
  note.textContent='2026년 조사에서 '+type+' 유형으로 공개된 학교 '+total+'곳 · 시·도 · 교육지원청 · 학교명 가나다순';
  const list=document.createElement('ol');list.className='mbti-type-school-list';list.start=(page-1)*TYPE_SCHOOLS_PAGE+1;
  for(const item of st.items.slice((page-1)*TYPE_SCHOOLS_PAGE,page*TYPE_SCHOOLS_PAGE)){
   const li=document.createElement('li');const a=document.createElement('a');
   a.className='mbti-type-school-link';a.href='school-report.html?school='+encodeURIComponent(item.id);
   const regionText=[item.sido,item.office].filter(Boolean).join(' · ');
   a.setAttribute('aria-label',(regionText?regionText+' · ':'')+item.name+' 학교 상세조회');
   const region=document.createElement('span');region.className='mbti-type-school-region';region.textContent=regionText||'지역 미확인';
   const name=document.createElement('strong');name.className='mbti-type-school-name';name.textContent=item.name||item.id;
   a.append(region,name);li.append(a);list.append(li);
  }
  const pager=document.createElement('nav');pager.className='mbti-type-schools-pager';pager.setAttribute('aria-label',type+' 유형 학교 목록 페이지');
  const prev=document.createElement('button');prev.type='button';prev.className='mbti-type-schools-page-btn';prev.textContent='이전';prev.disabled=page<=1;
  const status=document.createElement('span');status.className='mbti-type-schools-page-status';status.textContent=page+' / '+pages;status.setAttribute('aria-live','polite');
  const next=document.createElement('button');next.type='button';next.className='mbti-type-schools-page-btn';next.textContent='다음';next.disabled=page>=pages;
  prev.addEventListener('click',()=>{if(st.page<=1)return;st.page-=1;paintTypeSchools(card);});
  next.addEventListener('click',()=>{if(st.page>=pages)return;st.page+=1;paintTypeSchools(card);});
  pager.append(prev,status,next);
  sec.append(heading,note,list,pager);sec.hidden=false;
 }
 async function ensureTypeSchools(card){
  if(!card||!card.open)return;
  const type=card.id,s=context();if(!s.current||s.level!==2||!s.token)return;
  const token=s.token,st=typeSchoolsState.get(type);
  if(st&&st.token===token&&(st.status==='loading'||st.status==='ready'))return;
  const next={token,status:'loading',items:[],page:1};typeSchoolsState.set(type,next);paintTypeSchools(card);
  try{
   const [ids,directory]=await Promise.all([readTypeSchools(token,type),loadDirectory()]);
   const now=context();
   if(!now.current||now.token!==token||now.level!==2||typeSchoolsState.get(type)!==next)return;
   const items=ids.map(id=>{const d=directory.get(id);return d?{id,name:d.name,sido:d.sido,office:d.office}:null;}).filter(Boolean)
    .sort((a,b)=>(a.sido||'').localeCompare(b.sido||'','ko')||(a.office||'').localeCompare(b.office||'','ko')||(a.name||'').localeCompare(b.name||'','ko'));
   next.status='ready';next.items=items;
  }catch(_){next.status='error';}
  if(context().token===token&&context().current)paintTypeSchools(card);
 }
 function clearTypeSchools(){
  typeSchoolsState.clear();
  for(const card of cards){const sec=card.querySelector('.mbti-type-schools');if(sec){sec.hidden=true;sec.replaceChildren();}}
 }
 const controller=createEvidenceController({readContext:context,readAggregate,buildView:buildEvidenceView,paint,reset,maxAgeMs:300000});
 function invalidate(){epoch++;verified=false;verifiedToken='';authPending=null;controller.invalidate();clearTypeSchools();}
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
  if(card.open&&c.current&&c.level===2&&c.token)void ensureTypeSchools(card);
  if(!card.open||hasFresh||authPending||!c.current||c.level!==2||!c.visible||Date.now()-lastAttempt<RETRY_DELAY_MS)return;
  refreshCurrent();
 });
 for(const event of ['beagu:level-state-change','beagu:participation-logged-out','beagu:challenge-access-granted','beagu:challenge-access-revoked','pagehide'])window.addEventListener(event,invalidate);
 window.addEventListener('beagu:level-state-updated',event=>{if(event.detail?.level!==2||event.detail?.provisional===true){invalidate();return;}if(verifiedToken!==token()){invalidate();refreshCurrent();}});
 window.addEventListener('storage',event=>{if(event.key===KEY||event.key===null)invalidate()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidate();else refreshCurrent();});
 refreshCurrent();
}
