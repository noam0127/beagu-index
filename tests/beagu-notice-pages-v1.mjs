import assert from 'node:assert/strict';import{readFileSync}from'node:fs';const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
import releaseContract from './helpers/release-contract.cjs';
const polished=releaseContract.hasFeature('minimalHomeAndPrivateEditorialUi',JSON.parse(read('release-info.json')).version);
for(const page of ['index.html','search.html','search-lv1.html','statistics.html','games.html','challenge.html']){const html=read(page);if(polished&&page==='index.html'){assert.doesNotMatch(html,/class="beagu-home-notice"/);continue;}assert.match(html,/class="beagu-home-notice"/);assert.match(html,/id="beaguHomeNoticeBody"/);assert.match(html,/id="beaguTierNotice"/);assert.match(html,/beagu-home-notice-public-v1\.js\?v=[A-Za-z0-9-]+/);if(page!=='index.html')assert.ok(html.indexOf('class="beagu-home-notice"')>html.indexOf('<main'));}
for(const page of ['search.html','search-lv1.html','statistics.html'])assert.match(read(page),/styles\/beagu-global-notice-v1\.css/);
assert.match(read('supabase/notice-audience-v1.sql'),/2026 조사데이터 업로드 시작\./);console.log('PASS: shared dynamic notices and existing initial announcement');
