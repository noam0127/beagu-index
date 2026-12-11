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
