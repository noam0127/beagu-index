// Node 24, no network, no database, no keys. QA_EDGE_DIR can point at a second build.
// Delivery tests enforce no-store and rejection of stale continuations.
import { beforeEach, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = process.env.QA_EDGE_DIR ||
  ['live', '../supabase/functions/beagu-school-qa-v1'].map(p => resolve(import.meta.dirname, p))
    .find(p => process.getBuiltinModule('fs').existsSync(join(p, 'index.ts')));
if (!dir) throw new Error('Set QA_EDGE_DIR to the folder containing index.ts and core.mjs');

const origin = 'https://qa-mock.invalid';
const env = { SUPABASE_URL: origin, SUPABASE_ANON_KEY: 'mock', SUPABASE_SERVICE_ROLE_KEY: 'mock-service',
  QA_ENABLED: 'true', QA_ALLOW_PUBLIC_LV0: 'true' };
const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const A = { id: uid(1), thread: uid(11), year: 2025, mark: 'fixture-A' };
const B = { id: uid(2), thread: uid(22), year: 2023, mark: 'fixture-B' };
const token = u => 'test.' + Buffer.from(JSON.stringify({
  sub: u.id, session_id: u.thread, aal: 'aal2', is_anonymous: false
})).toString('base64url') + '.mock';
const users = new Map([A,B].map(u => ['Bearer ' + token(u), u]));
const actor = u => ({ id: u.id, token: token(u) });
let handler, db, requests, unexpected, fail;
globalThis.Deno = { env: { get: key => env[key] }, serve(fn) { handler = fn; } };
globalThis.fetch = async (input, opts = {}) => {
  const url = new URL(input);
  const path = url.pathname, q = url.searchParams;
  const method = opts.method || 'GET';
  if (url.origin === origin) {
    if (path === '/auth/v1/user') {
      const user = users.get(new Headers(opts.headers).get('Authorization'));
      return user && !fail.auth ? Response.json({ id: user.id, is_anonymous: !!fail.anonymous }) :
        Response.json({}, { status: fail.auth ? 503 : 401 });
    }
    if (path === '/rest/v1/beagu_admin_accounts') return Response.json([{role:'admin',enabled:true}]);
    if (path === '/rest/v1/rpc/beagu_admin_active_mfa_session') return Response.json(true);
    if (path === '/rest/v1/rpc/beagu_participation_auth_v2') return Response.json({error:'AUTH_REQUIRED'});
    if (path === '/rest/v1/rpc/qa_consume_burst' || path === '/rest/v1/rpc/qa_get_daily_usage')
      return Response.json([{allowed:true,used_count:0,remaining:100}]);
    if (path === '/rest/v1/rpc/qa_consume_subject_burst' || path === '/rest/v1/rpc/qa_get_subject_daily_usage')
      return Response.json([{ allowed: true, used_count: 0, remaining: 5 }]);
    if (path === '/rest/v1/qa_questions' && method === 'POST') return new Response(null, {status: 201});
    const table = path.match(/^\/rest\/v1\/qa_chat_(threads|messages)$/)?.[1];
    if (table) {
      const data = opts.body && JSON.parse(opts.body);
      requests.push({table, method, q, data});
      if (fail[table]) return Response.json({}, { status: 503 });
      if (method === 'POST') {
        const rows = [data].flat().map((row, i) => ({
          id: table === 'threads' ? uid(100 + db.threads.length) : db.messages.length + 1 + i, ...row
        }));
        db[table].push(...rows);
        return Response.json(rows, { status: 201 });
      }
      // Apply ONLY filters actually sent to PostgREST. No implicit per-user filtering.
      const rows = db[table].filter(row => [...q].every(([k,v]) => !v.startsWith('eq.') || v === 'eq.' + row[k]));
      if (method === 'DELETE') {
        db[table] = db[table].filter(row => !rows.includes(row));
        if (table === 'threads') db.messages = db.messages.filter(m => !rows.some(t => t.id === m.thread_id));
        return Response.json(rows);
      }
      if (method === 'PATCH') { rows.forEach(r => Object.assign(r, data)); return new Response(null, {status:204}); }
      if (method === 'GET') {
        if (q.get('order')?.endsWith('.desc')) rows.reverse();
        const columns = q.get('select')?.split(',');
        return Response.json(rows.slice(0, Number(q.get('limit') || rows.length)).map(row =>
          columns && !columns.includes('*') ? Object.fromEntries(columns.map(k => [k,row[k]])) : row));
      }
    }
  }
  unexpected.push([method,path]);
  throw new Error('Unexpected mock route');
};

// Expose the existing context loader for a direct assertion. Neither source file is modified.
const source = readFileSync(join(dir, 'index.ts'), 'utf8');
const js = stripTypeScriptTypes(source).replace(/(["'])\.\/(core\.mjs|promotion-designation-extended-v1\.mjs|promotion-designation-base-2026-v1\.mjs)\1/g, (_m, _q, name) => JSON.stringify(pathToFileURL(join(dir, name)).href));
const { loadThreadContext } = await import('data:text/javascript;base64,' +
  Buffer.from(js + '\nexport { loadThreadContext };').toString('base64'));
assert.equal(typeof handler, 'function');

beforeEach(() => {
  requests = []; unexpected = []; fail = {};
  db = { threads: [], messages: [] };
  for (const u of [A,B]) {
    db.threads.push({ id: u.thread, user_id: u.id, title: u.mark });
    db.messages.push({ id: db.messages.length + 1, thread_id: u.thread, user_id:u.id, role:'user', content:u.mark+' question' },
      { id: db.messages.length + 2, thread_id:u.thread, user_id:u.id, role:'assistant', content:u.mark+' answer',
        payload: { plan_context:{ year:u.year } } });
  }
});
afterEach(() => {
  assert.deepEqual(unexpected, []);
  for (const {method, q, table} of requests) {
    if (method !== 'POST') {
      assert.ok([A,B].some(u => q.get('user_id') === 'eq.'+u.id), method+' '+table+' missing user filter');
      if (table === 'messages') assert.ok(q.get('thread_id')?.startsWith('eq.'));
    }
  }
});

async function call(user, action, body = {}, extra = {}) {
  const headers = { 'Content-Type': 'application/json', ...extra };
  if (user) headers.Authorization = 'Bearer ' + token(user);
  const result = await handler(new Request(origin + '/qa', {
    method:'POST', headers, body: JSON.stringify({ action, history_client:"separate-sessions-v1", ...body })
  }));
  assert.match(result.headers.get('cache-control') || '', /\bno-store\b/i);
  return { code: result.status, body: await result.json() };
}
const ask = (user, body = {}) => call(user, 'ask', {question:'배구지수란?', ai_level:'basic', ...body});
const owned = u => structuredClone({
  threads: db.threads.filter(t => t.user_id === u.id),
  messages: db.messages.filter(m => m.user_id === u.id || m.thread_id === u.thread)
});
const absent = (body, u) => {
  for (const marker of [u.mark, u.id, u.thread]) assert.ok(!JSON.stringify(body).includes(marker));
};

test('Parallel A and B lists contain only authenticated owner titles', async () => {
  await Promise.all([[A,B],[B,A]].map(async ([me,other]) => {
    const r = await call(me,'list_threads',{user_id:other.id});
    assert.equal(r.code,200); assert.deepEqual(r.body.threads.map(t=>t.id),[me.thread]); absent(r.body,other);
  }));
});
test('Each account can read its own title, question and answer', async () => {
  for (const [me,other] of [[A,B],[B,A]]) {
    const r = await call(me,'get_thread',{thread_id:me.thread});
    assert.equal(r.code,200); assert.equal(r.body.thread.title,me.mark);
    assert.deepEqual(r.body.messages.map(m=>m.content),[me.mark+' question',me.mark+' answer']);
    absent(r.body,other);
  }
});
test('Other-account read is indistinguishable from missing thread and reads no messages', async () => {
  for (const [me,other] of [[A,B],[B,A]]) {
    const r = await call(me,'get_thread',{thread_id:other.thread,user_id:other.id});
    assert.equal(r.code,404); absent(r.body,other);
    assert.deepEqual(r,await call(me,'get_thread',{thread_id:uid(999)}));
  }
  assert.ok(!requests.some(r => r.table === 'messages'));
});
test('Context loader returns own previous question and refuses foreign context', async () => {
  for (const [me,other] of [[A,B],[B,A]]) {
    assert.equal(await loadThreadContext(actor(me),other.thread),null);
    const own = await loadThreadContext(actor(me),me.thread);
    assert.equal(own.previousQuestion,me.mark+' question'); assert.equal(own.context.year,me.year);
  }
  assert.equal(requests.filter(r => r.table === 'messages').length,2);
});
test('An inconsistent message owner cannot leak into either history or context', async () => {
  db.messages.push(...db.messages.filter(m=>m.user_id===B.id).map(m=>({...m,thread_id:A.thread})));
  const r = await call(A,'get_thread',{thread_id:A.thread});
  assert.equal(r.code,200); absent(r.body,B); assert.equal(r.body.messages.length,2);
  const context = await loadThreadContext(actor(A),A.thread);
  assert.equal(context.previousQuestion,A.mark+' question'); assert.equal(context.context.year,A.year);
});
test('Foreign delete cannot remove or modify another account or disclose existence', async () => {
  const before = structuredClone(db);
  const r = await call(A,'delete_thread',{thread_id:B.thread,user_id:B.id});
  assert.ok([200,404].includes(r.code)); absent(r.body,B);
  assert.deepEqual(r,await call(A,'delete_thread',{thread_id:uid(999)}));
  assert.deepEqual(db,before);
});
test('Own delete removes only the requesting account’s thread', async () => {
  const before = owned(B);
  assert.equal((await call(A,'delete_thread',{thread_id:A.thread})).code,200);
  assert.equal(owned(A).threads.length,0); assert.deepEqual(owned(B),before);
});
test('No login, invalid token or session header alone cannot access history', async () => {
  for (const action of ['list_threads','get_thread','delete_thread']) {
    for (const extra of [{},{Authorization:'Bearer expired'},{'X-Beagu-Session':'a'.repeat(64)}]) {
      const r = await call(null,action,{thread_id:A.thread,user_id:A.id},extra);
      assert.equal(r.code,401); absent(r.body,A);
    }
  }
  assert.equal(requests.length,0);
});
test('Authentication outage does not fall back to shared history', async () => {
  fail.auth = true;
  const r = await call(A,'list_threads');
  assert.ok([401,503].includes(r.code)); absent(r.body,A); absent(r.body,B);
  assert.equal(requests.length,0);
});
test('Thread lookup outage cannot return a cached title or messages', async () => {
  fail.threads = true;
  for (const action of ['list_threads','get_thread']) {
    const r = await call(A,action,{thread_id:A.thread});
    assert.equal(r.code,503); absent(r.body,A); absent(r.body,B);
  }
  assert.ok(!requests.some(r => r.table === 'messages'));
});
test('Malformed thread IDs are rejected before the database', async () => {
  for (const action of ['get_thread','delete_thread']) {
    assert.equal((await call(A,action,{thread_id:'invalid'})).code,400);
  }
  assert.equal(requests.length,0);
});
test('A new chat belongs to the authenticated user even if a different owner is supplied', async () => {
  const before = owned(B);
  const r = await ask(A,{user_id:B.id,save_history:true});
  assert.equal(r.code,200); assert.ok(r.body.thread_id);
  assert.deepEqual(owned(B),before);
  assert.equal(db.threads.find(t => t.id === r.body.thread_id)?.user_id,A.id);
  assert.equal(db.messages.filter(m => m.thread_id === r.body.thread_id && m.user_id===A.id).length,2);
});
test('Own continuation appends one exchange only to the selected conversation', async () => {
  const before = owned(B);
  const r = await ask(A,{thread_id:A.thread,save_history:true});
  assert.equal(r.code,200); assert.equal(r.body.thread_id,A.thread);
  assert.equal(owned(A).messages.length,4); assert.deepEqual(owned(B),before);
});
test('Foreign continuation cannot retrieve context or append to the other user’s chat', async () => {
  const other = owned(B), before = structuredClone(db);
  const r = await ask(A,{thread_id:B.thread,save_history:true});
  assert.deepEqual(owned(B),other); absent(r.body,B);
  assert.ok(!requests.some(x=>x.table==='messages' && x.method==='GET'));
  assert.ok([200,403,404,409].includes(r.code));
  assert.equal(r.code,404); assert.deepEqual(db,before); assert.equal(r.body.thread_id,undefined);
  if (r.body.thread_id) assert.equal(db.threads.find(t=>t.id===r.body.thread_id)?.user_id,A.id);
});
test('save_history:false leaves all chat history untouched for evaluation questions', async () => {
  const before = structuredClone(db);
  for (const thread_id of [undefined,A.thread]) {
    const r = await ask(A,{thread_id,save_history:false});
    assert.equal(r.code,200); assert.equal(r.body.thread_id,undefined);
  }
  assert.deepEqual(db,before); assert.ok(requests.every(x=>x.method==='GET'));
});
test('A guest question cannot load or save a signed-in member’s chat', async () => {
  const before = structuredClone(db);
  const r = await ask(null,{thread_id:A.thread, user_id:A.id, save_history:true});
  assert.ok([200,401,403,404,409].includes(r.code)); absent(r.body,A);
  assert.deepEqual(db,before); assert.equal(requests.length,0);
});

test('Default, string and numeric evaluation flags cannot create personal history', async () => {
  for (const save_history of [undefined, 'true', 1, null]) {
    const r = await ask(A, {save_history});
    assert.equal(r.code,200);
    assert.equal(r.body.thread_id,undefined);
  }
  assert.deepEqual(requests,[]);
});
test('Anonymous Auth and mixed credentials never gain history access', async () => {
  for (const extra of [{}, {'X-Beagu-Session':'c'.repeat(64)}]) {
    fail.anonymous = Object.keys(extra).length === 0;
    for (const action of ['list_threads','get_thread','delete_thread','ask']) {
      const r = await call(A,action,{thread_id:A.thread, question:'배구지수란?',save_history:true},extra);
      assert.equal(r.code,401); absent(r.body,A);
    }
  }
  assert.deepEqual(requests,[]);
});
test('No continuation on malformed IDs or lookup outages, even with supplied context', async () => {
  for (const thread_id of [null,'',{},'invalid']) {
    assert.equal((await ask(A,{thread_id,save_history:true})).code,400);
  }
  assert.equal(requests.length,0);
  fail.threads=true;
  const r = await ask(A,{thread_id:A.thread,context:{year:2025},save_history:true});
  assert.equal(r.code,503); assert.equal(requests.length,1);
  assert.equal(requests[0].method,'GET');
});
test('Supplying an old plan cannot bypass the owner check or reach AI', async () => {
  const result = await ask(B,{thread_id:A.thread,context:{year:2026},previous_question:A.mark,save_history:true});
  assert.equal(result.code,404); absent(result.body,A);
  assert.equal(requests.length,1); assert.equal(requests[0].method,'GET');
});
