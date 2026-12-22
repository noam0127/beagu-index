import assert from 'node:assert/strict';
import {buildAdminWorkPlan,adminUpperEntries} from '../scripts/build-institution-reports.mjs';
for (const [region,id] of Object.entries({"서울":"AW4","경남":"AW5","충북":"AW6"})) {
 const p=buildAdminWorkPlan({id:"test-school",region});
 assert.equal(p.regionalSourceId,id);
 assert.equal(p.status,"regional-policy-reference");
 assert.equal(p.actualHoursSaved,null);
 assert.ok(p.metrics.every(m=>m.sourceRefs.includes(id)&&m.observedValue===null));
}
const c={regional:3,nationalOnly:1,overseas:1,regionalBySource:{AW4:1,AW5:1,AW6:1},actualHoursSaved:null,actualTransfers:null,actualCost:null};
assert.equal(adminUpperEntries({schools:5,adminWorkCoverage:c}).length,2);
assert.throws(()=>adminUpperEntries({schools:5,adminWorkCoverage:{...c,regionalBySource:{AW99:3}}}),/ADMIN_WORK_COVERAGE_INVALID/);
