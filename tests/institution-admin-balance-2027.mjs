import assert from 'node:assert/strict';
import {buildAdminWorkPlan,adminSchoolEntries,adminUpperEntries,auditSharedSupportCapacity} from '../scripts/build-institution-reports.mjs';
for(const region of ['부산','재외한국학교','서울']){
 const p=buildAdminWorkPlan({id:'A000001',region});
 assert.equal(p.metrics.length,6);
 assert.equal(p.metrics.filter(m=>m.measureType==='balancing').length,4);
 for(const m of p.metrics){assert.equal(m.observedValue,null);assert.equal(m.observedNumerator,null);assert.equal(m.observedDenominator,null);assert.ok(m.sourceRefs.includes('AWM1'));}
 assert.equal(p.decisionRule.measuredDecision,null);
 assert.ok(adminSchoolEntries(p).some(e=>e.text.includes('성공으로 단정하지 않고')));
}
const a={schools:1,adminWorkCoverage:{regional:1,nationalOnly:0,overseas:0,regionalBySource:{AW2:1},actualHoursSaved:null,actualTransfers:null,actualCost:null}};
assert.equal(adminUpperEntries(a).length,3);
assert.ok(adminUpperEntries(a)[2].sourceRefs.includes('AWM1'));
assert.throws(()=>adminUpperEntries({...a,adminWorkCoverage:{...a.adminWorkCoverage,actualHoursSaved:0}}),/ADMIN_WORK_COVERAGE_INVALID/);

 // Shared provider totals: synthetic only, not an observed school result.
const pool={providerId:"P1",period:"2027-03",workScope:"all-support-work",unit:"minutes",approval:"public-approved",withdrawn:false,publicationSafe:true,canonicalPoolVerified:true,fullProviderPeriod:true,resourceBasis:"provider-actual-work-minutes",eligibleServiceScopeVerified:true,sourceRef:"SYNTHETIC",sourceVersion:"fixture-v1",usedMinutes:120,availableMinutes:100};
const scope={period:"2027-03",workScope:"all-support-work",expectedProviderIds:["P1","P2"]};
const second={...pool,providerId:"P2",usedMinutes:30,availableMinutes:100};
const audit=(rows,s=scope)=>auditSharedSupportCapacity(rows,s);
assert.deepEqual(audit([pool,pool,second]),{status:"audit-only",reason:null,numerator:150,denominator:200,value:0.75});
assert.deepEqual(audit([pool,second]),audit([second,pool,pool]));
assert.equal(audit([pool],{...scope,expectedProviderIds:["P1"]}).value,1.2);
assert.equal(audit([pool,{...pool,availableMinutes:200},second]).reason,"conflicting-provider-total");
assert.equal(audit([pool]).reason,"incomplete-provider-coverage");
for(const patch of [{period:"2027-04"},{workScope:"hiring"},{withdrawn:true},{approval:"pending"},{sourceVersion:""},{availableMinutes:0},{fullProviderPeriod:false},{publicationSafe:false},{canonicalPoolVerified:false}]){
 const held=audit([pool,{...second,...patch}]);assert.equal(held.status,"withheld");assert.equal(held.value,null);
}
assert.equal(audit([pool,second,{...second,providerId:"P3"}]).status,"withheld");
assert.equal(audit([],null).value,null);
assert.equal(audit([pool,second],{...scope,expectedProviderIds:["P1","P1","P2"]}).status,"withheld");
assert.deepEqual(buildAdminWorkPlan({id:"A000001",region:"부산"}).capacityAudit,audit([],null));

// Seoul historical resource context is not a school observation or nationwide eligibility.
for (const region of ["서울","부산","재외한국학교"]) {
 const plan=buildAdminWorkPlan({id:"SYNTHETIC",region});
 const entries=adminSchoolEntries(plan);
 for(const id of ["AW19","AW20","AW21"]) assert.equal(plan.sourceRefs.includes(id),region==="서울");
 assert.equal(entries[0].text.includes("가용시간이나 배정액"),region==="서울");
 assert.ok(plan.metrics.every(m=>m.observedValue===null));
 assert.equal(plan.capacityAudit.value,null);
}
for(const id of ["AW4","AW2"]){
 const summary={schools:1,adminWorkCoverage:{regional:1,nationalOnly:0,overseas:0,regionalBySource:{[id]:1},actualHoursSaved:null,actualTransfers:null,actualCost:null}};
 const entries=adminUpperEntries(summary);
 assert.equal(entries.length,3);
 assert.equal(entries[1].text.includes("계절별 업무 집중"),id==="AW4");
 for(const ref of ["AW19","AW20","AW21"]) assert.equal(entries[1].sourceRefs.includes(ref),id==="AW4");
}

// AW22–23: regional reference only; never infer provider capacity from organization-wide headcount.
for(const region of ["부산","서울","경기","재외한국학교"]){
 const plan=buildAdminWorkPlan({id:"SYNTHETIC",region});
 const entries=adminSchoolEntries(plan);
 for(const id of ["AW22","AW23"]){assert.equal(plan.sourceRefs.includes(id),region==="부산");assert.equal(entries[0].sourceRefs.includes(id),region==="부산");}
 assert.equal(entries[0].text.includes("전체 정·현원"),region==="부산");
 assert.equal(plan.capacityAudit.value,null);
}
for(const id of ["AW2","AW4","AW3"]){
 const summary={schools:1,adminWorkCoverage:{regional:1,nationalOnly:0,overseas:0,regionalBySource:{[id]:1},actualHoursSaved:null,actualTransfers:null,actualCost:null}};
 const entries=adminUpperEntries(summary);
 for(const ref of ["AW22","AW23"]){assert.equal(entries[0].sourceRefs.includes(ref),id==="AW2");assert.equal(entries[1].sourceRefs.includes(ref),id==="AW2");}
 assert.equal(entries[1].text.includes("다른 지원청에 남부 수치"),id==="AW2");
}
for(const patch of [{resourceBasis:"organization-headcount"},{resourceBasis:"budget-conversion"},{resourceBasis:undefined},{eligibleServiceScopeVerified:false},{eligibleServiceScopeVerified:undefined}]){
 assert.equal(audit([pool,{...second,...patch}]).status,"withheld");assert.equal(audit([pool,{...second,...patch}]).value,null);
}


// AW24–25: historical fiscal stages and cross-role deliberation are contextual, not actual school resources.
for(const region of ["서울","부산","경기","재외한국학교"]){
 const plan=buildAdminWorkPlan({id:"SYNTHETIC",region});
 const entries=adminSchoolEntries(plan);
 for(const ref of ["AW24","AW25"]){
  assert.equal(plan.sourceRefs.includes(ref),region==="서울");
  assert.equal(entries[0].sourceRefs.includes(ref),region==="서울");
 }
 assert.equal(entries[0].text.includes("상설협의체"),region==="서울");
 assert.ok(plan.actualCost===null&&plan.capacityAudit.value===null&&plan.metrics.every(m=>m.observedValue===null));
}
for(const id of ["AW4","AW2","AW3"]){
 const summary={schools:1,adminWorkCoverage:{regional:1,nationalOnly:0,overseas:0,regionalBySource:{[id]:1},actualHoursSaved:null,actualTransfers:null,actualCost:null}};
 const entries=adminUpperEntries(summary);
 for(const ref of ["AW24","AW25"]){
  assert.equal(entries[0].sourceRefs.includes(ref),id==="AW4");
  assert.equal(entries[1].sourceRefs.includes(ref),id==="AW4");
 }
 assert.equal(entries[1].text.includes("원인행위액"),id==="AW4");
}
