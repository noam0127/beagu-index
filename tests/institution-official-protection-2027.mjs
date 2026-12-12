// #592 official service coverage, separate from actual support.
import assert from 'node:assert/strict';
import {buildOfficialProtectionRoute,officialProtectionSchoolEntries,officialProtectionUpperEntries} from '../scripts/build-institution-reports.mjs';
for(const region of ["부산","대구","경기","강원","인천","충북","경남","제주","서울","전북","경북","광주","대전","충남","재외한국학교","세종","전남","울산"]){
 const p=buildOfficialProtectionRoute({id:"A000001",region});
 assert.equal(p.eligibilityVerified,null);assert.equal(p.actualSupport,null);
 assert.equal(p.status,["부산","대구","경기","강원","인천","충북","경남","제주","서울","전북","경북","광주","대전","충남","전남","울산","세종"].includes(region)?"official-information-linked":region==="재외한국학교"?"overseas-local-review":"not-yet-linked");
 assert.equal(officialProtectionSchoolEntries({officialProtectionRoute:p}).length,2);
}
const c={linkedSchools:1,unlinkedSchools:1,overseasSchools:1,sourceIds:["SP1"],schoolsBySource:{SP1:1},eligibleSchools:null,actualRequests:null,actualSupport:null,actualCost:null};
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

assert.equal(buildOfficialProtectionRoute({id:"A000005",region:"세종"}).reference.referenceKind,"historical-service-reference");

for(const [region,id,kind] of [["대전","SP13","regulatory-reference"],["충남","SP14","regulatory-reference"],["전남","SP15","historical-service-reference"]]){const p=buildOfficialProtectionRoute({id:"A000006",region});assert.equal(p.reference.id,id);assert.equal(officialProtectionSchoolEntries({officialProtectionRoute:p})[0].kind,kind);assert.equal(p.eligibilityVerified,null);assert.equal(p.actualSupport,null);assert.ok(p.reference.eligibility.includes("확인"));}
assert.equal(buildOfficialProtectionRoute({id:"A000007",region:"울산"}).reference.referenceKind,"policy-plan-reference");

assert.throws(()=>officialProtectionUpperEntries({schools:3,officialProtectionCoverage:{...c,schoolsBySource:{SP1:2}}}),/OFFICIAL_PROTECTION_SOURCE_COUNTS_INVALID/);
assert.throws(()=>officialProtectionUpperEntries({schools:3,officialProtectionCoverage:{...c,schoolsBySource:{SP17:1}}}),/OFFICIAL_PROTECTION_SOURCE_COUNTS_INVALID/);
