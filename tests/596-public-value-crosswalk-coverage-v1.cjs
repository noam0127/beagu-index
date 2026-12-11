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

{
 const {auditPriorityProfileLabels:review}=require('../scripts/596-public-value-crosswalk-coverage-v1.cjs');
 const year=2024,history={publication_status:'LV0_EXISTING_PUBLIC_SCOPE',years:[2023,2024,2025],rows:Array.from({length:7},(_,i)=>({school_id:id(i+1),percentiles:[10,10,10],statuses:Array(3).fill(i===6?'NOT_PUBLIC':'EXISTING_PUBLIC_VALUE_PRESERVED')}))};
 const historicalRows=Array.from({length:get(year).total},(_,i)=>[code(i+1),'학교'+(i+1),'지원청'+(i+1)]);
 const directory={source:'public.schools',schema_version:2,count:6,rows:Array.from({length:6},(_,i)=>[id(i+1),i===1?'다른학교':'학교'+(i+1),'지역',i===2?'다른지원청':'지원청'+(i+1),'공립'])};
 const priorityRows=[[id(1),code(1),'ADDRESS'],[id(2),code(2),'ADDRESS'],[id(3),code(3),'NATIONAL'],[id(4),null,null],[id(5),null,null],[id(6),code(999999),'ADDRESS']];
 const input={year,history,priorityRows,expectedCount:6,historicalRows,directory,missingCandidates:[[id(4),code(4)]]};
 const a=review(input);
 assert.equal(a.reviewed_priority_rows,6);assert.equal(a.missing_profile_candidates,1);
 assert.deepEqual(a.counts.ADDRESS,{labels_match:1,name_differs:1,office_differs:0,both_differ:0,unresolved:1});
 assert.deepEqual(a.counts.NATIONAL,{labels_match:0,name_differs:0,office_differs:1,both_differ:0,unresolved:0});
 assert.deepEqual(a.counts.NO_CURRENT_PROFILE,{labels_match:1,name_differs:0,office_differs:0,both_differ:0,unresolved:1});
 for(const k of ['source_authenticated','identity_verified','historical_scope_verified','comparison_enabled','production_ready'])assert.equal(a[k],false);
 assert.equal(a.priority_subset_only,true);assert.equal(Object.hasOwn(a,'rows'),false);assert.equal(Object.hasOwn(a,'mean'),false);
 assert.throws(()=>review({...input,expectedCount:5}),/INCOMPLETE_PRIORITY_REVIEW/);
 assert.throws(()=>review({...input,historicalRows:historicalRows.slice(1)}),/INVALID_PRIORITY_HISTORICAL_ROWS/);
 assert.throws(()=>review({...input,missingCandidates:[[id(4),code(1)]]}),/INVALID_MISSING_PROFILE_CANDIDATE/);
 assert.throws(()=>review({...input,missingCandidates:[[id(4),code(4)],[id(5),code(4)]]}),/INVALID_MISSING_PROFILE_CANDIDATE/);
 assert.throws(()=>review({...input,missingCandidates:[[id(1),code(4)]]}),/INVALID_MISSING_PROFILE_CANDIDATE/);
 assert.throws(()=>review({...input,priorityRows:priorityRows.map((x,i)=>i===0?[id(7),code(1),'ADDRESS']:x)}),/INVALID_PRIORITY_PROFILE_ROW/);
 assert.throws(()=>review({...input,priorityRows:priorityRows.map((x,i)=>i===0?[id(1),code(1),'EXACT']:x)}),/INVALID_PRIORITY_PROFILE_ROW/);
 assert.throws(()=>review({...input,priorityRows:priorityRows.map((x,i)=>i===0?[id(1),null,'ADDRESS']:x)}),/INVALID_PRIORITY_PROFILE_ROW/);
 assert.throws(()=>{a.counts.ADDRESS.labels_match=100;},TypeError);
 console.log('PASS #596 priority profile name/office label review; no historical join or publication');
}

