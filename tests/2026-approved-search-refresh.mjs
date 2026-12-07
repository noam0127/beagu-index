import releaseContract from './helpers/release-contract.cjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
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
if(manual){
 assert.match(report,/state\.tier>=1&&Object\.values\(current\.items/);
 assert.match(report,/if\(!\[1,2\]\.includes\(tier\)\)return \{status:'locked',percentile:null,questions:\[\],items:\{\}\}/);
 assert.match(report,/if\(response\.edited2026!==true\)throw Error\('EDITION_UNAVAILABLE'\)/);
 assert.match(report,/const questions=filter\.filterResults\(response\.schoolQuestionResults2026\)/);
 assert.match(report,/const releasedQuestions=projection\.items/);
}else assert.match(report,/state\.tier>=1&&Object\.values\(current\.items/);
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
