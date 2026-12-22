/* Nationwide school discovery; public snapshot + verified Lv.2 type matches. */
(function(){'use strict';
function validNumber(n,min,max){return typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;}
function recommendSize(id,directory,basics,limit=5){const target=basics.get(id)?.student_count;if(!validNumber(target,0,100000))return {target:null,rows:[]};const rows=[];for(const school of directory.values()){if(school.id===id)continue;const n=basics.get(school.id)?.student_count;if(validNumber(n,0,100000))rows.push({...school,value:n,difference:Math.abs(n-target)});}rows.sort((a,b)=>a.difference-b.difference||a.id.localeCompare(b.id));return {target,rows:rows.slice(0,limit)};}
function recommendPct(id,directory,index,preferred,limit=5){const target=index.get(id)?.percentiles;const years=[2025,2024,2023];if(years.includes(preferred))years.unshift(preferred);const year=years.find(y=>validNumber(target?.[y-2023],0,100));if(!year)return {year:null,target:null,rows:[]};const v=target[year-2023],rows=[];for(const school of directory.values()){if(school.id===id)continue;const n=index.get(school.id)?.percentiles?.[year-2023];if(validNumber(n,0,100))rows.push({...school,value:n,difference:Math.abs(n-v)});}rows.sort((a,b)=>a.difference-b.difference||a.id.localeCompare(b.id));return {year,target:v,rows:rows.slice(0,limit)};}
function directoryIndex(body){if(body?.schema_version!==2||body.source!=="public.schools"||!Array.isArray(body.rows)||body.count!==body.rows.length||body.count<6000||body.count>15000||!Number.isFinite(Date.parse(body.generated_at)))throw Error("DIRECTORY_INVALID");const map=new Map();for(const row of body.rows){if(!Array.isArray(row)||row.length!==5||!/^[A-Z0-9]{7}$/.test(row[0])||map.has(row[0])||typeof row[1]!=="string"||!row[1].trim())throw Error("DIRECTORY_INVALID");map.set(row[0],{id:row[0],name:row[1],region:typeof row[2]==="string"?row[2]:"",office:typeof row[3]==="string"?row[3]:"",schoolType:row[4]});}return {map,generatedAt:body.generated_at,asOf:body.generated_at.slice(0,10)};}

function minLevel(mode){return mode==='size'?0:mode==='history'?1:mode==='current'||mode==='mbti'?2:Infinity;}
function modeAllowed(mode,level){return [0,1,2].includes(level)&&level>=minLevel(mode);}
function historicalScore(index,id,year){const p=index.get(id)?.percentiles;if(!Array.isArray(p))return null;const entries=[2023,2024,2025].filter(y=>(year==='mean'||Number(year)===y)&&validNumber(p[y-2023],0,100));if(!entries.length)return null;return {value:entries.reduce((s,y)=>s+p[y-2023],0)/entries.length,years:entries};}
function recommendHistorical(id,directory,index,year='mean',limit=5){const target=historicalScore(index,id,year);if(!target)return {target:null,rows:[]};const rows=[];for(const school of directory.values()){if(school.id===id)continue;const score=historicalScore(index,school.id,year);if(score)rows.push({...school,...score,difference:Math.abs(score.value-target.value)});}rows.sort((a,b)=>a.difference-b.difference||b.years.length-a.years.length||a.id.localeCompare(b.id));return {target,rows:rows.slice(0,limit)};}
// One finite, stable stream. Keep every eligible school once, with a truthful reason.
function recommendationRows(id,directory,basics,index,level=0,protectedRows={},honors=null){
 const seen=new Set([id]),rows=[];
 const add=(row,kind,reason)=>{if(!row||seen.has(row.id)||!directory.has(row.id))return;seen.add(row.id);rows.push({...directory.get(row.id),...row,kind,reason});};
 if(level===2){
  for(const row of protectedRows.current||[])add(row,'current','2026 배구지수가 비슷한 학교');
  for(const row of protectedRows.mbti||[])add(row,'mbti','학교문화 유형이 같은 학교');
 }
 const size=recommendSize(id,directory,basics,directory.size).rows;
 const history=level>=1?recommendHistorical(id,directory,index,'mean',directory.size).rows:[];
 for(let i=0;i<Math.max(size.length,history.length);i++){
  add(size[i],'size','학교 규모가 비슷한 학교');
  add(history[i],'history','역대 배구지수가 비슷한 학교');
 }
 for(const row of directory.values())add(row,'explore','다른 학교도 둘러보기');
 // Keep the original size, history and authorized lists in order. Mix one
 // award match into each group of four, without touching any reported index.
 if(!honors?.byId.has(id))return rows;
 const anchor=directory.get(id);
 const matches=rows.map((row,position)=>{
  const overlap=honors.similarity(id,row.id);
  const nearby=anchor.region&&anchor.region===row.region?0.25:0;
  const sameType=anchor.schoolType&&anchor.schoolType===row.schoolType?0.1:0;
  return {row,overlap,priority:overlap+nearby+sameType+1/(1+position/30)};
 }).filter(x=>x.overlap>0).sort((a,b)=>b.priority-a.priority||
  ((globalThis.BeaguSchoolLikes?.count?.(b.row.id)??0)-(globalThis.BeaguSchoolLikes?.count?.(a.row.id)??0)));
 if(!matches.length)return rows;
 const selected=new Set(),mixed=[];let normal=0,next=0;
 while(mixed.length<rows.length){
  while(normal<rows.length&&selected.has(rows[normal].id))normal++;
  while(next<matches.length&&selected.has(matches[next].row.id))next++;
  const award=mixed.length%4===2&&next<matches.length;
  const row=award?matches[next++].row:rows[normal++];
  selected.add(row.id);
  mixed.push(award?{...row,kind:'honor',reason:'훈장과 참여 이력이 비슷한 학교'}:row);
 }
 return mixed;
}
// The district index must come from the validated directory edition.
// Unknown districts never match one another. Keep the directory order within groups.
function nearbyRows(id,directory,areaIndex){
 const anchor=directory.get(id);
 if(!anchor)return [];
 const area=areaIndex?.adminAvailable?areaIndex.school(id):null;
 const local=area?.adminProvince&&area.district&&area.district!=='기초자치단체 없음 · 전체 학교';
 const buckets=[[],[],[],[]];
 for(const row of directory.values()){
  if(row.id===id)continue;
  const other=local?areaIndex.school(row.id):null;
  const district=local&&other?.adminProvince===area.adminProvince&&other.district===area.district;
  const region=anchor.region&&row.region===anchor.region;
  const office=region&&anchor.office&&row.office===anchor.office;
  buckets[district?0:office?1:region?2:3].push(row);
 }
 return buckets.flat();
}
function nearbyPage(ordered,offset,manual=false){
 if(!Number.isSafeInteger(offset)||offset<0||(!manual&&offset>=240))return [];
 return ordered.slice(offset,manual?offset+12:Math.min(240,offset+12));
}
const API=Object.freeze({nearbyRows,nearbyPage,recommendSize,recommendPct,directoryIndex,minLevel,modeAllowed,historicalScore,recommendHistorical,recommendationRows});
if(typeof module==='object'&&module.exports){module.exports=API;return;}
const root=window,doc=document,reportHost=doc.getElementById('reportSimilarSchools');
const host=reportHost|| (doc.getElementById('beaguRegionPersonalFeed')?doc.createElement('section'):null);
if(!host)return;
const PAGE=6,idOk=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
const typeOk=t=>typeof t==='string'&&/^[EI][SN][TF][JP]$/.test(t);
const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const grid=el('div','discovery-card-grid'),status=el('p','discovery-status'),more=el('button','discovery-more','더 많은 학교 보기'),sentinel=el('div','discovery-sentinel');
status.setAttribute('role','status');status.setAttribute('aria-live','polite');more.type='button';more.hidden=true;sentinel.setAttribute('aria-hidden','true');grid.setAttribute('aria-label',reportHost?'연관 학교 추천 피드':'추천 학교 기본카드');
const title=el('h3','','연관 학교');
const help=el('a','region-detail-upgrade','Lv.1 연관 지역 안내 ›');
help.href='levels.html';help.hidden=true;
if(reportHost)host.append(title);
else{
 const heading=el('div','region-detail-section-title');
 heading.append(title,help);host.append(heading);
}
host.append(grid,status,more,sentinel);
// Keep notices reachable ahead of the long recommendation list in reading
// and keyboard order. Retain the same live notice node and session handlers.
const footer=reportHost?.closest('main')?.querySelector(':scope > .beagu-common-footer');
const main=reportHost?.parentElement?.querySelector(':scope > #mainContent');
const column=main&&footer?el('div','school-report-column'):null;
if(column){
 main.before(column);column.append(main);
}

let sourceContext,ctx=null,serial=0,key='',invalidated=false,pendingDirectory=null,input=null,rows=[],cursor=0,busy=false,controller=null,io=null,observeFrame=null,activeEdition=null,publicHistory=null,historyRead=null;
const token=()=>{try{return localStorage.getItem('beagu-level-session-v1')||'';}catch{return '';}};
const contextNow=()=>typeof sourceContext==='function'?sourceContext():ctx;
function verifiedLevel(c){return !invalidated&&!doc.hidden&&[1,2].includes(c?.level)&&/^[a-f0-9]{64}$/.test(c.token||'')&&token()===c.token?c.level:0;}
function stopObserving(){io?.disconnect();io?.takeRecords?.();if(observeFrame!==null){root.cancelAnimationFrame(observeFrame);observeFrame=null;}}
function clear(){nearbyStop();serial++;key='';controller?.abort();controller=null;stopObserving();input=null;rows=[];cursor=0;busy=false;activeEdition=null;grid.replaceChildren();grid.setAttribute('aria-busy','false');status.textContent='';more.hidden=true;more.disabled=false;sentinel.hidden=false;}
function invalidate(){invalidated=true;clear();}
function publicFallback(){invalidate();void refresh();}
function suspend(){clear();}
function current(seq,snapshot){const now=contextNow();return host.isConnected&&seq===serial&&!doc.hidden&&controller&&!controller.signal.aborted&&now?.id===snapshot.id&&!now.demo&&verifiedLevel(now)===snapshot.level&&(snapshot.level===0||now.token===snapshot.token&&now.generation===snapshot.generation);}
function armObserver(){stopObserving();if(!io||more.hidden||busy||!input||doc.hidden)return;const seq=serial;observeFrame=root.requestAnimationFrame(()=>{observeFrame=null;if(seq===serial&&!more.hidden&&!busy&&!doc.hidden)io.observe(sentinel);});}
function directoryAsset(){if(!pendingDirectory){
 // This immutable public read is shared across school changes. Its own deadline
 // prevents a stalled request without canceling the next school's reader.
 const ctl=new AbortController(),deadline=setTimeout(()=>ctl.abort(),18000);
 const request=fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1',{cache:'default',signal:ctl.signal}).then(r=>{if(!r.ok)throw Error('DIRECTORY');return r.json();}).then(directoryIndex).catch(e=>{if(pendingDirectory===request)pendingDirectory=null;throw e;}).finally(()=>clearTimeout(deadline));pendingDirectory=request;
}return pendingDirectory;}
async function optionalBasics(){let timer;try{return await Promise.race([root.BeaguPublicSchoolBasics2026.index(),new Promise(resolve=>{timer=setTimeout(()=>resolve(new Map()),8000);})]);}catch{return new Map();}finally{clearTimeout(timer);}}
async function post(endpoint,body,snapshot,signal){
 try{const r=await fetch(SUPABASE_URL+'/functions/v1/'+endpoint,{method:'POST',cache:'no-store',signal,headers:{'Content-Type':'application/json','X-Beagu-Session':snapshot.token},body:JSON.stringify(body)});if(r.status===401||r.status===403)return {denied:true};if(!r.ok)return {failed:true};return {data:await r.json()};}catch{return {failed:true};}
}
async function verify(snapshot){
 if(!snapshot.level)return 0;
 try{if(typeof root.BeaguVerifyLevelSession!=='function')return 0;const r=await root.BeaguVerifyLevelSession(snapshot.token);if(!r.ok||snapshot.token!==token())return 0;const v=await r.json();return v.level===2&&v.provisional!==true?2:v.level===1||v.level===2?1:0;}catch{return 0;}
}
async function protectedRecommendations(snapshot,directory,seq,signal){
 const result={current:[],mbti:[]};
 if(snapshot.level!==2)return result;
 for(const kind of ['current','mbti']){
  const response=await post('beagu-school-culture-v1',{action:kind==='current'?'similar-current':'similar',schoolId:snapshot.id},snapshot,signal);
  if(!current(seq,snapshot))return null;if(response.denied){publicFallback();return null;}
  const d=response.data;
  if(d?.status!=='ready'||d.level!==2||d.schoolId!==snapshot.id||!Array.isArray(d.matches))continue;
  if(kind==='current'&&(d.year!==2026||!validNumber(d.target,0,100)))continue;
  if(kind==='mbti'&&(!typeOk(d.type)||!/^2026:[1-9]\d*:[1-9]\d*$/.test(d.edition||'')))continue;
  if(kind==='mbti')activeEdition=d.edition;
  const seen=new Set([snapshot.id]);
  for(const row of d.matches.slice(0,5)){
   if(!idOk(row?.schoolId)||seen.has(row.schoolId)||!directory.has(row.schoolId)||(kind==='current'?!validNumber(row.value,0,100):row.type!==d.type))continue;
   seen.add(row.schoolId);result[kind].push({...directory.get(row.schoolId),...(kind==='current'?{value:row.value,difference:Math.abs(row.value-d.target)}:{type:row.type})});
  }
  if(kind==='current')result.current.sort((a,b)=>a.difference-b.difference||a.id.localeCompare(b.id));
 }
 if(!current(seq,snapshot))return null;
 if(await verify(snapshot)!==snapshot.level){if(current(seq,snapshot))publicFallback();return null;}
 return result;
}
function yearsFor(id){return ['2023','2024','2025'].filter(y=>publicHistory?.[y]?.has(id));}
function panel(row,snapshot,value=null,state=snapshot.level?'loading':'locked'){
 const entry=input.index.get(row.id);
 return root.BeaguSchoolSearchCard.percentiles({schoolId:row.id,publicValues:entry?.percentiles||[],statuses:entry?.statuses||[],recordedYears:yearsFor(row.id),viewerTier:snapshot.level,locked:snapshot.level===0,value2026:value,status2026:state});
}
function paintHistory(card,id){root.BeaguSchoolSearchCard.updateRecordedYears?.(card,yearsFor(id));root.BeaguHonorUI?.historicalCard(card);}
// Ranking can use verified similarities. Render just the same public fields
// and awards as the home feed, never the raw matching scores or types.
function card(row,snapshot){
 const factory=root.BeaguHomeFeedCard||root.BeaguSchoolSearchCard;
 const built=reportHost?factory.create({
  id:row.id,name:row.name,kind:'school',region:row.region,office:row.office,
  facts:input.basics.get(row.id)||{},level:snapshot.level,likes:root.BeaguSchoolLikes?.create(row.id)
 }):regionSchoolCard(row,snapshot);
 built.card.dataset.recommendationKind=row.kind;
 built.open.addEventListener('click',event=>{const activation=factory.activationEvent(built.open,event);if(!activation?.isTrusted)return;if(root.BeaguSearchTelemetry)root.BeaguSearchTelemetry.selected(row.id,0,'search',activation);else root.BeaguPersonalFeedHistory?.recordSchool(row.id);});
 return built.card;
}
function regionSchoolCard(row,snapshot){
 const factory=root.BeaguSchoolSearchCard,school={school_id:row.id,school_name:row.name,sido:row.region,sido_standard:row.region,support_office:row.office,establishment:row.establishment};
 const percentile=panel(row,snapshot),built=factory.createCard(school,{level:snapshot.level,percentile,directDetail:true,compactFacts:true,feed:true});
 const node=built.card;node.dataset.feedCard='school';node.classList.add('discovery-basic-card');
 const old=node.querySelector('.glory-facts');
 if(old){const factsHost=el('section','public-official-basics');old.replaceWith(factsHost);root.BeaguPublicSchoolBasics2026.render(factsHost,input.basics.get(row.id)||null,false,false,row.id);
  if(snapshot.level>=1){const facts=factsHost.querySelector('.glory-facts');factory.prependSchoolContext(facts,{},snapshot.level);
   if(snapshot.level===2){const price=facts.querySelector('[data-fact-key="housing_price_won"] .glory-fact-value');if(price)price.textContent='확인 중';
    const context=facts.querySelector('.glory-context');if(context){context.hidden=false;for(const row of context.querySelectorAll('.glory-context-row')){row.hidden=false;row.querySelectorAll('.glory-context-tags,.glory-context-note,.glory-context-value').forEach(n=>n.remove());row.append(el('strong','glory-fact-value glory-context-value','확인 중'));}}
   }
  }
 }
 const shared=root.BeaguHomeFeedCard;
 if(!shared)return built;
 const compact=shared.create({id:row.id,name:row.name,region:row.region,office:row.office,
  level:snapshot.level,facts:input.basics.get(row.id)||{},likes:node.querySelector('.school-like-button')});
 const details=shared.addDetails(compact.card,row.name);
 // Retain the original controls, yearly breakdown, supplemental fields and
 // disclosure. Their level verification and asynchronous updates stay intact.
 for(const extra of node.querySelectorAll('.percentile-panel,.glory-record-years,.glory-price-locked,[data-fact-key="housing_price_won"],.glory-context,.glory-actions,.beagu-survey-limit'))details.append(extra);
 const points=compact.card.querySelector('.feed-game-points');
 built.experience.classList.add('feed-trophy-link');
 points.firstChild.replaceWith(built.experience);
 if(publicHistory)paintHistory(compact.card,row.id);
 syncMean(compact.card);
 return compact;
}
function syncMean(card){
 const shared=root.BeaguHomeFeedCard;
 if(!shared)return;
 const score=card.querySelector('[data-card-score-kind="average"]');
 const text=score?.textContent||'Lv.1부터';
 shared.setScopedMean(card,text,score?.dataset.cardScoreState==='value',
  '2023~2026년 · '+(score?'백분위가 있는 연도만 평균하며 0%도 포함합니다.':'Lv.1부터 확인할 수 있습니다.'));
}
function publicBatch(cards,still,container=grid){
 const scope={querySelectorAll:s=>cards.flatMap(x=>Array.from(x.card.querySelectorAll(s))),contains:n=>cards.some(x=>x.card.contains(n)&&container.contains(x.card))};
 for(const reader of [root.BeaguSchoolLikes,root.BeaguSchoolViewCounts,root.BeaguSchoolGamePoints])if(reader?.refreshCards)void Promise.resolve().then(()=>{if(still())return reader.refreshCards(scope);}).catch(()=>{});
 if(reportHost)return; // The compact renderer owns public badge hydration.
 if(!publicHistory&&root.BeaguHonorUI?.readPublicHistory&&!historyRead)historyRead=Promise.resolve().then(()=>root.BeaguHonorUI.readPublicHistory(false)).then(data=>{publicHistory=Object.fromEntries(['2023','2024','2025'].map(y=>[y,new Set(Array.isArray(data?.schoolIdsByYear?.[y])?data.schoolIdsByYear[y]:[])]));}).catch(()=>{}).finally(()=>{if(!publicHistory)historyRead=null;});
 if(historyRead)void historyRead.then(()=>{if(still()&&publicHistory)for(const x of cards)if(grid.contains(x.card))paintHistory(x.card,x.id);});
}
function paintFacts(card,id,result){
 const record=v=>v&&typeof v==='object'&&!Array.isArray(v),own=v=>record(v)&&Object.hasOwn(v,id);
 const amount=own(result?.housingPrices)?result.housingPrices[id]:null,rate=own(result?.septemberParticipationRate2023)?result.septemberParticipationRate2023[id]:null,designation=own(result?.remoteSchoolDesignations2026)?result.remoteSchoolDesignations2026[id]:null;
 const kinds={도서:'도서지역',벽지:'벽지지역',접적:'접적지역'};
 const housing=result?.housingPricesStatus!=='OK'||!record(result?.housingPrices)?'조회 실패':typeof amount==='number'&&Number.isFinite(amount)&&amount>0?root.BeaguSchoolSearchCard.formatHousingPrice(amount):own(result.housingPrices)?'자료 없음':'자료 미확인';
 const promotion=!record(result?.remoteSchoolDesignations2026)?'조회 실패':typeof designation==='string'&&Object.hasOwn(kinds,designation)?kinds[designation]:'자료 미확인';
 const participation=result?.septemberParticipationStatus!=='OK'||!record(result?.septemberParticipationRate2023)?'조회 실패':validNumber(rate,0,100)?rate.toLocaleString('ko-KR',{maximumFractionDigits:2})+'%':own(result.septemberParticipationRate2023)?'자료 없음':'자료 미확인';
 for(const [selector,text] of [['[data-fact-key="housing_price_won"] .glory-fact-value',housing],['.beagu-promotion-meta .glory-context-value',promotion],['[data-beagu-september-participation] .glory-context-value',participation]]){const field=card.querySelector(selector);if(field)field.textContent=text;}
}
async function hydrate(cards,snapshot,still,signal){
 if(!snapshot.level)return;
 const ids=cards.map(x=>x.id),lv=snapshot.level;
 const p=await post('beagu-level-api',{action:'percentiles',schoolIds:ids,viewLevel:lv,...(lv===2?{housingSchoolIds:ids,includeSeptemberParticipation2023:true}:{})},snapshot,signal);
 if(!still())return;if(p.denied){publicFallback();return;}
 let mbti=null;
 if(lv===2){const m=await post('beagu-school-culture-v1',{action:'batch',schoolIds:ids},snapshot,signal);if(!still())return;if(m.denied){publicFallback();return;}
  if(!m.failed)mbti=root.BeaguRegisteredMBTI?.parse?.(m.data,ids);
  if(activeEdition&&(!mbti?.edition||mbti.level!==2||activeEdition!==mbti.edition)){publicFallback();return;}
 }
 const fresh=await verify(snapshot);if(!still())return;if(fresh!==lv){publicFallback();return;}
 if(mbti?.level===2&&mbti.edition)activeEdition=mbti.edition;
 const values=p.data?.values,validMap=values&&typeof values==='object'&&!Array.isArray(values);
 for(const x of cards){if(!still()||!grid.contains(x.card))return;
  const current=root.BeaguSchoolSearchCard.currentResult(p.failed?null:p.data,x.id,lv);
  x.card.querySelector('.percentile-panel')?.replaceWith(panel(x.row,snapshot,current.value??null,current.status));paintHistory(x.card,x.id);syncMean(x.card);
  if(lv===2){paintFacts(x.card,x.id,p.failed||!validMap?null:p.data);const slot=x.card.querySelector('.glory-mbti-slot');if(slot){if(mbti?.level===2&&root.BeaguMBTIChipCandidate)root.BeaguMBTIChipCandidate.mount(slot,{level:2,result:mbti.values[x.id]||null});else slot.replaceChildren(el('span','beagu-mbti-text','학교 MBTI · 불러오기 실패'));}}
 }
}
async function append(){
 if(busy||!input||doc.hidden||cursor>=rows.length)return;
 const seq=serial,snapshot=input.snapshot,still=()=>current(seq,snapshot);
 if(!still()){invalidate();return;}
 stopObserving();busy=true;more.disabled=true;grid.setAttribute('aria-busy','true');
 const cards=[];
 let failed=false;
 try{
  // Lv.2 already verified the first batch immediately after both lookups.
  // Recheck all later pages and Lv.1 before applying that tier's ordering.
  if(snapshot.level&&(cursor>0||snapshot.level===1||!reportHost)){
   const level=await verify(snapshot);
   if(!still())return;
   if(level!==snapshot.level){publicFallback();return;}
  }
  const nodes=[];
  for(const row of rows.slice(cursor,cursor+PAGE)){
   if(row.peer){nodes.push(input.peerCard(row.peer));continue;}
   const item={id:row.id,row,card:card(row,snapshot)};
   cards.push(item);nodes.push(item.card);
  }
  grid.append(...nodes);cursor+=nodes.length;
  more.hidden=sentinel.hidden=cursor>=rows.length;
  status.textContent=more.hidden?'모든 추천을 확인했어요.':'';
  if(!cards.length)return;
  publicBatch(cards,still);
  if(reportHost){await root.BeaguHomeFeedCard.hydrate(cards,'school',still);return;}
  const ctl=new AbortController(),stop=()=>ctl.abort(),deadline=setTimeout(stop,18000),outer=controller.signal;outer.addEventListener('abort',stop,{once:true});
  try{await hydrate(cards,snapshot,still,ctl.signal);}finally{clearTimeout(deadline);outer.removeEventListener('abort',stop);}
 }catch{if(still()){failed=true;more.hidden=false;status.textContent='학교 카드를 불러오지 못했습니다. 다시 시도해 주세요.';}}
 finally{if(still()){busy=false;more.disabled=false;grid.setAttribute('aria-busy','false');if(!failed)armObserver();}}
}
async function refresh(){
 const c=contextNow();ctx=c;if(!c||c.demo||(!c.regionFeed&&!idOk(c.id))){
  invalidate();host.hidden=true;
  if(footer)reportHost.closest('main').append(footer);
  return;
 }
 if(column&&footer.parentElement!==column)column.append(footer);
 if(doc.hidden)return;
 const level=verifiedLevel(c),stamp=JSON.stringify([c.id,level,level?c.token:null,level?c.generation:null,c.index?.size||0]);
 if(stamp===key)return;clear();key=stamp;host.hidden=false;const seq=serial,snapshot={id:c.id,level,token:level?c.token:'',generation:c.generation};controller=new AbortController();const signal=controller.signal;
 status.textContent='추천을 불러오는 중…';
 const deadline=setTimeout(()=>{if(current(seq,snapshot)){controller.abort();pendingDirectory=null;key='';status.textContent='추천 조회 시간이 길어졌어요. 다시 불러와 주세요.';more.textContent='다시 불러오기';more.hidden=false;}},18000);
 try{
  if(c.regionFeed){
   const index=c.index.size?c.index:await c.readPublicIndex();
   if(!current(seq,snapshot))return;
   input={directory:c.directory,basics:c.basics,index,snapshot,peerCard:c.peerCard};
   // Merge the two existing rankings in order. One cursor and one viewport
   // observer prevent an endless school list from pushing all regions below it.
   const schools=root.BeaguPersonalFeedCore.rankSchools({...input,historyIndex:index,level,history:c.history,seed:c.seed});
   const peers=level>=1?c.peers:[];
   const used=new Set([snapshot.id]);
   for(let i=0;i<Math.max(schools.length,peers.length);i++){
    const school=schools[i],peer=peers[i]?.region;
    if(school&&!used.has(school.id)){used.add(school.id);rows.push(school);}
    if(peer&&!used.has(peer.id)){used.add(peer.id);rows.push({peer});}
   }
   title.textContent=peers.length?(schools.length?'연관 학교·지역':'연관 지역'):'연관 학교';
   help.hidden=level>=1||c.id==='national';
   grid.setAttribute('aria-label',title.textContent);
   more.textContent='추천 더 보기';status.textContent='';
   if(!rows.length){host.hidden=true;return;}
   clearTimeout(deadline);await append();return;
  }
  const [directory,basics]=await Promise.all([directoryAsset(),optionalBasics()]);if(!current(seq,snapshot))return;
  const index=c.index instanceof Map?c.index:new Map();
  const [protectedRows,honors]=await Promise.all([
   protectedRecommendations(snapshot,directory.map,seq,signal),
   root.BeaguHonorUI?.recommendationIndex?.(directory.map,level>=1).catch(()=>null)
  ]);
  if(!protectedRows||!current(seq,snapshot))return;
  input={directory:directory.map,generatedAt:directory.generatedAt,basics,index,snapshot};showNearby();rows=recommendationRows(c.id,directory.map,basics,index,level,protectedRows,honors);cursor=0;
  more.textContent='더 많은 학교 보기';more.hidden=!rows.length;status.textContent=rows.length?'':'확인 가능한 추천 학교가 없습니다.';
  void append();
 }catch{if(seq===serial&&!doc.hidden){key='';input=null;status.textContent='추천 자료를 확인하지 못했습니다. 다시 불러와 주세요.';more.textContent='다시 불러오기';more.hidden=false;}}finally{clearTimeout(deadline);}
}
// Desktop detail only. Keep the right-hand recommendation stream independent.
const desktop=column&&root.matchMedia('(min-width: 1024px)');
let nearbyStop=()=>{};
function showNearby(){
 nearbyStop();
 if(!desktop?.matches||!input||!reportHost||doc.hidden)return;
 const seq=serial,source=input,{snapshot,directory,generatedAt}=source;
 let offset=0,loading=false,ordered,stopped=false,watcher;
 const section=el('section','nearby-schools'),heading=el('h3','','주변학교');
 section.id='reportNearbySchools';heading.id='nearbyHeading';section.setAttribute('aria-labelledby',heading.id);
 const note=el('p','discovery-status','같은 시군구와 교육지원청의 학교부터 보여드립니다.'),
       list=el('div','discovery-card-grid'),next=el('button','discovery-more','주변학교 더 보기');
 next.type='button';next.setAttribute('aria-controls','nearbyCards');list.id='nearbyCards';
 section.append(heading,note,list,next);
 column.insertBefore(section,footer);
 const still=()=>!stopped&&source===input&&desktop.matches&&section.isConnected&&current(seq,snapshot);
 nearbyStop=()=>{stopped=true;watcher?.disconnect();section.remove();};
 async function load(manual){
  if(loading||!still()||(!manual&&offset>=240))return;
  loading=true;next.disabled=true;watcher?.disconnect();
  try{
   if(!ordered){
    const area=await root.BeaguPublicMetricCompare?.directoryAreas?.(generatedAt).catch(()=>null);
    if(!still())return;
    ordered=nearbyRows(snapshot.id,directory,area);
    const district=area?.school(snapshot.id)?.district;
    if(!district||district==='기초자치단체 없음 · 전체 학교')note.textContent='교육지원청과 시도 기준으로 학교를 보여드립니다.';
   }
   if(snapshot.level){
    const verified=await verify(snapshot);
    if(!still())return;
    if(verified!==snapshot.level){publicFallback();return;}
   }
   const batch=nearbyPage(ordered,offset,manual).map(row=>({id:row.id,card:card({...row,kind:'nearby'},snapshot)}));
   if(!still())return;
   list.append(...batch.map(x=>x.card));offset+=batch.length;
   next.hidden=offset>=ordered.length;
   if(!batch.length)return;
   publicBatch(batch,still,list);
   await root.BeaguHomeFeedCard.hydrate(batch,'school',still);
  }catch{
   if(still())next.textContent='주변학교 다시 불러오기';
   return;
  }finally{loading=false;next.disabled=false;}
  if(still()&&!next.hidden&&offset<240)watcher?.observe(next);
 }
 next.addEventListener('click',()=>void load(true));
 if(typeof IntersectionObserver==='function'){
  watcher=new IntersectionObserver(entries=>{
   if(entries.some(e=>e.isIntersecting))void load(false);
  },{rootMargin:'240px 0px'});
  watcher.observe(section);
 }else void load(false);
}
desktop?.addEventListener('change',showNearby);
more.addEventListener('click',()=>input?void append():void refresh());
if(typeof IntersectionObserver==='function')io=new IntersectionObserver(entries=>{
 if(!busy&&!more.hidden&&!sentinel.hidden&&observeFrame===null&&entries.some(e=>e.target===sentinel&&e.isIntersecting))void append();
},{rootMargin:'240px 0px'});
if(!reportHost){
 host.className='region-related-schools';
 grid.classList.add('region-feed-grid','region-detail-similar-grid');
 root.BeaguRegionSchools=Object.freeze({
  mount(parent,read){clear();parent.append(host);sourceContext=read;invalidated=false;void refresh();},
  clear(){sourceContext=null;ctx=null;invalidate();host.remove();}
 });
}
root.BeaguSchoolDiscovery=Object.freeze({update(readContext){sourceContext=readContext;invalidated=false;void refresh();},invalidate});
for(const event of ['beagu:participation-logged-out','beagu:level-state-change'])root.addEventListener(event,()=>{invalidate();void refresh();});
root.addEventListener('pagehide',suspend);
root.addEventListener('beagu:level-state-updated',e=>{const c=contextNow(),level=Number(e.detail?.level);if(e.detail?.status==='error'||level===0||([1,2].includes(level)&&level<(c?.level||0))){invalidate();void refresh();}});
root.addEventListener('storage',e=>{if(e.key==='beagu-level-session-v1'||e.key===null){invalidate();void refresh();}});
doc.addEventListener('visibilitychange',()=>{if(doc.hidden)suspend();else if(sourceContext)void refresh();});
root.addEventListener('pageshow',()=>{if(sourceContext)void refresh();});
})();
