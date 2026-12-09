
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const snapshot=JSON.parse(read('data/regional-culture-stories-v1.json'));
const source=read('js/beagu-regional-stories-v2.js');
function setup(){
 const nodes={};let requests=0,resolve;
 class E{
  constructor(tag){this.tag=tag;this.hidden=false;this.children=[];this.textContent='';this.attrs={};this.value='';}
  set id(id){nodes[id]=this;this._id=id;}get id(){return this._id;}
  setAttribute(k,v){this.attrs[k]=v;}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}
 }
 for(const id of ['regionSelect','regionPanel'])nodes[id]=new E('div');
 const window={};
 vm.runInNewContext(source,{window,document:{getElementById:id=>nodes[id],createElement:tag=>new E(tag)},fetch:()=>{requests++;return new Promise(r=>{resolve=r})},encodeURIComponent,Intl});
 const api=window.BeaguRegionalStories;
 const select=region=>{nodes.regionSelect.value=region;api.sync()};
 return {nodes,api,select,requests:()=>requests,finish:data=>resolve({ok:true,json:async()=>data})};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const x=setup();
x.select('');assert.equal(x.requests(),0);x.select('강원');x.select('서울');assert.equal(x.requests(),1);x.finish(snapshot);await flush();
const flatten=e=>[e.textContent,...e.children.flatMap(flatten)].join(' ');
let card=x.nodes.beaguRegionalStoriesPreview;assert.match(flatten(card),/기록에서 발견한 서울의 모습/);assert.doesNotMatch(flatten(card),/기록에서 발견한 강원의 모습/);
for(const region of snapshot.regions){
 x.select(region.region);await flush();card=x.nodes.beaguRegionalStoriesPreview;
 assert.equal(card.hidden,false);
 assert.ok(flatten(card).includes('기록에서 발견한 '+region.region+'의 모습'));
 assert.ok(card.children.some(n=>n.href==='survey.html?region='+encodeURIComponent(region.region)+'#tc-region-map-title'));
 for(const story of [...region.profileStories.slice(0,2),...region.stories.slice(0,2)]){assert.ok(flatten(card).includes(story.title));assert.ok(flatten(card).includes(story.evidence));}
 const children=card.children;x.api.sync();assert.equal(card.children,children);
}
assert.equal(x.requests(),1);
x.select('재외한국학교');assert.equal(card.hidden,true);assert.equal(card.children.length,0);
x.select('강원');await flush();x.nodes.regionPanel.hidden=true;x.api.sync();assert.equal(card.hidden,true);
x.nodes.regionPanel.hidden=false;x.api.sync();await flush();assert.equal(card.hidden,false);
x.select('');assert.equal(card.hidden,true);
const y=setup();y.select('부산');y.finish({...snapshot,scope:'wrong'});await flush();assert.match(flatten(y.nodes.beaguRegionalStoriesPreview),/잠시 불러오지 못했어요/);
for(const p of ['search.html','search-lv1.html','survey.html']){const html=read(p);assert.ok(html.includes('beagu-regional-stories-v2.js?v=regional-preview-20261209'));}
const survey=read('js/beagu-history-participation-v12802.js');assert.ok(survey.includes("new URLSearchParams(window.location.search).get('region')"));assert.ok(survey.includes('window.BeaguRegionalStories'));
console.log('regional preview: 17 provinces, same public dataset, lazy single request, race/reset/overseas/error and deep links passed');
