/* v2.00.01 feed / search contract: node tests/v20001-feed-court.cjs */
const assert=require('node:assert/strict'),fs=require('node:fs');
const {policy}=require('../js/unified-discovery-v1.js');
for(const mode of ['all','school','region']){
 const blank=policy(mode,'',true);
 assert.equal(blank.schoolFeed,false);assert.equal(blank.region,false);assert.equal(blank.schoolSearch,false);
}
assert.equal(policy('all','',false).schoolFeed,true);
assert.equal(policy('all','',false).region,true);
assert.equal(policy('all','강원',true).schoolSearch,false);
assert.equal(policy('all','강원',true).region,true);
assert.equal(policy('school','강원',true).schoolSearch,true);
assert.equal(policy('school','강원',true).region,false);
assert.equal(policy('all','유천초',true).schoolFeed,false);
assert.equal(policy('all','유천초',true).schoolSearch,true);
const html=fs.readFileSync('index.html','utf8');
assert.match(html,/class="beagu-feed-search-entry" href="index\.html\?view=search&amp;focus=1"/);
assert.match(html,/id="homeSchoolProtected"/);
console.log('v2.00.01 feed/search policy contract passed');

const nav=fs.readFileSync('js/beagu-communication-court-v11406.js','utf8');
const labels=['탐색','홈','검색','비교','참여통계','함께하기','명예의 전당','학교MBTI','플레이','챌린지'];
const group=nav.slice(nav.indexOf('var mobileGroups='),nav.indexOf('function activeRoute()'));
let last=-1;for(const label of labels){let i=group.indexOf("'"+label+"'");assert.ok(i>last,label);last=i;}
assert.match(nav,/drawer\.showModal\(\)/);assert.match(nav,/window\.self!==window\.top/);assert.match(nav,/beagu-mobile-court-open/);
const css=fs.readFileSync('styles/beagu-mobile-court-v20001.css','utf8');assert.match(css,/translate3d\(var\(--beagu-mobile-drawer-width\),0,0\)/);assert.match(css,/prefers-reduced-motion:reduce/);
for(const p of ['index.html','statistics.html','survey.html','honor-hall.html','school-mbti.html','games.html','challenge.html']){const h=fs.readFileSync(p,'utf8');assert.match(h,/beagu-communication-court-v11406\.js\?v=20001-mobile-court/);assert.match(h,/beagu-mobile-court-v20001\.css/);}
console.log('v2.00.01 mobile drawer static contract passed');

assert.equal(policy('all','   ',true).region,false);assert.equal(policy('region','강원',true).schoolSearch,false);assert.equal(policy('region','강원',true).region,true);
assert.equal(policy('region','',false).region,true);assert.equal(policy('region','',false).schoolFeed,false);
