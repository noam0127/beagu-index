'use strict';
// Internal synthetic-only integration gate for #596. A self-asserted
// independent_population flag is not sufficient: bind the complete roster to
// the reviewed roster AND the candidate manifest before running any engine.
// No source authentication, production records, authorization or release.
const {auditProtectedComparison}=require('./596-protected-comparison-preflight-v1.cjs');
const {buildProtectedDomainCandidate,domains}=require('./596-protected-domain-candidate-v1.cjs');
const {buildViCandidate,qids}=require('./596-vi-score-candidate-v1.cjs');
const {buildOfficialFactCandidate,definitions}=require('./596-official-fact-candidate-v1.cjs');
const keys=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const label=x=>typeof x==='string'&&x.length>0&&x.length<=160&&x.trim()===x;
function dispatch(input,asOf){
 const m=input?.manifest;
 if(!m||!date(asOf))throw Error('INVALID_ROSTER_BOUND_REQUEST');
 if(m.year===2025&&domains.includes(m.metric)){
  if(!asOf.startsWith('2025-'))throw Error('ROSTER_BOUND_DATE_MISMATCH');
  return {year:2025,build:buildProtectedDomainCandidate};
 }
 if(m.year===2026&&qids.some(q=>m.metric==='vi_score:'+q)){
  if(input.metadata?.as_of!==asOf||!asOf.startsWith('2026-'))throw Error('ROSTER_BOUND_DATE_MISMATCH');
  return {year:2026,build:buildViCandidate};
 }
 const d=definitions.find(x=>x.year===m.year&&x.metric===m.metric);
 if(!d)throw Error('UNSUPPORTED_ROSTER_BOUND_METRIC');
 if(input.metadata?.as_of!==asOf||!asOf.startsWith(d.source_year+'-'))throw Error('ROSTER_BOUND_DATE_MISMATCH');
 return {year:d.source_year,build:buildOfficialFactCandidate};
}
function normalize(roster,year,asOf){
 if(!keys(roster,['schema_version','source_kind','source_ref','source_sha256','year','as_of','population_kind','official_population','rows'])||
 roster.schema_version!==1||roster.source_kind!=='SYNTHETIC_INDEPENDENT_ROSTER_FIXTURE'||
 typeof roster.source_ref!=='string'||!/^fixture:[A-Za-z0-9_.:-]{1,120}$/.test(roster.source_ref)||
 typeof roster.source_sha256!=='string'||!/^[a-f0-9]{64}$/.test(roster.source_sha256)||
 roster.year!==year||roster.as_of!==asOf||roster.population_kind!=='DOMESTIC_ELIGIBLE_SCHOOLS'||
 !Number.isSafeInteger(roster.official_population)||roster.official_population<1||
 !Array.isArray(roster.rows)||roster.rows.length!==roster.official_population)throw Error('INVALID_INDEPENDENT_ROSTER');
 const map=new Map();
 for(const r of roster.rows){
  if(!Array.isArray(r)||r.length!==3||typeof r[0]!=='string'||!/^[A-Z0-9]{7}$/.test(r[0])||map.has(r[0])||!label(r[1])||!label(r[2]))throw Error('INVALID_INDEPENDENT_ROSTER_ROW');
  map.set(r[0],[r[1],r[2]]);
 }
 return {map,canonical:JSON.stringify([roster.schema_version,roster.source_kind,roster.source_ref,roster.source_sha256,roster.year,roster.as_of,roster.population_kind,roster.official_population,[...map].sort((a,b)=>a[0].localeCompare(b[0]))])};
}
function buildRosterBoundCandidate({input,metric_as_of,roster,roster_review}){
 const route=dispatch(input,metric_as_of);
 const actual=normalize(roster,route.year,metric_as_of),reviewed=normalize(roster_review,route.year,metric_as_of);
 if(actual.canonical!==reviewed.canonical)throw Error('INDEPENDENT_ROSTER_REVIEW_MISMATCH');
 const m=input.manifest;
 auditProtectedComparison(m);
 if(m.schools.length!==actual.map.size)throw Error('INDEPENDENT_POPULATION_MISMATCH');
 for(const s of m.schools){
  const r=actual.map.get(s.id);
  if(!r||r[0]!==s.province||r[1]!==s.office)throw Error('INDEPENDENT_JURISDICTION_MISMATCH');
 }
 // Existing engines separately verify exact reviewed values/manifest and visibility.
 const core=route.build(input);
 const population={roster_year:route.year,roster_as_of:metric_as_of,population_kind:roster.population_kind,source_ref:roster.source_ref,source_sha256:roster.source_sha256};
 return Object.freeze({list(scope){return {...core.list(scope),...population,comparison_enabled:false,production_ready:false,population_binding:'SYNTHETIC_EXACT_REVIEW_ONLY'};}});
}
module.exports={buildRosterBoundCandidate};
