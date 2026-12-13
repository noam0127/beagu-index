// Central queue entry from #501. This is a read-only review after ACK.
// A new head, version, controller manifest and owner action have independent gates.
export const successor=Object.freeze({
 predecessor:'7f16abf45bbfed06275f229aa79e28bc486fdc62',
 number:801,branch:'feat/dev0799-four-honor-boxes',sha:'bc4418f3ecd2cd2a3350ae75f61d6d7e5885293f'
});
export async function reviewSuccessor({signed,job,state,active,history,github,check}){
 const q=successor;
 const result=status=>({number:q.number,sha:q.sha,status});
 if(signed?.event_name!=='workflow_dispatch'||signed.environment||String(signed.run_attempt)!=='1'||
    signed.repository!=='noam0127/beagu-index'||signed.ref!=='refs/heads/main'||
    signed.workflow_ref!=='noam0127/beagu-index/.github/workflows/beagu-release-controller.yml@refs/heads/main'||
    !/^[a-f0-9]{40}$/.test(signed.sha)||!Number.isSafeInteger(Number(signed.run_id))||Number(signed.run_id)<=0||
    active||job?.status!=='deployed'||job.action!=='prod_apply'||job.target!=='production'||
    !job.normal_publish_authorized_at||!job.normal_publish_artifact_digest||!job.finished_at||
    job.normal_controller_sha!==signed.sha||String(job.normal_run_id)!==String(signed.run_id)||
    history?.job_id!==job.id||history.to_sha!==job.to_sha||history.version!==job.version||
    state.production_sha!==q.predecessor||state.production_sha!==job.to_sha||state.draft_sha!==state.production_sha||
    state.production_version!==job.version||state.public_data_blob_sha!==job.public_data_blob_sha)
  return result('predecessor_unconfirmed');
 const ref=await github('/git/ref/heads/'+q.branch);
 if(ref?.object?.type!=='commit'||ref.object.sha!==q.sha)return result('new_head_requires_review');
 const candidate=await check(state.production_sha,q.sha);
 if(!candidate||candidate.error||!candidate.version)return result('candidate_gate_hold');
 if(candidate.version===state.production_version)return result('new_version_required');
 return result('new_manifest_and_mfa_required');
}
