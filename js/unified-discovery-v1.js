/* DEV-0694: one real DOM card list, three independently owned data sources.
 * No card cloning, no transfer of session credentials, no new protected API. */
(function(root){
'use strict';
const PROVINCES='서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ');
const normalize=s=>String(s||'').normalize('NFKC').replace(/[\s·・]/g,'').toLocaleLowerCase('ko');
const fullProvinceNames={서울:'서울특별시',부산:'부산광역시',대구:'대구광역시',인천:'인천광역시',광주:'광주광역시',대전:'대전광역시',울산:'울산광역시',세종:'세종특별자치시',경기:'경기도',강원:'강원특별자치도',충북:'충청북도',충남:'충청남도',전북:'전북특별자치도',전남:'전라남도',경북:'경상북도',경남:'경상남도',제주:'제주특별자치도'};
function exactRegion(q){const s=normalize(q);return ['전국','전국평균','대한민국','대한민국평균',...PROVINCES.flatMap(p=>[p,p+'전체',p+'교육청',fullProvinceNames[p],fullProvinceNames[p]+'교육청'])].map(normalize).includes(s);}
function policy(mode,q,searchOnly=false){const query=!!String(q||'').trim();return {query,schoolFeed:!searchOnly&&!query&&mode!=='region',region:mode!=='school'&&(!searchOnly||query),schoolSearch:query&&mode!=='region'&&!(mode==='all'&&exactRegion(q))};}
function lane(grid,source){
 const owned=()=>Array.from(grid.children).filter(c=>c.dataset.unifiedSource===source);
 const priority=(c)=>Number(c.dataset.unifiedPosition);
 const offset=source==='region'?1:0;
 return Object.freeze({
  append(card){if(!card||!card.dataset||grid.contains(card))return;card.dataset.unifiedSource=source;card.dataset.unifiedPosition=String(owned().length*2+offset);const before=Array.from(grid.children).find(c=>priority(c)>priority(card));grid.insertBefore(card,before||null);},
  replaceChildren(){for(const c of owned())c.remove();},
  contains(n){return owned().some(c=>c===n||c.contains(n));},
  querySelectorAll(s){return owned().flatMap(c=>[...(c.matches(s)?[c]:[]),...c.querySelectorAll(s)]);}
 });
}
const prefixes={서울:'서울특별시',부산:'부산광역시',대구:'대구광역시',인천:'인천광역시',광주:'전남광주통합특별시광주',대전:'대전광역시',울산:'울산광역시',경기:'경기도',강원:'강원특별자치도',충북:'충청북도',충남:'충청남도',전북:'전북특별자치도',전남:'전남광주통합특별시',경북:'경상북도',경남:'경상남도',제주:'제주특별자치도',세종:'세종특별자치시'};
function candidatesFromDirectory(directory,q,mode='all'){
 const term=normalize(q);if(!term)return [];
 const regions=new Map(),schools=new Map();
 for(const s of directory.values()){
  if(mode!=='school'&&PROVINCES.includes(s.region)){
   regions.set(s.region,{type:'region',scope:'province',label:s.region,value:s.region,needle:s.region+'전체교육청 '+fullProvinceNames[s.region]+'교육청'});
   let o=String(s.office||'');if(['창원교육지원청(마산센터)','창원교육지원청(진해센터)'].includes(o))o='창원교육지원청';
   if(o.endsWith('교육지원청')){const short=o.startsWith(prefixes[s.region])?o.slice(prefixes[s.region].length):o;const label=s.region+' '+short.replace(/교육지원청$/,'');regions.set(s.region+'|'+o,{type:'region',scope:'office',label,value:label,needle:label+' '+o});}
  }
  if(mode!=='region'&&normalize(s.name).includes(term)&&!schools.has(s.name))schools.set(s.name,{type:'school',label:s.name,value:s.name,needle:s.name});
 }
 if(mode!=='school')regions.set('national',{type:'region',scope:'national',label:'대한민국',value:'대한민국',needle:'전국 전국 평균 대한민국 대한민국 평균'});
 const sort=(a,b)=>Number(normalize(b.label)===term)-Number(normalize(a.label)===term)||Number(normalize(b.label).startsWith(term))-Number(normalize(a.label).startsWith(term))||a.label.localeCompare(b.label,'ko');
 const r=[...regions.values()].filter(x=>normalize(x.needle).includes(term)).sort(sort),s=[...schools.values()].sort(sort);
 return [...r.slice(0,6),...s.slice(0,6)].slice(0,8);
}
if(typeof module==='object'&&module.exports)module.exports={lane,policy,exactRegion,candidatesFromDirectory};
if(!root?.document)return;
const doc=root.document,html=doc.documentElement,form=doc.querySelector('.beagu-home-school-search'),input=doc.getElementById('homeSchoolSearch'),grid=doc.getElementById('beaguUnifiedCards'),toolbar=doc.getElementById('beaguUnifiedToolbar'),suggest=doc.getElementById('beaguUnifiedSuggestions'),heading=doc.getElementById('beaguUnifiedHeading'),settings=doc.getElementById('beaguUnifiedSettings'),subfilters=doc.getElementById('beaguUnifiedSubfilters'),protectedSlot=doc.getElementById('beaguUnifiedProtected'),regionQuery=doc.querySelector('#beaguRegionPersonalFeed [data-region-query]');
if(!form||!input||!grid||!toolbar||!suggest||!heading||!settings||!subfilters||!protectedSlot||!regionQuery)return;
const lanes=Object.fromEntries(['school','region','search'].map(s=>[s,lane(grid,s)]));
let directoryPromise=null,publicDirectory=null;
function directory(){if(!directoryPromise)directoryPromise=root.fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1',{cache:'default'}).then(r=>{if(!r.ok)throw Error('DIRECTORY');return r.json();}).then(raw=>{const d=root.BeaguPersonalFeedCore.directoryIndex(raw);publicDirectory=d;return {directory:d,asOf:raw.generated_at};}).catch(e=>{directoryPromise=null;throw e;});return directoryPromise;}
root.BeaguUnifiedDiscovery=Object.freeze({lane:s=>lanes[s],directory});
html.dataset.unifiedReady='1';
const initialParams=new URLSearchParams(root.location.search);
let searchOnly=initialParams.get('view')==='search'||!!initialParams.get('q')?.trim();
let mode='all',submitted='',lastState='';
function rememberQuery(q){if(!searchOnly)return;try{const url=new URL(root.location.href);url.searchParams.set('view','search');url.searchParams.delete('focus');if(q)url.searchParams.set('q',q);else url.searchParams.delete('q');if(url.href!==root.location.href)root.history.replaceState(root.history.state,'',url);}catch(_){}}

const tabs=[...toolbar.querySelectorAll('[data-discovery-mode]')];
function paint(){
 const p=policy(mode,submitted,searchOnly),key=JSON.stringify([mode,p,searchOnly]);
 html.dataset.discoveryView=searchOnly?'search':'home';
 const entry=doc.querySelector('.beagu-feed-search-entry'),empty=doc.querySelector('.beagu-search-empty');
 if(entry)entry.hidden=searchOnly;if(empty)empty.hidden=!searchOnly||p.query;
 form.hidden=!searchOnly;
 if(doc.querySelector('#beagu-mobile-court'))root.dispatchEvent(new Event('beagu:discovery-view-change'));
 html.dataset.unifiedMode=mode;html.dataset.unifiedQuery=p.query?'1':'0';html.dataset.unifiedSchoolFeed=p.schoolFeed?'1':'0';html.dataset.unifiedRegion=p.region?'1':'0';html.dataset.unifiedSchoolSearch=p.schoolSearch?'1':'0';
 heading.textContent=p.query?'검색 결과':searchOnly?'학교·지역 검색':mode==='school'?'나에게 다가오는 학교':mode==='region'?'나에게 다가오는 지역':'나에게 다가오는 학교와 지역';
 for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.discoveryMode===mode));
 if(key!==lastState){lastState=key;root.dispatchEvent(new CustomEvent('beagu:unified-state',{detail:p}));}
 return p;
}
function queryRegion(q){if(regionQuery.value!==q){regionQuery.value=q;regionQuery.dispatchEvent(new Event('input',{bubbles:true}));}}
function close(){suggest.hidden=true;suggest.replaceChildren();input.setAttribute('aria-expanded','false');}
function candidates(){
 close();const q=input.value.trim();if(!q||doc.activeElement!==input)return;
 if(!publicDirectory){void directory().then(()=>{if(input.value.trim()===q)candidates();}).catch(()=>{});return;}
 const rows=candidatesFromDirectory(publicDirectory,q,mode);
 for(const row of rows){const b=doc.createElement('button');b.type='button';b.dataset.kind=row.type;if(row.scope)b.dataset.scope=row.scope;b.textContent=(row.scope==='national'?'':row.scope==='province'?'교육청 · ':row.scope==='office'?'교육지원청 · ':'학교 · ')+row.label;b.addEventListener('click',()=>{input.value=row.value;input.dispatchEvent(new Event('input',{bubbles:true}));close();form.requestSubmit();input.focus({preventScroll:true});close();});suggest.append(b);}
 suggest.hidden=!rows.length;input.setAttribute('aria-expanded',String(rows.length>0));
}
function setMode(next){if(!['all','school','region'].includes(next)||mode===next)return;const before=policy(mode,submitted,searchOnly);mode=next;const after=paint();close();if(submitted&&after.schoolSearch&&!before.schoolSearch)form.requestSubmit();else if(submitted)queryRegion(submitted);}
for(const b of tabs)b.addEventListener('click',()=>setMode(b.dataset.discoveryMode));
function submit(q){submitted=String(q||'').trim().slice(0,80);if(submitted)searchOnly=true;rememberQuery(submitted);const state=paint();queryRegion(submitted);close();return state;}
form.addEventListener('submit',e=>{const p=submit(input.value);if(!p.schoolSearch){e.preventDefault();e.stopImmediatePropagation();}},true);
root.addEventListener('beagu:unified-search-restored',()=>submit(input.value));
input.addEventListener('input',()=>{submitted='';rememberQuery('');paint();queryRegion('');candidates();});
input.addEventListener('focus',candidates);
input.addEventListener('keydown',e=>{if(e.key==='Escape'){close();return;}if(e.key==='ArrowDown'&&!suggest.hidden){e.preventDefault();suggest.querySelector('button')?.focus();}});
suggest.addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp','Escape'].includes(e.key))return;e.preventDefault();const buttons=[...suggest.querySelectorAll('button')],i=buttons.indexOf(doc.activeElement);if(e.key==='Escape'||e.key==='ArrowUp'&&i<=0){input.focus();close();}else buttons[Math.max(0,Math.min(buttons.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus();});
doc.addEventListener('pointerdown',e=>{if(!form.contains(e.target)&&!suggest.contains(e.target))close();});
const h=root.BeaguPersonalFeedHistory,pause=settings.querySelector('[data-unified-pause]'),clear=settings.querySelector('[data-unified-clear]');
function syncSettings(){if(h&&pause)pause.textContent=h.read().paused?'개인화 시작':'개인화 중지';}
pause?.addEventListener('click',()=>{if(h)h.setPaused(!h.read().paused);});
clear?.addEventListener('click',()=>{if(h&&root.confirm('이 브라우저의 학교·지역 추천 기록을 삭제할까요?'))h.clear();});
root.addEventListener('beagu:personal-feed-history',syncSettings);syncSettings();
// Source modules have captured their controls before DOMContentLoaded.
// The card grid is already shared; relocate only non-data controls for DOM reading order.
doc.addEventListener('DOMContentLoaded',()=>{
 for(const id of ['beaguPersonalFeed','beaguRegionPersonalFeed']){const node=doc.querySelector('#'+id+' '+(id==='beaguPersonalFeed'?'[data-feed-filters]':'[data-region-feed-filters]'));if(node)subfilters.append(node);}
 const frame=doc.getElementById('homeSchoolProtected');if(frame)protectedSlot.append(frame);
 const count=doc.getElementById('homeSchoolResultCount');if(count)protectedSlot.prepend(count);
});
paint();if(searchOnly){if(initialParams.get('focus')==='1'&&!initialParams.get('q'))doc.addEventListener('DOMContentLoaded',()=>input.focus({preventScroll:true}),{once:true});}else void directory().catch(()=>{});
})(typeof window!=='undefined'?window:null);
