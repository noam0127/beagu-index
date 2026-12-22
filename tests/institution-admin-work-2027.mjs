import assert from "node:assert/strict";
import {buildAdminWorkPlan,adminSchoolEntries,adminUpperEntries} from "../scripts/build-institution-reports.mjs";
for(const [region,status,ref] of [["부산","regional-policy-reference","AW2"],["경기","regional-policy-reference","AW3"],["서울","national-policy-reference",null],["재외한국학교","local-review",null]]){
 const p=buildAdminWorkPlan({id:"A000001",region});assert.equal(p.status,status);assert.equal(p.regionalSourceId,ref);assert.equal(p.actualHoursSaved,null);assert.equal(p.metrics.length,3);assert.equal(adminSchoolEntries(p).length,5);assert(p.metrics.every(m=>m.observedValue===null&&m.observedNumerator===null&&m.observedDenominator===null));
}
const c={regional:1,nationalOnly:1,overseas:1,regionalBySource:{AW2:1},actualHoursSaved:null,actualTransfers:null,actualCost:null};
assert.equal(adminUpperEntries({schools:3,adminWorkCoverage:c}).length,2);
assert.throws(()=>adminUpperEntries({schools:3,adminWorkCoverage:{...c,actualHoursSaved:0}}),/ADMIN_WORK_COVERAGE_INVALID/);
assert.throws(()=>adminUpperEntries({schools:4,adminWorkCoverage:c}),/ADMIN_WORK_COVERAGE_INVALID/);
