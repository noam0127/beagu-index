/* Mixed home feed: public editorial navigation only; no new data collection or access. */
(function(root){
'use strict';
const EDITORIAL=Object.freeze([
 Object.freeze({id:'compare',after:11,kind:'학교 탐색',title:'관심 있는 학교를 비교해 볼까요?',body:'같은 기준으로 제공되는 학교 지표를 비교해 보세요.',href:'statistics.html',cta:'학교 비교하기'}),
 Object.freeze({id:'method',after:17,kind:'자료 해석',title:'배구지수는 어떻게 읽을까요?',body:'조사 방법, 백분위와 자료의 해석 범위를 알아보세요.',href:'methodology.html',cta:'조사 방법 읽기'}),
 Object.freeze({id:'play',after:23,kind:'함께하기',title:'배구지수 플레이',body:'학교 탐색과 함께 기존 플레이 콘텐츠도 둘러보세요.',href:'games.html',cta:'플레이 둘러보기'})
]);
// v2.02.02 · 「볼리에게 물어보기」: 피드 중간에 기존 편집 카드(beagu-editorial-card)와
// 같은 형태로 섞이는 질문 8개. 누르면 school-qa.html?q=…&auto=1로 질문이 자동 전송된다.
// 데스크탑 횡 스크롤 주제 행(beagu-home-topic-rows-v1.js)도 이 목록을 그대로 쓴다.
const BOLLY_QUESTIONS=Object.freeze([
 Object.freeze({id:'bolly-transfer',after:9,kind:'볼리에게 물어보기',title:'전보 전에 꼭 봐야 할 지표가 뭐야?',body:'전보 질문 · 누르면 볼리 대화창에서 이 질문이 자동으로 전송돼요.',href:'school-qa.html?q=%EC%A0%84%EB%B3%B4%20%EC%A0%84%EC%97%90%20%EA%BC%AD%20%EB%B4%90%EC%95%BC%20%ED%95%A0%20%EC%A7%80%ED%91%9C%EA%B0%80%20%EB%AD%90%EC%95%BC%3F&auto=1',cta:'볼리에게 묻기'}),
 Object.freeze({id:'bolly-school',after:15,kind:'볼리에게 물어보기',title:'서울답십리초는 어떤 학교야?',body:'학교 질문 · 누르면 볼리 대화창에서 이 질문이 자동으로 전송돼요.',href:'school-qa.html?q=%EC%84%9C%EC%9A%B8%EB%8B%B5%EC%8B%AD%EB%A6%AC%EC%B4%88%EB%8A%94%20%EC%96%B4%EB%96%A4%20%ED%95%99%EA%B5%90%EC%95%BC%3F&auto=1',cta:'볼리에게 묻기'}),
 Object.freeze({id:'bolly-index-meaning',after:21,kind:'볼리에게 물어보기',title:'배구지수 높으면 좋은 학교인가요?',body:'안내 질문 · 누르면 볼리 대화창에서 이 질문이 자동으로 전송돼요.',href:'school-qa.html?q=%EB%B0%B0%EA%B5%AC%EC%A7%80%EC%88%98%20%EB%86%92%EC%9C%BC%EB%A9%B4%20%EC%A2%8B%EC%9D%80%20%ED%95%99%EA%B5%90%EC%9D%B8%EA%B0%80%EC%9A%94%3F&auto=1',cta:'볼리에게 묻기'}),
 Object.freeze({id:'bolly-percentile',after:27,kind:'볼리에게 물어보기',title:'백분위는 어떻게 해석해요?',body:'안내 질문 · 누르면 볼리 대화창에서 이 질문이 자동으로 전송돼요.',href:'school-qa.html?q=%EB%B0%B1%EB%B6%84%EC%9C%84%EB%8A%94%20%EC%96%B4%EB%96%BB%EA%B2%8C%20%ED%95%B4%EC%84%9D%ED%95%B4%EC%9A%94%3F&auto=1',cta:'볼리에게 묻기'}),
 Object.freeze({id:'bolly-seoul-report',after:33,kind:'볼리에게 물어보기',title:'2025년 서울 조퇴 구두보고 비율 알려줘',body:'지역 질문 · 누르면 볼리 대화창에서 이 질문이 자동으로 전송돼요.',href:'school-qa.html?q=2025%EB%85%84%20%EC%84%9C%EC%9A%B8%20%EC%A1%B0%ED%87%B4%20%EA%B5%AC%EB%91%90%EB%B3%B4%EA%B3%A0%20%EB%B9%84%EC%9C%A8%20%EC%95%8C%EB%A0%A4%EC%A4%98&auto=1',cta:'볼리에게 묻기'}),
 Object.freeze({id:'bolly-gangwon-vacation',after:39,kind:'볼리에게 물어보기',title:'2025년 강원 방학 중 근무 비율 알려줘',body:'지역 질문 · 누르면 볼리 대화창에서 이 질문이 자동으로 전송돼요.',href:'school-qa.html?q=2025%EB%85%84%20%EA%B0%95%EC%9B%90%20%EB%B0%A9%ED%95%99%20%EC%A4%91%20%EA%B7%BC%EB%AC%B4%20%EB%B9%84%EC%9C%A8%20%EC%95%8C%EB%A0%A4%EC%A4%98&auto=1',cta:'볼리에게 묻기'}),
 Object.freeze({id:'bolly-levelup',after:45,kind:'볼리에게 물어보기',title:'레벨업은 어떻게 하나요?',body:'이용법 질문 · 누르면 볼리 대화창에서 이 질문이 자동으로 전송돼요.',href:'school-qa.html?q=%EB%A0%88%EB%B2%A8%EC%97%85%EC%9D%80%20%EC%96%B4%EB%96%BB%EA%B2%8C%20%ED%95%98%EB%82%98%EC%9A%94%3F&auto=1',cta:'볼리에게 묻기'}),
 Object.freeze({id:'bolly-member-number',after:51,kind:'볼리에게 물어보기',title:'회원번호는 어떻게 받나요?',body:'이용법 질문 · 누르면 볼리 대화창에서 이 질문이 자동으로 전송돼요.',href:'school-qa.html?q=%ED%9A%8C%EC%9B%90%EB%B2%88%ED%98%B8%EB%8A%94%20%EC%96%B4%EB%96%BB%EA%B2%8C%20%EB%B0%9B%EB%82%98%EC%9A%94%3F&auto=1',cta:'볼리에게 묻기'})
]);
const CONTENT=Object.freeze([...EDITORIAL,...BOLLY_QUESTIONS].sort((a,b)=>a.after-b.after));
const enabled=(state)=>state?.ready==='1'&&state.mode==='all'&&state.query==='0'&&!String(state.input||'').trim();
// Explicit, temporary topic choices. No new data storage or identity inference.
const CHALLENGE=Object.freeze({id:'challenge',kind:'함께하기',title:'참여 인증 및 챌린지',body:'기존 참여 안내와 이용 가능한 혜택을 확인하세요.',href:'challenge.html',cta:'참여 안내 보기'});
const TOPICS=Object.freeze([
 Object.freeze({id:'recommend',label:'새로운 발견',items:Object.freeze([]),entities:true}),
 Object.freeze({id:'choose',label:'학교 선택',items:Object.freeze(['compare','method']),entities:true}),
 Object.freeze({id:'culture',label:'교직문화',items:Object.freeze(['method']),entities:false}),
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
// Other editorial cards (menu/game/report/response from beagu-home-discovery-plus) may
// share an anchor slot. A card placed anywhere in that slot stays in place, so two
// modules never move each other back and forth.
const isEditorialLink=(node)=>!!node&&(node.classList?.contains('beagu-editorial-card')||typeof node.dataset?.editorialId==='string'||typeof node.dataset?.discoveryPlusRec==='string');
function inSlot(grid,anchor,node){
 if(node.parentNode!==grid)return false;
 for(let n=anchor.nextElementSibling;n;n=n.nextElementSibling){
  if(n===node)return true;
  if(!isEditorialLink(n))return false;
 }
 return false;
}
function reconcile(grid,nodes,active,focused){
 const entities=Array.from(grid.children).filter(isEntity);
 const placements=active?plan(entities.length):[];
 const wanted=new Set(placements.map(x=>x.id));
 for(const [id,node] of nodes)if(!wanted.has(id)&&node.parentNode===grid)node.remove();
 for(const entry of placements){
  const node=nodes.get(entry.id),anchor=entities[entry.after-1];
  if(!node||!anchor||inSlot(grid,anchor,node))continue;
  // A lazy-load update must not move a currently focused editorial link.
  if(node.parentNode===grid&&focused&&node.contains(focused))continue;
  grid.insertBefore(node,anchor.nextElementSibling);
 }
 return placements.map(x=>x.id);
}
const api=Object.freeze({CONTENT,EDITORIAL,BOLLY_QUESTIONS,TOPICS,enabled,topicView,isEntity,plan,reconcile});
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.BeaguMixedHomeFeed=api;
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
