// Private release operator only. No browser input, decision generation, DB login or automatic staging.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {coverage} from './review-index.mjs';
import {packet} from './packet.mjs';

const sha=obj=>createHash('sha256').update(JSON.stringify(obj)).digest('hex');
export function reviewedBatch({catalog,rows,index,scope,receipts}){
 const {formula,edition,matrix_sha256,source_sha256,editionPin,access_level}=index;
 const basis={formula,edition,matrix_sha256,source_sha256,editionPin,access_level};
 assert.ok(index.purpose==='REVIEW_INDEX_ONLY'&&access_level===2&&index.groups.length===8&&
  editionPin===scope.editionPin&&source_sha256===scope.source,'Stale scope');
 const members=new Set();
 for(const [i,g] of index.groups.entries()){
  const ids=g.source_payload_sha256;
  assert.ok(g.key===catalog[i].question_id&&g.label===catalog[i].label&&ids.length===g.count&&
   sha([basis,g.key,ids])===g.set_sha256,'Review set changed');
  for(const id of ids){
   assert.ok(!members.has(id)&&scope.denominators[id]?.key===g.key,'Membership mismatch');
   members.add(id);
  }
 }
 assert.ok(members.size===rows.length&&rows.every(r=>members.has(r.payload_sha256)),'Source list changed');
 const c=coverage(index,receipts);
 assert.ok(c.linked>0,'No reviewed records');
 // Prepare only existing reviewed, active, non-withdrawn rows. Receipt provenance is
 // attested separately by the authorized reviewer. This code cannot certify a decision.
 const result=packet(catalog,rows,receipts,scope);
 const {metrics}=JSON.parse(result.body);
 assert.equal(c.linked,metrics.length);
 return {...result,summary:{schools:new Set(metrics.map(r=>r.school)).size,items:c.linked,
   withheld:c.unlinked,evidencePairs:c.reference_pairs}};
}
// The approved release operator binds this statement only after independent review of
// the receipt file and the packet digest. No reselection, replacement or approval writes.
export function stageStatement(batch,reviewedDigest){
 assert.ok(typeof reviewedDigest==='string'&&/^[0-9a-f]{64}$/.test(reviewedDigest)&&
  createHash('sha256').update(batch.body).digest('hex')===reviewedDigest&&batch.digest===reviewedDigest,'Unmatched batch');
 return {text:`insert into beagu_private.domain50_packet(digest,body,selected)
  values ($1,$2,true) returning digest`,values:[reviewedDigest,batch.body]};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [dir,indexPath,verified,out]=process.argv.slice(2);
 const load=f=>JSON.parse(readFileSync(f,'utf8'));
 try{
  const batch=reviewedBatch({catalog:load(join(dir,'pending-catalog.json')),rows:load(join(dir,'pending-metrics.json')),
   scope:load(join(dir,'scope-private.json')),index:load(indexPath),receipts:load(verified)});
  writeFileSync(out,batch.body,{flag:'wx',mode:0o600});
  console.log(JSON.stringify({state:'NOT_STAGED',digest:batch.digest,...batch.summary}));
 }catch{console.error('No packet produced. Check source, reviewed membership, evidence, and output path.');process.exitCode=1;}
}
