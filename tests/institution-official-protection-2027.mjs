// #592 official service coverage, separate from actual support.
import assert from 'node:assert/strict';
import {buildOfficialProtectionRoute,officialProtectionSchoolEntries,officialProtectionUpperEntries} from '../scripts/build-institution-reports.mjs';
for(const region of ["부산","대구","경기","재외한국학교","서울"]){
 const p=buildOfficialProtectionRoute({id:"A000001",region});
 assert.equal(p.eligibilityVerified,null);assert.equal(p.actualSupport,null);
 assert.equal(p.status,["부산","대구","경기"].includes(region)?"official-information-linked":region==="재외한국학교"?"overseas-local-review":"not-yet-linked");
 assert.equal(officialProtectionSchoolEntries({officialProtectionRoute:p}).length,2);
}
const c={linkedSchools:1,unlinkedSchools:1,overseasSchools:1,sourceIds:["SP1"],eligibleSchools:null,actualRequests:null,actualSupport:null,actualCost:null};
assert.equal(officialProtectionUpperEntries({schools:3,officialProtectionCoverage:c}).length,2);
assert.throws(()=>officialProtectionUpperEntries({schools:3,officialProtectionCoverage:{...c,actualSupport:0}}),/OFFICIAL_PROTECTION_COVERAGE_INVALID/);
assert.throws(()=>officialProtectionUpperEntries({schools:4,officialProtectionCoverage:c}),/OFFICIAL_PROTECTION_COVERAGE_INVALID/);
