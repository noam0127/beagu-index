import assert from 'node:assert/strict';
import {buildAdminWorkPlan,adminSchoolEntries,adminUpperEntries} from '../scripts/build-institution-reports.mjs';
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
