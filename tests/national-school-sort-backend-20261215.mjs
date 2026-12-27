import {createSchoolSubscription,isSchoolSubscriptionAction} from '../supabase/functions/_shared/school-subscription-v1.mjs';
import {createParticipationAuth} from '../supabase/functions/_shared/participation-auth-v2.mjs';
// Execute the actual Edge handler with a fixture database. Network access is forbidden.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {createHonorRpcReader} from '../supabase/functions/_shared/honor-rpc-reader-v12311.mjs';
import {createReadAdmission,isLevelReadAction,isProtectedLevelReadAction,createActorOccupancy} from '../supabase/functions/_shared/read-admission-v12602.mjs';
import {createReferenceInflight} from '../supabase/functions/_shared/read-reference-inflight-v12602.mjs';
import {createOfficeDirectoryInflight} from '../supabase/functions/_shared/office-directory-inflight-v12602.mjs';
import {createPublicHomeFeedMeanAction,HOME_FEED_MEAN_ACTION} from '../supabase/functions/_shared/home-feed-percentile-mean-v1.mjs';
import {regions as geographyRegions2026} from '../supabase/functions/_shared/edited-geography-2026-v1.mjs';
import {projectRemoteSchoolDesignations2026,approvedRemoteSchoolIds2026} from '../supabase/functions/_shared/remote-school-designations-2026.mjs';

const origin='https://baeguindex.com',token='c'.repeat(64);
const sourcePath=new URL('../supabase/functions/beagu-level-api/index.ts',import.meta.url);
const source=readFileSync(sourcePath,'utf8').replace(/^import[^\n]*;\s*$/gm,'');
const sql=readFileSync(new URL('../docs/dev0779-national-rank-install-candidate.sql',import.meta.url),'utf8');
const state={tier:null,expired:false,earned:true,rpcFailure:false,authFailure:false,afterRead:null,mutate:null,reads:[],sessionReads:0};
const unexpected=[];
const forbidden=name=>{unexpected.push(name);throw Error('Unexpected dependency: '+name);};
const client={
 from(name){
  assert.equal(name,'beagu_level_sessions');
  const query={select(){return query;},eq(field,value){assert.equal(field,'token_sha256');assert.match(value,/^[a-f0-9]{64}$/);return query;},async maybeSingle(){
   state.sessionReads++;
   return {data:state.tier===null?null:{access_level:state.tier,expires_at:new Date(Date.now()+(state.expired?-1000:3600000)).toISOString(),identity_visitor_id:'00000000-0000-4000-8000-000000000001',identity_campaign:'2026'},error:state.authFailure?{message:'fixture-only'}:null};
  }};
  return query;
 },
 async rpc(name,args){
  if(name==='beagu_has_earned_challenge_visitor')return {data:state.earned,error:null};
  assert.equal(name,'beagu_national_rank_v1');
  const call=JSON.parse(JSON.stringify(args));state.reads.push(call);
  assert.deepEqual(Object.keys(call).sort(),['p_designated','p_direction','p_level','p_page','p_sort','p_summary']);
  assert.equal(call.p_summary,false);
  if(call.p_sort!=='promotion_designation')assert.deepEqual(call.p_designated,[]);
  const total=23;
  const rows=Array.from({length:total},(_,i)=>({id:String(7000001+i),name:'검증학교 '+i,region:'강원',office:'강릉교육지원청',value:call.p_sort==='address'?'강원 강릉시 검증길 '+i:call.p_sort==='promotion_designation'?(i===0?1:null):i===0?0:i===total-1?null:i,private_response:'must never be returned'}));
  const data={scope:'national',sort:call.p_sort,direction:call.p_direction,page:call.p_page,total,valid:call.p_sort==='promotion_designation'?1:total-1,schools:rows.slice(call.p_page*20,call.p_page*20+20),raw_response:'must never be returned'};
  const result=state.mutate?state.mutate(data):data;
  state.afterRead?.();
  return {data:state.rpcFailure?null:result,error:state.rpcFailure?{code:'FIXTURE_FAILURE'}:null};
 }
};
let handler;
runInNewContext(stripTypeScriptTypes(source,{mode:'strip'}),{
 createClient:()=>client,createSchoolSubscription,isSchoolSubscriptionAction,createParticipationAuth,createHonorRpcReader,createReadAdmission,isLevelReadAction,isProtectedLevelReadAction,createActorOccupancy,createReferenceInflight,createOfficeDirectoryInflight,
 createPublicHomeFeedMeanAction,HOME_FEED_MEAN_ACTION,
 geographyRegions2026,projectRemoteSchoolDesignations2026,approvedRemoteSchoolIds2026,
 Deno:{env:{get:key=>key==='BEAGU_LEVEL3_ENABLED'?'false':'fixture-only'},serve:fn=>{handler=fn;}},
 fetch:()=>forbidden('network'),Request,Response,Headers,TextEncoder,TextDecoder,AbortSignal,URL,crypto,
 console:{warn(){},error(...args){forbidden('handler error: '+args.join(' '));}}
},{filename:sourcePath.pathname});
assert.equal(typeof handler,'function');
let requests=0;
const base={scope:'national',sort:'like_count',direction:'desc',page:0,summary:false};
function reset(tier=null){Object.assign(state,{tier,expired:false,earned:true,rpcFailure:false,authFailure:false,afterRead:null,mutate:null});}
async function call(payload={},expected=200,{authenticated=false,requestOrigin=origin}={}){
 const response=await handler(new Request('https://fixture.invalid/level-api',{method:'POST',headers:{Origin:requestOrigin,'Content-Type':'application/json',...(authenticated?{'X-Beagu-Session':token}:{})},body:JSON.stringify({action:authenticated?'ranked_schools':'public_school_like_search',...base,...payload})}));
 requests++;
 assert.equal(response.status,expected,JSON.stringify(payload));
 assert.equal(response.headers.get('cache-control'),'no-store');
 assert.deepEqual(unexpected,[]);
 const data=await response.json();
 if(expected!==200)assert.deepEqual(Object.keys(data),['error'],'failed requests contain no partial results');
 return data;
}

