import {createSchoolSubscription,isSchoolSubscriptionAction} from '../supabase/functions/_shared/school-subscription-v1.mjs';
import {createParticipationAuth} from '../supabase/functions/_shared/participation-auth-v2.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import {createHonorRpcReader} from '../supabase/functions/_shared/honor-rpc-reader-v12311.mjs';
import {approvedHonorMembership} from '../supabase/functions/_shared/honor-approved-membership-v12311.mjs';
import {regions as geographyRegions2026,safeGeography2026} from '../supabase/functions/_shared/edited-geography-2026-v1.mjs';
import {createReadAdmission,isLevelReadAction,isProtectedLevelReadAction,createActorOccupancy} from '../supabase/functions/_shared/read-admission-v12602.mjs';
import {createReferenceInflight} from '../supabase/functions/_shared/read-reference-inflight-v12602.mjs';
import {createOfficeDirectoryInflight} from '../supabase/functions/_shared/office-directory-inflight-v12602.mjs';
import {createPublicHomeFeedMeanAction,HOME_FEED_MEAN_ACTION} from '../supabase/functions/_shared/home-feed-percentile-mean-v1.mjs';
import {selectSearchHousingIds,readSearchHousingPrices} from '../supabase/functions/_shared/search-housing-batch-v12602.mjs';
import {historicalChoice,filterEdited2026Results} from '../supabase/functions/_shared/closed-choice-privacy.mjs';
import {readDomains26} from '../supabase/functions/_shared/reviewed-domain26.mjs';
import {reviewedComparison} from '../supabase/functions/_shared/reviewed-domain-rank.mjs';
import {releaseMetrics,legacyRows} from '../supabase/functions/_shared/release-policy.mjs';
import {catalog} from '../supabase/functions/_shared/questionnaire-2026.mjs';

