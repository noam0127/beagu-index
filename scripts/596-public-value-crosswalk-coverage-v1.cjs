'use strict';
// Internal #596 coverage diagnostic. Current profile codes are candidates,
// not proof of historical identity, jurisdiction or publication permission.
const {publicValues}=require('./596-historical-roster-preflight-v1.cjs');
const {getDisclosurePopulationReference}=require('./596-disclosure-population-reference-v1.cjs');
const validCode=x=>typeof x==='string'&&/^S[0-9]{9}$/.test(x);
const rules=['EXACT','ADDRESS','NATIONAL'];
function auditPublicValueCrosswalkCoverage({year,history,historicalCodes,profileRows}){
 const values=publicValues(history,year),ref=getDisclosurePopulationReference(year);
 if(!Array.isArray(historicalCodes)||historicalCodes.length!==ref.total||historicalCodes.some(x=>!validCode(x))||new Set(historicalCodes).size!==historicalCodes.length)throw Error('INVALID_HISTORICAL_CODE_COHORT');
 if(!Array.isArray(profileRows)||profileRows.length!==values.size)throw Error('INCOMPLETE_PUBLIC_VALUE_PROFILE_REVIEW');
 const codes=new Set(historicalCodes),seenIds=new Set(),seenCodes=new Set();
 const counts={EXACT:0,ADDRESS:0,NATIONAL:0,CURRENT_CODE_ABSENT_IN_HISTORICAL:0,NO_CURRENT_PROFILE:0};
 for(const row of profileRows){
  if(!Array.isArray(row)||row.length!==3||!values.has(row[0])||seenIds.has(row[0]))throw Error('INVALID_PUBLIC_VALUE_PROFILE_ROW');
  seenIds.add(row[0]);
  const [,code,rule]=row;
  if(code===null&&rule===null){counts.NO_CURRENT_PROFILE++;continue;}
  if(!validCode(code)||!rules.includes(rule)||seenCodes.has(code))throw Error('INVALID_PUBLIC_VALUE_PROFILE_ROW');
  seenCodes.add(code);
  if(!codes.has(code)){counts.CURRENT_CODE_ABSENT_IN_HISTORICAL++;continue;}
  counts[rule]++;
 }
 return Object.freeze({year,official_reference_count:ref.total,historical_code_count:codes.size,public_values:values.size,
  counts:Object.freeze(counts),code_match_candidates:counts.EXACT+counts.ADDRESS+counts.NATIONAL,
  requiring_additional_code_review:values.size-counts.EXACT,source_authenticated:false,identity_verified:false,historical_scope_verified:false,comparison_enabled:false,production_ready:false,status:'INTERNAL_PUBLIC_VALUE_COVERAGE_ONLY'});
}
module.exports={auditPublicValueCrosswalkCoverage};

// Review the priority subset independently returned by the read-only profile join.
// A label match is a documentary candidate, never a verified historical code join.
function auditPriorityProfileLabels({year,history,priorityRows,expectedCount,historicalRows,directory,missingCandidates=[]}){
 const values=publicValues(history,year),ref=getDisclosurePopulationReference(year);
 if(!Number.isSafeInteger(expectedCount)||expectedCount<0||expectedCount>values.size||!Array.isArray(priorityRows)||priorityRows.length!==expectedCount)throw Error('INCOMPLETE_PRIORITY_REVIEW');
 if(!Array.isArray(historicalRows)||historicalRows.length!==ref.total)throw Error('INVALID_PRIORITY_HISTORICAL_ROWS');
 const historical=new Map(),current=new Map();let historical_missing_office=0;
 for(const row of historicalRows){
  if(!Array.isArray(row)||row.length!==3||!validCode(row[0])||historical.has(row[0])||typeof row[1]!=='string'||!row[1].trim()||row[2]!==null&&(typeof row[2]!=='string'||!row[2].trim()))throw Error('INVALID_PRIORITY_HISTORICAL_ROWS');
  if(row[2]===null)historical_missing_office++;
  historical.set(row[0],row);
 }
 if(directory?.schema_version!==2||directory.source!=='public.schools'||!Array.isArray(directory.rows)||directory.count!==directory.rows.length)throw Error('INVALID_PRIORITY_DIRECTORY');
 for(const row of directory.rows){
  if(!Array.isArray(row)||row.length!==5||!(/^[A-Z0-9]{7}$/.test(row[0]))||current.has(row[0]))throw Error('INVALID_PRIORITY_DIRECTORY');
  current.set(row[0],row);
 }
 const ids=new Set(),codes=new Set(),missing=new Set(),candidates=new Map(),categories=['labels_match','name_differs','office_differs','both_differ','unresolved'];
 const counts=Object.fromEntries(['ADDRESS','NATIONAL','NO_CURRENT_PROFILE','EXACT_WITHOUT_HISTORICAL_CODE'].map(rule=>[rule,Object.fromEntries(categories.map(k=>[k,0]))]));
 for(const row of priorityRows){
  if(!Array.isArray(row)||row.length!==3||!values.has(row[0])||ids.has(row[0]))throw Error('INVALID_PRIORITY_PROFILE_ROW');
  ids.add(row[0]);const [id,code,rule]=row;
  if(code===null&&rule===null){missing.add(id);continue;}
  if(!validCode(code)||!(['ADDRESS','NATIONAL'].includes(rule)||rule==='EXACT'&&!historical.has(code))||codes.has(code))throw Error('INVALID_PRIORITY_PROFILE_ROW');
  codes.add(code);
 }
 if(!Array.isArray(missingCandidates))throw Error('INVALID_MISSING_PROFILE_CANDIDATE');
 for(const row of missingCandidates){
  if(!Array.isArray(row)||row.length!==2||!missing.has(row[0])||candidates.has(row[0])||!validCode(row[1])||!historical.has(row[1])||codes.has(row[1]))throw Error('INVALID_MISSING_PROFILE_CANDIDATE');
  candidates.set(row[0],row[1]);codes.add(row[1]);
 }
 for(const [id,code,rule] of priorityRows){
  const group=counts[rule==='EXACT'?'EXACT_WITHOUT_HISTORICAL_CODE':rule??'NO_CURRENT_PROFILE'],h=historical.get(code??candidates.get(id)),c=current.get(id);
  if(!h||h[2]===null||!c||typeof c[1]!=='string'||!c[1].trim()||typeof c[3]!=='string'||!c[3].trim()){group.unresolved++;continue;}
  const sameName=h[1]===c[1],sameOffice=h[2]===c[3];
  group[sameName&&sameOffice?'labels_match':!sameName&&!sameOffice?'both_differ':!sameName?'name_differs':'office_differs']++;
 }
 for(const group of Object.values(counts))Object.freeze(group);
 return Object.freeze({year,reviewed_priority_rows:ids.size,missing_profile_candidates:candidates.size,historical_missing_office,counts:Object.freeze(counts),
  priority_subset_only:true,source_authenticated:false,identity_verified:false,historical_scope_verified:false,comparison_enabled:false,production_ready:false});
}
module.exports.auditPriorityProfileLabels=auditPriorityProfileLabels;

