'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../js/beagu-culture-magazine-v1.js'),'utf8');
class Element {
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attrs={};this._text='';this.hidden=false;this.value='';this.className='';}
 set textContent(v){this._text=String(v);this.children=[];}
 get textContent(){return this._text+this.children.map(c=>typeof c==='string'?c:c.textContent).join(' ');}
 append(...v){this.children.push(...v);}
 prepend(...v){this.children.unshift(...v);}
 replaceChildren(...v){this.children=v;this._text='';}
 get lastElementChild(){return this.children.at(-1);}
 get childElementCount(){return this.children.filter(c=>typeof c!=='string').length;}
 addEventListener(){}
 setAttribute(k,v){this.attrs[k]=v;}
 getAttribute(k){return this.attrs[k];}
 get classList(){return{add(){}};}
}
const elements=new Map();
const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
const d={getElementById:get,querySelector:()=>new Element(),querySelectorAll:()=>[],createElement:t=>new Element(t),createTextNode:v=>String(v)};
const ctx=vm.createContext({document:d,URL,Intl,console,crypto:require('node:crypto').webcrypto,localStorage:{getItem(){return null},setItem(){}},navigator:{},window:{}});
vm.runInContext(src.replace('void init();','globalThis.t={state,renderRow,metaText,countText,metricCompare,validatedMetrics,sorted,safeSource,sourceLink,cmsOriginalUrls,cmsConclusion,cmsNormalize,cmsCategory,exactDate,editorialDate,studyDetail,cmsRender,refreshMetrics};'),ctx);
const t=ctx.t;
function all(node,p){return (p(node)?[node]:[]).concat(...node.children.filter(c=>typeof c!=='string').map(c=>all(c,p)));}
const base=(id,kind='report')=>({id,kind,boardKind:kind,title:'공개 글',posted_at:'2026-12-01'});
test('zero, negative, missing counts not conflated, no invented guide statistics; metric sort unknown below zero',()=>{
 t.state.counts={r001:{views:0,hearts:0},r002:{views:15,hearts:8},r003:{views:-2,hearts:-2}};
 assert.equal(t.countText(base('r001'),'views'),'0');
 assert.equal(t.countText(base('r003'),'views'),'미확인');
 assert.equal(t.countText(base('r004'),'views'),'미확인');
 assert.match(t.renderRow(base('r001')).textContent,/조회 0 좋아요 0/);
 assert.match(t.renderRow(base('r003')).textContent,/조회 미확인 좋아요 미확인/);
 assert.doesNotMatch(t.renderRow(base('g','guide')).textContent,/조회|좋아요/);
 assert.ok(t.metricCompare(base('r001'),base('r003'),'views')<0);
 assert.ok(t.metricCompare(base('r002'),base('r001'),'views')<0);
 assert.ok(t.metricCompare(base('r003'),base('r001'),'views')>0);
});
test('reject malformed count records and never import unrequested keys',()=>{
 const got=t.validatedMetrics(['r001','r002','r003'],{r001:{views:0,hearts:0},r002:{views:-1,hearts:2},r003:{views:'12',hearts:2},r099:{views:9,hearts:9}});
 assert.deepEqual(Object.keys(got),['r001']);
 assert.equal(got.r001.views,0);
});
test('editorial and publication dates are both correct and malformed dates are not shown',()=>{
 const row=t.renderRow({...base('r001'),editorial_date:'2027-01-01'});
 assert.match(row.textContent,/발행 2026\. 12\. 1\./);
 assert.match(row.textContent,/편집 기준 2027\. 1\. 1\./);
 assert.doesNotMatch(t.renderRow({...base('r001'),editorial_date:'2026-02-30'}).textContent,/편집 기준/);
 assert.doesNotMatch(t.renderRow({...base('r001'),editorial_date:'2026-12-01'}).textContent,/편집 기준/);
});
test('external static list uses verified conclusion, source date, safe source link',()=>{
 const item={...base('ext-one','study'),publisher:'공식 기관',source_date:'2025-05-01',source_url:'https://example.org/source',conclusion:'검증한 결론',teaser:'일반 소개'};
 const row=t.renderRow(item);
 assert.match(row.textContent,/검증한 결론/);
 assert.match(row.textContent,/원자료 발표 2025\. 5\. 1\./);
 const a=all(row,e=>e.tagName==='A'&&e.textContent==='원문 보기')[0];
 assert.equal(a.href,'https://example.org/source');
 assert.equal(a.rel,'noopener noreferrer');
 assert.equal(t.safeSource('https://user:pw@example.org'),'');
 assert.equal(t.safeSource('http://example.org'),'');
 assert.equal(t.safeSource('javascript:alert(1)'),'');
});
test('CMS extracts only explicit original conclusion sections and rejects unsafe original links',()=>{
 assert.equal(t.cmsConclusion('## 내용\n근거\n## 결론\n근거가 있는 결론\n## 방법\n원래 방법'),'근거가 있는 결론');
 assert.equal(t.cmsConclusion('## 내용\n근거만 있다'),'');
 assert.deepEqual(Array.from(t.cmsOriginalUrls('원문 https://example.org/a\n원문 https://u:p@bad.org\n원문 javascript:alert(1)')),['https://example.org/a']);
 const doc=t.cmsNormalize({issue:31,title:'[외부 연구] 테스트',published_at:'2026-12-30T07:00:00.000Z',body:'본문',source:'자료',limitations:'한계'},31,true);
 assert.equal(doc.posted_at,'2026-12-30');
 assert.equal(doc.body,'본문');
 assert.throws(()=>t.cmsNormalize({issue:31,title:'금지',published_at:'2026-12-30T07:00:00.000Z'},31,true));
});
test('static detail uses original source then actual conclusion and leaves missing conclusion unavailable',async()=>{
 t.state.available=false;
 t.state.study=[{...base('ext-one','study'),type:'외부 연구',source_title:'가',publisher:'기관',source_url:'https://example.org/source',source_date:'2025',conclusion:'검증된 결론',conclusion_basis:'공식 초록',teaser:'설명'}];
 await t.studyDetail('ext-one');
 let article=get('culture-detail').children[0];
 assert.equal(article.children.findIndex(e=>e.className==='culture-source culture-source-top')+1,article.children.findIndex(e=>e.className==='culture-research-conclusion'));
 let result=all(article,e=>e.className==='culture-research-conclusion')[0];
 assert.match(result.textContent,/검증된 결론/);
 t.state.study[0].conclusion='';
 await t.studyDetail('ext-one');
 article=get('culture-detail').children[0];
 result=all(article,e=>e.className==='culture-research-conclusion')[0];
 assert.match(result.textContent,/아직 등록되지 않았습니다/);
});

test('unprefixed published CMS titles stay discoverable',()=>{assert.equal(t.cmsCategory({title:'학교 이야기'}),'report');assert.equal(t.cmsCategory({title:'[외부 연구] 비교 연구'}),'study');});
