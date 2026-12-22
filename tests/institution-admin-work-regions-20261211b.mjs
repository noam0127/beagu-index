// #592: four additional regional policy references; no inferred service outcomes.
import assert from 'node:assert/strict';
import {buildAdminWorkPlan,adminSchoolEntries,adminUpperEntries} from '../scripts/build-institution-reports.mjs';
for(const [region,id] of Object.entries({"강원":"AW11","제주":"AW12","울산":"AW13","세종":"AW14"})){
 const p=buildAdminWorkPlan({id:"A000001",region});
 assert.equal(p.regionalSourceId,id);
 assert.equal(p.actualHoursSaved,null);
 assert.equal(p.actualTransfers,null);
 assert.equal(p.actualCost,null);
 assert.ok(p.metrics.every(m=>m.observedValue===null&&m.observedNumerator===null&&m.observedDenominator===null&&m.sourceRefs.includes(id)));
 assert.ok(adminSchoolEntries(p)[0].sourceRefs.includes(id));
 if(id!=="AW12")assert.match(adminSchoolEntries(p)[0].text,/직접 페이지 열기 실패/);
}
const c={regional:4,nationalOnly:1,overseas:1,regionalBySource:{AW11:1,AW12:1,AW13:1,AW14:1},actualHoursSaved:null,actualTransfers:null,actualCost:null};
assert.ok(adminUpperEntries({schools:6,adminWorkCoverage:c})[0].sourceRefs.includes("AW14"));
assert.throws(()=>adminUpperEntries({schools:6,adminWorkCoverage:{...c,actualHoursSaved:0}}),/ADMIN_WORK_COVERAGE_INVALID/);
assert.throws(()=>adminUpperEntries({schools:5,adminWorkCoverage:c}),/ADMIN_WORK_COVERAGE_INVALID/);
