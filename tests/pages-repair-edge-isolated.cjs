// Execute actual candidate Edge source with isolated Supabase, GitHub and OIDC mocks.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{stripTypeScriptTypes}=require('node:module'),{randomUUID}=require('node:crypto');
const CUR='b73cf32f0a9845dd62524a76e209c73d6e271578',OLD='118d4b49475e0a6f56b5d462e39ebeddb3ef6c1d',BLOB='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3',PROTOCOL='approved-v20014-publication-repair-v1',REPO='noam0127/beagu-index';
const state={id:1,production_sha:CUR,production_version:'v2.00.14',draft_sha:CUR,draft_version:'v2.00.14',public_data_blob_sha:BLOB};
const jobs=[];let handler,publicReads=0,repairCalls=0,completeCalls=0,observed=OLD,oidcAllowed=true,dispatchMode=200;
function query(table){
 let op='select',value=null,filters=[];
 const rows=()=>table==='beagu_site_release_state_v1'?[state]:table==='beagu_site_release_jobs_v1'?jobs:table==='beagu_admin_accounts'?[{user_id:'owner',role:'owner',enabled:true}]:[];
 const execute=()=>{let found=rows().filter(r=>filters.every(f=>f(r)));if(op==='update')found.forEach(r=>Object.assign(r,value));return {data:found,error:null};};
 const q={select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},in(k,v){filters.push(r=>v.includes(r[k]));return q},neq(k,v){filters.push(r=>r[k]!==v);return q},is(k,v){filters.push(r=>r[k]==v);return q},order(){return q},limit(){return q},update(v){op='update';value=v;return q},async single(){const r=execute();return {...r,data:r.data[0]||null}},async maybeSingle(){return q.single()},then(a,b){return Promise.resolve(execute()).then(a,b)}};return q;
}
const db={from:query,auth:{getUser:async()=>({data:{user:{id:'owner'}},error:null})},rpc:async(name,args)=>{
 if(name!=='beagu_release_transition_v2')return {data:true,error:null};
 let data;const p=args.p_payload;
 if(args.p_action==='repair_v20014'){repairCalls++;assert.deepEqual(JSON.parse(JSON.stringify(p)),{sha:CUR,observed_sha:OLD,data_blob_sha:BLOB});let id='00000000-0000-4000-8000-000000000002';jobs.push({id,action:'prod_repair',target:'production',status:'queued',from_sha:CUR,to_sha:CUR,version:'v2.00.14',public_data_blob_sha:BLOB});data={id};}
 else if(args.p_action==='complete'){completeCalls++;const j=jobs.find(x=>x.id===p.job_id);j.status='deployed';data={ok:true,version:j.version,url:'https://baeguindex.com/'};}
 else if(args.p_action==='reserve_dispatch')data={ok:true};
 else throw Error('unexpected transition '+args.p_action);
 return {data,error:null};
}};
const fetch=async url=>{
 const s=String(url);
 if(s.startsWith('https://baeguindex.com/release-info.json?repair_check=')){publicReads++;return new Response(JSON.stringify({schema:1,environment:'production',commit:observed,version:observed===CUR?'v2.00.14':'v2.00.13'}),{status:200});}
 if(s.includes('/dispatches'))return new Response(dispatchMode===204?null:JSON.stringify(dispatchMode===200?{workflow_run_id:55555}:{}),{status:dispatchMode});
 throw Error('unexpected request '+s);
};
const context={createClient:()=>db,createRemoteJWKSet:()=>({}),jwtVerify:async()=>({payload:{repository:oidcAllowed?REPO:'other',ref:'refs/heads/main',workflow_ref:REPO+'/.github/workflows/beagu-release-controller.yml@refs/heads/main',event_name:'push'}}),Deno:{env:{get:k=>k==='BEAGU_RELEASE_DISPATCH_TOKEN'?'mock-token':''},serve:fn=>handler=fn},URL,Request,Response,TextDecoder,Uint8Array,AbortSignal,atob,fetch,crypto:{randomUUID},console};
const src=fs.readFileSync('docs/pages-repair-release-manager-v16-candidate.ts','utf8');
vm.runInNewContext(stripTypeScriptTypes(src.replace(/^import .*;$/gm,''),{mode:'strip'}),context);
const jwt='stub.'+Buffer.from(JSON.stringify({sub:'owner',aal:'aal2',session_id:'session'})).toString('base64url')+'.stub';
async function call(action,fields={},token='worker.stub.token'){const headers={'Content-Type':'application/json',Origin:'https://baeguindex.com'};if(token)headers.Authorization='Bearer '+token;const r=await handler(new Request('https://example.test',{method:'POST',headers,body:JSON.stringify({action,...fields})}));return {status:r.status,body:await r.json()};}
(async()=>{
 const next={head_sha:'a'.repeat(40),data_blob_sha:BLOB,repair_protocol:PROTOCOL};
 assert.equal((await call('worker_next',next,null)).status,401);
 oidcAllowed=false;assert.equal((await call('worker_next',next)).status,403);oidcAllowed=true;
 assert.equal((await call('worker_next',{head_sha:next.head_sha,data_blob_sha:BLOB})).body.has_job,false);assert.equal(repairCalls,0);assert.equal(publicReads,0);
 observed=CUR;assert.equal((await call('worker_next',next)).body.has_job,false);assert.equal(repairCalls,0);assert.equal(publicReads,2);
 observed=OLD;const plan=(await call('worker_next',next)).body;assert.equal(plan.action,'prod_repair');assert.equal(plan.production_sha,CUR);assert.equal(plan.staging_sha,null);assert.equal(repairCalls,1);assert.equal(jobs.length,1);assert.equal(jobs[0].status,'running');
 assert.equal((await call('worker_complete',{job_id:plan.job_id})).body.error,'repair_scope_mismatch');
 assert.equal((await call('worker_complete',{job_id:plan.job_id,repair_protocol:PROTOCOL})).body.error,'repair_publication_unconfirmed');assert.equal(completeCalls,0);assert.equal(jobs[0].status,'running');
 observed=CUR;assert.equal((await call('worker_complete',{job_id:plan.job_id,repair_protocol:PROTOCOL})).status,200);assert.equal(completeCalls,1);assert.equal(jobs[0].status,'deployed');
 assert.equal((await call('worker_next',next)).body.has_job,false);assert.equal(repairCalls,1);
 jobs.push({id:'00000000-0000-4000-8000-000000000003',action:'prod_apply',target:'production',status:'queued',from_sha:CUR,to_sha:'c'.repeat(40)});
 const pending=jobs.at(-1),wake={job_id:pending.id,candidate_sha:pending.to_sha};
 let result=await call('wake_approved_job',wake,jwt);assert.equal(result.body.dispatch,'dispatched');assert.equal(pending.dispatch_workflow_run_id,55555);assert.equal(pending.dispatch_http_status,200);
 dispatchMode=403;result=await call('wake_approved_job',wake,jwt);assert.equal(result.body.dispatch,'dispatch_permission_denied');assert.equal(pending.dispatch_http_status,403);assert.equal(pending.dispatch_workflow_run_id,null);
 dispatchMode=401;result=await call('wake_approved_job',wake,jwt);assert.equal(result.body.dispatch,'dispatch_auth_invalid');assert.equal(pending.dispatch_http_status,401);
 console.log('PASS actual Edge source: signed one-time repair, observed live verification, no replay, ack guard, dispatch result and run ID');
})().catch(e=>{console.error(e);process.exitCode=1});
