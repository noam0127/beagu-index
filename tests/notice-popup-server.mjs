import assert from 'node:assert/strict';
// Run from the repo root after applying the reconstruction:
// node tests/notice-popup-server.mjs
import { makeNoticeHandler } from '../supabase/functions/beagu-notice-audience-v1/handler.mjs';

const rows = new Map(['all', '0', '1', '2', 'popup'].map(a =>
  [a, { audience: a, body: 'notice-' + a, published: a !== 'popup', revision: 1, updated_at: null }]));
const audits = [];
const db = { from(table) {
  if (table === 'beagu_admin_audit_events') return { insert: async x => { audits.push(x); return { error: null }; } };
  assert.equal(table, 'beagu_notice_audience_v1');
  let filters = [], patch = null;
  const query = {
    select() { return query; },
    in(k, v) { filters.push(r => v.includes(r[k])); return query; },
    eq(k, v) { filters.push(r => r[k] === v); return query; },
    update(p) { patch = p; return query; },
    async maybeSingle() {
      const row = [...rows.values()].find(r => filters.every(f => f(r)));
      if (!row) return { data: null, error: null };
      if (patch) Object.assign(row, patch);
      return { data: { ...row }, error: null };
    },
    then(resolve) {
      return Promise.resolve({ data: [...rows.values()].filter(r => filters.every(f => f(r))).map(r => ({ ...r })), error: null }).then(resolve);
    }
  };
  return query;
} };
const handler = makeNoticeHandler({
  db,
  verifyLevel: async t => ({ token1: 1, token2: 2 }[t] ?? null),
  verifyAdmin: async t => t === 'owner-mfa' ? { userId: 'owner', role: 'owner', status: 200 }
    : t === 'admin-mfa' ? { userId: 'admin', role: 'admin', status: 200 }
    : { status: 403, error: 'mfa_required' }
});
const call = async (input, headers = {}) => {
  const r = await handler(new Request('https://fixture.invalid', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://baeguindex.com', ...headers },
    body: JSON.stringify(input)
  }));
  return { status: r.status, data: await r.json() };
};

// Unpublished popup never reaches the public, at any level.
for (const token of ['', 'token1', 'token2']) {
  const r = await call({ action: 'public_read' }, token ? { 'X-Beagu-Session': token } : {});
  assert.equal(r.status, 200);
  assert.ok(!r.data.notices.some(n => n.audience === 'popup'));
}
// Non-owner admin (even MFA-verified) cannot read or change the popup.
assert.equal((await call({ action: 'admin_read', audience: 'popup' }, { Authorization: 'Bearer admin-mfa' })).status, 403);
assert.equal((await call({ action: 'admin_save', audience: 'popup', revision: 1, body: 'x' }, { Authorization: 'Bearer admin-mfa' })).status, 403);
assert.equal((await call({ action: 'admin_read', audience: 'popup' })).status, 401);
assert.equal((await call({ action: 'admin_read', audience: 'popup' }, { Authorization: 'Bearer low' })).status, 403);
// Owner publishes; public then gets body+revision only.
const owner = { Authorization: 'Bearer owner-mfa' };
assert.equal((await call({ action: 'admin_read', audience: 'popup' }, owner)).status, 200);
const body = '다른 선생님께 배구지수를 알려주세요! 많은 선생님께서 오실수록 자료의 신뢰도가 올라갑니다.';
assert.equal((await call({ action: 'admin_save', audience: 'popup', revision: 1, body }, owner)).status, 200);
const pub = await call({ action: 'public_read' });
const popup = pub.data.notices.find(n => n.audience === 'popup');
assert.deepEqual(Object.keys(popup).sort(), ['audience', 'body', 'revision']);
assert.equal(popup.body, body);
// Owner hides again; body is preserved for the owner only.
assert.equal((await call({ action: 'admin_hide', audience: 'popup', revision: 2 }, owner)).status, 200);
assert.ok(!(await call({ action: 'public_read' })).data.notices.some(n => n.audience === 'popup'));
assert.equal((await call({ action: 'admin_read', audience: 'popup' }, owner)).data.body, body);
assert.ok(audits.every(a => !JSON.stringify(a).includes('알려주세요')));
console.log('PASS notice-popup-server: unpublished hidden, owner+MFA only, public body-only, hide preserves');
