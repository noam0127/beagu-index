'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {buildReviewedOfficeProjection,projectionText,gitBlob,SOURCE_BLOB,TERM_IDS,OBS_IDS}=require('../scripts/596-office-public-projection-v1.cjs');
const createMetrics=require('../js/public-metric-drilldown-v1.js');
const createOffice=require('../js/public-office-jurisdiction-v1.js');
const read=p=>fs.readFileSync(p,'utf8'),json=p=>JSON.parse(read(p));
const source=read('data/public-office-jurisdiction-pilot-v1.json'),original=JSON.parse(source),candidate=buildReviewedOfficeProjection(source);
assert.equal(gitBlob(source),SOURCE_BLOB);
assert.equal(read('docs/596-office-public-projection-20261212.json'),projectionText(source));
assert.equal(original.terms.length,132);assert.equal(original.observations.length,66);
assert.deepEqual(candidate.terms.map(r=>r.id),TERM_IDS);
assert.deepEqual(candidate.observations.map(r=>r.id),OBS_IDS);
assert.equal(candidate.terms.length,4);assert.equal(candidate.observations.length,24);
assert.equal(candidate.seat_scopes.length,3);
assert.deepEqual(candidate.affiliations,[]);assert.deepEqual(candidate.boundaries,[]);
assert.equal(candidate.scope,'PILOT_PARTIAL');
assert.equal(candidate.checked_through,original.checked_through);
for(const o of candidate.observations)assert.deepEqual(o,original.observations.find(r=>r.id===o.id));
for(const t of candidate.terms){
 const base=original.terms.find(r=>r.id===t.id);
 if(t.id==='gn-office-28'){
  const {confirmation_source,...rest}=t;
  assert.equal(confirmation_source,base.source);
  assert.deepEqual({...rest,source:base.source},base);
 }else assert.deepEqual(t,base);
}
for(const row of original.terms)assert.equal(candidate.terms.some(r=>r.id===row.id),TERM_IDS.includes(row.id));
for(const row of original.observations)assert.equal(candidate.observations.some(r=>r.id===row.id),OBS_IDS.includes(row.id));
assert.throws(()=>buildReviewedOfficeProjection(source+' '),/UNREVIEWED_SOURCE_BLOB/);
assert.throws(()=>buildReviewedOfficeProjection(JSON.stringify({...original,affiliations:[{private_answers:'synthetic'}]})),/UNREVIEWED_SOURCE_BLOB/);
assert.throws(()=>buildReviewedOfficeProjection(JSON.stringify({...original,observations:original.observations.slice(1)})),/UNREVIEWED_SOURCE_BLOB/);
assert.doesNotMatch(JSON.stringify(candidate),/private_answers|raw_responses|access_token|service_role|sb_secret_|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
const m=createMetrics(json('data/public-compare-school-directory-v1.json'),json('data/public-school-basics-2026-v1.json'),json('data/public-lv0-percentiles-v1.2.json'),json('data/public-school-address-groups-v1.json'));
const o=createOffice(candidate,m);
for(const id of ['7832070','7441048','7451057'])for(const year of [2023,2024,2025,2026]){
 for(const record of o.historyForSchool(id,year)){
  assert.ok(TERM_IDS.includes(record.term.id));assert.deepEqual(record.affiliations,[]);
 }
 for(const row of o.observationsForSchool(id,year)){
  assert.ok(OBS_IDS.includes(row.id));assert.equal(row.observed_on.slice(0,4),String(year));
 }
}
assert.ok(o.historyForSchool('7832070',2026).some(x=>x.term.id==='gn-office-28'));
assert.equal(o.historyForSchool('7441048',2026).some(x=>x.term.id==='gn-office-28'),false);
for(const [id,expected] of [['7441048','dj-east-dated-2026-09-08'],['7451057','dj-west-dated-2026-09-08']]){
 assert.deepEqual(o.observationsForSchool(id,2026).filter(x=>x.observed_on==='2026-09-08'&&x.role==='education_office_head').map(x=>x.id),[expected]);
}
assert.equal(o.observationsForSchool('7832070',2026).filter(x=>x.role==='education_office_head').length,0);
const party=o.partyList({party_id:'fixture',role:'province_head',as_of:'2026-12-09',year:2026,metric:'student_count'});
assert.equal(party.total,0);assert.equal(party.mean,null);assert.deepEqual(party.rows,[]);
assert.throws(()=>o.partyList({party_id:'fixture',role:'province_head',as_of:'2026-12-09',year:2026,metric:'private_answers'}));
assert.throws(()=>m.list({metric:'beagu_percentile',year:2024,level:'province'}));
assert.equal(m.value('7832070','student_count',2026),901);
console.log('PASS #596 reviewed-only staged office projection: exact source, no excluded rows or party geography, national/local/year separation');
