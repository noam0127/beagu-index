'use strict';
const assert=require('node:assert/strict');
const {getDisclosurePopulationReference:get,auditDisclosurePopulationCounts:audit}=require('../scripts/596-disclosure-population-reference-v1.cjs');
const sums=[[2023,6164,143,6307],[2024,6171,131,6302],[2025,6182,118,6300]];
for(const [y,main,branch,total] of sums){
 const r=get(y);
 assert.equal(r.as_of,y+'-04-01');assert.equal(r.manual_year,y+1);assert.equal(r.main,main);assert.equal(r.branch,branch);assert.equal(r.total,total);
 assert.equal(r.groups.length,17);assert.equal(r.groups.reduce((s,g)=>s+g.total,0),total);assert.equal(r.identity_roster_available,false);assert.equal(r.comparison_enabled,false);
}
const rows24=[605,304,242,270,155,152,122,53,1351,364,267,422,415,448,490,524,118];
const rows25=[606,303,239,271,155,154,123,55,1366,357,267,420,409,444,488,525,118];
const make=(year,rows,kind)=>({reference_year:year,observed_kind:kind,observed_as_of:null,expected_count:rows.reduce((a,b)=>a+b,0),groups:get(year).groups.map((g,i)=>[g.province,rows[i]])});
const a=make(2024,rows24,'PRESERVED_DISCLOSURE_FILE_CANDIDATE'),b=make(2025,rows25,'USER_WORKBOOK_LABEL_CANDIDATE');
for(const x of [a,b]){
 const s=audit(x);assert.equal(s.total_difference,0);assert.equal(s.matching_regions,17);assert.equal(s.all_regional_counts_match,true);assert.equal(s.observed_as_of,null);
 for(const k of ['source_authenticated','historical_scope_verified','identity_verified','comparison_enabled','production_ready'])assert.equal(s[k],false);
}
const copy=x=>JSON.parse(JSON.stringify(x));
const shuffled=copy(b);shuffled.groups.reverse();assert.deepEqual(audit(shuffled),audit(b));
const swapped=copy(b);swapped.groups[0][1]++;swapped.groups[1][1]--;const s=audit(swapped);assert.equal(s.total_difference,0);assert.equal(s.matching_regions,15);assert.equal(s.all_regional_counts_match,false);assert.equal(s.comparison_enabled,false);
const wrongYear={...b,reference_year:2024};assert.equal(audit(wrongYear).total_difference,-2);assert.equal(audit(wrongYear).all_regional_counts_match,false);
function bad(change,re){const x=copy(b);change(x);assert.throws(()=>audit(x),re);}
bad(x=>x.groups.pop(),/INVALID_DISCLOSURE_POPULATION_CANDIDATE/);
bad(x=>x.groups[0][0]=x.groups[1][0],/INVALID_OBSERVED_PROVINCE_COUNT/);
bad(x=>x.groups[0][0]='재외한국학교',/INVALID_OBSERVED_PROVINCE_COUNT/);
bad(x=>x.groups[0][1]=-1,/INVALID_OBSERVED_PROVINCE_COUNT/);
bad(x=>x.groups[0][1]=1.5,/INVALID_OBSERVED_PROVINCE_COUNT/);
bad(x=>x.expected_count--,/OBSERVED_COUNT_MISMATCH/);
bad(x=>x.observed_as_of='2025-04-01',/INVALID_DISCLOSURE_POPULATION_CANDIDATE/);
bad(x=>x.observed_kind='AUTHENTICATED',/INVALID_DISCLOSURE_POPULATION_CANDIDATE/);
bad(x=>x.reference_year=2026,/UNSUPPORTED_DISCLOSURE_REFERENCE_YEAR/);
bad(x=>x.raw_values=[],/INVALID_DISCLOSURE_POPULATION_CANDIDATE/);
assert.throws(()=>{audit(b).groups[0].observed=1;},TypeError);
console.log('PASS #596 official dated population benchmarks and regional count consistency; no identity or publication promotion');