// Public fields work without credentials, stay bounded, and discard unrelated DB fields.
for(const sort of ['address','like_count']){
 reset();const result=await call({sort});
 assert.equal(result.scope,'national');assert.equal(result.sort,sort);assert.equal(result.direction,'desc');
 assert.equal(result.schools.length,20);assert.equal(result.total,23);assert.equal(result.page,0);
 assert.deepEqual(Object.keys(result).sort(),['direction','page','schools','scope','sort','total','valid']);
 assert.deepEqual(Object.keys(result.schools[0]).sort(),['id','name','office','region','value']);
 if(sort==='like_count')assert.equal(result.schools[0].value,0);
 const second=await call({sort,page:1,direction:'asc'});
 assert.equal(second.schools.length,3);assert.equal(second.schools[0].id,'7000021');
 assert.equal(second.direction,'asc');assert.equal(state.reads.at(-1).p_page,1);
}
const noSessionReads=state.sessionReads;
await call();assert.equal(state.sessionReads,noSessionReads,'public sorting does not inspect a session');

// Invalid or unauthorized criteria must not execute any ranking query.
const deniedBefore=state.reads.length;
for(const sort of ['view_count','game_points','beagu_percentile_2026','housing_price_won','september_participation_rate','promotion_designation','not-a-sort'])await call({sort},400);
for(const payload of [{page:-1},{page:750},{page:0.5},{page:'0'},{direction:'sideways'},{direction:0},{summary:true},{summary:null},{searchText:'추가 필터'},{schoolIds:['7000001']},{p_level:2}])await call(payload,400);
await call({},403,{requestOrigin:'https://untrusted.invalid'});
await call({action:'ranked_schools'},401);
reset(1);
for(const sort of ['beagu_percentile_2026','housing_price_won','september_participation_rate','promotion_designation'])await call({sort},400,{authenticated:true});
assert.equal(state.reads.length,deniedBefore);

// Ordinary searches still reject empty filters even when the new helper exists.
await call({scope:undefined,summary:undefined},400);
await call({scope:undefined,summary:undefined},400,{authenticated:true});
assert.equal(state.reads.length,deniedBefore);

