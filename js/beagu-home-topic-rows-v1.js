/* Desktop topic shelves. Producers retain data/session ownership and render the
 * original cards; this module only requests bounded pages and places their DOM. */
(function(root){
'use strict';
const SCHOOL_PROVINCES='서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ');
const valid=(v,max=100000)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
const LIKED_KEY='beagu-liked-schools-v1';
// Personal heart ids live only in this browser; they are never sent to a
// server or linked to a survey response through this module.
function storedLikedIds(){
 try{const list=JSON.parse(root?.localStorage?.getItem(LIKED_KEY)||'[]');
  return Array.isArray(list)?list.filter(id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id)):[];
 }catch{return[];}
}
function stable(rows,core,seed){return [...rows].sort((a,b)=>core.hash(seed+'|'+a.id)-core.hash(seed+'|'+b.id)||a.id.localeCompare(b.id));}
function schoolTopics(args,core){
 const {rows,directory,basics,historyIndex,level=0}=args,h=core.normalizeHistory(args.history),seed=(h.paused||(!h.schools.length&&!h.regions.length))?'public':(args.seed||'');
 const anchors=h.paused?[]:h.schools.slice(0,6).map(x=>directory.get(x.id)).filter(Boolean);
 const ordered=stable(rows,core,seed+'|topics');
 const sizeSeeds=anchors.map(s=>basics.get(s.id)?.student_count).filter(n=>valid(n));
 const meanSeeds=level>=1?anchors.map(s=>core.historicalMean(historyIndex,s.id)).filter(n=>valid(n,100)):[];
 const bySize=ordered.filter(r=>valid(r.students));
 if(sizeSeeds.length)bySize.sort((a,b)=>Math.max(...sizeSeeds.map(n=>core.sizeSimilarity(n,b.students)))-Math.max(...sizeSeeds.map(n=>core.sizeSimilarity(n,a.students))));
 const byCulture=level>=1?ordered.filter(r=>valid(core.historicalMean(historyIndex,r.id),100)):[...ordered];
 if(meanSeeds.length){const distance=r=>Math.min(...meanSeeds.map(n=>Math.abs(n-core.historicalMean(historyIndex,r.id))));byCulture.sort((a,b)=>distance(a)-distance(b));}
 const regionSeeds=h.paused?[]:[...h.regions.map(x=>core.regionParts(x.id)).filter(Boolean),...anchors.map(s=>({region:s.region,office:s.office}))];
 const inRegion=r=>regionSeeds.some(s=>r.region===s.region&&(!s.office||r.office===s.office));
 const local=regionSeeds.length?ordered.filter(inRegion):ordered;
 const topics=[
  {id:'school-size',order:10,title:sizeSeeds.length?'규모가 비슷한 학교':'학교 규모 둘러보기',description:sizeSeeds.length?'최근 살펴본 학교와 학생 수가 가까운 순서예요.':'공개된 학생 수와 함께 다양한 규모의 학교를 살펴보세요.',entries:bySize},
  {id:'school-culture',order:20,title:meanSeeds.length?'배구지수가 비슷한 학교':'배구지수로 살펴볼 학교',description:level<1?'배구지수 기반 맞춤 추천은 Lv.1 인증 후 제공돼요.':meanSeeds.length?'최근 살펴본 학교와 역대 배구지수 평균이 가까운 순서예요.':'역대 배구지수 자료가 있는 학교예요. 학교를 둘러보면 닮은 곳을 추천해요.',entries:byCulture},
  {id:'school-interest',order:50,title:regionSeeds.length?'관심 지역의 학교':'새롭게 만나는 학교',description:regionSeeds.length?'최근 살펴본 학교·지역과 같은 지역의 학교예요.':'전국 학교를 둘러보며 관심 있는 곳을 찾아보세요.',entries:local},
  {id:'school-small',order:70,title:'학생 200명 미만의 학교',description:'공시된 학생 수가 200명 미만인 학교를 모았어요.',entries:ordered.filter(r=>valid(r.students)&&r.students<200)},
  {id:'school-medium',order:90,title:'학생 200~599명의 학교',description:'공시된 학생 수가 200명 이상, 600명 미만인 학교예요.',entries:ordered.filter(r=>valid(r.students)&&r.students>=200&&r.students<600)},
  {id:'school-large',order:110,title:'학생 600명 이상의 학교',description:'공시된 학생 수가 600명 이상인 학교를 둘러보세요.',entries:ordered.filter(r=>valid(r.students)&&r.students>=600)}
 ];
 // Strong preference signal: schools resembling the ones hearted on this
 // device or subscribed under the signed-in personal account. Subscribed
 // ids come from memory only (never localStorage) and weigh slightly more
 // than hearts. Anchor schools themselves are excluded; paused
 // personalization opts out.
 const likedIds=[...new Set((Array.isArray(args.likedIds)?args.likedIds:storedLikedIds())
  .filter(id=>typeof id==='string'&&directory.has(id)))];
 const subscribedIds=[...new Set((Array.isArray(args.subscribedIds)?args.subscribedIds:(root?.BeaguSchoolSubscription?.ids?.()||[]))
  .filter(id=>typeof id==='string'&&directory.has(id)))];
 const anchorIds=[...new Set([...likedIds,...subscribedIds])];
 if(!h.paused&&anchorIds.length){
  const anchorSet=new Set(anchorIds),subscribedSet=new Set(subscribedIds);
  const seeds=anchorIds.map(id=>({...directory.get(id),subscribed:subscribedSet.has(id)}));
  const seedMeans=level>=1?anchorIds.map(id=>core.historicalMean(historyIndex,id)).filter(n=>valid(n,100)):[];
  const scored=ordered.filter(r=>!anchorSet.has(r.id)).map(r=>{
   let score=0;
   for(const x of seeds){
    const base=x.office&&r.office===x.office&&r.region===x.region?3:x.region&&r.region===x.region?2:0;
    if(base)score=Math.max(score,base+(x.subscribed?0.5:0));
   }
   if(seedMeans.length){const mean=core.historicalMean(historyIndex,r.id);
    if(valid(mean,100))score+=Math.max(0,1-Math.min(...seedMeans.map(n=>Math.abs(n-mean)))/50);}
   return {r,score};
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
  const signal=likedIds.length&&subscribedIds.length?'하트·구독한 학교':subscribedIds.length?'구독한 학교':'하트한 학교';
  const basis=level>=1?'같은 지원청·같은 시도이거나 역대 배구지수 평균이 가까운 학교예요.':'같은 지원청·같은 시도의 학교예요.';
  const notes=[likedIds.length?'하트 기록은 이 브라우저에만 저장돼요.':'',
   subscribedIds.length?'구독 목록은 개인 계정에서만 불러오며 이 기기에 저장하지 않아요.':''].filter(Boolean).join(' ');
  if(scored.length)topics.push({id:'school-heart-similar',order:15,title:signal+'와 닮은 발견',
   description:signal+'와 '+basis+' '+signal+' 자체는 제외했어요. '+notes,
   entries:scored.map(x=>x.r)});
 }
 // Ranked shelves. Missing values are excluded, never treated as zero or low.
 const ranked=(valueOf,direction)=>ordered.map(r=>({r,v:valueOf(r)}))
  .filter(x=>valid(x.v,100)).sort((a,b)=>direction*(b.v-a.v)).map(x=>x.r);
 const addRanked=(id,order,title,description,entries)=>{if(entries.length)topics.push({id,order,title,description,entries});};
 if(level>=1){
  const meanOf=r=>core.historicalMean(historyIndex,r.id);
  const basis='비교 대상은 같은 기간에 유효 연도가 있는 학교이고, 분모는 각 학교의 유효 연도 수예요. 학교의 우열을 뜻하지 않아요.';
  addRanked('school-beagu-high',25,'배구지수 상위 학교','2023~2025년 중 유효한 연도의 배구지수 백분위 평균이 높은 학교예요. '+basis,ranked(meanOf,1));
  addRanked('school-beagu-low',35,'배구지수 하위 학교','2023~2025년 중 유효한 연도의 배구지수 백분위 평균이 낮은 학교예요. '+basis,ranked(meanOf,-1));
 }
 const ratioOf=key=>r=>basics?.get?.(r.id)?.[key];
 addRanked('school-male-high',52,'남교사 비율 상위 학교','2026년 학교알리미 공시 기준 남교사 비율이 높은 학교예요. 분모는 전체 교원 수이며, 교원 구성을 확인하는 자료일 뿐 학교의 좋고 나쁨을 뜻하지 않아요.',ranked(ratioOf('male_teacher_ratio'),1));
 addRanked('school-male-low',54,'남교사 비율 하위 학교','2026년 학교알리미 공시 기준 남교사 비율이 낮은 학교예요. 분모는 전체 교원 수이며, 교원 구성을 확인하는 자료일 뿐 학교의 좋고 나쁨을 뜻하지 않아요.',ranked(ratioOf('male_teacher_ratio'),-1));
 addRanked('school-second-high',56,'2급 정교사 비율 상위 학교','2026년 학교알리미 공시 기준 2급 정교사 비율이 높은 학교예요. 기피학교 분류가 아니며, 경력이나 전보 선호를 측정한 값이 아니에요.',ranked(ratioOf('second_grade_teacher_ratio'),1));
 addRanked('school-second-low',58,'2급 정교사 비율 하위 학교','2026년 학교알리미 공시 기준 2급 정교사 비율이 낮은 학교예요. 기피학교 분류가 아니며, 경력이나 전보 선호를 측정한 값이 아니에요.',ranked(ratioOf('second_grade_teacher_ratio'),-1));
 const countOf=fn=>typeof fn==='function'?id=>fn(id):null;
 const byCount=fn=>fn?ordered.map(r=>({r,v:fn(r.id)}))
  .filter(x=>Number.isSafeInteger(x.v)&&x.v>=0).sort((a,b)=>b.v-a.v).map(x=>x.r):[];
 addRanked('school-likes',60,'좋아요 많은 학교','좋아요 수가 확인된 학교 중 많은 순서예요. 아직 확인되지 않은 학교는 제외했어요.',
  byCount(countOf(typeof args.likeCount==='function'?args.likeCount:root?.BeaguSchoolLikes?.count)));
 addRanked('school-views',62,'조회수 많은 학교','조회수가 확인된 학교 중 많은 순서예요. 아직 확인되지 않은 학교는 제외했어요.',
  byCount(countOf(typeof args.viewCount==='function'?args.viewCount:root?.BeaguSchoolViewCounts?.count)));
 if(args.honors?.byId instanceof Map){
  const sprouts=ordered.filter(r=>{const p=args.honors.byId.get(r.id);return p?.count===0&&p?.complete===true;});
  addRanked('school-sprout',64,'새싹 학교','공개 확인된 조사 참여 기록이 아직 없는 새싹 학교예요. 우리 학교의 이야기를 시작해 보세요.',sprouts);
 }
 if(args.honors&&root?.BeaguHonorCore)topics.push(...root.BeaguHonorCore.honorTopics(ordered,args.honors,core.hash(seed)));
 SCHOOL_PROVINCES.forEach((region,i)=>topics.push({id:'school-province-'+i,order:140+i*10,title:region+'의 학교 둘러보기',description:region+'의 공개 학교명부에서 새로운 학교를 이어서 살펴보세요.',entries:ordered.filter(r=>r.region===region)}));
 return topics.filter(t=>t.order<=40||t.entries.length);
}
function regionTopics(args,core,similar){
 const {profiles,directory,level=0}=args,h=core.normalizeHistory(args.history),seed=(h.paused||(!h.schools.length&&!h.regions.length))?'public':(args.seed||'');
 const raw=h.paused?[]:h.regions.map(x=>profiles.get(x.id)).filter(r=>r&&r.kind!=='national');
 if(!h.paused)for(const x of h.schools){const s=directory.get(x.id);if(!s)continue;const r=profiles.get(core.regionKey(s.region,s.office))||profiles.get(core.regionKey(s.region));if(r)raw.push(r);}
 const anchor=raw[0]||null,kind=anchor?.kind||'office';
 const all=stable([...profiles.values()],core,seed+'|region-topics');
 const pool=all.filter(r=>r.kind===kind&&r.id!==anchor?.id);
 const interested=[...pool];if(anchor)interested.sort((a,b)=>Number(b.region===anchor.region)-Number(a.region===anchor.region));
 const peers=anchor&&level>=1?similar(profiles,anchor,level,profiles.size).map(x=>x.region):[];
 return [
  {id:'region-interest',order:30,title:anchor?'눈여겨볼 지역':'교육지원청 둘러보기',description:anchor?'최근 살펴본 시도의 '+(kind==='office'?'교육지원청':'지역')+'부터 이어서 살펴보세요.':'전국의 교육지원청과 관할 학교를 살펴보세요.',entries:interested},
  {id:'region-similar',order:40,title:peers.length?'닮은 지역 둘러보기':'지역의 특징 살펴보기',description:level<1?'규모·배구지수로 닮은 지역 추천은 Lv.1 인증 후 제공돼요.':peers.length?'같은 지역 단위의 비교 가능한 공개 자료를 바탕으로 닮은 곳을 모았어요.':anchor?'비교 가능한 자료가 충분하지 않아 같은 단위의 지역을 보여드려요.':'지역을 둘러보면 같은 단위의 닮은 지역을 추천해요.',entries:peers.length?peers:pool},
  {id:'region-provinces',order:60,title:'시도교육청 한눈에 보기',description:'17개 시도교육청의 공개 정보를 이어서 살펴보세요.',entries:all.filter(r=>r.kind==='province')},
  {id:'region-offices',order:80,title:'다른 교육지원청도 궁금하신가요?',description:'앞에서 만나지 않은 교육지원청을 계속 둘러보세요.',entries:all.filter(r=>r.kind==='office')},
  {id:'region-national',order:100,title:'대한민국 전체 살펴보기',description:'전국의 공개 자료를 함께 살펴보세요.',entries:all.filter(r=>r.kind==='national')}
 ];
}
function topicSources(mode){return mode==='all'?['school','region']:mode==='school'||mode==='region'?[mode]:[];}
const planners={schoolTopics,regionTopics,topicSources,likedStorageKey:LIKED_KEY,storedLikedIds};
if(typeof module==='object'&&module.exports)module.exports=planners;
if(!root?.document||!root.matchMedia||!root.BeaguPersonalFeedCore)return;
const doc=root.document,html=doc.documentElement,grid=doc.getElementById('beaguUnifiedCards'),host=doc.getElementById('beaguUnifiedDiscovery'),input=doc.getElementById('homeSchoolSearch');
if(!grid||!host||!input||!doc.body.classList.contains('beagu-minimal-home'))return;
const mobile=root.BeaguMobileLayout||root.matchMedia('(max-width:768px)'),providers=new Map(),items=new Map();
const initial=[['school-size','school',10,'학교 규모 둘러보기'],['school-culture','school',20,'배구지수로 살펴볼 학교'],['region-interest','region',30,'눈여겨볼 지역'],['region-similar','region',40,'닮은 지역 둘러보기']];
const element=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const tail=element('div','home-topics-tail'),more=element('button','home-topics-more','다음 주제 더 보기'),sentinel=element('div','home-topics-sentinel'),end=element('p','home-topics-end');
more.type='button';more.dataset.topicLoadMore='';sentinel.dataset.topicSentinel='';sentinel.setAttribute('aria-hidden','true');tail.append(more,end,sentinel);
let active=false,activeMode='',limit=4,observer=null,rendering=false,renderAgain=false;
function desiredMode(){const mode=html.dataset.unifiedMode;return !mobile.matches&&html.dataset.feedReadiness==='ready'&&html.dataset.unifiedReady==='1'&&topicSources(mode).length&&html.dataset.unifiedQuery!=='1'&&!input.value.trim()&&!doc.hidden?mode:'';}
function sourceDescriptors(source){const p=providers.get(source);return p?p.topics.map(t=>({...t,source,provider:p})):initial.filter(t=>t[1]===source).map(([id,,order,title])=>({id,source,order,title,description:'추천을 준비하고 있어요…',total:0,provider:null}));}
function descriptors(){return topicSources(activeMode).flatMap(sourceDescriptors).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));}
function belongs(item){return active&&topicSources(activeMode).includes(item.source)&&item.section.isConnected&&items.get(item.id)===item&&item.provider===providers.get(item.source);}
function controls(item){
 if(!item.provider){item.prev.disabled=item.next.disabled=true;return;}
 const maximum=Math.max(0,item.track.scrollWidth-item.track.clientWidth);
 item.prev.disabled=item.track.scrollLeft<=2;
 item.next.disabled=item.busy||item.remaining===0&&item.track.scrollLeft>=maximum-2;
 item.status.textContent=item.busy?'자료를 불러오고 있어요…':item.remaining===0?(item.track.childElementCount?'이 주제의 학교·지역을 모두 살펴봤어요.':'다른 주제에서 소개된 곳을 제외하면 추가 자료가 없어요.') :'';
}
function load(item,count=4){
 if(!belongs(item)||!item.provider)return;
 if(item.remaining===0){controls(item);return;}
 const result=item.provider.draw(item.id,count,item.track)||{};
 item.busy=result.busy===true;item.pending=item.busy?count:0;
 if(Number.isInteger(result.remaining)&&result.remaining>=0)item.remaining=result.remaining;
 controls(item);
}
function move(item,direction){
 if(!belongs(item))return;
 const amount=item.track.clientWidth+12;
 if(direction>0&&item.track.scrollWidth-item.track.clientWidth-item.track.scrollLeft<=amount+2)load(item,4);
 const behavior=root.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth';
 item.track.scrollBy({left:direction*amount,behavior});
 controls(item);
}
function makeRow(d){
 const section=element('section','home-topic-row'),header=element('header','home-topic-header'),copy=element('div','home-topic-copy'),title=element('h2','home-topic-title',d.title),description=element('p','home-topic-description',d.description),nav=element('div','home-topic-navigation'),prev=element('button','home-topic-arrow','‹'),next=element('button','home-topic-arrow','›'),track=element('div','home-topic-track'),status=element('p','home-topic-status');
 section.dataset.rowTopic=d.id;section.dataset.topicSource=d.source;
 title.id='home-topic-title-'+d.id;section.setAttribute('aria-labelledby',title.id);
 prev.type=next.type='button';prev.dataset.topicPrev='';next.dataset.topicNext='';prev.setAttribute('aria-label',d.title+' 이전 카드');next.setAttribute('aria-label',d.title+' 다음 카드');
 track.dataset.topicViewport='';track.tabIndex=0;track.setAttribute('role','group');track.setAttribute('aria-label',d.title+' 카드 가로 목록');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 copy.append(title,description);nav.append(prev,next);header.append(copy,nav);section.append(header,track,status);
 const item={id:d.id,source:d.source,provider:d.provider,section,track,prev,next,status,remaining:d.total,busy:false,pending:0};
 prev.addEventListener('click',()=>move(item,-1));next.addEventListener('click',()=>move(item,1));
 track.addEventListener('scroll',()=>{
  if(!belongs(item))return;
  if(!item.busy&&track.scrollWidth>track.clientWidth+2&&track.scrollWidth-track.clientWidth-track.scrollLeft<=track.clientWidth/2)load(item,4);
  controls(item);
 },{passive:true});
 track.addEventListener('keydown',e=>{if(e.target!==track||!['ArrowLeft','ArrowRight','PageUp','PageDown'].includes(e.key))return;e.preventDefault();move(item,['ArrowLeft','PageUp'].includes(e.key)?-1:1);});
 if(!d.provider){status.textContent='';track.hidden=true;prev.disabled=next.disabled=true;}
 return item;
}
function render(){
 if(!active)return;if(rendering){renderAgain=true;return;}rendering=true;
 try{
  const all=descriptors(),wanted=all.slice(0,limit),ids=new Set(wanted.map(d=>d.id));
  for(const [id,item]of items)if(!ids.has(id)){item.section.remove();items.delete(id);}
  for(const d of wanted){let item=items.get(d.id);if(item&&item.provider!==d.provider){item.section.remove();items.delete(d.id);item=null;}
   if(!item){item=makeRow(d);items.set(d.id,item);grid.append(item.section);if(d.provider)load(item,8);}
  }
  // DOM order is also the reading/focus order; existing sections retain nodes.
  let previous=null;for(const d of wanted){const item=items.get(d.id);if(!item){renderAgain=true;continue;}const section=item.section;if(previous){if(previous.nextElementSibling!==section)previous.after(section);}else if(grid.firstElementChild!==section)grid.prepend(section);previous=section;}
  grid.append(tail);
  more.hidden=limit>=all.length;end.textContent=more.hidden&&topicSources(activeMode).every(source=>providers.has(source))?'현재 준비된 주제를 모두 둘러봤어요. 각 행에서 가로로 더 살펴보세요.':'';
  sentinel.hidden=more.hidden;observer?.unobserve(sentinel);if(!more.hidden)observer?.observe(sentinel);
 }finally{rendering=false;if(renderAgain){renderAgain=false;render();}}
}
function publish(source,provider){
 if(!active||!topicSources(activeMode).includes(source)||!provider||!Array.isArray(provider.topics)||typeof provider.draw!=='function')return;
 if(!provider.topics.every(t=>typeof t.id==='string'&&/^[a-z0-9-]+$/.test(t.id)&&typeof t.title==='string'&&Number.isFinite(t.order)&&Number.isInteger(t.total)&&t.total>=0))return;
 providers.set(source,provider);render();
}
function invalidate(source){
 providers.delete(source);
 for(const [id,item]of items)if(item.source===source){item.section.remove();items.delete(id);}
 if(active)render();
}
function fail(source,message,retry){
 if(!active||!topicSources(activeMode).includes(source))return;invalidate(source);
 for(const item of items.values())if(item.source===source){
  item.section.querySelector('.home-topic-description').textContent=message;
  if(typeof retry==='function'){const button=element('button','home-topic-retry','다시 불러오기');button.type='button';button.addEventListener('click',retry,{once:true});item.section.append(button);}
 }
}
function update(){
 const nextMode=desiredMode();if(nextMode===activeMode)return;
 // A source switch starts a fresh generation of rows and bounded page pools,
 // even when both the old and new modes use desktop shelves.
 activeMode=nextMode;active=!!activeMode;limit=4;observer?.disconnect();
 for(const item of items.values())item.section.remove();items.clear();providers.clear();tail.remove();
 if(active){html.dataset.homeTopicRows='1';host.dataset.homeTopicRows='1';}
 else{delete html.dataset.homeTopicRows;delete host.dataset.homeTopicRows;}
 root.dispatchEvent(new CustomEvent('beagu:home-topic-mode',{detail:{active,mode:activeMode}}));
 if(active)render();
}
root.BeaguHomeTopicRows=Object.freeze({isActive:source=>active&&(!source||topicSources(activeMode).includes(source)),publish,invalidate,fail,schoolTopics:args=>schoolTopics(args,root.BeaguPersonalFeedCore),regionTopics:(args,similar)=>regionTopics(args,root.BeaguPersonalFeedCore,similar)});
function expand(){if(!active)return;limit+=2;render();}
more.addEventListener('click',expand);
if(typeof root.IntersectionObserver==='function')observer=new root.IntersectionObserver(entries=>{if(entries.some(e=>e.target===sentinel&&e.isIntersecting)&&!more.hidden)expand();},{rootMargin:'240px'});
root.addEventListener('beagu:unified-state',update);input.addEventListener('input',update);
// Persist confirmed heart changes on this device only, then refresh the
// desktop shelves once so the heart-similar row can appear or update.
let heartTimer=0;
function syncLiked(id,liked){
 try{const set=new Set(storedLikedIds());
  if(liked)set.add(id);else set.delete(id);
  root.localStorage.setItem(LIKED_KEY,JSON.stringify([...set].slice(-200)));
 }catch{}
}
for(const id of root.BeaguSchoolLikes?.mineIds||[])syncLiked(id,true);
function refreshSoon(){
 if(!active)return;
 clearTimeout(heartTimer);
 heartTimer=setTimeout(()=>root.dispatchEvent(new Event('beagu:personal-feed-history')),800);
}
root.addEventListener('beagu:school-heart',e=>{
 const id=e.detail?.id,liked=e.detail?.liked;
 if(!/^[A-Z0-9]{7}$/.test(id||'')||typeof liked!=='boolean')return;
 syncLiked(id,liked);
 refreshSoon();
});
// Subscription list loaded/changed/reset: recompute anchors from
// BeaguSchoolSubscription.ids(); the ids in the event are not stored here.
let lastSubscriptionSig='';
root.addEventListener('beagu:school-subscription',e=>{const sig=(e.detail?.ids||[]).join(',');if(sig===lastSubscriptionSig)return;lastSubscriptionSig=sig;refreshSoon();});
if(mobile.addEventListener)mobile.addEventListener('change',update);else mobile.addListener?.(update);
root.addEventListener('beagu:home-topic-capacity',()=>{for(const item of items.values())if(item.pending&&belongs(item))load(item,item.pending);});
root.addEventListener('resize',()=>{if(active)for(const item of items.values())controls(item);});
doc.addEventListener('visibilitychange',update);root.addEventListener('pageshow',update);
root.addEventListener('pagehide',()=>{for(const source of ['school','region'])invalidate(source);});
update();
})(typeof window!=='undefined'?window:null);