// Derive the entire priority cohort from every already-public school value.
// Caller-supplied counts/subsets cannot establish completeness. Even an EXACT
// current profile needs review when its code is absent from the historical roster.
function auditFullPriorityProfileLabels({year,history,historicalRows,profileRows,directory,missingCandidates=[]}){
 if(!Array.isArray(historicalRows))throw Error('INVALID_PRIORITY_HISTORICAL_ROWS');
 const historicalCodes=historicalRows.map(row=>Array.isArray(row)?row[0]:null);
 const coverage=auditPublicValueCrosswalkCoverage({year,history,historicalCodes,profileRows});
 const historical=new Set(historicalCodes),currentCodes=new Set(profileRows.map(row=>row[1]).filter(code=>code!==null));
 const priorityRows=profileRows.filter(([,code,rule])=>rule!=='EXACT'||!historical.has(code));
 // The missing-profile candidate must not duplicate ANY current code, including
 // an EXACT school outside the priority cohort.
 if(!Array.isArray(missingCandidates)||missingCandidates.some(row=>Array.isArray(row)&&currentCodes.has(row[1])))throw Error('CONFLICTING_MISSING_PROFILE_CANDIDATE');
 const labels=auditPriorityProfileLabels({year,history,priorityRows,expectedCount:coverage.requiring_additional_code_review,historicalRows,directory,missingCandidates});
 if(labels.reviewed_priority_rows!==coverage.requiring_additional_code_review)throw Error('PRIORITY_COHORT_MISMATCH');

 // Inspect every already-public school, including EXACT outside the priority
 // cohort. An office label is evidence only; even equal labels are unverified.
 const historicalByCode=new Map(historicalRows.map(row=>[row[0],row]));
 const currentById=new Map(directory.rows.map(row=>[row[0],row]));
 const candidateById=new Map(missingCandidates);
 const groups=['EXACT','ADDRESS','NATIONAL','NO_CURRENT_PROFILE'];
 const categories=['labels_match','name_differs','office_differs','both_differ','historical_code_missing','historical_office_missing','current_labels_missing'];
 const allScope=Object.fromEntries(groups.map(group=>[group,Object.fromEntries(categories.map(k=>[k,0]))]));
 for(const [id,code,rule] of profileRows){
  const group=allScope[rule??'NO_CURRENT_PROFILE'];
  const h=historicalByCode.get(code??candidateById.get(id)),c=currentById.get(id);
  if(!h){group.historical_code_missing++;continue;}
  if(h[2]===null){group.historical_office_missing++;continue;}
  if(!c||typeof c[1]!=='string'||!c[1].trim()||typeof c[3]!=='string'||!c[3].trim()){group.current_labels_missing++;continue;}
  const name=h[1]===c[1],office=h[2]===c[3];
  group[name&&office?'labels_match':!name&&!office?'both_differ':!name?'name_differs':'office_differs']++;
 }
 const allScopeTotals=Object.fromEntries(categories.map(k=>[k,groups.reduce((sum,g)=>sum+allScope[g][k],0)]));
 if(Object.values(allScopeTotals).reduce((a,b)=>a+b,0)!==coverage.public_values)throw Error('FULL_SCOPE_COHORT_MISMATCH');
 for(const group of Object.values(allScope))Object.freeze(group);
 return Object.freeze({year,coverage,labels,all_scope_labels:Object.freeze(allScope),all_scope_totals:Object.freeze(allScopeTotals),priority_cohort_derived:true,source_authenticated:false,identity_verified:false,historical_scope_verified:false,comparison_enabled:false,production_ready:false,status:'INTERNAL_FULL_PRIORITY_REVIEW_ONLY'});
}
module.exports.auditFullPriorityProfileLabels=auditFullPriorityProfileLabels;
