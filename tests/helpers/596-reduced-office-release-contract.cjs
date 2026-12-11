'use strict';
// DEV-0596: proposed reduced-only central release guard. Does not approve a
// release or exempt address/basic data, other paths, or the full working ledger.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const createMetrics=require('../../js/public-metric-drilldown-v1.js');
const createOffice=require('../../js/public-office-jurisdiction-v1.js');
const OFFICE='data/public-office-jurisdiction-pilot-v1.json';
const ADDRESS='data/public-school-address-groups-v1.json';
const OFFICE_PIN='6921f0c1c7ef613585270e9b9f561373ebcce3e1';
const ADDRESS_PIN='97e3e87f0b70d29abc48e3f622cfe295ee03f0c9';
const hash=s=>createHash('sha1').update('blob '+Buffer.byteLength(s,'utf8')+'\0','utf8').update(s,'utf8').digest('hex');
function reviewReducedOffice(read,changed){
 if(!changed.includes(OFFICE))return new Set();
 const raw=read(OFFICE),address=read(ADDRESS);
 assert.equal(hash(raw),OFFICE_PIN,'exact reduced office blob required');
 assert.equal(hash(address),ADDRESS_PIN,'existing verified address dependency changed; review again');
 const o=JSON.parse(raw),a=JSON.parse(address);
 assert.equal(o.scope,'PILOT_PARTIAL');
 assert.equal(o.terms.length,4);assert.equal(o.observations.length,24);assert.equal(o.seat_scopes.length,3);
 assert.deepEqual(o.affiliations,[]);assert.deepEqual(o.boundaries,[]);
 assert.doesNotMatch(raw,/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|service[_-]role|access[_-]token|refresh[_-]token|sb_secret_|private[_-]answers?|raw[_-]responses?|private[_-]contact/i);
 const json=p=>JSON.parse(read(p));
 const m=createMetrics(json('data/public-compare-school-directory-v1.json'),json('data/public-school-basics-2026-v1.json'),json('data/public-lv0-percentiles-v1.2.json'),a);
 const index=createOffice(o,m);
 assert.equal(m.value('7832070','student_count',2026),901);
 assert.equal(m.school('7832070').district,'강릉시');
 assert.ok(index.historyForSchool('7832070',2026).some(x=>x.term.id==='gn-office-28'));
 assert.ok(!index.historyForSchool('7441048',2026).some(x=>x.term.id==='gn-office-28'));
 assert.equal(index.historyForSchool('7832070',2025).filter(x=>x.term.id==='gn-office-28').length,0);
 for(const [id,expected] of [['7441048','dj-east-dated-2026-09-08'],['7451057','dj-west-dated-2026-09-08']]){
  assert.deepEqual(index.observationsForSchool(id,2026).filter(x=>x.observed_on==='2026-09-08'&&x.role==='education_office_head').map(x=>x.id),[expected]);
  assert.ok(!index.observationsForSchool(id,2025).some(x=>x.id===expected));
 }
 assert.ok(!index.observationsForSchool('7832070',2026).some(x=>x.id.startsWith('dj-')));
 for(const role of Object.keys(index.roles)){
  const r=index.partyList({party_id:'fixture',role,as_of:o.checked_through,year:2026,metric:'student_count'});
  assert.equal(r.total,0);assert.equal(r.mean,null);assert.deepEqual(r.rows,[]);assert.equal(r.coverage_complete,false);
 }
 assert.throws(()=>m.list({metric:'beagu_percentile',year:2024,level:'province'}));
 assert.throws(()=>m.list({metric:'private_answers',year:2026,level:'province'}));
 // Only this exact runtime path is eligible for the separate existing guard.
 // ADDRESS and every unrelated changed path remain subject to normal checks.
 return new Set([OFFICE]);
}
module.exports={reviewReducedOffice,OFFICE,ADDRESS,OFFICE_PIN,ADDRESS_PIN};
