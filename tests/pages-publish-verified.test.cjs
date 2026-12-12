'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),crypto=require('node:crypto');
const P=require('../scripts/release-manager/pages-publish-verified.cjs');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const sha='a'.repeat(40),job='12345678-1234-4234-8234-123456789012';
const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'noam0127/beagu-index',GITHUB_REF:'refs/heads/main',GITHUB_WORKFLOW_REF:'noam0127/beagu-index/.github/workflows/beagu-release-controller.yml@refs/heads/main',GITHUB_RUN_ID:'100',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:'c'.repeat(40)};
const plan={has_job:true,target:'production',staging_sha:null,job_id:job,production_sha:sha,action:'prod_apply',version:'v2.00.14'};
const meta={schema:1,version:'v2.00.14',environment:'production',commit:sha,builtAt:'fixture'};
const ctx=P.context(env,plan,meta);
const artifact={id:1234,name:'github-pages',expired:false,size_in_bytes:1024};
const data={total_count:1,artifacts:[artifact]};
const files=Object.fromEntries(P.FILES.map(p=>[p,p==='release-info.json'?JSON.stringify(meta):'fixture '+p]));
const expected=Object.fromEntries(Object.entries(files).map(([p,v])=>[p,hash(v)]));
test('trusted signed claim and exact archive only',()=>{
 assert.equal(ctx.sha,sha);
 for(const bad of [{GITHUB_REF:'refs/heads/other'},{GITHUB_WORKFLOW_REF:'other'},{GITHUB_ACTIONS:'false'},{GITHUB_RUN_ID:'0'},{GITHUB_SHA:'synthetic'},{GITHUB_SHA:''}])assert.throws(()=>P.context({...env,...bad},plan,meta));
 for(const bad of [{has_job:false},{staging_sha:sha},{target:'staging'},{production_sha:'bad'},{action:'unknown'},{version:'v2.00.13'}])assert.throws(()=>P.context(env,{...plan,...bad},meta));
 assert.throws(()=>P.context(env,plan,{...meta,commit:'b'.repeat(40)}));
});
test('real controller SHA is separate from approved product SHA; reruns do not invent a commit',()=>{
 const id=P.buildId(ctx);
 assert.equal(id,env.GITHUB_SHA);assert.notEqual(id,ctx.sha);
 assert.equal(P.buildId({...ctx,attempt:'2',run:'101'}),id);
 assert.notEqual(P.buildId({...ctx,controllerSha:'d'.repeat(40)}),id);
 assert.throws(()=>P.buildId({...ctx,controllerSha:'invalid'}));
});
test('strict single artifact, no duplicate/expired/partial listing',()=>{
 assert.equal(P.artifactOf(data),1234);
 for(const bad of [{total_count:2,artifacts:[artifact]},{total_count:0,artifacts:[]},{total_count:2,artifacts:[artifact,{...artifact,id:1235}]},{total_count:1,artifacts:[{...artifact,expired:true}]},{total_count:1,artifacts:[{...artifact,id:0}]}])assert.throws(()=>P.artifactOf(bad));
});
function fixture(mode='ok'){
 let t=0,posts=0,intent=null,reads=0,statusReads=0,logs=[];
 const io={hash,now:()=>t,sleep:async n=>{t+=n;},log:m=>logs.push(m),oidc:async()=>'mock_oidc_token_not_a_real_token',recordIntent:x=>{assert.equal(posts,0);intent=x;},
 api:async(method,p,body)=>{
  if(p.includes('/artifacts?'))return data;
  if(p.startsWith('/git/commits/'))return {sha:mode==='bad_commit'?sha:ctx.controllerSha};
  if(method==='GET'&&posts===0){
   if(mode==='used')return {status:'succeed'};
   if(mode==='empty_status')return {status:''};
   if(mode==='lookup_error')throw Error('network unavailable');
   const e=Error('HTTP 404');e.httpStatus=404;throw e;
  }
  if(method==='POST'){posts++;assert.ok(intent);assert.equal(body.artifact_id,1234);assert.equal(body.pages_build_version,intent.id);if(mode==='lost')throw Error('lost response');return {id:mode==='wrong_id'?sha:intent.id};}
  statusReads++;return {status:mode==='terminal'?'deployment_failed':'succeed'};
 },
 readPublic:async p=>{reads++;if(mode==='stale'&&p==='release-info.json')return JSON.stringify({...meta,commit:'b'.repeat(40)});if(mode==='mixed'&&p==='levels.html')return 'old';if(mode==='stamp'&&p==='release-info.json')return JSON.stringify({...meta,builtAt:'old'});return files[p];}};
 return {io,info:()=>({posts,intent,reads,statusReads,logs})};
}
test('success requires two full matching public rounds after provider success',async()=>{
 const f=fixture();const r=await P.publish(ctx,expected,f.io);
 assert.equal(r.page_url,'https://baeguindex.com/');assert.equal(f.info().posts,1);assert.equal(f.info().reads,8);assert.equal(f.info().statusReads,1);
});
test('stale, mixed or stale stamped public data cannot complete',async()=>{
 for(const mode of ['stale','mixed','stamp']){const f=fixture(mode);await assert.rejects(()=>P.verifyPublic(ctx,expected,f.io,20001),/PUBLICATION_UNCONFIRMED/);assert.ok(f.info().reads>0);}
});
test('ambiguous POST, wrong ID and terminal status fail closed with intent retained',async()=>{
 for(const mode of ['lost','wrong_id','terminal']){const f=fixture(mode);await assert.rejects(()=>P.publish(ctx,expected,f.io));assert.equal(f.info().posts,1);assert.ok(f.info().intent);assert.equal(f.info().reads,0);}
});

