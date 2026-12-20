// Private transport only. The ingest identity cannot request owner status, stage or publish.
import {validateSnapshot} from './results-2026.mjs';
import {catalog} from './questionnaire-2026.mjs';
import {buildOpenCourtMatrix} from './open-court-matrix-v12805.mjs';
import {validateEditedSnapshot} from './edited-snapshot-v1.mjs';

const check=value=>{if(!value)throw Error('PRIVATE_501_HELD')};
const fields=(obj,list)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  Object.keys(obj).sort().join(',')===list.split(' ').sort().join(',');
export async function routePrivate501(request,admin,certifiedBasics,now=Date.now()){
 check(fields(request,'kind op revision payload')&&request.kind==='WATERWAY_PRIVATE_501_V1');
 const {op,revision,payload:p}=request;
 check(['control','hold','put'].includes(op)&&Number.isSafeInteger(revision)&&
       (op==='control'?revision===0:revision>0));
 const rpc=async body=>{
  const {data,error}=await admin.rpc('beagu_2026_private_501_v1',{p_op:op,p_revision:revision,p_payload:body});
  check(!error&&data?.publicationAuthorized===false);
  return data;
 };
 if(op!=='put'){check(fields(p,'')&&Object.keys(p).length===0);return rpc({})}
 check(fields(p,'target eligible carry reviewHash questionSnapshot vi13 mbtiComplete qaCounts'));
 const {target,eligible,carry,reviewHash,vi13,mbtiComplete,qaCounts}=p;
 check([target,eligible,carry].every(Number.isSafeInteger)&&target>=2000&&target%1000===0&&
       eligible<=50000&&eligible>=target&&eligible-target===carry&&
       typeof reviewHash==='string'&&/^[a-f0-9]{64}$/.test(reviewHash));
 const questionSnapshot=validateSnapshot(p.questionSnapshot,now);
 const {totals:t,schools}=questionSnapshot;
 check(t.official_rows===target&&t.source_rows===target&&!t.undated_rows&&!t.prelaunch_rows&&!t.unmatched_rows&&
       schools.every(s=>s.school_match_status==='EXACT_REGION_OFFICE_NAME'));
 check(fields(vi13,'generatedAt rows')&&Array.isArray(vi13.rows)&&vi13.generatedAt===questionSnapshot.snapshot_at&&
       vi13.rows.every(x=>fields(x,'school_id observations sum_units flags')&&x.flags===0)&&
       Array.isArray(mbtiComplete)&&mbtiComplete.every(x=>fields(x,'school_id complete'))&&
       Array.isArray(qaCounts)&&qaCounts.every(x=>fields(x,'school_id typeConflict unknown duplicateSuspect mandatoryMissing')
         &&!x.typeConflict&&!x.unknown&&!x.duplicateSuspect&&!x.mandatoryMissing));
 check(certifiedBasics?.version==='schoolinfo-2026-certified-v1'&&certifiedBasics.source_year===2026);
 const basics=new Map(certifiedBasics.rows.map(row=>[row[0],row]));
 const directory=new Map(),ids=schools.map(s=>s.school_id);
 check(ids.length&&ids.length<=7000);
 for(let i=0;i<ids.length;i+=150){
  const batch=ids.slice(i,i+150);
  const {data,error}=await admin.from('schools').select('school_id,sido_standard,support_office,school_name,establishment,address,status,school_kind').in('school_id',batch);
  check(!error&&Array.isArray(data)&&data.length===batch.length);
  for(const d of data){
   check(batch.includes(d.school_id)&&!directory.has(d.school_id)&&d.sido_standard!=='재외한국학교');
   directory.set(d.school_id,d);
  }
 }
 // Project via the shared 79-column contract. Keep the private archive's stricter MBTI default.
 const {matrix,metadata}=buildOpenCourtMatrix({questionSnapshot,vi13,mbtiComplete,qaCounts,
    directory,basics,catalog,validateEditedSnapshot,now});
 for(const row of matrix.slice(1))if(row[16]<5||row.slice(17,21).some(n=>n<5))row[15]=null;
 metadata.find(r=>r[0]==='mbti')[1]=matrix.slice(1).filter(r=>r[15]).length;
 const manifest=validateEditedSnapshot(matrix,metadata,catalog,basics);
 check(manifest.publicationAuthorized===false&&manifest.matched===target&&manifest.schools_needing_row_or_choice_review===0);
 return rpc({target,eligible,carry,reviewHash,matrix,manifest,sourceId:questionSnapshot.source_spreadsheet_id});
}
