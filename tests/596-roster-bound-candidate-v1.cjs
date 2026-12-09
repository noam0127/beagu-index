'use strict';
const assert=require('node:assert/strict');
const {buildRosterBoundCandidate:build}=require('../scripts/596-roster-bound-candidate-v1.cjs');
const {domains,buildProtectedDomainCandidate}=require('../scripts/596-protected-domain-candidate-v1.cjs');
const {qids,definition}=require('../scripts/596-vi-score-candidate-v1.cjs');
const {definitions}=require('../scripts/596-official-fact-candidate-v1.cjs');
const clone=x=>JSON.parse(JSON.stringify(x)),id=n=>String(n).padStart(7,'0');
const evidence=Object.fromEntries(['historical_scope','independent_population','school_visibility','small_school_policy','fixed_edition','prior_release_audit','server_auth_revocation'].map(k=>[k,true]));
const cases=[...domains.map(metric=>({year:2025,source_year:2025,metric,level:1,family:'domain'})),...qids.map(q=>({year:2026,source_year:2026,metric:'vi_score:'+q,level:1,family:'vi',q})),...definitions.map(d=>({...d,family:'official'}))];
function fixture(d){
 const schools=Array.from({length:12},(_,i)=>({id:id(i+1),province:i===11?'B':'A',office:i===10?'Y':'X',state:i===11?'MISSING':'RELEASABLE',individually_releasable:i!==11,small_school_clear:true}));
 const manifest={year:d.year,edition:'fixture',metric:d.metric,audience:d.level,required_level:d.level,min_valid_schools:d.family==='official'?5:10,evidence:clone(evidence),schools};
 const asOf=d.source_year+'-12-10';
 const values=Array.from({length:11},(_,i)=>d.family==='official'?{id:id(i+1),value:i===0?'0':'10',source_ref:'fixture:a'}:[id(i+1),i===0?'0점':'10점']);
 const metadata=d.family==='official'?{source_year:d.source_year,roster_year:d.source_year,as_of:asOf,unit:d.unit,source_kind:'SYNTHETIC_APPROVED_OFFICIAL_FIXTURE',edition:'fixture',source_refs:['fixture:a']}:d.family==='vi'?{definition:definition(d.q),as_of:asOf,release_version:'fixture',source_kind:'SYNTHETIC_APPROVED_SCORE_FIXTURE',score_basis:'SCHOOL_VALID_SCORED_RESPONSES_MEAN'}:undefined;
 const input={manifest,values,...(metadata?{metadata}:{})};
 input.review=clone(input);
 const roster={schema_version:1,source_kind:'SYNTHETIC_INDEPENDENT_ROSTER_FIXTURE',source_ref:'fixture:independent',source_sha256:'a'.repeat(64),year:d.source_year,as_of:asOf,population_kind:'DOMESTIC_ELIGIBLE_SCHOOLS',official_population:12,rows:schools.map(s=>[s.id,s.province,s.office])};
 return {input,metric_as_of:asOf,roster,roster_review:clone(roster)};
}
const sync=f=>{f.input.review=clone({manifest:f.input.manifest,values:f.input.values,...(f.input.metadata?{metadata:f.input.metadata}:{})});};
assert.equal(cases.length,39);
for(const d of cases){
 const f=fixture(d),c=build(f),n=c.list();
 assert.equal(n.summary.total,12);assert.equal(n.summary.valid,11);assert.equal(n.summary.without_value,1);
 assert.equal(n.roster_year,d.source_year);assert.equal(n.roster_as_of,f.metric_as_of);assert.equal(n.year,d.year);
 assert.equal(n.comparison_enabled,false);assert.equal(n.production_ready,false);assert.equal(n.population_binding,'SYNTHETIC_EXACT_REVIEW_ONLY');
 assert.equal(c.list({level:'school',province:'A',office:'X'}).rows.find(r=>r.key===id(1)).mean,0);
 const omitted=fixture(d);omitted.input.manifest.schools.pop();sync(omitted);assert.throws(()=>build(omitted),/INDEPENDENT_POPULATION_MISMATCH/);
 const substituted=fixture(d);substituted.input.manifest.schools[11].id=id(99);sync(substituted);assert.throws(()=>build(substituted),/INDEPENDENT_JURISDICTION_MISMATCH/);
 const moved=fixture(d);moved.input.manifest.schools[11].office='Y';sync(moved);assert.throws(()=>build(moved),/INDEPENDENT_JURISDICTION_MISMATCH/);
 const duplicate=fixture(d);duplicate.roster.rows[11]=duplicate.roster.rows[0];assert.throws(()=>build(duplicate),/INVALID_INDEPENDENT_ROSTER_ROW/);
 const changed=fixture(d);changed.roster.rows[11][2]='Y';assert.throws(()=>build(changed),/INDEPENDENT_ROSTER_REVIEW_MISMATCH/);
 const source=fixture(d);source.roster.source_sha256='b'.repeat(64);assert.throws(()=>build(source),/INDEPENDENT_ROSTER_REVIEW_MISMATCH/);
 const wrongYear=fixture(d);wrongYear.roster.year++;assert.throws(()=>build(wrongYear),/INVALID_INDEPENDENT_ROSTER/);
 const wrongDate=fixture(d);wrongDate.roster.as_of=d.source_year+'-12-09';assert.throws(()=>build(wrongDate),/INVALID_INDEPENDENT_ROSTER/);
 const production=fixture(d);production.roster.source_kind='PRODUCTION';assert.throws(()=>build(production),/INVALID_INDEPENDENT_ROSTER/);
 const hidden=fixture(d);hidden.input.manifest.schools[0].state='WITHHELD';hidden.input.manifest.schools[0].individually_releasable=false;hidden.input.values.shift();sync(hidden);assert.throws(()=>build(hidden),/PLAN_BLOCKED/);
 const reordered=fixture(d);reordered.roster_review.rows.reverse();assert.equal(build(reordered).list().summary.total,12);
 f.roster.rows[0][2]='mutated';f.roster.source_ref='fixture:changed';assert.equal(c.list().source_ref,'fixture:independent');
}
const f=fixture(cases[0]);f.input.manifest.schools.pop();sync(f);
// Demonstrate original failure mode: matching truncated candidate and review
// previously passed the individual engine, despite the independent population.
assert.equal(buildProtectedDomainCandidate(f.input).list().summary.total,11);
assert.throws(()=>build(f),/INDEPENDENT_POPULATION_MISMATCH/);
const wrong=fixture(cases[0]);wrong.input.manifest.metric='Q31';assert.throws(()=>build(wrong),/UNSUPPORTED_ROSTER_BOUND_METRIC/);
console.log('PASS #596 39 protected year-metric combinations: independent roster population and jurisdiction binding; synthetic only');
