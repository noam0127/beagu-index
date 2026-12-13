import {checkLeaseState,leaseOf} from './pages-general-eligibility-candidate.mjs';
// REVIEW ONLY. Independent signed postflight orchestration, not an installed Edge route.
// readArchive is a trusted server-side byte verifier; never accept client proofs.
// The existing Python proof module is not yet executable in Supabase Edge.
import {createReadAdapter} from './pages-general-read-adapter-candidate.mjs';
import routing from './pages-general-stage-routing-candidate.cjs';
const {decidePostflight}=routing;
const repo='noam0127/beagu-index',wf='.github/workflows/beagu-release-controller.yml',sha=/^[a-f0-9]{40}$/,digest=/^sha256:[a-f0-9]{64}$/,uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const need=(v,e)=>{if(!v)throw Error(e);};
export function createNormalPostflight({readState,readActiveJob,readArchive,ack,token,fetcher}={}){
 need([readState,readActiveJob,readArchive,ack].every(f=>typeof f==='function'),'postflight_dependency_missing');
 return async signed=>{
  const run=String(signed?.run_id||'');
  need(signed?.repository===repo&&signed.ref==='refs/heads/main'&&signed.workflow_ref===repo+'/'+wf+'@refs/heads/main'&&['workflow_dispatch','schedule'].includes(signed.event_name)&&String(signed.run_attempt)==='1'&&!signed.environment&&/^[1-9][0-9]{0,15}$/.test(run)&&Number.isSafeInteger(Number(run))&&sha.test(signed.sha||''),'postflight_signed_stage');
  const j=await readActiveJob(),s=await readState();
  need(uuid.test(j?.id||'')&&checkLeaseState(j,s,signed)&&j.normal_publish_authorized_at&&Number.isSafeInteger(j.normal_publish_artifact_id)&&j.normal_publish_artifact_id>0&&digest.test(j.normal_publish_artifact_digest||'')&&
   (j.action==='data_refresh'||(j.dispatch_result_at&&j.dispatch_outcome==='dispatched'&&j.dispatch_http_status===200&&String(j.dispatch_workflow_run_id)===run)),'postflight_lease_or_state');
  const lease=leaseOf(j);
  const adapter=createReadAdapter({token,fetcher});
  const publisher=await adapter.publisher(signed,j);
  const first=await adapter.provider(signed,j);
  const matches=({manifest:m,provider:p})=>(m.action??'prod_apply')===j.action&&m.base===lease.base&&m.candidate===lease.candidate&&m.blob===lease.blob&&m.version===j.version&&p.mainSha===lease.controller&&p.commitSha===lease.controller&&p.pagesAccess===200;
  need(matches(first),'postflight_manifest_or_provider');
  const a=await adapter.artifact(signed,j);
  need(a.id===j.normal_publish_artifact_id&&a.digest===j.normal_publish_artifact_digest,'postflight_artifact_not_permitted');
  // The server reader downloads/verifies exact archive bytes against the persisted permit.
  const archive=await readArchive(lease,j.version,Object.freeze({id:a.id,digest:a.digest}));
  need(archive?.artifact_id===a.id&&archive.artifact_digest===a.digest,'postflight_archive_not_permitted');
  const publicReads=await adapter.readPublicTwice(true,true);
  need(publicReads.every(p=>p.blob===lease.blob),'postflight_public_blob_mismatch');
  // Re-read actual provider after public observations; no success from stale initial state.
  const last=await adapter.provider(signed,j);
  need(matches(last),'postflight_final_provider');
  for(const {provider} of [first,last])need(decidePostflight({signed,job:j,lease,provider,publisher,archive,publicReads}).kind==='ack_once','postflight_unverified');
  need(first.provider.generic[0].id===last.provider.generic[0].id,'postflight_deployment_changed');
  const r=await ack({p_job:j.id,p_controller:lease.controller,p_run:Number(run),p_attempt:1,p_artifact:a.id,p_digest:a.digest,p_hashes:archive.hashes});
  need(r?.ok===true&&r.id===j.id&&r.controller_sha===lease.controller&&String(r.run_id)===run&&r.attempt===1&&r.production_sha===lease.candidate&&r.version===j.version&&r.artifact_id===a.id&&r.artifact_digest===a.digest,'postflight_ack_unverified');
  return r;
 };
}
