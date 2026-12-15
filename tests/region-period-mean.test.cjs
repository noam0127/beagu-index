'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { analysisRows, aggregateSortRows, model } = require('../js/region-personal-feed-v1.js');
const { createHomeFeedMeanLoader } = require('../js/home-feed-percentile-mean-v1.js');

const office = '강원\u001f강릉교육지원청', province = '강원\u001f';
const directory = new Map(), historyIndex = new Map();
for (let i = 0; i < 12; i++) {
  const id = String(1234560 + i);
  directory.set(id, { id, name: '학교' + i, region: '강원', office: i < 6 ? '강릉교육지원청' : '원주교육지원청' });
  historyIndex.set(id, { percentiles: [80, 90, null] });
}
const { profiles } = model({ directory, historyIndex, level: 2 });
const anchor = profiles.get(office);
const history = means => analysisRows(profiles, anchor, 2, means).find(row => row.key === 'history');

test('region analysis uses the public period, including zero and regions without 2026', async () => {
  const ids = [office, province, 'national'];
  const reader = createHomeFeedMeanLoader({ fetchImpl: async (_, options) => {
    assert.deepEqual(JSON.parse(options.body), { action: 'public_home_feed_means', schoolIds: [], regionIds: ids });
    return { ok: true, json: async () => ({
      schema: 1, period: [2023, 2026], method: 'available-year-mean-then-school-mean', schools: [],
      regions: [
        { id: office, status: 'ready', mean: 0, schoolCount: 5, years: [2023, 2025] },
        { id: province, status: 'ready', mean: 33.4, schoolCount: 10, years: [2023, 2024, 2025, 2026] },
        { id: 'national', status: 'ready', mean: 44, schoolCount: 11, years: [2026] }
      ]
    }) };
  } });
  const row = history(await reader.loadRegions(ids));
  assert.match(row.label, /2023~2026/);
  assert.deepEqual(row.selected, { value: 0, n: 5 });
  assert.deepEqual(row.comparisons.map(r => [r.id, r.reference.value, r.difference]), [
    [province, 33.4, -33.4], ['national', 44, -44]
  ]);
});

test('incomplete, suppressed or invalid periods never inherit the earlier ranking average', () => {
  assert.equal(anchor.mean, 85);
  assert.equal(history().selected, null);
  for (const [status, schoolCount] of [['missing', 0], ['ready', 4], ['ready', 7]]) {
    const means = new Map([[office, { status, schoolCount, mean: 22 }]]);
    const row = history(means);
    assert.equal(row.selected, null);
    assert.ok(row.comparisons.every(r => r.reference === null && r.difference === null));
  }
  for (const level of [0, 1]) assert.deepEqual(analysisRows(profiles, anchor, level), []);
});

test('national sorting remains explicitly identified by its earlier period', () => {
  const result = aggregateSortRows(directory.values(), new Map(), historyIndex, 2, 'beagu_percentile_mean', 'desc');
  assert.match(result.def[1], /2023~2025/);
  assert.equal(result.valid, directory.size);
  assert.equal(result.rows[0].value, 85);
});
