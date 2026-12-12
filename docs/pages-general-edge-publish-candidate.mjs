// REVIEW ONLY: authorized environment stage. No Pages POST and no completion.
import {createReadAdapter} from './pages-general-read-adapter-candidate.mjs';
import routing from './pages-general-stage-routing-candidate.cjs';
const {decidePublishProvider}=routing;
const need=(ok,e)=>{if(!ok)throw Error(e);};
const repo='noam0127/beagu-index',wf='.github/workflows/beagu-release-controller.yml',sha=/^[a-f0-9]{40}$/;
export function createNormalPublish({readActiveJob,readState,authorize,token,fetcher}={}){
 need([readActiveJob,readState,authorize].every(f=>typeof f==='function'),'publish_dependency_missing');
 return async signed=>{
  need(signed?.repository===repo&&signed.ref==='refs/heads/main'&&signed.workflow_ref===repo+'/'+wf+'@refs/heads/main'&&signed.event_name==='workflow_dispatch'&&String(signed.run_attempt)==='1'&&signed.environment==='github-pages'&&/^[1-9][0-9]{0,15}$/.test(String(signed.run_id||''))&&sha.test(signed.sha||''),'publish_stage_identity');
  const job=await readActiveJob(),state=await readState();
  need(job?.status==='running'&&job.action==='prod_apply'&&job.target==='production'&&job.normal_controller_sha===signed.sha&&String(job.normal_run_id)===String(signed.run_id)&&job.normal_claimed_at&&!job.normal_publish_authorized_at&&!job.normal_publish_artifact_id&&!job.normal_publish_artifact_digest&&state.production_sha===job.from_sha&&state.draft_sha===job.to_sha&&state.draft_version===job.version&&state.public_data_blob_sha===job.public_data_blob_sha,'publish_lease_or_state_mismatch');
  const lease={job_id:job.id,base:job.from_sha,candidate:job.to_sha,blob:job.public_data_blob_sha,controller:job.normal_controller_sha,run_id:String(job.normal_run_id),attempt:1};
  const adapter=createReadAdapter({token,fetcher});
  const {manifest,provider}=await adapter.provider(signed);
  need(decidePublishProvider({signed,job,lease,manifest,provider}).kind==='publish_once_no_ack','publish_provider_unverified');
  const artifact=await adapter.artifact(signed);
  // Durable authorization is consumed before POST, never a retry after uncertain publication.
  const r=await authorize({p_job:job.id,p_controller:lease.controller,p_run:Number(lease.run_id),p_attempt:1,p_artifact:artifact.id,p_digest:artifact.digest});
  need(r?.id===job.id&&r.controller_sha===lease.controller&&String(r.run_id)===lease.run_id&&r.attempt===1&&r.artifact_id===artifact.id&&r.artifact_digest===artifact.digest,'publish_permit_unverified');
  return {kind:'publish_once_no_ack',lease,artifact_id:artifact.id,artifact_digest:artifact.digest,version:job.version};
 };
}
