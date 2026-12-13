// REVIEW ONLY: normal prod_apply preflight on the existing Edge OIDC boundary.
// Install only together with publisher/ACK routes and reviewed migrations.
// No new credential, scheduler, publisher or client-supplied evidence.
import {createReadAdapter} from './pages-general-read-adapter-candidate.mjs';
import routing from './pages-general-stage-routing-candidate.cjs';
const {decidePreflight}=routing;
const repo='noam0127/beagu-index',workflow='.github/workflows/beagu-release-controller.yml';
const sha=/^[a-f0-9]{40}$/,run=/^[1-9][0-9]{0,15}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const need=(v,e)=>{if(!v)throw Error(e);};
export function createNormalPreflight({readState,readActiveJob,claim,token,fetcher}={}){
 need([readState,readActiveJob,claim].every(f=>typeof f==='function'),'normal_dependency_missing');
 return async function normalPreflight(signed){
  need(signed?.repository===repo&&signed.ref==='refs/heads/main'&&signed.workflow_ref===repo+'/'+workflow+'@refs/heads/main'&&signed.event_name==='workflow_dispatch'&&String(signed.run_attempt)==='1'&&!signed.environment&&run.test(String(signed.run_id||''))&&sha.test(signed.sha||''),'normal_signed_stage_required');
  const job=await readActiveJob();
  if(!job)return {has_job:false};
  if(job.status==='running')return {has_job:false,already_running:true};
  need(['prod_apply','prod_rollback'].includes(job.action)&&job.target==='production'&&job.status==='queued'&&uuid.test(job.id||''),'normal_job_unsupported');
  if(['dispatch_result_at','dispatch_outcome','dispatch_http_status','dispatch_workflow_run_id'].every(k=>job[k]==null))return {has_job:false,await_dispatch_record:true};
  need(job.dispatch_result_at&&job.dispatch_outcome==='dispatched'&&job.dispatch_http_status===200&&String(job.dispatch_workflow_run_id)===String(signed.run_id),'normal_dispatch_not_exact');
  if(job.normal_expected_controller!=null||job.action==='prod_rollback')need(job.normal_expected_controller===signed.sha,'dispatch_controller_changed');
  const state=await readState(),adapter=createReadAdapter({token,fetcher});
  const {manifest,provider}=await adapter.provider(signed);
  const oldPublic=await adapter.readPublicTwice(false,true);
  need(oldPublic.every(o=>o.blob===state.public_data_blob_sha),'normal_live_blob_mismatch');
  const decision=decidePreflight({signed,job,state,manifest,provider,oldPublic});
  need(decision.kind==='claim_once','normal_claim_not_authorized');
  const l=decision.lease;
  const result=await claim({p_job:l.job_id,p_base:l.base,p_candidate:l.candidate,p_blob:l.blob,p_controller:l.controller,p_run:Number(l.run_id),p_attempt:1});
  need(result&&result.id===l.job_id&&String(result.run_id)===l.run_id&&result.controller_sha===l.controller&&result.production_sha===l.candidate&&result.public_data_blob_sha===l.blob&&result.attempt===1,'normal_claim_response_unverified');
  return {has_job:true,job_id:l.job_id,action:job.action,target:'production',production_sha:l.candidate,staging_sha:null,version:job.version,normal_lease:l};
 };
}
