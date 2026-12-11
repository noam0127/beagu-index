// Run: node tests/759-school-alumni-v1.cjs (Node URL, no network).
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),root=path.join(__dirname,".."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const a=require("../js/school-alumni-v1.js"),data=JSON.parse(read("data/public-school-alumni-v1.json")),fixture=data.records.find(r=>r.person_id==="gunsan-council-06003");
assert.ok(fixture);
const initial={schema_version:1,records:[{...fixture,incumbency_checked_at:"2026-12-12",term_end_exclusive:null,term_start:"2026-07-01"}]},date="2026-12-12",p=a.project(initial,date);
assert.equal(p.length,1);
assert.equal(a.bySchool(p,"8342113").length,1);
assert.equal(a.bySchool(p,"7031136").length,0);
assert.equal(a.byPerson(p,"gunsan-council-06003").school_id,"8342113");
assert.equal(a.personHref(p[0].person_id),"politician-profile.html?person_id=gunsan-council-06003");
assert.equal(a.schoolHref(p[0].school_id),"school-report.html?school_id=8342113");
for(const patch of [{school_status:"closed"},{relationship:"attended"},{verification:"PENDING"},{incumbency:"FORMER"},{term_end_exclusive:"2026-12-12"},{incumbency_checked_at:"2026-12-13"},{graduation_source:"javascript:alert(1)"},{graduation_source:"https://user:pass@example.org/"},{school_id:"x"},{school_directory_ref:"x"},{term_start:"2026-12-13"},{incumbency_checked_at:"2026-02-31"},{person_id:"../a"}])assert.equal(a.project({...initial,records:[{...initial.records[0],...patch}]},date).length,0);
assert.equal(a.project(initial,"2026-12-15").length,0);
assert.equal(a.project(initial,"2026-12-14").length,1);
assert.equal(a.project({...initial,records:[initial.records[0],initial.records[0]]},date).length,0);
assert.equal(a.personHref("../x"),null);
assert.equal(a.schoolHref("8342113&token=x"),null);
assert.equal(a.project({schema_version:2,records:initial.records},date).length,0);
assert.equal(a.project({...initial,records:[{...initial.records[0],privateToken:"x"}]},date)[0].privateToken,undefined);
assert.ok(read("school-report.html").includes('id="reportSchoolAlumni"'));
assert.ok(read("school-report.html").includes("renderSchool($('reportSchoolAlumni'),school,state.demo)"));
for(const page of ["search.html","search-lv1.html"])assert.ok(!read(page).includes("school-alumni-v1.js"));
assert.ok(read("politician-profile.html").includes('id="politicianProfile"'));
assert.ok(read("js/politician-profile-v1.js").includes('get("person_id")'));
assert.equal(a.todayKst(Date.parse("2026-12-11T15:00:00Z")),"2026-12-12");
console.log("DEV-0759 pure projection and detail-only static integration PASS");

// Current draft records must resolve both directions, even when multiple distinct people share a school.
const all=a.project(data,date);assert.equal(all.length,data.records.length);
for(const r of all){assert.equal(a.byPerson(all,r.person_id).school_id,r.school_id);assert.ok(a.bySchool(all,r.school_id).some(x=>x.person_id===r.person_id));assert.ok(a.personHref(r.person_id));assert.ok(a.schoolHref(r.school_id));}
const other={...fixture,person_id:"test-distinct-person",name:"테스트"};assert.equal(a.bySchool(a.project({...initial,records:[fixture,other]},date),fixture.school_id).length,2);
assert.ok(read("js/school-alumni-v1.js").includes("if(!current())return;"));
