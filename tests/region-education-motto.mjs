import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../js/beagu-region-explore-v11510.js',import.meta.url),'utf8');
const nodes={};
class Element{
  constructor(tag){this.tag=tag;this.dataset={};this.children=[];this.attrs={};this.hidden=false;this.value='';this.listeners={};this.textContent='';}
  set id(v){nodes[v]=this;this._id=v;}get id(){return this._id;}
  setAttribute(k,v){this.attrs[k]=v;}append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}removeAttribute(k){delete this.attrs[k];delete this[k];}addEventListener(k,f){this.listeners[k]=f;}
}
for(const id of ['regionSelect','officeSelect','regionPanel','beaguRegionSelection'])nodes[id]=new Element('div');
const r=nodes.regionSelect,o=nodes.officeSelect;
r.selectedOptions=[{textContent:''}];o.selectedOptions=[{textContent:''}];
const window={BeaguRegionalStories:{headline:async region=>'특징 '+region}};
vm.runInNewContext(source,{window,document:{getElementById:id=>nodes[id],createElement:tag=>new Element(tag)}});
const sync=()=>window.BeaguRegionExplore.sync();
const select=(value)=>{r.value=value;r.selectedOptions=[{textContent:value}];sync();};
select('');assert.equal(nodes.beaguEducationMotto,undefined);
const codes='서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ');
const found={};
const expectedLeaders={"서울":["정근식",2],"부산":["김석준",7],"대구":["강은희",1],"인천":["도성훈",4],"광주":["김대중",17],"대전":["오석진",15],"울산":["조용식",3],"세종":["강미애",16],"경기":["안민석",9],"강원":["강삼영",12],"충북":["윤건영",6],"충남":["이병도",13],"전북":["천호성",14],"전남":["김대중",5],"경북":["임종식",8],"경남":["권순기",10],"제주":["고의숙",11]};
for(const code of codes){select(code);const b=nodes.beaguEducationMotto;assert.equal(b.hidden,false);assert.equal(b.dataset.region,code);assert.equal(b.tag,'a');assert.equal(b.children.length,2);assert.equal(b.children[0].className,'beagu-region-feature');assert.equal(b.children[1].className,'beagu-region-motto');assert.ok(b.children[1].textContent.length>2);assert.ok(!b.children[1].textContent.includes('공식 출처'));assert.equal(b.href,'survey.html?region='+encodeURIComponent(code)+'#tc-region-stories');const motto=b.children[1];const [name,rank]=expectedLeaders[code];assert.equal(motto.children.length,2);assert.equal(motto.children[0].className,'beagu-region-leader');assert.equal(motto.children[0].textContent,name+' 교육감');assert.equal(motto.children[1].className,'beagu-region-rank');assert.equal(motto.children[1].textContent,'2026 배구지수 전국 '+rank+'위');assert.ok(motto.children[1].title.includes('2026-12-10'));found[code]=motto.textContent;}
assert.equal(found.광주,found.전남);
select('강원');const b=nodes.beaguEducationMotto,children=b.children;
// All, Gangneung and Chuncheon use the same province-level motto.
for(const [office,label] of [['','전체 교육지원청'],['강원특별자치도강릉교육지원청','강릉'],['강원특별자치도춘천교육지원청','춘천']]){
  o.value=office;o.selectedOptions=[{textContent:label}];sync();
  assert.equal(b.hidden,false);assert.equal(b.dataset.region,'강원');assert.equal(b.children,children);
  assert.equal(b.children[1].textContent,'모두가 빛나는 강원교육');
  assert.equal(b.children[1].children[0].textContent,'강삼영 교육감');assert.equal(b.children[1].children[1].textContent,'2026 배구지수 전국 12위');
  assert.equal(nodes.beaguRegionSelection.textContent,'강원 · '+label);
}
select('재외한국학교');assert.equal(b.hidden,true);assert.equal(b.children.length,0);assert.equal(b.href,undefined);
select('북구');assert.equal(b.hidden,true);
select('서울');assert.equal(b.hidden,false);select('');assert.equal(b.hidden,true);
assert.equal(nodes.regionPanel.children.length,1);
for(const path of ['search.html','search-lv1.html']){const html=fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');assert.ok(html.includes('beagu-region-explore-v11510.js?v=region-leaders-20261210'));assert.ok(html.includes('beagu-region-explore-v11510.css?v=region-leaders-20261210'));}
const css=fs.readFileSync(new URL('../styles/beagu-region-explore-v11510.css',import.meta.url),'utf8');
const mottoStyle=css.split('/* Compact regional headline and official motto:')[1];assert.ok(mottoStyle.includes('var(--court-subtle'));assert.ok(mottoStyle.includes('var(--court-accent'));assert.ok(mottoStyle.includes('padding:4px 8px'));assert.ok(mottoStyle.includes('font-size:14px'));assert.ok(!/text-shadow|box-shadow|linear-gradient|animation:/.test(mottoStyle));
console.log('region motto: 17 keys, merged office, district invariance, hide/reset, unique banner, both search pages passed');
