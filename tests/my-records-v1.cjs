'use strict';
/* 나의 기록 model + static contract: section order, device-local liked ids,
 * subscription privacy (personal Lv.1·2 only, never persisted), menu labels. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const model = require('../js/beagu-recent-views-ui-v1.js');

// Liked ids: parse, merge order/source, sync cap.
assert.equal(model.LIKED_KEY, 'beagu-liked-schools-v1');
assert.deepEqual(model.parseLikedIds('["A123456","bad","A123456","B123456"]'), ['A123456', 'B123456']);
assert.deepEqual(model.parseLikedIds('not-json'), []);
assert.deepEqual(model.parseLikedIds(null), []);
assert.deepEqual(model.parseLikedIds('{"id":"A123456"}'), []);
assert.deepEqual(
  model.mergeLikedIds(['A123456', 'B123456'], ['B123456', 'C123456', 'bad']),
  [
    { id: 'B123456', source: 'device' },
    { id: 'A123456', source: 'device' },
    { id: 'C123456', source: 'today' }
  ],
  'device-stored hearts first (newest first), today-only hearts tagged separately'
);
assert.deepEqual(model.syncLikedIds(['A123456'], 'B123456', true), ['A123456', 'B123456']);
assert.deepEqual(model.syncLikedIds(['A123456', 'B123456'], 'A123456', false), ['B123456']);
assert.deepEqual(model.syncLikedIds(['A123456'], 'bad', true), ['A123456']);
const many = Array.from({ length: 205 }, (_, i) => 'A' + String(i).padStart(6, '0'));
assert.equal(model.syncLikedIds(many, 'B123456', true).length, 200, 'liked storage capped');

// Subscription view: only verified personal list shows schools.
assert.deepEqual(model.subscriptionView('ok', ['A123456', 'A123456'], true),
  { kind: 'list', ids: ['A123456'] });
assert.deepEqual(model.subscriptionView('ok', [], true), { kind: 'empty', ids: [] });
for (const status of ['locked', 'idle', 'loading', 'error', undefined]) {
  const view = model.subscriptionView(status, ['A123456'], status !== 'idle');
  assert.deepEqual(view.ids, [], status + ' never exposes subscription ids');
}
assert.equal(model.subscriptionView('locked', [], true).kind, 'locked',
  'common password / Lv.0 guidance');
assert.equal(model.subscriptionView('idle', [], false).kind, 'locked', 'signed out guidance');
assert.equal(model.subscriptionView('idle', [], true).kind, 'loading');
assert.equal(model.subscriptionView('error', [], true).kind, 'error');

// Search filter.
assert.equal(model.matchesQuery('검증초등학교 강원 강릉', '검증'), true);
assert.equal(model.matchesQuery('검증초등학교', '부산'), false);
assert.equal(model.matchesQuery('검증초등학교', '  '), true);

// Page contract: title, section order, feed-card assets, URL kept.
const html = read('recent-schools.html');
assert.match(html, /<title>나의 기록 · 배구지수<\/title>/);
assert.match(html, /<h1 id="myRecordsTitle">나의 기록<\/h1>/);
const order = ['data-my-section="recent"', 'data-my-section="liked"', 'data-my-section="subscribed"']
  .map(marker => html.indexOf(marker));
assert.ok(order.every(i => i >= 0) && order[0] < order[1] && order[1] < order[2],
  '최근 본 학교·지역 → 좋아요 학교 → 구독 학교 order');
for (const heading of ['최근 본 학교·지역', '좋아요 학교', '구독 학교']) {
  assert.ok(html.includes('<h2 id="myRecords' + (heading === '최근 본 학교·지역' ? 'Recent' :
    heading === '좋아요 학교' ? 'Liked' : 'Subscribed') + 'Title">' + heading + '</h2>'), heading);
}
assert.match(html, /이 기기에서 하트한 학교부터 표시/);
assert.match(html, /개인 Lv\.1·2 계정의 구독 목록만 표시하며, 이 기기에 저장하지 않아요/);
for (const asset of [
  'js/beagu-recent-views-v1.js', 'js/beagu-recent-views-ui-v1.js',
  'js/beagu-home-feed-card-v1.js', 'styles/beagu-home-feed-card-v1.css',
  'js/school-likes-v1.js', 'js/beagu-school-subscription-v1.js',
  'js/public-school-basics-2026-v1.js', 'js/home-feed-percentile-mean-v1.js'
]) assert.ok(html.includes(asset), 'page loads ' + asset);

// UI module contract: reuse + privacy boundaries.
const ui = read('js/beagu-recent-views-ui-v1.js');
assert.match(ui, /BeaguHomeFeedCard\.create/, 'feed cards reused');
assert.match(ui, /public-compare-school-directory-v1\.json/, 'public directory lookup');
assert.match(ui, /sub\?\.ids\?\.\(\)/, 'subscription ids from memory API');
assert.match(ui, /BeaguSchoolLikes\?\.mineIds/, 'today hearts merged when available');
assert.doesNotMatch(ui, /localStorage\.setItem\([^)]*subscri/i,
  'subscription list is never written to localStorage');
assert.equal((ui.match(/localStorage\.setItem/g) || []).length, 1,
  'only the liked-ids key is written by this module');
assert.match(ui, /localStorage\.setItem\(LIKED_KEY/);

// Subscription module exposes load/state without persisting ids.
const subscription = read('js/beagu-school-subscription-v1.js');
assert.match(subscription, /load:force=>load\(force===true\),state:\(\)=>status/);
assert.doesNotMatch(subscription, /localStorage\.setItem\('beagu-liked|setItem\([^)]*schools/);

// Menu labels unified to 나의 기록 (sidebar, mobile drawer, top nav, home link).
assert.match(read('js/beagu-communication-court-v11406.js'),
  /\['recent-schools\.html','나의 기록'\]/, 'mobile top menu label');
assert.match(read('js/beagu-communication-court-v11406.js'),
  /\["recent-schools\.html", "나의 기록", "history"\]/, 'desktop sidebar label');
assert.match(read('js/beagu-pocket-court-v2.js'),
  /\['recent','나의 기록','recent-schools\.html'/, 'mobile drawer label');
assert.match(html, /<a href="recent-schools\.html" aria-current="page">나의 기록<\/a>/);
assert.match(read('index.html'), /id="beaguHomeHistoryLink"[^>]*href="recent-schools\.html">나의 기록<\/a>/);
for (const file of ['js/beagu-communication-court-v11406.js', 'js/beagu-pocket-court-v2.js']) {
  assert.doesNotMatch(read(file), /기록보기|최근 본 학교/, file + ' has no stale menu label');
}

const recentHtml=fs.readFileSync(path.join(__dirname,'..','recent-schools.html'),'utf8');
assert.deepEqual([...recentHtml.matchAll(/data-my-tab="(recent|liked|subscribed)"/g)].map(x=>x[1]),['recent','liked','subscribed'],'tab order matches section order');
assert.match(recentHtml,/role="tablist" aria-label="나의 기록 목록"/);
// Kind filter: school vs region(교육청·교육지원청·대한민국) chips with counts.
const rows = [{ kind: 'school' }, { kind: 'office' }, { kind: 'province' }, { kind: 'national' }, { kind: 'school' }];
assert.deepEqual(model.filterCounts(rows), { all: 5, school: 2, region: 3 });
assert.equal(model.filterRecent(rows, 'all').length, 5);
assert.equal(model.filterRecent(rows, 'school').length, 2);
assert.equal(model.filterRecent(rows, 'region').length, 3);
assert.equal(model.filterRecent(rows, 'bogus').length, 5, 'unknown filter falls back to all');
assert.deepEqual([...html.matchAll(/data-recent-kind="(all|school|region)"/g)].map(x => x[1]),
  ['all', 'school', 'region'], 'kind filter chips in order');
assert.match(html, /data-my-tab="recent"[^>]*>최근 본 학교·지역<\/button>/, 'recent tab label');
console.log('PASS: 나의 기록 model, section order, tabs, kind filter, liked/subscription privacy, menu labels');
