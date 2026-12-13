'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {decidePreflight,decidePublish,decidePostflight}=require('../docs/pages-general-stage-routing-candidate.cjs');
const repo='noam0127/beagu-index',wf='.github/workflows/beagu-release-controller.yml',a='a'.repeat(40),b='b'.repeat(40),c='c'.repeat(40),d='d'.repeat(40),id='60000000000',jid='11111111-1111-4111-8111-111111111111',v='v2.00.15',url='https://github.com/'+repo+'/actions/runs/'+id;
const signed={repository:repo,ref:'refs/heads/main',workflow_ref:repo+'/'+wf+'@refs/heads/main',event_name:'workflow_dispatch',run_attempt:1,run_id:id,sha:c};
const manifest={schema:1,base:a,candidate:b,blob:d,version:v};
const state={production_sha:a,production_version:'v2.00.14',draft_sha:b,draft_version:v,public_data_blob_sha:d};
const meta={schema:1,environment:'production',commit:b,version:v};
const job={id:jid,status:'queued',action:'prod_apply',target:'production',dispatch_result_at:'2026-12-12T00:00:00Z',dispatch_outcome:'dispatched',dispatch_http_status:200,dispatch_workflow_run_id:id,from_sha:a,to_sha:b,version:v};
function pre(){return structuredClone({signed,job,state,manifest,oldPublic:[{http:200,schema:1,environment:'production',commit:a,version:'v2.00.14'},{http:200,schema:1,environment:'production',commit:a,version:'v2.00.14'}],provider:{mainSha:c,commitSha:c,manifestCommit:c,blob:d,run:{id,head_sha:c,head_branch:'main',event:'workflow_dispatch',path:wf,repository:{full_name:repo},head_repository:{full_name:repo},run_attempt:1,status:'in_progress'},pagesAccess:200,pagesStatusHttp:200,pagesStatus:'',genericHttp:200,genericComplete:true,generic:[]}});}
function publish(){const x=pre(),lease=decidePreflight(x).lease;x.signed.environment='github-pages';x.job={...x.job,status:'running',public_data_blob_sha:d,normal_controller_sha:c,normal_run_id:id,normal_claimed_at:'fixture'};x.provider.generic=[{sha:c,environment:'github-pages',task:'deploy',statusHttp:200,statusComplete:true,statuses:[{state:'in_progress',log_url:url,target_url:url},{state:'queued',log_url:url,target_url:url}]}];return {...x,lease,meta};}
function post(){const x=publish();delete x.signed.environment;x.provider.pagesStatus='succeed';x.provider.generic[0].statuses.unshift({state:'success',log_url:url,target_url:url});const hashes=Object.fromEntries(['release-info.json','index.html','levels.html','data/public-compare-school-directory-v1.json'].map((f,i)=>[f,String(i+1).repeat(64)]));return {...x,publisher:{name:'Publish only admin-requested, approved SHA',status:'completed',conclusion:'success',run_id:id,head_sha:c,run_attempt:1},archive:{job_id:jid,controller:c,run_id:id,candidate:b,blob:d,artifact_id:42,hashes},publicReads:[{...meta,hashes:{...hashes}},{...meta,hashes:{...hashes}}]};}
test('three stages have only their own side-effect authorization',()=>{assert.equal(decidePreflight(pre()).kind,'claim_once');assert.equal(decidePublish(publish()).kind,'publish_once_no_ack');assert.equal(decidePostflight(post()).kind,'ack_once');});
test('dispatch race only allows waiting, never redispatch or claim',()=>{const x=pre();for(const k of ['dispatch_result_at','dispatch_outcome','dispatch_http_status','dispatch_workflow_run_id'])x.job[k]=null;assert.deepEqual(decidePreflight(x),{kind:'await_dispatch_record'});});
test('idle has no write',()=>{const x=pre();x.job=null;assert.deepEqual(decidePreflight(x),{kind:'idle'});});
for(const [name,fn,make,mutate] of [
 ['partial dispatch record',decidePreflight,pre,x=>x.job.dispatch_result_at=null],
 ['scheduled claim',decidePreflight,pre,x=>x.signed.event_name='schedule'],
 ['rollback cannot fall through',decidePreflight,pre,x=>x.job.action='prod_rollback'],
 ['data refresh cannot fall through',decidePreflight,pre,x=>x.job.action='data_refresh'],
 ['bootstrap cannot fall through',decidePreflight,pre,x=>x.job.action='bootstrap'],
 ['stale public metadata',decidePreflight,pre,x=>x.oldPublic[1].commit=b],
 ['one public read',decidePreflight,pre,x=>x.oldPublic.pop()],
 ['blob drift',decidePreflight,pre,x=>x.state.public_data_blob_sha=a],
 ['environment cannot claim',decidePreflight,pre,x=>x.signed.environment='github-pages'],
 ['preflight cannot publish',decidePublish,publish,x=>delete x.signed.environment],
 ['foreign lease run',decidePublish,publish,x=>x.job.normal_run_id='60000000001'],
 ['prior terminal deployment',decidePublish,publish,x=>x.provider.generic[0].statuses.push({state:'failure',log_url:url,target_url:url})],
 ['environment not active',decidePublish,publish,x=>x.provider.generic[0].statuses[0].state='waiting'],
 ['environment belongs to foreign run',decidePublish,publish,x=>x.provider.generic[0].statuses[0].target_url=url+'1'],
 ['additional generic deployment',decidePublish,publish,x=>x.provider.generic.push(x.provider.generic[0])],
 ['artifact metadata wrong',decidePublish,publish,x=>x.meta={...x.meta,commit:a}],
 ['environment cannot ACK',decidePostflight,post,x=>x.signed.environment='github-pages'],
 ['publisher still running',decidePostflight,post,x=>x.publisher.status='in_progress'],
 ['publisher failed',decidePostflight,post,x=>x.publisher.conclusion='failure'],
 ['wrong publisher run',decidePostflight,post,x=>x.publisher.run_id='60000000001'],
 ['provider not success',decidePostflight,post,x=>x.provider.generic[0].statuses[0].state='in_progress'],
 ['foreign archive',decidePostflight,post,x=>x.archive.candidate=a],
 ['missing four-file hash',decidePostflight,post,x=>delete x.archive.hashes['levels.html']],
 ['public mismatch second read',decidePostflight,post,x=>x.publicReads[1].hashes['levels.html']='f'.repeat(64)],
 ['missing second read',decidePostflight,post,x=>x.publicReads.pop()],
 ['duplicate job completion',decidePostflight,post,x=>x.job.status='deployed']
])test(name,()=>{const x=make();mutate(x);assert.throws(()=>fn(x));});
