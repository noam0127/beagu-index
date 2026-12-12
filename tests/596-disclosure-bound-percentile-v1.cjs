'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {getDisclosurePopulationReference:get}=require('../scripts/596-disclosure-population-reference-v1.cjs');
const {auditDisclosureBoundRoster:audit,buildDisclosureBoundPercentileCandidate:build}=require('../scripts/596-disclosure-bound-percentile-v1.cjs');
const {publicValues}=require('../scripts/596-historical-roster-preflight-v1.cjs');
// Generated IDs below are synthetic; only official aggregate counts are reused.
const id=n=>'T'+String(n).padStart(6,'0');
function fixture(year){
 const ref=get(year);let n=0;
 const rows=ref.groups.flatMap(g=>Array.from({length:g.total},()=>[id(++n),g.province,'합성지원청','DOMESTIC']));
 const roster={schema_version:1,year,as_of:ref.as_of,source_kind:'HISTORICAL_OFFICIAL_SCHOOL_ROSTER',population_kind:'ALL_ELIGIBLE_SCHOOLS',source_url:'https://www.schoolinfo.go.kr/ng/go/pnnggo_a01_l2.do',population_reference:ref.source_url,source_sha256:'a'.repeat(64),official_population:rows.length,rows};
 const history={publication_status:'LV0_EXISTING_PUBLIC_SCOPE',years:[2023,2024,2025],data_version:'fixture',updated:'2026-11-20',percentile_methods:{2023:'fixture 23',2024:'fixture 24',2025:'fixture 25'},rows:[0,100].map((v,i)=>({school_id:id(i+1),percentiles:[v,v,v],statuses:Array(3).fill('EXISTING_PUBLIC_VALUE_PRESERVED')}))};
 const visibility={year,history_version:history.data_version,history_updated:history.updated,percentile_definition:history.percentile_methods[year],roster_sha256:roster.source_sha256,roster_as_of:roster.as_of,roster_source_url:roster.source_url,population_reference:roster.population_reference,reviewed_values:[[id(1),0],[id(2),100]],reviewed_roster_rows:rows.map(r=>[...r])};
 return {year,roster,history,visibility};
}
for(const year of [2023,2024,2025]){
 const x=fixture(year),r=get(year),a=audit(x),api=build(x),n=api.list(),p=api.list({level:'office',province:'서울'}),s=api.list({level:'school',province:'서울',office:'합성지원청'});
 assert.equal(a.count_gate_pass,true);assert.equal(a.matching_regions,17);assert.equal(a.expected_domestic,r.total);assert.equal(a.observed_roster,r.total);
 for(const key of ['source_authenticated','historical_scope_verified','comparison_enabled','production_ready'])assert.equal(a[key],false);
 for(const result of [n,p,s]){assert.equal(result.mean,50);assert.equal(result.valid,2);assert.equal(result.without_public_value,result.total-2);assert.equal(result.comparison_enabled,false);assert.equal(result.status,'INTERNAL_REHEARSAL_ONLY');assert.equal(result.rows.reduce((t,row)=>t+row.total,0),result.total);}
 assert.equal(n.total,r.total);assert.equal(p.total,r.groups[0].total);assert.equal(s.rows.find(r=>r.key===id(1)).mean,0);
 const changed=rows=>({...x,roster:{...x.roster,rows,official_population:rows.length}});
 const moved=x.roster.rows.map((row,i)=>i===0?[row[0],'부산',row[2],row[3]]:row);
 const m=audit(changed(moved));assert.equal(m.observed_roster,r.total);assert.equal(m.matching_regions,15);assert.equal(m.count_gate_pass,false);assert.throws(()=>build(changed(moved)),/DISCLOSURE_POPULATION_MISMATCH/);
 assert.throws(()=>build(changed(x.roster.rows.slice(1))),/DISCLOSURE_POPULATION_MISMATCH/);
 const overseas=x.roster.rows.map((row,i)=>i===0?[row[0],null,null,'OVERSEAS']:row);
 assert.equal(audit(changed(overseas)).unclassified,1);assert.throws(()=>build(changed(overseas)),/DISCLOSURE_POPULATION_MISMATCH/);
 assert.throws(()=>build({...x,roster:{...x.roster,as_of:year+'-04-02'}}),/DISCLOSURE_REFERENCE_DATE_MISMATCH/);
 const outside={...x,history:{...x.history,rows:[...x.history.rows,{school_id:'T999999',percentiles:[10,10,10],statuses:Array(3).fill('EXISTING_PUBLIC_VALUE_PRESERVED')}]}};
 assert.equal(audit(outside).count_gate_pass,true);assert.equal(audit(outside).public_values_outside_roster,1);assert.throws(()=>build(outside),/HISTORICAL_PUBLIC_VALUES_OUTSIDE_DISCLOSURE_ROSTER/);
 assert.throws(()=>build({...x,visibility:{...x.visibility,reviewed_values:[]}}),/PUBLIC_VISIBILITY_REVIEW_INCOMPLETE/);
 assert.throws(()=>{a.groups[0].observed=0;},TypeError);
}
// Current approved history bytes: no current geography backfill or disclosure denominator claim.
const actual=JSON.parse(fs.readFileSync('data/public-lv0-percentiles-v1.2.json','utf8'));
for(const year of [2023,2024,2025]){
 const x=fixture(year),a=audit({...x,history:actual}),v=publicValues(actual,year);
 assert.equal(a.public_values,v.size);assert.equal(a.public_values_outside_roster,v.size);
 assert.equal(a.comparison_enabled,false);
 assert.throws(()=>build({...x,history:actual}),/HISTORICAL_PUBLIC_VALUES_OUTSIDE_DISCLOSURE_ROSTER/);
 assert.equal(typeof v.get('7832070'),'number');
}
console.log('PASS #596 April-1 disclosure count gate: exact region counts, no current-geography substitution, no approval');
