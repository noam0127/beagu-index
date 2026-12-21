import assert from 'node:assert/strict';
import {reviewedComparison} from '../supabase/functions/_shared/reviewed-domain-rank.mjs';
import {compare} from '../scripts/domain50/comparisons.mjs';
for(const year of [2025,2026]){
 const sample=Array.from({length:6},(_,i)=>({school:'Z00000'+i,year,value:20*i,region:'경기',size:1,
  eligible:true,withdrawn:false,label:'교직관행'}));
 const candidates=compare(sample,year,{review:true});
 for(const [i,r] of candidates.entries()){
  const grade=['매우 낮음','낮음','중간','높음','매우 높음','매우 높음'][i];
  const reviewed={...r,level:year===2025?1:2,edition:year===2025?'2025-CURATED':'2026-DOMAIN-Q50-BURDEN-R4',
   schema:'BURDEN-RANK-2',status:'APPROVED',privacy_status:'PASSED',active:true,withdrawn:false,identity_reviewed:true,
   question_reviewed:true,small_cell_reviewed:true,differencing_reviewed:true,approved_at:new Date(Date.now()-90000000).toISOString(),
   approved_by:'synthetic-private',approval_evidence:'synthetic-private'};
  const project=delta=>reviewedComparison({...reviewed,...delta},year,r.school,r.label,r.value);
  const shown=project({});
  assert.deepEqual(shown.national,{p:20*i,label:grade});
  assert.deepEqual([shown.regional,shown.similar],[grade,grade]);
  assert.doesNotMatch(JSON.stringify(shown),/schools|synthetic-private|evidence|approved_by|_reviewed/);
  assert.equal(project({regional:{schools:4,p:100}}).regional,null);
  assert.equal(project({national:{schools:6,p:100.1}}).national,null);
  assert.equal(project({similar:{schools:6,p:-1}}).similar,null);
  for(const bad of [{school:'Z999999'},{year:2024},{value:4.5},{label:'other'},{edition:'other'},{level:0},{active:false},
   {withdrawn:true},{status:'PENDING'},{privacy_status:'NEEDS_REVIEW'},{identity_reviewed:false},{small_cell_reviewed:false},
   {question_reviewed:false},{differencing_reviewed:false},{approved_by:null},{approval_evidence:''},{schema:'BURDEN-RANK-1'}])
    assert.equal(project(bad),null);
  if(year===2026)assert.equal(project({approved_at:new Date().toISOString()}),null);
 }
}
console.log('PASS reviewed comparison only, five grades, both levels, disclosure, withdrawal, delay, missing cohorts');
