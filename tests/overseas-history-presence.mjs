import assert from 'node:assert/strict';
import fs from 'node:fs';
import {runInNewContext,Script} from 'node:vm';

const read=path=>fs.readFileSync(path,'utf8');
const source=JSON.parse(read('data/public-2023-2025-school-records-v2.json'));
const overseas2024=[
 '9900001','9900005','9900006','9900007','9900008','9900010',
 '9900012','9900013','9900015','9900016','9900017','9900018',
 '9900019','9900020','9900021','9900028','9900034'
];
const overseas2025=['9900015','9900016','9900020','9900027'];
assert.deepEqual(source.schoolIdsByYear['2023'].filter(id=>/^9900\d{3}$/.test(id)),[]);
assert.deepEqual(source.schoolIdsByYear['2024'].filter(id=>/^9900\d{3}$/.test(id)),overseas2024);
assert.deepEqual(source.schoolIdsByYear['2025'].filter(id=>/^9900\d{3}$/.test(id)),overseas2025);

for(const year of ['2023','2024','2025']){
 const ids=source.schoolIdsByYear[year];
 assert.ok(Array.isArray(ids));
 assert.equal(new Set(ids).size,ids.length,year+' must not contain duplicate school IDs');
 assert.ok(ids.every(id=>/^[A-Z0-9]{7}$/.test(id)),year+' contains invalid ID');
}
assert.deepEqual(source.overseas_20261120.byYear,{'2024':17,'2025':4});
assert.equal(source.overseas_20261120.percentilesUnchanged,true);
assert.equal(source.overseas_20261120.sourceResponseValuesNotIncluded,true);
assert.deepEqual(Object.keys(source.schoolIdsByYear).sort(),['2023','2024','2025']);
assert.ok(!JSON.stringify(source).includes('validRows'),'public history file must never contain response counts');

