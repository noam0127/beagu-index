import {createReadAdapter} from './pages-general-read-adapter-candidate.mjs';
// REVIEW ONLY: status projection, not authorization. Elapsed time never mutates a job.
const permits=['normal_publish_authorized_at','normal_publish_artifact_id','normal_publish_artifact_digest'];
export function releasePhase(j,now=Date.now()){
 if(!j)return 'idle';
 if(j.status==='failed'&&j.error_code==='prepublish_proven_failure')return 'prepublish_failed';
 if(j.status==='queued'&&j.dispatch_requested_at&&!j.dispatch_result_at){
  const age=now-Date.parse(j.dispatch_requested_at);
  return Number.isFinite(age)&&age>=0&&age<60000?'await_dispatch_record':'reconciliation_required';
 }
 if(j.status==='queued')return ['dispatch_permission_denied','dispatch_auth_invalid','dispatch_request_rejected','dispatch_unavailable','dispatch_reconciliation_required','dispatch_github_rate_limited'].includes(j.dispatch_outcome)?'reconciliation_required':'queued';
 if(j.status!=='running')return 'unknown';
 const t=Date.parse(j.started_at||'');
 if(!Number.isFinite(t)||!Number.isFinite(now)||t>now||now-t>=55*60000||!j.normal_claimed_at||(j.action!=='data_refresh'&&j.dispatch_outcome!=='dispatched')||permits.some(k=>!Object.hasOwn(j,k)))return 'reconciliation_required';
 if(permits.every(k=>j[k]===null))return 'prepublish_running';
 if(permits.every(k=>j[k]!=null))return 'publication_unconfirmed';
 return 'reconciliation_required';
}

const repo='noam0127/beagu-index',wf='.github/workflows/beagu-release-controller.yml',sha=/^[a-f0-9]{40}$/,uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const need=(v,e)=>{if(!v)throw Error(e);};
function ownedRun(url,run){
 try{const u=new URL(url),p='/'+repo+'/actions/runs/'+run;return u.origin==='https://github.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&(u.pathname===p||(u.pathname.startsWith(p+'/job/')&&/^[1-9][0-9]*$/.test(u.pathname.slice(p.length+5))));}catch{return false;}
}
export function createNormalFailure({readState,readActiveJob,fail,token,fetcher}={}){
 need([readState,readActiveJob,fail].every(f=>typeof f==='function'),'failure_dependencies');
 return async signed=>{
  const run=String(signed?.run_id||'');
  need(signed?.repository===repo&&signed.ref==='refs/heads/main'&&signed.workflow_ref===repo+'/'+wf+'@refs/heads/main'&&signed.event_name==='workflow_dispatch'&&String(signed.run_attempt)==='1'&&!signed.environment&&/^[1-9][0-9]{0,15}$/.test(run)&&Number.isSafeInteger(Number(run))&&sha.test(signed.sha||''),'failure_signed_stage');
  const j=await readActiveJob(),s=await readState();
  need(uuid.test(j?.id||'')&&j.action==='prod_apply'&&j.target==='production'&&j.status==='running'&&j.normal_controller_sha===signed.sha&&String(j.normal_run_id)===run&&j.normal_claimed_at&&j.dispatch_result_at&&j.dispatch_http_status===200&&j.dispatch_outcome==='dispatched'&&String(j.dispatch_workflow_run_id)===run&&permits.every(k=>Object.hasOwn(j,k)&&j[k]===null)&&s.production_sha===j.from_sha&&s.draft_sha===j.to_sha&&s.draft_version===j.version&&s.public_data_blob_sha===j.public_data_blob_sha,'failure_lease_or_permit');
  const adapter=createReadAdapter({token,fetcher});
  await adapter.failedPublisher(signed);
  const observe=async()=>{
   const {manifest:m,provider:p}=await adapter.provider(signed);
   need(m.base===j.from_sha&&m.candidate===j.to_sha&&m.blob===j.public_data_blob_sha&&m.version===j.version&&p.pagesStatus===''&&p.generic.every(d=>d.statuses[0].state==='failure'&&d.statuses.every(x=>['queued','pending','waiting','in_progress','failure'].includes(x.state)&&[x.log_url,x.target_url].every(v=>ownedRun(v,run)))),'failure_provider_uncertain');
   return p.generic;
  };
  const first=await observe(),live=await adapter.readPublicTwice(true,true);
  need(live.every(o=>o.commit===s.production_sha&&o.version===s.production_version&&o.blob===s.public_data_blob_sha)&&JSON.stringify(live[0].hashes)===JSON.stringify(live[1].hashes),'failure_public_uncertain');
  const last=await observe();
  need(JSON.stringify(first)===JSON.stringify(last),'failure_provider_changed');
  await adapter.failedPublisher(signed);
  // SQL rechecks absence of permit under the same state/job locks as authorization.
  const a=await fail({p_job:j.id,p_controller:signed.sha,p_run:Number(run),p_attempt:1});
  need(a?.ok===true&&a.id===j.id&&a.controller_sha===signed.sha&&String(a.run_id)===run&&a.attempt===1&&a.status==='failed'&&a.error_code==='prepublish_proven_failure','failure_ack_unverified');
  return a;
 };
}