test('repair publisher accepts only the incident-pinned approved archive',()=>{
 const same='b73cf32f0a9845dd62524a76e209c73d6e271578';
 assert.throws(()=>P.context(env,{...plan,action:'prod_repair'},meta));
 assert.equal(P.context(env,{...plan,action:'prod_repair',production_sha:same},{...meta,commit:same}).sha,same);
});

test('no POST, no public ACK for reused or ambiguous identity; keep job intent',async()=>{
 for(const mode of ['used','empty_status','lookup_error','bad_commit']){const f=fixture(mode);await assert.rejects(()=>P.publish(ctx,expected,f.io));assert.equal(f.info().posts,0);assert.ok(f.info().intent);assert.equal(f.info().reads,0);}
});

test('only a correctly bound one-time incident lease permits blank status preflight',async()=>{
 const same='b73cf32f0a9845dd62524a76e209c73d6e271578',id='01683dfc-d806-4cbf-b994-0df3cd1a2dd0';
 const signed={...env,GITHUB_EVENT_NAME:'push'};
 const resumePlan={...plan,job_id:id,action:'prod_repair',production_sha:same,resume_lease:{id,run_id:env.GITHUB_RUN_ID,controller_sha:env.GITHUB_SHA,attempt:1}};
 const m={...meta,commit:same};
 assert.equal(P.context(signed,resumePlan,m).resume,true);
 for(const bad of [{GITHUB_RUN_ID:'999'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_SHA:'f'.repeat(40)},{GITHUB_EVENT_NAME:'schedule'}])assert.throws(()=>P.context({...signed,...bad},resumePlan,m));
 assert.throws(()=>P.context(signed,{...resumePlan,action:'prod_apply'},m));
 let count=0;
 const api=async(method,path)=>{assert.equal(method,'GET');if(path.includes('/git/commits/'))return {sha:env.GITHUB_SHA};if(path==='/pages')return {build_type:'workflow'};count++;return {status:''};};
 await P.requireUnusedCommit(env.GITHUB_SHA,api,true);assert.equal(count,2);
 await assert.rejects(()=>P.requireUnusedCommit(env.GITHUB_SHA,api,false),/PAGES_ID_NOT_PROVEN_UNUSED/);
 let reads=0;
 await assert.rejects(()=>P.requireUnusedCommit(env.GITHUB_SHA,async(method,path)=>path.includes('/git/commits/')?{sha:env.GITHUB_SHA}:path==='/pages'?{}:{status:++reads===1?'':'succeed'},true),/incident deployment state changed/);
});

test('incident preflight never mistakes missing Pages access or changing second read for absent deployment',async()=>{
 for(const failAt of ['/pages','second']){
  let reads=0;
  const api=async(method,path)=>{
   if(path.includes('/git/commits/'))return {sha:env.GITHUB_SHA};
   if(path==='/pages'&&failAt!=='/pages')return {build_type:'workflow'};
   if(path.startsWith('/pages/deployments/')&&++reads===1)return {status:''};
   const e=Error('HTTP 404');e.httpStatus=404;throw e;
  };
  await assert.rejects(()=>P.requireUnusedCommit(env.GITHUB_SHA,api,true),/HTTP 404/);
 }
});

