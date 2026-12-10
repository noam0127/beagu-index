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
