const assert=require('node:assert/strict');
const {resolve}=require('../js/beagu-school-survey-prefill-v1.js');
const directory=require('../data/public-compare-school-directory-v1.json');
const config=require('../data/school-survey-prefill-2026-v1.json');
const now=Date.parse('2026-12-15T12:00:00+09:00');
let n=0;
for(const [id,name,region,office] of directory.rows){
 const result=resolve(id,directory,config,now);
 assert.ok(result,id+' '+region+' '+office);const u=new URL(result.url),b=config.regions[region];
 assert.equal(u.origin,'https://docs.google.com');assert.equal(u.searchParams.get('entry.'+config.regionEntry),b.label);
 assert.equal(u.searchParams.get('entry.'+b.entry),b.offices[office]);
 assert.equal(u.searchParams.get('entry.'+config.schoolEntry),name);assert.equal([...u.searchParams].length,4);
 assert.equal(u.searchParams.get('entry.2096012680'),null);assert.equal(u.searchParams.get('ref'),null);
 n++;
}
const id=directory.rows[0][0];
for(const bad of [null,'ABC1234&ref=x','ZZZZZZZ'])assert.equal(resolve(bad,directory,config,now),null);
assert.equal(resolve(id,directory,config,Date.parse('2027-02-16T00:00:00+09:00')),null);
assert.equal(resolve(id,{rows:[directory.rows[0],directory.rows[0]]},config,now),null);
assert.equal(resolve(id,directory,{...config,formUrl:'https://example.com/form'},now),null);
console.log('PASS '+n+' unique public school IDs, exact region and district option, encoded school name, no referral, closure and fail-closed');
