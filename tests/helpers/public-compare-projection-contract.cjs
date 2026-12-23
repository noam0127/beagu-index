'use strict';
// DEV-0596 HOLD: exact previously reviewed public-only pilot projections.
// Bounded legacy regression contract, NOT release authorization. No wildcard,
// changed snapshot bytes, private responses or inferred nationwide coverage.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const createMetrics=require('../../js/public-metric-drilldown-v1.js');
const ADDRESS='data/public-school-address-groups-v1.json';
const DIRECTORY='data/public-compare-school-directory-v1.json';
const pins=Object.freeze({[ADDRESS]:'3682dcaf1e74a85737b58bae07df969aad919e3c',[DIRECTORY]:'8dd7b1ee6e638dd1bdf6865c5a43a97e2baadd04'});
function blobHash(s){return createHash('sha1').update('blob '+Buffer.byteLength(s,'utf8')+'\0','utf8').update(s,'utf8').digest('hex');}
function reviewPublicCompareProjections(read,changed){
 assert.ok(!changed.includes('data/public-office-jurisdiction-pilot-v1.json'),'unreviewed public office ledger excluded');
 const selected=[ADDRESS,DIRECTORY].filter(p=>changed.includes(p));
 if(!selected.length)return new Set();
 const data={};
 for(const p of selected){
  const raw=read(p);
  assert.equal(blobHash(raw),pins[p],p+' exact reviewed git blob; new bytes must be reviewed again');
  assert.doesNotMatch(raw,/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|01[016789][ -]\d{3,4}[ -]\d{4}|service[_-]role|access[_-]token|refresh[_-]token|sb_secret_|private[_-]answers?|raw[_-]responses?|private[_-]contact/i,'no direct contact, credentials or protected response fields in reviewed public projections');
  data[p]=JSON.parse(raw);
 }
 const a=data[ADDRESS]||JSON.parse(read(ADDRESS)),directory=data[DIRECTORY]||JSON.parse(read(DIRECTORY)),basics=JSON.parse(read('data/public-school-basics-2026-v1.json')),history=JSON.parse(read('data/public-lv0-percentiles-v1.2.json'));
 assert.equal(a.scope,'PILOT_PARTIAL');
 assert.equal(a.groups.length,230);assert.equal(a.coverage.length,16);
 const index=createMetrics(directory,basics,history,a);
 const nationwide=index.list({metric:'student_count',year:2026,kind:'admin',level:'province'});
 assert.equal(nationwide.address_mapped,6330);assert.equal(nationwide.address_excluded,39);
 assert.equal(index.school('7832070').district,'강릉시');
 assert.equal(index.value('7832070','student_count',2026),901);
 assert.throws(()=>index.list({metric:'beagu_percentile',year:2025,level:'province'}));
 assert.throws(()=>index.list({metric:'private_answers',year:2026,level:'province'}));
 // The old guard still examines all other changed paths, including data, DB,
 // AI, protected survey sources and deployment configuration.
 return new Set(selected);
}
module.exports=reviewPublicCompareProjections;
