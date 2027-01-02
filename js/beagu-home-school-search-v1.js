/* Home school-name search: public cards; protected detail uses existing authorization.
 * Same operating-school query and public files. No new endpoint or raw query telemetry.
 */
(()=>{
'use strict';
const form=document.querySelector('.beagu-home-school-search'),input=document.getElementById('homeSchoolSearch'),section=document.getElementById('homeSchoolResults'),cards=(window.BeaguUnifiedDiscovery?.lane('search')||document.getElementById('homeSchoolCards')),status=document.getElementById('homeSchoolResultCount'),pager=document.getElementById('homeSchoolPager'),prev=document.getElementById('homeSchoolPrev'),next=document.getElementById('homeSchoolNext'),pageText=document.getElementById('homeSchoolPage'),retry=document.getElementById('homeSchoolRetry');
if(!form||!input||!section||!cards||!status||!pager||!prev||!next||!pageText)return;
const frame=document.getElementById('homeSchoolProtected');if(!frame)return;
const honorReturn=window.BeaguHonorReturn;
const pageSizeForViewport=()=>matchMedia("(min-width: 1600px)").matches?25:matchMedia("(min-width: 1280px)").matches?16:20;
let PAGE_SIZE=pageSizeForViewport();const ID=/^[A-Z0-9]{7}$/;
let serial=0,page=0,keyword='',activeCards=[],dataPromise=null,shownTier=0,returnState=null;
let directoryPromise=null;
const searchInFlight=new Map();
const allowed=()=>document.documentElement.dataset.unifiedSchoolSearch!=='0';
// Suggestions already ignore spacing and middle dots, so the confirmed
// search must too: "동래 초등학교" showed a candidate but returned zero
// rows because the raw spaced text was matched against spaceless names.
// The typed text stays in the box and in return state; only the query
// sent to the database, the public fallback and the protected frame is
// compacted. LIKE wildcards in the query are escaped, never patterns:
// "%" must not list every school.
const compactQuery=q=>String(q||'').normalize('NFKC').replace(/[\s·・]/g,'');
const likePattern=q=>'%'+compactQuery(q).replace(/[%_\\]/g,'\\$&')+'%';
function clearSearch(){++serial;activeCards=[];cards.replaceChildren();clearFrame();pager.hidden=true;section.hidden=true;section.removeAttribute('aria-busy');if(retry)retry.hidden=true;status.textContent='';keyword='';}
function clearFrame(){frame.hidden=true;frame.removeAttribute('src');frame.style.height='';}
function protectedResults(q,explicit){++serial;cards.replaceChildren();activeCards=[];pager.hidden=true;if(retry)retry.hidden=true;section.setAttribute('aria-busy','true');status.textContent='인증된 학교 자료를 불러오는 중…';const u=new URL('search-lv1.html',location.href);u.searchParams.set('q',compactQuery(q));u.searchParams.set('home_embed','1');if(explicit)u.searchParams.set('confirm','1');
// Carry the restored page into the protected frame: without it, coming
// back from a school opened on page 3+ silently restarted at page 1,
// because only the query crossed the frame boundary. A fresh search has
// already reset page to 0, so this only fires on return/restore.
if(Number.isSafeInteger(page)&&page>0&&page<=500)u.searchParams.set('page',String(page));
frame.hidden=false;frame.src=u.href;}
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==frame.contentWindow||frame.hidden)return;const v=e.data;if(!v||typeof v!=='object')return;if(v.type==='beagu-home-search-size'&&Number.isFinite(v.height)){frame.style.height=Math.max(240,Math.min(100000,Math.ceil(v.height)))+'px';status.textContent='';section.removeAttribute('aria-busy');}else if(v.type==='beagu-home-search-unavailable'){clearFrame();shownTier=0;void search(true,false,true,false);}
else if(v.type==='beagu-home-search-page'&&Number.isSafeInteger(v.page)&&v.page>=0&&v.page<=500){
// The frame owns paging while it is shown; mirror its page here so the
// pagehide/honor return state (which only this document can save)
// points at the page the user actually left from. scroll is set only
// for pager clicks: the pager sits below the cards, so without moving
// to the result top the new page renders above the viewport and the
// click looks like nothing happened. Restores must not scroll here;
// their saved scroll position is applied separately.
page=v.page;
window.BeaguUnifiedDiscovery?.schoolSearchSettled?.(keyword);
if(v.scroll===true)section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}});
const read=async path=>{const response=await fetch(path,{cache:'default'});if(!response.ok)throw Error('PUBLIC_DATA_UNAVAILABLE');return response.json();};
function data(retry){if(!dataPromise)dataPromise=read('data/public-lv0-percentiles-v1.2.json?v=20261120-all-regions1').then(x=>BeaguPublic.buildIndex(x));return Promise.allSettled([dataPromise,window.BeaguHonorUI.readPublicHistory(retry).then(x=>x.schoolIdsByYear)]);}
const tier=()=>{const v=Number(document.getElementById('beaguLevelState')?.dataset.level);return [1,2].includes(v)?v:0;};
function links(){for(const {school,open} of activeCards){open.href='school-report.html?school_id='+encodeURIComponent(school.school_id);}}
function levelChanged(){links();const n=tier();if(allowed()&&!section.hidden&&keyword&&n!==shownTier)void search(true,false,false,false);}
window.addEventListener('beagu:level-state-updated',levelChanged);window.addEventListener('beagu:participation-authenticated',levelChanged);window.addEventListener('beagu:participation-logged-out',levelChanged);window.addEventListener('beagu:level-state-change',levelChanged);
// Only public fallback data is reused; never cache restricted results or a completed DB search.
function directory(){
 if(!directoryPromise)directoryPromise=(window.BeaguUnifiedDiscovery?window.BeaguUnifiedDiscovery.directory().then(d=>({rows:[...d.directory.values()].map(s=>[s.id,s.name,s.region,s.office,s.establishment])})):read('data/public-compare-school-directory-v1.json?v=20261122-directory1')).then(d=>{
  if(!Array.isArray(d.rows))throw Error('DIRECTORY_UNAVAILABLE');
  return d.rows.filter(x=>Array.isArray(x)&&ID.test(x[0])&&typeof x[1]==='string').sort((a,b)=>a[1].localeCompare(b[1],'ko')||a[0].localeCompare(b[0])).map(row=>({row,needle:compactQuery(row[1]).toLocaleLowerCase('ko')}));
 }).catch(e=>{directoryPromise=null;throw e});
 return directoryPromise;
}
const regionQuery=new URLSearchParams(location.search).get('region');
function find(q,p,size){
 if(regionQuery===q&&/^[가-힣]{2,12}$/.test(q))return directory().then(rows=>{
   const matches=rows.filter(({row})=>row[2]===q||row[3]?.includes(q));
   return {rows:matches.slice(p*size,(p+1)*size).map(({row:[school_id,school_name,sido_standard,support_office,establishment]})=>({school_id,school_name,sido_standard,support_office,establishment})),total:matches.length,fallback:true};
 });
 const key=JSON.stringify([q,p,size]),previous=searchInFlight.get(key);
 // An identical pending public lookup is still the same request after one second.
 if(previous)return previous.promise;
 const promise=findFresh(q,p,size);
 const entry={promise};
 if(searchInFlight.size<16||searchInFlight.has(key)){
  searchInFlight.set(key,entry);
  const clear=()=>{if(searchInFlight.get(key)===entry)searchInFlight.delete(key)};
  promise.then(clear,clear);
 }
 return promise;
}
async function findFresh(q,p,size){
 try{const client=typeof supabaseClient!=='undefined'?supabaseClient:null;if(!client)throw Error('OFFLINE');
 const {data:rows,count,error}=await client.from('schools').select('school_id,school_name,sido,sido_standard,support_office,address,establishment,status',{count:'exact'}).eq('status','운영').ilike('school_name',likePattern(q)).order('school_name',{ascending:true,nullsFirst:false}).order('school_id',{ascending:true}).range(p*size,(p+1)*size-1);
 if(error||!Array.isArray(rows)||!Number.isSafeInteger(count))throw Error('SEARCH_UNAVAILABLE');return {rows,total:count,fallback:false};}
 catch{const source=await directory();const needle=compactQuery(q).toLocaleLowerCase('ko');const all=source.filter(x=>x.needle.includes(needle));return {rows:all.slice(p*size,(p+1)*size).map(({row:[school_id,school_name,sido_standard,support_office,establishment]})=>({school_id,school_name,sido_standard,support_office,establishment})),total:all.length,fallback:true};}
}
function render(list,index,records,failed){
 cards.replaceChildren();activeCards=[];
 for(const school of list){if(!ID.test(String(school.school_id)))continue;
 const row=index.get(String(school.school_id));const {card,open}=BeaguSchoolSearchCard.createCard(school,{level:0,percentile:BeaguSchoolSearchCard.percentiles({publicValues:BeaguPublic.values(row),statuses:row?.statuses||[],recordedYears:['2023','2024','2025'].filter(y=>Array.isArray(records?.[y])&&records[y].includes(String(school.school_id))),publicError:failed,locked:true,viewerTier:0}),sortBy:'school_name',compactFacts:true});
 BeaguSchoolSearchCard.updateRecordedYears(card,['2023','2024','2025'].filter(y=>Array.isArray(records?.[y])&&records[y].includes(String(school.school_id))));
 window.BeaguHonorUI?.historicalCard(card,records||null);
 const old=card.querySelector('.glory-facts');if(old){const host=document.createElement('section');host.className='public-official-basics';old.replaceWith(host);BeaguPublicSchoolBasics2026.render(host,null,false,true);}
 open.addEventListener('click',event=>window.BeaguSearchTelemetry?.selected(String(school.school_id),0,'search',BeaguSchoolSearchCard.activationEvent(open,event)));
 activeCards.push({school,open,card});cards.append(card);}
 links();
 const gen=serial,items=activeCards.slice();
 void Promise.all(Array.from({length:Math.ceil(items.length/20)},(_,i)=>BeaguPublicSchoolBasics2026.load(items.slice(i*20,(i+1)*20).map(x=>String(x.school.school_id))))).then(parts=>Object.assign(Object.create(null),...parts)).then(profiles=>{if(gen===serial)for(const {card,school} of items){const host=card.querySelector('.public-official-basics');if(host&&card.isConnected)BeaguPublicSchoolBasics2026.render(host,profiles[school.school_id]);}}).catch(()=>{if(gen===serial)for(const {card} of items){const host=card.querySelector('.public-official-basics');if(host&&card.isConnected)BeaguPublicSchoolBasics2026.render(host,null,true);}});
 try{Promise.resolve(window.BeaguSchoolLikes?.refreshCards(cards)).catch(()=>{});Promise.resolve(window.BeaguSchoolViewCounts?.refreshCards(cards)).catch(()=>{});Promise.resolve(window.BeaguSchoolGamePoints?.refreshCards(cards)).catch(()=>{});}catch{}
}
// Upgrade only the public survey panel; preserve the already hydrated card and counters.
function updatePublicPanels(index,records,failed){
 for(const {card,school} of activeCards){
  if(!card.isConnected)continue;
  const id=String(school.school_id),row=index.get(id);
  const panel=BeaguSchoolSearchCard.percentiles({publicValues:BeaguPublic.values(row),statuses:row?.statuses||[],recordedYears:['2023','2024','2025'].filter(y=>Array.isArray(records?.[y])&&records[y].includes(String(school.school_id))),publicError:failed,locked:true,viewerTier:0});
  card.querySelector('.percentile-panel')?.replaceWith(panel);
  BeaguSchoolSearchCard.updateRecordedYears(card,['2023','2024','2025'].filter(y=>Array.isArray(records?.[y])&&records[y].includes(id)));
  window.BeaguHonorUI?.historicalCard(card,records||null);
  card.querySelector('.beagu-survey-meta')?.remove();
 }
}
async function search(reset,explicit=false,forcePublic=false,retryPublicHistory=true,fromPager=false){
 if(!allowed()){clearSearch();return;}
 if(reset){PAGE_SIZE=pageSizeForViewport();page=0;keyword=input.value.trim().slice(0,80);}
 const gen=++serial;cards.replaceChildren();activeCards=[];pager.hidden=true;clearFrame();shownTier=forcePublic||regionQuery===keyword?0:tier();
 if(!compactQuery(keyword)){section.hidden=true;return;}
 section.hidden=false;if(shownTier>=1){protectedResults(keyword,explicit);return;}if(retry)retry.hidden=true;section.setAttribute('aria-busy','true');status.textContent='학교를 찾는 중…';
 try{const size=PAGE_SIZE;const result=await find(keyword,page,size);if(gen!==serial)return;const {rows,total,fallback}=result;
 // A restored page can fall outside the current result range (viewport
 // page size changed, schools closed): land on the last page instead of
 // an empty list with a pager claiming a page that does not exist.
 if(total>0&&page>=Math.ceil(total/size)){page=Math.ceil(total/size)-1;return search(false,explicit,forcePublic,retryPublicHistory,fromPager);}
 window.BeaguUnifiedDiscovery?.schoolSearchSettled?.(keyword);
 const pages0=Math.ceil(total/size);
 status.textContent='검색 결과 '+total.toLocaleString('ko-KR')+'개'+(pages0>1?' · '+(page+1)+' / '+pages0+' 페이지':'')+(fallback?' · 공개 학교 목록 기준':'');if(!total){section.removeAttribute('aria-busy');status.textContent='검색 결과가 없습니다. 학교명 일부만 입력하거나 띄어쓰기를 바꿔 다시 검색해 보세요.';return;}
 if(explicit&&total===1&&rows.length===1&&ID.test(String(rows[0].school_id))){window.BeaguPersonalFeedHistory?.recordSchool(String(rows[0].school_id));if(!fallback)window.BeaguSearchTelemetry?.searchConfirmed(String(rows[0].school_id),0,'search');}
 const publicData=data(retryPublicHistory);
 render(rows,new Map(),null,false);
 const pages=Math.ceil(total/size);pager.hidden=pages<=1;prev.disabled=page===0;next.disabled=page+1>=pages;pageText.textContent=(page+1)+' / '+pages+' 페이지';prev.setAttribute('aria-label',page===0?'이전 페이지 없음':'이전 페이지 · '+page+' / '+pages+' 페이지로 이동');next.setAttribute('aria-label',page+1>=pages?'다음 페이지 없음':'다음 페이지 · '+(page+2)+' / '+pages+' 페이지로 이동');if(document.activeElement?.disabled||fromPager)pageText.focus({preventScroll:true});
 // Pager sits below the cards; without this the new page renders above
 // the viewport and the click looks like nothing happened.
 if(fromPager)section.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 section.removeAttribute('aria-busy');
 const [pct,rec]=await publicData;if(gen!==serial)return;updatePublicPanels(pct.status==='fulfilled'?pct.value:new Map(),rec.status==='fulfilled'?rec.value:null,pct.status!=='fulfilled');
 }catch{if(gen===serial){section.removeAttribute('aria-busy');status.textContent='학교 검색에 실패했습니다. 연결을 확인한 뒤 다시 검색해 주세요.';cards.replaceChildren();pager.hidden=true;if(retry)retry.hidden=false;}}
}
form.addEventListener('submit',event=>{event.preventDefault();void search(true,event.isTrusted);});
input.addEventListener('input',clearSearch);
window.addEventListener('beagu:unified-state',()=>{if(!allowed())clearSearch();});
window.addEventListener('beagu:participation-logged-out',()=>{clearSearch();if(allowed()&&input.value.trim())void search(true,false,true,false);});
window.addEventListener('storage',e=>{if(e.key===null||e.key==='beagu-level-session-v1'||e.key==='beagu-member-login-session-v2'){clearSearch();if(allowed()&&input.value.trim())void search(true,false,true,false);}});
window.addEventListener('pagehide',()=>{returnState=keyword?{q:keyword,page,scrollY:window.scrollY}:null;if(keyword)honorReturn?.remember();clearSearch();});
window.addEventListener('pageshow',e=>{if(!e.persisted||!allowed())return;if(returnState?.q){const back=returnState;returnState=null;input.value=keyword=back.q;page=back.page;void search(false).then(()=>honorReturn?.restoreScroll(back));}else if(input.value.trim())void search(true,false,false,false);});
prev.addEventListener('click',()=>{if(page>0){page--;void search(false,false,false,true,true);}});next.addEventListener('click',()=>{if(!next.disabled){page++;void search(false,false,false,true,true);}});retry?.addEventListener('click',()=>{if(keyword||input.value.trim()){if(!keyword)keyword=input.value.trim().slice(0,80);void search(false);}});
honorReturn?.bind(()=>({surface:'home',mode:'school',q:keyword||input.value,page:keyword&&input.value.trim()===keyword?page:0}));
const back=honorReturn?.consume('home');
const initial=(regionQuery||new URLSearchParams(location.search).get('q')||'').trim().slice(0,80);
if(back?.q){input.value=keyword=back.q;page=back.page;window.dispatchEvent(new Event('beagu:unified-search-restored'));void search(false).then(()=>honorReturn.restoreScroll(back));}
else if(initial){input.value=initial;window.dispatchEvent(new Event('beagu:unified-search-restored'));void search(true,false,false,false);}
})();
