// REVIEW ONLY: one read-only database snapshot, from an existing trusted server connection.
// No new database endpoint, credentials, writes or production install. Caller must not
// accept an SQL executor or evidence fields from the browser. Claim rechecks the snapshot.
export const previousPublicationQuery = "WITH latest AS (\n SELECT id,job_id,target,action,version,to_sha,deployed_at\n FROM public.beagu_site_release_history_v1\n WHERE target='production' ORDER BY deployed_at DESC,id DESC LIMIT 1\n)\nSELECT s.production_sha,s.production_version,s.draft_sha,s.draft_version,s.public_data_blob_sha,\n (SELECT count(*)::integer FROM public.beagu_site_release_jobs_v1 WHERE status IN ('queued','running')) AS active_count,\n h.job_id::text AS previous_job_id,h.action AS history_action,h.version AS history_version,h.to_sha AS history_sha,\n j.status AS job_status,j.target AS job_target,j.action AS job_action,j.version AS job_version,j.to_sha AS job_sha,\n j.public_data_blob_sha AS job_blob,\n (j.finished_at IS NOT NULL AND j.finished_at=h.deployed_at) AS completion_matches,\n j.repair_resume_controller_sha AS repair_controller,j.repair_resume_run_id AS repair_run,\n to_jsonb(j)->>'normal_controller_sha' AS normal_controller,to_jsonb(j)->>'normal_run_id' AS normal_run\nFROM public.beagu_site_release_state_v1 s\nLEFT JOIN latest h ON true\nLEFT JOIN public.beagu_site_release_jobs_v1 j ON j.id=h.job_id\nWHERE s.id=1";
const sha=/^[a-f0-9]{40}$/;
const ver=/^v\d+\.\d+\.\d+(?:\.\d+)?$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const run=/^[1-9][0-9]{0,15}$/;
const need=(v,e)=>{if(!v)throw Error(e);};
export function validatePreviousPublication(rows){
 need(Array.isArray(rows)&&rows.length===1,'refresh_db_snapshot_invalid');
 const r=rows[0];
 need(r&&sha.test(r.production_sha||'')&&ver.test(r.production_version||'')&&sha.test(r.public_data_blob_sha||'')&&r.draft_sha===r.production_sha&&r.draft_version===r.production_version&&r.active_count===0,'refresh_db_active_or_draft_conflict');
 need(uuid.test(r.previous_job_id||'')&&r.job_status==='deployed'&&r.job_target==='production'&&r.history_action===r.job_action&&r.history_version===r.production_version&&r.job_version===r.production_version&&r.history_sha===r.production_sha&&r.job_sha===r.production_sha&&r.job_blob===r.public_data_blob_sha&&r.completion_matches===true,'refresh_db_previous_publication_mismatch');
 const repair=r.job_action==='prod_repair';
 need(repair||['prod_apply','prod_rollback','data_refresh','bootstrap'].includes(r.job_action),'refresh_db_previous_action_unverified');
 // Do not coalesce conflicting normal/repair identities or invent missing legacy proof.
 const controller=repair?r.repair_controller:r.normal_controller;
 const runId=repair?r.repair_run:r.normal_run;
 need(sha.test(controller||'')&&typeof runId==='string'&&run.test(runId)&& (repair?(r.normal_controller==null&&r.normal_run==null):(r.repair_controller==null&&r.repair_run==null)),'refresh_db_previous_identity_unverified');
 const state=Object.freeze({production_sha:r.production_sha,production_version:r.production_version,draft_sha:r.draft_sha,draft_version:r.draft_version,public_data_blob_sha:r.public_data_blob_sha});
 return Object.freeze({state,activeJobs:Object.freeze([]),lastPublication:Object.freeze({verified:true,controller,production_sha:state.production_sha,version:state.production_version,blob:state.public_data_blob_sha,job_id:r.previous_job_id,run_id:runId})});
}
export function createPreviousPublicationReader({queryRows}={}){
 need(typeof queryRows==='function','refresh_db_executor_required');
 return Object.freeze({async read(){return validatePreviousPublication(await queryRows(previousPublicationQuery));}});
}
