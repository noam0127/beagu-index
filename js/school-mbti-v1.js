(function(){'use strict';let generation=0;const active=new WeakMap();const key='beagu-level-session-v1';
 const remembered=()=>{try{return localStorage.getItem(key)||''}catch{return ''}};
 function invalidateCache(){generation++;document.querySelectorAll('.glory-mbti-slot .beagu-mbti-badge').forEach(n=>{const card=n.closest('.school-card');if(card?.dataset.accessLevel==='2'){n.replaceChildren();const label=document.createElement('span');label.className='beagu-mbti-label';label.textContent='학교 MBTI';const value=document.createElement('strong');value.className='beagu-mbti-text';value.textContent='확인 중';n.append(label,value);}});}
 window.addEventListener('beagu:participation-logged-out',invalidateCache);window.addEventListener('beagu:level-state-change',invalidateCache);
 window.addEventListener('pagehide',invalidateCache);document.addEventListener('visibilitychange',()=>{if(document.hidden)invalidateCache();});
 async function decorateCards(host,token){if(!host||document.hidden||!token||token!==remembered())return;
 const cards=[...host.querySelectorAll('.school-card[data-school-id]')].filter(c=>c.dataset.accessLevel==='2'&&/^[A-Z0-9]{7}$/.test(c.dataset.schoolId));const ids=[...new Set(cards.map(c=>c.dataset.schoolId))];
 if(!ids.length)return;
 const prior=active.get(host);if(prior?.generation===generation&&prior.token===token&&prior.cards.length===cards.length&&prior.cards.every((c,i)=>c===cards[i]))return;
 const g=++generation,request={generation:g,token,cards};active.set(host,request);
 const still=()=>g===generation&&!document.hidden&&token===remembered();
 for(const card of cards)card.querySelector('.beagu-mbti-badge')?.remove();
 try{const values=Object.create(null);let edition=null,level=0;for(let i=0;i<ids.length;i+=20){const r=await window.BeaguRegisteredMBTI.read(ids.slice(i,i+20),token);if(!still())return;if(!r.edition||edition&&edition!==r.edition||level&&level!==r.level)return;edition=r.edition;level=r.level;Object.assign(values,r.values);}
 if(!still()||level!==2)return;
 for(const card of cards){if(!card.isConnected||!host.contains(card)||card.dataset.accessLevel!=='2')continue;const b=document.createElement('div');b.className='beagu-mbti-badge';const slot=card.querySelector('.glory-mbti-slot');if(slot)slot.replaceChildren(b);else{const anchor=card.querySelector('.percentile-panel')||card.querySelector('.school-meta');if(anchor)anchor.after(b);else card.prepend(b);}const result=values[card.dataset.schoolId];const row=window.BeaguMBTIChipCandidate.mount(b,{level:2,result});const type=result?.status==='published'?result.type:null;const name=window.BeaguMBTICatalogCandidate?.names?.[type];const chip=row?.querySelector('.bi-mbti-inline__chip[data-kind="type"] > span');if(name&&chip)chip.textContent=name+' - '+type;}}
 catch{/* no stale classification on failed read */}finally{if(active.get(host)===request)active.delete(host);}}
 function createDetail(){const n=document.createElement('span');n.hidden=true;return n;}
 window.BeaguSchoolMBTI=Object.freeze({decorateCards,createDetail,invalidateCache});
})();
