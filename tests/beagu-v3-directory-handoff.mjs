import assert from 'node:assert/strict';
import {assertDirectoryFreshness,DirectoryFreshnessError,lookupHandoff} from '../preview/beagu-v3/directory-handoff.mjs';
const now=Date.parse('2026-12-11T00:41:44Z');
let count=0;
function check(test){test();count++;}
check(()=>assert.equal(assertDirectoryFreshness('2026-12-08T00:00:00Z',now),Date.parse('2026-12-08T00:00:00Z')));
check(()=>assert.equal(assertDirectoryFreshness(new Date(now-7*86400000).toISOString(),now),now-7*86400000));
check(()=>assert.throws(()=>assertDirectoryFreshness(new Date(now-7*86400000-1).toISOString(),now),e=>e instanceof DirectoryFreshnessError&&e.code==='stale'));
check(()=>assert.throws(()=>assertDirectoryFreshness('2026-11-22T23:46:31.240Z',now),e=>e.code==='stale'&&e.generatedAt==='2026-11-22T23:46:31.240Z'));
for(const value of [null,123,'invalid','2099-01-01'])check(()=>assert.throws(()=>assertDirectoryFreshness(value,now),e=>e.code==='invalid_date'&&e.generatedAt===null));
const fresh={generatedAt:new Date().toISOString(),rows:[
 {id:'A000001',name:'명주초등학교',region:'강원'},
 {id:'A000002',name:'유천초등학교',region:'강원'},
 {id:'A000003',name:'유천초등학교',region:'경북'}
]};
const school=(query,snapshot)=>lookupHandoff({kind:'lookup',field:'school',query},snapshot);
check(()=>assert.equal(school('명주초',fresh).href,'../../index.html?q='+encodeURIComponent('명주초등학교')));
check(()=>assert.equal(school('  명주초등학교  ',fresh).href,'../../index.html?q='+encodeURIComponent('명주초등학교')));
for(const value of ['유천초','강원 명주초','명주','존재하지않는초','https://evil.test/초','홍길동@example.com초','명주초&level=2','명주초?token=abc','가'.repeat(81)+'초',null,'123초/','<script>초'])check(()=>assert.equal(school(value,fresh).href,'../../index.html'));
check(()=>assert.equal(school('명주초').href,'../../index.html'));
check(()=>assert.equal(school('명주초',{...fresh,generatedAt:'2020-01-01'}).href,'../../index.html'));
check(()=>assert.equal(school('명주초',{...fresh,generatedAt:'invalid'}).href,'../../index.html'));
check(()=>assert.equal(school('명주초',{...fresh,rows:[{name:'명주초?token=secret'}]}).href,'../../index.html'));
check(()=>assert.equal(lookupHandoff({kind:'lookup',field:'region',query:'부산 동래'}).href,'../../search.html'));
check(()=>assert.equal(lookupHandoff({kind:'compareSchools',names:['유천초','명주초'],year:2026}).href,'../../statistics.html'));
check(()=>assert.equal(lookupHandoff(null).href,'../../index.html'));
console.log('PASS '+count+' directory freshness and explicit handoff cases');