for(const tier of [1,2]){
 reset(tier);
 for(const sort of ['address','like_count','view_count','game_points',...(tier===2?['beagu_percentile_2026','housing_price_won','september_participation_rate','promotion_designation']:[])]){
  const result=await call({sort,direction:'asc'},200,{authenticated:true});
  assert.equal(state.reads.at(-1).p_level,tier);
  assert.equal(result.direction,sort==='promotion_designation'?'desc':'asc');
  if(sort==='promotion_designation'){
   const ids=state.reads.at(-1).p_designated;assert.ok(ids.length>0);assert.equal(ids.length,new Set(ids).size);
   assert.ok(ids.every(id=>/^[A-Z0-9]{7}$/.test(id)));assert.equal(result.schools[0].value,1);assert.equal(result.schools[1].value,null);
   assert.deepEqual(ids,approvedRemoteSchoolIds2026(2));
  }
 }
}
// v2.02.28o: 승진 가산점 지정은 비회원(0) 포함 전 레벨 공개 — tier 0/1/2 모두 전체 지정 목록, 그 밖의 tier 는 빈 목록.
assert.deepEqual(approvedRemoteSchoolIds2026(0),approvedRemoteSchoolIds2026(2));assert.deepEqual(approvedRemoteSchoolIds2026(1),approvedRemoteSchoolIds2026(2));assert.deepEqual(approvedRemoteSchoolIds2026(3),[]);assert.deepEqual(approvedRemoteSchoolIds2026(null),[]);

// Revocation, expiry, lost earned status and changed tiers never return a ranked page.
reset(2);state.afterRead=()=>{state.tier=null;};await call({sort:'beagu_percentile_2026'},403,{authenticated:true});
reset(2);state.afterRead=()=>{state.tier=1;};await call({sort:'housing_price_won'},403,{authenticated:true});
reset(2);state.afterRead=()=>{state.earned=false;};await call({sort:'september_participation_rate'},403,{authenticated:true});
reset(2);state.afterRead=()=>{state.expired=true;};await call({sort:'view_count'},403,{authenticated:true});
reset(2);state.earned=false;const deniedEarned=state.reads.length;await call({},401,{authenticated:true});assert.equal(state.reads.length,deniedEarned);
reset(2);state.expired=true;await call({},401,{authenticated:true});assert.equal(state.reads.length,deniedEarned);
reset(2);state.authFailure=true;await call({},503,{authenticated:true});assert.equal(state.reads.length,deniedEarned);

// Inconsistent paging, identities, values, or sort metadata are unavailable, never partially shown.
const invalidResults=[
 d=>({...d,scope:'office'}),d=>({...d,sort:'address'}),d=>({...d,direction:'asc'}),d=>({...d,page:1}),
 d=>({...d,total:1.5}),d=>({...d,total:15001}),d=>({...d,valid:d.total+1}),d=>({...d,valid:-1}),
 d=>({...d,schools:d.schools.slice(1)}),d=>({...d,schools:[d.schools[0],d.schools[0],...d.schools.slice(2)]}),
 ...[{id:'bad'},{name:' '},{region:'재외한국학교'},{office:null},{value:-1},{value:0.5},{value:1e16},{value:'3'}].map(row=>d=>({...d,schools:[{...d.schools[0],...row},...d.schools.slice(1)]}))
];
for(const mutate of invalidResults){reset();state.mutate=mutate;await call({},503);}
for(const [sort,value] of [['beagu_percentile_2026',100.1],['september_participation_rate',101],['promotion_designation',0],['address','가'.repeat(501)]]){
 reset(2);state.mutate=d=>({...d,schools:[{...d.schools[0],value},...d.schools.slice(1)]});
 await call({sort},503,{authenticated:true});
}
reset();state.rpcFailure=true;await call({},503);
reset();const beyond=await call({page:749});assert.deepEqual(beyond.schools,[]);
reset();state.mutate=d=>({...d,total:0,valid:0,schools:[]});const empty=await call();assert.deepEqual(empty.schools,[]);

// SQL contracts complement HTTP fixtures. This test never installs or executes the SQL candidate.
assert.match(sql,/SECURITY INVOKER SET search_path=''/);
assert.match(sql,/p_summary IS FALSE/);
assert.match(sql,/s\.status='운영' AND s\.sido_standard IN/);
assert.match(sql,/p_level=2 AND p_sort='beagu_percentile_2026'/);
assert.match(sql,/beagu_2026_civic_publication_hold/);
assert.match(sql,/d\.decision='REVOKE'/);
assert.match(sql,/HAVING count\(\*\)>1/);
assert.match(sql,/NULLS LAST/);
assert.match(sql,/LIMIT 20 OFFSET/);
assert.match(sql,/p_page BETWEEN 0 AND 749/);
assert.match(sql,/REVOKE ALL ON FUNCTION public\.beagu_national_rank_v1[^\n]+FROM PUBLIC,anon,authenticated/);
assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.beagu_national_rank_v1[^\n]+TO service_role/);
assert.doesNotMatch(sql,/jsonb_build_object\('items'/);
console.log('PASS national sorting actual-source HTTP fixtures:',requests,'requests; SQL candidate contract checks passed (database execution not performed).');
