'use strict';
const assert=require('node:assert/strict');
const {auditPublicValueCrosswalkCoverage:audit}=require('../scripts/596-public-value-crosswalk-coverage-v1.cjs');
const {getDisclosurePopulationReference:get}=require('../scripts/596-disclosure-population-reference-v1.cjs');
const id=n=>'T'+String(n).padStart(6,'0'),code=n=>'S'+String(n).padStart(9,'0');
for(const year of [2023,2024,2025]){
 const codes=Array.from({length:get(year).total},(_,i)=>code(i+1));
 const history={publication_status:'LV0_EXISTING_PUBLIC_SCOPE',years:[2023,2024,2025],rows:[0,15,25,75,100,null,20].map((v,i)=>({school_id:id(i+1),percentiles:[v,v,v],statuses:Array(3).fill(i===6?'NOT_PUBLIC':'EXISTING_PUBLIC_VALUE_PRESERVED')}))};
 const profileRows=[[id(1),code(1),'EXACT'],[id(2),code(2),'ADDRESS'],[id(3),code(3),'NATIONAL'],[id(4),code(999999),'EXACT'],[id(5),null,null]];
 const input={year,history,historicalCodes:codes,profileRows},a=audit(input);
 assert.equal(a.public_values,5);assert.equal(a.historical_code_count,codes.length);
 assert.deepEqual(a.counts,{EXACT:1,ADDRESS:1,NATIONAL:1,CURRENT_CODE_ABSENT_IN_HISTORICAL:1,NO_CURRENT_PROFILE:1});
 assert.equal(a.code_match_candidates,3);assert.equal(a.requiring_additional_code_review,4);
 for(const k of ['source_authenticated','identity_verified','historical_scope_verified','comparison_enabled','production_ready'])assert.equal(a[k],false);
 assert.deepEqual(audit({...input,profileRows:[...profileRows].reverse()}),a);
 assert.throws(()=>audit({...input,historicalCodes:codes.slice(1)}),/INVALID_HISTORICAL_CODE_COHORT/);
 assert.throws(()=>audit({...input,historicalCodes:[...codes.slice(1),codes[1]]}),/INVALID_HISTORICAL_CODE_COHORT/);
 assert.throws(()=>audit({...input,profileRows:profileRows.slice(1)}),/INCOMPLETE_PUBLIC_VALUE_PROFILE_REVIEW/);
 for(const row of [[id(2),code(1),'EXACT'],[id(2),null,'EXACT'],[id(2),code(2),null],[id(2),code(2),'INFERRED'],[id(1),code(2),'ADDRESS'],[id(6),code(2),'ADDRESS'],[id(7),code(2),'ADDRESS'],[id(2),code(2),'ADDRESS',123]]){
  assert.throws(()=>audit({...input,profileRows:profileRows.map((x,i)=>i===1?row:x)}),/INVALID_PUBLIC_VALUE_PROFILE_ROW/);
 }
 assert.throws(()=>{a.counts.EXACT=999;},TypeError);
 assert.equal(Object.hasOwn(a,'rows'),false);assert.equal(Object.hasOwn(a,'mean'),false);
}
console.log('PASS #596 public-value crosswalk coverage: exact denominator, explicit missing and no publication');