// Execute the production handler and real authorization, admission, projection,
// and privacy helpers. Only database I/O is replaced; network is prohibited.
const school='7761038',otherSchool='7654321',fixtureToken='b'.repeat(64);
const path='supabase/functions/beagu-level-api/index.ts';
const source=stripTypeScriptTypes(readFileSync(path,'utf8').replace(/^import[^\n]*;\s*$/gm,''),{mode:'strip'});
const comparisonTables=['schools','beagu_official_numeric_comparisons','beagu_official_category_comparisons','beagu_2025_domain_comparisons_v1'];
const historicalFields=['rows','schoolQuestionModes','schoolQuestionSelections','participationYears'];
const latestFields=['schoolQuestionResults2026','schoolGeography2026','edited2026','editedPercentile'];
const row={percentile:71.25,questions:[
  {questionId:'Q01',row:-1,values:[catalog.Q01.options[0]]},
  ...['Q31','Q50','Q51'].map(questionId=>({questionId,row:-1,values:['PRIVATE_FIXTURE']})),
]};
function fixture(options={}){
 const calls=[],state={checks:0,revoked:false,earned:true,edited:{active:true,schools:{[school]:row}},...options};
 let handler;
 const client={from(table){
   const filters=[];
   const query={};
   for(const method of ['select','eq','lt','lte','gte','in','order','limit','range'])query[method]=(...args)=>{filters.push([method,...args]);return query;};
   const run=async()=>{
     calls.push({table,filters});
     for(const [method,key,value] of filters)if(method==='eq'&&key==='school_id')assert.equal(value,school);
     if(table==='beagu_level_sessions'){
       state.checks++;
       if(state.authErrorAt===state.checks)return {data:null,error:{code:'57014'}};
       const value=state.sessionAt?state.sessionAt(state.checks):state.revoked?null:{access_level:state.level??2,expires_at:state.expired?'2000-01-01T00:00:00Z':'2099-01-01T00:00:00Z',identity_visitor_id:state.personal?'fixture-visitor':null,identity_campaign:state.personal?'2026':null};
       return {data:value,error:null};
     }
     if(state.historyNever)return new Promise(()=>{});
     if(state.failTable===table){
       if(state.failure==='throw')throw Error('fixture transport failure');
       return {data:null,error:{code:state.failure==='timeout'?'57014':'XX000'}};
     }
     if(table==='schools')return {data:{sido_standard:'경기'},error:null};
     if(table==='beagu_school_report_official_facts')return {data:[{survey_year:2025,fact_key:'students',label:'학생 수',fact_value:123,unit:'명',source_year:2025}],error:null};
     if(table==='beagu_official_numeric_comparisons')return {data:[{survey_year:2025,source_year:2025,fact_key:'students',scope:'national',region:'',average_value:321}],error:null};
     if(table==='beagu_level_data'&&filters.some(([method,fields])=>method==='select'&&fields==='survey_year'))return {data:[{survey_year:2025}],error:null};
     return {data:[],error:null};
   };
   query.maybeSingle=run;
   query.then=(resolve,reject)=>run().then(resolve,reject);
   return query;
 },async rpc(name,args){
   calls.push({rpc:name,args});
   if(name==='beagu_has_earned_challenge_visitor')return {data:state.earned,error:state.earnedError?{code:'57014'}:null};
   assert.ok(['beagu_2026_school_geography_read_v1','beagu_2026_edited_read_v1'].includes(name),'Unexpected RPC '+name);
   assert.equal(args.p_school_id??args.p_ids?.[0],school);
   if(name==='beagu_2026_edited_read_v1')assert.equal(args.p_level,state.viewLevel??state.level??2);
   if(state.missingGeography&&name==='beagu_2026_school_geography_read_v1')return {data:null,error:{code:'PGRST202'}};
   if(state.beforeEdition)await state.beforeEdition(state);
   if(state.editionError)return {data:null,error:{code:'57014'}};
   return {data:state.edited,error:null};
 }};
 runInNewContext(source,{
   createSchoolSubscription,isSchoolSubscriptionAction,createParticipationAuth,createHonorRpcReader,approvedHonorMembership,geographyRegions2026,safeGeography2026,
   createReadAdmission,isLevelReadAction,isProtectedLevelReadAction,createActorOccupancy,
   createReferenceInflight,createOfficeDirectoryInflight,selectSearchHousingIds,readSearchHousingPrices,
   createPublicHomeFeedMeanAction,HOME_FEED_MEAN_ACTION,
   historicalChoice,filterEdited2026Results,releaseMetrics,legacyRows,readDomains26,reviewedComparison,
   Deno:{env:{get:key=>key==='BEAGU_LEVEL3_ENABLED'?'false':'fixture-only'},serve:fn=>{handler=fn}},
   createClient:()=>client,fetch:()=>{throw Error('Network prohibited');},
   Request,Response,Headers,TextEncoder,TextDecoder,AbortSignal,URL,crypto:webcrypto,atob,btoa,
   console:{warn(){},error(){}},setTimeout,clearTimeout,
 },{filename:path});
 return {state,calls,async read(body={},token=fixtureToken){
   const response=await handler(new Request('https://fixture.invalid/',{method:'POST',headers:{Origin:'https://baeguindex.com','Content-Type':'application/json','X-Beagu-Session':token},body:JSON.stringify({action:'school',schoolId:school,...body})}));
   assert.equal(response.headers.get('cache-control'),'no-store');
   return {status:response.status,body:await response.json()};
 }};
}
let cases=0;
async function test(name,run){await run();cases++;console.log('PASS',name);}
const expectLatest=result=>{
 assert.equal(result.status,200);
 assert.equal(result.body.school_id,school);
 assert.equal(result.body.editedPercentile,row.percentile);
 assert.deepEqual(result.body.schoolQuestionResults2026,[{questionId:'Q01',row:-1,values:[catalog.Q01.options[0]]}]);
 assert.ok(!JSON.stringify(result.body).includes('PRIVATE_FIXTURE'));
};
for(const level of [1,2])await test('latest Lv'+level+' completes with historical queries stalled indefinitely',async()=>{
 const f=fixture({level,historyNever:true});
 let deadline;
 const result=await Promise.race([f.read({scope:'latest'}),new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error('latest waited for history')),1000);})]).finally(()=>clearTimeout(deadline));
 expectLatest(result);assert.equal(result.body.scope,'latest');assert.equal(result.body.level,level);
 for(const field of historicalFields)assert.equal(Object.hasOwn(result.body,field),false);
 assert.ok(f.calls.filter(x=>x.table).every(x=>x.table==='beagu_level_sessions'));
 assert.equal(f.calls.filter(x=>x.rpc?.startsWith('beagu_2026_')).length,1);
});
await test('only explicit latest Lv2 R4 school reads may request the matching approved metrics',async()=>{
 const domainFormula='2026-DOMAIN-Q50-BURDEN-R4';
 for(const [level,formula,allowed] of [[1,domainFormula,false],[2,'2026-DOMAIN-REFERENCE-01',false],[2,domainFormula,true]]){
  const f=fixture({level}),r=await f.read({scope:'latest',domainFormula:formula});
  expectLatest(r);
  const calls=f.calls.filter(c=>c.table==='beagu_release_metrics_v2');
  assert.equal(calls.length,allowed?1:0);
  assert.ok(!('domains26' in r.body));
  if(allowed)for(const [k,v] of [['school_id',school],['approval_status','APPROVED'],['access_level',2],['survey_year',2026]]){
   assert.ok(calls[0].filters.some(([method,key,value])=>method==='eq'&&key===k&&value===v));
  }
 }
});
for(const table of comparisonTables)for(const failure of ['error','timeout','throw'])await test('isolates '+table+' '+failure,async()=>{
 const latest=fixture({failTable:table,failure});expectLatest(await latest.read({scope:'latest'}));
 assert.equal(latest.calls.some(x=>x.table===table),false);
 const full=fixture({failTable:table,failure});const result=await full.read();expectLatest(result);
 assert.equal(result.body.scope,'full');assert.equal(result.body.historyStatus,'PARTIAL');
 assert.ok(Object.values(result.body.historyErrors).includes('COMPARISON_DATA_UNAVAILABLE'));
 assert.equal(result.body.rows[0].summary.metrics[0].value,'123명');
});
await test('default full contract and history-only read preserve approved history',async()=>{
 const full=fixture();const a=await full.read();expectLatest(a);assert.equal(a.body.historyStatus,'OK');
 for(const field of historicalFields)assert.ok(Array.isArray(a.body[field]));
 assert.equal(a.body.rows[0].summary.metrics[0].nationalAverage,'321명');
 const history=fixture({editionError:true});const b=await history.read({scope:'history'});
 assert.equal(b.status,200);assert.equal(b.body.scope,'history');assert.deepEqual(b.body.rows,a.body.rows);
 for(const field of latestFields)assert.equal(Object.hasOwn(b.body,field),false);
 assert.equal(history.calls.some(x=>x.rpc?.startsWith('beagu_2026_')),false);
});
await test('core history failure preserves full/history errors while scoped latest succeeds',async()=>{
 for(const failure of ['error','throw']){
  for(const scope of ['full','history']){
   const f=fixture({failTable:'beagu_school_report_official_facts',failure});const result=await f.read({scope});
   assert.equal(result.status,503);assert.equal(result.body.error,'DATA_UNAVAILABLE');
   for(const field of [...historicalFields,...latestFields])assert.equal(Object.hasOwn(result.body,field),false);
   assert.equal(f.calls.some(x=>x.rpc?.startsWith('beagu_2026_')),false);
  }
  expectLatest(await fixture({failTable:'beagu_school_report_official_facts',failure}).read({scope:'latest'}));
 }
});
await test('no-public-data, withdrawal, outage and malformed response stay distinct',async()=>{
 const f=fixture();expectLatest(await f.read({scope:'latest'}));
 f.state.edited={active:true,schools:{}};
 const withdrawn=await f.read({scope:'latest'});assert.equal(withdrawn.status,200);assert.equal(withdrawn.body.editedPercentile,null);assert.deepEqual(withdrawn.body.schoolQuestionResults2026,[]);
 f.state.editionError=true;const unavailable=await f.read({scope:'latest'});assert.equal(unavailable.status,503);assert.equal(unavailable.body.error,'EDITED_DATA_UNAVAILABLE');
 assert.equal(Object.hasOwn(unavailable.body,'editedPercentile'),false);
 for(const edited of [{}, {active:true,schools:{[otherSchool]:row}}, {active:true,schools:[]}]){
  const malformed=await fixture({edited}).read({scope:'latest'});assert.equal(malformed.status,503);assert.equal(malformed.body.error,'EDITED_DATA_UNAVAILABLE');
 }
 const absent=await fixture({edited:{active:false,schools:{}}}).read({scope:'latest'});assert.equal(absent.status,200);assert.equal(absent.body.edited2026,false);assert.equal(absent.body.editedPercentile,null);
});
await test('Lv0, expired, missing, forged level and revoked earned authorization are denied',async()=>{
 for(const [options,body,token,status] of [
  [{level:0},{scope:'latest'},fixtureToken,403],
  [{expired:true},{scope:'latest'},fixtureToken,401],
  [{},{scope:'latest'},'',401],
  [{level:1},{scope:'latest',viewLevel:2},fixtureToken,403],
  [{personal:true,earned:false},{scope:'latest'},fixtureToken,401],
 ]){
  const f=fixture(options);const result=await f.read(body,token);assert.equal(result.status,status);assert.equal(f.calls.some(x=>x.rpc?.startsWith('beagu_2026_')),false);
 }
 const lowered=fixture({level:2,viewLevel:1});const result=await lowered.read({scope:'latest',viewLevel:1});expectLatest(result);assert.equal(result.body.level,1);
});
await test('revocation, level downgrade and auth outage during registered read fail closed',async()=>{
 for(const options of [
  {beforeEdition:state=>{state.revoked=true;}},
  {beforeEdition:state=>{state.level=1;}},
  {personal:true,beforeEdition:state=>{state.earned=false;}},
  {beforeEdition:state=>{state.authErrorAt=state.checks+1;}},
 ]){
  const result=await fixture(options).read({scope:'latest'});assert.ok([401,403,503].includes(result.status));
  for(const field of latestFields)assert.equal(Object.hasOwn(result.body,field),false);
 }
});
await test('history response also revalidates session before returning',async()=>{
 const f=fixture({sessionAt:n=>n===1?{access_level:2,expires_at:'2099-01-01T00:00:00Z'}:null});
 const result=await f.read({scope:'history'});assert.equal(result.status,401);assert.equal(Object.hasOwn(result.body,'rows'),false);
});
await test('legacy geography fallback and validated scope/identifier remain compatible',async()=>{
 const f=fixture({missingGeography:true});expectLatest(await f.read({scope:'latest'}));assert.equal(f.calls.filter(x=>x.rpc?.startsWith('beagu_2026_')).length,2);
 for(const scope of ['unknown',['latest'],null])assert.equal((await fixture().read({scope})).status,400);
 const bad=fixture();assert.equal((await bad.read({schoolId:'bad',scope:'latest'})).status,400);assert.equal(bad.calls.some(x=>x.rpc?.startsWith('beagu_2026_')),false);
});
console.log('PASS school read scope actual-handler fixture:',cases,'cases; no production I/O');
