import assert from 'node:assert/strict';
import {buildAdminWorkPlan,adminSchoolEntries,adminUpperEntries} from '../scripts/build-institution-reports.mjs';
const regions={"대구":"AW7","인천":"AW8","전북":"AW9","경북":"AW10"};
for(const [region,id] of Object.entries(regions)){
 const p=buildAdminWorkPlan({id:'TEST',region});assert.equal(p.regionalSourceId,id);assert.equal(p.status,'regional-policy-reference');assert.equal(p.actualHoursSaved,null);assert.ok(p.metrics.every(m=>m.observedValue===null&&m.sourceRefs.includes(id)));assert.ok(adminSchoolEntries(p)[0].sourceRefs.includes(id));
}
const c={regional:4,nationalOnly:1,overseas:1,regionalBySource:Object.fromEntries(Object.values(regions).map(id=>[id,1])),actualHoursSaved:null,actualTransfers:null,actualCost:null};
assert.ok(adminUpperEntries({schools:6,adminWorkCoverage:c})[0].sourceRefs.includes('AW10'));assert.throws(()=>adminUpperEntries({schools:6,adminWorkCoverage:{...c,actualHoursSaved:0}}),/ADMIN_WORK_COVERAGE_INVALID/);
