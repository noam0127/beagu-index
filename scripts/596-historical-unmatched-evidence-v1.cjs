'use strict';
// #596 HOLD: current name/region lookup is evidence triage, never a historical identity join.
// No absent code is classified as closed without separate dated official evidence.
const id=x=>typeof x==='string'&&/^[A-Z0-9]{7}$/.test(x);
const code=x=>typeof x==='string'&&/^S[0-9]{9}$/.test(x);
const label=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const keys=(x,ks)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const categories=['NO_NAME_REGION_CANDIDATE','MULTIPLE_NAME_REGION_CANDIDATES','ONE_CANDIDATE_NO_PROFILE','ONE_CANDIDATE_DIFFERENT_PROFILE'];
function auditHistoricalUnmatched({historical_year,current_year,source_sha256,expected_count,historical_rows,lookup_rows}={}){
 if(!Number.isSafeInteger(historical_year)||historical_year<2023||!Number.isSafeInteger(current_year)||current_year<=historical_year||!Array.isArray(source_sha256)||source_sha256.length!==2||!source_sha256.every(sha)||new Set(source_sha256).size!==2||!Number.isSafeInteger(expected_count)||expected_count<1||!Array.isArray(historical_rows)||historical_rows.length!==expected_count||!Array.isArray(lookup_rows))throw Error('INVALID_UNMATCHED_EVIDENCE');
 const map=new Map(),seenCandidates=new Map(),by_category=Object.fromEntries(categories.map(k=>[k,0]));let shared_candidate_ids=0;
 for(const h of historical_rows){
  if(!keys(h,['code','name','historical_province','historical_office','current_region_candidate'])||!code(h.code)||map.has(h.code)||![h.name,h.historical_province,h.historical_office,h.current_region_candidate].every(label))throw Error('INVALID_HISTORICAL_UNMATCHED_ROW');
  map.set(h.code,{historical:Object.freeze({...h}),candidates:[],nullRow:false});
 }
 for(const row of lookup_rows){
  if(!keys(row,['historical_code','same_code_present','school_id','school_name','sido','status','current_profile_code'])||!map.has(row.historical_code)||row.same_code_present!==false)throw Error('INVALID_UNMATCHED_LOOKUP_ROW');
  const g=map.get(row.historical_code),h=g.historical;
  if(row.school_id===null){
   if(g.nullRow||g.candidates.length||[row.school_name,row.sido,row.status,row.current_profile_code].some(v=>v!==null))throw Error('INVALID_NO_CANDIDATE_ROW');
   g.nullRow=true;continue;
  }
  if(g.nullRow||!id(row.school_id)||row.school_name!==h.name||row.sido!==h.current_region_candidate||!label(row.status)||(row.current_profile_code!==null&&(!code(row.current_profile_code)||row.current_profile_code===h.code))||g.candidates.some(x=>x.school_id===row.school_id))throw Error('INVALID_NAME_REGION_CANDIDATE');
  g.candidates.push(Object.freeze({school_id:row.school_id,current_status:row.status,current_profile_code:row.current_profile_code}));
  if(!seenCandidates.has(row.school_id))seenCandidates.set(row.school_id,new Set());
  seenCandidates.get(row.school_id).add(h.code);
 }
 for(const ids of seenCandidates.values())if(ids.size>1)shared_candidate_ids++;
 const results=new Map();
 for(const [c,g] of map){
  if(!g.nullRow&&!g.candidates.length)throw Error('INCOMPLETE_LOOKUP_COVERAGE');
  const category=!g.candidates.length?categories[0]:g.candidates.length>1?categories[1]:g.candidates[0].current_profile_code===null?categories[2]:categories[3];
  by_category[category]++;
  results.set(c,Object.freeze({historical:g.historical,category,candidates:Object.freeze([...g.candidates]),historical_school_preserved:true,identity_verified:false,closure_verified:false,comparison_enabled:false}));
 }
 return Object.freeze({summary:Object.freeze({historical_year,current_year,source_sha256:Object.freeze([...source_sha256]),historical_unmatched_count:map.size,by_category:Object.freeze(by_category),shared_candidate_ids,source_authenticated:false,historical_scope_verified:false,comparison_enabled:false,production_ready:false,status:'NAME_REGION_EVIDENCE_ONLY'}),lookup:c=>results.get(c)??null});
}
// Bind the triage to the entire independently supplied code crosswalk. This is
// consistency evidence only, not authentication of source bytes or school status.
function auditBoundHistoricalUnmatched(input,crosswalk){
 const s=crosswalk?.summary;
 if(!s||s.comparison_enabled!==false||s.source_authenticated!==false||
    typeof crosswalk.lookup!=='function'||typeof crosswalk.lookupCurrent!=='function'||typeof crosswalk.lookupCurrentSchoolId!=='function'||
    input?.historical_year!==s.historical_year||input?.current_year!==s.current_profile_year||
    !Array.isArray(input.source_sha256)||!input.source_sha256.includes(s.historical_source_sha256)||
    input.expected_count!==s.historical_without_current_profile_code)throw Error('UNMATCHED_CONTEXT_MISMATCH');
 const candidate=auditHistoricalUnmatched(input);
 for(const h of input.historical_rows){
  const old=crosswalk.lookup(h.code);
  if(!old||old.school_id!==null||crosswalk.lookupCurrent(h.code)!==null||
     old.historical_name!==h.name||old.historical_province!==h.historical_province||old.historical_office!==h.historical_office)throw Error('UNMATCHED_HISTORICAL_ROW_MISMATCH');
  for(const c of candidate.lookup(h.code).candidates){
   const now=crosswalk.lookupCurrentSchoolId(c.school_id);
   if(c.current_profile_code===null?now!==null:!now||now.disclosure_code!==c.current_profile_code||crosswalk.lookupCurrent(c.current_profile_code)?.school_id!==c.school_id)throw Error('UNMATCHED_CURRENT_PROFILE_MISMATCH');
  }
 }
 return Object.freeze({summary:Object.freeze({...candidate.summary,crosswalk_bound:true}),lookup:candidate.lookup});
}
// Cross-check lookup completeness against a separate current directory.
// Exact labels are not historical identity or status proof.
function indexCurrentCandidateDirectory(directory){
 if(directory?.schema_version!==2||directory.source!=='public.schools'||!Array.isArray(directory.rows)||directory.count!==directory.rows.length||!Number.isSafeInteger(directory.count)||directory.count<1)throw Error('INVALID_CANDIDATE_DIRECTORY');
 const byName=new Map(),ids=new Set();
 for(const row of directory.rows){
  if(!Array.isArray(row)||row.length!==5||!id(row[0])||ids.has(row[0])||!label(row[1])||(row[2]!==null&&!label(row[2]))||(row[3]!==null&&!label(row[3])))throw Error('INVALID_CANDIDATE_DIRECTORY_ROW');
  ids.add(row[0]);if(row[2]===null)continue;
  const k=JSON.stringify([row[2],row[1]]);
  if(!byName.has(k))byName.set(k,[]);byName.get(k).push(row[0]);
 }
 return Object.freeze({count:ids.size,lookup(name,region){return Object.freeze([...(byName.get(JSON.stringify([region,name]))||[])].sort());}});
}
function auditDirectoryBoundHistoricalUnmatched(input,crosswalk,directory){
 const base=auditBoundHistoricalUnmatched(input,crosswalk);
 const idx=indexCurrentCandidateDirectory(directory);
 for(const h of input.historical_rows){
  const expected=idx.lookup(h.name,h.current_region_candidate);
  const observed=base.lookup(h.code).candidates.map(c=>c.school_id).sort();
  if(expected.length!==observed.length||expected.some((v,i)=>v!==observed[i]))throw Error('UNMATCHED_DIRECTORY_CANDIDATE_MISMATCH');
 }
 return Object.freeze({summary:Object.freeze({...base.summary,directory_candidate_bound:true,current_directory_count:idx.count,region_mapping_verified:false,current_status_verified:false}),lookup:base.lookup});
}
module.exports={auditHistoricalUnmatched,auditBoundHistoricalUnmatched,indexCurrentCandidateDirectory,auditDirectoryBoundHistoricalUnmatched};

 // Documentary evidence is a separate offline review layer; the current
 // directory's status and the historical identity are never overwritten.
const isoDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const sourceURL=x=>typeof x==='string'&&/^https:\/\/[a-z0-9.-]+\.go\.kr(?:\/[^\s]*)?$/.test(x)&&x.length<=1500;
function auditCandidateStatusDocuments(audit,records,asOf){
 if(!audit?.summary?.directory_candidate_bound||audit.summary.comparison_enabled!==false||typeof audit.lookup!=='function'||!isoDay(asOf)||!Array.isArray(records))throw Error('INVALID_STATUS_DOCUMENT_CONTEXT');
 const groups=new Map(),seen=new Set();
 for(const row of records){
  if(!keys(row,['historical_code','candidate_id','name','region','kind','status','effective_on','checked_on','source_url'])||
     !code(row.historical_code)||!id(row.candidate_id)||!label(row.name)||!label(row.region)||
     !['ORDINANCE','OFFICIAL_NOTICE','OFFICIAL_REGISTER'].includes(row.kind)||
     !['CLOSED','SUSPENDED','OPERATING'].includes(row.status)||
     (row.effective_on!==null&&!isoDay(row.effective_on))||!isoDay(row.checked_on)||row.checked_on>asOf||!sourceURL(row.source_url))throw Error('INVALID_STATUS_DOCUMENT');
  const item=audit.lookup(row.historical_code);
  if(!item||item.candidates.length!==1||item.candidates[0].school_id!==row.candidate_id||item.historical.name!==row.name||item.historical.current_region_candidate!==row.region)throw Error('STATUS_DOCUMENT_CANDIDATE_MISMATCH');
  const k=JSON.stringify([row.historical_code,row.source_url]);
  if(seen.has(k))throw Error('DUPLICATE_STATUS_DOCUMENT');
  seen.add(k);
  if(!groups.has(row.historical_code))groups.set(row.historical_code,[]);
  groups.get(row.historical_code).push(Object.freeze({...row}));
 }
 const results=new Map();let dated=0,conflicts=0,undated=0;
 for(const [c,docs] of groups){
  const item=audit.lookup(c);
  const statuses=new Set(docs.map(x=>x.status)),dates=new Set(docs.filter(x=>x.effective_on!==null).map(x=>x.effective_on));
  const conflict=statuses.size>1||dates.size>1;
  const effective=dates.size===1?[...dates][0]:null;
  const datedOrdinance=docs.some(x=>x.kind==='ORDINANCE'&&x.effective_on===effective&&effective!==null&&effective<=asOf);
  const review=conflict?'CONFLICT_REVIEW':datedOrdinance?'DATED_ORDINANCE_REVIEW':'UNDATED_OR_UNCONFIRMED_REVIEW';
  if(conflict)conflicts++;else if(datedOrdinance)dated++;else undated++;
  results.set(c,Object.freeze({review,documented_status:conflict?null:[...statuses][0],documented_effective_on:!conflict&&datedOrdinance?effective:null,
   directory_status:item.candidates[0].current_status,documents:Object.freeze(docs),historical_school_preserved:true,
   source_authenticated:false,identity_verified:false,closure_verified:false,comparison_enabled:false}));
 }
 return Object.freeze({summary:Object.freeze({as_of:asOf,reviewed_candidates:groups.size,dated_ordinance_review:dated,conflict_review:conflicts,undated_or_unconfirmed_review:undated,source_authenticated:false,identity_verified:false,closure_verified:false,comparison_enabled:false,production_ready:false}),lookup:c=>results.get(c)??null});
}
module.exports.auditCandidateStatusDocuments=auditCandidateStatusDocuments;

 // A partial set of documents must not be described as coverage of all
 // unmatched schools. Require the entire bound historical code universe.
