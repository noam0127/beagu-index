// #592 official service coverage, separate from actual support.
import assert from 'node:assert/strict';
import {buildOfficialProtectionRoute,officialProtectionSchoolEntries,officialProtectionUpperEntries} from '../scripts/build-institution-reports.mjs';
for(const region of ["부산","대구","경기","강원","인천","충북","경남","제주","서울","전북","경북","광주","재외한국학교","세종","전남"]){
 const p=buildOfficialProtectionRoute({id:"A000001",region});
 assert.equal(p.eligibilityVerified,null);assert.equal(p.actualSupport,null);
 assert.equal(p.status,["부산","대구","경기","강원","인천","충북","경남","제주","서울","전북","경북","광주"].includes(region)?"official-information-linked":region==="재외한국학교"?"overseas-local-review":"not-yet-linked");
 assert.equal(officialProtectionSchoolEntries({officialProtectionRoute:p}).length,2);
}
const c={linkedSchools:1,unlinkedSchools:1,overseasSchools:1,sourceIds:["SP1"],eligibleSchools:null,actualRequests:null,actualSupport:null,actualCost:null};
assert.equal(officialProtectionUpperEntries({schools:3,officialProtectionCoverage:c}).length,2);
assert.throws(()=>officialProtectionUpperEntries({schools:3,officialProtectionCoverage:{...c,actualSupport:0}}),/OFFICIAL_PROTECTION_COVERAGE_INVALID/);
assert.throws(()=>officialProtectionUpperEntries({schools:4,officialProtectionCoverage:c}),/OFFICIAL_PROTECTION_COVERAGE_INVALID/);

// New references must retain an official URL and nonempty date limitations.
const newRefs={"강원":"SP4","인천":"SP5","충북":"SP6","경남":"SP7","제주":"SP8"};
for(const [region,id] of Object.entries(newRefs)){
 const p=buildOfficialProtectionRoute({id:"A000002",region});
 assert.equal(p.reference.id,id);assert.ok(p.reference.url.startsWith("https://"));assert.ok(p.reference.version.includes("2026-12-10"));assert.deepEqual(p.sourceRefs,[id,"E"]);assert.equal(p.actualCost,null);
}

const dec11Refs={"서울":"SP9","전북":"SP10","경북":"SP11","광주":"SP12"};
for(const [region,id] of Object.entries(dec11Refs)){
 const p=buildOfficialProtectionRoute({id:"A000003",region});assert.equal(p.reference.id,id);assert.ok(p.reference.version.includes("2026-12-11"));assert.deepEqual(p.sourceRefs,[id,"E"]);assert.equal(p.actualSupport,null);assert.equal(p.eligibilityVerified,null);
}
assert.equal(buildOfficialProtectionRoute({id:"A000004",region:"전남"}).reference,null);
assert.equal(buildOfficialProtectionRoute({id:"A000005",region:"세종"}).reference,null);
