// Execute actual candidate Edge source with isolated Supabase, GitHub and OIDC mocks.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{stripTypeScriptTypes}=require('node:module'),{randomUUID}=require('node:crypto');
const CUR='b73cf32f0a9845dd62524a76e209c73d6e271578',OLD='118d4b49475e0a6f56b5d462e39ebeddb3ef6c1d',BLOB='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3',PROTOCOL='approved-v20014-publication-repair-v1',REPO='noam0127/beagu-index';
const RESUME='incident-785-same-job-resume-v1',RID='01683dfc-d806-4cbf-b994-0df3cd1a2dd0',RUN='60000000000',HEAD='c'.repeat(40),FAILED='ecfcac62567177ae5e65ba856a9b6eedfe8fa3dc',SYN='74d2d99108bc95fba80688a0d2cfa356cd49ac73';
let resumeCalls=0,goodEvidence=true,providerPublished=false,runClaim=RUN,headClaim=HEAD,attempt='1',event='push';
const state={id:1,production_sha:CUR,production_version:'v2.00.14',draft_sha:CUR,draft_version:'v2.00.14',public_data_blob_sha:BLOB};
const jobs=[];let handler,publicReads=0,repairCalls=0,completeCalls=0,observed=OLD,oidcAllowed=true,dispatchMode=200;
function query(table){
 let op='select',value=null,filters=[];
 const rows=()=>table==='beagu_site_release_state_v1'?[state]:table==='beagu_site_release_jobs_v1'?jobs:table==='beagu_admin_accounts'?[{user_id:'owner',role:'owner',enabled:true}]:[];
 const execute=()=>{let found=rows().filter(r=>filters.every(f=>f(r)));if(op==='update')found.forEach(r=>Object.assign(r,value));return {data:found,error:null};};
 const q={select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},in(k,v){filters.push(r=>v.includes(r[k]));return q},neq(k,v){filters.push(r=>r[k]!==v);return q},is(k,v){filters.push(r=>r[k]==v);return q},order(){return q},limit(){return q},update(v){op='update';value=v;return q},async single(){const r=execute();return {...r,data:r.data[0]||null}},async maybeSingle(){return q.single()},then(a,b){return Promise.resolve(execute()).then(a,b)}};return q;
}
const db={from:query,auth:{getUser:async()=>({data:{user:{id:'owner'}},error:null})},rpc:async(name,args)=>{
 if(name==='beagu_release_resume_785_v1'){
  resumeCalls++;const j=jobs.find(x=>x.id===RID);if(j.repair_resume_run_id)return {data:{error:'resume_already_reserved'},error:null};
  assert.equal(args.p_run_id,RUN);assert.equal(args.p_controller_sha,HEAD);assert.equal(args.p_observed_sha,OLD);
  Object.assign(j,{repair_resume_run_id:RUN,repair_resume_controller_sha:HEAD,repair_resume_claimed_at:'fixture'});
  return {data:{id:RID,run_id:RUN,controller_sha:HEAD,attempt:1},error:null};
 }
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
 const path=s.replace('https://api.github.com/repos/'+REPO,'');
 const json=(v,status=200)=>new Response(JSON.stringify(v),{status});
 if(path==='/actions/runs/48930202354')return json({id:48930202354,head_sha:FAILED,head_branch:'main',event:'push',run_attempt:1,status:'completed',conclusion:goodEvidence?'failure':'success'});
 if(path==='/actions/runs/48930202354/jobs?per_page=100')return json({jobs:[{id:150490320422,status:'completed',conclusion:'failure',steps:[{name:'Claim signed release job (GitHub Actions OIDC)',conclusion:'success'},{name:'Build immutable production and optional preview snapshots',conclusion:'success'},{name:'Publish tested release artifact with unique ID and verify public bytes',conclusion:'failure'},{name:'Store successful release and history',conclusion:'skipped'}]}]});
 if(path==='/actions/runs/48930202354/artifacts?per_page=100')return json({artifacts:[{id:16596923364,name:'github-pages'}]});
 if(path==='/actions/runs/'+RUN)return json({id:Number(RUN),head_sha:HEAD,head_branch:'main',event:'push',run_attempt:1,status:'in_progress'});
 if(path==='/pages')return json({build_type:'workflow'});
 if(path==='/git/commits/'+SYN)return json({},404);
 if(path==='/git/commits/'+HEAD)return json({sha:HEAD});
 if(path==='/git/ref/heads/main')return json({object:{sha:HEAD}});
 if(path==='/pages/deployments/'+SYN)return json({status:''});
 if(path==='/pages/deployments/'+HEAD)return json({status:providerPublished?'succeed':''});
 if(path==='/pages/deployments/fd85a77fa465c96dcb3f1c2ea6af98e83d8d5ce6')return json({status:'succeed'});
 throw Error('unexpected request '+s);
};
const context={createClient:()=>db,createRemoteJWKSet:()=>({}),jwtVerify:async()=>({payload:{repository:oidcAllowed?REPO:'other',ref:'refs/heads/main',workflow_ref:REPO+'/.github/workflows/beagu-release-controller.yml@refs/heads/main',event_name:event,environment:'github-pages',run_id:runClaim,run_attempt:attempt,sha:headClaim}}),Deno:{env:{get:k=>k==='BEAGU_RELEASE_DISPATCH_TOKEN'?'mock-token':''},serve:fn=>handler=fn},URL,Request,Response,TextDecoder,Uint8Array,AbortSignal,atob,fetch,crypto:{randomUUID},console};
const src=fs.readFileSync('docs/pages-785-resume-release-manager-v17-candidate.ts','utf8');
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
 // Isolate the exact already-running incident from earlier generic fixture cases.
 jobs.length=0;observed=OLD;
 const j={id:RID,action:'prod_repair',target:'production',status:'running',from_sha:CUR,to_sha:CUR,version:'v2.00.14',public_data_blob_sha:BLOB};
 jobs.push(j);
 const resumeNext={head_sha:HEAD,data_blob_sha:BLOB,repair_protocol:PROTOCOL,resume_protocol:RESUME};
 assert.equal((await call('worker_next',resumeNext,null)).status,401);
 oidcAllowed=false;assert.equal((await call('worker_next',resumeNext)).status,403);oidcAllowed=true;
 event='schedule';assert.equal((await call('worker_next',resumeNext)).body.has_job,false);event='push';
 attempt='2';assert.equal((await call('worker_next',resumeNext)).body.has_job,false);attempt='1';
 assert.equal((await call('worker_next',{...resumeNext,head_sha:'d'.repeat(40)})).body.error,'resume_scope_mismatch');
 goodEvidence=false;assert.equal((await call('worker_next',resumeNext)).body.error,'resume_provider_unverified');goodEvidence=true;
 providerPublished=true;assert.equal((await call('worker_next',resumeNext)).body.error,'resume_provider_unverified');providerPublished=false;
 observed=CUR;assert.equal((await call('worker_next',resumeNext)).body.error,'resume_provider_unverified');observed=OLD;
 assert.equal(resumeCalls,0);
 const lease=(await call('worker_next',resumeNext)).body;assert.equal(lease.job_id,RID);assert.equal(lease.resume_lease.run_id,RUN);assert.equal(jobs.length,1);assert.equal(j.status,'running');assert.equal(resumeCalls,1);
 assert.equal((await call('worker_next',resumeNext)).body.has_job,false);assert.equal(resumeCalls,1);
 const ack={job_id:RID,repair_protocol:PROTOCOL,resume_protocol:RESUME};
 assert.equal((await call('worker_complete',{job_id:RID,repair_protocol:PROTOCOL})).body.error,'resume_lease_mismatch');
 runClaim='60000000001';assert.equal((await call('worker_complete',ack)).body.error,'resume_lease_mismatch');runClaim=RUN;
 assert.equal((await call('worker_fail',ack)).body.error,'resume_reconciliation_required');assert.equal(j.status,'running');
 assert.equal((await call('worker_complete',ack)).body.error,'resume_provider_unconfirmed');
 providerPublished=true;assert.equal((await call('worker_complete',ack)).body.error,'repair_publication_unconfirmed');
 observed=CUR;assert.equal((await call('worker_complete',ack)).status,200);assert.equal(j.status,'deployed');
 console.log('PASS actual v18 candidate: original paths plus exact signed one-time same-job resume, provider checks, no replay, wrong-run ACK rejection and public readback');
})().catch(e=>{console.error(e);process.exitCode=1});
