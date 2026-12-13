import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewSuccessor,successor as next} from '../docs/pages-general-successor-candidate.mjs';
const repo='noam0127/beagu-index',head='c'.repeat(40),version='v2.00.15',sha=next.predecessor;
function fixture(){
 const f={signed:{repository:repo,ref:'refs/heads/main',workflow_ref:repo+'/.github/workflows/beagu-release-controller.yml@refs/heads/main',
  event_name:'workflow_dispatch',run_attempt:'1',run_id:'55',sha:head},
  job:{id:'j',action:'prod_apply',status:'deployed',target:'production',normal_publish_authorized_at:'fixture',normal_publish_artifact_digest:'fixture',
   finished_at:'fixture',normal_controller_sha:head,normal_run_id:55,to_sha:sha,version,public_data_blob_sha:'a'.repeat(40)},
  history:{job_id:'j',to_sha:sha,version},
  state:{production_sha:sha,draft_sha:sha,production_version:version,public_data_blob_sha:'a'.repeat(40)},reads:0,
  github:async path=>{f.reads++;assert.equal(path,'/git/ref/heads/'+next.branch);return {object:{type:'commit',sha:next.sha}}},
  check:async (base,exact)=>{f.reads++;assert.equal(base,sha);assert.equal(exact,next.sha);return {version}}};
 return f;
}
test('duplicate #801 version held after a verified #782 ACK',async()=>{
 const f=fixture();assert.equal((await reviewSuccessor(f)).status,'new_version_required');assert.equal(f.reads,2);
});
test('no read before ACK or while another job or draft exists',async()=>{
 for(const edit of [f=>f.job.status='running',f=>f.state.draft_sha=next.sha,f=>f.active={},f=>f.history.job_id='other',f=>f.signed.environment='github-pages']){
  const f=fixture();edit(f);assert.equal((await reviewSuccessor(f)).status,'predecessor_unconfirmed');assert.equal(f.reads,0);
 }
});
test('new head, missing checks or ready for MFA never trigger enqueue',async()=>{
 const f=fixture();
 assert.equal((await reviewSuccessor({...f,github:async()=>null})).status,'new_head_requires_review');
 assert.equal((await reviewSuccessor({...f,check:async()=>({error:'ci'})})).status,'candidate_gate_hold');
 assert.equal((await reviewSuccessor({...f,check:async()=>({version:'v2.00.16'})})).status,'new_manifest_and_mfa_required');
});
