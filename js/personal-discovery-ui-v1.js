/* DEV-0622 candidate. Reuse official public assets and existing verification/guarded recommendation APIs. */
(()=>{'use strict';
const root=window,doc=document,core=root.BeaguPersonalFeedCore,history=root.BeaguPersonalFeedHistory,host=doc.getElementById('beaguPersonalFeed');
if(!core||!history||!host||host.dataset.feedMode!=='school'||doc.documentElement.dataset.homeSearchEmbed==='1')return;
const find=s=>host.querySelector(s),grid=(root.BeaguUnifiedDiscovery?.lane('school')||find('[data-feed-grid]')),status=find('[data-feed-status]'),intro=find('[data-feed-intro]'),more=find('[data-feed-more]'),sentinel=find('[data-feed-sentinel]'),filters=find('[data-feed-filters]'),pause=find('[data-feed-pause]'),clear=find('[data-feed-clear]');
if(!grid||!status||!intro||!more||!filters||!sentinel||!pause||!clear)return;
const PAGE=12;
const discovery=root.BeaguUnifiedDiscovery;
const recommendationSeed=()=>discovery?.recommendationSeed?.(history.seed())||history.seed();
// Within a relevance tie, use the verified counts already read for those
// cards. Keep exploration and unseen-first order, without a directory scan.
function recommendationOrder(rows){
 const count=root.BeaguSchoolLikes?.count;
 if(!count)return discovery?.orderRecommendations?.('school',rows)||rows;
 const groups=new Map(),out=rows.slice();
 rows.forEach((row,i)=>{
  const likes=count(row.id);if(!Number.isSafeInteger(likes)||!(row.score>0))return;
  if(!groups.has(row.score))groups.set(row.score,[]);
  groups.get(row.score).push({row,i,likes});
 });
 for(const group of groups.values()){
  const ranked=group.slice().sort((a,b)=>b.likes-a.likes);
  group.forEach(({i},j)=>out[i]=ranked[j].row);
 }
 return discovery?.orderRecommendations?.('school',out)||out;
}
// Server national like ranking for the desktop '좋아요 많은 학교' shelf.
 // Public aggregate (like_count is tier 0), so no session is sent. Bounded by
 // a short timeout and a 5-minute cache; any failure resolves null so the
 // planner may fall back to already-confirmed card counts and the feed is
 // never blocked by this shelf. No view-count ranking is fetched: the views
 // topic was removed in v2.00.38 (see beagu-home-topic-rows-v1.js).
function fetchLikeRanking(){
 if(likeRankingCache&&Date.now()-likeRankingAt<300000)return Promise.resolve(likeRankingCache);
 if(likeRankingFlight)return likeRankingFlight;
 const search=root.BeaguSchoolLikes?.search;
 if(typeof search!=='function')return Promise.resolve(null);
 likeRankingFlight=(async()=>{try{
  const response=await Promise.race([
   Promise.resolve(search({scope:'national',sort:'like_count',direction:'desc',page:0,summary:false})),
   new Promise((_,reject)=>setTimeout(()=>reject(Error('LIKE_RANK_TIMEOUT')),2500))]);
  if(!response||response.scope!=='national'||response.sort!=='like_count'||response.direction!=='desc'||response.page!==0||!Array.isArray(response.schools)||response.schools.length>20)throw Error('INVALID_LIKE_RANK');
  const ranking=response.schools.map(x=>({id:x?.id,likes:x?.value}));
  if(ranking.some(x=>typeof x.id!=='string'||!/^[A-Z0-9]{7}$/.test(x.id)||!Number.isSafeInteger(x.likes)||x.likes<0))throw Error('INVALID_LIKE_RANK');
  likeRankingCache=ranking;likeRankingAt=Date.now();
  return ranking;
 }catch{return null;}finally{likeRankingFlight=null;}})();
 return likeRankingFlight;
}
const finite=(n,max=100)=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=max;
const node=(tag,cls,value)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
const fmt=(n,max=100000)=>finite(n,max)?n.toLocaleString('ko-KR',{maximumFractionDigits:1}):'자료 없음';
const visible=()=>!doc.hidden&&doc.documentElement.dataset.unifiedSchoolFeed!=='0';
// v2.02.30b: 좁은 화면에서는 게임 기록 스냅숏을 기다리지 않고 참여 훈장만으로 첫 카드를 그린다.
const narrowLayout=()=>{try{const m=root.BeaguMobileLayout||(typeof root.matchMedia==='function'?root.matchMedia('(max-width:768px)'):null);return m?.matches===true;}catch{return false;}};
// v2.02.33d(#129): 승급한 회원은 세션이 beagu-member-login-session-v2 에 있다 — 두 저장 키를 모두 읽는다.
const MEMBER_SESSION_KEY='beagu-member-login-session-v2';
const token=()=>{try{const t=localStorage.getItem('beagu-level-session-v1')||localStorage.getItem(MEMBER_SESSION_KEY)||'';return /^[a-f0-9]{64}$/.test(t)?t:'';}catch{return '';}};
let serial=0,rows=[],filtered=[],cursor=0,filter='all',level=0,activeToken='',observedToken='',busy=false,assetPromise=null,controller=null,seen=new Set(),currentInput=null,io=null,observeFrame=null,lastBadge=null;
let paintSerial=0,batchController=null,batchTail=Promise.resolve(),queued=0,activeEdition=null,publicHistoryRead=null,publicHistory=null,protectedNotice='';
let likeRankingCache=null,likeRankingAt=0,likeRankingFlight=null;
const json=async url=>{const r=await fetch(url,{cache:'default'});if(!r.ok)throw Error('DATA');return r.json();};
function assets(){if(!assetPromise)assetPromise=Promise.all([(root.BeaguUnifiedDiscovery?root.BeaguUnifiedDiscovery.directory().then(x=>x.directory):json('data/public-compare-school-directory-v1.json?v=20261122-directory1').then(core.directoryIndex)),root.BeaguPublicSchoolBasics2026.index().catch(()=>new Map()),json('data/public-lv0-percentiles-v1.2.json?v=20261120-all-regions1').then(d=>root.BeaguPublic.buildIndex(d)).catch(()=>new Map())]).catch(e=>{assetPromise=null;throw e;});return assetPromise;}
function selectedRows(){return filter==='all'?rows:rows.filter(r=>filter==='explore'?r.reason==='다른 학교·지역도 둘러보기'||r.score===0:filter==='region'?r.reason==='관심 지역의 학교':filter==='size'?r.reason.includes('규모'):filter==='culture'?r.reason.includes('배구지수')||r.reason.includes('응답 유형')||r.reason.includes('현재 지수')||r.reason.includes('응답 경향'):r.reason.includes('이름'));}
function syncFeedRail(){if(filters.dataset.detailRail==='feed'){root.BeaguDetailRails?.mount(filters);root.BeaguDetailRails?.sync(filters);}}
function setFilters(){
 const home=filters.dataset.detailRail==='feed'||filters.dataset.homeFilterRail==='topics';
 if(home){filter='all';filters.hidden=true;filters.replaceChildren();return;}
 // Home combines both discovery entries without dropping personalized candidates.
 const list=[['all',home?'새로운 발견':'전체'],['region','관심 지역'],['size','규모'],...(host.dataset.feedHideName==='true'?[]:[['name','이름']]),...(level>=1?[['culture','교직문화']]:[]),...(home?[]:[['explore','새로운 발견']])];
 if(!list.some(x=>x[0]===filter))filter='all';
 // Keep the focused button on selection; rebuild only when level changes the available filters.
 const current=[...filters.children];
 if(current.length!==list.length||list.some(([key,label],i)=>current[i]?.dataset.feedFilter!==key||current[i]?.textContent!==label)){
  filters.replaceChildren();
  for(const [key,label] of list){
   const b=node('button','',label);b.type='button';b.dataset.feedFilter=key;
   b.addEventListener('click',()=>{if(filter===key)return;filter=key;setFilters();resetCards();});filters.append(b);
  }
 }
 for(const b of filters.children)b.setAttribute('aria-pressed',String(filter===b.dataset.feedFilter));
 syncFeedRail();
}
function stopObserving(){io?.unobserve(sentinel);if(observeFrame!==null){root.cancelAnimationFrame(observeFrame);observeFrame=null;}}
function armObserver(){stopObserving();if(!io||more.hidden||busy||queued>=2||!currentInput||!visible())return;const seq=serial;observeFrame=root.requestAnimationFrame(()=>{observeFrame=null;if(seq===serial&&!more.hidden&&visible())io.observe(sentinel);});}
function stopBatches(){paintSerial++;batchController?.abort();batchController=null;batchTail=Promise.resolve();queued=0;more.disabled=false;}
function clearProtected(){serial++;controller?.abort();controller=null;stopObserving();stopBatches();activeToken='';activeEdition=null;protectedNotice='';level=0;rows=[];filtered=[];cursor=0;seen.clear();grid.replaceChildren();root.BeaguHomeTopicRows?.invalidate('school');filters.replaceChildren();syncFeedRail();more.hidden=true;busy=false;currentInput=null;}
// Use the same public/verified school card factory as the ordinary home search.
// v2.02.08: a school card mixed into a topic row for 승진가산점 shows a small
// designation tag beside its affiliation line (fact only, no score or ranking).
const PROMOTION_LABELS={도서:'도서지역',벽지:'벽지지역',접적:'접적지역'};
// v2.02.45(석담님 2027-01-01 22:50 지시): 승진가산점(법정 도서·벽지·접적 + 연구학교·교육실습·추가 지역)은 Lv.2 이상만 — Lv.0·Lv.1 추천피드에는 승진가산점 꼬리표를 달지 않는다.
function decoratePromotion(card,row){
 if(!row?.id||level<2)return card;
 // v2.02.33d(#124): 지표 순위 행 카드에는 승진가산점 꼬리표를 달지 않는다(행의 순위 기준과 어긋난 꼬리표 방지).
 if(row.hidePromotionTag)return card;
 const map=root.BeaguHomeTopicRows?.promotionDesignation;
 const designation=row.promotionDesignation||(map&&Object.prototype.hasOwnProperty.call(map,row.id)?map[row.id]:'');
 // 승진가산점 확정 추가 자료(연구학교 🔬26/🔬27 · 교육실습 🎓 · 추가 지역가산점).
 const ext=root.BeaguPromotionExtended?.badges?root.BeaguPromotionExtended.badges(row.id):[];
 if(!designation&&!(ext&&ext.length))return card;
 if(designation)card.dataset.promotionDesignation=designation;
 if(ext&&ext.length)card.dataset.promotionExtended=ext.join(',');
 if(row.mixedPromotion)card.dataset.mixedPromotion='1';
 const area=card.querySelector('.beagu-feed-affiliation');
 if(area){
  area.append(node('span','beagu-feed-promotion-sep',' · '));
  const labels=[];if(designation)labels.push(PROMOTION_LABELS[designation]||designation);
  for(const b of ext||[])if(!labels.includes(b))labels.push(b);
  const tag=node('span','beagu-feed-promotion-tag','승진가산점 '+labels.join(' · '));
  const titles=[];if(designation)titles.push('2026년 3월 1일 시행 법정 승진가산점 지정 학교예요. 단순 연구학교 지정과는 다른 사실이며, 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요.');
  const rec=root.BeaguPromotionExtended?.get?.(row.id)||null;
  for(const b of ext||[])titles.push(root.BeaguPromotionExtended?.titleFor?.(rec,b)||'승진가산점 확정 추가 자료');
  tag.title=titles.join(' / ');
  area.append(tag);
 }
 return card;
}
// v2.02.45: 전보 급지는 Lv.1 이상 추천피드 카드에 별도 배지(📍 급지 · 연도)로 붙인다(승진가산점과 분리).
function decorateTransfer(card,row){
 if(!card||!row?.id||level<1)return card;
 root.BeaguTransferTier?.decorateCard?.(card);
 return card;
}
function card(row){
 const canonical=root.BeaguSchoolSearchCard,profile=currentInput.basics.get(row.id);
 if(root.BeaguHomeFeedCard&&discovery){
  const {card,open}=root.BeaguHomeFeedCard.create({id:row.id,name:row.name,kind:'school',region:row.region,office:row.office,facts:profile||{},level,likes:root.BeaguSchoolLikes?.create(row.id)});
  if(row.honorTopic){
   card.dataset.honorTopic=row.honorTopic;
   card.setAttribute('aria-description',row.reason);
   const area=card.querySelector('.beagu-feed-affiliation');
   if(area)area.title=area.title+' · '+row.reason;
  }
  open.addEventListener('click',event=>{const activation=root.BeaguHomeFeedCard.activationEvent(open,event);if(!activation?.isTrusted)return;
   if(root.BeaguSearchTelemetry)root.BeaguSearchTelemetry.selected(row.id,0,'search',activation);else history.recordSchool(row.id);
  });
  decorateTransfer(decoratePromotion(card,row),row);
  return card;
 }
 const school={school_id:row.id,school_name:row.name,sido:row.region,sido_standard:row.region,support_office:row.office,establishment:row.establishment};
 // Public 2023–25 display remains unchanged at Lv.0. Recommendation gating
 // is independent of the card's existing publication policy.
 const panel=percentilePanel(row,level,null,level===0?'locked':'loading');
 const {card,open}=canonical.createCard(school,{level,percentile:panel,sortBy:'school_name',directDetail:true,compactFacts:true,feed:true});
 card.dataset.feedCard='school';card.classList.add('personal-feed-card');
 const reason=node('p','personal-reason',row.reason);panel.before(reason);
 const old=card.querySelector('.glory-facts');
 if(old){const host=node('section','public-official-basics');old.replaceWith(host);root.BeaguPublicSchoolBasics2026.render(host,profile||null,false,false,row.id);
  // For verified cards restore the existing context slots, without supplying
  // any unverified housing, promotion or participation values.
  if(level>=1){const facts=host.querySelector('.glory-facts');canonical.prependSchoolContext(facts,{},level);
   // The signed batch below fills these placeholders only after final Lv.2 verification.
   if(level===2){const value=facts.querySelector('[data-fact-key="housing_price_won"] .glory-fact-value');if(value)value.textContent='확인 중';
    const context=facts.querySelector('.glory-context');if(context){context.hidden=false;for(const row of context.querySelectorAll('.glory-context-row')){row.hidden=false;row.querySelectorAll('.glory-context-tags,.glory-context-note,.glory-context-value').forEach(n=>n.remove());row.append(node('strong','glory-fact-value glory-context-value','확인 중'));}}}
   const price=facts.querySelector('[data-fact-key="housing_price_won"],.glory-price-locked'),slot=facts.querySelector('.glory-mbti-slot');if(price&&slot)price.after(slot);
  }
 }
 // The existing card owns keyboard activation and whole-card clicks.
 open.addEventListener('click',e=>{const activation=canonical.activationEvent(open,e);if(!activation?.isTrusted)return;
  if(root.BeaguSearchTelemetry)root.BeaguSearchTelemetry.selected(row.id,0,'search',activation);else history.recordSchool(row.id);
 });
 // Actual protected numbers and types are populated only by the signed
 // batch readers below. Before then the canonical loading slots remain.
 if(publicHistory)paintHistory(card,row.id);
 return decorateTransfer(decoratePromotion(card,row),row);
}
function yearsFor(id){return ['2023','2024','2025'].filter(y=>publicHistory?.[y] instanceof Set&&publicHistory[y].has(id));}
function percentilePanel(row,lv,value,status){
 const entry=currentInput.historyIndex.get(row.id);
 return root.BeaguSchoolSearchCard.percentiles({schoolId:row.id,publicValues:root.BeaguPublic.values(entry),statuses:entry?.statuses||[],recordedYears:yearsFor(row.id),value2026:value,locked:lv===0,viewerTier:lv,status2026:status});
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
 const readers=[root.BeaguSchoolLikes,root.BeaguSchoolViewCounts,root.BeaguSchoolGamePoints];
 for(const reader of readers){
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
 protectedNotice=message;rows=core.rankSchools({...input,history:h,level:0,seed:recommendationSeed()});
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
// The existing percentiles endpoint uses these same reviewed fields on the detail page.
function paintReferenceFacts(x,result){
 if(level!==2||x.card.dataset.accessLevel!=='2')return;
 const id=x.id,record=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const own=v=>record(v)&&Object.hasOwn(v,id);
 const amount=own(result?.housingPrices)?result.housingPrices[id]:null;
 const rate=own(result?.septemberParticipationRate2023)?result.septemberParticipationRate2023[id]:null;
 const designation=own(result?.remoteSchoolDesignations2026)?result.remoteSchoolDesignations2026[id]:null;
 const types={도서:'도서지역',벽지:'벽지지역',접적:'접적지역'};
 const housing=result?.housingPricesStatus!=='OK'||!record(result?.housingPrices)?'조회 실패':typeof amount==='number'&&Number.isFinite(amount)&&amount>0?root.BeaguSchoolSearchCard.formatHousingPrice(amount):own(result.housingPrices)?'자료 없음':'자료 미확인';
 const promotion=!record(result?.remoteSchoolDesignations2026)?'조회 실패':typeof designation==='string'&&Object.hasOwn(types,designation)?types[designation]:'자료 미확인';
 const participation=result?.septemberParticipationStatus!=='OK'||!record(result?.septemberParticipationRate2023)?'조회 실패':finite(rate)?rate.toLocaleString('ko-KR',{maximumFractionDigits:2})+'%':own(result.septemberParticipationRate2023)?'자료 없음':'자료 미확인';
 for(const [selector,value] of [['[data-fact-key="housing_price_won"] .glory-fact-value',housing],['.beagu-promotion-meta .glory-context-value',promotion],['[data-beagu-september-participation] .glory-context-value',participation]]){
  const field=x.card.querySelector(selector);if(field)field.textContent=value;
 }
}
async function hydrate(cards,ctx){
 const {lv,t,signal,still}=ctx;if(!still()||lv===0)return;
 const ids=cards.map(x=>x.id);
 // Existing readers only. These two requests are sequential, bounded by
 // the new-card batch size; the final verification guards the paint.
 const p=await postBatch('beagu-level-api',{action:'percentiles',schoolIds:ids,viewLevel:lv,...(lv===2?{housingSchoolIds:ids,includeSeptemberParticipation2023:true}:{})},t,signal);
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
  const current=root.BeaguSchoolSearchCard.currentResult(p.failed?null:p.data,x.id,lv);
  const panel=percentilePanel(x.row,lv,current.value??null,current.status);
  x.card.querySelector('.percentile-panel')?.replaceWith(panel);
  paintHistory(x.card,x.id);
  if(lv===2){paintReferenceFacts(x,p.failed||!validMap?null:p.data);paintMbti(x,mbti?.values[x.id],mbtiError);}
 }
}
function enqueue(cards){
 if(!cards.length)return;
 const seq=serial,paint=paintSerial,lv=level,t=activeToken,signal=batchController.signal;
 const still=()=>seq===serial&&paint===paintSerial&&!signal.aborted&&visible()&&level===lv&&(lv===0||t===activeToken&&t===token());
 publicCardBatch(cards,still);
 if(cards.every(x=>x.card.dataset.feedCompact==='1')){void root.BeaguHomeFeedCard.hydrate(cards,'school',still);return;}
 if(!lv)return;
 queued++;more.disabled=queued>=2;
 const task=batchTail.catch(()=>{}).then(async()=>{if(!still())return;
  // Limit a stalled fetch without canceling the next page or other readers.
  const ctl=new AbortController(),stop=()=>ctl.abort(),deadline=setTimeout(stop,18000);
  signal.addEventListener?.('abort',stop,{once:true});if(signal.aborted)stop();
  try{await hydrate(cards,{lv,t,signal:ctl.signal,still});}finally{clearTimeout(deadline);signal.removeEventListener?.('abort',stop);}
 }).catch(()=>{if(still())for(const x of cards){const panel=percentilePanel(x.row,lv,null,'error');x.card.querySelector('.percentile-panel')?.replaceWith(panel);if(lv===2&&grid.contains(x.card)){paintReferenceFacts(x,null);paintMbti(x,null,true);}}});
 batchTail=task.finally(()=>{if(still()){queued=Math.max(0,queued-1);more.disabled=queued>=2;armObserver();root.dispatchEvent(new Event('beagu:home-topic-capacity'));}});
}
function append(){if(root.BeaguHomeTopicRows?.isActive()||busy||queued>=2||!visible()||!currentInput||!batchController)return;if(level>0&&(!activeToken||activeToken!==token())){void refresh();return;}
 let count=0;const cards=[];while(cursor<filtered.length&&count<PAGE){const r=filtered[cursor++];if(seen.has(r.id))continue;seen.add(r.id);const el=card(r);grid.append(el);cards.push({id:r.id,row:r,card:el});count++;}
 more.textContent='더 많은 곳 둘러보기';more.hidden=cursor>=filtered.length;statusText();enqueue(cards);armObserver();}
// v2.02.30c: 늦게 도착한 데이터(명예 지수·좋아요 순위)로 주제 행을 다시 발행할 때는 keep=true —
// 이미 그린 행과 카드는 그대로 두고 필요한 행만 더한다(전체가 비었다 다시 그려지지 않게).
function republishTopicRows(){if(root.BeaguHomeTopicRows?.isActive()&&currentInput)publishTopicRows(true);}
function publishTopicRows(keep){
 const shelves=root.BeaguHomeTopicRows;
 if(!shelves?.isActive()||!currentInput)return false;
 stopObserving();more.hidden=true;status.textContent='';
 const plans=shelves.schoolTopics({...currentInput,rows,history:history.read(),level,seed:recommendationSeed()});
 // Reserve just the opening cards of small award pools. A school appears once.
 const reserved=new Map();
 for(const plan of plans.filter(p=>p.id.startsWith('honor-'))){
  plan.entries=recommendationOrder(plan.entries).filter(r=>!reserved.has(r.id));
  if(plan.entries.length>=root.BeaguHonorCore.minimumTopic)
   for(const row of plan.entries.slice(0,4))reserved.set(row.id,plan.id);
  else plan.entries=[];
 }
 // The likes shelf is an explicit ranking: recommendationOrder's quiet
 // like tie-break must not permute it (its cache may be stale or partial).
 const pools=new Map(plans.map(p=>{
  const ordered=(p.id==='school-likes'?p.entries:recommendationOrder(p.entries)).filter(r=>!reserved.has(r.id)||reserved.get(r.id)===p.id);
  // v2.02.08: mix 승진가산점 designated schools into general school topic rows.
  const entries=shelves.mixPromotion?.(ordered,rows,{topicId:p.id,seed:recommendationSeed(),level,promotionExtended:currentInput.promotionExtended})||ordered;
  return [p.id,{entries,cursor:0}];
 }));
 const generation=serial,painting=paintSerial,signed=activeToken;
 const remaining=p=>p.entries.slice(p.cursor).filter(r=>!seen.has(r.id)).length;
 shelves.publish('school',{
  topics:plans.filter(p=>!p.id.startsWith('honor-')||p.entries.length).map(({entries,...p})=>({...p,total:pools.get(p.id).entries.length})),
  draw(id,count,target){
   const pool=pools.get(id);
   if(!pool||generation!==serial||painting!==paintSerial||!shelves.isActive()||!visible()||!currentInput||!batchController||batchController.signal.aborted)return {added:0,remaining:0};
   if(level>0&&(!signed||signed!==activeToken||signed!==token())){void refresh();return {added:0,remaining:0};}
   if(queued>=2||busy)return {added:0,remaining:remaining(pool),busy:true};
   const cards=[],take=Math.max(1,Math.min(12,Math.floor(count)||4));
   while(pool.cursor<pool.entries.length&&cards.length<take){const row=pool.entries[pool.cursor++];if(seen.has(row.id))continue;seen.add(row.id);const el=card(shelves.promotionRankedSkip?.has?.(id)?{...row,hidePromotionTag:true}:row);grid.append(el,target);cards.push({id:row.id,row,card:el});}
   enqueue(cards);return {added:cards.length,remaining:remaining(pool)};
  }
 },keep===true);
 return true;
}
function mixHonors(list){
 const index=currentInput?.honors,registry=root.BeaguHonorCore;
 if(!index||!registry||filter!=='all'||root.BeaguHomeTopicRows?.isActive())return list;
 const plans=registry.honorTopics(list,index,core.hash(recommendationSeed()));
 if(!plans.length)return list;
 const picks=new Set(),queue=[];
 for(const plan of plans)for(const row of plan.entries.slice(0,3)){
  if(picks.has(row.id))continue;
  picks.add(row.id);queue.push({...row,reason:plan.title,honorTopic:plan.id});
 }
 const mixed=list.filter(row=>!picks.has(row.id));
 queue.forEach((row,i)=>mixed.splice(4+i*5,0,row));
 return mixed;
}
// v2.02.08: on the mobile mixed feed (no desktop topic rows) sprinkle the
// 승진가산점 designated schools into the general discovery list too.
function mixPromotionRows(list){
 // v2.02.45: 승진가산점 섞기는 Lv.2 이상만(그 아래 추천피드에는 승진가산점이 전혀 나오지 않는다).
 if(level<2||filter!=='all'||root.BeaguHomeTopicRows?.isActive())return list;
 const map=root.BeaguHomeTopicRows?.promotionDesignation;
 if(!map||list.length<16)return list;
 const window=Math.min(list.length,30);
 const head=list.slice(0,window),headIds=new Set(head.map(r=>r.id));
 const pool=[],taken=new Set();
 const extOf=r=>root.BeaguPromotionExtended?.badges?.(r.id)||[];
 const add=r=>{if(r&&!headIds.has(r.id)&&!taken.has(r.id)&&(Object.prototype.hasOwnProperty.call(map,r.id)||extOf(r).length)){taken.add(r.id);pool.push(r);}};
 for(const r of list.slice(window))add(r);
 if(Array.isArray(rows))for(const r of rows)add(r);
 if(!pool.length)return list;
 const seed=recommendationSeed();
 const ordered=pool.sort((a,b)=>core.hash(seed+'|promotion|mobile|'+a.id)-core.hash(seed+'|promotion|mobile|'+b.id)||a.id.localeCompare(b.id));
 const max=Math.min(3,Math.floor(window/10));
 const out=[],inserted=new Set();let next=0;
 for(let i=0;i<head.length;i++){
  out.push(head[i]);
  if((i+1)%4===3&&next<ordered.length&&inserted.size<max){const row=ordered[next++];inserted.add(row.id);const ext=extOf(row);out.push({...row,promotionDesignation:map[row.id],...(ext.length?{promotionExtended:ext}:{}),mixedPromotion:true,reason:'승진가산점이 있는 학교'});}
 }
 for(let i=window;i<list.length;i++)if(!inserted.has(list[i].id))out.push(list[i]);
 return out;
}
// v2.02.45: 넓은 화면 주제 행이 없을 때(좁은 화면·일반 피드) 전보 급지 학교를 일반 추천 목록에 조용히 섞는다 — Lv.1 이상만.
function mixTransferRows(list){
 if(level<1||filter!=='all'||root.BeaguHomeTopicRows?.isActive())return list;
 const helper=root.BeaguTransferTier;
 if(!helper?.isLoaded?.()||!Array.isArray(list)||list.length<16)return list;
 const has=id=>{const rec=helper.get?.(id);return !!(rec&&Array.isArray(rec.entries)&&rec.entries.length);};
 const window=Math.min(list.length,30);
 const head=list.slice(0,window),headIds=new Set(head.map(r=>r.id));
 const pool=[],taken=new Set();
 const add=r=>{if(r&&!headIds.has(r.id)&&!taken.has(r.id)&&has(r.id)){taken.add(r.id);pool.push(r);}};
 for(const r of list.slice(window))add(r);
 if(Array.isArray(rows))for(const r of rows)add(r);
 if(!pool.length)return list;
 const seed=recommendationSeed();
 const ordered=pool.sort((a,b)=>core.hash(seed+'|transfer|mobile|'+a.id)-core.hash(seed+'|transfer|mobile|'+b.id)||a.id.localeCompare(b.id));
 const max=Math.min(3,Math.floor(window/10));
 const out=[],inserted=new Set();let next=0;
 for(let i=0;i<head.length;i++){
  out.push(head[i]);
  if((i+1)%4===0&&next<ordered.length&&inserted.size<max){const row=ordered[next++];inserted.add(row.id);out.push({...row,mixedTransfer:true,reason:'전보급지가 확인된 학교'});}
 }
 for(let i=window;i<list.length;i++)if(!inserted.has(list[i].id))out.push(list[i]);
 return out;
}
function resetCards(){
 if(discovery?.noSchoolMatches&&!rows.some(row=>row.score>0)){discovery.noSchoolMatches();return;}
 stopBatches();batchController=new AbortController();filtered=mixTransferRows(mixPromotionRows(mixHonors(recommendationOrder(selectedRows()))));cursor=0;seen.clear();
 // v2.02.30c: 넓은 화면 주제 행 모드에서는 통합 그리드를 비우지 않는다 — 지역 피드가 이미 그린 행이
 // 학교 피드 갱신 때 잠깐 사라졌다 다시 그려지는 깜빡임을 막는다(행은 publishTopicRows 가 다시 맞춘다).
 if(root.BeaguHomeTopicRows?.isActive()){publishTopicRows();return;}
 grid.replaceChildren();append();}
function checkedSession(){return typeof root.BeaguVerifyLevelSession==='function';}
async function verified(t,signal){if(!t||!checkedSession())return 0;try{const r=await root.BeaguVerifyLevelSession(t);if(!r.ok||signal.aborted||t!==token())return 0;const v=await r.json();return v.level===2&&v.provisional!==true?2:v.level===1||v.level===2?1:0;}catch{return 0;}}
async function protectedMatches(h,directory,basics,historyIndex,t,signal){
 const matches=new Map();let edition=null;
 if(h.paused||!t||typeof SUPABASE_URL!=='string')return {matches,edition};
 const ids=h.schools.filter(x=>directory.has(x.id)).slice(0,2).map(x=>x.id);
 // v2.02.30b: 학교별 확인 조회는 서로 독립이므로 함께 보낸다 — 순차 왕복이 첫 카드를 늦추지 않게.
 const jobs=[];for(const id of ids)for(const [action,kind] of [['similar-current','current'],['similar','mbti']])jobs.push({id,action,kind});
 if(signal.aborted||t!==token())return null;
 const results=jobs.length?await Promise.all(jobs.map(job=>postBatch('beagu-school-culture-v1',{action:job.action,schoolId:job.id},t,signal))):[];
 if(signal.aborted||t!==token())return null;
 for(let i=0;i<jobs.length;i++){
  const id=jobs[i].id,kind=jobs[i].kind,result=results[i];
  if(result.denied)return null;
  const d=result.data;
  if(result.failed||d?.status!=='ready'||d.level!==2||d.schoolId!==id||!Array.isArray(d.matches))continue;
  if(kind==='current'&&(d.year!==2026||!finite(d.target)))continue;
  if(kind==='mbti'){
   if(!/^[EI][SN][TF][JP]$/.test(d.type||'')||!/^2026:[1-9]\d*:[1-9]\d*$/.test(d.edition||''))continue;
   if(edition&&edition!==d.edition)return null;edition=d.edition;
  }
  for(const m of d.matches.slice(0,5)){if(m?.schoolId===id||!directory.has(m?.schoolId)||(kind==='current'?!finite(m.value):m.type!==d.type))continue;const v=matches.get(m.schoolId)||[];if(!v.includes(kind))v.push(kind);matches.set(m.schoolId,v);}
 }
 // One bounded shortlist, seeded by already authorized matches and nationwide public ranking.
 const anchor=ids[0];
 if(anchor&&!signal.aborted&&t===token()){
  const candidates=[...new Set([...matches.keys(),...core.rankSchools({directory,basics,historyIndex,history:h,level:1,seed:recommendationSeed()}).filter(r=>r.score>0).map(r=>r.id)])].filter(id=>directory.has(id)&&!h.schools.some(x=>x.id===id)).slice(0,19);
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
async function refresh(){clearProtected();const seq=serial;host.hidden=!visible();if(host.hidden)return;const ctl=new AbortController();controller=ctl;busy=true;status.textContent='추천을 준비하고 있어요…';const deadline=setTimeout(()=>{if(seq===serial&&busy){ctl.abort();busy=false;status.textContent='추천 조회 시간이 길어졌어요. 다시 시도해 주세요.';more.hidden=false;more.textContent='다시 불러오기';root.BeaguHomeTopicRows?.fail('school',status.textContent,()=>void refresh());}},20000);
 try{
  const h=history.read(),t=token();observedToken=t;const likeRankingPromise=fetchLikeRanking();
  const [directory,basics,historyIndex]=await assets();if(seq!==serial||ctl.signal.aborted||!visible())return;
  const narrow=narrowLayout();
  const honors=root.BeaguHonorUI?.recommendationIndex?.(directory,!narrow).catch(()=>null);
  let lv=await verified(t,ctl.signal);if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
  let protectedRows=lv===2?await protectedMatches(h,directory,basics,historyIndex,t,ctl.signal):{matches:new Map(),edition:null};if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
  // A denied or mixed-edition read invalidates all protected results.
  if(protectedRows===null){lv=0;protectedRows={matches:new Map(),edition:null};protectedNotice='인증 자료를 다시 확인해 주세요.';}
  else if(lv===2&&protectedRows.matches.size){lv=await verified(t,ctl.signal);if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;if(lv!==2)protectedRows={matches:new Map(),edition:null};}
  // v2.02.30c: 좁은 화면·넓은 화면 모두 참여 이력·수동 참여 집계 조회가 느리면 700ms까지만 기다리고 먼저 그린다.
  // 넓은 화면에서 명예 행이 늦게 도착하면 republishTopicRows()로 그 행만 조용히 더한다.
  const waitHonors=!!honors&&typeof honors.then==='function';
  let awardIndex;let honorTimer=0;
  if(waitHonors){try{awardIndex=await Promise.race([honors,new Promise(resolve=>{honorTimer=setTimeout(()=>resolve(undefined),700);})]);}finally{clearTimeout(honorTimer);}}
  else awardIndex=honors;
  if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
  level=lv;activeToken=lv?t:'';activeEdition=lv===2?protectedRows.edition:null;
  // v2.02.31f: Lv.1 이상이면 승진가산점 확정 추가 자료를 서버 게이트(beagu-level-api promotion_extended)로 받아 온다.
  // 첫 화면을 기다리게 하지 않도록 900ms까지만 기다리고, 늦게 도착하면 beagu:promotion-extended 이벤트로 다시 그린다.
  let promotionExtended=null;
  if(level>=2&&root.BeaguPromotionExtended){try{await Promise.race([root.BeaguPromotionExtended.load(t),new Promise(resolve=>setTimeout(resolve,900))]);}catch(_){}
   if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
   promotionExtended=root.BeaguPromotionExtended.isLoaded()?root.BeaguPromotionExtended.all():null;}
  // v2.02.45: 전보 급지는 Lv.1 이상이면 서버 게이트(beagu-level-api transfer_tiers)로 받아 온다.
  let transferTiers=null;
  if(level>=1&&root.BeaguTransferTier){try{await Promise.race([root.BeaguTransferTier.load(t),new Promise(resolve=>setTimeout(resolve,900))]);}catch(_){}
   if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
   transferTiers=root.BeaguTransferTier.isLoaded()?root.BeaguTransferTier.all():null;}
  // v2.02.30c: 좋아요 순위는 주제 행 전용이라 첫 화면을 막지 않는다. 이미 받아 둔 값(5분 캐시)만 쓰고,
  // 늦게 도착하면 저장한 뒤 주제 행을 조용히 다시 발행한다(넓은 화면).
  const likeRanking=likeRankingCache;
  currentInput={directory,basics,historyIndex,honors:awardIndex,likeRanking,promotionExtended,transferTiers};const args={directory,basics,historyIndex,history:h,level,seed:recommendationSeed(),protectedMatches:protectedRows.matches,promotionExtended,transferTiers};
  // v2.02.33d(#125): Lv.1 이상이면 교감 2명 이상 학교 지도(beagu-level-api vice_principals_2026)도 받아 추천피드 주제 행에 넣는다.
  if(level>=1&&root.BeaguVicePrincipals2026){
   try{await Promise.race([root.BeaguVicePrincipals2026.load(t),new Promise(resolve=>setTimeout(resolve,900))]);}catch(_){}
   if(seq!==serial||ctl.signal.aborted||t!==token()||!visible())return;
   const vp=root.BeaguVicePrincipals2026.isLoaded()?root.BeaguVicePrincipals2026.all():null;
   if(vp){currentInput.vicePrincipals=vp;args.vicePrincipals=vp;}
  }
  rows=core.rankSchools(args);
  intro.textContent=h.paused?'개인화를 중지했어요.':h.schools.length||h.regions.length?'최근에 둘러본 곳과 닮은 곳을 추천해요.':'학교나 지역을 둘러보면 추천이 더 가까워져요.';
  pause.textContent=h.paused?'개인화 시작':'개인화 중지';setFilters();busy=false;resetCards();
  if(!likeRanking&&likeRankingPromise)void likeRankingPromise.then(ranking=>{if(!ranking||seq!==serial||ctl.signal.aborted||t!==token()||!visible()||!currentInput||currentInput.likeRanking===ranking)return;currentInput.likeRanking=ranking;if(root.BeaguHomeTopicRows?.isActive())republishTopicRows();}).catch(()=>{});
  if(awardIndex&&typeof root.BeaguHonorUI?.recommendationIndex==='function')void root.BeaguHonorUI.recommendationIndex(directory,true).then(full=>{if(!full||seq!==serial||ctl.signal.aborted||t!==token()||!visible()||!currentInput||currentInput.honors===full)return;currentInput.honors=full;if(root.BeaguHomeTopicRows?.isActive())republishTopicRows();}).catch(()=>{});
  if(waitHonors&&awardIndex===undefined)void honors.then(idx=>{if(!idx||seq!==serial||ctl.signal.aborted||t!==token()||!visible()||!currentInput||currentInput.honors===idx)return;currentInput.honors=idx;if(root.BeaguHomeTopicRows?.isActive()){republishTopicRows();return;}const top=(root.scrollY||doc.documentElement?.scrollTop||0)<40;if(top&&cursor<=PAGE)resetCards();}).catch(()=>{});
  return true;
 }catch(e){console.error('personal discovery refresh failed',e);if(seq===serial&&!ctl.signal.aborted){busy=false;status.textContent='추천을 불러오지 못했습니다.';more.hidden=false;more.textContent='다시 불러오기';root.BeaguHomeTopicRows?.fail('school',status.textContent,()=>void refresh());}}finally{clearTimeout(deadline);}
}
more.addEventListener('click',()=>currentInput?append():void refresh());
pause.addEventListener('click',()=>history.setPaused(!history.read().paused));
clear.addEventListener('click',()=>{if(root.confirm('이 브라우저의 학교·지역 추천 기록을 삭제할까요?'))history.clear();});
if(typeof IntersectionObserver==='function')io=new IntersectionObserver(entries=>{if(entries.some(e=>e.target===sentinel&&e.isIntersecting)&&!more.hidden&&currentInput)append();},{rootMargin:'240px'});
let scheduled=false;function queue(){if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;void refresh();});}
const enabled=()=>doc.documentElement.dataset.unifiedSchoolFeed!=='0';let wasVisible=enabled();root.addEventListener('beagu:unified-state',()=>{const next=enabled();if(next!==wasVisible){wasVisible=next;if(!next){clearProtected();host.hidden=true;}else queue();}});
root.addEventListener('beagu:home-topic-mode',()=>{if(currentInput&&visible())resetCards();});
root.addEventListener('beagu:personal-feed-history',queue);
root.addEventListener('storage',e=>{if(e.key===null||e.key==='beagu-visitor-v1'||e.key==='beagu-level-session-v1'||e.key===MEMBER_SESSION_KEY||history.ownsKey(e.key)){clearProtected();queue();}});
for(const e of ['beagu:participation-logged-out','beagu:level-state-change','beagu:participation-authenticated'])root.addEventListener(e,()=>{clearProtected();queue();});
root.addEventListener('beagu:promotion-extended',()=>{
 if(!currentInput)return;
 currentInput.promotionExtended=level>=2&&root.BeaguPromotionExtended?.isLoaded?.()?root.BeaguPromotionExtended.all():null;
 if(!visible())return;
 if(root.BeaguHomeTopicRows?.isActive())republishTopicRows();else resetCards();
});
root.addEventListener('beagu:transfer-tiers',()=>{
 if(!currentInput)return;
 currentInput.transferTiers=level>=1&&root.BeaguTransferTier?.isLoaded?.()?root.BeaguTransferTier.all():null;
 if(!visible())return;
 if(root.BeaguHomeTopicRows?.isActive())republishTopicRows();else resetCards();
});
root.addEventListener('beagu:vice-principals',()=>{
 if(!currentInput)return;
 currentInput.vicePrincipals=level>=1&&root.BeaguVicePrincipals2026?.isLoaded?.()?root.BeaguVicePrincipals2026.all():null;
 if(!visible())return;
 if(root.BeaguHomeTopicRows?.isActive())republishTopicRows();else resetCards();
});
root.addEventListener('beagu:level-state-updated',e=>{const t=token(),badge=JSON.stringify([t,e.detail?.status,e.detail?.level,e.detail?.provisional===true]);if(badge===lastBadge&&t===observedToken)return;lastBadge=badge;const raw=Number(e.detail?.level),lv=raw===2&&e.detail?.provisional!==true?2:raw===1||raw===2?1:0;if(t!==observedToken||lv!==level){clearProtected();queue();}});
root.addEventListener('pagehide',clearProtected);root.addEventListener('pageshow',e=>{if(e.persisted)queue();});doc.addEventListener('visibilitychange',()=>{if(doc.hidden)clearProtected();else queue();});
discovery?.registerRefresh?.('school',{snapshot:()=>[...seen],refresh});
void refresh();
})();