const nenv={...env,GITHUB_EVENT_NAME:'workflow_dispatch'};
const lease={job_id:job,base:'b'.repeat(40),candidate:sha,blob:'d'.repeat(40),controller:env.GITHUB_SHA,run_id:env.GITHUB_RUN_ID,attempt:1};
const nctx=P.context(nenv,{...plan,normal_lease:lease},meta);
const digest='sha256:'+'e'.repeat(64);
const na={...artifact,digest,workflow_run:{id:100,head_sha:env.GITHUB_SHA,head_branch:'main',repository_id:1354330944,head_repository_id:1354330944}};
const permit={kind:'publish_once_no_ack',lease,version:meta.version,artifact_id:na.id,artifact_digest:digest};
function normalFixture(mode='ok'){
 let t=0,posts=0,permits=0,lists=0,reads=0,issued=false,intent=null;
 const io={hash,now:()=>t,sleep:async n=>{t+=n;},log:()=>{},recordIntent:x=>{if(intent)throw Error('already intended');intent=x;},
 authorizeNormal:async()=>{permits++;assert.ok(intent);if(mode==='lost_permit')throw Error('lost permit');issued=true;return mode==='wrong_permit'?{...permit,artifact_id:999}:permit;},
 oidc:async()=>{assert.ok(issued);return 'mock_oidc_token_not_a_real_token';},
 api:async(method,p,body)=>{
  if(p.includes('/artifacts?')){lists++;return {total_count:1,artifacts:[mode==='changed_artifact'&&lists===2?{...na,digest:'sha256:'+'f'.repeat(64)}:na]};}
  if(p.startsWith('/git/commits/'))return {sha:env.GITHUB_SHA};
  if(p==='/pages')return {cname:'baeguindex.com',build_type:'workflow'};
  if(method==='POST'){posts++;assert.ok(issued&&intent);assert.equal(body.artifact_id,na.id);assert.equal(body.pages_build_version,env.GITHUB_SHA);if(mode==='lost_post')throw Error('lost POST');return {id:env.GITHUB_SHA};}
  if(posts===0){if(mode==='missing_pages'){const e=Error('404');e.httpStatus=404;throw e;}return {status:mode==='used'?'succeed':''};}
  return {status:'succeed'};
 },readPublic:async p=>{reads++;return files[p];}};
 return {io,info:()=>({posts,permits,lists,reads,intent})};
}
test('normal existing publisher consumes exactly one signed permit and posts once with re-read artifact',async()=>{
 const f=normalFixture();await P.publish(nctx,expected,f.io);
 assert.equal(f.info().posts,1);assert.equal(f.info().permits,1);assert.equal(f.info().lists,2);assert.equal(f.info().reads,8);
});
test('normal never falls back to legacy on malformed permit, uncertain response or changed provider',async()=>{
 for(const mode of ['lost_permit','wrong_permit','changed_artifact','used','missing_pages','lost_post']){
  const f=normalFixture(mode);await assert.rejects(()=>P.publish(nctx,expected,f.io));
  assert.equal(f.info().permits,1);assert.equal(f.info().posts,mode==='lost_post'?1:0);assert.equal(f.info().reads,0);assert.ok(f.info().intent);
  await assert.rejects(()=>P.publish(nctx,expected,f.io));assert.equal(f.info().permits,1);
 }
 const f=normalFixture();delete f.io.authorizeNormal;await assert.rejects(()=>P.publish(nctx,expected,f.io));assert.equal(f.info().posts,0);
});
test('normal artifact exact run, repo and digest; legacy and incident path unaffected',()=>{
 for(const a of [{...na,expired:true},{...na,digest:''},{...na,workflow_run:{...na.workflow_run,id:999}},{...na,workflow_run:{...na.workflow_run,head_repository_id:1}}])assert.throws(()=>P.normalArtifactOf({total_count:1,artifacts:[a]},nctx));
 assert.throws(()=>P.normalArtifactOf({total_count:2,artifacts:[na,{...na,id:1235,expired:true}]},nctx));
 for(const bad of [{GITHUB_EVENT_NAME:'schedule'},{GITHUB_RUN_ATTEMPT:'2'}])assert.throws(()=>P.context({...nenv,...bad},{...plan,normal_lease:lease},meta));
 assert.throws(()=>P.context(nenv,{...plan,normal_lease:{...lease,run_id:'999'}},meta));
});
