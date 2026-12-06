import releaseContract from './helpers/release-contract.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {catalog} from '../supabase/functions/_shared/questionnaire-2026.mjs';
import {publicQuestionResults} from '../supabase/functions/_shared/results-2026.mjs';

const read=path=>fs.readFileSync(path,'utf8');
const search=read('js/level-search.js');
const compare=read('js/statistics-compare.js');
const report=read('school-report.html');
const view=read('js/2026-approved-question-results.js');
const api=read('supabase/functions/beagu-level-api/index.ts');
const manual=releaseContract.hasFeature('manualEditionLv2',JSON.parse(read('release-candidate.json')).version);
const lv1Release=read('supabase/migrations/20261120213000_beagu_2026_publication_basis_fail_closed.sql');
const lv2Release=read('supabase/migrations/20261121100000_beagu_2026_lv2_immediate_approved.sql');

for(const source of [search,compare,view])assert.doesNotThrow(()=>new vm.Script(source));
assert.match(search,/approved2026Views=new WeakMap\(\)/);
assert.match(search,/latest2026Status='error'/);
assert.match(search,/results2026=\[\]/);
assert.match(search,/if\(currentYear===2026\)choose\(2026\)/);
assert.match(search,/approved2026Views\.get\(detail\)\?\.\(null,true\)/);
assert.match(search,/if\(sync\)sync\(null,true\)/);
assert.match(search,/if\(year===2026 && loadStatus==='error'\)/);
assert.match(search,/if\(sync\)sync\(fresh,false\)/);
assert.doesNotMatch(search,/Preserve the last server-approved result on transient network errors/);
assert.match(compare,/requested\.forEach\(id=>\{\s*state\.public2026\.delete\(id\);\s*state\.public2026Checked\.delete\(id\);\s*state\.public2026Error\.add\(id\);/);
assert.match(compare,/cached\.items\[2026\]=\{\}/);
assert.match(compare,/cached\.summaries\[2026\]=\[\]/);
assert.match(compare,/if\(epoch!==state\.authEpoch\|\|token!==state\.sessionToken\)return/);
// A failed signed recheck must clear protected 2026 state on both full and latest-only reads.
assert.match(report,/\}catch\(error\)\{\s*if\(serial!==state\.reportSerial\|\|String\(state\.school\?\.school_id\)!==id\|\|state\.tier!==requested\|\|state\.authToken!==requestToken\|\|remembered\(\)!==requestToken\)return;\s*clearHonorMembership\(\);/);
assert.match(report,/state\.tier=0;clearTierItems\(\);tierUI\(\);render\(\)/);
assert.match(report,/else\{\s*state\.facilityResults=\[\];\s*state\.yearLookupError=true;[\s\S]*?state\.years\['2026'\]\.items=\{\}/);
assert.match(report,/state\.years\['2026'\]\.items=\{\};\s*state\.years\['2026'\]\.percentile=null;state\.years\['2026'\]\.commonPercentile=null;\s*state\.years\['2026'\]\.approved=false;\s*state\.approvedSummary\['2026'\]=\[\];\s*render\(\)/);
assert.match(read('search-lv1.html'),/js\/level-search\.js\?v=[A-Za-z0-9-]+/);
assert.match(read('statistics.html'),releaseContract.compare(JSON.parse(read('release-candidate.json')).version,'v1.29.08.00')>=0?/js\/statistics-compare\.js\?v=1290800-r2"/:releaseContract.compare(JSON.parse(read('release-candidate.json')).version,'v1.23.09')>=0?/js\/statistics-compare\.js\?v=12309-session"/:releaseContract.hasFeature('representativePrivacy',JSON.parse(read('release-candidate.json')).version)?/js\/statistics-compare\.js\?v=representative-v2(?:-[A-Za-z0-9]+)*"/:/js\/statistics-compare\.js\?v=11205-privacy-deferred/);
for(const publicSource of [search,compare,report,view])
  assert.doesNotMatch(publicSource,/응답 1건 학교|1건이라도 공개/);
assert.match(api,/'Cache-Control':'no-store'/);
if(manual){
 releaseContract.assertEditionReadGate(api,JSON.parse(read('release-candidate.json')).version);
 assert.match(api,/if\(!\[1,2\]\.includes\(tier\)\)return await sendSchoolProfiles\(\{\},\{\}\)/);
 assert.doesNotMatch(api,/beagu_2026_lv2_released_question_results/);
}else{
 assert.match(api,/level===2&&Array.isArray\(lv2Approved2026\)/);
assert.match(api,/admin\.rpc\('beagu_2026_lv2_released_question_results'/);
}
for(const release of [lv1Release,lv2Release]){
  assert.match(release,/r\.approval_status='APPROVED'/);
  assert.match(release,/b\.review_status='VERIFIED'/);
  assert.match(release,/q\.value->>'id' not in \('Q31','Q51'\)/);
}

// A confirmed, approved N=1 single-choice value is semantically identical to
// that one teacher's selection. Never call it anonymous solely because the
// response count is omitted. Release authorization remains a separate gate.
const q01=catalog.Q01;
const single={id:'Q01',row:-1,valid:1,invalid:0,counts:q01.options.map((_,i)=>i===0?1:0),minutes_sum:0};
const released=publicQuestionResults([single,{...single,id:'Q31'},{...single,id:'Q51'}]);
assert.equal(released.length,1);
assert.deepEqual(released[0].values,[q01.options[0]]);
assert.equal(Object.hasOwn(released[0],'counts'),false);
assert.equal(Object.hasOwn(released[0],'school_response_rows'),false);
assert.equal(released.some(x=>['Q31','Q51'].includes(x.questionId)),false);

// Dynamic browser renderer regression: even if stale values are supplied by
// a caller, an unavailable approval recheck must show NO old Q01 answer.
const start=search.indexOf('  function renderYear(');
const stop=search.indexOf('  function metricValue(',start);
assert.ok(start>0&&stop>start);
class Node{
  constructor(tag,cls='',value=''){
    this.tag=tag;this.className=cls;this.textContent=String(value);
    this.children=[];this.handlers={};
  }
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=[...items];}
  addEventListener(type,cb){this.handlers[type]=cb;}
  setAttribute(){}
}
const make=(tag,cls,text)=>new Node(tag,cls,text??'');
const draw=new Function('window','make','BeaguDetailGroups','addRow',
  'metricValue','api','loggedOut','renderHistoricalBenchmarks',
  search.slice(start,stop)+'\nreturn renderYear;'
)({},make,{},()=>{},()=>'',async()=>({}),()=>{},()=>{});
const host=new Node('div');
draw(host,2026,[{year:2026,access_level:1,summary:{metrics:[{
  key:'Q01',label:'stale secret',value:100,unit:'점'
}]}}],null,'ABC1234',[],null,null,'error',[],[{
  questionId:'Q01',row:-1,values:[q01.options[0]]
}],2);
const all=[host,...host.children.flatMap(x=>[x,...x.children])];
assert.equal(all.some(x=>x.className==='beagu-approved-section'),false);
assert.equal(all.some(x=>x.className==='beagu-question-block'),false);
assert.ok(all.some(x=>x.className==='beagu-year-error'));
assert.ok(all.some(x=>x.className==='year-2026-button'));
assert.ok(!JSON.stringify(host).includes('stale secret'));
assert.ok(!JSON.stringify(host).includes(q01.options[0]));
const lv1=new Node('div');draw(lv1,2026,[],null,'ABC1234',[],null,null,'error',[],[],1);assert.ok(JSON.stringify(lv1).includes('beagu-year-error'));assert.ok(JSON.stringify(lv1).includes('year-2026-button'));assert.ok(!JSON.stringify(lv1).includes('beagu-question-block'));
console.log('PASS: Lv1 and Lv2 2026 caches fail closed');

// Automatic opening must not bypass the school visibility tier or exception hold.
const autoSql=read('supabase/2026-auto-opening-v1.sql');
const cultureApi=read('supabase/functions/beagu-school-culture-v1/index.ts');
assert.match(autoSql,/where p_level=2 and cardinality/);
assert.match(autoSql,/'auto_lv1',0/);
if(manual){
 assert.match(api,/tier>verifiedTier/);
 assert.match(api,/level>verifiedLevel/);
 assert.doesNotMatch(api,/beagu_2026_released_question_results|beagu_2026_percentile_v13_values|beagu_2026_level_school_published/);
 const editedSql=read('supabase/2026-edited-upload-v11209.sql');
 assert.match(editedSql,/p_level=2/);
 assert.match(editedSql,/beagu_2026_civic_publication_hold h where h.school_id=r.school_id and h.active/);
 assert.match(editedSql,/d.decision='REVOKE'/);
 if(releaseContract.hasFeature('registeredSchoolMbti',JSON.parse(read('release-candidate.json')).version)){
  // v1.31.04: school MBTI and axis details require a verified Lv.2 session.
  assert.match(cultureApi,/if\(sessionError\|\|!session\|\|Number\(session.access_level\)<1\|\|/);
  assert.match(cultureApi,/const digest=await sha256\(raw\)/);
  assert.match(cultureApi,/if\(Number\(session\.access_level\)!==2\)return send\(origin,\{error:'LEVEL_REQUIRED'\},403\)/);
  assert.ok(cultureApi.indexOf("if(Number(session.access_level)!==2)return send")<cultureApi.indexOf('const result=await getEditedMbti'));
  assert.match(cultureApi,/getEditedMbti\(\{tokenHash:digest,schoolIds:body\.schoolIds,rpc:/);
  assert.match(cultureApi,/if\(!result\)return send\(origin,\{error:'DATA_UNAVAILABLE'\},503\)/);
  assert.doesNotMatch(cultureApi,/beagu_release_metrics_v2|beagu_2026_level_released_school_ids/);
  const {getEditedMbti}=await import('../supabase/functions/_shared/mbti-edited-transaction.mjs');
  const hash='a'.repeat(64), schoolId='ABC1234',edition='2026:2:1';
  const valid={status:'published',schoolId,year:2026,edition,type:'ISFP',asOf:'2026-12-04',axes:[{key:'Q14',value:-1},{key:'Q15',value:-1},{key:'Q16',value:1},{key:'Q17',value:1}],raw:'PROTECTED',questions:[single]};
  const call=async(data,error=null)=>getEditedMbti({tokenHash:hash,schoolIds:[schoolId],rpc:async(name,args)=>{assert.equal(name,'beagu_2026_edited_mbti_read_r6e');assert.deepEqual(args,{p_token_sha256:hash,p_ids:[schoolId]});return {data,error};}});
  const ready=(level,value=valid)=>({status:'ready',level,edition,values:{[schoolId]:value}});
  const result=await call(ready(2));
  assert.equal(result.values[schoolId].type,'ISFP');
  assert.equal(Object.hasOwn(result.values[schoolId],'axes'),true);
  assert.doesNotMatch(JSON.stringify(result),/PROTECTED|questions|raw/);
  for(const data of [null,ready(0),ready(1),ready(3)])assert.equal(await call(data),null);
  const {createRequire}=await import('node:module');
  const require=createRequire(import.meta.url);
  const chip=require('../js/mbti-chip.js'),transport=require('../js/mbti-registered-transport-v12307.js');
  for(const level of [0,1]){
   assert.deepEqual(chip.state(level,valid),{kind:'locked',label:'Lv.2',type:null});
   assert.equal(transport.parse(ready(level),[schoolId]).level,0);
   assert.deepEqual(Object.keys(transport.parse(ready(level),[schoolId]).values),[]);
  }
  assert.equal(chip.state(2,valid).type,'ISFP');
  assert.equal(transport.parse(ready(2),[schoolId]).values[schoolId].type,'ISFP');
  assert.equal(chip.state(2,null).kind,'pending');
  assert.equal(await call(ready(2),{code:'offline'}),null);
  assert.deepEqual(await call({status:'not_registered'}),{status:'not_registered'});
  for(const value of [{status:'not_published'},{...valid,edition:'2026:1:1'},{...valid,schoolId:'DEF5678'},{...valid,type:'INVALID'}]){
   assert.deepEqual((await call(ready(2,value))).values[schoolId],{status:'not_published'});
  }
  assert.deepEqual((await call(ready(2,{...valid,axes:[]}))).values[schoolId],{status:'not_published'});
  assert.equal(await getEditedMbti({tokenHash:'invalid',schoolIds:[schoolId],rpc:async()=>{throw Error('must not call');}}),null);
 }else{
  assert.match(cultureApi,/if\(Number\(session.access_level\)!==2\)return send/);
  assert.match(cultureApi,/releasedIds.filter\(\(id:string\)=>!hiddenIds.includes\(id\)\)/);
 }
 // Verified 2023 9·4 participation is a Lv.2 school fact, not a public survey response.
 assert.ok(api.includes("['district_housing_price_mean','september_participation_rate'].includes(fact_key)?2:"));
 assert.ok(api.includes("if(k==='september_participation_rate'&&(level!==2||y!==2025||Number(fact.source_year)!==2023||unit!=='%'||fact.fact_value==null||n>100))continue;"));
 assert.ok(report.includes("if(['district_housing_price_mean','september_participation_rate'].includes(metric.factKey)&&requested!==2)continue;"));
 assert.ok(api.includes("if(includeSeptember&&tier!==2)return send({error:'ACCESS_DENIED'},403,origin)"));
 assert.ok(api.includes(".eq('survey_year',2025).eq('source_year',2023).eq('unit','%').eq('review_status','APPROVED').limit(40)"));
 assert.ok(api.includes("if(housingIds.length||includeSeptember)"));
 assert.ok(search.includes("const includeSeptember=viewerTier===2&&(includeHousing||"));
 assert.ok(search.includes("dataset.beaguSeptemberState!=='resolved'"));
 assert.ok(search.includes("if(!batchCurrent())return;"));
 assert.ok(search.includes("if(viewerTier!==2||card.dataset.accessLevel!=='2')return;"));
 const begin=api.indexOf('  const verifiedLevel=Number(session.access_level);'),end=api.indexOf('  const [legacy,metrics,catalog,curated2025]',begin);
 assert.ok(begin>0&&end>begin);
 const geography=releaseContract.hasFeature('editionBoundGeography',JSON.parse(read('release-candidate.json')).version);
 const bounded=releaseContract.hasFeature('boundedSchoolReads',JSON.parse(read('release-candidate.json')).version);
 // The 2026 read moved after the historical queries and final session check.
 // Execute both real authorization blocks, preserving denial and fallback assertions.
 const lateBegin=api.indexOf('  const latestSession=await check(req);',end);
 const lateEnd=api.indexOf('  const finalRow=',lateBegin);
 if(bounded)assert.ok(lateBegin>end&&lateEnd>lateBegin,'final authorization/read block missing');
 const gateSource=api.slice(begin,end)+(bounded?api.slice(lateBegin,lateEnd):'');
 const executeGate=new Function('session','body','admin','send','origin','id','check','req','return (async()=>{'+gateSource+';return {level,edited};})()');
 const runGate=(session,body,admin,send,origin,id,latest=session)=>executeGate(session,body,admin,send,origin,id,async()=>latest,{});
 for(const scenario of [
  {verified:0,view:1,denied:true},{verified:1,view:2,denied:true},{verified:1,view:1,active:true,schools:{ABC1234:{percentile:82.34}}},{verified:2,view:1,active:true,schools:{}},{verified:1,view:1,error:true},
  {verified:2,view:2,active:true,schools:{ABC1234:{percentile:82.34}}},
  {verified:2,view:2,active:true,schools:{}},{verified:2,view:2,active:false,schools:{}},{verified:2,view:2,error:true}
 ]){
  const calls=[];const admin={rpc:async(name,params)=>{calls.push([name,params]);assert.equal(name,geography&&scenario.view===2?'beagu_2026_school_geography_read_v1':'beagu_2026_edited_read_v1');if(geography&&scenario.view===2)assert.deepEqual(params,{p_school_id:'ABC1234'});else assert.deepEqual(params,{p_ids:['ABC1234'],p_level:scenario.view});return scenario.error?{data:null,error:{message:'fixture'}}:{data:{active:scenario.active,schools:scenario.schools},error:null};}};
  const result=await runGate({access_level:scenario.verified},{viewLevel:scenario.view},admin,(body,status)=>({body,status}),'fixture','ABC1234');
  if(scenario.denied){assert.equal(result.status,403);assert.equal(calls.length,0);}
  else {assert.equal(calls.length,1);if(scenario.error)assert.equal(result.status,503);else assert.deepEqual(result.edited.data.schools,scenario.schools);}
 }
 if(bounded){
  const session={access_level:2,identity_visitor_id:'fixture-visitor',identity_campaign:'2026'};
  for(const [latest,status] of [[null,401],[{...session,access_level:1},403],[{...session,identity_visitor_id:'other'},403]]){
   const result=await runGate(session,{viewLevel:2},{rpc:async()=>assert.fail('late authorization must precede edition read')},(body,status)=>({body,status}),'fixture','ABC1234',latest);
   assert.equal(result.status,status);
  }
 }
 if(geography){
  for(const code of ['PGRST202','PGRST301','XX000']){
   const calls=[];const admin={rpc:async(name,params)=>{calls.push([name,params]);if(name==='beagu_2026_school_geography_read_v1')return {data:null,error:{code}};assert.equal(name,'beagu_2026_edited_read_v1');assert.deepEqual(params,{p_ids:['ABC1234'],p_level:2});return {data:{active:true,schools:{ABC1234:{percentile:82.34}}},error:null};}};
   const result=await runGate({access_level:2},{viewLevel:2},admin,(body,status)=>({body,status}),'fixture','ABC1234');
   if(code==='PGRST202'){assert.equal(calls.length,2);assert.equal(result.edited.data.schools.ABC1234.percentile,82.34);assert.equal(result.edited.data.geography,undefined);}
   else{assert.equal(calls.length,1);assert.equal(result.status,503);}
  }
 }
 console.log('PASS registered edition verified Lv1/Lv2; denied or held data fail closed; only missing new RPC permits legacy manual edition without geography');
}else{
assert.match(api,/p_level:tier/); assert.match(api,/tier>verifiedTier/);
assert.match(api,/if\(level===1&&tierPublished2026\)/);
assert.match(api,/admin\.rpc\('beagu_2026_released_question_results'/);
assert.match(api,/tierPublished2026=schoolReleased===true/);
assert.match(api,/beagu_2026_edited_read_v1/);
const editedSql=read('supabase/2026-edited-upload-v1.sql');
assert.match(editedSql,/p_level in \(1,2\)/);
assert.match(editedSql,/beagu_2026_civic_publication_hold h where h.school_id=r.school_id and h.active/);
assert.match(editedSql,/beagu_2026_level_release_approvals l where l.access_level=p_level and not coalesce\(l.approved,false\)/);
assert.match(editedSql,/d.decision='REVOKE'/);
assert.match(cultureApi,/if\(Number\(session.access_level\)!==2\)return send/);
assert.match(cultureApi,/releasedIds.filter\(\(id:string\)=>!hiddenIds.includes\(id\)\)/);

// Execute the real server school authorization block (type annotations removed for Node fixture).
const begin=api.indexOf('  const verifiedLevel=Number(session.access_level);'),end=api.indexOf('  const [legacy,metrics,catalog,curated2025]',begin);
assert.ok(begin>0&&end>begin);
const gate=api.slice(begin,end).replaceAll(':null|unknown[]','');
const runGate=new Function('session','body','admin','send','origin','id','return (async()=>{'+gate+';return {level,tierPublished2026,lv1Approved2026,lv2Approved2026};})()');
for(const scenario of [{verified:1,view:1,published:true,hold:false,expected:'lv1'},{verified:2,view:1,published:true,hold:false,expected:'lv1'},{verified:2,view:2,published:true,hold:false,expected:'lv2'},{verified:1,view:2,expected:'denied'},{verified:0,view:1,expected:'denied'},{verified:1,view:1,published:true,hold:true,expected:'none'},{verified:1,view:1,published:false,hold:false,expected:'none'}]){
 const calls=[];const admin={rpc:async(name,params)=>{calls.push([name,params]);if(name==='beagu_2026_edited_read_v1')return {data:{active:false,schools:{}},error:null};if(name==='beagu_2026_level_school_published')return {data:scenario.published&&!scenario.hold,error:null};return {data:[single],error:null};}};
 const result=await runGate({access_level:scenario.verified},{viewLevel:scenario.view},admin,(body,status)=>({body,status}),'fixture','ABC1234');
 if(scenario.expected==='denied'){assert.equal(result.status,403);assert.equal(calls.length,0);continue;}
 assert.equal(calls[0][1].p_level,scenario.view);
 assert.equal(Array.isArray(result.lv1Approved2026),scenario.expected==='lv1');assert.equal(Array.isArray(result.lv2Approved2026),scenario.expected==='lv2');
 if(scenario.expected==='none')assert.equal(calls.length,2);
}
console.log('PASS server verified Lv1/Lv2 scopes, downward view only, hold and denied release');

for(const scenario of [{active:true,schools:{ABC1234:{percentile:82.34}},error:null},{active:true,schools:{},error:null},{error:{message:'fixture unavailable'}}]){
 const calls=[];const admin={rpc:async(name,params)=>{calls.push([name,params]);assert.equal(name,'beagu_2026_edited_read_v1');return {data:scenario.error?null:scenario,error:scenario.error};}};
 const result=await runGate({access_level:2},{viewLevel:1},admin,(body,status)=>({body,status}),'fixture','ABC1234');
 assert.equal(calls.length,1);assert.equal(calls[0][1].p_level,1);
 if(scenario.error)assert.equal(result.status,503);
 else{assert.equal(result.tierPublished2026,false);assert.equal(result.lv1Approved2026,null);assert.equal(result.lv2Approved2026,null);}
}
console.log('PASS final edited edition uses verified downward scope only, no legacy fallback after hold or read failure');

}
