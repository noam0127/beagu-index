/* DEV-0694: coordinate existing, separately owned school/region card renderers.
   Never copy protected DOM or bypass the existing session gates. */
(()=>{'use strict';
const doc=document,root=window,form=doc.querySelector('.beagu-home-school-search'),input=doc.getElementById('homeSchoolSearch'),wrap=doc.getElementById('beaguUnifiedDiscovery'),school=doc.getElementById('beaguPersonalFeed'),region=doc.getElementById('beaguRegionPersonalFeed'),toolbar=doc.getElementById('beaguUnifiedToolbar'),suggest=doc.getElementById('beaguUnifiedSuggestions');
if(!form||!input||!wrap||!school||!region||!toolbar||!suggest)return;
const regionQuery=region.querySelector('[data-region-query]'),schoolGrid=school.querySelector('[data-feed-grid]'),regionGrid=region.querySelector('[data-region-feed-grid]');
if(!regionQuery||!schoolGrid||!regionGrid)return;
const tabs=[...toolbar.querySelectorAll('[data-discovery-mode]')],html=doc.documentElement,provinces=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
let mode='all',submitted='';
const exactProvince=q=>{const s=q.replace(/\s/g,'');return [...provinces].some(p=>s===p||s===p+'전체'||s===p+'교육청')};
const paint=()=>{html.dataset.unifiedMode=mode;html.dataset.unifiedQuery=submitted?'1':'0';html.dataset.unifiedExact=mode==='all'&&exactProvince(submitted)?'1':'0';for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.discoveryMode===mode));};
const queryRegion=q=>{if(regionQuery.value===q)return;regionQuery.value=q;regionQuery.dispatchEvent(new Event('input',{bubbles:true}));};
function close(){suggest.hidden=true;suggest.replaceChildren();input.setAttribute('aria-expanded','false');}
function candidates(){close();const q=input.value.trim();if(!q||doc.activeElement!==input)return;const rows=(root.BeaguUnifiedDiscoverySuggestions?.(q)||[]).filter(r=>mode==='all'||r.type===mode).slice(0,8);for(const row of rows){const b=doc.createElement('button');b.type='button';b.dataset.kind=row.type;b.textContent=(row.type==='region'?'지역 · ':'학교 · ')+row.label;b.addEventListener('click',()=>{input.value=row.value;input.dispatchEvent(new Event('input',{bubbles:true}));close();form.requestSubmit();});suggest.append(b);}suggest.hidden=!rows.length;input.setAttribute('aria-expanded',String(rows.length>0));}
function setMode(next){if(!['all','school','region'].includes(next)||mode===next)return;mode=next;paint();close();if(submitted&&mode!=='region')form.requestSubmit();else if(submitted)queryRegion(submitted);}
for(const b of tabs)b.addEventListener('click',()=>setMode(b.dataset.discoveryMode));
form.addEventListener('submit',e=>{submitted=input.value.trim();paint();close();queryRegion(submitted);if(mode==='region'||mode==='all'&&exactProvince(submitted)){e.preventDefault();e.stopImmediatePropagation();}},true);
input.addEventListener('input',()=>{submitted='';queryRegion('');paint();candidates();});
input.addEventListener('focus',candidates);
input.addEventListener('keydown',e=>{if(e.key==='Escape'){close();return;}if(e.key==='ArrowDown'&&!suggest.hidden){e.preventDefault();suggest.querySelector('button')?.focus();}});
suggest.addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp','Escape'].includes(e.key))return;e.preventDefault();const buttons=[...suggest.querySelectorAll('button')],i=buttons.indexOf(doc.activeElement);if(e.key==='Escape'||e.key==='ArrowUp'&&i<=0){input.focus();close();}else buttons[Math.max(0,Math.min(buttons.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus();});
doc.addEventListener('pointerdown',e=>{if(!form.contains(e.target)&&!suggest.contains(e.target))close();});
root.addEventListener('beagu:unified-directory-ready',candidates);
// A CSS grid interleaves cards without moving them out of their original
// renderers, so protected asynchronous hydration and revocation stay intact.
function order(){[...schoolGrid.children].forEach((c,i)=>c.style.setProperty('--unified-order',String(i*2)));[...regionGrid.children].forEach((c,i)=>c.style.setProperty('--unified-order',String(i*2+1)));}
const observer=new MutationObserver(order);observer.observe(schoolGrid,{childList:true});observer.observe(regionGrid,{childList:true});order();paint();
})();
