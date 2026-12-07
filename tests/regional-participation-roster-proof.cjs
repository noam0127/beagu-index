'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const script = path.join(__dirname, '../scripts/refresh-regional-participation-v13502.cjs');
const { normalize, updateHTML, query } = require(script);
const names = ['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const before = '2026-12-07T00:00:00.000Z';
const after = '2026-12-07T01:00:00.000Z';
const aggregate = {
  query_as_of: before, roster_total: 1, roster_distinct: 1, roster_invalid: 0, unmatched: 0,
  directory_total: 17, directory_distinct: 17,
  regions: names.map((region, i) => ({ region, numerator: Number(i === 0), denominator: 1 })),
};
const anchor = obj => '<script type="application/json" id="tc-region-map-data">'+JSON.stringify(obj)+'</script>';
const initial = normalize(aggregate);
const empty = { ...aggregate, query_as_of: after, roster_total: 0, roster_distinct: 0, roster_verified: true,
  regions: aggregate.regions.map(r => ({ ...r, numerator: 0 })) };
const zero = normalize([{result: empty}]);
assert.equal(zero.regions.filter(r => r.schools === 0 && r.eligible === 1).length, 17);
assert.deepEqual(normalize({ ...aggregate, roster_verified: true }), initial);
assert.throws(() => normalize({ ...aggregate, roster_verified: false }), /unverified roster/);
for (const proof of [false, null, 'true', undefined]) {
  const input = {...empty, roster_verified: proof};
  if (proof === undefined) delete input.roster_verified;
  assert.throws(() => normalize(input), /unverified roster/);
}
assert.throws(() => normalize({...empty, regions: empty.regions.slice(1)}), /unverified/);
assert.throws(() => normalize({...empty, regions: empty.regions.map(r => ({...r, denominator: 0}))}), /regional count/);
assert.throws(() => normalize({...empty, directory_total: 16, directory_distinct: 16}), /totals mismatch/);
assert.throws(() => updateHTML(anchor(zero), initial), /stale/);
assert.throws(() => updateHTML(anchor(initial), {...zero, asOf: before}), /same timestamp/);
assert(!JSON.stringify(zero).includes('roster_verified'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'beagu-roster-'));
try {
  const target = path.join(tmp,'survey.html'), source = path.join(tmp,'aggregate.json');
  fs.writeFileSync(target,anchor(initial));
  const run = mode => spawnSync(process.execPath, [script,mode,source,target], {encoding:'utf8'});
  fs.writeFileSync(source,JSON.stringify(empty));
  assert.equal(run('--check').stdout.trim(), 'VALIDATED UPDATE AVAILABLE');
  assert.equal(fs.readFileSync(target,'utf8'), anchor(initial));
  assert.equal(run('--write').stdout.trim(), 'VALIDATED UPDATE WRITTEN');
  assert.equal(fs.readFileSync(target,'utf8'), anchor(zero));
  assert.equal(run('--write').stdout.trim(), 'UNCHANGED');
  fs.writeFileSync(source,JSON.stringify(aggregate));
  assert.notEqual(run('--write').status,0);
  assert.equal(fs.readFileSync(target,'utf8'),anchor(zero));
} finally { fs.rmSync(tmp,{recursive:true,force:true}); }
console.log('PASS legacy positive, verified zero, malformed aggregate, stale input and atomic CLI update');

// Optional isolated SQL check. Supply an already installed PGlite module path; no installation occurs.
async function checkSQL(modulePath) {
  const { PGlite } = require(path.resolve(modulePath));
  const db = new PGlite();
  try {
    await db.exec('CREATE TABLE schools(school_id text, sido_standard text, school_kind text, status text);' +
      'CREATE TABLE beagu_home_cumulative_stats(id integer PRIMARY KEY, survey_detail_v1 jsonb)');
    for (const [i,name] of names.entries()) {
      await db.query("INSERT INTO schools VALUES ($1,$2,'초등학교','운영')", ['A'+String(i).padStart(6,'0'), name]);
    }
    const good = 'A000000';
    async function store(ids, patch={}) {
      const revision = (await db.query('SELECT md5($1::jsonb::text) AS h',[JSON.stringify(ids)])).rows[0].h;
      const roster = { year:2026, scope:'public_valid_school_participation_v1', status:'complete',
        revision, schoolIds:ids, ...patch };
      await db.query('INSERT INTO beagu_home_cumulative_stats VALUES (1,$1) ON CONFLICT (id) DO UPDATE SET survey_detail_v1=excluded.survey_detail_v1',
        [JSON.stringify({participation2026: roster})]);
    }
    const read = async () => (await db.query(query)).rows;
    const missing = await read();
    assert.throws(() => normalize(missing), /unverified roster/);
    await store([good]);
    assert.equal(normalize(await read()).regions[0].schools,1);
    await store([]);
    const result = await read();
    assert.equal(result[0].result.roster_verified,true);
    assert.equal(normalize(result).regions.reduce((n,r)=>n+r.schools,0),0);
    for (const patch of [{scope:'unreviewed'}, {status:'partial'}, {year:2025}, {schoolIds: null},
      {schoolIds: {}}, {schoolIds: undefined}, {revision:'0'.repeat(32)}, {revision:null}]) {
      await store([],patch);
      const rows = await read();
      assert.equal(rows[0].result.roster_verified,false);
      assert.throws(() => normalize(rows),/unverified roster/);
    }
    for (const ids of [[good,good], ['Z000000'], [null], [1234567]]) {
      await store(ids);
      const rows = await read();
      assert.throws(() => normalize(rows), /unverified aggregate/);
    }
    console.log('PASS isolated PostgreSQL query: last member removal, empty proof, missing or malformed source');
  } finally { await db.close(); }
}
if (process.argv[2]) checkSQL(process.argv[2]).catch(e=>{ console.error(e.message); process.exitCode=1; });
