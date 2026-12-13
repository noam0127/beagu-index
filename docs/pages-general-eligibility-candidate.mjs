// Only the Edge chooses the repository, branch, workflow, and server-side credential.
import {createDispatchDiagnostic} from './pages-general-dispatch-diagnostic-candidate.mjs';
import {createReadAdapter} from './pages-general-read-adapter-candidate.mjs';

const sha=/^[a-f0-9]{40}$/;
export const controllerBlob='e6c869825a499da94ef17e85a4d6fdc272f2fceb';
export const requireCurrent = (s,job,manifest) => {
 const action=manifest?.action??'prod_apply';
 if(!['prod_apply','prod_rollback'].includes(action)||action!==job.action||
    Object.keys(manifest).sort().join(',')!=='action,base,blob,candidate,schema,version'||manifest?.base!==job.from_sha||manifest.candidate!==job.to_sha||manifest.version!==job.version||
    manifest.blob!==s.public_data_blob_sha||s.production_sha!==job.from_sha||job.from_sha===job.to_sha)
  throw Error('controller_manifest_mismatch');
};

export async function inspectController({token,state,job,fetcher=globalThis.fetch}){
 const diagnostic=await createDispatchDiagnostic({token,fetcher})();
 const hold=reason=>({...diagnostic,ready:false,reason});
 if(diagnostic.workflow!=='workflow_readable_active')return hold(diagnostic.workflow);
 try{
  const read=createReadAdapter({token,fetcher});
  const {head,manifest,workflowBlob,unused}=await read.controller();
  if(workflowBlob!==controllerBlob)return hold('controller_source_mismatch');
  if(!unused)return hold('controller_identity_used');
  requireCurrent(state,job,manifest);
  const old=await read.readPublicTwice(false,true);
  if(!old.every(p=>p.commit===state.production_sha&&p.version===state.production_version&&p.blob===state.public_data_blob_sha))
   return hold('public_base_mismatch');
  return {...diagnostic,ready:true,controller:head};
 }catch(e){
  const code=e instanceof Error?e.message:'';
  return hold(['controller_manifest_mismatch','controller_source_mismatch','manifest_read_invalid','public_blob_mismatch','real_main_mismatch','pages_site_mismatch','deployment_listing_unverified','public_read_failed','pages_read_denied','deployments_read_denied','contents_read_denied'].includes(code)?code:'controller_read_unverified');
 }
}

// A successful RPC reply cannot independently establish persistence. Read by job
// ID, not by active status: the OIDC worker may already have claimed this row.
export function assertDispatchReadback(row,args){
 if(!row||row.id!==args.p_job||row.to_sha!==args.p_candidate||!sha.test(row.to_sha)||
    row.dispatch_requested_at!==args.p_reserved_at||!Number.isFinite(Date.parse(row.dispatch_result_at))||
    row.dispatch_outcome!==args.p_outcome||row.dispatch_http_status!==args.p_http||
    row.dispatch_workflow_run_id!==args.p_run)throw Error('dispatch_readback_unverified');
}

export function checkLeaseState(j,s,signed){
 if(!j||j.target!=='production'||j.status!=='running'||!j.normal_claimed_at||
    j.normal_controller_sha!==signed.sha||String(j.normal_run_id)!==String(signed.run_id)||
    s.production_sha!==j.from_sha)return false;
 if(j.action==='data_refresh'){
  return signed.event_name==='schedule'&&j.created_by===null&&j.from_sha===j.to_sha&&
   j.version===s.production_version&&s.draft_sha===s.production_sha&&s.draft_version===j.version&&
   s.public_data_blob_sha===j.data_refresh_previous_blob&&j.public_data_blob_sha!==s.public_data_blob_sha&&
   sha.test(j.public_data_blob_sha)&&Number.isSafeInteger(j.data_refresh_generator_run_id)&&j.data_refresh_generator_run_id>0&&
   !!j.data_refresh_previous_job_id&&j.dispatch_workflow_run_id==null&&j.dispatch_outcome==null;
 }
 return signed.event_name==='workflow_dispatch'&&s.public_data_blob_sha===j.public_data_blob_sha&&j.from_sha!==j.to_sha&&
   ((j.action==='prod_apply'&&s.draft_sha===j.to_sha&&s.draft_version===j.version)||
    (j.action==='prod_rollback'&&j.normal_expected_controller===signed.sha&&j.dispatch_result_at&&
     j.dispatch_http_status===200&&j.dispatch_outcome==='dispatched'&&String(j.dispatch_workflow_run_id)===String(signed.run_id)));
}
export function leaseOf(j){
 return Object.freeze({job_id:j.id,base:j.from_sha,candidate:j.to_sha,blob:j.public_data_blob_sha,
  controller:j.normal_controller_sha,run_id:String(j.normal_run_id),attempt:1,
  ...(j.action==='prod_apply'?{}:{action:j.action})});
}