const lv0=read('search.html'),lv1=read('js/level-search.js');
const markup=read('search-lv1.html');
const api=read('supabase/functions/beagu-level-api/index.ts');
for(const file of [lv0,lv1]){
 assert.ok(file.includes('window.BeaguHonorUI.readPublicHistory()'));
 assert.ok(file.includes('BeaguSchoolSearchCard.updateRecordedYears'));
 assert.ok(file.includes('recordedYears:'));
}
assert.match(lv1,/historicalPresenceByYear\[y\]\?\.has\(String\(school\.school_id\)\)/);
assert.match(lv1,/showDetails\(detail,data\.rows,school,data\.schoolQuestionModes/);
assert.ok(markup.includes('school-participation'));
assert.match(api,/OWNER_AUTHORIZED_CLOSED_CHOICE/);
assert.match(api,/schoolQuestionModes=\[\.\.\.modeIndex\.values\(\)\]/);
assert.match(api,/\.eq\('school_id',id\)\.eq\('review_status','OWNER_AUTHORIZED_CLOSED_CHOICE'\)/);

// Exercise the actual card builder and detail-selection code without a browser,
// fixtures with response counts, network calls or additional dependencies.
class Element{
 constructor(tag='div'){
  this.tagName=tag;this.className='';this.children=[];this.dataset={};this.attributes={};this.style={};this.handlers={};this.hidden=false;this.parentNode=null;this.attached=false;this.text='';
  this.classList={contains:name=>this.className.split(/\s+/).includes(name),add:name=>{this.className+=' '+name;},toggle:(name,on)=>{const parts=new Set(this.className.split(/\s+/).filter(Boolean));if(on)parts.add(name);else parts.delete(name);this.className=[...parts].join(' ');}};
 }
 set textContent(value){this.text=String(value);this.children=[];}
 get textContent(){return this.text+this.children.map(x=>x.textContent).join('');}
 get childNodes(){return this.children;}
 get isConnected(){return this.attached||!!this.parentNode?.isConnected;}
 append(...children){for(const child of children){child.parentNode=this;this.children.push(child);}}
 prepend(...children){for(const child of children)child.parentNode=this;this.children.unshift(...children);}
 replaceChildren(...children){for(const child of this.children)child.parentNode=null;this.children=[];this.text='';this.append(...children);}
 setAttribute(name,value){this.attributes[name]=String(value);}
 getAttribute(name){return this.attributes[name]??null;}
 removeAttribute(name){delete this.attributes[name];}
 addEventListener(name,fn){this.handlers[name]=fn;}
 focus(){}
 scrollIntoView(){}
 matches(selector){return selector.startsWith('.')&&this.classList.contains(selector.slice(1));}
 querySelectorAll(selector){return this.children.flatMap(child=>[...(child.matches?.(selector)?[child]:[]),...(child.querySelectorAll?.(selector)||[])]);}
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 closest(selector){return this.matches(selector)?this:this.parentNode?.closest(selector)||null;}
}
const document={createElement:tag=>new Element(tag),createTextNode:text=>{const n=new Element('#text');n.textContent=text;return n;}};
const window={};
const cardSource=read('js/school-search-card-v1.js');
runInNewContext(cardSource,{window,document});
const ui=window.BeaguSchoolSearchCard;
const every=node=>[node,...node.children.flatMap(every)];
const byClass=(node,name)=>every(node).filter(n=>n.classList.contains(name));
const bars=node=>every(node).filter(n=>n.attributes.role==='progressbar');
for(const tier of [0,1,2]){
 const panel=ui.percentiles({publicValues:[null,null,null],recordedYears:[2024],viewerTier:tier,locked:tier===0});
 assert.equal(bars(panel).length,0,'presence must not invent a score or progress bar');
 if(tier===0){assert.equal(panel.dataset.displayYear,'2024');assert.ok(panel.textContent.includes('조사 기록 있음'));}
 else assert.equal(byClass(panel,'glory-score')[0].textContent,'백분위 없음');
 if(tier===2){const year=byClass(panel,'glory-year-row').find(n=>n.dataset.year==='2024');assert.equal(byClass(year,'glory-year-value')[0].textContent,'조사 기록 있음');}
 assert.equal(panel.dataset.publishedYears,'','presence must not be counted as a published percentile');
}
const zero=ui.percentiles({publicValues:[null,0,null],recordedYears:[2024],viewerTier:2});
assert.equal(byClass(zero,'glory-score')[0].textContent,'0.0%');
assert.ok(bars(zero).every(n=>n.attributes['aria-valuenow']==='0'));
const failed=ui.percentiles({publicValues:[],recordedYears:[2024],viewerTier:2,publicError:true});
assert.equal(byClass(failed,'glory-score')[0].textContent,'불러오기 실패');
const unavailable=ui.percentiles({publicValues:[],recordedYears:[2026,'invalid'],viewerTier:0,locked:true});
assert.equal(unavailable.dataset.publishedYears,'');assert.ok(!unavailable.textContent.includes('조사 기록 있음'),'public record flags cannot disclose 2026');

const tick=()=>new Promise(resolve=>setImmediate(resolve));
const showSource=lv1.slice(lv1.indexOf('  function showDetails('),lv1.indexOf('  async function readSchoolDetail('));
assert.ok(showSource.includes('function preferredYear()'));
function detailFixture({presence={},modes=[],scope='history',year='',latestStatus,historyRead,presenceReady=Promise.resolve(),published2026=false,results2026=[]}={}){
 const id='9900001',host=new Element();host.attached=true;
 const card=new Element();card.className='school-card';card.attached=true;card.append(host);
 const drawn=[];
 const make=(tag,cls,text)=>{const n=new Element(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;};
 const context={window:{},location:{search:year?'?year='+year:''},URLSearchParams,Set,Map,WeakMap,
  serial:1,authGeneration:1,session:'fixture',key:'session',localStorage:{getItem:()=>context.session},
  YEARS:[2023,2024,2025,2026],historicalPresenceByYear:presence,historicalPresenceReady:presenceReady,
  current2026:new Map(published2026?[[id,{status:'published',value:50}]]:[]),approved2026Views:new WeakMap(),
  loaded:Promise.resolve(),asPublicPercentiles:()=>[null,null,null],valid2026:n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100,
  make,yearlyPercentileHistory:()=>make('section','beagu-yearly-percentiles'),
  renderYear:(_host,selected)=>drawn.push(selected),loadGeographyComparisons:()=>Promise.resolve(null),
  api:async()=>historyRead?historyRead():{rows:[],schoolQuestionModes:modes,historyStatus:'OK'},loggedOut:()=>{throw Error('Unexpected logout');}
 };
 runInNewContext(showSource,context);
 context.showDetails(host,[],{school_id:id,sido_standard:'재외한국학교'},modes,[],results2026,2,{scope,latestStatus});
 const tabs=()=>host.querySelectorAll('.year-tabs')[0].children;
 return {context,host,drawn,selected:()=>Number(tabs().find(n=>n.attributes['aria-selected']==='true').dataset.year),choose:y=>tabs().find(n=>Number(n.dataset.year)===y).handlers.click()};
}
const mode2024={year:2024,questionId:'Q01',modeOption:'① 전혀 그렇지 않다'};
let detail=detailFixture({modes:[mode2024]});
await tick();assert.equal(detail.selected(),2024,'approved historical modes need no percentile');
detail=detailFixture({presence:{2024:new Set(['9900001'])},scope:'latest',modes:[mode2024]});
await tick();assert.equal(detail.selected(),2024,'latest-only response uses the public historical index');
detail=detailFixture({presence:{2024:new Set(['9900001']),2025:new Set(['9900001'])}});
await tick();assert.equal(detail.selected(),2025,'newest historical record wins');
detail=detailFixture({presence:{2024:new Set(['9900001'])},published2026:true});
await tick();assert.equal(detail.selected(),2026,'a signed current result stays first');
detail=detailFixture({presence:{2024:new Set(['9900001'])},published2026:true,latestStatus:'UNAVAILABLE'});
await tick();assert.equal(detail.selected(),2024,'an unavailable latest read cannot resurrect a cached 2026 result');
detail=detailFixture({presence:{2024:new Set(['9900001'])},year:2023});
await tick();assert.equal(detail.selected(),2023,'explicit year navigation stays selected');
let finishHistory;
const pendingHistory=new Promise(resolve=>{finishHistory=resolve;});
detail=detailFixture({scope:'latest',historyRead:()=>pendingHistory});
detail.choose(2023);finishHistory({rows:[],schoolQuestionModes:[mode2024],historyStatus:'OK'});
await tick();assert.equal(detail.selected(),2023,'late history cannot override the user-selected year');
let finishPresence;
const delayedPresence=new Promise(resolve=>{finishPresence=resolve;}),presence={};
detail=detailFixture({presence,presenceReady:delayedPresence});
presence[2024]=new Set(['9900001']);finishPresence();
await tick();assert.equal(detail.selected(),2024,'late public history corrects an untouched default');

const readDetailSource=lv1.slice(lv1.indexOf('  async function readSchoolDetail('),lv1.indexOf('  function render(list,'));
function readFixture(latestError,{current=()=>true,historyError=null,beforeHistory=()=>{}}={}){
 const calls=[],context={api:async(_action,payload)=>{calls.push(payload.scope);if(payload.scope==='latest'){if(latestError)throw latestError;return {scope:'latest',schoolQuestionResults2026:[]};}beforeHistory();if(historyError)throw historyError;return {scope:'history',rows:[],schoolQuestionModes:[mode2024],historyStatus:'OK'};}};
 runInNewContext(readDetailSource,context);return {calls,read:()=>context.readSchoolDetail('9900001',1,current)};
}
let f=readFixture(Object.assign(Error('EDITED_DATA_UNAVAILABLE'),{status:503}));
const history=await f.read();assert.deepEqual(f.calls,['latest','history']);assert.equal(history.latestStatus,'UNAVAILABLE');assert.equal(history.schoolQuestionModes.length,1);assert.equal(history.schoolQuestionResults2026.length,0);
for(const denial of [Object.assign(Error('DENIED'),{status:401}),Object.assign(Error('DENIED'),{status:403}),Object.assign(Error('REVOKED'),{unauthorized:true}),Object.assign(Error('STALE'),{stale:true})]){
 f=readFixture(denial);await assert.rejects(f.read());assert.deepEqual(f.calls,['latest'],'authorization and stale failures cannot fall back');
}
f=readFixture(Error('LATEST_FAILED'),{current:()=>false});await assert.rejects(f.read());assert.deepEqual(f.calls,['latest'],'collapsed or superseded detail must not request history');
let current=true;
f=readFixture(Error('LATEST_FAILED'),{current:()=>current,beforeHistory:()=>{current=false;}});
await assert.rejects(f.read(),error=>error.stale===true);
f=readFixture(Error('LATEST_FAILED'),{historyError:Object.assign(Error('REVOKED'),{unauthorized:true})});await assert.rejects(f.read(),error=>error.unauthorized===true);
f=readFixture(null);await f.read();assert.deepEqual(f.calls,['latest'],'successful latest read does not duplicate history work');
assert.doesNotThrow(()=>new Script(lv1));assert.doesNotThrow(()=>new Script(cardSource));
console.log('PASS: overseas history index, truthful scoreless cards, actual available-year selection, explicit/user selection preservation, and signed history recovery without auth bypass');
