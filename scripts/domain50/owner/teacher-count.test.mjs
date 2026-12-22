// Synthetic, in memory only. This test never stages a packet or makes an approval.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {catalogRows} from '../calculate.mjs';
import {prepare} from '../review.mjs';
import {sourceIndex} from './review-index.mjs';
import {reviewedBatch} from './reviewed-batch.mjs';

const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const matrix=digest('synthetic matrix'),edition='2026:3847:1188';
const catalog=catalogRows(matrix,edition),d=catalog[0];
function build(teachers,{valid=1,joint=1,available=1,withdrawn=false}={}){
 const row={survey_year:2026,school_id:'TEST001',question_id:d.question_id,label:d.label,value:'50.0',
   source_ref:d.source_ref+':'+matrix,release_version:edition,access_level:1,teacher_count:teachers,n_valid:valid,
   privacy_status:'NEEDS_REVIEW',approval_status:'PENDING',identity_reviewed:false,question_reviewed:false,
   small_cell_reviewed:false,differencing_reviewed:false,approved_by:null,approved_at:null,approval_evidence:null};
 const pin=digest(row),rows=[{...row,payload_sha256:pin,quality_status:null}];
 const blank=prepare(catalog,rows);
 const scope={source:blank.source_sha256,editionPin:digest('test edition'),denominators:{
   [pin]:{school:row.school_id,key:row.question_id,available,joint,teacherCount:teachers}}};
 const index=sourceIndex(blank,scope,catalog);
 const receipts={...blank,items:[{...blank.items[0],topic:blank.items[0].proposed_topic,
   active:true,withdrawn,quality_status:'REVIEWED',quality_evidence_ref:'test-only',active_scope_ref:'test-only'}]};
 return JSON.parse(reviewedBatch({catalog,rows,index,scope,receipts}).body);
}
for (const teachers of [1,9,10]){
 const batch=build(teachers);
 assert.equal(batch.metrics.length,1);
 assert.equal(batch.metrics[0].teachers,teachers);
 assert.equal(batch.metrics[0].n,1);
 assert.equal(batch.access_level,1);
 assert.equal(batch.definitions[0].verified,false);
}
for (const teachers of [null,0,-1,1.5]) assert.throws(()=>build(teachers),/Invalid metric/);
for (const valid of [null,0]) assert.throws(()=>build(1,{valid}),/Invalid metric/);
for (const mismatch of [{joint:null},{available:null},{joint:2}])
 assert.throws(()=>build(1,mismatch),/Denominator or scope mismatch/);
assert.throws(()=>build(1,{withdrawn:true}),/No reviewed records/);
console.log('R4 synthetic batch: 3 boundaries passed, 10 invalid or withdrawn entries blocked.');
