'use strict';
const assert=require('node:assert/strict');
const {CONTENT,EDITORIAL,BOLLY_QUESTIONS,TOPICS,enabled,topicView,isEntity,plan,reconcile}=require('../js/beagu-mixed-home-feed-v1.js');
let passed=0;
function check(name,fn){fn();passed++;console.log('PASS '+name);}
const state={ready:'1',mode:'all',query:'0',input:''};
check('only ready, all, no query',()=>assert.equal(enabled(state),true));
for(const [key,value] of [['ready','0'],['mode','school'],['mode','region'],['query','1'],['input','강릉'],['ready',undefined]])check('hide '+key+'='+value,()=>assert.equal(enabled({...state,[key]:value}),false));
check('whitespace is not a search',()=>assert.equal(enabled({...state,input:'  '}),true));
const ALL=CONTENT.map(x=>x.id);
for(const [n,ids] of [[0,[]],[4,[]],[8,[]],[9,['bolly-transfer']],[10,['bolly-transfer']],[11,['bolly-transfer','compare']],
 [15,['bolly-transfer','compare','bolly-school']],[17,['bolly-transfer','compare','bolly-school','method']],
 [23,['bolly-transfer','compare','bolly-school','method','bolly-index-meaning','play']],
 [27,[...ALL.slice(0,7)]],[51,ALL],[1000,ALL],[-1,[]],[5.5,[]]])check('plan '+n,()=>assert.deepEqual(plan(n).map(x=>x.id),ids));
