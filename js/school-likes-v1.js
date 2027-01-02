/* Public totals. Only the server decides who can change today's heart. */
(()=>{'use strict';
 const ID=/^[A-Z0-9]{7}$/,ENDPOINT='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api',key='beagu-level-session-v1';
 const LOCK_GUIDE='하트는 레벨 1부터 이용할 수 있습니다.';
 let guideTimer=0,hoverButton=null,hoverNotice=null;
 const desktop=()=>window.matchMedia('(min-width:769px) and (hover:hover) and (pointer:fine)').matches;
 const guideText=()=>token()?'하트 권한을 확인해 주세요. 기존 회원은 다시 로그인해 주세요.':LOCK_GUIDE;
 function hideHover(){if(hoverNotice)hoverNotice.hidden=true;hoverButton=null;}
 function hoverGuide(b,e){
  if(!desktop()||b.dataset.likeLocked!=='true'||b.disabled||e?.pointerType==='touch')return;
  if(!hoverNotice){hoverNotice=document.createElement('div');hoverNotice.className='school-like-guide school-like-guide-pointer';hoverNotice.id='beaguSchoolLikeHoverGuide';hoverNotice.setAttribute('role','tooltip');document.body.append(hoverNotice);}
  hoverButton=b;hoverNotice.textContent=guideText();hoverNotice.hidden=false;
  const rect=b.getBoundingClientRect(),x=e?.clientX??rect.right,y=e?.clientY??rect.top;
  const w=hoverNotice.offsetWidth,h=hoverNotice.offsetHeight;
  hoverNotice.style.left=Math.max(8,Math.min(x+14,window.innerWidth-w-8))+'px';
  hoverNotice.style.top=Math.max(8,y+18+h<=window.innerHeight?y+18:y-h-12)+'px';
 }
 window.addEventListener('scroll',hideHover,{capture:true,passive:true});window.addEventListener('resize',hideHover);window.addEventListener('blur',hideHover);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){hideHover();const n=document.getElementById('beaguSchoolLikeGuide');if(n)n.hidden=true;}});
 function showGuide(message=guideText(),survey=!token()){
  hideHover();
  let notice=document.getElementById('beaguSchoolLikeGuide');
  if(!notice){notice=document.createElement('div');notice.id='beaguSchoolLikeGuide';notice.className='school-like-guide';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');document.body.append(notice);}
  notice.replaceChildren(document.createTextNode(message));notice.hidden=false;clearTimeout(guideTimer);
  if(survey){
   const link=document.createElement('a'),close=document.createElement('button');
   link.href='/go/survey/';link.textContent='설문 참여하기';link.rel='noreferrer';
   close.type='button';close.textContent='닫기';close.onclick=()=>{notice.hidden=true;};
   notice.append(link,close);
  }else guideTimer=setTimeout(()=>{notice.hidden=true;},4600);
 }
 let epoch=0;
 const counts=new Map(),mine=new Set(),pending=new Set(),days=new Map(),readVersion=new Map(),dirty=new Set();
 const token=()=>{try{const t=localStorage.getItem(key)||localStorage.getItem('beagu-member-login-session-v2')||'';return /^[a-f0-9]{64}$/.test(t)?t:'';}catch{return '';}};
 const kst=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 async function call(action,args,t=token()){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),9000);
  try{
   const r=await fetch(ENDPOINT,{method:'POST',cache:'no-store',signal:ctl.signal,headers:{'Content-Type':'application/json',...(t?{'X-Beagu-Session':t}:{})},body:JSON.stringify({action,...args})});
   if(!r.ok){const code=[403,409].includes(r.status)?(await r.json()).error:'';throw Error(code||'LIKES_UNAVAILABLE');}return await r.json();
  }finally{clearTimeout(timer);}
 }
 function paintButton(b,n,liked,canLike,busy,kind='학교'){
  const locked=!canLike&&!busy;
  b.querySelector('.school-like-glyph').textContent=liked?'♥':'♡';
  b.querySelector('.school-like-count').textContent=Number.isSafeInteger(n)?n.toLocaleString('ko-KR'):'—';
  b.setAttribute('aria-pressed',String(liked));b.disabled=busy;b.setAttribute('aria-disabled',String(busy));
  b.dataset.likeLocked=String(locked);b.dataset.canLike=String(canLike);
  b.title=busy?'하트 처리 중':locked?guideText():kind+(liked?' 오늘의 하트 취소':' 하트 등록 · 하루 한 번');
  b.setAttribute('aria-label',b.title+' · '+(Number.isSafeInteger(n)?n+'개':'확인 중'));
  if(locked&&desktop())b.removeAttribute('title');if(!locked&&hoverButton===b)hideHover();
 }
 function paint(b){
  const id=b.dataset.schoolLikeId;
  paintButton(b,counts.get(id),mine.has(id),days.has(id),pending.has(id));
 }
 const nodes=id=>document.querySelectorAll('[data-school-like-id="'+id+'"]');
 function update(id){
  for(const b of nodes(id)){
   paint(b);
   const row=b.closest('[data-school-id]');
   const label=row?.querySelector('[data-sort-key="like_count"] .school-sort-primary-value');
   const rank=row?.parentElement?.dataset.likeOrder&&row.querySelector('.region-aggregate-rank-value');
   if(rank)rank.textContent=counts.has(id)?counts.get(id).toLocaleString('ko-KR')+'개':'—';
   if(label)label.textContent=counts.has(id)?counts.get(id).toLocaleString('ko-KR')+'회':'—';
  }
 }
 function apply(data,ids,g,t,versions){
  if(g!==epoch||t!==token()||!Array.isArray(data?.schools)||typeof data.canLike!=='boolean')return false;
  const allowed=data.canLike&&!!t&&/^\d{4}-\d\d-\d\d$/.test(data.day);
  const rows=new Map();
  for(const r of data.schools){
   if(!r||!ids.includes(r.school_id)||rows.has(r.school_id)||!Number.isSafeInteger(r.likes)||r.likes<0||typeof r.liked!=='boolean')return false;
   rows.set(r.school_id,r);
  }
  for(const [id,r] of rows){
   if(versions&&(versions.get(id)!==readVersion.get(id)||pending.has(id)))continue;
   counts.set(id,r.likes);
   if(allowed)days.set(id,data.day);else days.delete(id);
   const wasMine=mine.has(id);
   if(allowed&&r.liked)mine.add(id);else mine.delete(id);
   update(id);
   // Device-local consumers (home heart discovery) hear only server-confirmed
   // membership changes; the id never leaves this browser through this event.
   if(allowed&&mine.has(id)!==wasMine)window.dispatchEvent(new CustomEvent('beagu:school-heart',{detail:{id,liked:mine.has(id)}}));
  }
  return rows.size===ids.length;
 }
 function invalidate(id){readVersion.set(id,(readVersion.get(id)||0)+1);return readVersion.get(id);}
 async function read(ids,g=epoch,t=token()){
  const versions=new Map(ids.map(id=>[id,invalidate(id)]));
  try{return apply(await call('school_like_state',{schoolIds:ids},t),ids,g,t,versions);}
  catch{return false;}
 }
 async function refreshCards(host=document){
  const ids=[...new Set([...host.querySelectorAll('[data-school-like-id]')].map(b=>b.dataset.schoolLikeId).filter(id=>ID.test(id)&&!pending.has(id)))];
  const g=epoch,t=token();
  for(let i=0;i<ids.length&&g===epoch&&t===token();i+=20)await read(ids.slice(i,i+20),g,t);
 }
 // Announce only invalidations. A different tab may have signed out or changed user.
 const signalKey='beagu-heart-change-v1';
 let channel;
 try{channel=new BroadcastChannel(signalKey);}catch{}
 function notify(kind,id){
  try{if(channel)channel.postMessage({kind,id});else{localStorage.setItem(signalKey,JSON.stringify({kind,id}));localStorage.removeItem(signalKey);}}catch{}
 }
 function resort(id){
  const row=nodes(id)[0]?.closest('[data-school-id]');
  if(!row||(!row.parentElement?.dataset.likeOrder&&!row.querySelector('[data-sort-key="like_count"]')))return;
  const list=row.parentElement;
  const controls=document.querySelector('#publicSortDirection,#regionSortDirection');
  const mult=(list.dataset.likeOrder?list.dataset.likeOrder==='asc':controls?.textContent.trim()==='↑')?1:-1;
  const items=[...list.children].filter(c=>list.dataset.likeOrder||c.querySelector('[data-sort-key="like_count"]'));
  const val=c=>counts.get(c.dataset.schoolId)??Number(c.querySelector('.school-sort-primary-value,.region-aggregate-rank-value').textContent.replace(/\D/g,''));
  const sorted=[...items].sort((a,b)=>mult*(val(a)-val(b))||a.querySelector('.school-name-text,.region-detail-school').textContent.localeCompare(b.querySelector('.school-name-text,.region-detail-school').textContent,'ko')||a.dataset.schoolId.localeCompare(b.dataset.schoolId));
  if(items.indexOf(row)!==sorted.indexOf(row)){
   const next=sorted[sorted.indexOf(row)+1],active=document.activeElement;
   list.insertBefore(row,next||items.at(-1).nextSibling);
   if(row.contains(active))active.focus({preventScroll:true});
  }
 }
 async function received(data){
  if(data?.kind==='region'){window.dispatchEvent(new CustomEvent('beagu:region-heart-refresh',{detail:data.id}));return;}
  const id=data?.id;
  if(data?.kind!=='school'||typeof id!=='string'||!ID.test(id))return;
  if(pending.has(id)){dirty.add(id);return;}
  if(nodes(id).length){if(await read([id]))resort(id);}
  else{counts.delete(id);days.delete(id);mine.delete(id);}
 }
 if(channel)channel.onmessage=e=>void received(e.data);
 window.addEventListener('storage',e=>{
  if(e.key===key||e.key===null)reset();
  else if(e.key===signalKey&&e.newValue)try{void received(JSON.parse(e.newValue));}catch{}
 });
 async function change(id){
  if(pending.has(id))return;
  const t=token(),g=epoch,day=days.get(id);
  if(!t){showGuide();return;}
  if(!day){if(!await read([id])||!days.has(id)){if(g===epoch)showGuide(guideText(),false);}return;}
  const liked=!mine.has(id);
  pending.add(id);invalidate(id);update(id);
  let failed=false,reason='';
  try{
   const result=await call('school_like_set',{schoolId:id,liked,day},t);
   failed=!apply(result,[id],g,t)||days.get(id)!==day||mine.has(id)!==liked;
   if(!failed)window.dispatchEvent(new Event('beagu:points-refresh'));
  }catch(e){failed=true;reason=({LIMIT50:'오늘의 하트 50개를 모두 사용했어요.',ONCE:'오늘 이미 하트를 눌렀어요.',BALANCE:'배구공 잔액을 확인해 주세요.',MEMBER_REQUIRED:'회원번호로 로그인해 주세요.'})[e.message]||'';}
  finally{
   if(g===epoch&&t===token()){
    pending.delete(id);const recheck=dirty.delete(id);
    if(failed||recheck){
     const ok=await read([id],g,t);
     if(g!==epoch||t!==token())return;
     if(!ok){counts.delete(id);mine.delete(id);days.delete(id);}
     if(failed)showGuide(reason?reason:ok?'서버에서 현재 하트 상태를 다시 확인했습니다.':'하트를 확인할 수 없습니다. 다시 눌러 주세요.',false);
    }
    update(id);resort(id);notify('school',id);
   }
  }
 }
 function create(id){
 if(!ID.test(String(id)))throw Error('INVALID_SCHOOL');
 const b=document.createElement('button');b.type='button';b.className='school-like-button';b.dataset.schoolLikeId=id;
 const glyph=document.createElement('span');glyph.className='school-like-glyph';glyph.setAttribute('aria-hidden','true');
 const count=document.createElement('strong');count.className='school-like-count';b.append(glyph,count);paint(b);
 b.addEventListener('pointerenter',e=>hoverGuide(b,e));b.addEventListener('pointermove',e=>{if(hoverButton===b)hoverGuide(b,e);});b.addEventListener('pointerleave',()=>{if(hoverButton===b)hideHover();});
 b.addEventListener('focus',()=>{if(b.matches(':focus-visible'))hoverGuide(b);});b.addEventListener('blur',()=>{if(hoverButton===b)hideHover();});
 b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(!b.disabled)return change(id);});
 return b;
 }
 let day=kst(),timer;
 function refreshAll(){void refreshCards();window.dispatchEvent(new CustomEvent('beagu:region-heart-refresh'));}
 function reset(){
  hideHover();++epoch;mine.clear();days.clear();pending.clear();dirty.clear();readVersion.clear();
  document.querySelectorAll('[data-school-like-id]').forEach(paint);void refreshCards();
 }
 function schedule(){
  clearTimeout(timer);
  const today=kst();
  if(day!==today){day=today;refreshAll();}
  timer=setTimeout(schedule,86400000-(Date.now()+9*3600000)%86400000+50);
 }
 schedule();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
 window.addEventListener('pageshow',e=>{if(e.persisted){day=kst();refreshAll();schedule();}});
 window.addEventListener('beagu:level-state-change',reset);window.addEventListener('beagu:participation-logged-out',reset);
 window.BeaguSchoolLikes=Object.freeze({create,refreshCards,showGuide,paintButton,notify,
  count:id=>counts.get(id),get mineIds(){return [...mine];},
  search:args=>call('public_school_like_search',args,'')});
})();
