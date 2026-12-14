#!/usr/bin/env node
// Regenerate only when cutting a reviewed release. The separate operating
// directory export is still authoritative whenever its JSON is available.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const before = '<!-- public-directory-recovery:start -->';
const after = '<!-- public-directory-recovery:end -->\n';
const sdk = '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>';
const pages = ['index.html', 'search.html', 'school-report.html'];

function snapshot() {
  const d = JSON.parse(read('data/public-compare-school-directory-v1.json'));
  assert.equal(d.schema_version, 2);
  assert.equal(d.source, 'public.schools');
  assert.equal(d.rows.length, d.count);
  assert.ok(d.count >= 6000 && d.count <= 15000);
  assert.equal(new Date(d.generated_at).toISOString(), d.generated_at);
  const groups = [], codes = new Map(), ids = new Set();
  const rows = d.rows.map(row => {
    assert.ok(Array.isArray(row) && row.length === 5);
    const [id, name, province, office, type] = row;
    assert.ok(typeof id === 'string' && /^[A-Z0-9]{7}$/.test(id) && !ids.has(id));
    ids.add(id);
    assert.ok(typeof name === 'string' && name.trim());
    for (const field of [name, province, office, type])
      assert.ok(field === null || (typeof field === 'string' && field.length <= 160));
    const group = [province, office, type], key = JSON.stringify(group);
    if (!codes.has(key)) { codes.set(key, groups.length); groups.push(group); }
    return [id, name, codes.get(key)];
  });
  // Explicit fields only. Never splice raw HTML, even for a public school name.
  return JSON.stringify({date:d.generated_at.slice(0,10), count:d.count, groups, rows})
    .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}
function block() {
  const code = read('js/public-search-recovery-v1.js');
  assert.doesNotMatch(code, /<\/script/i);
  return before + '\n<script type="application/json" id="publicDirectorySnapshot">' +
    snapshot() + '</script>\n<script>\n' + code + '</script>\n' + after;
}
function embed() {
  const inline = block();
  for (const page of pages) {
    let html = read(page);
    assert.equal(html.split(sdk).length, 2);
    if (html.includes(before)) {
      assert.equal(html.split(before).length, 2);
      assert.equal(html.split(after + sdk).length, 2);
      html = html.slice(0, html.indexOf(before)) + html.slice(html.indexOf(after) + after.length);
    }
    const result = html.replace(sdk, () => inline + sdk);
    if (process.argv.includes('--check')) assert.ok(result === read(page), page + ' public recovery block is stale');
    else fs.writeFileSync(path.join(root, page), result);
  }
}
module.exports = {block, sdk};
if (require.main === module) embed();
