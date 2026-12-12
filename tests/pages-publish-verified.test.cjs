'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),crypto=require('node:crypto');
const P=require('../scripts/release-manager/pages-publish-verified.cjs');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const sha='a'.repeat(40),job='12345678-1234-4234-8234-123456789012';
const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'noam0127/beagu-index',GITHUB_REF:'refs/heads/main',GITHUB_WORKFLOW_REF:'noam0127/beagu-index/.github/workflows/beagu-release-controller.yml@refs/heads/main',GITHUB_RUN_ID:'100',GITHUB_RUN_ATTEMPT:'1'};
const plan={has_job:true,target:'production',staging_sha:null,job_id:job,production_sha:sha,action:'prod_apply',version:'v2.00.14'};
const meta={schema:1,version:'v2.00.14',environment:'production',commit:sha,builtAt:'fixture'};
const ctx=P.context(env,plan,meta);
const artifact={id:1234,name:'github-pages',expired:false,size_in_bytes:1024};
const data={total_count:1,artifacts:[artifact]};
const files=Object.fromEntries(P.FILES.map(p=>[p,p==='release-info.json'?JSON.stringify(meta):'fixture '+p]));
const expected=Object.fromEntries(Object.entries(files).map(([p,v])=>[p,hash(v)]));
test('trusted signed claim and exact archive only',()=>{
 assert.equal(ctx.sha,sha);
 for(const bad of [{GITHUB_REF:'refs/heads/other'},{GITHUB_WORKFLOW_REF:'other'},{GITHUB_ACTIONS:'false'},{GITHUB_RUN_ID:'0'}])assert.throws(()=>P.context({...env,...bad},plan,meta));
 for(const bad of [{has_job:false},{staging_sha:sha},{target:'staging'},{production_sha:'bad'},{action:'unknown'},{version:'v2.00.13'}])assert.throws(()=>P.context(env,{...plan,...bad},meta));
 assert.throws(()=>P.context(env,plan,{...meta,commit:'b'.repeat(40)}));
});
test('unique ID for distinct artifacts, runs and attempts on the same source',()=>{
 const id=P.buildId(ctx,1234,hash);
 assert.match(id,/^[a-f0-9]{40}$/);
 assert.equal(P.buildId(ctx,1234,hash),id);
 for(const other of [P.buildId(ctx,1235,hash),P.buildId({...ctx,attempt:'2'},1234,hash),P.buildId({...ctx,run:'101'},1234,hash)])assert.notEqual(other,id);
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
