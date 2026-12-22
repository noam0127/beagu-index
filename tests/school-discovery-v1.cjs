'use strict';

// Pure recommendation contracts. Real DOM, incremental loading and authorization
// teardown are exercised by school-discovery-browser.mjs in the existing CI lane.
async function testDiscovery(source) {
  let count = 0;
  const ok = (value, label) => { if (!value) throw Error(label); count++; };
  const module = { exports: {} };
  new Function('module', source)(module);
  const api = module.exports;

  for (const [mode, minimum] of [['size', 0], ['history', 1], ['current', 2], ['mbti', 2], ['bad', Infinity]]) {
    for (const level of [-1, 0, 1, 2, 3]) {
      ok(api.modeAllowed(mode, level) === ([0, 1, 2].includes(level) && level >= minimum), 'tier matrix: ' + mode + '/' + level);
    }
  }

  const ids = Array.from({ length: 6000 }, (_, i) => String(1000000 + i));
  const [a, b, c, d, e, f, g] = ids;
  const data = {
    schema_version: 2, source: 'public.schools', count: ids.length,
    generated_at: '2026-12-09T00:00:00Z',
    rows: ids.map((id, i) => [id, 'Fixture ' + i, 'Region', 'Office', 'unused'])
  };
  const directory = api.directoryIndex(data).map;
  const home = { id:a, region:'서울', office:'가' };
  const peers = new Map([home,{id:b,region:'경기'},{id:c,region:'서울'}, {id:d,region:'서울',office:'가'}, {id:e,region:'서울',office:'나'}].map(r=>[r.id,r]));
  const area = {adminAvailable:true, school:id=>[a,e].includes(id)?{adminProvince:'서울특별시',district:'가구'}:null};
  ok(api.nearbyRows(a,peers,area).map(x=>x.id).join() === [e,d,c,b].join(),'district, office, region and wider directory without anchor');
  ok(api.nearbyRows(a,peers,null)[0].id===d,'no inferred district without snapshot');
  const nearby=api.nearbyRows(a,directory,null);
  ok(api.nearbyPage(nearby,228).length===12 && api.nearbyPage(nearby,240).length===0 && api.nearbyPage(nearby,240,true)[0]===nearby[240],'automatic limit and manual continuation');
  const index = new Map([
    [a, { percentiles: [20, 40, 60] }], [b, { percentiles: [null, 39, 41] }],
    [c, { percentiles: [null, null, null] }], [d, { percentiles: [0, 100, 20] }],
    [e, { percentiles: [50, 50, 50] }], [f, { percentiles: [40, 40, 40] }],
    [g, { percentiles: [null, null, 40] }]
  ]);
  const basics = new Map([
    [a, { student_count: 320 }], [b, { student_count: 318 }],
    [c, { student_count: 0 }], [d, { student_count: 321 }]
  ]);

  const historical = api.recommendHistorical(a, directory, index);
  ok(historical.target.value === 40 && historical.rows.length === 5, 'legacy history API retains mean and default limit');
  ok(historical.rows.every(row => row.id !== a && row.id !== c), 'legacy history excludes anchor and missing values');
  ok(api.historicalScore(index, d, '2023').value === 0, 'zero is a valid historical value');
  ok(api.historicalScore(index, c, 'mean') === null, 'missing history is not zero');
  ok(api.recommendSize(a, directory, basics).rows[0].id === d, 'nearest school size remains first');

  // A catalog tail keeps the feed useful after all measured similarities are
  // exhausted. Identity, never display name, determines exclusion and uniqueness.
  directory.get(ids[11]).name = directory.get(ids[12]).name = '동명초등학교';
  const protectedRows = {
    current: [{ ...directory.get(ids[99]), value: 61 }, { ...directory.get(ids[99]), value: 61 }],
    mbti: [{ ...directory.get(ids[99]), type: 'ENFJ' }, { ...directory.get(ids[101]), type: 'ENFJ' }]
  };
  const rank = (level, matches = protectedRows) => api.recommendationRows(a, directory, basics, index, level, matches);
  const anonymous = rank(0), member = rank(1), verified = rank(2);

  for (const [level, rows] of [[0, anonymous], [1, member], [2, verified]]) {
    ok(rows.length === ids.length - 1, 'finite complete catalog at level ' + level);
    ok(rows.every(row => row.id !== a && directory.has(row.id)), 'only known non-anchor schools at level ' + level);
    ok(new Set(rows.map(row => row.id)).size === rows.length, 'unique school identities at level ' + level);
    ok(rows.some(row => row.id === ids[11]) && rows.some(row => row.id === ids[12]), 'same-name schools remain separate at level ' + level);
    const pages = Array.from({ length: Math.ceil(rows.length / 6) }, (_, page) => rows.slice(page * 6, page * 6 + 6));
    ok(pages[0].length === 6 && pages.at(-1).length === 5 && pages.flat().length === rows.length, 'six-card batches have a finite final partial page at level ' + level);
  }

  ok(JSON.stringify(anonymous) === JSON.stringify(rank(0, {})), 'Lv0 ignores protected ranking input completely');
  ok(JSON.stringify(member) === JSON.stringify(rank(1, {})), 'Lv1 ignores current and MBTI ranking input completely');
  ok(anonymous[0].id === d, 'Lv0 starts with closest public school size');
  ok(member.slice(0, 2).some(row => row.id === d) && member.slice(0, 2).some(row => row.id === b), 'size and historical recommendations interleave at Lv1');
  ok(verified[0].id === ids[99] && verified[1].id === ids[101], 'verified current and MBTI matches lead the mixed feed');
  ok(verified.filter(row => row.id === ids[99]).length === 1, 'a match from both protected sources appears once');
  ok(JSON.stringify(rank(2)) === JSON.stringify(verified), 'stable rank prevents page reorder without a context change');
  ok(api.recommendationRows(a, new Map([[a, directory.get(a)]]), basics, index, 2, {}).length === 0, 'an anchor-only catalog reaches the empty end');
  ok(api.recommendationRows(a, directory, new Map(), new Map(), 0, {}).length === ids.length - 1, 'missing comparison data retains the finite public catalog');
  return count;
}

module.exports = testDiscovery;
if (require.main === module) {
  const fs = require('node:fs'), path = require('node:path');
  testDiscovery(fs.readFileSync(path.join(__dirname, '../js/school-discovery-v1.js'), 'utf8'))
    .then(count => console.log('PASS discovery recommendation contracts: ' + count + ' assertions'))
    .catch(error => { console.error(error); process.exitCode = 1; });
}
