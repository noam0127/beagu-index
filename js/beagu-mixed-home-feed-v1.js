/* Mixed home feed: public editorial navigation only; no new data collection or access. */
(function(root){
'use strict';
const CONTENT=Object.freeze([
 Object.freeze({id:'report',after:5,kind:'교직문화 읽기',title:'교직문화 리포트',body:'배구지수의 교직문화 이야기와 관련 연구를 읽어보세요.',href:'culture-reports.html',cta:'리포트 읽기'}),
 Object.freeze({id:'compare',after:11,kind:'학교 탐색',title:'관심 있는 학교를 비교해 볼까요?',body:'같은 기준으로 제공되는 학교 지표를 비교해 보세요.',href:'statistics.html',cta:'학교 비교하기'}),
 Object.freeze({id:'method',after:17,kind:'자료 해석',title:'배구지수는 어떻게 읽을까요?',body:'조사 방법, 백분위와 자료의 해석 범위를 알아보세요.',href:'methodology.html',cta:'조사 방법 읽기'}),
 Object.freeze({id:'play',after:23,kind:'함께하기',title:'배구지수 플레이',body:'학교 탐색과 함께 기존 플레이 콘텐츠도 둘러보세요.',href:'games.html',cta:'플레이 둘러보기'})
]);
const enabled=(state)=>state?.ready==='1'&&state.mode==='all'&&state.query==='0'&&!String(state.input||'').trim();
// Explicit, temporary topic choices. No new data storage or identity inference.
const CHALLENGE=Object.freeze({id:'challenge',kind:'함께하기',title:'참여 인증 및 챌린지',body:'기존 참여 안내와 이용 가능한 혜택을 확인하세요.',href:'challenge.html',cta:'참여 안내 보기'});
const TOPICS=Object.freeze([
 Object.freeze({id:'recommend',label:'새로운 발견',items:Object.freeze([]),entities:true}),
 Object.freeze({id:'choose',label:'학교 선택',items:Object.freeze(['compare','method']),entities:true}),
 Object.freeze({id:'culture',label:'교직문화',items:Object.freeze(['report','method']),entities:false}),
 Object.freeze({id:'play',label:'함께하기',items:Object.freeze(['play','challenge']),entities:false})
]);
const CATALOG=Object.freeze(Object.fromEntries([...CONTENT,CHALLENGE].map(c=>[c.id,c])));
function topicView(state,requested){
 const active=enabled(state);
 const topic=(active&&TOPICS.find(t=>t.id===requested))||TOPICS[0];
 return {active,topic:topic.id,inline:active&&topic.id==='recommend',entities:!active||topic.entities,
  items:active?topic.items.map(id=>CATALOG[id]):[]};
}
const isEntity=(node)=>!!node&&!node.hidden&&['school','region'].includes(node.dataset?.unifiedSource);
function plan(count){return Number.isSafeInteger(count)&&count>=0?CONTENT.filter(x=>x.after<=count):[];}
function reconcile(grid,nodes,active,focused){
 const entities=Array.from(grid.children).filter(isEntity);
 const placements=active?plan(entities.length):[];
 const wanted=new Set(placements.map(x=>x.id));
 for(const [id,node] of nodes)if(!wanted.has(id)&&node.parentNode===grid)node.remove();
 for(const entry of placements){
  const node=nodes.get(entry.id),anchor=entities[entry.after-1];
  if(!node||!anchor||anchor.nextElementSibling===node)continue;
  // A lazy-load update must not move a currently focused editorial link.
  if(node.parentNode===grid&&focused&&node.contains(focused))continue;
  grid.insertBefore(node,anchor.nextElementSibling);
 }
 return placements.map(x=>x.id);
}
const api=Object.freeze({CONTENT,TOPICS,enabled,topicView,isEntity,plan,reconcile});
if(typeof module==='object'&&module.exports)module.exports=api;
if(!root?.document||typeof root.MutationObserver!=='function')return;
const doc=root.document,grid=doc.getElementById('beaguUnifiedCards'),input=doc.getElementById('homeSchoolSearch'),html=doc.documentElement,host=doc.getElementById('beaguUnifiedDiscovery');
if(!grid||!input||!host||grid.parentNode!==host||grid.dataset.mixedFeedReady==='1')return;
grid.dataset.mixedFeedReady='1';
const element=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
function makeCard(entry){
 const card=element('article','beagu-editorial-card');card.dataset.editorialId=entry.id;
 const title=element('h3','beagu-editorial-title',entry.title);
 const kind=element('p','beagu-editorial-kind','배구지수 · '+entry.kind);
 const body=element('p','beagu-editorial-body',entry.body);
 const link=element('a','beagu-editorial-link',entry.cta);link.href=entry.href;
 card.append(kind,title,body,link);return card;
}
const nodes=new Map(CONTENT.map(entry=>[entry.id,makeCard(entry)]));
const rail=element('div','beagu-feed-topics');
rail.setAttribute('role','group');rail.setAttribute('aria-label','관심 주제');rail.hidden=true;
const panel=element('section','beagu-topic-panel');
panel.setAttribute('aria-label','선택한 관심 주제 콘텐츠');panel.hidden=true;
const topicCards=element('div','beagu-topic-grid');
const topicNote=element('p','beagu-topic-note');
panel.append(topicNote,topicCards);
host.insertBefore(rail,grid);host.insertBefore(panel,grid);
let selected='recommend',lastView='',pending=false;
const buttons=new Map(TOPICS.map(t=>{
 const b=element('button','beagu-topic-button',t.label);b.type='button';
 b.setAttribute('aria-pressed',String(t.id==='recommend'));
 b.addEventListener('click',()=>{selected=t.id;syncView();schedule();});
 rail.append(b);return [t.id,b];
}));
function currentState(){
 const d=html.dataset;
 return {ready:d.unifiedReady,mode:d.unifiedMode,query:d.unifiedQuery,input:input.value};
}
function toolbarIsUnified(){return doc.getElementById('beaguUnifiedToolbar')?.dataset.homeNavigation==='single';}
function syncView(){
 const shelves=html.dataset.homeTopicRows==='1';
 const singleMenu=toolbarIsUnified();
 if(shelves||singleMenu)selected='recommend';
 const view=topicView(currentState(),selected);selected=view.topic;
 const key=String(view.active)+'|'+view.topic+'|'+shelves+'|'+singleMenu;
 if(key===lastView)return view;
 lastView=key;
 rail.hidden=!view.active||shelves||singleMenu;
 panel.hidden=!view.active||view.topic==='recommend'||shelves||singleMenu;
 host.dataset.mixedTopicView=view.active?view.topic:'';
 host.dataset.mixedTopicEntities=view.entities?'1':'0';
 for(const [id,b] of buttons)b.setAttribute('aria-pressed',String(id===view.topic));
 topicNote.textContent=view.topic==='choose'?'학교 선택에 필요한 도구와 아래 학교·지역 추천을 함께 살펴보세요.':'기존 배구지수 콘텐츠를 주제별로 둘러보세요.';
 topicCards.replaceChildren(...view.items.map(makeCard));
 return view;
}
function sync(){
 pending=false;
 const view=syncView();
 reconcile(grid,nodes,view.inline&&html.dataset.homeTopicRows!=='1',doc.activeElement);
}
function schedule(){if(pending)return;pending=true;root.requestAnimationFrame(sync);}
const observer=new root.MutationObserver(schedule);
observer.observe(grid,{childList:true});
observer.observe(html,{attributes:true,attributeFilter:['data-unified-ready','data-unified-mode','data-unified-query']});
function refresh(){syncView();schedule();}
root.addEventListener('beagu:unified-state',refresh);
root.addEventListener('beagu:home-topic-mode',refresh);
root.addEventListener('pageshow',refresh);
input.addEventListener('input',refresh);
grid.addEventListener('focusout',schedule);
refresh();
})(typeof window!=='undefined'?window:null);
