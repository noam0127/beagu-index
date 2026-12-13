// REVIEW ONLY: status projection, not authorization. Elapsed time never mutates a job.
const permits=['normal_publish_authorized_at','normal_publish_artifact_id','normal_publish_artifact_digest'];
export function releasePhase(j,now=Date.now()){
 if(!j)return 'idle';
 if(j.status==='failed'&&j.error_code==='prepublish_proven_failure')return 'prepublish_failed';
 if(j.status==='queued')return ['dispatch_permission_denied','dispatch_auth_invalid','dispatch_request_rejected','dispatch_unavailable','dispatch_reconciliation_required','dispatch_github_rate_limited'].includes(j.dispatch_outcome)?'reconciliation_required':'queued';
 if(j.status!=='running')return 'unknown';
 const t=Date.parse(j.started_at||'');
 if(!Number.isFinite(t)||!Number.isFinite(now)||t>now||now-t>=55*60000||!j.normal_claimed_at||j.dispatch_outcome!=='dispatched'||permits.some(k=>!Object.hasOwn(j,k)))return 'reconciliation_required';
 if(permits.every(k=>j[k]===null))return 'prepublish_running';
 if(permits.every(k=>j[k]!=null))return 'publication_unconfirmed';
 return 'reconciliation_required';
}
