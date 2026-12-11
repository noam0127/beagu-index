'use strict';
// #596 internal gate for the exact April 1 elementary main/branch disclosure cohort.
// Never promotes aggregate counts into authenticated identities or public comparison.
// The legacy calculator is still useful for synthetic fixtures but is NOT an approval path.
const {getDisclosurePopulationReference}=require('./596-disclosure-population-reference-v1.cjs');
const {preflightRoster}=require('./596-historical-roster-preflight-v1.cjs');
const {buildHistoricalPercentileCandidate}=require('./596-historical-percentile-candidate-v1.cjs');
function auditDisclosureBoundRoster({roster,history,year}){
 const reference=getDisclosurePopulationReference(year);
 const existing=preflightRoster(roster,history,year);
 if(roster.as_of!==reference.as_of)throw Error('DISCLOSURE_REFERENCE_DATE_MISMATCH');
 // The reference explicitly excludes overseas and other school types. Do not
 // subtract them silently from a supposedly exact domestic disclosure roster.
 const observed=new Map(reference.groups.map(g=>[g.province,0]));
 let unclassified=0;
 for(const [,province,office,kind] of roster.rows){
  if(kind!=='DOMESTIC'||!observed.has(province)||office===null){unclassified++;continue;}
  observed.set(province,observed.get(province)+1);
 }
 const groups=Object.freeze(reference.groups.map(g=>Object.freeze({province:g.province,expected:g.total,observed:observed.get(g.province),difference:observed.get(g.province)-g.total})));
 const matching_regions=groups.filter(g=>g.difference===0).length;
 return Object.freeze({year,reference_as_of:reference.as_of,reference_url:reference.source_url,expected_domestic:reference.total,observed_roster:existing.roster_total,matching_regions,unclassified,public_values:existing.public_values,public_values_outside_roster:existing.public_values_outside_roster,groups,
  count_gate_pass:existing.roster_total===reference.total&&matching_regions===17&&unclassified===0,
  source_authenticated:false,historical_scope_verified:false,comparison_enabled:false,production_ready:false,status:'INTERNAL_DISCLOSURE_COUNT_GATE_ONLY'});
}
function buildDisclosureBoundPercentileCandidate(input){
 const audit=auditDisclosureBoundRoster(input);
 if(!audit.count_gate_pass)throw Error('DISCLOSURE_POPULATION_MISMATCH');
 // Do not assume any previously public school outside this exact cohort is
 // ineligible. A reviewed identity/type mapping is still required first.
 if(audit.public_values_outside_roster)throw Error('HISTORICAL_PUBLIC_VALUES_OUTSIDE_DISCLOSURE_ROSTER');
 const candidate=buildHistoricalPercentileCandidate(input);
 return Object.freeze({audit,list:scope=>candidate.list(scope)});
}
module.exports={auditDisclosureBoundRoster,buildDisclosureBoundPercentileCandidate};
