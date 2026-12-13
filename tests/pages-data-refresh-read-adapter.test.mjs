import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createDataRefreshReadAdapter,generatorPaths} from '../docs/pages-data-refresh-read-adapter-candidate.mjs';
const repo='noam0127/beagu-index',previous='7ce3018d5cb26d876dd08d90bc8c4bc7ea6396f1',head='1964d05dd9cf9d1b35415b79e8c3d8b156ef9194',prod='b73cf32f0a9845dd62524a76e209c73d6e271578',blob='a6e90821c3b0145cf205eeebfa1519edf79340ec',path='.github/workflows/refresh-public-compare-directory.yml',workflow='.github/workflows/beagu-release-controller.yml',data='data/public-compare-school-directory-v1.json',run='60000000001',gid=48960154204,jid=150587257328,tree='a'.repeat(40);
const pinValues=['a96a913a3866068dae31f23e22280b7be498b021','2859691b4f51d8ddfd2d83bd8f44adb166aa242a','c42d101573658a5be494d7eb138a723a1229c836','352a7ea4f733f0856502961e457e3f11fa39101f','3d381db1589a7f2548490283ac39bc36759af199','bde07268f5c4c4481202e5a616ff069aedbe9657','870ad847680ba9e87f71388a9d1ff3624565a79a','3c1dd5bac390ebfa511b34d5c0c06356a2ea0a76'];
const pins=Object.fromEntries(generatorPaths.map((p,i)=>[p,pinValues[i]]));
const bytes=Buffer.from('fixture public directory bytes'),old=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const meta={schema:1,environment:'production',version:'v2.00.14',commit:prod};
const common={head_branch:'main',event:'schedule',run_attempt:1,repository:{full_name:repo},head_repository:{full_name:repo}};
const g={...common,id:gid,path,head_sha:previous,status:'completed',conclusion:'success'};
const j={id:jid,name:'update-public-directory',run_id:gid,head_sha:previous,run_attempt:1,status:'completed',conclusion:'success',steps:['Generate public-only directory','Validate public-only directory','Publish changed verified directory'].map(name=>({name,status:'completed',conclusion:'success'}))};
const log='2026-12-12T09:53:52.9225288Z [main 1964d05] data: refresh approved public school directory\n2026-12-12T09:53:54.7436399Z    7ce3018..1964d05  HEAD -> main';
function fixture(){
 const input={signed:{repository:repo,ref:'refs/heads/main',workflow_ref:repo+'/'+workflow+'@refs/heads/main',event_name:'schedule',run_attempt:'1',run_id:run,sha:head},state:{production_sha:prod,production_version:meta.version,public_data_blob_sha:old,draft_sha:prod},activeJobs:[],lastPublication:{verified:true,controller:previous,production_sha:prod,version:meta.version,blob:old}};
 const treeRows=generatorPaths.map(p=>({path:p,type:'blob',mode:'100644',sha:pins[p]}));
 const routes=new Map([
 ['/commits/'+head,{sha:head,parents:[{sha:previous}],author:{login:'github-actions[bot]'},committer:{login:'github-actions[bot]'},commit:{message:'data: refresh approved public school directory'},files:[{filename:data,status:'modified',sha:blob}]}],
 ['/git/commits/'+previous,{sha:previous,tree:{sha:tree}}],['/git/trees/'+tree+'?recursive=1',{sha:tree,truncated:false,tree:treeRows}],
 ['/git/ref/heads/main',{object:{type:'commit',sha:head}}],['/actions/runs/'+run,{...common,id:run,path:workflow,head_sha:head,status:'in_progress'}],
 ['/pages',{cname:'baeguindex.com',build_type:'workflow'}],['/pages/deployments/'+head,{status:''}],['/deployments?sha='+head+'&environment=github-pages&per_page=100',[]],
 ['/actions/workflows/refresh-public-compare-directory.yml/runs?event=schedule&head_sha='+previous+'&per_page=100',{total_count:1,workflow_runs:[structuredClone(g)]}],
 ['/actions/runs/'+gid+'/attempts/1/jobs?per_page=100',{total_count:1,jobs:[structuredClone(j)]}]
 ]);
 const calls=[],options={token:'fixture-token',sourcePins:pins,logHosts:['logs.example.com'],nonce:()=>String(calls.length)};
 const f={input,routes,calls,options,location:'https://logs.example.com/ephemeral?sig=fixture',log,publicBytes:bytes,meta:{...meta},linked:null};
 options.fetcher=async(url,opts)=>{
  const u=new URL(url);calls.push({host:u.hostname,path:u.pathname,headers:opts.headers,method:opts.method,redirect:opts.redirect});
  assert.equal(opts.method,'GET');
  if(u.hostname==='logs.example.com'){assert(!opts.headers.Authorization);return new Response(f.log);}
  if(u.hostname==='baeguindex.com'){assert(!opts.headers.Authorization);return new Response(u.pathname==='/release-info.json'?JSON.stringify(f.meta):f.publicBytes);}
  assert.equal(u.hostname,'api.github.com');assert.equal(opts.headers.Authorization,'Bearer fixture-token');
  const p=u.pathname.replace('/repos/'+repo,'')+u.search;
  if(p==='/actions/jobs/'+jid+'/logs'){assert.equal(opts.redirect,'manual');return new Response(null,{status:302,headers:{Location:f.location}});}
  assert(routes.has(p),p);return new Response(JSON.stringify(routes.get(p)),{headers:f.linked===p?{Link:'<next>; rel="next"'}:{}});
 };return f;
}
test('provider GET evidence, pinned source tree, actual public Git blob and token-isolated logs',async()=>{const f=fixture(),r=await createDataRefreshReadAdapter(f.options).gather(f.input);assert.equal(r.kind,'prepare_data_refresh_only');assert.equal(r.new_blob,blob);assert.equal(r.old_blob,old);assert.equal(f.calls.filter(c=>c.host==='baeguindex.com').length,4);assert.equal(f.calls.filter(c=>c.host==='logs.example.com').length,1);});
for(const [name,edit] of [
 ['untrusted log redirect',f=>f.location='https://logs.example.com.attacker.invalid/a'],
 ['credential in redirect',f=>f.location='https://name:pass@logs.example.com/a'],
 ['truncated source tree',f=>f.routes.get('/git/trees/'+tree+'?recursive=1').truncated=true],
 ['changed generator code',f=>f.routes.get('/git/trees/'+tree+'?recursive=1').tree[1].sha='f'.repeat(40)],
 ['paginated commit',f=>f.linked='/commits/'+head],
 ['incomplete run list',f=>f.routes.get('/actions/workflows/refresh-public-compare-directory.yml/runs?event=schedule&head_sha='+previous+'&per_page=100').total_count=2],
 ['incomplete jobs',f=>f.routes.get('/actions/runs/'+gid+'/attempts/1/jobs?per_page=100').total_count=2],
 ['untrusted push',f=>f.log='git push origin HEAD:main'],
 ['wrong actual public blob',f=>f.publicBytes=Buffer.from('different')],
 ['wrong public version',f=>f.meta.version='v2.00.13'],
 ['unapproved manual identity',f=>f.input.signed.event_name='workflow_dispatch'],
 ['used provider deployment',f=>f.routes.set('/deployments?sha='+head+'&environment=github-pages&per_page=100',[{id:1}])]
])test(name,async()=>{const f=fixture();edit(f);await assert.rejects(()=>createDataRefreshReadAdapter(f.options).gather(f.input));});
test('source pins must include every dependency; exact log host policy required',()=>{const f=fixture();assert.throws(()=>createDataRefreshReadAdapter({...f.options,sourcePins:{}}));assert.throws(()=>createDataRefreshReadAdapter({...f.options,logHosts:[]}));});