function auditCandidateStatusCoverage(audit,historicalCodes,records,asOf){
 const review=auditCandidateStatusDocuments(audit,records,asOf);
 if(!Array.isArray(historicalCodes)||historicalCodes.length!==audit.summary.historical_unmatched_count||
    new Set(historicalCodes).size!==historicalCodes.length||!historicalCodes.every(code))throw Error('INCOMPLETE_STATUS_COVERAGE_UNIVERSE');
 const partition={no_candidate:0,multiple_candidates:0,unique_candidate_reviewed:0,unique_candidate_unreviewed:0};
 const ids=new Map(),results=new Map();
 for(const c of historicalCodes){
  const item=audit.lookup(c);
  if(!item||item.historical.code!==c)throw Error('STATUS_COVERAGE_UNKNOWN_CODE');
  const r=review.lookup(c);
  const category=item.candidates.length===0?'no_candidate':item.candidates.length>1?'multiple_candidates':r?'unique_candidate_reviewed':'unique_candidate_unreviewed';
  partition[category]++;
  if(item.candidates.length===1){
   const sid=item.candidates[0].school_id;
   if(!ids.has(sid))ids.set(sid,new Set());
   ids.get(sid).add(c);
  }
  results.set(c,Object.freeze({category,review:r,historical_school_preserved:true,identity_verified:false,closure_verified:false,comparison_enabled:false}));
 }
 if(partition.unique_candidate_reviewed!==review.summary.reviewed_candidates)throw Error('STATUS_COVERAGE_REVIEW_MISMATCH');
 const shared_unique_candidate_ids=[...ids.values()].filter(s=>s.size>1).length;
 return Object.freeze({summary:Object.freeze({...review.summary,historical_unmatched_count:historicalCodes.length,
  coverage_partition:Object.freeze(partition),unique_candidate_count:partition.unique_candidate_reviewed+partition.unique_candidate_unreviewed,
  shared_unique_candidate_ids,all_unique_candidates_reviewed:partition.unique_candidate_unreviewed===0&&partition.unique_candidate_reviewed>0,
  historical_scope_verified:false}),lookup:c=>results.get(c)??null});
}
module.exports.auditCandidateStatusCoverage=auditCandidateStatusCoverage;
