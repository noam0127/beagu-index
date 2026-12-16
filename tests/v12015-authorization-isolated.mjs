import {createSchoolSubscription,isSchoolSubscriptionAction} from '../supabase/functions/_shared/school-subscription-v1.mjs';
import {createParticipationAuth} from '../supabase/functions/_shared/participation-auth-v2.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import {createBoardHandler} from '../supabase/functions/beagu-culture-board-v1/handler.mjs';
import {createHonorRpcReader} from '../supabase/functions/_shared/honor-rpc-reader-v12311.mjs';
import {approvedHonorMembership} from '../supabase/functions/_shared/honor-approved-membership-v12311.mjs';
import {createReadAdmission,isLevelReadAction,isProtectedLevelReadAction,createActorOccupancy} from '../supabase/functions/_shared/read-admission-v12602.mjs';
import {createReferenceInflight} from '../supabase/functions/_shared/read-reference-inflight-v12602.mjs';
import {createOfficeDirectoryInflight} from '../supabase/functions/_shared/office-directory-inflight-v12602.mjs';
import {createPublicHomeFeedMeanAction,HOME_FEED_MEAN_ACTION} from '../supabase/functions/_shared/home-feed-percentile-mean-v1.mjs';
import {selectSearchHousingIds,readSearchHousingPrices} from '../supabase/functions/_shared/search-housing-batch-v12602.mjs';
import {validPatternScope,patternMatches} from '../supabase/functions/_shared/discovery-pattern-v1.mjs';
import {catalog as questionnaire2026} from '../supabase/functions/_shared/questionnaire-2026.mjs';
const origin='https://baeguindex.com',token='c'.repeat(64),school='7021091';
const group=process.argv[2];
assert.ok(['admin-access','admin-dashboard','civic','participation','board'].includes(group));
let checks=0;
const request=(body,headers={},method='POST',query='')=>new Request('https://fixture.invalid/'+query,{method,headers:{Origin:origin,'Content-Type':'application/json',...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})});
const expect=async(handler,req,status)=>{const r=await handler(req);assert.equal(r.status,status,req.method+' '+req.url);checks++;return r};
function load(slug,{db={}}={}){
 let serve;const unexpected=[];
 const block=(name)=>{unexpected.push(name);throw Error('Unexpected dependency: '+name)};
 const client={auth:{getUser:async()=>({data:{user:null},error:{message:'fixture invalid JWT'}})},from:name=>block('from:'+name),rpc:name=>block('rpc:'+name),...db};
 const path='supabase/functions/'+slug+'/index.ts';
 // Inject the real imported helpers for the level API; all other unexpected dependencies remain blocked.
 const source=readFileSync(path,'utf8').replace(/^import[^\n]*;\s*$/gm,'');
 const js=stripTypeScriptTypes(source,{mode:'strip'});
 runInNewContext(js,{...(slug==='beagu-level-api'?{createSchoolSubscription,isSchoolSubscriptionAction,createParticipationAuth,createHonorRpcReader,approvedHonorMembership,createReadAdmission,isLevelReadAction,isProtectedLevelReadAction,createActorOccupancy,createReferenceInflight,createOfficeDirectoryInflight,createPublicHomeFeedMeanAction,HOME_FEED_MEAN_ACTION,selectSearchHousingIds,readSearchHousingPrices,validPatternScope,patternMatches}:{}),Deno:{env:{get:key=>key==='BEAGU_LEVEL3_ENABLED'?'false':'fixture-only'},serve:fn=>{serve=fn}},createClient:()=>client,fetch:()=>block('network'),Request,Response,Headers,TextEncoder,TextDecoder,AbortSignal,URL,crypto,atob,btoa,console},{filename:path});
 assert.equal(typeof serve,'function');
 return async req=>{const r=await serve(req);assert.deepEqual(unexpected,[]);return r};
}
const payloads={'beagu-admin-access':{action:'verify'},'beagu-admin-dashboard-v1':{action:'dashboard',period:'7d'},'beagu-2026-review-admin':{action:'queue',filter:'all',page:0}};
async function adminProbe(slug){
 const h=load(slug),body=payloads[slug];
 await expect(h,request(body),401);
 await expect(h,request(body,{Authorization:'Bearer definitely.invalid.jwt'}),401);
 await expect(h,request(body,{},'GET'),405);
 await expect(h,request(body,{Origin:'https://untrusted.example'}),403);
}
if(group==='admin-access')await adminProbe('beagu-admin-access');
if(group==='admin-dashboard')for(const slug of Object.keys(payloads))await adminProbe(slug);
if(group==='civic'){
 let released=true;
 const h=load('beagu-2026-civic',{db:{rpc:async(name,args)=>{assert.equal(name,'beagu_2026_level_released_school_ids');assert.equal(args.p_level,0);assert.equal(args.p_ids[0],school);return {data:released?[school]:[],error:null}}}});
 for(const flag of [true,false]){released=flag;const r=await expect(h,request({action:'status',school_id:school}),200);assert.deepEqual(await r.json(),{participation_confirmed:flag})}
 await expect(h,request({action:'admin_list',status:'PENDING'}),403);
 await expect(h,request({action:'correct',school_id:school,question_id:'Q01',detail:'원본 제출 내용의 정정 요청을 인증 없이 허용하면 안 됩니다.'}),403);
 await expect(h,request({action:'report',school_id:school,category:'NOT_ALLOWED',detail:'유효하지 않은 신고 범주는 저장되지 않아야 합니다.'}),400);
 await expect(h,request({action:'status',school_id:school},{Origin:'https://evil.invalid'}),403);
 await expect(h,request({}, {},'OPTIONS'),204);
}
if(group==='participation'){
 // Actual handler, isolated RPCs. The client cannot supply an identity or a counter.
 {
  const day='2026-12-15',headers={'X-Beagu-Session':token};
  const actor='10000000-0000-4000-8000-000000000001';
  const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
  let saved, calls=0;
  const h=load('beagu-level-api',{db:{
   from(name){return {select(){return this},eq(){return this},async maybeSingle(){return {data:null}},async insert(value){assert.equal(name,'beagu_level_sessions');saved=value;return {error:null}}}},
   async rpc(name,args){
    if(name==='beagu_participation_auth_v2'){
     assert.equal(args.p_action,'login');assert.equal(args.p_allow_level3,false);assert.match(args.p_code_hash,/^[a-f0-9]{64}$/);
     saved={access_level:1,like_actor_id:actor};return {data:{level:1,accountLevel:1,authKind:'personal',memberId:'20000000-0000-4000-8000-000000000001',provisional:false}};
    }
    if(name==='beagu_consume_login_budget')return {data:true};
    if(name==='beagu_earned_challenge_visitor')return {data:null};
    if(name==='beagu_school_like_issued_actor_v1')return {data:actor};
    assert.ok(['beagu_school_like_set_v1','beagu_region_heart_set_v1'].includes(name));calls++;
    assert.deepEqual(Object.keys(args).sort(),['p_day','p_digest',name.includes('region')?'p_id':'p_liked',name.includes('region')?'p_liked':'p_school_id']);
    if(!args.p_digest)return {data:{error:'LV1_REQUIRED'}};
    assert.equal(args.p_digest,hash);
    if(args.p_day!==day)return {data:{error:'REFRESH_DAY'}};
    return {data:{day,canLike:true}};
   }
  }});
  const auth=await expect(h,request({action:'login',code:'FixtureOnly1234'}),200);
  assert.equal(saved.access_level,1);assert.equal(saved.like_actor_id,actor);
  assert.equal(saved.identity_visitor_id,undefined);assert.ok(!(await auth.text()).includes(actor));
  for(const input of [{action:'school_like_set',schoolId:school},{action:'region_heart_set',regionId:'national'}]){
   const change={...input,day,liked:true,level:3,visitorId:actor,likes:1000};
   await expect(h,request(change),403);
   await expect(h,request({...change,liked:1},headers),400);
   await expect(h,request({...change,day:'2026-12-14'},headers),409);
   await expect(h,request(change,headers),200);
   await expect(h,request({...change,liked:false},headers),200);
  }
  assert.equal(calls,8);
 }

 const db={from(name){assert.ok(['beagu_level_sessions','beagu_level_codes'].includes(name));const q={select(){return q},eq(){return q},gt(){return q},async maybeSingle(){return {data:null,error:null}}};return q},rpc:async (name,args)=>{if(name==='beagu_participation_auth_v2')return {data:{error:args.p_action==='login'?'INVALID_CODE':'AUTH_REQUIRED'}};assert.ok(['beagu_consume_login_budget','beagu_earned_challenge_visitor','beagu_school_like_issued_actor_v1'].includes(name));return {data:name==='beagu_consume_login_budget'?true:null,error:null}}};
 const level=load('beagu-level-api',{db});
 const headers={'X-Beagu-Session':token,'X-Beagu-Level-Session':token};
 const negative=await expect(level,request({action:'login',code:'BG26-0000-0000-0000-0000-0000'}),401);
 assert.equal((await negative.json()).error,'INVALID_CODE');assert.equal(negative.headers.get('access-control-allow-origin'),origin);
 await expect(level,request({action:'verify'},headers),401);
 await expect(level,request({action:'school',schoolId:'ABCDEFG'},headers),401);
 await expect(load('beagu-referral-link-v1',{db}),request({action:'issue',visitor:'00000000-0000-0000-0000-000000000000'},headers),401);
 await expect(load('beagu-postit-api-v1',{db}),request({},headers,'GET','?action=list'),403);

 // DEV-0622: actual level API handler, fixture DB only. No real credential, network,
 // or production school responses. The newly authorized read must remain bounded.
 {
  const candidate='7000001',other='7000002',body={action:'similar-pattern',schoolId:school,candidateIds:[candidate,other]};
  const questions=Object.entries(questionnaire2026).filter(([id,q])=>q.kind==='choice'&&!['Q19','Q20','Q31','Q50','Q51'].includes(id)&&q.options.length>=2).slice(0,10).map(([questionId,q])=>({questionId,row:-1,values:[q.options[0]]}));
  const different=questions.map(q=>({...q,values:[questionnaire2026[q.questionId].options[1]]}));
  assert.equal(questions.length,10);
  const good={access_level:2,expires_at:new Date(Date.now()+3600000).toISOString(),identity_visitor_id:'00000000-0000-4000-8000-000000000001',identity_campaign:'2026'};
  let session=null,earned=true,revokedDuringRead=false,sourceFailed=false,sourceHeld=false,reads=0;
  const fixture={
   from(name){
    assert.equal(name,'beagu_level_sessions');
    const q={select(){return q},eq(col,digest){assert.equal(col,'token_sha256');assert.match(digest,/^[a-f0-9]{64}$/);return q},async maybeSingle(){return {data:session?{...session}:null,error:null}}};
    return q;
   },
   async rpc(name,args){
    if(name==='beagu_has_earned_challenge_visitor'){
     assert.equal(args.p_visitor,good.identity_visitor_id);
     return {data:earned,error:null};
    }
    assert.equal(name,'beagu_2026_edited_read_v1');
    assert.equal(args.p_level,2);
    assert.equal(JSON.stringify(args.p_ids),JSON.stringify([school,candidate,other]));
    reads++;
    if(revokedDuringRead)session=null;
    if(sourceFailed)return {data:null,error:{code:'FIXTURE_FAILURE'}};
    return {data:{active:true,schools:{[school]:{questions},...(!sourceHeld?{[candidate]:{questions}}:{}),[other]:{questions:different}}},error:null};
   }
  };
  const h=load('beagu-level-api',{db:fixture});
  await expect(h,request(body),401);
  await expect(h,request(body,headers),401);
  session={...good,access_level:1};
  await expect(h,request(body,headers),403);
  session={...good,identity_visitor_id:null};
  await expect(h,request(body,headers),403);
  session={...good,identity_campaign:'2025'};
  await expect(h,request(body,headers),403);
  session={...good,expires_at:'2000-01-01T00:00:00.000Z'};
  await expect(h,request(body,headers),401);
  session={...good};earned=false;
  await expect(h,request(body,headers),401);earned=true;
  await expect(h,request({...body,candidateIds:[candidate,candidate]},headers),400);
  await expect(h,request({...body,candidateIds:[school]},headers),400);
  await expect(h,request({...body,viewLevel:2},headers),400);
  await expect(h,request(body,{...headers,Origin:'https://evil.invalid'}),403);
  assert.equal(reads,0,'denied and malformed requests must not read school data');
  const ready=await expect(h,request(body,headers),200);
  assert.equal(ready.headers.get('cache-control'),'no-store');
  assert.deepEqual(await ready.json(),{status:'ready',level:2,schoolId:school,year:2026,scope:'bounded_shortlist',matches:[{schoolId:candidate}]});
  assert.equal(reads,1);
  sourceHeld=true;
  const held=await expect(h,request(body,headers),200);
  assert.deepEqual((await held.json()).matches,[]);
  sourceHeld=false;sourceFailed=true;
  const failed=await expect(h,request(body,headers),503);
  assert.deepEqual(await failed.json(),{error:'EDITED_DATA_UNAVAILABLE'});
  sourceFailed=false;revokedDuringRead=true;
  const revoked=await expect(h,request(body,headers),403);
  assert.deepEqual(await revoked.json(),{error:'ACCESS_DENIED'});
  assert.equal(reads,4,'one existing approved-reader call per authorized request');
 }
 await import('./national-school-sort-backend-20261215.mjs');
}
if(group==='board'){
 const calls=[];const db={from(table){calls.push(table);const chain={select(){return chain},eq(){return chain},order(){return chain},range(){return chain},then(resolve,reject){return Promise.resolve({data:[],error:null}).then(resolve,reject)}};return chain}};
 const h=createBoardHandler(db,async()=>{throw Error('Unexpected admin check')});
 for(const action of ['reports','questions']){
  const human=await expect(h,request({}, {},'GET','?action='+action),200);assert.ok(Array.isArray((await human.json()).items));
  const agent=await expect(h,request({}, {},'GET','?action='+action+'&format=agent'),200);const d=await agent.json();assert.equal(d.representation,'agent');assert.ok(Array.isArray(d.items));
 }
 await expect(h,request({}, {},'GET','?action=admin_reports'),400);
 assert.equal(calls.length,4);
}
console.log('PASS isolated actual-source HTTP',group,checks);
