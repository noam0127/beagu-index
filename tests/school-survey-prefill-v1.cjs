const assert=require('node:assert/strict');
const {resolve}=require('../js/beagu-school-survey-prefill-v1.js');
const directory=require('../data/public-compare-school-directory-v1.json');
// This static asset contains only the official form's option labels and entry IDs.
// Compare with the verified PR #843 mapping before validating all school URLs.
const mapping=require.resolve('../assets/school-survey-prefill-2026-v1.json');
const bytes=require('node:fs').readFileSync(mapping);
assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),
 '8e1bb440123e571d4a16d9659316abb9924c1214bb8dc570897e7ed8a63fa36f');
const config=JSON.parse(bytes);
const now=Date.parse('2026-12-15T12:00:00+09:00');
const targets=new Set();
let n=0;
for(const [id,name,region,office] of directory.rows){
 const result=resolve(id,directory,config,now);
 assert.ok(result,id+' '+region+' '+office);const u=new URL(result.url),b=config.regions[region];
 assert.equal(u.origin,'https://docs.google.com');assert.equal(u.searchParams.get('entry.'+config.regionEntry),b.label);
 assert.equal(u.searchParams.get('entry.'+b.entry),b.offices[office]);
 assert.equal(u.searchParams.get('entry.'+config.schoolEntry),name);assert.equal([...u.searchParams].length,4);
 assert.equal(u.searchParams.get('entry.2096012680'),null);assert.equal(u.searchParams.get('ref'),null);
 targets.add(result.url);n++;
}
assert.equal(targets.size,n,'same-name schools must yield distinct official form values');
const qr=require('../js/beagu-school-survey-qr-v13508.js');
assert.equal(qr.schoolURL('7832070',true),'https://baeguindex.com/participate.html?school=7832070&qr');
// v2.02.28l QR v4-L matrix hash; decoded independently with OpenCV QRCodeDetector for school / &qr URLs.
assert.equal(require('node:crypto').createHash('sha256').update(qr.matrix('7832070',true).flat().join('')).digest('hex'),
 '12f7e0837524632ace8cad94df9f26e5f4ba941badc955c27b01b0032e661264');
const id=directory.rows[0][0];
for(const bad of [null,'ABC1234&ref=x','ZZZZZZZ'])assert.equal(resolve(bad,directory,config,now),null);
assert.equal(resolve(id,directory,config,Date.parse('2027-02-16T00:00:00+09:00')),null);
assert.equal(resolve(id,{rows:[directory.rows[0],directory.rows[0]]},config,now),null);
assert.equal(resolve(id,directory,{...config,formUrl:'https://example.com/form'},now),null);
console.log('PASS '+n+' unique public school IDs, exact region and district option, encoded school name, no referral, closure and fail-closed');
