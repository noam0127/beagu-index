/* DEV-0694: one real DOM card list, three independently owned data sources.
 * No card cloning, no transfer of session credentials, no new protected API. */
(function(root){
'use strict';
const PROVINCES='서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ');
const normalize=s=>String(s||'').normalize('NFKC').replace(/[\s·・]/g,'').toLocaleLowerCase('ko');
const fullProvinceNames={서울:'서울특별시',부산:'부산광역시',대구:'대구광역시',인천:'인천광역시',광주:'광주광역시',대전:'대전광역시',울산:'울산광역시',세종:'세종특별자치시',경기:'경기도',강원:'강원특별자치도',충북:'충청북도',충남:'충청남도',전북:'전북특별자치도',전남:'전라남도',경북:'경상북도',경남:'경상남도',제주:'제주특별자치도'};
function exactRegion(q){const s=normalize(q);return ['전국','전국평균','대한민국','대한민국평균',...PROVINCES.flatMap(p=>[p,p+'전체',p+'교육청',fullProvinceNames[p],fullProvinceNames[p]+'교육청'])].map(normalize).includes(s);}
function policy(mode,q){const query=!!String(q||'').trim();return {query,schoolFeed:!query&&mode!=='region',region:mode!=='school',schoolSearch:query&&mode!=='region'&&!(mode==='all'&&exactRegion(q))};}
function lane(grid,source){
 const owned=()=>Array.from(grid.querySelectorAll('[data-unified-source]')).filter(c=>c.dataset.unifiedSource===source);
 const priority=(c)=>Number(c.dataset.unifiedPosition);
 const offset=source==='region'?1:0;
 return Object.freeze({
  append(card,target=grid){if(!card||!card.dataset||grid.contains(card)||target!==grid&&!grid.contains(target))return;card.dataset.unifiedSource=source;card.dataset.unifiedPosition=String(owned().length*2+offset);if(target!==grid){target.append(card);return;}const before=Array.from(grid.children).find(c=>priority(c)>priority(card));grid.insertBefore(card,before||null);},
  replaceChildren(){for(const c of owned())c.remove();},
  contains(n){return owned().some(c=>c===n||c.contains(n));},
  querySelectorAll(s){return owned().flatMap(c=>[...(c.matches(s)?[c]:[]),...c.querySelectorAll(s)]);}
 });
}
const prefixes={서울:'서울특별시',부산:'부산광역시',대구:'대구광역시',인천:'인천광역시',광주:'전남광주통합특별시광주',대전:'대전광역시',울산:'울산광역시',경기:'경기도',강원:'강원특별자치도',충북:'충청북도',충남:'충청남도',전북:'전북특별자치도',전남:'전남광주통합특별시',경북:'경상북도',경남:'경상남도',제주:'제주특별자치도',세종:'세종특별자치시'};
// Candidate lookup runs on every keystroke, so the directory is prepared
// once (normalized names, label order, duplicate-name counts) and each
// query only scans those strings into exact/prefix/contains buckets of
// six. The previous form re-normalized every school name per keystroke
// and sorted every match with a normalizing comparator, which froze
// typing on broad terms such as 초등학교. Bucket order
// preserves the old ranking exactly: exact label, then label prefix,
// then label order (stable by directory position on ties).
const preparedDirectories=new WeakMap();
const labelCompare=typeof Intl!=='undefined'&&Intl.Collator?new Intl.Collator('ko').compare:(a,b)=>a.localeCompare(b,'ko');
function preparedDirectory(directory){
 const cached=preparedDirectories.get(directory);
 if(cached&&cached.size===directory.size)return cached;
 const regions=new Map(),schools=[],nameCounts=new Map(),seenSchoolIds=new Set();
 for(const s of directory.values()){
  if(PROVINCES.includes(s.region)){
   regions.set(s.region,{type:'region',scope:'province',region:s.region,label:s.region,value:s.region,needle:s.region+'전체교육청 '+fullProvinceNames[s.region]+'교육청'});
   let o=String(s.office||'');if(['창원교육지원청(마산센터)','창원교육지원청(진해센터)'].includes(o))o='창원교육지원청';
   if(o.endsWith('교육지원청')){const short=o.startsWith(prefixes[s.region])?o.slice(prefixes[s.region].length):o;const label=s.region+' '+short.replace(/교육지원청$/,'');regions.set(s.region+'|'+o,{type:'region',scope:'office',region:s.region,office:o,label,value:label,needle:label+' '+o});}
  }
  if(!seenSchoolIds.has(s.id)){seenSchoolIds.add(s.id);
   schools.push({type:'school',label:s.name,value:s.name,needle:s.name,schoolId:s.id,region:s.region,office:s.office});
   nameCounts.set(s.name,(nameCounts.get(s.name)||0)+1);}
 }
 regions.set('national',{type:'region',scope:'national',label:'대한민국',value:'대한민국',needle:'전국 전국 평균 대한민국 대한민국 평균'});
 const prepare=rows=>rows.map((row,index)=>({row,index,normLabel:normalize(row.label),normNeedle:normalize(row.needle)}))
  .sort((a,b)=>labelCompare(a.row.label,b.row.label)||a.index-b.index);
 const prepared={size:directory.size,regions:prepare([...regions.values()]),schools:prepare(schools),nameCounts};
 preparedDirectories.set(directory,prepared);
 return prepared;
}
function topCandidates(preparedRows,term,decorate){
 const exact=[],prefix=[],contains=[];
 for(const item of preparedRows){
  if(!item.normNeedle.includes(term))continue;
  const bucket=item.normLabel===term?exact:item.normLabel.startsWith(term)?prefix:contains;
  if(bucket.length<6)bucket.push(decorate?decorate(item.row):item.row);
 }
 return [...exact,...prefix,...contains].slice(0,6);
}
function candidatesFromDirectory(directory,q,mode='all'){
 const term=normalize(q);if(!term)return [];
 const prepared=preparedDirectory(directory);
 const regions=mode==='school'?[]:topCandidates(prepared.regions,term);
 const schools=mode==='region'?[]:topCandidates(prepared.schools,term,
  row=>({...row,ambiguous:(prepared.nameCounts.get(row.label)||0)>1}));
 return [...regions,...schools].slice(0,8);
}
// Keep the recommendation ranking within each group. A manual refresh moves
// the previous cards behind new candidates without discarding a small pool.
function preferUnseen(rows,seen){
 if(!seen?.size)return rows;
 const fresh=[],previous=[];
 for(const row of rows)(seen.has(row.id)?previous:fresh).push(row);
 return fresh.concat(previous);
}
if(typeof module==='object'&&module.exports)module.exports={lane,policy,exactRegion,candidatesFromDirectory,preferUnseen};
if(!root?.document)return;
const doc=root.document,html=doc.documentElement,form=doc.querySelector('.beagu-home-school-search'),input=doc.getElementById('homeSchoolSearch'),grid=doc.getElementById('beaguUnifiedCards'),toolbar=doc.getElementById('beaguUnifiedToolbar'),suggest=doc.getElementById('beaguUnifiedSuggestions'),heading=doc.getElementById('beaguUnifiedHeading'),settings=doc.getElementById('beaguUnifiedSettings'),subfilters=doc.getElementById('beaguUnifiedSubfilters'),protectedSlot=doc.getElementById('beaguUnifiedProtected'),regionQuery=doc.querySelector('#beaguRegionPersonalFeed [data-region-query]');
if(!form||!input||!grid||!toolbar||!suggest||!heading||!settings||!subfilters||!protectedSlot||!regionQuery)return;
// Anchor the existing suggestions to the search form, not the feed layout.
form.append(suggest);
input.setAttribute('role','combobox');
input.setAttribute('aria-autocomplete','list');
input.setAttribute('aria-controls',suggest.id);
input.setAttribute('aria-expanded','false');
suggest.setAttribute('role','listbox');
// Clean search mode (YouTube-style): focusing the search box clears the feed
// below so suggestions are never covered by the mode toolbar or cards.
function setSearchFocus(on){html.dataset.beaguSearchFocus=on?'1':'0';for(const id of ['beaguUnifiedToolbar','beaguUnifiedDiscovery']){const el=doc.getElementById(id);if(el)el.style.setProperty('display',on?'none':'',on?'important':'');}if(!on)requestAnimationFrame(()=>root.dispatchEvent(new Event('resize')));}
function exitSearch(){setSearchFocus(false);close();input.blur();if(input.value){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));}close();}
const lanes=Object.fromEntries(['school','region','search'].map(s=>[s,lane(grid,s)]));
let directoryPromise=null,publicDirectory=null,publicSnapshot=null;
function directory(){
 if(!directoryPromise)directoryPromise=root.fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1',{cache:'default',signal:root.AbortSignal?.timeout?.(18000)})
  .then(r=>{if(!r.ok)throw Error('DIRECTORY');return r.json();})
  .then(raw=>{
   publicDirectory=root.BeaguPersonalFeedCore.directoryIndex(raw);preparedDirectory(publicDirectory);
   publicSnapshot=raw;
   return {directory:publicDirectory,asOf:raw.generated_at};
  }).catch(e=>{directoryPromise=null;throw e;});
 return directoryPromise;
}
// The decile calculator must validate the original public rows, not the normalized map.
const refreshStatus=doc.getElementById('beaguUnifiedRefreshStatus');
const tabs=[...toolbar.querySelectorAll('[data-discovery-mode]')];
const refreshers=new Map(),previousCards=new Map();
let refreshRound=0,refreshBusy=false,mode='all',submitted='',lastState='';
// Gate both producers before they compute rankings, hydrate cards or verify a feed session.
const prompt=doc.createElement('section'),promptLive=doc.createElement('div'),promptTitle=doc.createElement('strong'),promptText=doc.createElement('p'),retry=doc.createElement('button');
prompt.id='beaguFeedStart';prompt.hidden=true;
promptLive.className='beagu-feed-start-live';promptLive.setAttribute('role','status');promptLive.setAttribute('aria-live','polite');promptLive.setAttribute('aria-atomic','true');
promptLive.append(promptTitle,promptText);
retry.type='button';retry.textContent='다시 불러오기';retry.addEventListener('click',syncHistory);
prompt.append(promptLive,retry);grid.before(prompt);
let readiness='empty',historyRevision=0;
function showStart(query){
 prompt.hidden=query||readiness==='ready';
 if(prompt.hidden)return;
 retry.hidden=readiness!=='failed';
 promptTitle.textContent=readiness==='failed'?'추천을 불러오지 못했습니다.':readiness==='loading'?'추천을 준비하고 있어요…':'검색을 시작하세요';
 promptText.textContent=readiness==='empty'?'관심 있는 학교와 지역을 찾아보세요.':'';
}
function setReadiness(value){
 readiness=value;html.dataset.feedReadiness=value;
 if(value!=='ready'){previousCards.clear();refreshRound=0;refreshMessage('');}
 paint();
}
function hasAnchor(history,schools){
 if(history.schools.some(item=>schools.has(item.id)))return true;
 if(!history.regions.length)return false;
 const areas=new Set(history.regions.map(item=>item.id)),key=root.BeaguPersonalFeedCore.regionKey;
 for(const s of schools.values())if(areas.has(key(s.region))||areas.has(key(s.region,s.office)))return true;
 return false;
}
async function syncHistory(){
 const revision=++historyRevision,history=h?.read();
 syncSettings();
 if(!history||history.paused||!history.schools.length&&!history.regions.length){setReadiness('empty');return;}
 if(!publicDirectory){
  setReadiness('loading');
  try{await directory();}catch{if(revision===historyRevision)setReadiness('failed');return;}
  if(revision!==historyRevision)return;
 }
 setReadiness(hasAnchor(history,publicDirectory)?'ready':'empty');
}
const refreshSources=()=>mode==='all'?['school','region']:[mode];
const recommendationSeed=seed=>refreshRound?seed+'|refresh:'+refreshRound:seed;
const orderRecommendations=(source,rows)=>preferUnseen(rows,previousCards.get(source));
function syncRefresh(){
 const browsing=!submitted&&!input.value.trim();
 const unavailable=refreshSources().some(source=>!refreshers.has(source));
 for(const b of tabs){
  const active=b.dataset.discoveryMode===mode;
  b.setAttribute('aria-disabled',String(active&&browsing&&(refreshBusy||unavailable)));
  b.setAttribute('aria-busy',String(active&&browsing&&refreshBusy));
  b.title=active&&browsing?'한 번 더 누르면 새로운 '+(mode==='school'?'학교':mode==='region'?'지역':'학교·지역')+'를 추천해요.':b.textContent.trim();
 }
}
function refreshMessage(message,error=false){
 if(!refreshStatus)return;
 refreshStatus.textContent=message;refreshStatus.classList.toggle('has-error',error);
}
async function refreshRecommendations(){
 if(refreshBusy||submitted||input.value.trim()||doc.hidden||readiness!=='ready')return;
 const sources=refreshSources();if(sources.some(source=>!refreshers.has(source)))return;
 // Snapshot both sources before either producer clears its own cards.
 for(const source of sources){const ids=refreshers.get(source).snapshot();if(ids.length)previousCards.set(source,new Set(ids));}
 refreshRound++;refreshBusy=true;syncRefresh();refreshMessage('새로운 추천을 준비하고 있어요.');
 const startedMode=mode,revision=historyRevision;let deadline;
 try{
  const result=await Promise.race([
   Promise.allSettled(sources.map(source=>Promise.resolve().then(()=>refreshers.get(source).refresh()))),
   new Promise(resolve=>{deadline=root.setTimeout(()=>resolve(null),21000);})
  ]);
  if(revision===historyRevision&&mode===startedMode&&!submitted&&!input.value.trim()&&!doc.hidden){
   const complete=result?.every(r=>r.status==='fulfilled'&&r.value===true);
   refreshMessage(complete?'추천을 새로 바꿨어요.':'일부 추천을 불러오지 못했어요. 선택한 메뉴를 다시 눌러 주세요.',!complete);
  }else refreshMessage('');
 }finally{root.clearTimeout(deadline);refreshBusy=false;syncRefresh();}
}
root.BeaguUnifiedDiscovery=Object.freeze({lane:s=>lanes[s],directory,publicSchoolDirectory:()=>directory().then(()=>publicSnapshot),recommendationSeed,orderRecommendations,
 schoolSearchSettled,
 noSchoolMatches(){if(!submitted&&mode!=='region')setReadiness('empty');},
 registerRefresh(source,provider){if(!['school','region'].includes(source)||typeof provider?.snapshot!=='function'||typeof provider?.refresh!=='function')return;refreshers.set(source,provider);syncRefresh();}
});
html.dataset.unifiedReady='1';
// The three feed choices are the only home navigation layer.
subfilters.hidden=true;
function paint(){
 const p=policy(mode,submitted);
 if(!p.query&&readiness!=='ready'){p.schoolFeed=false;p.region=false;}
 const key=JSON.stringify([mode,p,readiness]);
 showStart(p.query);
 html.dataset.unifiedMode=mode;html.dataset.unifiedQuery=p.query?'1':'0';html.dataset.unifiedSchoolFeed=p.schoolFeed?'1':'0';html.dataset.unifiedRegion=p.region?'1':'0';html.dataset.unifiedSchoolSearch=p.schoolSearch?'1':'0';
 heading.textContent=p.query?'검색 결과':'다른 학교 살펴보기';
 syncRefresh();if(p.query||input.value.trim())refreshMessage('');
 for(const b of tabs)b.setAttribute('aria-pressed',String(b.dataset.discoveryMode===mode));
 root.BeaguDetailRails?.sync(toolbar);
 if(key!==lastState){lastState=key;root.dispatchEvent(new CustomEvent('beagu:unified-state',{detail:p}));}
 return p;
}
function queryRegion(q){if(regionQuery.value!==q){regionQuery.value=q;regionQuery.dispatchEvent(new Event('input',{bubbles:true}));}}
let suggestionRevision=0;
function close(){suggestionRevision++;suggest.hidden=true;suggest.replaceChildren();input.setAttribute('aria-expanded','false');}
function preview(button,row){
 const attach=()=>root.BeaguRegionHonor?.mountPreview(button,row,publicDirectory);
 if(root.BeaguRegionHonor){attach();return;}
 // A visitor can type while the later deferred honor script is still loading.
 const pending=doc.createElement('span');pending.className='region-honor-preview';pending.dataset.state='unavailable';
 pending.textContent='미확인';pending.title='공개 참여자료 미확인';
 button.append(pending);
 if(doc.readyState!=='complete')doc.addEventListener('DOMContentLoaded',()=>{
  if(pending.isConnected)attach();
 },{once:true});
}
// Distinct from visits, recommendation seeds and telemetry. Never attach an
// account, visitor ID, result count or school record to a device-local term.
const termsKey='beagu-home-search-terms-v1',termTTL=90*86400000,termLimit=30;
let pendingTerm='';
function safeTerm(q){
 // Don't offer a pasted email, contact number, URL or code-like string.
 return typeof q==='string'&&q.length<=80&&normalize(q)!==''&&
  !/[\x00-\x1f\x7f@:/\\]|(?:\d[\s.-]*){7}|(?=[a-z0-9_-]{8})[a-z0-9_-]*\d|[a-z0-9_-]{16,}/i.test(q.normalize('NFKC'));
}
function readTerms(){
 try{
  const raw=root.localStorage.getItem(termsKey);
  if(!raw)return [];
  let entries;
  try{entries=JSON.parse(raw);}catch{entries=[];}
  const now=Date.now(),seen=new Set(),rows=[];
  for(const item of Array.isArray(entries)?entries.slice(0,termLimit):[]){
   if(!safeTerm(item?.q)||!Number.isSafeInteger(item.at)||item.at<=now-termTTL||item.at>now)continue;
   const key=normalize(item.q);
   if(seen.has(key))continue;
   seen.add(key);rows.push({q:item.q,at:item.at});
  }
  if(!rows.length)root.localStorage.removeItem(termsKey);
  else if(JSON.stringify(rows)!==raw)root.localStorage.setItem(termsKey,JSON.stringify(rows));
  return rows;
 }catch{return [];}
}
function rememberTerm(q){
 if(!safeTerm(q)||h?.read().paused)return;
 const key=normalize(q),rows=readTerms().filter(item=>normalize(item.q)!==key);
 rows.unshift({q,at:Date.now()});
 try{root.localStorage.setItem(termsKey,JSON.stringify(rows.slice(0,termLimit)));}catch{}
}
function schoolSearchSettled(q){
 if(!pendingTerm||pendingTerm!==q||submitted!==q)return;
 pendingTerm='';
 rememberTerm(q);
}
function choose(row){
 if(row.type==='school'&&row.ambiguous&&/^[A-Z0-9]{7}$/.test(row.schoolId)){
  root.BeaguHonorReturn?.remember();
  root.location.assign('school-report.html?school_id='+encodeURIComponent(row.schoolId));
  return;
 }
 input.value=row.value;
 input.dispatchEvent(new Event('input',{bubbles:true}));
 // Focusing after submit used to put desktop back in clean-search mode,
 // hiding the results. Let the normal submit handler be the final transition.
 if(!(root.BeaguMobileLayout?.matches||root.matchMedia?.('(max-width:768px)').matches))input.focus({preventScroll:true});
 form.requestSubmit(form.querySelector('button[type=submit]'));
}
function candidates(){
 close();const q=input.value.trim(),term=normalize(q);
 if(!term||doc.activeElement!==input)return;
 const rows=publicDirectory?candidatesFromDirectory(publicDirectory,q,mode):[];
 const known=new Set();
 if(!h?.read().paused){
  const offered=new Set(rows.map(row=>normalize(row.value)));
  const matches=readTerms().filter(item=>normalize(item.q).includes(term));
  for(const item of matches)known.add(normalize(item.q));
  const recent=matches.filter(item=>!offered.has(normalize(item.q)))
   .slice(0,2).map(item=>({type:'history',value:item.q,label:item.q}));
  rows.unshift(...recent);
  rows.splice(8);
 }
 if(!publicDirectory){
  const revision=suggestionRevision;
  void directory().then(()=>{if(revision===suggestionRevision&&input.value.trim()===q)candidates();}).catch(()=>{});
  if(!rows.length)return;
 }
 for(const row of rows){
  const b=doc.createElement('button');
  b.type='button';b.setAttribute('role','option');b.setAttribute('aria-selected','false');
  b.id='beagu-unified-option-'+suggest.childElementCount;b.dataset.kind=row.type;
  if(row.scope)b.dataset.scope=row.scope;
  const kind=row.type==='history'?'지난 검색어':row.scope==='national'?'전국':row.scope==='province'?'교육청':row.scope==='office'?'교육지원청':'학교';
  const name=doc.createElement('span');name.className='unified-suggestion-name';name.textContent=row.label;
  if(row.ambiguous){const context=doc.createElement('small');context.className='unified-suggestion-context';context.textContent=[row.region,row.office].filter(Boolean).join(' · ')||row.schoolId;name.append(context);}
  const previous=row.type!=='history'&&!row.ambiguous&&known.has(normalize(row.value));
  if(previous){
   const marker=doc.createElement('small');marker.className='unified-suggestion-context';marker.textContent='지난 검색어';name.append(marker);
  }
  const type=doc.createElement('span');type.className='unified-suggestion-type';type.textContent=kind;
  b.setAttribute('aria-label',(previous?'지난 검색어 · ':'')+kind+' · '+row.label+(row.ambiguous?' · '+[row.region,row.office,row.schoolId].filter(Boolean).join(' · '):''));
  b.append(name);
  if(row.type!=='history')preview(b,row);
  b.append(type);
  b.addEventListener('focus',()=>{for(const o of suggest.querySelectorAll('[role="option"]'))o.setAttribute('aria-selected',String(o===b));});
  b.addEventListener('click',()=>choose(row));
  suggest.append(b);
 }
 if(!rows.length){const empty=doc.createElement('div');empty.className='unified-suggestion-empty';empty.setAttribute('role','option');empty.setAttribute('aria-selected','false');empty.setAttribute('aria-disabled','true');empty.textContent='검색 후보가 없습니다. 학교명이나 지역명을 다시 확인해 주세요.';suggest.append(empty);}
 suggest.hidden=false;input.setAttribute('aria-expanded','true');
}
function setMode(next){if(!['all','school','region'].includes(next)||mode===next)return;const before=policy(mode,submitted);mode=next;const after=paint();close();if(submitted&&after.schoolSearch&&!before.schoolSearch)form.requestSubmit();else if(submitted)queryRegion(submitted);}
for(const b of tabs)b.addEventListener('click',()=>{
 if(b.dataset.discoveryMode===mode){void refreshRecommendations();return;}
 setMode(b.dataset.discoveryMode);
});
function submit(q){submitted=String(q||'').trim();queryRegion(submitted);close();return paint();}
form.addEventListener('submit',e=>{
 setSearchFocus(false);
 if(root.BeaguMobileLayout?.matches||root.matchMedia?.('(max-width:768px)').matches)input.blur();
 const p=submit(input.value);
 // Restores and mode switches use requestSubmit() without a submitter.
 // A school search is recorded only when the public or member result arrives,
 // including a confirmed zero. Dedicated region mode filters locally.
 const explicit=e.isTrusted&&e.submitter?.type==='submit';
 pendingTerm=explicit&&p.schoolSearch?submitted:'';
 if(!p.schoolSearch){
  if(explicit)rememberTerm(submitted);
  e.preventDefault();e.stopImmediatePropagation();
 }
},true);
root.addEventListener('beagu:unified-search-restored',()=>{
 if(input.value&&new URLSearchParams(location.search).get('region')===input.value)mode='school';
 pendingTerm='';submit(input.value);
});
input.addEventListener('input',()=>{pendingTerm='';submitted='';queryRegion('');paint();if(!input.value.trim())setSearchFocus(false);else setSearchFocus(true);candidates();});
input.addEventListener('focus',()=>{setSearchFocus(true);candidates();});
form.addEventListener('focusout',e=>{if(!form.contains(e.relatedTarget)&&doc.activeElement!==input)setSearchFocus(false);});
input.addEventListener('keydown',e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Escape'){exitSearch();return;}if(e.key==='ArrowDown'&&!suggest.hidden){e.preventDefault();suggest.querySelector('button')?.focus();}if(e.key==='ArrowUp'&&!suggest.hidden){e.preventDefault();const options=suggest.querySelectorAll('button');options[options.length-1]?.focus();}});
suggest.addEventListener('keydown',e=>{if(!['ArrowDown','ArrowUp','Home','End','Escape'].includes(e.key))return;e.preventDefault();const buttons=[...suggest.querySelectorAll('button')],i=buttons.indexOf(doc.activeElement);if(e.key==='Escape'){exitSearch();}else if(e.key==='ArrowUp'&&i<=0){input.focus();close();}else if(e.key==='Home')buttons[0]?.focus();else if(e.key==='End')buttons[buttons.length-1]?.focus();else buttons[Math.max(0,Math.min(buttons.length-1,i+(e.key==='ArrowDown'?1:-1)))]?.focus();});
doc.addEventListener('pointerdown',e=>{if(!form.contains(e.target))close();});
form.addEventListener('focusout',e=>{if(e.relatedTarget&&!form.contains(e.relatedTarget))close();});
const h=root.BeaguPersonalFeedHistory,pause=settings.querySelector('[data-unified-pause]'),clear=settings.querySelector('[data-unified-clear]');
function syncSettings(){if(h&&pause){const paused=h.read().paused;pause.textContent=paused?'개인화 시작':'개인화 중지';pause.setAttribute('aria-pressed',String(paused));}}
pause?.addEventListener('click',()=>{if(h)h.setPaused(!h.read().paused);});
readTerms(); // Purge expired entries even if the search box is never used.
settings.querySelector('p')?.append(' 지난 검색어는 이 브라우저에 90일간 최대 30건 저장됩니다.');
if(clear)clear.textContent='추천 기록과 지난 검색어 삭제';
clear?.addEventListener('click',()=>{
 if(!root.confirm('이 브라우저의 학교·지역 추천 기록과 지난 검색어를 삭제할까요?'))return;
 pendingTerm='';
 try{root.localStorage.removeItem(termsKey);}catch{}
 h?.clear();
});
root.addEventListener('beagu:personal-feed-history',syncHistory);
root.addEventListener('storage',e=>{if(e.key===null||e.key==='beagu-visitor-v1'||h?.ownsKey(e.key))void syncHistory();});
root.addEventListener('pageshow',e=>{if(e.persisted)void syncHistory();});
doc.addEventListener('visibilitychange',()=>{if(!doc.hidden)void syncHistory();});
// Source modules have captured their controls before DOMContentLoaded.
// The card grid is already shared; relocate only non-data controls for DOM reading order.
doc.addEventListener('DOMContentLoaded',()=>{
 for(const id of ['beaguPersonalFeed','beaguRegionPersonalFeed']){const node=doc.querySelector('#'+id+' '+(id==='beaguPersonalFeed'?'[data-feed-filters]':'[data-region-feed-filters]'));if(node)subfilters.append(node);}
 const frame=doc.getElementById('homeSchoolProtected');if(frame)protectedSlot.append(frame);
 const count=doc.getElementById('homeSchoolResultCount');if(count)protectedSlot.prepend(count);
});
void syncHistory();
// Only coordinate the first mixed paint. Never delay searches, filters, later
// pages or a slow/failed producer beyond the brief initial layout window.
if(root.MutationObserver){
 let timer;
 const finish=()=>{
  observer.disconnect();
  root.clearTimeout(timer);
  root.removeEventListener('beagu:unified-state',finish);
  delete grid.dataset.awaitingPair;
 };
 const observer=new root.MutationObserver(()=>{
  const school=grid.querySelector('[data-unified-source=school]');
  const region=grid.querySelector('[data-unified-source=region]');
  if(school&&region)return finish();
  if((school||region)&&!timer){
   grid.dataset.awaitingPair='1';
   timer=root.setTimeout(finish,120);
  }
 });
 observer.observe(grid,{childList:true});
 root.addEventListener('beagu:unified-state',finish);
}
})(typeof window!=='undefined'?window:null);
