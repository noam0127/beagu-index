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
const api=Object.freeze({CONTENT,enabled,isEntity,plan,reconcile});
if(typeof module==='object'&&module.exports)module.exports=api;
if(!root?.document||typeof root.MutationObserver!=='function')return;
const doc=root.document,grid=doc.getElementById('beaguUnifiedCards'),input=doc.getElementById('homeSchoolSearch'),html=doc.documentElement;
if(!grid||!input||grid.dataset.mixedFeedReady==='1')return;
grid.dataset.mixedFeedReady='1';
const element=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const nodes=new Map(CONTENT.map(entry=>{
 const card=element('article','beagu-editorial-card');card.dataset.editorialId=entry.id;
 const title=element('h3','beagu-editorial-title',entry.title);
 const kind=element('p','beagu-editorial-kind','배구지수 · '+entry.kind);
 const body=element('p','beagu-editorial-body',entry.body);
 const link=element('a','beagu-editorial-link',entry.cta);link.href=entry.href;
 card.append(kind,title,body,link);return [entry.id,card];
}));
let pending=false;
function sync(){
 pending=false;
 const d=html.dataset;
 reconcile(grid,nodes,enabled({ready:d.unifiedReady,mode:d.unifiedMode,query:d.unifiedQuery,input:input.value}),doc.activeElement);
}
function schedule(){if(pending)return;pending=true;root.requestAnimationFrame(sync);}
const observer=new root.MutationObserver(schedule);
observer.observe(grid,{childList:true});
observer.observe(html,{attributes:true,attributeFilter:['data-unified-ready','data-unified-mode','data-unified-query']});
root.addEventListener('beagu:unified-state',schedule);
root.addEventListener('pageshow',schedule);
input.addEventListener('input',schedule);
grid.addEventListener('focusout',schedule);
schedule();
})(typeof window!=='undefined'?window:null);