const install='e'.repeat(40);
function bridgeFixture(){
 const f=fixture();
 f.options.installBridgePin=install;
 f.input.signed.sha=install;
 f.routes.set('/commits/'+install,{sha:install,parents:[{sha:head}],files:[{filename:workflow,status:'modified',sha:'f'.repeat(40)}]});
 f.routes.set('/contents/'+data+'?ref='+install,{type:'file',path:data,sha:blob});
 f.routes.set('/git/ref/heads/main',{object:{type:'commit',sha:install}});
 f.routes.set('/actions/runs/'+run,{...common,id:run,path:workflow,head_sha:install,status:'in_progress'});
 f.routes.set('/pages/deployments/'+install,{status:''});
 f.routes.set('/deployments?sha='+install+'&environment=github-pages&per_page=100',[]);
 return f;
}
test('server pinned fresh installation HEAD and actual generator commit are distinct',async()=>{const f=bridgeFixture(),r=await createDataRefreshReadAdapter(f.options).gather(f.input);assert.equal(r.controller,install);assert.equal(r.generator_commit,head);assert.equal(r.new_blob,blob);});
for(const [name,edit] of [
 ['no server pin',f=>delete f.options.installBridgePin],['wrong server pin',f=>f.options.installBridgePin=previous],['merge',f=>f.routes.get('/commits/'+install).parents.push({sha:previous})],['bridge directory modification',f=>f.routes.get('/commits/'+install).files.push({filename:data})],['bridge directory rename',f=>f.routes.get('/commits/'+install).files.push({filename:'other',previous_filename:data})],['bridge blob mismatch',f=>f.routes.get('/contents/'+data+'?ref='+install).sha=old],['incomplete bridge',f=>f.linked='/commits/'+install],['incomplete generator diff',f=>f.linked='/commits/'+head]
])test('server bridge rejects '+name,async()=>{const f=bridgeFixture();edit(f);await assert.rejects(()=>createDataRefreshReadAdapter(f.options).gather(f.input));});

