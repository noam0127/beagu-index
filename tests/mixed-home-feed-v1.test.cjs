'use strict';
const assert=require('node:assert/strict');
const {CONTENT,enabled,isEntity,plan,reconcile}=require('../js/beagu-mixed-home-feed-v1.js');
let passed=0;
function check(name,fn){fn();passed++;console.log('PASS '+name);}
const state={ready:'1',mode:'all',query:'0',input:''};
check('only ready, all, no query',()=>assert.equal(enabled(state),true));
for(const [key,value] of [['ready','0'],['mode','school'],['mode','region'],['query','1'],['input','강릉'],['ready',undefined]])check('hide '+key+'='+value,()=>assert.equal(enabled({...state,[key]:value}),false));
check('whitespace is not a search',()=>assert.equal(enabled({...state,input:'  '}),true));
for(const [n,ids] of [[0,[]],[4,[]],[5,['report']],[10,['report']],[11,['report','compare']],[17,['report','compare','method']],[23,['report','compare','method','play']],[1000,['report','compare','method','play']],[-1,[]],[5.5,[]]])check('plan '+n,()=>assert.deepEqual(plan(n).map(x=>x.id),ids));
check('all content routes are existing internal pages',()=>assert.deepEqual(CONTENT.map(x=>x.href),['culture-reports.html','statistics.html','methodology.html','games.html']));
check('exclude protected search/hidden/unknown cards',()=>{assert.equal(isEntity({dataset:{unifiedSource:'search'}}),false);assert.equal(isEntity({dataset:{unifiedSource:'school'},hidden:true}),false);assert.equal(isEntity({dataset:{}}),false);assert.equal(isEntity({dataset:{unifiedSource:'region'}}),true);});
function fixture(count){
 const grid={children:[],writes:0,insertBefore(n,b){if(n===b)throw Error('self insert');if(n.parentNode)n.remove();const at=b===null?this.children.length:this.children.indexOf(b);if(at<0)throw Error('missing anchor');this.children.splice(at,0,n);n.parentNode=this;this.writes++;}};
 function node(id,source){const n={id,dataset:source?{unifiedSource:source}:{},hidden:false,parentNode:null,get nextElementSibling(){const p=this.parentNode;return p?p.children[p.children.indexOf(this)+1]||null:null;},remove(){const p=this.parentNode;if(p){p.children.splice(p.children.indexOf(this),1);this.parentNode=null;p.writes++;}},contains(x){return x===this.focus;}};return n;}
 const entities=Array.from({length:count},(_,i)=>node('e'+(i+1),i%2?'region':'school'));
 for(const n of entities)grid.insertBefore(n,null);
 const nodes=new Map(CONTENT.map(c=>[c.id,node(c.id)]));
 return {grid,entities,nodes,node};
}
check('editorials interleave without reordering or cloning entity nodes',()=>{const {grid,entities,nodes}=fixture(23);reconcile(grid,nodes,true);assert.deepEqual(grid.children.filter(isEntity),entities);for(const c of CONTENT)assert.equal(entities[c.after-1].nextElementSibling,nodes.get(c.id));});
check('observer rerun is idempotent',()=>{const {grid,nodes}=fixture(23);reconcile(grid,nodes,true);const writes=grid.writes;reconcile(grid,nodes,true);assert.equal(grid.writes,writes);});
check('search removes only editorial nodes and restores exact order',()=>{const {grid,entities,nodes}=fixture(23);reconcile(grid,nodes,true);reconcile(grid,nodes,false);assert.deepEqual(grid.children,entities);});
check('lazy-load changes restore slots with same node identity',()=>{const {grid,entities,nodes,node}=fixture(11);reconcile(grid,nodes,true);const n=node('new','school');grid.insertBefore(n,entities[0]);reconcile(grid,nodes,true);assert.equal(grid.children.filter(isEntity)[4].nextElementSibling,nodes.get('report'));assert.equal(grid.children.filter(isEntity)[10].nextElementSibling,nodes.get('compare'));assert.equal(grid.children.filter(x=>x===nodes.get('report')).length,1);});
check('focused editorial is not moved by lazy load',()=>{const {grid,entities,nodes,node}=fixture(11);reconcile(grid,nodes,true);const card=nodes.get('report');card.focus={};const prev=entities[4];grid.insertBefore(node('new','school'),entities[0]);reconcile(grid,nodes,true,card.focus);assert.equal(prev.nextElementSibling,card);reconcile(grid,nodes,true,null);assert.equal(grid.children.filter(isEntity)[4].nextElementSibling,card);});
check('unrelated and search nodes preserved',()=>{const {grid,nodes,node}=fixture(5);const x=node('search','search');grid.insertBefore(x,null);reconcile(grid,nodes,true);reconcile(grid,nodes,false);assert.equal(x.parentNode,grid);});
check('shrinking entity set removes excess cards',()=>{const {grid,entities,nodes}=fixture(11);reconcile(grid,nodes,true);for(let i=5;i<11;i++)entities[i].remove();reconcile(grid,nodes,true);assert.equal(nodes.get('compare').parentNode,null);assert.equal(nodes.get('report').parentNode,grid);});
console.log(passed+' checks passed');
