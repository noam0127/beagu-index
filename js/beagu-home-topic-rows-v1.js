/* Desktop topic shelves. Producers retain data/session ownership and render the
 * original cards; this module only requests bounded pages and places their DOM. */
(function(root){
'use strict';
const SCHOOL_PROVINCES='서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ');
const valid=(v,max=100000)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
function stable(rows,core,seed){return [...rows].sort((a,b)=>core.hash(seed+'|'+a.id)-core.hash(seed+'|'+b.id)||a.id.localeCompare(b.id));}
function schoolTopics(args,core){
 const {rows,directory,basics,historyIndex,level=0,seed=''}=args,h=core.normalizeHistory(args.history);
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
 if(args.honors&&root.BeaguHonorCore)topics.push(...root.BeaguHonorCore.honorTopics(ordered,args.honors,core.hash(seed)));
 SCHOOL_PROVINCES.forEach((region,i)=>topics.push({id:'school-province-'+i,order:140+i*10,title:region+'의 학교 둘러보기',description:region+'의 공개 학교명부에서 새로운 학교를 이어서 살펴보세요.',entries:ordered.filter(r=>r.region===region)}));
 return topics.filter(t=>t.order<=40||t.entries.length);
}
function regionTopics(args,core,similar){
 const {profiles,directory,level=0,seed=''}=args,h=core.normalizeHistory(args.history);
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
const planners={schoolTopics,regionTopics,topicSources};
if(typeof module==='object'&&module.exports)module.exports=planners;
if(!root?.document||!root.matchMedia||!root.BeaguPersonalFeedCore)return;
const doc=root.document,html=doc.documentElement,grid=doc.getElementById('beaguUnifiedCards'),host=doc.getElementById('beaguUnifiedDiscovery'),input=doc.getElementById('homeSchoolSearch');
if(!grid||!host||!input||!doc.body.classList.contains('beagu-minimal-home'))return;
const wide=root.matchMedia('(min-width:769px)'),providers=new Map(),items=new Map();
const initial=[['school-size','school',10,'학교 규모 둘러보기'],['school-culture','school',20,'배구지수로 살펴볼 학교'],['region-interest','region',30,'눈여겨볼 지역'],['region-similar','region',40,'닮은 지역 둘러보기']];
const element=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const tail=element('div','home-topics-tail'),more=element('button','home-topics-more','다음 주제 더 보기'),sentinel=element('div','home-topics-sentinel'),end=element('p','home-topics-end');
more.type='button';more.dataset.topicLoadMore='';sentinel.dataset.topicSentinel='';sentinel.setAttribute('aria-hidden','true');tail.append(more,end,sentinel);
const recent=doc.getElementById('beaguRecentViews'),recentMarker=recent?doc.createComment('recent views home position'):null;
if(recentMarker)recent.before(recentMarker);
let active=false,activeMode='',limit=4,observer=null,rendering=false;
function desiredMode(){const mode=html.dataset.unifiedMode;return wide.matches&&html.dataset.feedReadiness==='ready'&&html.dataset.unifiedReady==='1'&&topicSources(mode).length&&html.dataset.unifiedQuery!=='1'&&!input.value.trim()&&!doc.hidden?mode:'';}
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
function placeRecent(){
 if(!recent)return;
 if(active){const fourth=descriptors().slice(0,Math.min(4,limit)).map(t=>items.get(t.id)?.section).filter(Boolean).at(-1);if(fourth)fourth.after(recent);}
 else if(recentMarker?.isConnected)recentMarker.after(recent);
}
function render(){
 if(!active||rendering)return;rendering=true;
 try{
  const all=descriptors(),wanted=all.slice(0,limit),ids=new Set(wanted.map(d=>d.id));
  for(const [id,item]of items)if(!ids.has(id)){item.section.remove();items.delete(id);}
  for(const d of wanted){let item=items.get(d.id);if(item&&item.provider!==d.provider){item.section.remove();items.delete(d.id);item=null;}
   if(!item){item=makeRow(d);items.set(d.id,item);grid.append(item.section);if(d.provider)load(item,8);}
  }
  // DOM order is also the reading/focus order; existing sections retain nodes.
  let previous=null;for(const d of wanted){const section=items.get(d.id).section;if(previous){if(previous.nextElementSibling!==section)previous.after(section);}else if(grid.firstElementChild!==section)grid.prepend(section);previous=section;}
  grid.append(tail);placeRecent();
  more.hidden=limit>=all.length;end.textContent=more.hidden&&topicSources(activeMode).every(source=>providers.has(source))?'현재 준비된 주제를 모두 둘러봤어요. 각 행에서 가로로 더 살펴보세요.':'';
  sentinel.hidden=more.hidden;observer?.unobserve(sentinel);if(!more.hidden)observer?.observe(sentinel);
 }finally{rendering=false;}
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
 if(recentMarker?.isConnected)recentMarker.after(recent);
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
if(wide.addEventListener)wide.addEventListener('change',update);else wide.addListener?.(update);
root.addEventListener('beagu:home-topic-capacity',()=>{for(const item of items.values())if(item.pending&&belongs(item))load(item,item.pending);});
root.addEventListener('resize',()=>{if(active)for(const item of items.values())controls(item);});
doc.addEventListener('visibilitychange',update);root.addEventListener('pageshow',update);
root.addEventListener('pagehide',()=>{for(const source of ['school','region'])invalidate(source);});
update();
})(typeof window!=='undefined'?window:null);
