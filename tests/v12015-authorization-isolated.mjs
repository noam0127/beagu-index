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
