/* Anonymous counts; only server-confirmed individual Lv2 may add a permanent like. */
(()=>{'use strict';
 const ID=/^[A-Z0-9]{7}$/,ENDPOINT='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api',key='beagu-level-session-v1';
 const LOCK_GUIDE='레벨 2부터 좋아요를 누를 수 있어요.';
 let guideTimer=0,hoverButton=null,hoverNotice=null;
 const desktop=()=>window.matchMedia('(min-width:769px) and (hover:hover) and (pointer:fine)').matches;
 const guideText=()=>document.getElementById('beaguLevelState')?.dataset.level==='2'?'좋아요 권한을 확인하는 중입니다.':LOCK_GUIDE;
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
 document.addEventListener('keydown',e=>{if(e.key==='Escape')hideHover();});
 function showGuide(message){
  let notice=document.getElementById('beaguSchoolLikeGuide');
  if(!notice){notice=document.createElement('div');notice.id='beaguSchoolLikeGuide';notice.className='school-like-guide';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');document.body.append(notice);}
  notice.textContent=message;notice.hidden=false;clearTimeout(guideTimer);guideTimer=setTimeout(()=>{notice.hidden=true;},2800);
 }
 let epoch=0;const counts=new Map(),mine=new Set(),pending=new Set();
 const token=()=>{try{return localStorage.getItem(key)||''}catch{return ''}};
 async function call(action,args,t=token()){
 const r=await fetch(ENDPOINT,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',...(t?{'X-Beagu-Session':t}:{})},body:JSON.stringify({action,...args})});
 if(!r.ok)throw Error('LIKES_UNAVAILABLE');return r.json();
 }
 function paint(b,canLike=false){
 const id=b.dataset.schoolLikeId,n=counts.get(id),liked=mine.has(id);
 b.querySelector('.school-like-glyph').textContent=liked?'♥':'♡';
 b.querySelector('.school-like-count').textContent=Number.isSafeInteger(n)?n.toLocaleString('ko-KR'):'—';
 const busy=pending.has(id),locked=!canLike&&!liked&&!busy;
 b.setAttribute('aria-pressed',String(liked));b.disabled=liked||busy;
 b.setAttribute('aria-disabled',String(liked||busy));
 b.dataset.likeLocked=String(locked);
 b.title=liked?'이미 좋아요를 누른 학교':busy?'좋아요 처리 중':canLike?'학교 좋아요 (학교당 한 번)':document.getElementById('beaguLevelState')?.dataset.level==='2'?'좋아요 권한을 확인하는 중입니다.':LOCK_GUIDE;
 b.setAttribute('aria-label',b.title+' · '+(Number.isSafeInteger(n)?n+'개':'확인 중'));if(locked&&desktop())b.removeAttribute('title');if(!locked&&hoverButton===b)hideHover();
 }
 function nodes(id){return [...document.querySelectorAll('[data-school-like-id]')].filter(b=>b.dataset.schoolLikeId===id);}
 function apply(data,ids,g,t){
 if(g!==epoch||t!==token()||!Array.isArray(data?.schools))return;
 for(const r of data.schools){if(!ids.includes(r.school_id)||!Number.isSafeInteger(r.likes)||r.likes<0)continue;
 counts.set(r.school_id,Math.max(counts.get(r.school_id)||0,r.likes));if(data.canLike===true&&r.liked===true)mine.add(r.school_id);else if(data.canLike!==true)mine.delete(r.school_id);
 for(const b of nodes(r.school_id)){b.dataset.canLike=String(data.canLike===true);paint(b,data.canLike===true);}
 }
 }
 async function refreshCards(host=document){
 const ids=[...new Set([...host.querySelectorAll('[data-school-like-id]')].map(b=>b.dataset.schoolLikeId).filter(id=>ID.test(id)))];
 const g=epoch,t=token();for(let i=0;i<ids.length;i+=20){const batch=ids.slice(i,i+20);try{apply(await call('school_like_state',{schoolIds:batch},t),batch,g,t)}catch{/* unconfirmed count remains blank */}}
 }
 function create(id){
 if(!ID.test(String(id)))throw Error('INVALID_SCHOOL');
 const b=document.createElement('button');b.type='button';b.className='school-like-button';b.dataset.schoolLikeId=id;
 const glyph=document.createElement('span');glyph.className='school-like-glyph';glyph.setAttribute('aria-hidden','true');
 const count=document.createElement('strong');count.className='school-like-count';b.append(glyph,count);paint(b);
 b.addEventListener('pointerenter',e=>hoverGuide(b,e));b.addEventListener('pointermove',e=>{if(hoverButton===b)hoverGuide(b,e);});b.addEventListener('pointerleave',()=>{if(hoverButton===b)hideHover();});
 b.addEventListener('focus',()=>{if(b.matches(':focus-visible'))hoverGuide(b);});b.addEventListener('blur',()=>{if(hoverButton===b)hideHover();});
 b.addEventListener('click',async e=>{
 e.preventDefault();e.stopPropagation();
 if(b.disabled||pending.has(id)||mine.has(id))return;
 if(b.dataset.canLike!=='true'||b.dataset.likeLocked==='true'){
  if(desktop()&&e.pointerType!=='touch')hoverGuide(b,e.detail?e:undefined);else showGuide(guideText());
  return;
 }
 const g=epoch,t=token();pending.add(id);nodes(id).forEach(n=>paint(n,false));
 try{const result=await call('school_like_add',{schoolId:id},t);apply(result,[id],g,t);
   if(g===epoch&&t===token()&&result?.canLike===true&&Array.isArray(result.schools)&&result.schools.some(r=>r.school_id===id&&r.liked===true&&Number.isSafeInteger(r.likes)&&r.likes>=0))window.BeaguActivityJournal?.like('school',String(id));
  }
 catch{if(g===epoch&&t===token())b.title='좋아요 처리 실패 · 다시 확인해 주세요';}
 finally{if(g===epoch&&t===token()){pending.delete(id);await refreshCards(document);}}
 });
 return b;
 }
 function reset(){hideHover();++epoch;mine.clear();pending.clear();document.querySelectorAll('[data-school-like-id]').forEach(b=>{b.dataset.canLike='false';paint(b)});void refreshCards();}
 window.addEventListener('beagu:level-state-change',reset);window.addEventListener('beagu:participation-logged-out',reset);
 window.BeaguSchoolLikes=Object.freeze({create,refreshCards,search:args=>call('public_school_like_search',args,'')});
})();