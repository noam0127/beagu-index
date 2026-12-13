import {checkLeaseState,leaseOf} from './pages-general-eligibility-candidate.mjs';
// REVIEW ONLY: authorized environment stage. No Pages POST and no completion.
import {createReadAdapter} from './pages-general-read-adapter-candidate.mjs';
import routing from './pages-general-stage-routing-candidate.cjs';
const {decidePublishProvider}=routing;
const need=(ok,e)=>{if(!ok)throw Error(e);};
const repo='noam0127/beagu-index',wf='.github/workflows/beagu-release-controller.yml',sha=/^[a-f0-9]{40}$/;
export function createNormalPublish({readActiveJob,readState,authorize,readArchive,token,fetcher}={}){
 need([readActiveJob,readState,authorize].every(f=>typeof f==='function'),'publish_dependency_missing');
 return async signed=>{
  need(signed?.repository===repo&&signed.ref==='refs/heads/main'&&signed.workflow_ref===repo+'/'+wf+'@refs/heads/main'&&['workflow_dispatch','schedule'].includes(signed.event_name)&&String(signed.run_attempt)==='1'&&signed.environment==='github-pages'&&/^[1-9][0-9]{0,15}$/.test(String(signed.run_id||''))&&sha.test(signed.sha||''),'publish_stage_identity');
  const job=await readActiveJob(),state=await readState();
  need(checkLeaseState(job,state,signed)&&!job.normal_publish_authorized_at&&!job.normal_publish_artifact_id&&!job.normal_publish_artifact_digest,'publish_lease_or_state_mismatch');
  const lease=leaseOf(job);
  const adapter=createReadAdapter({token,fetcher});
  const {manifest,provider}=await adapter.provider(signed,job);
  need(decidePublishProvider({signed,job,lease,manifest,provider}).kind==='publish_once_no_ack','publish_provider_unverified');
  const artifact=await adapter.artifact(signed,job);
  // Verify the signed download and actual archive before consuming any permit.
  // Postflight repeats the verification independently after publication.
  need(typeof readArchive==='function','archive_reader_missing');
  const proof=await readArchive(lease,job.version,Object.freeze({...artifact}));
  need(proof?.artifact_id===artifact.id&&proof.artifact_digest===artifact.digest&&proof.job_id===job.id&&
   proof.candidate===lease.candidate&&proof.blob===lease.blob&&proof.controller===lease.controller&&
   String(proof.run_id)===lease.run_id,'prepublish_archive_mismatch');
  // Durable authorization is consumed before POST, never a retry after uncertain publication.
  const r=await authorize({p_job:job.id,p_controller:lease.controller,p_run:Number(lease.run_id),p_attempt:1,p_artifact:artifact.id,p_digest:artifact.digest});
  need(r?.id===job.id&&r.controller_sha===lease.controller&&String(r.run_id)===lease.run_id&&r.attempt===1&&r.artifact_id===artifact.id&&r.artifact_digest===artifact.digest,'publish_permit_unverified');
  return {kind:'publish_once_no_ack',lease,artifact_id:artifact.id,artifact_digest:artifact.digest,version:job.version};
 };
}
