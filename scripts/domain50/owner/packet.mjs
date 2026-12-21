// A private operator release input. Deliberately no network client, DB writes or UI upload.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {prepare} from '../review.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
export function packet(catalog,rows,receipts,scope){
 const pin=prepare(catalog,rows);
 assert.ok(pin.source_sha256===scope.source&&/^[a-f0-9]{64}$/.test(scope.editionPin),'Scope changed');
 const ready=prepare(catalog,rows,receipts);
 assert.ok(ready.beagu_release_metrics_v2.length,'No quality-reviewed records');
 const metrics=ready.beagu_release_metrics_v2.map((r,i)=>{
  const a=ready.local_receipt_map[i],base=scope.denominators[a.source];
  assert.ok(base&&Number.isSafeInteger(base.available)&&base.available>=r.n_valid&&base.joint===r.n_valid&&
   base.school===r.school_id&&base.key===r.question_id&&base.teacherCount===r.teacher_count,'Denominator or scope mismatch');
  return {school:r.school_id,key:r.question_id,topic:r.topic,value:r.value,n:r.n_valid,teachers:r.teacher_count,
   available:base.available,sha:r.payload_sha256,quality:hash(a.quality_evidence_ref),scope:hash(a.active_scope_ref)};
 });
 const body=JSON.stringify({access_level:1,edition:pin.edition,editionPin:scope.editionPin,formula:pin.formula,matrix:pin.matrix_sha256,
  source:pin.source_sha256,definitions:ready.beagu_metric_catalog,metrics});
 return {body,digest:hash(body)};
}
