'use strict';
// REVIEW ONLY: pure stage routing for the existing single release controller.
// All signed claims and provider facts must come from verified server reads,
// never from the browser or an unverified request body.
const {preclaim,completion}=require('./pages-general-claim-proof-candidate.cjs');
const repo='noam0127/beagu-index',workflow='.github/workflows/beagu-release-controller.yml';
const sha=/^[a-f0-9]{40}$/,run=/^[1-9][0-9]{0,15}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const files=['release-info.json','index.html','levels.html','data/public-compare-school-directory-v1.json'];
const digest=/^[a-f0-9]{64}$/;
function must(ok,code){if(!ok)throw Error(code);}
function signedRun(s,environment,action){
 must(s?.repository===repo&&s.ref==='refs/heads/main'&&s.workflow_ref===repo+'/'+workflow+'@refs/heads/main'&&s.event_name===(action==='data_refresh'?'schedule':'workflow_dispatch')&&String(s.run_attempt)==='1'&&run.test(String(s.run_id||''))&&sha.test(s.sha||'')&&(environment?s.environment==='github-pages':!s.environment),'wrong_signed_stage');
}
function bound(s,j,l){
 must(uuid.test(j?.id||'')&&j.status==='running'&&j.target==='production'&&['prod_apply','prod_rollback','data_refresh'].includes(j.action)&&j.action===(l?.action??'prod_apply')&&((j.from_sha===j.to_sha)===(j.action==='data_refresh'))&&j.id===l?.job_id&&j.from_sha===l.base&&j.to_sha===l.candidate&&j.public_data_blob_sha===l.blob&&j.normal_controller_sha===l.controller&&String(j.normal_run_id)===String(l.run_id)&&j.normal_claimed_at&&l.controller===s.sha&&String(l.run_id)===String(s.run_id)&&l.attempt===1,'lease_not_bound');
}
function readOld(observations,j,state){
 must(Array.isArray(observations)&&observations.length===2&&state?.production_sha===j.from_sha&&(j.action==='prod_rollback'||state.draft_sha===j.to_sha)&&observations.every(x=>x?.http===200&&x.schema===1&&x.environment==='production'&&x.commit===state.production_sha&&x.version===state.production_version),'live_base_unverified');
}
function decidePreflight({signed,job,state,manifest,provider,oldPublic}){
 signedRun(signed,false);
 if(!job)return {kind:'idle'};
 // A scheduled/manual runner or an unknown action must never claim the
 // admin route. Rollback must be named by the controller manifest.
 must(['prod_apply','prod_rollback'].includes(job.action)&&job.action===(manifest?.action??'prod_apply')&&job.target==='production'&&job.status==='queued'&&uuid.test(job.id||''),'unsupported_or_nonqueued');
 // Dispatch POST can start the run before the Edge persists the response.
 // A pending read yields only a bounded same-run poll; no write or redispatch.
 if(job.dispatch_result_at==null&&job.dispatch_outcome==null&&job.dispatch_http_status==null&&job.dispatch_workflow_run_id==null)return {kind:'await_dispatch_record'};
 must(job.dispatch_result_at&&job.dispatch_http_status===200&&job.dispatch_outcome==='dispatched'&&String(job.dispatch_workflow_run_id)===String(signed.run_id),'dispatch_not_exact');
 readOld(oldPublic,job,state);
 must(state.public_data_blob_sha===manifest?.blob&&(job.action==='prod_rollback'||state.draft_version===job.version),'state_manifest_mismatch');
 return {kind:'claim_once',lease:preclaim({signed,job,manifest,provider})};
}
function statusRun(url){try{const u=new URL(String(url));return u.origin==='https://github.com'?u.pathname.match(/^\/noam0127\/beagu-index\/actions\/runs\/([0-9]+)(?:\/|$)/)?.[1]||null:null;}catch{return null;}}
function decidePublishProvider({signed,job,lease,provider,manifest}){
 signedRun(signed,true,job?.action);bound(signed,job,lease);
 must((manifest?.action??'prod_apply')===job.action&&manifest?.base===lease.base&&manifest.candidate===lease.candidate&&manifest.blob===lease.blob&&manifest.version===job.version ,'archive_manifest_mismatch');
 // The environment job itself creates a generic deployment. It must be the
 // unique current run, not a previous failed attempt sharing the commit.
 const ds=provider?.generic;
 must(provider.mainSha===lease.controller&&provider.commitSha===lease.controller&&provider.pagesAccess===200&&provider.pagesStatusHttp===200&&provider.pagesStatus===''&&provider.genericHttp===200&&provider.genericComplete===true&&Array.isArray(ds)&&ds.length===1,'publish_provider_not_fresh');
 const d=ds[0],ss=d.statuses;
 must(d.sha===lease.controller&&d.environment==='github-pages'&&d.task==='deploy'&&d.statusHttp===200&&d.statusComplete===true&&Array.isArray(ss)&&ss.length>0&&ss[0].state==='in_progress'&&ss.every(x=>['queued','waiting','pending','in_progress'].includes(x.state)&&statusRun(x.log_url)===String(lease.run_id)&&statusRun(x.target_url)===String(lease.run_id)),'publish_environment_not_owned');
 // Existing single publisher must persist intent before POST, then check
 // exactly one artifact and verify public four-file bytes twice. No ACK here.
 return {kind:'publish_once_no_ack',job_id:lease.job_id,controller:lease.controller,run_id:lease.run_id};
}
function decidePublish(input){
 const {meta,lease,job}=input;
 must(meta?.schema===1&&meta.environment==='production'&&meta.commit===lease.candidate&&meta.version===job.version,'archive_metadata_mismatch');
 return decidePublishProvider(input);
}
function decidePostflight({signed,job,lease,provider,publisher,archive,publicReads}){
 signedRun(signed,false,job?.action);bound(signed,job,lease);
 must(publisher?.status==='completed'&&publisher.conclusion==='success'&&publisher.name==='Publish only admin-requested, approved SHA'&&String(publisher.run_id)===String(lease.run_id)&&publisher.head_sha===lease.controller&&publisher.run_attempt===1,'publisher_not_completed');
 completion({lease,provider});
 // The expected hash map must be derived by the trusted verifier from the
 // approved run artifact, not taken from an unverified client or public site.
 must(archive?.job_id===lease.job_id&&archive.controller===lease.controller&&String(archive.run_id)===String(lease.run_id)&&archive.candidate===lease.candidate&&archive.blob===lease.blob&&Number.isSafeInteger(archive.artifact_id)&&archive.artifact_id>0&&files.every(f=>digest.test(archive.hashes?.[f]||''))&&Object.keys(archive.hashes).length===files.length,'archive_proof_missing');
 must(Array.isArray(publicReads)&&publicReads.length===2&&publicReads.every(x=>x?.schema===1&&x.environment==='production'&&x.commit===lease.candidate&&x.version===job.version&&files.every(f=>x.hashes?.[f]===archive.hashes[f])),'public_bytes_unverified');
 return {kind:'ack_once',job_id:lease.job_id,controller:lease.controller,run_id:lease.run_id};
}
module.exports={decidePreflight,decidePublish,decidePublishProvider,decidePostflight};
