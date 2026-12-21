// Read-only index of source hashes already present in the private R4 review template.
// Never assign decisions, attestations, reviewers or references. No database or publication path.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const isPin=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const read=p=>JSON.parse(readFileSync(p,'utf8'));
export function sourceIndex(template,scope,catalog){
 const {formula,edition,matrix_sha256,source_sha256}=template;
 assert.ok(formula==='2026-DOMAIN-Q50-BURDEN-R4'&&edition==='2026:3847:1188'&&
  [source_sha256,matrix_sha256,scope.editionPin].every(isPin)&&source_sha256===scope.source,'R4 scope changed');
 const fields=new Map();
 for(const d of catalog){
  assert.ok(d.survey_year===2026&&d.access_level===1&&d.source_ref===formula&&d.scoring.matrix_sha256===matrix_sha256&&
   d.scoring.release_version===edition&&/^D26R4_0[1-8]$/.test(d.question_id)&&!fields.has(d.question_id),'Definition mismatch');
  fields.set(d.question_id,{key:d.question_id,label:d.label,source_payload_sha256:[]});
 }
 const seen=new Set();
 for(const item of template.items){
  const id=item.source_payload_sha256;
  assert.ok(isPin(id)&&!seen.has(id)&&Object.hasOwn(scope.denominators,id),'Unbound or duplicate source');
  seen.add(id);
  const group=fields.get(scope.denominators[id].key);
  assert.ok(group,'Unknown domain');
  group.source_payload_sha256.push(id);
 }
 assert.ok(seen.size>0&&seen.size===Object.keys(scope.denominators).length,'Incomplete scope');
 const basis={formula,edition,matrix_sha256,source_sha256,editionPin:scope.editionPin,access_level:1};
 const groups=[...fields.values()].map(({key,label,source_payload_sha256:ids})=>{
  ids.sort();
  return {key,label,count:ids.length,set_sha256:sha([basis,key,ids]),source_payload_sha256:ids};
 });
 return {...basis,purpose:'REVIEW_INDEX_ONLY',groups};
}
// Group only actual entries from a pre-existing verified receipt file, without adding values.
export function coverage(index,receipt){
 const allowed=new Set(index.groups.flatMap(g=>g.source_payload_sha256)), seen=new Set(), map=new Map();
 for(const key of ['formula','edition','matrix_sha256','source_sha256'])assert.equal(receipt[key],index[key],'Version mismatch');
 for(const row of receipt.items){
  const ref=row.source_payload_sha256;
  assert.ok(allowed.has(ref)&&!seen.has(ref),'Invalid source membership');
  seen.add(ref);
  if(row.quality_status!=='REVIEWED'||row.active!==true||row.withdrawn!==false)continue;
  const pair=[row.quality_evidence_ref,row.active_scope_ref];
  assert.ok(pair.every(v=>typeof v==='string'&&v.trim().length>0)&&typeof row.topic==='string'&&row.topic.trim(),'Incomplete references');
  const key=sha(pair);
  if(!map.has(key))map.set(key,[]);
  map.get(key).push(ref);
 }
 const linked=[...map.values()].reduce((a,b)=>a+b.length,0);
 return {target:allowed.size,linked,unlinked:allowed.size-linked,reference_pairs:map.size};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [root,out,existing]=process.argv.slice(2);
 const blank=read(join(root,'quality','quality-receipts.blank.json'));
 const idx=sourceIndex(blank,read(join(root,'scope-private.json')),read(join(root,'pending-catalog.json')));
 const counts=coverage(idx,existing?read(existing):blank);
 writeFileSync(out,JSON.stringify(idx)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({counts,domains:idx.groups.map(g=>[g.label,g.count]),status:'REVIEW_INDEX_ONLY'}));
}
