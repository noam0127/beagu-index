/* DEV-0622 candidate. Reuse official public assets and existing verification/guarded recommendation APIs. */
(()=>{'use strict';
const root=window,doc=document,core=root.BeaguPersonalFeedCore,history=root.BeaguPersonalFeedHistory,host=doc.getElementById('beaguPersonalFeed');
if(!core||!history||!host||host.dataset.feedMode!=='school'||doc.documentElement.dataset.homeSearchEmbed==='1')return;
const find=s=>host.querySelector(s),grid=(root.BeaguUnifiedDiscovery?.lane('school')||find('[data-feed-grid]')),status=find('[data-feed-status]'),intro=find('[data-feed-intro]'),more=find('[data-feed-more]'),sentinel=find('[data-feed-sentinel]'),filters=find('[data-feed-filters]'),pause=find('[data-feed-pause]'),clear=find('[data-feed-clear]');
if(!grid||!status||!intro||!more||!filters||!sentinel||!pause||!clear)return;
const PAGE=12;
const finite=(n,max=100)=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=max;
const node=(tag,cls,value)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
const fmt=(n,max=100000)=>finite(n,max)?n.toLocaleString('ko-KR',{maximumFractionDigits:1}):'자료 없음';
const visible=()=>!doc.hidden&&doc.documentElement.dataset.unifiedSchoolFeed!=='0';
const token=()=>{try{const t=localStorage.getItem('beagu-level-session-v1');return /^[a-f0-9]{64}$/.test(t||'')?t:'';}catch{return '';}};
let serial=0,rows=[],filtered=[],cursor=0,filter='all',level=0,activeToken='',observedToken='',busy=false,assetPromise=null,controller=null,seen=new Set(),currentInput=null,io=null,observeFrame=null,lastBadge=null;
let paintSerial=0,batchController=null,batchTail=Promise.resolve(),queued=0,activeEdition=null,publicHistoryRead=null,publicHistory=null,protectedNotice='';
const json=async url=>{const r=await fetch(url,{cache:'default'});if(!r.ok)throw Error('DATA');return r.json();};
function assets(){if(!assetPromise)assetPromise=Promise.all([(root.BeaguUnifiedDiscovery?root.BeaguUnifiedDiscovery.directory().then(x=>x.directory):json('data/public-compare-school-directory-v1.json?v=20261122-directory1').then(core.directoryIndex)),root.BeaguPublicSchoolBasics2026.index().catch(()=>new Map()),json('data/public-lv0-percentiles-v1.2.json?v=20261120-all-regions1').then(d=>root.BeaguPublic.buildIndex(d)).catch(()=>new Map())]).catch(e=>{assetPromise=null;throw e;});return assetPromise;}
function selectedRows(){return filter==='all'?rows:rows.filter(r=>filter==='explore'?r.reason==='다른 학교·지역도 둘러보기'||r.score===0:filter==='region'?r.reason==='관심 지역의 학교':filter==='size'?(r.reason.includes('규모')||r.reason.includes('교원 구성')):filter==='culture'?r.reason.includes('배구지수')||r.reason.includes('응답 유형')||r.reason.includes('현재 지수')||r.reason.includes('응답 경향'):r.reason.includes('이름'));}
function setFilters(){const list=[['all','전체'],['region','관심 지역'],['size','규모'],['name','이름'],...(level>=1?[['culture','교직문화']]:[]),['explore','새로운 발견']];if(!list.some(x=>x[0]===filter))filter='all';filters.replaceChildren();for(const [key,label] of list){const b=node('button','',label);b.type='button';b.setAttribute('aria-pressed',String(filter===key));b.addEventListener('click',()=>{filter=key;setFilters();resetCards();});filters.append(b);}}
function stopObserving(){io?.unobserve(sentinel);if(observeFrame!==null){root.cancelAnimationFrame(observeFrame);observeFrame=null;}}
function armObserver(){stopObserving();if(!io||more.hidden||busy||queued>=2||!currentInput||!visible())return;const seq=serial;observeFrame=root.requestAnimationFrame(()=>{observeFrame=null;if(seq===serial&&!more.hidden&&visible())io.observe(sentinel);});}
function stopBatches(){paintSerial++;batchController?.abort();batchController=null;batchTail=Promise.resolve();queued=0;more.disabled=false;}
function clearProtected(){serial++;controller?.abort();controller=null;stopObserving();stopBatches();activeToken='';activeEdition=null;protectedNotice='';level=0;rows=[];filtered=[];cursor=0;seen.clear();grid.replaceChildren();filters.replaceChildren();more.hidden=true;busy=false;currentInput=null;}
// Use the same public/verified school card factory as the ordinary home search.
function card(row){
 const canonical=root.BeaguSchoolSearchCard,profile=currentInput.basics.get(row.id);
 const school={school_id:row.id,school_name:row.name,sido:row.region,sido_standard:row.region,support_office:row.office,establishment:row.establishment};
 // Public 2023–25 display remains unchanged at Lv.0. Recommendation gating
 // is independent of the card's existing publication policy.
 const panel=percentilePanel(row,level,null,level===0?'locked':'loading');
 const {card,open}=canonical.createCard(school,{level,percentile:panel,sortBy:'school_name',directDetail:true});
 card.dataset.feedCard='school';card.classList.add('personal-feed-card');
 const reason=node('p','personal-reason',row.reason);panel.before(reason);
 const old=card.querySelector('.glory-facts');
 if(old){const host=node('section','public-official-basics');old.replaceWith(host);root.BeaguPublicSchoolBasics2026.render(host,profile||null,false,false,row.id);
  // For verified cards restore the existing context slots, without supplying
  // any unverified housing, promotion or participation values.
  if(level>=1){const facts=host.querySelector('.glory-facts');canonical.prependSchoolContext(facts,{},level);
   // A feed has no authorized housing/designation payload. Do not mislabel unrequested data as missing.
   if(level===2){const value=facts.querySelector('[data-fact-key="housing_price_won"] .glory-fact-value');if(value)value.textContent='상세에서 확인';}
  }
 }
 // The existing card owns keyboard activation and whole-card clicks.
 open.addEventListener('click',e=>{const activation=canonical.activationEvent(open,e);if(!activation?.isTrusted)return;
  if(root.BeaguSearchTelemetry)root.BeaguSearchTelemetry.selected(row.id,0,'search',activation);else history.recordSchool(row.id);
 });
 // Actual protected numbers and types are populated only by the signed
 // batch readers below. Before then the canonical loading slots remain.
 if(publicHistory)paintHistory(card,row.id);
 return card;
}
function yearsFor(id){return ['2023','2024','2025'].filter(y=>publicHistory?.[y] instanceof Set&&publicHistory[y].has(id));}
function percentilePanel(row,lv,value,status){
 const entry=currentInput.historyIndex.get(row.id);
 return root.BeaguSchoolSearchCard.percentiles({publicValues:root.BeaguPublic.values(entry),statuses:entry?.statuses||[],recordedYears:yearsFor(row.id),value2026:value,locked:lv===0,viewerTier:lv,status2026:status});
}
function paintHistory(card,id){
 root.BeaguSchoolSearchCard.updateRecordedYears?.(card,yearsFor(id));
 root.BeaguHonorUI?.historicalCard(card);
}
function loadPublicHistory(cards,still){
 if(publicHistory){if(still())for(const x of cards)paintHistory(x.card,x.id);return;}
 if(!root.BeaguHonorUI?.readPublicHistory)return;
 if(!publicHistoryRead)publicHistoryRead=Promise.resolve().then(()=>root.BeaguHonorUI.readPublicHistory(false)).then(data=>{
  const out={};for(const y of ['2023','2024','2025'])out[y]=new Set(Array.isArray(data?.schoolIdsByYear?.[y])?data.schoolIdsByYear[y]:[]);
  publicHistory=out;
 }).catch(()=>{}).finally(()=>{if(!publicHistory)publicHistoryRead=null;});
 void publicHistoryRead.then(()=>{if(still()&&publicHistory)for(const x of cards)if(grid.contains(x.card))paintHistory(x.card,x.id);});
}
function publicCardBatch(cards,still){
 // Adapt the existing card readers to the newly appended cards only. The
 // real card elements stay in the grid; no clone, extra wrapper or refetch
 // of previously rendered pages is required.
 const scope={querySelectorAll:s=>cards.flatMap(x=>Array.from(x.card.querySelectorAll(s))),contains:n=>cards.some(x=>x.card.contains(n)&&grid.contains(x.card))};
 loadPublicHistory(cards,still);
 for(const reader of [root.BeaguSchoolLikes,root.BeaguSchoolViewCounts,root.BeaguSchoolGamePoints]){
  if(reader?.refreshCards)void Promise.resolve().then(()=>{if(still())return reader.refreshCards(scope);}).catch(()=>{});
 }
}
function statusText(){
 const normal=filtered.length===0?'해당 추천이 아직 없습니다.':cursor>=filtered.length?'확인된 추천을 모두 둘러봤어요.':'';
 status.textContent=[protectedNotice,normal].filter(Boolean).join(' · ');
}
function publicFallback(message){
 if(!currentInput)return;
 const input=currentInput,h=history.read();clearProtected();observedToken=token();currentInput=input;
 protectedNotice=message;rows=core.rankSchools({...input,history:h,level:0,seed:history.seed()});
 setFilters();resetCards();
}
async function postBatch(endpoint,body,t,signal){
 try{
  const r=await fetch(SUPABASE_URL+'/functions/v1/'+endpoint,{method:'POST',cache:'no-store',signal,headers:{'Content-Type':'application/json','X-Beagu-Session':t},body:JSON.stringify(body)});
  if(r.status===401||r.status===403)return {denied:true};
  if(!r.ok)return {failed:true};
  const data=await r.json();
  return {data};
 }catch{return {failed:true};}
}
function paintMbti(x,value,error){
 const slot=x.card.querySelector('.glory-mbti-slot');
 if(!slot)return;
 if(error||!root.BeaguMBTIChipCandidate){const v=x.card.querySelector('.beagu-mbti-text');if(v)v.textContent='불러오기 실패';return;}
 const badge=node('div','beagu-mbti-badge');slot.replaceChildren(badge);
 root.BeaguMBTIChipCandidate.mount(badge,{level:2,result:value||null});
}
async function hydrate(cards,ctx){
 const {lv,t,signal,still}=ctx;if(!still()||lv===0)return;
 const ids=cards.map(x=>x.id);
 // Existing readers only. These two requests are sequential, bounded by
 // the new-card batch size; the final verification guards the paint.
 const p=await postBatch('beagu-level-api',{action:'percentiles',schoolIds:ids,viewLevel:lv},t,signal);
 if(!still())return;
 if(p.denied){publicFallback('인증 자료를 다시 확인해 주세요.');return;}
 let mbti=null,mbtiError=false;
 if(lv===2){
  const m=await postBatch('beagu-school-culture-v1',{action:'batch',schoolIds:ids},t,signal);
  if(!still())return;
  if(m.denied){publicFallback('인증 자료를 다시 확인해 주세요.');return;}
  if(!m.failed&&root.BeaguRegisteredMBTI?.parse)mbti=root.BeaguRegisteredMBTI.parse(m.data,ids);
  if(!mbti?.edition||mbti.level!==2){
   if(activeEdition){publicFallback('학교문화 자료판이 변경되었거나 확인되지 않습니다. 다시 접속해 주세요.');return;}
   mbti=null;mbtiError=true;
  }else if(activeEdition&&activeEdition!==mbti.edition){publicFallback('학교문화 자료판이 변경되었습니다. 다시 접속해 주세요.');return;}
 }
 const fresh=await verified(t,signal);if(!still())return;
 if(fresh!==lv){publicFallback('인증 자료를 다시 확인해 주세요.');return;}
 if(mbti)activeEdition=mbti.edition;
 const values=p.data?.values,validMap=values&&typeof values==='object'&&!Array.isArray(values);
 for(const x of cards){
  if(!still()||!grid.contains(x.card))continue;
  const v=validMap&&Object.hasOwn(values,x.id)&&finite(values[x.id])?values[x.id]:null;
  const panel=percentilePanel(x.row,lv,v,p.failed||!validMap?'error':v===null?'unpublished':'published');
  x.card.querySelector('.percentile-panel')?.replaceWith(panel);
  paintHistory(x.card,x.id);
  if(lv===2)paintMbti(x,mbti?.values[x.id],mbtiError);
 }
}
function enqueue(cards){
 if(!cards.length)return;
 const seq=serial,paint=paintSerial,lv=level,t=activeToken,signal=batchController.signal;
 const still=()=>seq===serial&&paint===paintSerial&&!signal.aborted&&visible()&&level===lv&&(lv===0||t===activeToken&&t===token());
 publicCardBatch(cards,still);
 if(!lv)return;
 queued++;more.disabled=queued>=2;
 const task=batchTail.catch(()=>{}).then(async()=>{if(!still())return;
  // Limit a stalled fetch without canceling the next page or other readers.
  const ctl=new AbortController(),stop=()=>ctl.abort(),deadline=setTimeout(stop,18000);
  signal.addEventListener?.('abort',stop,{once:true});if(signal.aborted)stop();
  try{await hydrate(cards,{lv,t,signal:ctl.signal,still});}finally{clearTimeout(deadline);signal.removeEventListener?.('abort',stop);}
 }).catch(()=>{if(still())for(const x of cards){const panel=percentilePanel(x.row,lv,null,'error');x.card.querySelector('.percentile-panel')?.replaceWith(panel);if(lv===2)paintMbti(x,null,true);}});
 batchTail=task.finally(()=>{if(still()){queued=Math.max(0,queued-1);more.disabled=queued>=2;armObserver();}});
}
function append(){if(busy||queued>=2||!visible()||!currentInput||!batchController)return;if(level>0&&(!activeToken||activeToken!==token())){void refresh();return;}
 let count=0;const cards=[];while(cursor<filtered.length&&count<PAGE){const r=filtered[cursor++];if(seen.has(r.id))continue;seen.add(r.id);const el=card(r);grid.append(el);cards.push({id:r.id,row:r,card:el});count++;}
 more.textContent='더 많은 곳 둘러보기';more.hidden=cursor>=filtered.length;statusText();enqueue(cards);armObserver();}
function resetCards(){stopBatches();batchController=new AbortController();filtered=selectedRows();cursor=0;seen.clear();grid.replaceChildren();append();}
function checkedSession(){return typeof root.BeaguVerifyLevelSession==='function';}
async function verified(t,signal){if(!t||!checkedSession())return 0;try{const r=await root.BeaguVerifyLevelSession(t);if(!r.ok||signal.aborted||t!==token())return 0;const v=await r.json();return v.level===2&&v.provisional!==true?2:v.level===1||v.level===2?1:0;}catch{return 0;}}
async function protectedMatches(h,directory,basics,historyIndex,t,signal){
 const matches=new Map();let edition=null;
 if(h.paused||!t||typeof SUPABASE_URL!=='string')return {matches,edition};
 const ids=h.schools.filter(x=>directory.has(x.id)).slice(0,2).map(x=>x.id);
 for(const id of ids)for(const [action,kind] of [['similar-current','current'],['similar','mbti']]){
  if(signal.aborted||t!==token())return null;
  const result=await postBatch('beagu-school-culture-v1',{action,schoolId:id},t,signal);
  if(result.denied)return null;
  if(signal.aborted||t!==token())return null;
  const d=result.data;
  if(result.failed||d?.status!=='ready'||d.level!==2||d.schoolId!==id||!Array.isArray(d.matches))continue;
  if(kind==='current'&&(d.year!==2026||!finite(d.target)))continue;
  if(kind==='mbti'){
   if(!/^[EI][SN][TF][JP]$/.test(d.type||'')||!/^2026:[1-9]\d*:[1-9]\d*$/.test(d.edition||''))continue;
   if(edition&&edition!==d.edition)return null;edition=d.edition;
  }
  const matchedHere=new Set();for(const m of d.matches.slice(0,5)){if(matchedHere.has(m?.schoolId)||m?.schoolId===id||!directory.has(m?.schoolId)||(kind==='current'?!finite(m.value):m.type!==d.type))continue;matchedHere.add(m.schoolId);const v=matches.get(m.schoolId)||[];v.push(kind);matches.set(m.schoolId,v);}
 }
 // One bounded shortlist, seeded by already authorized matches and nationwide public ranking.
 const anchor=ids[0];
 if(anchor&&!signal.aborted&&t===token()){
  const candidates=[...new Set([...matches.keys(),...core.rankSchools({directory,basics,historyIndex,history:h,level:1,seed:history.seed()}).filter(r=>r.score>0).map(r=>r.id)])].filter(id=>directory.has(id)&&!h.schools.some(x=>x.id===id)).slice(0,19);
  if(candidates.length){
   const p=await postBatch('beagu-level-api',{action:'similar-pattern',schoolId:anchor,candidateIds:candidates},t,signal);
   if(p.denied||signal.aborted||t!==token())return null;
   const d=p.data;
   if(!p.failed&&d?.status==='ready'&&d.level===2&&d.year===2026&&d.schoolId===anchor&&d.scope==='bounded_shortlist'&&Array.isArray(d.matches)&&d.matches.length<=5){
    for(const m of d.matches){if(!candidates.includes(m?.schoolId)||Object.keys(m).length!==1)continue;const v=matches.get(m.schoolId)||[];if(!v.includes('pattern'))v.push('pattern');matches.set(m.schoolId,v);}
   }
  }
 }
 return {matches,edition};
}
// One existing public totals RPC, at most 40 IDs, no nationwide per-school calls.
async function readRecommendationGamePoints(h,directory,basics,historyIndex,lv,t,signal){
 if(h.paused||!h.schools.length||![1,2].includes(lv)||!t||t!==token()||signal.aborted||typeof root.BeaguSchoolGamePoints?.readTotals!=='function')return new Map();
 const ranked=core.rankSchools({directory,basics,historyIndex,history:h,level:lv,seed:history.seed()});
 const ids=core.gamePointShortlist({directory,history:h,ranked,level:lv});
 if(ids.length<2)return new Map();
 let timer;const empty=()=>new Map();
 try{
  const raw=await Promise.race([Promise.resolve().then(()=>root.BeaguSchoolGamePoints.readTotals(ids)),new Promise(resolve=>{timer=setTimeout(()=>resolve(empty()),1800);})]);
  if(signal.aborted||t!==token()||history.read().paused||!(raw instanceof Map))return empty();
  return new Map(ids.filter(id=>Number.isSafeInteger(raw.get(id))&&raw.get(id)>=0).map(id=>[id,raw.get(id)]));
 }catch{return empty();}finally{if(timer!==undefined)clearTimeout(timer);}
}
// Use exactly the official badge projection and existing game-rank loader.
async function readRecommendationHonors(h,directory,lv,t,signal){
 const empty=()=>({participation:new Map(),gameHonors:null});
 if(h.paused||!h.schools.some(x=>directory.has(x.id))||signal.aborted)return empty();
 const deadline=async(task,fallback)=>{let timer;try{return await Promise.race([Promise.resolve().then(task),new Promise(resolve=>{timer=setTimeout(()=>resolve(fallback),1800);})]);}catch{return fallback;}finally{if(timer!==undefined)clearTimeout(timer);}};
 const still=()=>!signal.aborted&&t===token()&&!history.read().paused;
 const honor=root.BeaguHonorUI,gameLoader=root.BeaguGameRankUI?.loader;
 const [participation,gameHonors]=await Promise.all([
  typeof honor?.readPublicHistory==='function'&&typeof honor.publicParticipation==='function'?deadline(async()=>{
   await honor.readPublicHistory(false);
   if(!still())return new Map();
   const out=new Map();
   for(const id of directory.keys()){const p=honor.publicParticipation(id);if(p)out.set(id,{years:[...p.years],count:p.count,complete:p.complete});}
   return out;
  },new Map()):Promise.resolve(new Map()),
  [1,2].includes(lv)&&t&&typeof gameLoader?.load==='function'&&typeof root.BeaguHonorCore?.gameIndex==='function'?deadline(async()=>{
   const snapshot=await gameLoader.load();
   if(!still())return null;
   return root.BeaguHonorCore.gameIndex(snapshot);
  },null):Promise.resolve(null)
 ]);
 return still()?{participation,gameHonors}:empty();
}
async function refresh(){clearProtected();const seq=serial;host.hidden=!visible();if(host.hidden)return;const ctl=new AbortController();controller=ctl;busy=true;status.textContent='추천을 준비하고 있어요…';const deadline=setTimeout(()=>{if(seq===serial&&busy){ctl.abort();busy=false;status.textContent='추천 조회 시간이 길어졌어요. 다시 시도해 주세요.';more.hidden=false;more.textContent='다시 불러오기';}},20000);
 try{
  const h=history.read(),t=token();observedToken=t;const [directory,basics,historyIndex]=await assets();if(seq!==serial||ctl.signal.aborted||!visible())return;
  let lv=await verified(t,ctl.signal);if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
  let [protectedRows,gamePoints,honors]=await Promise.all([lv===2?protectedMatches(h,directory,basics,historyIndex,t,ctl.signal):Promise.resolve({matches:new Map(),edition:null}),readRecommendationGamePoints(h,directory,basics,historyIndex,lv,t,ctl.signal),readRecommendationHonors(h,directory,lv,t,ctl.signal)]);if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
  // A denied or mixed-edition read invalidates all protected results.
  if(protectedRows===null){lv=0;gamePoints=new Map();honors.gameHonors=null;protectedRows={matches:new Map(),edition:null};protectedNotice='인증 자료를 다시 확인해 주세요.';}
  else if((lv===2&&protectedRows.matches.size)||gamePoints.size||honors.gameHonors instanceof Map){lv=await verified(t,ctl.signal);if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;if(lv!==2)protectedRows={matches:new Map(),edition:null};if(lv<1){gamePoints=new Map();honors.gameHonors=null;}}
  level=lv;activeToken=lv?t:'';activeEdition=lv===2?protectedRows.edition:null;currentInput={directory,basics,historyIndex};const args={directory,basics,historyIndex,history:h,level,seed:history.seed(),protectedMatches:protectedRows.matches,gamePoints,...honors};
  rows=core.rankSchools(args);
  intro.textContent=h.paused?'개인화를 중지했어요. 전국의 새로운 곳을 둘러보세요.':h.schools.length||h.regions.length?'최근에 둘러본 곳과 닮은 곳을 추천해요.':'학교나 지역을 둘러보면 추천이 더 가까워져요.';
  pause.textContent=h.paused?'개인화 시작':'개인화 중지';setFilters();busy=false;resetCards();
 }catch(e){if(seq===serial&&!ctl.signal.aborted){busy=false;status.textContent='추천을 불러오지 못했습니다.';more.hidden=false;more.textContent='다시 불러오기';}}finally{clearTimeout(deadline);}
}
more.addEventListener('click',()=>currentInput?append():void refresh());
pause.addEventListener('click',()=>history.setPaused(!history.read().paused));
clear.addEventListener('click',()=>{if(root.confirm('이 브라우저의 학교·지역 추천 기록을 삭제할까요?'))history.clear();});
if(typeof IntersectionObserver==='function')io=new IntersectionObserver(entries=>{if(entries.some(e=>e.target===sentinel&&e.isIntersecting)&&!more.hidden&&currentInput)append();},{rootMargin:'240px'});
let scheduled=false;function queue(){if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;void refresh();});}
const enabled=()=>doc.documentElement.dataset.unifiedSchoolFeed!=='0';let wasVisible=enabled();root.addEventListener('beagu:unified-state',()=>{const next=enabled();if(next!==wasVisible){wasVisible=next;if(!next){clearProtected();host.hidden=true;}else queue();}});
root.addEventListener('beagu:personal-feed-history',queue);
root.addEventListener('storage',e=>{if(e.key===null||e.key==='beagu-visitor-v1'||e.key==='beagu-level-session-v1'||history.ownsKey(e.key)){clearProtected();queue();}});
for(const e of ['beagu:participation-logged-out','beagu:level-state-change','beagu:participation-authenticated'])root.addEventListener(e,()=>{clearProtected();queue();});
root.addEventListener('beagu:level-state-updated',e=>{const t=token(),badge=JSON.stringify([t,e.detail?.status,e.detail?.level,e.detail?.provisional===true]);if(badge===lastBadge&&t===observedToken)return;lastBadge=badge;const raw=Number(e.detail?.level),lv=raw===2&&e.detail?.provisional!==true?2:raw===1||raw===2?1:0;if(t!==observedToken||lv!==level){clearProtected();queue();}});
root.addEventListener('pagehide',clearProtected);root.addEventListener('pageshow',e=>{if(e.persisted)queue();});doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clearProtected();else queue();});
void refresh();
})();
