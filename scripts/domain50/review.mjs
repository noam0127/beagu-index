// Operator-side review only. Nothing here can publish, verify a catalog or approve a value.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {catalogRows} from './calculate.mjs';
import {formula} from './catalog.mjs';
const digest=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
const topics={D26R4_01:'교육활동',D26R4_02:'조직문화',D26R4_03:'복무',D26R4_04:'업무',D26R4_05:'조직문화',D26R4_06:'교육활동',D26R4_07:'시설',D26R4_08:'교육활동'};
const edition='2026:3847:1188';
const checks=['identity_reviewed','question_reviewed','small_cell_reviewed','differencing_reviewed'];
export function prepare(catalog,records,receipts){
 const matrix=catalog[0]?.scoring?.matrix_sha256;
 assert.ok(JSON.stringify(catalog)===JSON.stringify(catalogRows(matrix,edition)),'Unexpected source definition');
 const seen=new Set(),byHash=new Map(),items=[];
 let i=0;
 for(const record of records){
  i++;
  const {quality_status,payload_sha256,...row}=record;
  const k=row.question_id,uid=row.school_id+':'+k;
  assert.ok(!seen.has(uid)&&/^[0-9A-Z]{7}$/.test(row.school_id)&&Object.hasOwn(topics,k),'Scope or duplicate error at row '+i);
  assert.ok(quality_status===null&&digest(row)===payload_sha256&&row.source_ref===formula+':'+matrix&&
   row.survey_year===2026&&row.release_version===edition&&row.access_level===2&&
   row.label===catalog.find(d=>d.question_id===k)?.label&&row.privacy_status==='NEEDS_REVIEW'&&
   row.approval_status==='PENDING'&&checks.every(c=>row[c]===false)&&
   ['approved_by','approved_at','approval_evidence'].every(c=>row[c]===null)&&
   Number.isInteger(row.n_valid)&&row.n_valid>0&&Number.isInteger(row.teacher_count)&&row.teacher_count>=10&&
   /^(?:0|[1-9][0-9]?|100)\.[0-9]$/.test(row.value)&&Number(row.value)<=100,'Invalid metric at row '+i);
  seen.add(uid);
  byHash.set(payload_sha256,row);
  items.push({source_payload_sha256:payload_sha256,proposed_topic:topics[k],topic:null,quality_status:null,
   active:null,withdrawn:null,quality_evidence_ref:null,active_scope_ref:null});
 }
 const pin={formula,edition,matrix_sha256:matrix,source_sha256:digest([catalog,records])};
 if(!receipts)return {...pin,items};
 assert.ok(Object.keys(pin).every(k=>pin[k]===receipts[k])&&Array.isArray(receipts.items),'Review does not match snapshot');
 const approvedKeys=new Set(),outputs=[],audit=[];
 for(const item of receipts.items){
  const ref=item.source_payload_sha256,row=byHash.get(ref);
  assert.ok(row&&!approvedKeys.has(ref),'Invalid or repeated review reference');
  approvedKeys.add(ref);
  if(item.active!==true||item.withdrawn!==false||item.quality_status!=='REVIEWED')continue;
  assert.ok(item.topic===topics[row.question_id]&&['active_scope_ref','quality_evidence_ref'].every(k=>
   typeof item[k]==='string'&&item[k].trim().length>0),'Missing authorized topic or quality evidence');
  const changed={...row,topic:item.topic,quality_status:'REVIEWED'};
  const output=digest(changed);
  outputs.push({...changed,payload_sha256:output});
  audit.push({source:ref,output,quality_evidence_ref:item.quality_evidence_ref,active_scope_ref:item.active_scope_ref});
 }
 return {beagu_metric_catalog:catalog.filter(d=>outputs.some(r=>r.question_id===d.question_id)),
   beagu_release_metrics_v2:outputs,local_receipt_map:audit};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [dir,out,review]=process.argv.slice(2);
 const load=f=>JSON.parse(readFileSync(f,'utf8'));
 const result=prepare(load(join(dir,'pending-catalog.json')),load(join(dir,'pending-metrics.json')),review?load(review):null);
 if(review)assert.ok(result.beagu_release_metrics_v2.length>0,'No reviewed rows');
 mkdirSync(out,{mode:0o700});
 const save=(name,data)=>writeFileSync(join(out,name+'.json'),JSON.stringify(data)+'\n',{flag:'wx',mode:0o600});
 if(review)for(const [k,v] of Object.entries(result))save(k,v);
 else save('quality-receipts.blank',result);
 console.log({review:review?result.beagu_release_metrics_v2.length:result.items.length,public:0});
}
