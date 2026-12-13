import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {createHash} from 'node:crypto';
import {controllerBlob} from '../docs/pages-general-eligibility-candidate.mjs';
import {sourcePins} from '../docs/pages-general-schedule-candidate.mjs';

const repo='noam0127/beagu-index',path='.github/workflows/beagu-release-controller.yml';
const head='c'.repeat(40),job='11111111-1111-4111-8111-111111111111',run=60000000001;
const mpath='scripts/release-manager/normal-release-manifest.json',bp='data/public-compare-school-directory-v1.json';
const file=p=>Deno.readFileSync(p),blob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const manifest=JSON.parse(Deno.readTextFileSync(mpath)),token='github_pat_offline_fixture_only';
const repoRoot='https://api.github.com/repos/'+repo;
const {base,candidate,version}=manifest,summary='approved fixture';
const state={production_sha:base,production_version:'v2.00.14',draft_sha:candidate,draft_version:version,draft_summary:summary,public_data_blob_sha:manifest.blob};
const jwt=aal=>'fixture.'+Buffer.from(JSON.stringify({sub:'owner',session_id:'verified-session',aal})).toString('base64url')+'.fixture';
let handler,f;
function reset(){
 f={active:null,posts:0,reads:0,writes:[],workflow:200,status:200,validMfa:true,sites:[],readback:true,
  raw:JSON.stringify({workflow_run_id:run}),source:controllerBlob,deployments:[],manifest};
 globalThis.fixtureClaims={repository:repo,ref:'refs/heads/main',workflow_ref:repo+'/'+path+'@refs/heads/main',sha:head,event_name:'workflow_dispatch',run_attempt:'1',run_id:String(run)};
}
const data=value=>({data:value,error:null});
const db={
 auth:{getUser:async()=>data({user:{id:'owner'}})},
 from(table){
  let filter={};
  const q={select(){return q},eq(k,v){filter[k]=v;return q},in(){return q},order(){return q},limit(){return q},
   single(){
    if(table==='beagu_site_release_state_v1')return data(state);
    assert.equal(table,'beagu_site_release_jobs_v1');assert.equal(filter.id,job);
    return data({...f.active,...(!f.readback?{dispatch_workflow_run_id:run+1}:{})});
   },
   maybeSingle(){
    if(table==='beagu_admin_accounts')return data({enabled:true,role:'owner'});
    assert.equal(table,'beagu_site_release_jobs_v1');
    return data(filter.target?{dispatch_http_status:403,dispatch_outcome:'dispatch_permission_denied'}:f.active);
   }};
  return q;
 },
 rpc(name,p){
  if(name==='beagu_admin_active_mfa_session')return data(f.validMfa&&p.p_user==='owner'&&p.p_session==='verified-session');
  f.writes.push(name);
  if(name==='beagu_release_enqueue_approved_v1'){
   assert.equal(p.p_controller,head);assert.equal(p.p_blob,manifest.blob);
   f.active={...p.p_job,id:job,normal_expected_controller:head,status:'queued'};
   return data({id:job});
  }
  if(name==='beagu_release_reserve_normal_dispatch_v1'){
   if(f.active.dispatch_requested_at)return data({error:'dispatch_already_reserved'});
   f.active.dispatch_requested_at=new Date().toISOString();
   return data({ok:true,job_id:job,candidate_sha:candidate,reserved_at:f.active.dispatch_requested_at});
  }
  if(name==='beagu_release_record_normal_dispatch_v1'){
   Object.assign(f.active,{dispatch_result_at:new Date().toISOString(),dispatch_outcome:p.p_outcome,dispatch_http_status:p.p_http,dispatch_workflow_run_id:p.p_run});
   return data({ok:true,job_id:job,candidate_sha:candidate,reserved_at:p.p_reserved_at,outcome:p.p_outcome,http_status:p.p_http,run_id:p.p_run});
  }
  if(name==='beagu_release_claim_normal_v1'){
   assert.equal(p.p_run,run);assert.equal(p.p_controller,head);assert.equal(p.p_candidate,candidate);
   return data({id:job,run_id:run,controller_sha:head,attempt:1,production_sha:candidate,public_data_blob_sha:manifest.blob});
  }
  throw Error('unexpected fixture rpc');
 }
};
const asFile=(path,b)=>({type:'file',path,sha:blob(b),encoding:'base64',content:Buffer.from(b).toString('base64')});
async function fetcher(url,options){
 const u=new URL(url),r=globalThis.fixtureClaims;
 if(u.origin==='https://baeguindex.com'){
  assert(!options.headers.Authorization);assert.equal(options.method,'GET');
  f.sites.push(u.pathname);
  return u.pathname==='/release-info.json'?Response.json({schema:1,environment:'production',commit:base,version:state.production_version}):new Response(file(bp));
 }
 if(url==='https://api.github.com/user')return Response.json({login:'noam0127',id:f.other?1:128855058});
 if(url===repoRoot)return Response.json({full_name:repo,id:1354330944,owner:{id:128855058},permissions:{push:!f.noPush,admin:true}});
 assert(url.startsWith(repoRoot+'/'));assert.equal(options.headers.Authorization,'Bearer '+token);
 const k=url.slice(repoRoot.length);
 if(options.method==='POST'){
  assert.equal(k,'/actions/workflows/beagu-release-controller.yml/dispatches');
  assert.deepEqual(JSON.parse(options.body),{ref:'main'});assert.equal(options.redirect,'error');f.posts++;
  if(f.timeout)throw Error('transport timeout');
  return new Response(f.status===204?null:f.raw,{status:f.status});
 }
 f.reads++;
 const routes={
  ['/compare/'+base+'...'+candidate]:{status:'ahead',merge_base_commit:{sha:base},files:[{filename:'index.html'}]},
  ['/contents/release-candidate.json?ref='+candidate]:asFile('release-candidate.json',Buffer.from(JSON.stringify({version,summary}))),
  ['/actions/runs?head_sha='+candidate+'&per_page=100']:{total_count:6,workflow_runs:['clean-release-validation','v121-browser-ui','v121-games-challenge','v121-authorization-privacy','v121-school-data','v121-ai-mcp-publication'].map((name,i)=>({head_sha:candidate,id:i+1,run_number:2,run_attempt:2,head_repository:{full_name:repo},path:'.github/workflows/'+name+'.yml',status:'completed',conclusion:f.ciFailed&&i===1?'failure':'success'}))},
  '/actions/workflows/beagu-release-controller.yml':{id:425621535,state:'active',path},
  '/git/ref/heads/main':{object:{type:'commit',sha:head}},
  ['/git/commits/'+head]:{sha:head},
  ['/contents/'+mpath+'?ref='+head]:asFile(mpath,Buffer.from(JSON.stringify(f.manifest))),
  ['/contents/'+bp+'?ref='+head]:{type:'file',path:bp,sha:manifest.blob},
  ['/contents/'+path+'?ref='+head]:{type:'file',path,sha:f.source},
  '/pages':{cname:'baeguindex.com',build_type:'workflow'},
  ['/pages/deployments/'+head]:{status:''},
  ['/deployments?sha='+head+'&environment=github-pages&per_page=100']:f.deployments,
  ['/actions/runs/'+run]:{id:run,head_sha:head,head_branch:'main',event:r.event_name,path,repository:{full_name:repo},head_repository:{full_name:repo},run_attempt:1,status:'in_progress'}
 };
 assert(Object.hasOwn(routes,k),k);
 if(k===f.deny)return new Response(token,{status:403});
 return Response.json(routes[k],{status:k==='/actions/workflows/beagu-release-controller.yml'?f.workflow:200});
}
globalThis.fixtureDB=db;
Deno.env.get=k=>({BEAGU_RELEASE_DISPATCH_TOKEN:token,...f?.env})[k];
Deno.serve=fn=>{handler=fn;};
globalThis.fetch=fetcher;
await import('../docs/pages-general-release-manager-v19-preflight-candidate.ts');
async function call(action,extra={},bearer=jwt('aal2')){
 const res=await handler(new Request('https://fixture.invalid',{method:'POST',headers:{Authorization:'Bearer '+bearer},body:JSON.stringify({action,...extra})}));
 const body=await res.json();assert(!JSON.stringify(body).includes(token));
 return {status:res.status,...body};
}
const apply=()=>call('prod_direct_apply',{candidate_sha:candidate,expected_production_sha:base,confirmed_direct:true});
const worker=a=>call(a,{},'fixture-worker');
Deno.test('hosted rollback source, approved directory, generator and installed workflow blobs are pinned',()=>{
 assert.equal(blob(file('docs/pages-785-resume-release-manager-v17-candidate.ts')),'360ee9bc748a9b627a27e0f5860e953da1c8cef3');
 assert.equal(blob(file(path)),controllerBlob);assert.equal(blob(file(bp)),manifest.blob);
 for(const [k,pin] of Object.entries(sourcePins))assert.equal(blob(file(k)),pin,k);
});
Deno.test('AAL2 and original OIDC checks run before any release operation',async()=>{
 reset();assert.equal((await call('dispatch_diagnose',{},jwt('aal1'))).status,403);
 f.validMfa=false;assert.equal((await apply()).status,403);
 assert.equal((await call('worker_normal_preflight')).status,403);
 for(const op of ['worker_next','worker_complete','worker_fail'])assert.equal((await worker(op)).status,409);
 assert.deepEqual([f.posts,f.reads,f.writes.length],[0,0,0]);
});
Deno.test('owner diagnostic returns only read evidence including the latest failed HTTP when idle',async()=>{
 reset();const r=await call('dispatch_diagnose');
 assert.equal(r.ready,true);assert.equal(r.dispatch_write,'unverified');assert.equal(r.last_http,403);
 assert.deepEqual([f.posts,f.writes.length],[0,0]);
});
for(const [name,edit] of [
 ['mismatched account',()=>f.other=true],['no push access',()=>f.noPush=true],['one failed upstream',()=>f.ciFailed=true],['workflow 403',()=>f.workflow=403],['deployments 403',()=>f.deny='/deployments?sha='+head+'&environment=github-pages&per_page=100'],
 ['Pages 403',()=>f.deny='/pages'],['unreviewed workflow',()=>f.source='f'.repeat(40)],
 ['used main',()=>f.deployments=[{id:8}]],['other candidate',()=>f.manifest={...manifest,candidate:'a'.repeat(40)}]
])Deno.test('no approval or dispatch on '+name,async()=>{
 reset();edit();assert.equal((await apply()).status,409);assert.deepEqual([f.posts,f.writes.length],[0,0]);
});
for(const [name,edit,outcome] of [
 ['exact 200',()=>{},'dispatched'],['403',()=>f.status=403,'dispatch_permission_denied'],
 ['204',()=>f.status=204,'dispatch_reconciliation_required'],['lost response',()=>f.timeout=true,'dispatch_reconciliation_required'],
 ['readback mismatch',()=>f.readback=false,'dispatch_reconciliation_required']
])Deno.test('hosted dispatch path '+name+' never retries',async()=>{
 reset();edit();const r=await apply();assert.equal(r.status,202);assert.equal(r.dispatch,outcome);
 assert.equal((await call('wake_approved_job',{job_id:job,candidate_sha:candidate})).status,409);
 globalThis.fixtureClaims.event_name='schedule';assert.equal((await worker('worker_normal_preflight')).has_job,false);
 globalThis.fixtureClaims.event_name='workflow_dispatch';
 if(name==='exact 200')assert.equal((await worker('worker_normal_preflight')).production_sha,candidate);
 else if(name!=='readback mismatch')assert.equal((await worker('worker_normal_preflight')).status,409);
 assert.equal(f.writes.filter(k=>k==='beagu_release_claim_normal_v1').length,name==='exact 200'?1:0);
 assert.equal(f.posts,1);
});

Deno.test('unreviewed or empty download configuration blocks admission for either channel',async()=>{
 for(const key of ['BEAGU_RELEASE_ARTIFACT_DOWNLOAD_HOSTS','BEAGU_RELEASE_LOG_DOWNLOAD_HOSTS']){
  for(const val of ['', 'fixture.example.com', '*.blob.core.windows.net']){
   reset();f.env={[key]:val};assert.equal((await apply()).status,409);assert.deepEqual([f.posts,f.writes.length],[0,0]);
  }
 }
});
Deno.test('signed installation never reserves or publishes with unavailable storage',async()=>{
 reset();globalThis.fixtureClaims.event_name='push';
 const old=console.info,items=[];console.info=x=>items.push(x);
 try{assert.equal((await worker('worker_normal_preflight')).has_job,false);}finally{console.info=old;}
 assert.deepEqual([f.posts,f.writes.length],[0,0]);assert.equal(items.length,2);assert(!items.join().includes(token));
 assert.deepEqual(JSON.parse(items.find(x=>x.startsWith('BEAGU_RELEASE_INSTALL_V1 ')).split(' ')[1]),{head,controller:'ready',candidate:'ready',archive:'unverified',log:'unverified'});
});
