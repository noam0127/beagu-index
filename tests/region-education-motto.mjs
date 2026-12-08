import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../js/beagu-region-explore-v11510.js',import.meta.url),'utf8');
const nodes={};
class Element{
  constructor(tag){this.tag=tag;this.dataset={};this.children=[];this.attrs={};this.hidden=false;this.value='';this.listeners={};}
  set id(v){nodes[v]=this;this._id=v;}get id(){return this._id;}
  setAttribute(k,v){this.attrs[k]=v;}append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}addEventListener(k,f){this.listeners[k]=f;}
}
for(const id of ['regionSelect','officeSelect','regionPanel','beaguRegionSelection'])nodes[id]=new Element('div');
const r=nodes.regionSelect,o=nodes.officeSelect;
r.selectedOptions=[{textContent:''}];o.selectedOptions=[{textContent:''}];
const window={};
vm.runInNewContext(source,{window,document:{getElementById:id=>nodes[id],createElement:tag=>new Element(tag)}});
const sync=()=>window.BeaguRegionExplore.sync();
const select=(value)=>{r.value=value;r.selectedOptions=[{textContent:value}];sync();};
select('');assert.equal(nodes.beaguEducationMotto,undefined);
const codes='서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ');
const found={};
for(const code of codes){select(code);const b=nodes.beaguEducationMotto;assert.equal(b.hidden,false);assert.equal(b.dataset.region,code);assert.equal(b.children.length,3);assert.match(b.children[2].href,/^https:\/\//);assert.match(b.children[0].textContent,/교육청 · (슬로건|교육비전)$/);assert.ok(b.children[1].textContent.length>2);found[code]=b.children[1].textContent;}
assert.equal(found.광주,found.전남);
select('강원');const b=nodes.beaguEducationMotto,children=b.children;
o.value='강릉';o.selectedOptions=[{textContent:'강릉'}];sync();assert.equal(b.children,children);assert.equal(b.children[1].textContent,'모두가 빛나는 강원교육');
select('재외한국학교');assert.equal(b.hidden,true);assert.equal(b.children.length,0);
select('북구');assert.equal(b.hidden,true);
select('서울');assert.equal(b.hidden,false);select('');assert.equal(b.hidden,true);
assert.equal(nodes.regionPanel.children.length,1);
for(const path of ['search.html','search-lv1.html']){const html=fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');assert.ok(html.includes('beagu-region-explore-v11510.js?v=region-motto-20261209'));assert.ok(html.includes('beagu-region-explore-v11510.css?v=region-motto-20261209'));}
console.log('region motto: 17 keys, merged office, district invariance, hide/reset, unique banner, both search pages passed');
