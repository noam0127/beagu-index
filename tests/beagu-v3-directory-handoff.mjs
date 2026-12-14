import assert from 'node:assert/strict';
import {assertDirectoryFreshness,DirectoryFreshnessError,lookupHandoff,regionStoryHandoff} from '../preview/beagu-v3/directory-handoff.mjs';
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
const regions={...fresh,rows:[
 {id:'A000001',region:'부산',district:'부산광역시동래교육지원청'},
 {id:'A000002',region:'서울',district:'서울특별시동부교육지원청'},
 {id:'A000003',region:'대구',district:'대구광역시동부교육지원청'},
 {id:'A000004',region:'재외한국학교',district:'일본'}
]};
const story=(query,snapshot=regions)=>regionStoryHandoff({kind:'lookup',field:'region',query},snapshot);
for(const q of ['부산','부산광역시','부산 동래','동래교육지원청'])check(()=>assert.equal(story(q).href,'../../survey.html?region='+encodeURIComponent('부산')+'#tc-region-stories'));
check(()=>assert.match(story('부산 동래').note,/시·도 단위/));
for(const q of ['동부','동부교육지원청','부산 동래구','서울 동래','부산?token=abc','재외한국학교','없는지역','',null])check(()=>assert.equal(story(q),null));
check(()=>assert.equal(story('부산',{...regions,generatedAt:'2020-01-01'}),null));
check(()=>assert.equal(story('부산',{...regions,generatedAt:'invalid'}),null));
check(()=>assert.equal(regionStoryHandoff({kind:'lookup',field:'school',query:'부산'},regions),null));
console.log('PASS '+count+' directory freshness and explicit handoff cases');
