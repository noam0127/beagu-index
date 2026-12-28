import releaseContract from './helpers/release-contract.cjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script,createContext} from 'node:vm';
const read=path=>readFileSync(path,'utf8');
const route=read('search-lv2.html');
const html=read('search-lv1.html');
const search=read('js/level-search.js');
const culture=read('js/school-mbti-v1.js');
const api=read('supabase/functions/beagu-level-api/index.ts');
const policy=read('supabase/functions/_shared/release-policy.mjs');

assert.match(route,/location\.replace\(destination\.href\)/,'Lv2 legacy route must redirect to active unified search');
assert.match(route,/search-lv1\.html/);
assert.match(html,/js\/level-search\.js\?v=[a-z0-9-]+/);
const registeredMbti=releaseContract.hasFeature('registeredSchoolMbti',JSON.parse(read('release-candidate.json')).version);
if(registeredMbti){
 assert.match(html,/js\/school-mbti-v1\.js\?v=[a-z0-9-]+/);
 assert.match(culture,/window\.BeaguRegisteredMBTI\.read\(ids\.slice\(i,i\+20\),token\)/);
 if(releaseContract.hasFeature('schoolParticipationHonor',JSON.parse(read('release-candidate.json')).version)){
  assert.match(culture,/g===generation&&!document\.hidden&&token===remembered\(\)/);
  assert.match(culture,/addEventListener\('pagehide',invalidateCache\)/);
  assert.match(culture,/if\(document\.hidden\)invalidateCache\(\)/);
  assert.match(api,/const readHonorHall=createHonorRpcReader\(\{admin,enabled:\(\)=>false\}\)/,'Hall must remain disabled in the participation candidate');
 }else assert.match(culture,/g===generation&&token===remembered\(\)/);
 assert.match(culture,/if\(!r\.edition\|\|edition&&edition!==r\.edition\|\|level&&level!==r\.level\)return/);
}else assert.match(html,/js\/school-mbti-v1\.js\?v=20261118-approved-auto60-v1/);
assert.doesNotThrow(()=>new Script(search));
assert.doesNotThrow(()=>new Script(culture));
assert.match(search,/async function refreshApproved2026OnScreen\(\)/);
assert.match(search,/window\.setInterval\(\(\)=>\{void refreshApproved2026OnScreen\(\)\},60000\)/);
assert.match(search,/document\.visibilityState!=='visible'/);
assert.match(search,/document\.addEventListener\('visibilitychange'/);
assert.match(search,/loadPagePercentiles\(visiblePageSchools,requestId\)/);
if(releaseContract.hasFeature('boundedSchoolReads',JSON.parse(read('release-candidate.json')).version)){assert.match(search,/api\('school',\{schoolId:id,scope:'latest'\},requestId\)/);assert.match(search,/if\(serial!==requestId\|\|!card\.isConnected\|\|!session\)return;/);}else assert.match(search,/api\('school',\{schoolId:id\}\)/);
// Registered-edition 2026 answers are not read from legacy rows.
assert.match(search,/if\(year===2026&&Number\(viewerTier\)<1\)/);
assert.match(search,/Beagu2026ApprovedResults\?\.render\(host,results2026,\{level:viewerTier\}\)/);
assert.match(search,/rows=\(Array\.isArray\(rows\)\?rows:\[\]\)\.filter\(row=>Number\(row\.year\)!==2026\);/);
assert.match(search,/results2026=\[\];\s*latest2026Status='error'/);
assert.match(search,/const sync=approved2026Views\.get\(detail\)/);
assert.match(search,/if\(sync\)sync\(fresh,false\)/);
assert.match(search,/approved2026Views\.get\(detail\)\?\.\(null,true\)/);
assert.doesNotMatch(search,/Preserve the last server-approved result on transient network errors/);
assert.match(search,/\.querySelector\('\.year-tabs button\[data-year="2026"\]\[aria-selected="true"\]'\)/);
assert.match(search,/window\.BeaguSchoolMBTI\.invalidateCache\?\.\(\)/);
if(registeredMbti){
 assert.match(culture,/function invalidateCache\(\)\{generation\+\+;document\.querySelectorAll\('\.beagu-mbti-badge'\)\.forEach\(n=>\{/);
 assert.match(culture,/if\(n\.closest\('\.school-card\[data-access-level="2"\]'\)\)n\.remove\(\)/);
 assert.match(culture,/Number\(c\.dataset\.accessLevel\)===2&&/);
 assert.match(culture,/if\(!still\(\)\|\|level!==2\)return/);
 assert.match(culture,/addEventListener\('beagu:participation-logged-out',invalidateCache\)/);
}else assert.match(culture,/function invalidateCache\(\)\{cache\.clear\(\);\}/);
const manual=releaseContract.hasFeature('manualEditionLv2',JSON.parse(read('release-candidate.json')).version);
if(manual){
 releaseContract.assertEditionReadGate(api,JSON.parse(read('release-info.json')).version);
 assert.ok(api.includes("edited.data.active===true?edited.data.schools?.[id]:null"),'Only the active edition can supply data');
 assert.ok(api.includes("filterEdited2026Results(finalRow?.questions)"),'Every released answer passes the privacy filter');
 assert.ok(api.includes('releaseMetrics(metrics.data||[],catalog.data||[],level,false)'));
 assert.doesNotMatch(api,/beagu_2026_lv2_released_question_results/,'No legacy automatic release fallback');
}else{
 assert.ok(api.includes('releaseMetrics(metrics.data||[],catalog.data||[],level,level>=2&&lv2Approved2026!==null)'), 'Lv2 2026 immediate release must depend on separately verified snapshot');
assert.ok(api.includes("admin.rpc('beagu_2026_lv2_released_question_results'"), 'Lv2 exact snapshot review gate must be server-only');
}
assert.match(api,/rows\.push\(\{year,access_level:year===2026\?1:2/);
assert.match(policy,/approved2026ReleaseIsOldEnough\(r\.approved_at\)/);
assert.match(policy,/RELEASE_DELAY_MS=24\*60\*60\*1000/);
assert.doesNotMatch(search,/beagu_2026_school_coverage|beagu_school_question_aggregates_v2|forms\/d\/e\//,
  'Client refresh must not fetch private form or raw school responses');
const publicSearch=read('search.html');
const report=read('school-report.html');
const compare=read('js/statistics-compare.js');
for(const frontend of [publicSearch,report,compare]){
  assert.match(frontend,/window\.setInterval\(refreshVisible2026,60000\)/);
  assert.match(frontend,/document\.visibilityState!=='visible'/);
  if(frontend===report)assert.match(frontend,/from\('beagu_school_report_yearly'\)/);
  if(frontend===compare)assert.match(frontend,/authRequest\('percentiles',\{schoolIds:requested\},token\)/);
}
assert.match(publicSearch,/async function readPublic2026\(\)\{return new Map\(\);\}/);
assert.match(publicSearch,/locked:true,viewerTier:0/);
assert.doesNotMatch(publicSearch,/\.select\('school_id,percentile'\).*\.eq\('survey_year',2026\)/);
assert.match(report,/state\.years\['2026'\]\.approved=false/);
assert.match(report,/state\.years\['2026'\]\.items=\{\}/);
// The annual status banner is retired. Check the guards on the rendered years and actual answers.
assert.doesNotMatch(report,/id="latestYearMessage"/);
assert.match(report,/function renderYearGrid\(\)\{\s*const host=\$\('historyYears'\);\s*if\(!state\.school\|\|state\.tier<1\)return;/);
assert.match(report,/const isFreeText=state\.selected===2026&&\['Q31','Q50','Q51'\]\.includes\(item\.id\)/);
assert.match(report,/const itemApproved=!isFreeText && \(state\.demo \|\| \(!locked&&\(state\.selected===2026\?state\.tier>=1&&data\?\.serverApproved===true/);
assert.match(report,/const displayedRaw=itemApproved&&data&&typeof data\.display==='string'/);
assert.match(report,/const displayed=displayedRaw&&!window\.BeaguHistoryQuestion\?\.isNonContentOption\(displayedRaw\)&&!window\.BeaguHistoryQuestion\?\.isDisagreementLabel\(displayedRaw\)\?displayedRaw:null/);
if(manual){
 assert.match(report,/if\(!\[1,2\]\.includes\(tier\)\)return \{status:'locked',percentile:null,questions:\[\],items:\{\}\}/);
 assert.match(report,/if\(response\.edited2026!==true\)throw Error\('EDITION_UNAVAILABLE'\)/);
 assert.match(report,/const questions=filter\.filterResults\(response\.schoolQuestionResults2026\)/);
 assert.match(report,/const releasedQuestions=projection\.items/);
}
assert.match(compare,/state\.public2026\.delete\(id\)/);
assert.match(compare,/void loadApprovedSchool\(id,true\)/);
console.log('PASS: legacy Lv2 redirects; visible unified search refreshes 2026 approved-only releases every minute');

// Exercise the real hall adapter and compact validator without a browser or live requests.
assert.match(read('honor-hall.html'),/<html\b[^>]*data-honor-mode="public"/);
const honorModules=read('js/beagu-honor-core-v12310.js')+'\n'+read('js/beagu-honor-compact-v12311.js');
const honorAdapter=read('js/beagu-honor-hall-auth-v12311.js');
const honorToken='a'.repeat(64);
const honorSnapshot={scope:'verified_honor_compact_v1',level:2,editionId:'b'.repeat(64),top:[],selected:null,omittedTies:0};
function hallFixture({mode,schoolId='A000001',level=2,deferred=false,payload=honorSnapshot}={}){
 const events=new Map(),documentEvents=new Map(),timers=new Map();let timerId=0,view='empty';
 const counts={stores:0,tokens:0,verify:0,controllers:0,requests:[],statuses:[],mounted:[]},pending=[];
 const listen=(map,name,fn)=>{if(!map.has(name))map.set(name,[]);map.get(name).push(fn);};
 const dispatch=(map,name,event={})=>{for(const fn of map.get(name)||[])fn(event);};
 const store={getItem(){counts.tokens++;return level?honorToken:'';}};
 const ui={setHallStatus(state){counts.statuses.push(state);view='public';},clearSensitive(){view='cleared';},mountCompact(data){counts.mounted.push(data);view='compact';}};
 const root={location:{search:schoolId?'?school_id='+schoolId:''},BeaguHonorUI:ui,
  addEventListener(name,fn){listen(events,name,fn);},
  BeaguVerifyLevelSession:async()=>{counts.verify++;return new Response(JSON.stringify({level,provisional:false,expires_at:new Date(Date.now()+60000).toISOString()}));},
  fetch:async(url,options)=>{
   assert.equal(url,'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api');
   counts.requests.push(options);
   if(deferred)return new Promise(resolve=>pending.push(resolve));
   return new Response(JSON.stringify(payload));
  },
  URLSearchParams,AbortController,
  setTimeout(fn,ms){const id=++timerId;timers.set(id,{fn,ms});return id;},clearTimeout(id){timers.delete(id);}
 };
 root.window=root;
 root.document={documentElement:{dataset:{honorMode:mode,honorSessionStore:'local'}},readyState:'loading',getElementById:id=>id==='honor-live'?{}:null,addEventListener(name,fn){listen(documentEvents,name,fn);}};
 for(const key of ['localStorage','sessionStorage'])Object.defineProperty(root,key,{get(){counts.stores++;return store;}});
 // Production UI registers these clearing listeners before the adapter.
 for(const event of ['beagu:participation-logged-out','beagu:level-state-change','pagehide'])listen(events,event,ui.clearSensitive);
 new Script(honorModules).runInNewContext(root);
 const compact=root.BeaguHonorCompact;
 root.BeaguHonorCompact={...compact,createController(options){counts.controllers++;return compact.createController(options);}};
 new Script(honorAdapter).runInNewContext(root);
 return {counts,pending,view:()=>view,emit:(name,event)=>dispatch(events,name,event),ready:()=>dispatch(documentEvents,'DOMContentLoaded')};
}
const honorTick=()=>new Promise(resolve=>setImmediate(resolve));
for(const level of [0,1,2]){
 const f=hallFixture({mode:'public',level});
 assert.deepEqual(f.counts.statuses,['checking'],'public hall mounts once before authentication');
 f.ready();f.emit('pageshow',{persisted:false});
 f.emit('beagu:level-state-updated',{detail:{status:String(level),level,provisional:false}});
 await honorTick();
 assert.equal(f.counts.statuses.length,1,'DOMContentLoaded, initial pageshow and badge updates do not duplicate the public mount');
 for(const event of ['beagu:participation-logged-out','beagu:level-state-change']){
  const before=f.counts.statuses.length;f.emit(event);
  assert.equal(f.view(),'public','public panel is restored after the earlier sensitive-content clear');
  assert.equal(f.counts.statuses.length,before+1);
 }
 f.emit('pagehide');const before=f.counts.statuses.length;
 f.emit('beagu:participation-logged-out');f.emit('beagu:level-state-change');f.ready();
 assert.equal(f.view(),'cleared');assert.equal(f.counts.statuses.length,before,'inactive document cannot rebuild the public panel');
 f.emit('pageshow',{persisted:true});
 assert.equal(f.view(),'public');assert.equal(f.counts.statuses.length,before+1,'BFCache restore rebuilds the public panel once');
 assert.equal(f.counts.stores,0);assert.equal(f.counts.tokens,0);assert.equal(f.counts.verify,0);assert.equal(f.counts.controllers,0);assert.equal(f.counts.requests.length,0);assert.equal(f.counts.mounted.length,0);
}
for(const schoolId of ['', 'invalid']){
 const f=hallFixture({mode:'public',schoolId});f.ready();await honorTick();
 assert.deepEqual(f.counts.statuses,['locked']);assert.equal(f.counts.stores,0);assert.equal(f.counts.requests.length,0);
}
const privateHall=hallFixture({mode:undefined});
privateHall.ready();await honorTick();
assert.equal(privateHall.counts.verify,1);assert.equal(privateHall.counts.controllers,1);assert.equal(privateHall.counts.requests.length,1);
assert.deepEqual(JSON.parse(privateHall.counts.requests[0].body),{action:'honor_hall',schoolId:'A000001'});
assert.equal(privateHall.counts.requests[0].headers['X-Beagu-Session'],honorToken);assert.equal(privateHall.counts.mounted.length,1);
const lockedHall=hallFixture({mode:undefined,level:1});lockedHall.ready();await honorTick();
assert.equal(lockedHall.counts.requests.length,0);assert.equal(lockedHall.counts.statuses.at(-1),'locked');
const invalidHall=hallFixture({mode:undefined,payload:{...honorSnapshot,level:1}});invalidHall.ready();await honorTick();
assert.equal(invalidHall.counts.mounted.length,0);assert.equal(invalidHall.counts.statuses.at(-1),'invalid');
const revokedHall=hallFixture({mode:undefined,deferred:true});revokedHall.ready();await honorTick();
assert.equal(revokedHall.counts.requests.length,1);revokedHall.emit('beagu:participation-logged-out');
assert.equal(revokedHall.counts.requests[0].signal.aborted,true);
revokedHall.pending[0](new Response(JSON.stringify(honorSnapshot)));await honorTick();
assert.equal(revokedHall.counts.mounted.length,0,'a late private reply must stay hidden after logout');
console.log('PASS: public hall lifecycle without private storage/verify/fetch; unchanged private authorization, validation and logout cancellation');

// Run the actual public UI, including its DOM callbacks, source caches and hall adapter.
class HonorElement{
 constructor(tag='span',className=''){
  this.tag=tag;this.className=className;this.children=[];this.parentNode=null;this.dataset={};this.attrs={};this.style={};this.handlers=new Map();this.hidden=false;this.attached=false;this.value='';this._text='';
  this.classList={contains:name=>this.className.split(/\s+/).includes(name),add:(...names)=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),...names])].join(' ');}};
 }
 get childNodes(){return this.children;}get firstElementChild(){return this.children[0]||null;}
 get nextElementSibling(){return this.parentNode?.children[this.parentNode.children.indexOf(this)+1]||null;}
 get isConnected(){return this.attached||!!this.parentNode?.isConnected;}
 get textContent(){return this._text+this.children.map(node=>node.textContent).join('');}
 set textContent(value){this._text=String(value);for(const node of this.children)node.parentNode=null;this.children=[];}
 setAttribute(key,value){this.attrs[key]=String(value);}removeAttribute(key){delete this.attrs[key];delete this[key];}
 append(...nodes){for(const node of nodes){node.remove();node.parentNode=this;this.children.push(node);}}
 prepend(node){node.remove();node.parentNode=this;this.children.unshift(node);}
 replaceChildren(...nodes){for(const child of this.children)child.parentNode=null;this.children=[];this._text='';this.append(...nodes);}
 remove(){if(this.parentNode){this.parentNode.children=this.parentNode.children.filter(node=>node!==this);this.parentNode=null;}}
 after(node){const parent=this.parentNode;if(!parent)return;node.remove();node.parentNode=parent;parent.children.splice(parent.children.indexOf(this)+1,0,node);}
 replaceWith(node){this.after(node);this.remove();}
 all(){return this.children.flatMap(node=>[node,...node.all()]);}
 querySelectorAll(selector){
  const direct=selector.startsWith(':scope > ');if(direct)selector=selector.slice(9);
  const attr=selector.match(/^\[data-([a-z-]+)\]$/),key=attr?.[1].replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
  return (direct?this.children:this.all()).filter(node=>key?Object.hasOwn(node.dataset,key):selector.startsWith('.')&&node.classList.contains(selector.slice(1)));
 }
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
 addEventListener(name,fn){if(!this.handlers.has(name))this.handlers.set(name,[]);this.handlers.get(name).push(fn);}
 emit(name,event={}){for(const fn of this.handlers.get(name)||[])fn(event);}
}
const honorDeferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const honorResponse=(data,ok=true)=>({ok,json:async()=>data});
const publicHistoryFixture={schoolIdsByYear:{2023:['A000001','B000002'],2024:['A000001'],2025:['A000001']}};
const publicManualFixture={scope:'public_valid_school_participation_v1',year:2026,status:'complete',revision:'a'.repeat(32),schoolIds:['A000001']};
function publicHonorFixture({hall=false,adapter=true,responses={}}={}){
 const body=new HonorElement('main');body.attached=true;
 const live=hall?new HonorElement('main'):null;if(live)body.append(live);
 const events=new Map(),timers=new Map(),nodes=new Map();let timerId=0;
 if(live)nodes.set('honor-live',live);
 const state={requests:[],privateReads:0,responses:{history:honorResponse(publicHistoryFixture),manual:honorResponse([{participation2026:publicManualFixture}]),directory:honorResponse({rows:[['A000001','가학교'],['B000002','나학교']]}),percentiles:honorResponse({}),...responses}};
 const root={URL,URLSearchParams,AbortController,Map,Set,console,location:{search:hall?'?school_id=A000001':'',href:'https://fixture.test/home.html',origin:'https://fixture.test'},SUPABASE_URL:'https://public.fixture.test',SUPABASE_PUBLISHABLE_KEY:'fixture-public-key',
  addEventListener(name,fn){if(!events.has(name))events.set(name,[]);events.get(name).push(fn);},
  setTimeout(fn,ms){const id=++timerId;timers.set(id,{fn,ms});return id;},clearTimeout(id){timers.delete(id);},
  fetch:async(url,options={})=>{
   const href=String(url),kind=href.includes('public-2023-2025-school-records')?'history':href.includes('/beagu_home_cumulative_stats')?'manual':href.includes('public-compare-school-directory')?'directory':href.includes('public-lv0-percentiles')?'percentiles':'private';
   state.requests.push({kind,options});assert.notEqual(kind,'private','public honor never requests protected endpoints');
   if(kind==='manual'){
    assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');
    assert.deepEqual(Object.keys(options.headers).sort(),['Accept','apikey']);assert.equal(options.headers.apikey,'fixture-public-key');
    const parsed=new URL(href);assert.equal(parsed.searchParams.get('select'),'participation2026:survey_detail_v1->participation2026');assert.equal(parsed.searchParams.get('id'),'eq.1');
   }
   const response=state.responses[kind];if(response instanceof Error)throw response;
   return typeof response==='function'?response(options):response;
  }
 };
 root.window=root;
 root.document={documentElement:{dataset:{honorMode:'public'}},readyState:'complete',hidden:false,visibilityState:'visible',getElementById:id=>nodes.get(id)||null,querySelector:selector=>body.querySelector(selector),querySelectorAll:selector=>body.querySelectorAll(selector),createElement:tag=>new HonorElement(tag),createElementNS:(_ns,tag)=>new HonorElement(tag),addEventListener(){}};
 for(const name of ['localStorage','sessionStorage'])Object.defineProperty(root,name,{get(){state.privateReads++;throw Error('public honor must not read a token store');}});
 const context=createContext(root);
 new Script(read('js/beagu-honor-core-v12310.js')+'\n'+read('js/beagu-honor-ui-v12311.js')+(hall&&adapter?'\n'+honorAdapter:'')).runInContext(context);
 const card=(id='A000001')=>{
  const node=new HonorElement('article','school-card');node.dataset.schoolId=id;node.dataset.accessLevel='0';
  const heading=new HonorElement('h3','school-name'),name=new HonorElement('span','school-name-text');name.textContent=id;heading.append(name);node.append(heading,new HonorElement('div','percentile-panel'));return node;
 };
 return {root,context,state,body,live,nodes,timers,card,ui:root.BeaguHonorUI,count:kind=>state.requests.filter(request=>request.kind===kind).length,emit:(name,event={})=>{for(const fn of events.get(name)||[])fn(event);}};
}
for(const failed of ['history','manual']){
 const f=publicHonorFixture({responses:{[failed]:new Error('fixture offline')}}),card=f.card();f.body.append(card);
 f.ui.historicalCard(card);await honorTick();
 assert.equal(f.count('history'),1);assert.equal(f.count('manual'),1);
 assert.equal(f.ui.publicParticipation('A000001')?.complete??null,failed==='manual'?false:null);
 for(let i=0;i<8;i++){
  f.ui.historicalCard(card); // Same-card hydration and automatic authorized refresh.
  f.ui.authorizedCards([card],0,undefined,{schoolIds:['A000001'],year:2026});
  const item=new HonorElement('li');f.body.append(item);f.ui.historicalList(item,'A000001',0); // A new carousel host is not a query.
  await honorTick();
 }
 assert.equal(f.count('history'),1);assert.equal(f.count('manual'),1,'painting after failure cannot retry');
 assert.equal(await f.ui.loadHistorical(false),failed==='manual');
 f.state.responses[failed]=failed==='history'?honorResponse(publicHistoryFixture):honorResponse([{participation2026:publicManualFixture}]);
 const retry=f.ui.readPublicHistory();assert.equal(f.ui.readPublicHistory(),retry,'concurrent explicit reads share one attempt');
 f.ui.historicalCard(card);await retry;await honorTick();
 assert.equal(f.ui.publicParticipation('A000001').count,4);assert.equal(f.ui.publicParticipation('A000001').complete,true);
 assert.equal(card.querySelector('[data-beagu-participation]').attrs['aria-label'].includes('4개년'),true);
 assert.equal(f.count(failed),2);assert.equal(f.count(failed==='history'?'manual':'history'),1,'successful source is not requested again');
 for(let i=0;i<5;i++)await f.ui.loadHistorical();
 assert.equal(f.count(failed),2);assert.equal(f.state.privateReads,0);assert.equal(f.timers.size,0);
}
{
 const manual=honorDeferred(),f=publicHonorFixture({responses:{history:new Error('history failed first'),manual:()=>manual.promise}});
 const request=f.ui.readPublicHistory();let settled=false;void request.then(()=>{settled=true;},()=>{settled=true;});await honorTick();
 assert.equal(settled,false,'a rejected history source does not release a still-running shared manual read');
 for(let i=0;i<30;i++)assert.equal(f.ui.readPublicHistory(),request);
 assert.equal(f.count('history'),1);assert.equal(f.count('manual'),1);
 manual.resolve(honorResponse([{participation2026:publicManualFixture}]));await assert.rejects(request,/history failed first/);
 f.state.responses.history=honorResponse(publicHistoryFixture);await f.ui.readPublicHistory();
 assert.equal(f.count('history'),2);assert.equal(f.count('manual'),1);
}
for(const response of [honorResponse(null,false),{ok:true,json:async()=>{throw Error('invalid JSON');}},honorResponse([]),honorResponse([{participation2026:{...publicManualFixture,status:'withdrawn'}}])]){
 const f=publicHonorFixture({responses:{manual:response}});await f.ui.loadHistorical();
 assert.equal(f.ui.publicParticipation('A000001').complete,false);
 await honorTick();assert.equal(f.count('manual'),1);
 f.state.responses.manual=honorResponse([{participation2026:publicManualFixture}]);await f.ui.loadHistorical();
 assert.equal(f.ui.publicParticipation('A000001').complete,true);assert.equal(f.count('history'),1);assert.equal(f.count('manual'),2);
}
{
 const f=publicHonorFixture({responses:{manual:({signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('fixture timeout'))))}});
 const first=f.ui.loadHistorical();assert.equal(f.timers.size,1);
 const timer=[...f.timers.values()][0];assert.equal(timer.ms,4500);timer.fn();await first;
 assert.equal(f.timers.size,0);assert.equal(f.ui.publicParticipation('A000001').complete,false);
 f.state.responses.manual=honorResponse([{participation2026:publicManualFixture}]);await f.ui.loadHistorical();
 assert.equal(f.count('history'),1);assert.equal(f.count('manual'),2);
}
{
 const manual=honorDeferred(),f=publicHonorFixture({responses:{manual:()=>manual.promise}}),card=f.card();f.body.append(card);
 f.ui.historicalCard(card);card.dataset.schoolId='B000002';f.ui.historicalCard(card);
 manual.resolve(honorResponse([{participation2026:publicManualFixture}]));await honorTick();
 const badge=card.querySelector('[data-beagu-participation]');assert.ok(badge.href.includes('school_id=B000002'));assert.match(badge.attrs['aria-label'],/1개년/);
 assert.doesNotMatch(badge.attrs['aria-label'],/4개년/,'late school A completion cannot paint over school B');
}
for(const failed of ['history','manual']){
 const f=publicHonorFixture({hall:true,responses:{[failed]:new Error('fixture offline')}});await honorTick();
 assert.equal(f.count('history'),1);assert.equal(f.count('manual'),1);
 if(failed==='manual')assert.match(f.live.textContent,/2026년 공개 기록 미확인/);
 f.state.responses[failed]=failed==='history'?honorResponse(publicHistoryFixture):honorResponse([{participation2026:publicManualFixture}]);
 f.emit('pagehide');f.emit('pageshow',{persisted:true});await honorTick();
 assert.equal(f.ui.publicParticipation('A000001').count,4);assert.doesNotMatch(f.live.textContent,/2026년 공개 기록 미확인/);
 assert.equal(f.count(failed),2);assert.equal(f.count(failed==='history'?'manual':'history'),1);
 f.emit('pagehide');f.emit('pageshow',{persisted:true});await honorTick();assert.equal(f.count(failed),2);assert.equal(f.state.privateReads,0);
}
{
 const f=publicHonorFixture({hall:true,adapter:false,responses:{history:new Error('fixture offline')}});await honorTick();
 assert.equal(f.count('history'),1);assert.equal(f.count('manual'),1,'boot fallback paints once without an immediate retry');
}
{
 const manual=honorDeferred(),f=publicHonorFixture({hall:true,responses:{manual:()=>manual.promise}});
 const old=f.live.querySelector('.beagu-honor-public-hall-slot');f.emit('pagehide');assert.equal(old.isConnected,false);
 manual.resolve(honorResponse([{participation2026:publicManualFixture}]));await honorTick();
 assert.equal(old.childNodes.length,0);assert.equal(f.live.querySelector('[data-beagu-participation]'),null,'a late reply cannot restore the removed hall');
 f.emit('pageshow',{persisted:true});await honorTick();assert.match(f.live.textContent,/4개년/);assert.equal(f.count('manual'),1);
}

// Drive the real home form handler: initial render, data hydration and a fresh submit.
function installHomeSearch(f){
 const form=new HonorElement('form','beagu-home-school-search');f.body.append(form);
 for(const id of ['homeSchoolSearch','homeSchoolResults','homeSchoolCards','homeSchoolResultCount','homeSchoolPager','homeSchoolPrev','homeSchoolNext','homeSchoolPage','homeSchoolProtected']){
  const node=new HonorElement();f.nodes.set(id,node);f.body.append(node);
 }
 const school={school_id:'A000001',school_name:'가학교'};let searches=0;
 f.root.matchMedia=()=>({matches:false});
 f.root.supabaseClient={from:()=>{const query={};for(const method of ['select','eq','ilike','order'])query[method]=()=>query;query.range=async()=>{searches++;return {data:[school],count:1,error:null};};return query;}};
 f.root.BeaguPublic={buildIndex:()=>new Map(),values:()=>[]};
 f.root.BeaguPublicSchoolBasics2026={load:async()=>({}),render(){}};
 f.root.BeaguSchoolSearchCard={createCard:school=>({card:f.card(school.school_id),open:new HonorElement('a')}),percentiles:()=>new HonorElement('div','percentile-panel'),updateRecordedYears(){}};
 new Script(read('js/beagu-home-school-search-v1.js')).runInContext(f.context);
 f.nodes.get('homeSchoolSearch').value='가학교';
 return {submit:()=>form.emit('submit',{preventDefault(){},isTrusted:true}),searches:()=>searches};
}
for(const failed of ['history','manual']){
 const f=publicHonorFixture({responses:{[failed]:new Error('fixture offline')}}),home=installHomeSearch(f);
 home.submit();await honorTick();assert.equal(home.searches(),1);assert.equal(f.count('history'),1);assert.equal(f.count('manual'),1);
 const first=f.nodes.get('homeSchoolCards').firstElementChild;
 if(failed==='manual')assert.match(first.querySelector('[data-beagu-participation]').attrs['aria-label'],/2026 미확인/);
 f.state.responses[failed]=failed==='history'?honorResponse(publicHistoryFixture):honorResponse([{participation2026:publicManualFixture}]);
 home.submit();await honorTick();assert.equal(home.searches(),2);
 const current=f.nodes.get('homeSchoolCards').firstElementChild;assert.notEqual(current,first);assert.equal(first.isConnected,false);
 assert.match(current.querySelector('[data-beagu-participation]').attrs['aria-label'],/4개년/);
 assert.equal(f.count(failed),2);assert.equal(f.count(failed==='history'?'manual':'history'),1);assert.equal(f.count('percentiles'),1);
}
{
 const percentiles=honorDeferred(),f=publicHonorFixture({responses:{manual:new Error('fixture offline'),percentiles:()=>percentiles.promise}}),home=installHomeSearch(f);
 home.submit();await honorTick();assert.equal(home.searches(),1);
 assert.match(f.nodes.get('homeSchoolCards').firstElementChild.querySelector('[data-beagu-participation]').attrs['aria-label'],/2026 미확인/);
 f.state.responses.manual=honorResponse([{participation2026:publicManualFixture}]);home.submit();await honorTick();
 assert.match(f.nodes.get('homeSchoolCards').firstElementChild.querySelector('[data-beagu-participation]').attrs['aria-label'],/4개년/,'recovered honor must paint while the separate percentile file is still pending');
 assert.equal(f.count('history'),1);assert.equal(f.count('manual'),2);assert.equal(f.count('percentiles'),1);
 percentiles.resolve(honorResponse({}));await honorTick();assert.equal(f.count('manual'),2,'late percentile hydration cannot retry honor again');
}

// Execute the existing search entry/hydration functions against the real honor UI.
const honorPiece=(source,start,end)=>{const a=source.indexOf(start),b=source.indexOf(end,a);assert.ok(a>=0&&b>a,start);return source.slice(a,b);};
const protectedHistory=honorPiece(search,'  function loadHistoricalPresence()','  const loaded = fetch(');
const protectedSearch=honorPiece(search,'  let activeSearch=null;','  // Poll only');
const anonymousHistory=honorPiece(publicSearch,'  function loadPublicParticipation()','    let percentileIndex');
const anonymousSearch=honorPiece(publicSearch,'  async function loadSchools(','  schoolTab.addEventListener(');
function installSearchEntry(f,protectedMode){
 const host=new HonorElement('div');f.body.append(host);
 const state={school:{school_id:'A000001',school_name:'가학교'},paints:[],hydrates:[],requests:0,errors:[]};
 f.root.BeaguRegionExplore={sync(){},loading(){},error(){state.errors.push('search error');}};
 const paint=list=>{state.paints.push(list.map(row=>row.school_id));host.replaceChildren();for(const row of list){const card=f.card(row.school_id);card.dataset.accessLevel=protectedMode?'2':'0';host.append(card);f.ui.historicalCard(card);}};
 const body=`
  const window=fixture.root,document=window.document,results=host,performance={now:()=>0};
  const console={warn(){},error:error=>state.errors.push(error)};
  let page=0,mode='school',sortDirection='asc',serial=0,searchSerial=0,viewerTier=2,authGeneration=1,session='fixture-token',key='session';
  let visiblePageSchools=[],visibleSchools=[],historicalPresenceByYear={},publicParticipationByYear={},public2026=new Map(),current2026=new Map();
  let publicStaticAvailable=true,publicLoadError=false,percentileStaticLoaded=true,percentileLoadError=false;
  const LIMIT=20,PAGE_SIZE=20,SORTS=new Set(),sortAllowed=()=>true,checkedRankPage=value=>value;
  const searchInput={value:'가학교'},regionSelect={value:''},officeSelect={value:''},publicSort={value:'address'},resultCount={},pager={},searchPanel={hidden:false};
  const nodes={searchInput,regionSelect,officeSelect,regionSort:publicSort,resultCount,pager,searchPanel,results};
  const $=id=>nodes[id],localStorage={getItem:()=>session},memberKey='beagu-member-login-session-v2',storedToken=()=>localStorage.getItem(key)||localStorage.getItem(memberKey)||'',loaded=Promise.resolve(),basicsReady=Promise.resolve(),percentileReady=Promise.resolve();
  const api=async action=>{assert.equal(action,'ranked_schools');state.requests++;return {schools:[state.school],total:1};};
  const supabaseClient={from:()=>{const query={};for(const name of ['select','eq','ilike','order'])query[name]=()=>query;query.range=async()=>{state.requests++;return {data:[state.school],count:1,error:null};};return query;}};
  const render=paint,renderSchools=paint,refreshCardAuxiliary=()=>{};
  const refreshCardPublicData=(list,request)=>{assert.equal(request,serial);state.hydrates.push(list.map(row=>row.school_id));for(const card of host.children)fixture.ui.historicalCard(card,historicalPresenceByYear);};
  const readPublic2026=async()=>new Map();
  ${protectedMode?protectedHistory+'\n'+protectedSearch:anonymousHistory+'\n'+anonymousSearch}
  return {run:(retry=true)=>${protectedMode?'search':'loadSchools'}(true,false,retry),select:id=>{state.school={school_id:id,school_name:id};searchInput.value=id;}};
 `;
 const api=new Function('fixture','host','state','paint','assert',body)(f,host,state,paint,assert);
 return {...api,host,state};
}
for(const protectedMode of [false,true])for(const failed of ['history','manual']){
 const f=publicHonorFixture({responses:{[failed]:new Error('fixture offline')}}),entry=installSearchEntry(f,protectedMode);await honorTick();
 await entry.run(false);await honorTick(); // Initial URL/authenticated redraw must reuse the first attempt.
 assert.equal(entry.state.errors.length,0);assert.equal(f.count('history'),1);assert.equal(f.count('manual'),1);
 f.state.responses[failed]=failed==='history'?honorResponse(publicHistoryFixture):honorResponse([{participation2026:publicManualFixture}]);
 await entry.run();await honorTick();assert.equal(entry.state.errors.length,0);
 assert.match(entry.host.querySelector('[data-beagu-participation]').attrs['aria-label'],/4개년/);
 assert.equal(f.count(failed),2);assert.equal(f.count(failed==='history'?'manual':'history'),1);
 await entry.run(false);await honorTick();assert.equal(f.count(failed),2,'automatic authenticated redraw cannot restart a completed attempt');
}
{
 const f=publicHonorFixture({responses:{manual:new Error('fixture offline')}}),entry=installSearchEntry(f,true);await honorTick();
 const delayed=honorDeferred();f.state.responses.manual=()=>delayed.promise;
 await entry.run();entry.select('B000002');await entry.run();assert.equal(f.count('manual'),2);
 delayed.resolve(honorResponse([{participation2026:publicManualFixture}]));await honorTick();
 assert.deepEqual(entry.state.hydrates,[['B000002']],'only the current search receives delayed public hydration');
 const badge=entry.host.querySelector('[data-beagu-participation]');assert.ok(badge.href.includes('B000002'));assert.match(badge.attrs['aria-label'],/1개년/);
}
// Real public hall: a confirmed 2026 absence promotes the next distinct participation medal.
for(const goal of [
 {count:0,cls:'certificate',label:'📜 역대참여율훈장 · 상장 받으러 가기'},
 {count:1,cls:'bronze',label:'🥉 역대참여율훈장 · 동메달 받으러 가기'},
 {count:2,cls:'silver',label:'🥈 역대참여율훈장 · 은메달 받으러 가기'},
 {count:3,cls:'gold',label:'🥇 역대참여율훈장 · 금메달 받으러 가기'}
]){
 const years={2023:goal.count>=1?['A000001']:[],2024:goal.count>=2?['A000001']:[],2025:goal.count>=3?['A000001']:[]};
 const manual={...publicManualFixture,schoolIds:['B000002']};
 const f=publicHonorFixture({hall:true,responses:{history:honorResponse({schoolIdsByYear:years}),manual:honorResponse([{participation2026:manual}])}});
 await honorTick();
 const cta=f.live.querySelector('.honor-next-medal-cta');
 assert.ok(cta,'next medal CTA at '+goal.count+' years');
 assert.equal(cta.textContent,goal.label);
 assert.ok(cta.classList.contains('honor-next-medal-'+goal.cls));
 assert.equal(cta.href,'/go/survey/');assert.equal(cta.target,'_blank');assert.equal(cta.rel,'noopener noreferrer');
 assert.match(f.live.textContent,/2026년 공개 참여 기록이 아직 확인되지 않았습니다/);
 assert.equal(f.ui.publicParticipation('A000001').count,goal.count);
 assert.equal(f.ui.publicParticipation('A000001').complete,true);
 assert.equal(f.count('history'),1);assert.equal(f.count('manual'),1,'no extra network calls for CTA');
 const badge=f.live.querySelector('[data-beagu-participation]');assert.ok(badge);
 assert.equal(badge.classList.contains('honor-sprout'),goal.count===0);
 if(goal.count===0){
  assert.equal(badge.textContent,'🌱');
  assert.equal(f.live.querySelector('.honor-sprout-game-cta').href,'teacher-volleyball.html?school_id=A000001');
 }else assert.equal(f.live.querySelector('.honor-sprout-game-cta'),null);
 f.emit('pagehide');f.emit('pageshow',{persisted:true});await honorTick();
 assert.equal(f.live.querySelectorAll('.honor-next-medal-cta').length,1,'BFCache rebuild has one CTA');
}
// 2026 participation always suppresses promotion, even if it is the school's ONLY year.
for(const historicalCount of [0,1,2,3]){
 const historical={2023:historicalCount>=1?['A000001']:[],2024:historicalCount>=2?['A000001']:[],2025:historicalCount>=3?['A000001']:[]};
 const f=publicHonorFixture({hall:true,responses:{history:honorResponse({schoolIdsByYear:historical}),manual:honorResponse([{participation2026:publicManualFixture}])}});
 await honorTick();
 const participation=f.ui.publicParticipation('A000001');
 assert.equal(participation.complete,true);
 assert.equal(participation.count,historicalCount+1);
 assert.ok(participation.years.includes(2026));
 assert.equal(f.live.querySelector('.honor-next-medal-cta'),null,'2026 participant must never see promotion: historical '+historicalCount);
 assert.equal(f.live.querySelectorAll('.honor-next-medal-cta').length,0);
 assert.equal(f.count('history'),1);assert.equal(f.count('manual'),1,'no extra network reads for 2026 participant');
 f.emit('pagehide');f.emit('pageshow',{persisted:true});await honorTick();
 assert.equal(f.live.querySelector('.honor-next-medal-cta'),null,'no reappearance after BFCache restore');
}
{
 const f=publicHonorFixture({hall:true,responses:{manual:new Error('public participation certificate unavailable')}});
 await honorTick();assert.equal(f.ui.publicParticipation('A000001').complete,false);
 assert.equal(f.live.querySelector('.honor-next-medal-cta'),null,'unknown 2026 status must not be treated as absent');
}
// Verified zero-year schools get only the plain sprout; invalid or incomplete records never do.
{
 const history=honorResponse({schoolIdsByYear:{2023:[],2024:[],2025:[]}});
 const f=publicHonorFixture({responses:{history,manual:honorResponse([{participation2026:{...publicManualFixture,schoolIds:['B000002']}}])}});
 const a=f.card('A000001'),b=f.card('B000002'),unknown=f.card('Z999999');f.body.append(a,b,unknown);
 for(const node of [a,b,unknown])f.ui.historicalCard(node);
 await honorTick();
 const marker=a.querySelector('[data-beagu-participation]');
 assert.equal(marker.textContent,'🌱');assert.ok(marker.classList.contains('honor-sprout'));
 assert.match(marker.href,/school_id=A000001/);
 assert.equal(b.querySelector('[data-beagu-participation]').classList.contains('honor-sprout'),false);
 assert.equal(unknown.querySelector('[data-beagu-participation]'),null);
 assert.equal(f.count('directory'),1,'all zero-year cards share a single directory read');
 f.ui.installPublicHistory({schoolIdsByYear:{2023:[],2024:[],2025:[],2026:['A000001','B000002']},publicParticipation2026:{scope:publicManualFixture.scope,year:2026,status:'complete',revision:'b'.repeat(32)}});
 f.ui.historicalCard(a);
 assert.ok(a.querySelector('[data-beagu-participation]').classList.contains('honor-certificate'));
 assert.equal(a.querySelector('.honor-sprout'),null,'first public participation replaces sprout');
}
{
 const f=publicHonorFixture({responses:{history:honorResponse({schoolIdsByYear:{2023:[],2024:[],2025:[]}}),manual:new Error('unknown 2026')}});
 const card=f.card();f.body.append(card);f.ui.historicalCard(card);await honorTick();
 assert.equal(card.querySelector('.honor-sprout'),null);
 assert.equal(f.count('directory'),0);
}
for(const page of ['home.html','search.html','search-lv1.html','school-report.html','honor-hall.html','region-honor-hall.html','arcade-history.html','teacher-run.html','teacher-volleyball.html']){
 const source=read(page);
 const key='20261215-season-r1';
 assert.equal(source.split('js/beagu-honor-ui-v12311.js?v='+key+'"').length,2,page+' has exactly one recovered UI asset');
 releaseContract.normalizeScriptCacheKey(source,'js/beagu-honor-ui-v12311.js',key);
}
console.log('PASS: real public honor caches, bounded explicit recovery, BFCache, home/anonymous/protected search hydration and stale-view guards');