test('accept actual-size release history, reject oversized metadata without truncation',async()=>{
 const f=fixture();f.meta.changes=[''];f.meta.changes[0]='x'.repeat(48113-Buffer.byteLength(JSON.stringify(f.meta)));
 assert.equal(Buffer.byteLength(JSON.stringify(f.meta)),48113);
 assert.equal((await createDataRefreshReadAdapter(f.options).gather(f.input)).kind,'prepare_data_refresh_only');
 const huge=fixture();huge.meta.changes=['x'.repeat(256*1024)];
 await assert.rejects(()=>createDataRefreshReadAdapter(huge.options).gather(huge.input),/read_too_large/);
});

import {sourcePins,onSchedule} from '../docs/pages-general-schedule-candidate.mjs';
test('signed scheduled preflight reads the newly pinned tree, prior SQL snapshot and binds a single atomic data lease',async()=>{
 const f=fixture(),id='11111111-1111-4111-8111-111111111111',prior='22222222-2222-4222-8222-222222222222';
 const state={...f.input.state,draft_version:meta.version};
 f.routes.set('/contents/'+data+'?ref='+head,{type:'file',path:data,sha:blob});
 f.routes.get('/git/trees/'+tree+'?recursive=1').tree.forEach(row=>row.sha=sourcePins[row.path]);
 const previous={...state,active_count:0,previous_job_id:prior,job_status:'deployed',job_target:'production',
  history_action:'prod_apply',job_action:'prod_apply',history_version:meta.version,job_version:meta.version,
  history_sha:prod,job_sha:prod,job_blob:old,completion_matches:true,normal_controller:previousController(),normal_run:'60000000000'};
 function previousController(){return f.input.lastPublication.controller;}
 let claims=0;
 const plan=await onSchedule(f.input.signed,{...f.options,readActiveJob:async()=>null,readState:async()=>state,
  readPrevious:async()=>[previous],claim:async a=>{
   claims++;assert.equal(a.p_previous_job,prior);assert.equal(a.p_generator_run,gid);assert.equal(a.p_controller,head);
   return {id,action:'data_refresh',target:'production',production_sha:prod,version:meta.version,old_blob:old,
    public_data_blob_sha:blob,run_id:Number(run),controller_sha:head,attempt:1,generator_run_id:gid,previous_job_id:prior};
  }});
 assert.equal(plan.normal_lease.base,prod);assert.equal(plan.normal_lease.candidate,prod);assert.equal(plan.normal_lease.blob,blob);
 assert.equal(plan.action,'data_refresh');assert.equal(claims,1);
});
test('push, pending draft, bootstrap and active jobs cannot auto-dispatch or start a new lease',async()=>{
 const f=fixture(),s=f.input.signed,st=f.input.state;
 const deps=(j,state=st)=>({readState:async()=>state,readActiveJob:async()=>j});
 for(const action of ['prod_apply','prod_rollback','data_refresh']){
  assert.equal((await onSchedule(s,deps({action,target:'production',status:'queued'}))).reason,'active_job_owned');
 }
 assert.equal((await onSchedule({...s,event_name:'push'},{})).has_job,false);
 assert.equal((await onSchedule(s,deps(null,{...st,draft_sha:head}))).reason,'pending_draft');
 await assert.rejects(()=>onSchedule(s,deps(null,{})),/bootstrap_requires/);
 await assert.rejects(()=>onSchedule(s,deps({action:'bootstrap'})),/bootstrap_requires/);
 await assert.rejects(()=>onSchedule(s,deps({action:'foreign'})),/unknown_active_route/);
 await assert.rejects(()=>onSchedule({...s,environment:'github-pages'},deps(null)),/invalid_automatic/);
});
