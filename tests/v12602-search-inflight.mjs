import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync('js/level-search.js','utf8');
const home=readFileSync('js/beagu-home-school-search-v1.js','utf8');
const wrap=src.slice(src.indexOf('  let activeSearch=null;'),src.indexOf('  async function searchFresh(reset,entry)'));
const setup=new Function('state',`
 let authGeneration=0,viewerTier=2,mode='school',page=0,serial=0,session='token',key='session',sortDirection='asc';
 const localStorage={getItem:()=>state.token};
 const $=id=>({value:state[id]||''});
 function searchFresh(reset,entry){++serial;state.calls++;return new Promise(resolve=>state.pending.push({resolve,entry}));}
 ${wrap}
 return {search,changeAuth:()=>{authGeneration++;session='next';},changeMode:v=>{mode=v;},invalidate:()=>{serial++;}};
`);
const state={token:'token',searchInput:'학교',calls:0,pending:[]};
const api=setup(state);
const a=api.search(true),b=api.search(true,true);
assert.equal(a,b);assert.equal(state.calls,1);assert.equal(state.pending[0].entry.explicitEnter,true);
state.searchInput='다른 학교';const c=api.search(true);assert.notEqual(c,a);assert.equal(state.calls,2);
state.pending[0].resolve();await a;
assert.equal(api.search(true),c,'old completion must not clear current search');
state.pending[1].resolve();await c;
const d=api.search(true);assert.notEqual(d,c);assert.equal(state.calls,3,'completed protected responses are never reused');
api.changeAuth();state.token='next';const e=api.search(true);assert.notEqual(e,d);assert.equal(state.calls,4);
api.changeMode('region');state.regionSelect='부산';state.officeSelect='교육지원청';state.regionSort='address';
const f=api.search(true);assert.equal(api.search(true),f);assert.equal(state.calls,5);
state.officeSelect='다른 교육지원청';const g=api.search(true);assert.notEqual(g,f);assert.equal(state.calls,6);
api.invalidate();const i=api.search(true);assert.notEqual(i,g);assert.equal(state.calls,7);
for(const item of state.pending)item.resolve();await Promise.all([d,e,f,g,i]);
const find=home.slice(home.indexOf('function find(q,p,size)'),home.indexOf('async function findFresh(q,p,size)'));
const publicState={calls:0,pending:[]};
const publicFind=new Function('state',`const searchInFlight=new Map();function findFresh(){state.calls++;return new Promise(resolve=>state.pending.push(resolve));} ${find} return find;`)(publicState);
const x=publicFind('학교',0,20);assert.equal(publicFind('학교',0,20),x);assert.equal(publicState.calls,1);
const y=publicFind('학교',1,20);assert.notEqual(x,y);assert.equal(publicState.calls,2);
publicState.pending[0]();await x;
const z=publicFind('학교',0,20);assert.notEqual(z,x);assert.equal(publicState.calls,3);
publicState.pending[1]();publicState.pending[2]();await Promise.all([y,z]);
console.log('PASS R3 in-flight search coalescing, explicit submission, scope isolation and fresh completion');
