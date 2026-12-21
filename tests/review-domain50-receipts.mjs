import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {prepare} from '../scripts/domain50/review.mjs';
import {catalogRows} from '../scripts/domain50/calculate.mjs';
import {formula} from '../scripts/domain50/catalog.mjs';
const matrix='b'.repeat(64),edition='2026:3847:1188',catalog=catalogRows(matrix,edition);
const metric={school_id:'Z000001',survey_year:2026,question_id:'D26R4_01',access_level:1,n_valid:1,teacher_count:10,
 label:'교직관행',value:'0.0',topic:'2026년 분야별 지수',source_ref:formula+':'+matrix,release_version:edition,
 approval_status:'PENDING',privacy_status:'NEEDS_REVIEW',approved_by:null,approved_at:null,approval_evidence:null,
 identity_reviewed:false,question_reviewed:false,small_cell_reviewed:false,differencing_reviewed:false};
const row={...metric,quality_status:null,payload_sha256:createHash('sha256').update(JSON.stringify(metric)).digest('hex')};
const old={...metric,access_level:2};
assert.throws(()=>prepare(catalog,[{...old,quality_status:null,payload_sha256:createHash('sha256').update(JSON.stringify(old)).digest('hex')}]));
const review=prepare(catalog,[row]);
const project=()=>prepare(catalog,[row],review).beagu_release_metrics_v2;
assert.deepEqual(project(),[]);
const x=review.items[0];
Object.assign(x,{topic:'교육활동',active:true,withdrawn:false,quality_status:'REVIEWED'});
assert.throws(project,/evidence/);
Object.assign(x,{active_scope_ref:'fixture',quality_evidence_ref:'fixture'});
const [out]=project();
assert.ok(out.approval_status==='PENDING'&&out.privacy_status==='NEEDS_REVIEW'&&!out.identity_reviewed&&!out.approved_by&&out.value==='0.0');
assert.notEqual(out.payload_sha256,row.payload_sha256);
x.withdrawn=true;
assert.deepEqual(project(),[]);
assert.throws(()=>prepare(catalog,[{...row,value:'41.0'}]));
assert.throws(()=>prepare(catalog,[row],{...review,items:[x,x]}));
assert.throws(()=>prepare(catalog,[row],{...review,formula:'2026-DOMAIN-REFERENCE-01'}));
console.log('PASS receipt binding, quality evidence, pending-only, hold and replay');
