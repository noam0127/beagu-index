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
import {selectSearchHousingIds,readSearchHousingPrices} from '../supabase/functions/_shared/search-housing-batch-v12602.mjs';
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
 // Inject the real honor helpers for the level API; all other unexpected dependencies remain blocked.
 const source=readFileSync(path,'utf8').replace(/^import[^\n]*;\s*$/gm,'');
 const js=stripTypeScriptTypes(source,{mode:'strip'});
 runInNewContext(js,{...(slug==='beagu-level-api'?{createHonorRpcReader,approvedHonorMembership,createReadAdmission,isLevelReadAction,isProtectedLevelReadAction,createActorOccupancy,createReferenceInflight,createOfficeDirectoryInflight,selectSearchHousingIds,readSearchHousingPrices}:{}),Deno:{env:{get:key=>key==='BEAGU_LEVEL3_ENABLED'?'false':'fixture-only'},serve:fn=>{serve=fn}},createClient:()=>client,fetch:()=>block('network'),Request,Response,Headers,TextEncoder,TextDecoder,AbortSignal,URL,crypto,atob,btoa,console},{filename:path});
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
 const db={from(name){assert.ok(['beagu_level_sessions','beagu_level_codes'].includes(name));const q={select(){return q},eq(){return q},gt(){return q},async maybeSingle(){return {data:null,error:null}}};return q},rpc:async name=>{assert.ok(['beagu_consume_login_budget','beagu_earned_challenge_visitor','beagu_issued_challenge_code_level_v1'].includes(name));return {data:name==='beagu_consume_login_budget'?true:null,error:null}}};
 const level=load('beagu-level-api',{db});
 const headers={'X-Beagu-Session':token,'X-Beagu-Level-Session':token};
 const negative=await expect(level,request({action:'login',code:'BG26-0000-0000-0000-0000-0000'}),401);
 assert.equal((await negative.json()).error,'INVALID_CODE');assert.equal(negative.headers.get('access-control-allow-origin'),origin);
 await expect(level,request({action:'verify'},headers),401);
 await expect(level,request({action:'school',schoolId:'ABCDEFG'},headers),401);
 await expect(load('beagu-referral-link-v1',{db}),request({action:'issue',visitor:'00000000-0000-0000-0000-000000000000'},headers),401);
 await expect(load('beagu-postit-api-v1',{db}),request({},headers,'GET','?action=list'),403);

 // DEV-0609: actual Edge source, Request/Response, hashing, and a strictly
 // intercepted RPC. Real authorization/transactions are verified separately
 // in the disposable PostgreSQL fixture; this exercises the HTTP boundary.
 {
  const device='d'.repeat(64),nonce='00000000-0000-4000-8000-000000000020',
   comment='00000000-0000-4000-8000-000000000021';
  const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
  const sessionHash=await hash(token),deviceHash=await hash(device);
  let result={school_id:school,count:1,comments:[{id:comment,body:'synthetic school comment',created_at:'2026-12-09T00:00:00Z',mine:false,likes:1,liked:true,author_uid:'PRIVATE_ACTOR',identity_visitor_id:'PRIVATE_VISITOR',deviceSecret:'PRIVATE_DEVICE'}],author_uid:'PRIVATE_ACTOR'};
  let rpcError=null;const calls=[];
  const comments=load('beagu-postit-api-v1',{db:{rpc:async(name,args)=>{
   assert.equal(name,'beagu_school_comments_v1');
   assert.deepEqual(Object.keys(args).sort(),['p_session_hash','p_device_hash','p_action','p_school_id','p_request_id','p_target_id','p_text','p_liked'].sort());
   calls.push({...args});
   if(args.p_session_hash!==sessionHash||args.p_device_hash!==deviceHash)return {data:{error:'LEVEL2_DEVICE_REQUIRED'},error:null};
   return {data:result,error:rpcError};
  }}});
  const b={action:'school_comments',operation:'list',school_id:school,deviceSecret:device};
  const signed={'X-Beagu-Level-Session':token};
  const checked=async(body,status,headers=signed,method='POST',query='')=>{
   const r=await expect(comments,request(body,headers,method,query),status);
   assert.equal(r.headers.get('cache-control'),'no-store');
   return r.json();
  };
  await checked(b,403,{});
  await checked({...b,deviceSecret:''},403);
  await checked({...b,deviceSecret:'bad'},403);
  await checked(b,403,{'X-Beagu-Level-Session':'invalid'});
  await checked({...b,school_id:'bad'},400);
  await checked({...b,operation:'admin_list'},400);
  await checked(b,405,signed,'GET','?action=school_comments');
  await checked(b,403,{...signed,Origin:'https://untrusted.example'});
  await checked({...b,operation:'create',request_id:nonce,text:'example@example.com'},400);
  await checked({...b,operation:'create',request_id:nonce,text:'가'.repeat(201)},400);
  await checked({...b,operation:'create',request_id:'bad',text:'fixture'},400);
  await checked({...b,operation:'set_like',target_id:comment,liked:'true'},400);
  await checked({...b,operation:'remove',target_id:'bad'},400);
  await checked({...b,text:'x'.repeat(3000)},413);
  assert.equal(calls.length,0,'malformed, unauthenticated, foreign-origin and oversized requests never reach RPC');
  await checked({...b,deviceSecret:'e'.repeat(64)},403);
  const listed=await checked({...b,author_uid:'untrusted',visitor_id:'untrusted'},200);
  assert.deepEqual(Object.keys(listed).sort(),['comments','count','school_id']);
  assert.deepEqual(Object.keys(listed.comments[0]).sort(),['body','created_at','id','liked','likes','mine']);
  assert.equal(listed.comments[0].body,'synthetic school comment');
  assert.equal(calls.at(-1).p_session_hash,sessionHash);assert.equal(calls.at(-1).p_device_hash,deviceHash);
  assert.notEqual(calls.at(-1).p_session_hash,token);assert.notEqual(calls.at(-1).p_device_hash,device);
  assert.equal(calls.at(-1).p_school_id,school);
  assert.ok(!JSON.stringify(listed).includes('PRIVATE_'),'no writer or credential metadata in response');
  result={school_id:'ABCDEFG',count:1,comments:[]};await checked(b,503);
  result={school_id:school,count:1,comments:new Array(31).fill({})};await checked(b,503);
  for(const [error,status] of [['LEVEL2_DEVICE_REQUIRED',403],['NOT_OWNER',403],['TARGET_UNAVAILABLE',404],['POST_RATE_LIMIT',429],['REQUEST_CONFLICT',409],['INVALID_COMMENT',400]]){
   result={error};assert.deepEqual(await checked(b,status),{error});
  }
  const create={...b,operation:'create',request_id:nonce,text:'  synthetic fixture  ',author_uid:'untrusted'};
  result={id:comment,replayed:false,author_uid:'PRIVATE_ACTOR'};
  assert.deepEqual(await checked(create,201),{id:comment,replayed:false});
  assert.equal(calls.at(-1).p_text,'synthetic fixture');assert.equal(calls.at(-1).p_request_id,nonce);
  result={id:comment,replayed:true};assert.deepEqual(await checked(create,200),{id:comment,replayed:true});
  result={likes:1,reported:false,hidden:false,author_uid:'PRIVATE_ACTOR'};
  assert.deepEqual(await checked({...b,operation:'set_like',target_id:comment,liked:true},200),{likes:1,reported:false,hidden:false});
  assert.equal(calls.at(-1).p_liked,true);assert.equal(calls.at(-1).p_target_id,comment);
  result={likes:1,reported:true,hidden:true};await checked({...b,operation:'report',target_id:comment},200);
  assert.equal(calls.at(-1).p_liked,null);
  result={removed:true};assert.deepEqual(await checked({...b,operation:'remove',target_id:comment},200),{removed:true});
  rpcError={message:'PRIVATE_SQL_ERROR'};assert.deepEqual(await checked(b,503),{error:'TEMPORARY_ERROR'});
  const cors=await expect(comments,request({}, {},'OPTIONS'),204);
  assert.ok(cors.headers.get('access-control-allow-headers').includes('x-beagu-level-session'));
  console.log('PASS DEV-0609 actual-source school-comment HTTP boundary (mocked RPC, no production access)');
 }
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