{
 const {auditFullPriorityProfileLabels:review}=require('../scripts/596-public-value-crosswalk-coverage-v1.cjs');
 const year=2024,history={publication_status:'LV0_EXISTING_PUBLIC_SCOPE',years:[2023,2024,2025],rows:[0,20,40,60,80,100,50].map((v,i)=>({school_id:id(i+1),percentiles:[v,v,v],statuses:Array(3).fill(i===6?'NOT_PUBLIC':'EXISTING_PUBLIC_VALUE_PRESERVED')}))};
 const historicalRows=Array.from({length:get(year).total},(_,i)=>[code(i+1),'학교'+(i+1),'지원청'+(i+1)]);
 const directory={source:'public.schools',schema_version:2,count:6,rows:Array.from({length:6},(_,i)=>[id(i+1),'학교'+(i+1),'지역','지원청'+(i+1),'공립'])};
 const profileRows=[[id(1),code(1),'EXACT'],[id(2),code(2),'ADDRESS'],[id(3),code(3),'NATIONAL'],[id(4),code(999999),'EXACT'],[id(5),null,null],[id(6),code(999998),'ADDRESS']];
 const input={year,history,historicalRows,directory,profileRows,missingCandidates:[[id(5),code(5)]]},a=review(input);
 assert.equal(a.coverage.public_values,6);assert.equal(a.coverage.requiring_additional_code_review,5);
 assert.equal(a.labels.reviewed_priority_rows,5);assert.equal(a.labels.counts.EXACT_WITHOUT_HISTORICAL_CODE.unresolved,1);
 assert.equal(a.labels.counts.ADDRESS.unresolved,1);assert.equal(a.labels.counts.ADDRESS.labels_match,1);
 assert.equal(a.labels.counts.NATIONAL.labels_match,1);assert.equal(a.labels.counts.NO_CURRENT_PROFILE.labels_match,1);
 assert.equal(a.priority_cohort_derived,true);assert.equal(Object.hasOwn(a,'rows'),false);assert.equal(Object.hasOwn(a,'mean'),false);
 for(const k of ['source_authenticated','identity_verified','historical_scope_verified','comparison_enabled','production_ready'])assert.equal(a[k],false);
 assert.deepEqual(review({...input,profileRows:[...profileRows].reverse()}),a);
 assert.throws(()=>review({...input,profileRows:profileRows.slice(1)}),/INCOMPLETE_PUBLIC_VALUE_PROFILE_REVIEW/);
 assert.throws(()=>review({...input,profileRows:[...profileRows.slice(1),profileRows[1]]}),/INVALID_PUBLIC_VALUE_PROFILE_ROW/);
 assert.throws(()=>review({...input,missingCandidates:[[id(5),code(1)]]}),/CONFLICTING_MISSING_PROFILE_CANDIDATE/);
 assert.throws(()=>review({...input,missingCandidates:[[id(5),code(2)]]}),/CONFLICTING_MISSING_PROFILE_CANDIDATE/);
 assert.throws(()=>review({...input,missingCandidates:[[id(4),code(4)]]}),/INVALID_MISSING_PROFILE_CANDIDATE/);
 assert.throws(()=>review({...input,historicalRows:historicalRows.slice(1)}),/INVALID_HISTORICAL_CODE_COHORT/);
 assert.throws(()=>{a.labels.counts.EXACT_WITHOUT_HISTORICAL_CODE.unresolved=0;},TypeError);
 console.log('PASS #596 full priority cohort derivation, absent EXACT code, and cross-cohort collision rejection');
}

