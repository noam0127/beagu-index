import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createReadAdapter} from '../docs/pages-general-read-adapter-candidate.mjs';
const repo='noam0127/beagu-index',workflow='.github/workflows/beagu-release-controller.yml',head='c'.repeat(40),base='a'.repeat(40),candidate='b'.repeat(40),blob='d'.repeat(40),id=60000000000;
const signed={repository:repo,ref:'refs/heads/main',workflow_ref:repo+'/'+workflow+'@refs/heads/main',event_name:'workflow_dispatch',run_attempt:1,run_id:id,sha:head};
const mp='scripts/release-manager/normal-release-manifest.json',bp='data/public-compare-school-directory-v1.json';
const manifest=Buffer.from(JSON.stringify({schema:1,base,candidate,blob,version:'v2.00.15'}));
const manifestSha=createHash('sha1').update('blob '+manifest.length+'\0').update(manifest).digest('hex');
const meta={schema:1,environment:'production',commit:base,version:'v2.00.14'};
function fixture(change=()=>{}){
 const rows={
 '/git/ref/heads/main':{object:{type:'commit',sha:head}},['/git/commits/'+head]:{sha:head},
 ['/contents/'+mp]:{type:'file',path:mp,encoding:'base64',sha:manifestSha,content:manifest.toString('base64')},
 ['/contents/'+bp]:{type:'file',path:bp,sha:blob},
 ['/actions/runs/'+id]:{id,head_sha:head,head_branch:'main',event:'workflow_dispatch',path:workflow,repository:{full_name:repo},head_repository:{full_name:repo},run_attempt:1,status:'in_progress'},
 '/pages':{cname:'baeguindex.com',build_type:'workflow'},['/pages/deployments/'+head]:{status:''},'/deployments':[],
 ['/actions/runs/'+id+'/attempts/1/jobs']:{total_count:1,jobs:[{id:5,name:'Publish only admin-requested, approved SHA',run_id:id,head_sha:head,run_attempt:1,status:'completed',conclusion:'success',steps:[{name:'Publish tested release artifact with unique ID and verify public bytes',status:'completed',conclusion:'success'}]}]}
 };
 const config={rows,headers:{},status:{},publicMeta:{...meta}};change(config);const calls=[];
 const adapter=createReadAdapter({token:'fixture-token',nonce:()=>String(calls.length),fetcher:async(url,options)=>{
  const u=new URL(url);calls.push({url,options});assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
  if(u.origin==='https://baeguindex.com'){assert.ok(!options.headers.Authorization);return new Response(u.pathname==='/release-info.json'?JSON.stringify(config.publicMeta):'fixture '+u.pathname,{status:200});}
  assert.equal(u.origin,'https://api.github.com');assert.equal(options.headers.Authorization,'Bearer fixture-token');
  const k=u.pathname.replace('/repos/'+repo,'');assert.ok(Object.hasOwn(rows,k),k);return new Response(JSON.stringify(rows[k]),{status:config.status[k]||200,headers:config.headers[k]||{}});
 }});return {adapter,calls};
}
test('read actual provider schema and immutable manifest blob',async()=>{const {adapter,calls}=fixture();const x=await adapter.provider(signed);assert.equal(x.manifest.candidate,candidate);assert.equal(x.provider.generic.length,0);assert.equal(calls.length,8);});
test('read public files twice with distinct nonce and without credential',async()=>{const {adapter,calls}=fixture();const x=await adapter.readPublicTwice(true);assert.equal(x.length,2);assert.deepEqual(x[0].hashes,x[1].hashes);assert.equal(Object.keys(x[0].hashes).length,4);assert.equal(new Set(calls.map(c=>c.url)).size,8);});
test('publisher success includes actual publishing step',async()=>{const {adapter}=fixture();assert.equal((await adapter.publisher(signed)).conclusion,'success');});
for(const [name,change] of [
 ['stale main',c=>c.rows['/git/ref/heads/main'].object.sha=base],
 ['fake commit',c=>c.rows['/git/commits/'+head].sha=base],
 ['manifest tamper',c=>c.rows['/contents/'+mp].content=Buffer.from('{}').toString('base64')],
 ['wrong blob',c=>c.rows['/contents/'+bp].sha=base],
 ['wrong run',c=>c.rows['/actions/runs/'+id].run_attempt=2],
 ['wrong site',c=>c.rows['/pages'].cname='other.example'],
 ['pages 404',c=>c.status['/pages/deployments/'+head]=404],
 ['incomplete deployments',c=>c.headers['/deployments']={link:'<https://api.github.com/>; rel="next"'}],
 ['two deployments',c=>c.rows['/deployments']=[{id:1},{id:2}]],
 ['missing pages status',c=>c.rows['/pages/deployments/'+head]={}]
])test(name,async()=>{await assert.rejects(()=>fixture(change).adapter.provider(signed));});
test('reject manual or scheduled identity before any GET',async()=>{const {adapter,calls}=fixture();await assert.rejects(()=>adapter.provider({...signed,event_name:'schedule'}));assert.equal(calls.length,0);});
test('reject publisher without successful publish step',async()=>{const {adapter}=fixture(c=>c.rows['/actions/runs/'+id+'/attempts/1/jobs'].jobs[0].steps=[]);await assert.rejects(()=>adapter.publisher(signed));});
test('reject public metadata wrong environment',async()=>{await assert.rejects(()=>fixture(c=>c.publicMeta.environment='staging').adapter.readPublicTwice());});
test('read and bind one deployment status',async()=>{const {adapter}=fixture(c=>{c.rows['/deployments']=[{id:1,sha:head,environment:'github-pages',task:'deploy'}];c.rows['/deployments/1/statuses']=[{id:2,state:'in_progress',log_url:'url',target_url:'url'}]});const x=await adapter.provider(signed);assert.equal(x.provider.generic[0].statuses[0].state,'in_progress');});
test('reject truncated status history',async()=>{const {adapter}=fixture(c=>{c.rows['/deployments']=[{id:1,sha:head,environment:'github-pages',task:'deploy'}];c.rows['/deployments/1/statuses']=[{id:2,state:'success'}];c.headers['/deployments/1/statuses']={link:'next'}});await assert.rejects(()=>adapter.provider(signed));});
