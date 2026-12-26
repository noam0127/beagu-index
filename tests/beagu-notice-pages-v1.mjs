import assert from 'node:assert/strict';import{readFileSync}from'node:fs';const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
import releaseContract from './helpers/release-contract.cjs';
import assertRegionFeedPage from './helpers/region-feed-contract.cjs';
const personalSchoolFeed=releaseContract.hasFeature('personalSchoolFeed',JSON.parse(read('release-info.json')).version);
const polished=releaseContract.hasFeature('minimalHomeAndPrivateEditorialUi',JSON.parse(read('release-info.json')).version);
for(const page of ['index.html','search.html','search-lv1.html','statistics.html','games.html','challenge.html']){const html=read(page);if(assertRegionFeedPage(html,page))continue;if(personalSchoolFeed&&page==='index.html'){/* v2.02.26 — 기본대화 첫 화면(환영) 최하단에도 공지사항(#107·백로그 38) */assert.match(html,/class="beagu-home-notice"/);assert.match(html,/id="beaguHomeNoticeBody"/);assert.match(html,/id="beaguTierNotice"/);assert.match(html,/beagu-home-notice-public-v1\.js\?v=[A-Za-z0-9-]+/);assert.ok(html.indexOf('class="beagu-home-notice"')>html.indexOf('id="welcome"'),'index notice inside welcome');assert.ok(html.indexOf('class="beagu-home-notice"')<html.indexOf('id="messages"'),'index notice before messages');assert.equal((html.match(/id="beaguHomeNoticeBody"/g)||[]).length,1);continue;}if(polished&&page==='index.html'&&!releaseContract.hasFeature('homeNoticeRestored',JSON.parse(read('release-info.json')).version)){assert.doesNotMatch(html,/class="beagu-home-notice"/);continue;}assert.match(html,/class="beagu-home-notice"/);assert.match(html,/id="beaguHomeNoticeBody"/);assert.match(html,/id="beaguTierNotice"/);assert.match(html,/beagu-home-notice-public-v1\.js\?v=[A-Za-z0-9-]+/);if(page==='index.html'&&releaseContract.hasFeature('homeNoticeRestored',JSON.parse(read('release-info.json')).version)){assert.ok(html.indexOf('class="beagu-home-notice"')>html.indexOf('id="beaguInterest"'));assert.match(html,/<\/section>\s*<\/main>/);assert.equal((html.match(/id="beaguHomeNoticeBody"/g)||[]).length,1);}if(page!=='index.html')assert.ok(html.indexOf('class="beagu-home-notice"')>html.indexOf('<main'));}
// v2.02.26 — 둘러보기(home.html)를 제외한 모든 메뉴 첫 화면 최하단 공지사항(#107·백로그 38)
for(const page of ['honor-hall.html','school-mbti.html','recent-schools.html']){
 const html=read(page);
 assert.match(html,/class="beagu-home-notice"/,page+' notice');
 assert.match(html,/id="beaguHomeNoticeBody"/,page+' common notice node');
 assert.match(html,/id="beaguTierNotice"/,page+' tier notice node');
 assert.match(html,/beagu-home-notice-public-v1\.js\?v=[A-Za-z0-9-]+/,page+' notice script');
 assert.ok(html.indexOf('class="beagu-home-notice"')>html.indexOf('<main'),page+' notice inside main');
 assert.ok(html.indexOf('class="beagu-home-notice"')<html.indexOf('</main>'),page+' notice before </main>');
 assert.equal((html.match(/id="beaguHomeNoticeBody"/g)||[]).length,1,page+' single notice');
}
assert.match(read('school-mbti.html'),/js\/supabase-config\.js/,'school-mbti loads notice config');
assert.doesNotMatch(read('home.html'),/class="beagu-home-notice"|id="beaguHomeNoticeBody"/,'둘러보기(home.html)는 공지사항 푸터를 두지 않는다');
for(const page of ['search.html','search-lv1.html','statistics.html'])assert.match(read(page),/styles\/beagu-global-notice-v1\.css/);
assert.match(read('supabase/notice-audience-v1.sql'),/2026 조사데이터 업로드 시작\./);console.log('PASS: shared dynamic notices and existing initial announcement');
