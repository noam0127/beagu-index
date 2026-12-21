import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isEffective2026Approval,releaseMetrics} from '../supabase/functions/_shared/release-policy.mjs';
const now=Date.parse('2026-11-18T00:00:00.000Z');
assert.equal(isEffective2026Approval(new Date(now).toISOString(),now),true);
assert.equal(isEffective2026Approval(new Date(now+1).toISOString(),now),false);
assert.equal(isEffective2026Approval('missing',now),false);
const metric={
  survey_year:2026,question_id:'percentile',access_level:1,value:'77',
  approval_status:'APPROVED',privacy_status:'PASSED',
  identity_reviewed:true,question_reviewed:true,small_cell_reviewed:true,
  differencing_reviewed:true,approved_by:'reviewer',approval_evidence:'verified report',
  release_version:'release-1',approved_at:new Date().toISOString()
};
const schema={
  survey_year:2026,question_id:'percentile',verified:true,access_level:1,
  value_type:'number',minimum:0,maximum:100,label:'전국 상대 위치',
  meaning:'전국과 비교한 위치',interpretation:'검증된 참고 지표',
  direction:'higher',unit:'%',spatial_scope:'전국'
};
assert.equal(releaseMetrics([metric],[schema],1).length,1,'reviewed approval effective immediately');
assert.equal(releaseMetrics([metric],[schema],0).length,0,'Lv0 remains excluded');
for (const field of ['identity_reviewed','question_reviewed','small_cell_reviewed','differencing_reviewed']) {
  assert.equal(releaseMetrics([{...metric,[field]:false}],[schema],1).length,0,field);
}
for (const extra of [{approval_status:'WITHHELD'},{privacy_status:'REVIEW_PENDING'},{approved_by:null},
  {approval_evidence:null},{approved_at:'invalid'},{approved_at:new Date(Date.now()+3600000).toISOString()}]){
  assert.equal(releaseMetrics([{...metric,...extra}],[schema],1).length,0);
}
const migration=readFileSync('supabase/migrations/20261221020000_2026_school_approval_timing.sql','utf8');
assert.match(migration,/manual_release_at <= now\(\)\s+AND updated_at <= now\(\)\s*\)/);
assert.match(migration,/beagu_2026_lv0_final_tier_gate/);
assert.match(migration,/valid_observation_count >= 1/);
const approvalMigration=readFileSync('supabase/migrations/20261120020638_beagu_2026_restore_pipeline_contracts.sql','utf8');
assert.match(approvalMigration,/r\.payload_sha256 is distinct from p_expected_sha256/);
assert.match(approvalMigration,/jsonb_typeof\(p_evidence->k\) is distinct from 'string'/);
assert.match(approvalMigration,/revoke all on function public\.beagu_2026_approve_results.*from public,anon,authenticated/);
console.log('PASS: 2026 effective approval, privacy review and tiered annual RLS');
