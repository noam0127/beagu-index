(function(){'use strict';let generation=0;const active=new WeakMap();const key='beagu-level-session-v1';
 const remembered=()=>{try{return localStorage.getItem(key)||localStorage.getItem('beagu-member-login-session-v2')||''}catch{return ''}};
 function invalidateCache(){generation++;document.querySelectorAll('.beagu-mbti-badge').forEach(n=>{
  // Never retain a rendered type when session or edition changes.
  if(n.closest('.school-card[data-access-level="2"]'))n.remove();
 });}
 window.addEventListener('beagu:participation-logged-out',invalidateCache);window.addEventListener('beagu:level-state-change',invalidateCache);
 window.addEventListener('beagu:level-state-updated',event=>{if(event.detail?.status==='error'||[0,1].includes(event.detail?.level))invalidateCache();});
 window.addEventListener('pagehide',invalidateCache);document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidateCache();});
 async function decorateCards(host,token){if(!host||document.hidden||!token||token!==remembered())return;
 const cards=[...host.querySelectorAll('.school-card[data-school-id]')].filter(c=>Number(c.dataset.accessLevel)===2&&/^[A-Z0-9]{7}$/.test(c.dataset.schoolId));const ids=[...new Set(cards.map(c=>c.dataset.schoolId))];
 if(!ids.length)return;
 const prior=active.get(host);if(prior?.generation===generation&&prior.token===token&&prior.cards.length===cards.length&&prior.cards.every((c,i)=>c===cards[i]))return;
 const g=++generation,request={generation:g,token,cards};active.set(host,request);
 const still=()=>g===generation&&!document.hidden&&token===remembered();
 for(const card of cards)card.querySelector('.beagu-mbti-badge')?.remove();
 try{const values=Object.create(null);let edition=null,level=0;for(let i=0;i<ids.length;i+=20){const r=await window.BeaguRegisteredMBTI.read(ids.slice(i,i+20),token);if(!still())return;if(!r.edition||edition&&edition!==r.edition||level&&level!==r.level)return;edition=r.edition;level=r.level;Object.assign(values,r.values);}
 if(!still()||level!==2)return;
 for(const card of cards){if(!card.isConnected||!host.contains(card)||Number(card.dataset.accessLevel)!==2)continue;const b=document.createElement('div');b.className='beagu-mbti-badge';const slot=card.querySelector('.glory-mbti-slot');if(slot)slot.replaceChildren(b);else{const anchor=card.querySelector('.percentile-panel')||card.querySelector('.school-meta');if(anchor)anchor.after(b);else card.prepend(b);}window.BeaguMBTIChipCandidate.mount(b,{level:Number(card.dataset.accessLevel),result:values[card.dataset.schoolId]});}}
 catch{/* no stale classification on failed read */}finally{if(active.get(host)===request)active.delete(host);}}
 function createDetail(){const n=document.createElement('span');n.hidden=true;return n;}
 window.BeaguSchoolMBTI=Object.freeze({decorateCards,createDetail,invalidateCache});
})();
