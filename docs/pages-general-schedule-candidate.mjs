// Cron is a data-only route. A normal approval belongs to the original
// workflow_dispatch run. Cron and pushes cannot adopt it, even after a 403.
import {createReadAdapter} from './pages-general-read-adapter-candidate.mjs';
import {validatePreviousPublication} from './pages-data-refresh-db-reader-candidate.mjs';
import {createDataRefreshReadAdapter} from './pages-data-refresh-read-adapter-candidate.mjs';

export const sourcePins=Object.freeze({
 '.github/workflows/refresh-public-compare-directory.yml':'a96a913a3866068dae31f23e22280b7be498b021',
 'scripts/build-public-compare-directory.cjs':'ba4f04608eca23e02acc8813283d748c7b6a456e',
 'tests/public-compare-directory-static.cjs':'0f91911f2b14c1b369ca50d45842ff6c49202bad',
 'js/supabase-config.js':'352a7ea4f733f0856502961e457e3f11fa39101f',
 'js/statistics-directory-v2.js':'3d381db1589a7f2548490283ac39bc36759af199',
 'supabase/functions/beagu-level-api/index.ts':'bde07268f5c4c4481202e5a616ff069aedbe9657',
 'supabase/migrations/20261120_lv1_sort_cache_v1.sql':'870ad847680ba9e87f71388a9d1ff3624565a79a',
 'supabase/migrations/20261120_lv1_school_sort_approved_cache.sql':'3c1dd5bac390ebfa511b34d5c0c06356a2ea0a76'
});
const repo='noam0127/beagu-index';
const need=(v,e)=>{if(!v)throw Error(e);};

export async function onSchedule(signed,{readActiveJob,readState,readPrevious,claim,token,logHosts,fetcher=globalThis.fetch}){
 need(signed?.repository===repo&&signed.ref==='refs/heads/main'&&
  signed.workflow_ref===repo+'/.github/workflows/beagu-release-controller.yml@refs/heads/main'&&
  ['schedule','push'].includes(signed.event_name)&&!signed.environment&&String(signed.run_attempt)==='1'&&
  /^[a-f0-9]{40}$/.test(signed.sha)&&/^[1-9]\d{0,15}$/.test(signed.run_id)&&Number.isSafeInteger(Number(signed.run_id)),
  'invalid_automatic_identity');
 if(signed.event_name==='push')return {has_job:false,reason:'controller_installed'};
 const j=await readActiveJob(),s=await readState();
 if(!s.production_sha||j?.action==='bootstrap')throw Error('bootstrap_requires_initial_installation');
 if(j){
  need(['prod_apply','prod_rollback','data_refresh'].includes(j.action)&&j.target==='production'&&
    ['queued','running'].includes(j.status),'unknown_active_route');
  return {has_job:false,reason:'active_job_owned'};
 }
 if(s.draft_sha!==s.production_sha||s.draft_version!==s.production_version)return {has_job:false,reason:'pending_draft'};
 const current=await createReadAdapter({token,fetcher}).directory(signed.sha);
 if(current===s.public_data_blob_sha)return {has_job:false,reason:'unchanged'};
 const snapshot=validatePreviousPublication(await readPrevious());
 need(Object.keys(snapshot.state).every(k=>snapshot.state[k]===s[k]),'refresh_state_changed');
 const proof=await createDataRefreshReadAdapter({token,sourcePins,logHosts,fetcher}).gather({...snapshot,signed});
 need(proof.kind==='prepare_data_refresh_only'&&proof.new_blob===current,'refresh_proof_changed');
 const args={p_base:proof.from_sha,p_version:proof.version,p_old_blob:proof.old_blob,p_new_blob:current,
  p_controller:signed.sha,p_run:Number(signed.run_id),p_attempt:1,
  p_generator_run:Number(proof.generator_run_id),p_previous_job:snapshot.lastPublication.job_id};
 const r=await claim(args);
 need(r?.action==='data_refresh'&&r.target==='production'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(r.id)&&
  r.production_sha===s.production_sha&&r.version===s.production_version&&r.old_blob===s.public_data_blob_sha&&
  r.public_data_blob_sha===current&&r.run_id===args.p_run&&r.controller_sha===signed.sha&&r.attempt===1&&
  r.generator_run_id===args.p_generator_run&&r.previous_job_id===args.p_previous_job,'refresh_claim_mismatch');
 return {has_job:true,action:r.action,job_id:r.id,target:r.target,production_sha:r.production_sha,version:r.version,staging_sha:null,
  normal_lease:{job_id:r.id,base:r.production_sha,candidate:r.production_sha,blob:current,controller:signed.sha,
   run_id:String(signed.run_id),attempt:1,action:'data_refresh'}};
}