check('editorial content keeps its three routes and places',()=>assert.deepEqual(EDITORIAL.map(x=>[x.id,x.href,x.after]),[['compare','statistics.html',11],['method','methodology.html',17],['play','games.html',23]]));
check('eight Bolly question cards share the editorial card shape',()=>{
 assert.equal(BOLLY_QUESTIONS.length,8);
 for(const q of BOLLY_QUESTIONS){
  assert.equal(q.kind,'볼리에게 물어보기');assert.equal(q.cta,'볼리에게 묻기');
  const u=new URL(q.href,'https://baeguindex.com/');
  assert.equal(u.pathname,'/school-qa.html');assert.equal(u.searchParams.get('auto'),'1');
  assert.equal(u.searchParams.get('q'),q.title);
 }
 assert.deepEqual(BOLLY_QUESTIONS.map(q=>q.title),['전보 전에 꼭 봐야 할 지표가 뭐야?','서울답십리초는 어떤 학교야?','배구지수 높으면 좋은 학교인가요?','백분위는 어떻게 해석해요?','2025년 서울 조퇴 구두보고 비율 알려줘','2025년 강원 방학 중 근무 비율 알려줘','레벨업은 어떻게 하나요?','회원번호는 어떻게 받나요?']);
 assert.equal(new Set(CONTENT.map(x=>x.id)).size,CONTENT.length,'unique ids');
 assert.equal(new Set(CONTENT.map(x=>x.after)).size,CONTENT.length,'one card per feed slot');
});
check('exclude protected search/hidden/unknown cards',()=>{assert.equal(isEntity({dataset:{unifiedSource:'search'}}),false);assert.equal(isEntity({dataset:{unifiedSource:'school'},hidden:true}),false);assert.equal(isEntity({dataset:{}}),false);assert.equal(isEntity({dataset:{unifiedSource:'region'}}),true);});
function fixture(count){
 const grid={children:[],writes:0,insertBefore(n,b){if(n===b)throw Error('self insert');if(n.parentNode)n.remove();const at=b===null?this.children.length:this.children.indexOf(b);if(at<0)throw Error('missing anchor');this.children.splice(at,0,n);n.parentNode=this;this.writes++;}};
 function node(id,source){const n={id,dataset:source?{unifiedSource:source}:{},hidden:false,parentNode:null,get nextElementSibling(){const p=this.parentNode;return p?p.children[p.children.indexOf(this)+1]||null:null;},remove(){const p=this.parentNode;if(p){p.children.splice(p.children.indexOf(this),1);this.parentNode=null;p.writes++;}},contains(x){return x===this.focus;}};return n;}
 const entities=Array.from({length:count},(_,i)=>node('e'+(i+1),i%2?'region':'school'));
 for(const n of entities)grid.insertBefore(n,null);
 const nodes=new Map(CONTENT.map(c=>[c.id,node(c.id)]));
 return {grid,entities,nodes,node};
}
check('editorials interleave without reordering or cloning entity nodes',()=>{const {grid,entities,nodes}=fixture(51);reconcile(grid,nodes,true);assert.deepEqual(grid.children.filter(isEntity),entities);for(const c of CONTENT)assert.equal(entities[c.after-1].nextElementSibling,nodes.get(c.id));});
check('observer rerun is idempotent',()=>{const {grid,nodes}=fixture(51);reconcile(grid,nodes,true);const writes=grid.writes;reconcile(grid,nodes,true);assert.equal(grid.writes,writes);});
check('search removes only editorial nodes and restores exact order',()=>{const {grid,entities,nodes}=fixture(51);reconcile(grid,nodes,true);reconcile(grid,nodes,false);assert.deepEqual(grid.children,entities);});
check('lazy-load changes restore slots with same node identity',()=>{const {grid,entities,nodes,node}=fixture(11);reconcile(grid,nodes,true);const n=node('new','school');grid.insertBefore(n,entities[0]);reconcile(grid,nodes,true);assert.equal(grid.children.filter(isEntity)[4].nextElementSibling,grid.children.filter(isEntity)[5]);assert.equal(grid.children.filter(isEntity)[10].nextElementSibling,nodes.get('compare'));assert.equal(grid.children.filter(x=>x===nodes.get('compare')).length,1);});
check('focused editorial is not moved by lazy load',()=>{const {grid,entities,nodes,node}=fixture(11);reconcile(grid,nodes,true);const card=nodes.get('compare');card.focus={};const prev=entities[10];grid.insertBefore(node('new','school'),entities[0]);reconcile(grid,nodes,true,card.focus);assert.equal(prev.nextElementSibling,card);reconcile(grid,nodes,true,null);assert.equal(grid.children.filter(isEntity)[10].nextElementSibling,card);});
check('unrelated and search nodes preserved',()=>{const {grid,nodes,node}=fixture(5);const x=node('search','search');grid.insertBefore(x,null);reconcile(grid,nodes,true);reconcile(grid,nodes,false);assert.equal(x.parentNode,grid);});
check('shrinking entity set removes excess cards',()=>{const {grid,entities,nodes}=fixture(11);reconcile(grid,nodes,true);for(let i=5;i<11;i++)entities[i].remove();reconcile(grid,nodes,true);assert.equal(nodes.get('compare').parentNode,null);assert.equal(grid.children.length,5);});
check('four explicit topic options',()=>assert.deepEqual(TOPICS.map(t=>t.label),['새로운 발견','학교 선택','교직문화','함께하기']));
check('default retains full mixed feed',()=>assert.deepEqual(topicView(state,'recommend'),{active:true,topic:'recommend',inline:true,entities:true,items:[]}));
for(const [id,entities,links] of [
 ['choose',true,['statistics.html','methodology.html']],
 ['culture',false,['methodology.html']],
 ['play',false,['games.html','challenge.html']]
])check('topic '+id+' has distinct routes and visibility',()=>{
 const v=topicView(state,id);assert.equal(v.active,true);assert.equal(v.topic,id);assert.equal(v.inline,false);assert.equal(v.entities,entities);assert.deepEqual(v.items.map(c=>c.href),links);
});
for(const [key,value] of [['mode','school'],['mode','region'],['query','1'],['input','강릉'],['ready','0']])check('search/mode takes precedence over culture: '+key,()=>assert.deepEqual(topicView({...state,[key]:value},'culture'),{active:false,topic:'recommend',inline:false,entities:true,items:[]}));
check('unknown topic falls back to recommendation',()=>assert.deepEqual(topicView(state,'untrusted'),topicView(state,'recommend')));
check('changing topic does not reorder source cards',()=>{const {grid,entities,nodes}=fixture(51);reconcile(grid,nodes,topicView(state,'recommend').inline);reconcile(grid,nodes,topicView(state,'culture').inline);assert.deepEqual(grid.children,entities);reconcile(grid,nodes,topicView(state,'recommend').inline);assert.deepEqual(grid.children.filter(isEntity),entities);});
check('another editorial module sharing an anchor slot is not moved back and forth',()=>{
 const {grid,entities,nodes,node}=fixture(51);reconcile(grid,nodes,true);
 const foreign=node('dp','');foreign.classList={contains:c=>c==='beagu-editorial-card'};foreign.dataset={discoveryPlusRec:'menu'};
 grid.insertBefore(foreign,entities[10].nextElementSibling);
 const writes=grid.writes;reconcile(grid,nodes,true);reconcile(grid,nodes,true);
 assert.equal(nodes.get('compare').parentNode,grid);assert.ok(grid.children.indexOf(foreign)<grid.children.indexOf(nodes.get('compare')));
 assert.equal(grid.writes,writes,'shared slot stays stable');
});
check('topic content contains no survey identifiers or external links',()=>{for(const t of TOPICS)for(const c of topicView(state,t.id).items){assert.equal(/^[a-z-]+\.html$/.test(c.href),true);assert.equal(Object.hasOwn(c,'schoolId'),false);assert.equal(Object.hasOwn(c,'participationCode'),false);}});
console.log(passed+' checks passed');
