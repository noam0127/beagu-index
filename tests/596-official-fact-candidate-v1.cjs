'use strict';
const assert=require('node:assert/strict');
const {buildOfficialFactCandidate:build,definitions}=require('../scripts/596-official-fact-candidate-v1.cjs');
const copy=x=>JSON.parse(JSON.stringify(x));
const id=i=>String(i).padStart(7,'0');
const evidence={historical_scope:true,independent_population:true,school_visibility:true,small_school_policy:true,fixed_edition:true,prior_release_audit:true,server_auth_revocation:true};
const schools=Array.from({length:8},(_,i)=>({id:id(i+1),province:i===7?'B':'A',office:i===6?'Y':'X',state:i===7?'MISSING':'RELEASABLE',individually_releasable:i!==7,small_school_clear:true}));
function fixture(d){
 const manifest={year:d.year,edition:'fixture',metric:d.metric,audience:d.level,required_level:d.level,min_valid_schools:5,evidence:copy(evidence),schools:copy(schools)};
 const metadata={source_year:d.source_year,roster_year:d.source_year,as_of:d.source_year+'-04-01',unit:d.unit,source_kind:'SYNTHETIC_APPROVED_OFFICIAL_FIXTURE',edition:'fixture',source_refs:['fixture:a','fixture:b']};
 const values=Array.from({length:7},(_,i)=>({id:id(i+1),value:i===0?'0':d.scale?'10.01':'10',source_ref:i===6?'fixture:b':'fixture:a'}));
 return {manifest,metadata,values};
}
const call=(f,review=copy(f))=>build({...f,review});
assert.equal(definitions.length,18);
assert.equal(definitions.filter(d=>d.level===2).length,2);
for(const d of definitions){
 const f=fixture(d),c=call(f),n=c.list(),a=c.list({level:'office',province:'A'}),x=c.list({level:'school',province:'A',office:'X'});
 assert.equal(n.year,d.year);assert.equal(n.source_year,d.source_year);assert.equal(n.roster_year,d.source_year);assert.equal(n.unit,d.unit);
 assert.equal(n.summary.total,8);assert.equal(n.summary.valid,7);assert.equal(n.summary.without_value,1);assert.equal(n.summary.mean,d.scale?8.58:8.57);
 assert.equal(a.summary.mean,n.summary.mean);assert.equal(x.summary.valid,6);assert.equal(x.rows.find(r=>r.key===id(1)).mean,0);
 assert.equal(a.rows.find(r=>r.key==='Y').mean,null);assert.equal(a.rows.find(r=>r.key==='Y').total,null);assert.equal(n.rows.find(r=>r.key==='B').valid,null);
 assert.equal(c.list({level:'school',province:'B',office:'X'}).rows[0].mean,null);
 assert.equal(n.comparison_enabled,false);assert.equal(n.production_ready,false);assert.equal(n.denominator,'VALID_SCHOOLS');
 for(const patch of [{source_year:d.source_year+1},{roster_year:d.source_year+1},{unit:'wrong'},{as_of:'2026-04-01'},{source_kind:'PRODUCTION'}])assert.throws(()=>call({...f,metadata:{...f.metadata,...patch}}),/OFFICIAL_METADATA_MISMATCH/);
 const changed=copy(f);changed.values[0].source_ref='fixture:b';assert.throws(()=>call(f,changed),/OFFICIAL_REVIEW_MISMATCH/);
 const moved=copy(f);moved.manifest.schools[0].office='Y';assert.throws(()=>call(f,moved),/OFFICIAL_REVIEW_MISMATCH/);
 const withheld=copy(f);withheld.manifest.schools[7].small_school_clear=false;assert.throws(()=>call(withheld),/OFFICIAL_PLAN_BLOCKED/);
 for(const v of [null,0,'',' 0','00','1e2','-1','1.001',d.scale?'100.01':'1.1']){const bad=copy(f);bad.values[0].value=v;assert.throws(()=>call(bad),/OFFICIAL_VALUE_MISMATCH/);}
 const duplicate=copy(f);duplicate.values[0]=duplicate.values[1];assert.throws(()=>call(duplicate),/OFFICIAL_VALUE_MISMATCH/);
 const weak=copy(f);weak.manifest.required_level=d.level===1?2:1;assert.throws(()=>call(weak),/OFFICIAL_PLAN_BLOCKED/);
 assert.throws(()=>c.list({level:'school',province:'B',office:'Y'}),/INVALID_OFFICIAL_SCOPE/);
 f.metadata.as_of='changed';f.values[0].value='100';assert.equal(c.list().as_of,d.source_year+'-04-01');assert.equal(c.list({level:'school',province:'A',office:'X'}).rows[0].mean,0);
}
const f=fixture(definitions[0]);for(const metric of ['official:vice_principals','official:lead_teachers','Q31'])assert.throws(()=>call({...f,manifest:{...f.manifest,metric}}),/UNSUPPORTED_OFFICIAL_FACT/);
console.log('PASS #596 official facts: 18 year/source/unit/level tuples; no category conversion, exact decimal means, review and scope isolation');