{
 const {auditFullPriorityProfileLabels:review}=require('../scripts/596-public-value-crosswalk-coverage-v1.cjs');
 const year=2024,history={publication_status:'LV0_EXISTING_PUBLIC_SCOPE',years:[2023,2024,2025],rows:[1,2,3].map(n=>({school_id:id(n),percentiles:[0,0,0],statuses:Array(3).fill('EXISTING_PUBLIC_VALUE_PRESERVED')}))};
 const historicalRows=Array.from({length:get(year).total},(_,i)=>[code(i+1),'학교'+(i+1),[0,1,3].includes(i)?null:'지원청'+(i+1)]);
 const directory={source:'public.schools',schema_version:2,count:3,rows:[1,2,3].map(n=>[id(n),'학교'+n,'지역','지원청'+n,'공립'])};
 const input={year,history,historicalRows,directory,profileRows:[[id(1),code(1),'ADDRESS'],[id(2),code(2),'EXACT'],[id(3),code(3),'NATIONAL']]};
 const a=review(input);
 assert.equal(a.labels.historical_missing_office,3);
 assert.equal(a.labels.counts.ADDRESS.unresolved,1);
 assert.equal(a.labels.counts.ADDRESS.office_differs,0);
 assert.equal(a.labels.counts.NATIONAL.labels_match,1);
 assert.equal(a.coverage.public_values,3);assert.equal(a.labels.reviewed_priority_rows,2);
 assert.equal(a.historical_scope_verified,false);assert.equal(a.production_ready,false);
 for(const bad of ['',42,undefined])assert.throws(()=>review({...input,historicalRows:historicalRows.map((x,i)=>i?x:[x[0],x[1],bad])}),/INVALID_PRIORITY_HISTORICAL_ROWS/);
 assert.throws(()=>review({...input,historicalRows:historicalRows.map((x,i)=>i?x:[x[0],null,x[2]])}),/INVALID_PRIORITY_HISTORICAL_ROWS/);
 console.log('PASS #596 historical null office remains unresolved, never substituted from current directory');
}

{
 const {auditFullPriorityProfileLabels:review}=require('../scripts/596-public-value-crosswalk-coverage-v1.cjs');
 const year=2024,history={publication_status:'LV0_EXISTING_PUBLIC_SCOPE',years:[2023,2024,2025],rows:Array.from({length:10},(_,i)=>({school_id:id(i+1),percentiles:[0,0,0],statuses:Array(3).fill(i===9?'NOT_PUBLIC':'EXISTING_PUBLIC_VALUE_PRESERVED')}))};
 const historicalRows=Array.from({length:get(year).total},(_,i)=>[code(i+1),'학교'+(i+1),[0,2,5].includes(i)?null:'지원청'+(i+1)]);
 const directory={source:'public.schools',schema_version:2,count:8,rows:Array.from({length:8},(_,i)=>[id(i+1),[3,4].includes(i)?'다른학교':'학교'+(i+1),'지역',[1,4].includes(i)?'다른지원청':'지원청'+(i+1),'공립'])};
 const profileRows=[[id(1),code(1),'EXACT'],[id(2),code(2),'EXACT'],[id(3),code(3),'ADDRESS'],[id(4),code(4),'EXACT'],[id(5),code(5),'EXACT'],[id(6),null,null],[id(7),code(7),'NATIONAL'],[id(8),code(999999),'EXACT'],[id(9),code(9),'EXACT']];
 const input={year,history,historicalRows,directory,profileRows,missingCandidates:[[id(6),code(6)]]},a=review(input);
 assert.deepEqual(a.all_scope_totals,{labels_match:1,name_differs:1,office_differs:1,both_differ:1,historical_code_missing:1,historical_office_missing:3,current_labels_missing:1});
 assert.equal(a.all_scope_labels.EXACT.historical_office_missing,1);
 assert.equal(a.all_scope_labels.ADDRESS.historical_office_missing,1);
 assert.equal(a.all_scope_labels.NO_CURRENT_PROFILE.historical_office_missing,1);
 assert.equal(a.all_scope_labels.EXACT.office_differs,1);
 assert.equal(a.all_scope_labels.EXACT.historical_code_missing,1);
 assert.equal(a.all_scope_labels.EXACT.current_labels_missing,1);
 assert.equal(a.all_scope_labels.NATIONAL.labels_match,1);
 assert.equal(Object.values(a.all_scope_totals).reduce((x,y)=>x+y,0),a.coverage.public_values);
 assert.deepEqual(review({...input,profileRows:[...profileRows].reverse()}),a);
 assert.throws(()=>{a.all_scope_labels.EXACT.labels_match=10;},TypeError);
 assert.throws(()=>{a.all_scope_totals.labels_match=10;},TypeError);
 for(const k of ['source_authenticated','identity_verified','historical_scope_verified','comparison_enabled','production_ready'])assert.equal(a[k],false);
 assert.equal(Object.hasOwn(a,'rows'),false);assert.equal(Object.hasOwn(a,'mean'),false);
 console.log('PASS #596 full scope labels include EXACT missing office and differences, no imputation or publication');
}
