// R4 candidate: server-only handler for the existing authenticated ingest endpoint.
// No new RPC, table, public endpoint or schedule. The caller must have checked the ingest token.
import {validateSnapshot} from './results-2026.mjs';
import {catalog} from './questionnaire-2026.mjs';
import {validateEditedSnapshot} from './edited-snapshot-v1.mjs';
import {projectEditedSnapshot} from './edited-snapshot-projection-v1.mjs';
import {isNonAnswer2026,filterEdited2026Results} from './closed-choice-privacy.mjs';
import {makePrivateAggregateDraft,registerAutomaticWithPrivateAggregate} from './mbti-edited-private-aggregate-r6f.mjs';
import {buildOpenCourtMatrix} from './open-court-matrix-v12805.mjs';
import {runOpenCourtHourly} from './open-court-hourly-v12805.mjs';
import {projectAutomaticGeography2026} from './edited-geography-2026-v1.mjs';
const idOK=x=>typeof x==='string'&&/^[A-Z0-9]{7}$/.test(x);
const fail=reason=>{throw Error('OPEN_COURT_INGEST_'+reason)};
const sha256=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
// Counts only; never return school identifiers or private response data.
export function inspectOpenCourtCohort(sourceIds,editionRows){
 const source=new Set(sourceIds),edition=new Set(editionRows.map(r=>r.school_id));
 let common=0;for(const id of source)if(edition.has(id))common++;
 return {source:source.size,published:edition.size,common,sourceOnly:source.size-common,publishedOnly:edition.size-common};
}
export async function handleOpenCourtHourly({payload,admin,certifiedBasics,scopePolicy,verifiedScopeRevision,enabled=false,now=Date.now()}){
 if(!enabled)return {status:'AUTO_DISABLED'};
 if(!payload||payload.kind!=='OPEN_COURT_HOURLY_V2'||Object.keys(payload).sort().join(',')!=='kind,mbtiComplete,qaCounts,questionSnapshot,vi13')fail('ENVELOPE');
 const questionSnapshot=validateSnapshot(payload.questionSnapshot,now);
 if(!Array.isArray(payload.vi13?.rows)||!Array.isArray(payload.mbtiComplete)||!Array.isArray(payload.qaCounts)||payload.vi13.generatedAt!==questionSnapshot.snapshot_at)fail('SOURCE');
 if(!scopePolicy||scopePolicy.version!=='2.0'||scopePolicy.revision!==verifiedScopeRevision)return {status:'SCOPE_UNCONFIRMED'};
 if(certifiedBasics?.version!=='schoolinfo-2026-certified-v1'||certifiedBasics.source_year!==2026||!Array.isArray(certifiedBasics.rows))fail('BASICS');
 const basics=new Map(certifiedBasics.rows.map(row=>[String(row[0]),row]));
 const ids=questionSnapshot.schools.map(s=>s.school_id);
 if(!ids.length||ids.length>7000||ids.some(x=>!idOK(x)))fail('SCHOOL_IDS');
 // Only identifiers and timestamps from the currently active public projection.
 const editionRows=[];
 for(let offset=0;offset<7000;offset+=500){
  const {data,error}=await admin.from('beagu_edited_school_rows').select('school_id,source_row,imported_at,reviewed_at').eq('survey_year',2026).eq('source_tab','2026 최종 편집본').eq('release_status','APPROVED').order('source_row').range(offset,offset+499);
  if(error||!Array.isArray(data))fail('EDITION_READ');
  editionRows.push(...data);if(data.length<500)break;
 }
 if(editionRows.length>=7000||new Set(editionRows.map(x=>x.school_id)).size!==editionRows.length)fail('EDITION_SCOPE');
 const latest=editionRows.reduce((m,r)=>Math.max(m,Date.parse(r.reviewed_at||r.imported_at)||0),0);
 if(latest&&now-latest<3600000)return {status:'SKIPPED_HOURLY'};
 // Preserve all existing published schools. Do not substitute VI13-only
 // membership or silently drop a school from the complete source cohort.
 const coverage=inspectOpenCourtCohort(ids,editionRows);
 if(coverage.publishedOnly>0)return {status:'PUBLISHED_SCHOOL_SOURCE_MISSING',counts:coverage};
 const directory=new Map();
 for(let i=0;i<ids.length;i+=150){
  const batch=ids.slice(i,i+150);
  const {data,error}=await admin.from('schools').select('school_id,sido_standard,support_office,school_name,establishment,address,status,school_kind').in('school_id',batch);
  if(error||!Array.isArray(data)||data.length!==batch.length)fail('DIRECTORY');
  // A count match is not enough: reject duplicate or foreign IDs before matrix construction.
  const expected=new Set(batch);
  for(const row of data){
   const id=String(row.school_id);
   if(!expected.delete(id)||directory.has(id))fail('DIRECTORY_IDENTITY');
   directory.set(id,row);
  }
  if(expected.size)fail('DIRECTORY_IDENTITY');
 }
 // The fresh full-question/VI13/MBTI envelope was generated from one private source read.
 // Existing validator and exact scoring are reused, not a synthetic reconstruction from QA counts.
 const full=buildOpenCourtMatrix({questionSnapshot,vi13:payload.vi13,mbtiComplete:payload.mbtiComplete,qaCounts:payload.qaCounts,directory,basics,catalog,validateEditedSnapshot,now});
 const vi13Rows=full.matrix.slice(1).filter(r=>r[14]!==null).map(r=>({school_id:r[0],percentile:r[14]}));
 const expectedEdition=editionRows.length?'2026:'+editionRows[0].source_row+':'+editionRows.length:null;
 const editionAt=new Date(latest||Date.parse(full.generatedAt)).toISOString();
 const asOf=new Date(Date.parse(full.generatedAt)+9*3600000).toISOString().slice(0,10);
 return runOpenCourtHourly({
  now,lastSuccessAt:latest?new Date(latest).toISOString():null,
  readSources:async()=>({vi13Rows,editionRows,questionRows:questionSnapshot.schools,vi13At:full.generatedAt,questionAt:full.generatedAt,editionAt,expectedEdition,hasPublishedComparisons:editionRows.length>0}),
  readCompleteMatrix:async()=>full,
  prepare:({matrix,metadata})=>makePrivateAggregateDraft({matrix,metadata,catalog,basics,projectEditedSnapshot:(matrix,metadata,catalog,basics)=>projectEditedSnapshot(matrix,metadata,catalog,basics,{mbtiMinComplete:1}),isNonAnswer2026,asOf}),
  register:args=>registerAutomaticWithPrivateAggregate({...args,rpc:(name,args)=>admin.rpc(name,args)}),
  scopePolicy,verifiedScopeRevision,catalog,filterEdited2026Results,buildComparisons:projectAutomaticGeography2026,hash:sha256
 });
}
