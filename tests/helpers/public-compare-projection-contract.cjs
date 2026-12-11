'use strict';
// DEV-0596 HOLD: exact previously reviewed public-only pilot projections.
// Bounded legacy regression contract, NOT release authorization. No wildcard,
// changed snapshot bytes, private responses or inferred nationwide coverage.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const createMetrics=require('../../js/public-metric-drilldown-v1.js');
const createOffice=require('../../js/public-office-jurisdiction-v1.js');
const ADDRESS='data/public-school-address-groups-v1.json';
const OFFICE='data/public-office-jurisdiction-pilot-v1.json';
const pins=Object.freeze({[ADDRESS]:'97e3e87f0b70d29abc48e3f622cfe295ee03f0c9',[OFFICE]:'3a7d35e0777589874cff95fdaaaaab69c7605856'});
function blobHash(s){return createHash('sha1').update('blob '+Buffer.byteLength(s,'utf8')+'\0','utf8').update(s,'utf8').digest('hex');}
function reviewPublicCompareProjections(read,changed){
 const selected=[ADDRESS,OFFICE].filter(p=>changed.includes(p));
 if(!selected.length)return new Set();
 assert.equal(selected.length,2,'both reviewed #596 pilot projections must be present together');
 const data={};
 for(const p of selected){
  const raw=read(p);
  assert.equal(blobHash(raw),pins[p],p+' exact reviewed git blob; new bytes must be reviewed again');
  assert.doesNotMatch(raw,/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|01[016789][ -]\d{3,4}[ -]\d{4}|service[_-]role|access[_-]token|refresh[_-]token|sb_secret_|private[_-]answers?|raw[_-]responses?|private[_-]contact/i,'no direct contact, credentials or protected response fields in reviewed public projections');
  data[p]=JSON.parse(raw);
 }
 const a=data[ADDRESS],o=data[OFFICE],directory=JSON.parse(read('data/public-compare-school-directory-v1.json')),basics=JSON.parse(read('data/public-school-basics-2026-v1.json')),history=JSON.parse(read('data/public-lv0-percentiles-v1.2.json'));
 assert.equal(a.scope,'PILOT_PARTIAL');assert.equal(o.scope,'PILOT_PARTIAL');
 assert.equal(a.groups.length,230);assert.equal(a.coverage.length,16);
 assert.equal(o.terms.length,132);assert.equal(o.observations.length,66);assert.equal(o.seat_scopes.length,48);
 assert.equal(o.affiliations.length,0,'no verified party source in this pilot');
 assert.equal(o.boundaries.length,0,'no verified legal electoral mapping in this pilot');
 const index=createMetrics(directory,basics,history,a),office=createOffice(o,index);
 assert.equal(office.observationsForSchool('7832070',2025).filter(x=>x.id==='nec-2025-12-23-chair').length,1);
 assert.equal(office.observationsForSchool('7832070',2026).filter(x=>x.id==='nec-2025-12-23-chair').length,0);
 for(const year of [2023,2024,2025,2026]){
  const acting=office.observationsForSchool('7832070',year).filter(x=>x.id==='kr-acting-20250404');
  assert.equal(acting.length,year===2025?1:0);
  if(acting.length){assert.equal(acting[0].occupancy,'ACTING');assert.equal(acting[0].observed_on,'2025-04-04');}
 }
 // Exact dated Daejeon evidence must not leak to a different office or year.
 for(const [id,expected] of [["7441048",'dj-east-dated-2026-09-08'],["7451057",'dj-west-dated-2026-09-08']]){
  assert.deepEqual(office.observationsForSchool(id,2026).filter(x=>x.observed_on==='2026-09-08'&&x.role==='education_office_head').map(x=>x.id),[expected]);
  assert.equal(office.observationsForSchool(id,2025).filter(x=>x.id===expected).length,0);
 }
 assert.equal(office.observationsForSchool('7832070',2026).filter(x=>x.id.startsWith('dj-')).length,0);
 const nationwide=index.list({metric:'student_count',year:2026,kind:'admin',level:'province'});
 assert.equal(nationwide.address_mapped,6330);assert.equal(nationwide.address_excluded,39);
 assert.equal(index.school('7832070').district,'강릉시');
 assert.equal(index.value('7832070','student_count',2026),901);
 assert.throws(()=>index.list({metric:'beagu_percentile',year:2025,level:'province'}));
 assert.throws(()=>index.list({metric:'private_answers',year:2026,level:'province'}));
 assert.throws(()=>office.partyList({party_id:'fixture',role:'district_member',as_of:o.checked_through,metric:'private_answers',year:2026}));
 // The old guard still examines all other changed paths, including data, DB,
 // AI, protected survey sources and deployment configuration.
 return new Set(selected);
}
module.exports=reviewPublicCompareProjections;
