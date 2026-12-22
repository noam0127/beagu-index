// Node 24. Exercise the actual handler with synthetic credentials and no network.
// QA_EDGE_DIR may point to an alternate build of the same function.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = process.env.QA_EDGE_DIR || resolve(import.meta.dirname, '../supabase/functions/beagu-school-qa-v1');
const origin = 'https://mock-qa.invalid';
const env = {
  SUPABASE_URL: origin, SUPABASE_ANON_KEY: 'fixture', SUPABASE_SERVICE_ROLE_KEY: 'fixture-service',
  QA_ENABLED: 'true', QA_ALLOW_PUBLIC_LV0: 'true',
};
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const digest = token => createHash('sha256').update(token).digest('hex');
const expiry = '2099-01-01T00:00:00.000Z';
const makeSession = (letter, level, memberId = null) => ({
  header: {'X-Beagu-Session':letter.repeat(64)},
  row: {authKind:memberId ? 'personal' : 'shared', memberId, level, accountLevel:level, expires_at:expiry}
});
const shared = makeSession('a',1);
const shared2 = makeSession('b',2);
const alice = makeSession('c',1,id(1));
const aliceMobile = makeSession('d',1,id(1));
const bob = makeSession('e',2,id(2));
const zero = makeSession('f',0,id(3));
const sessions = [shared,shared2,alice,aliceMobile,bob,zero];
const key = s => digest(s.header['X-Beagu-Session']);
const authHeader = (user, aal = 'aal2') => {
  const claim = Buffer.from(JSON.stringify({sub:user,session_id:id(51),aal})).toString('base64url');
  return {Authorization:'Bearer mock.'+claim+'.fixture'};
};
const admin = authHeader(id(1)); // Deliberate collision with personal UUID to test the domains.
const singleFactor = authHeader(id(1),'aal1');
const ordinaryAuth = authHeader(id(2));
const authUsers = new Map([[admin.Authorization,id(1)],[singleFactor.Authorization,id(1)],[ordinaryAuth.Authorization,id(2)]]);
const forged = {authKind:'personal',history_kind:'personal',history_allowed:true,user_id:id(1),memberId:id(1),save_history:true};
let handler, verified, saved, audit, fail, seq;
globalThis.Deno = {env:{get:name=>env[name]}, serve(fn){handler=fn;}};
globalThis.fetch = async (uri, opts={}) => {
  const url = new URL(uri);
  const path = url.pathname;
  const q = url.searchParams;
  const method = opts.method || 'GET';
  const data = opts.body ? JSON.parse(opts.body) : null;
  const bad = () => {
    audit.unexpected.push([method,path]);
    throw Error('Unexpected synthetic route');
  };
  if (url.origin!==origin) return bad();
  if (path==='/auth/v1/user') {
    const user = authUsers.get(new Headers(opts.headers).get('Authorization'));
    return user ? Response.json({id:user,is_anonymous:false}) : Response.json({}, {status:401});
  }
  if (path==='/rest/v1/beagu_admin_accounts') {
    return Response.json(q.get('user_id')==='eq.'+id(1) ? [{role:'admin',enabled:true}] : []);
  }
  if (path==='/rest/v1/rpc/beagu_admin_active_mfa_session') {
    return Response.json(!fail.mfa && data.p_user===id(1) && data.p_session===id(51));
  }
  if (path==='/rest/v1/rpc/beagu_participation_auth_v2') {
    audit.verification.push(data);
    if (method!=='POST' || data.p_action!=='verify' || !/^[a-f0-9]{64}$/.test(data.p_token_hash)) return bad();
    if (fail.verify) return Response.json({}, {status:503});
    return Response.json(verified.get(data.p_token_hash) ?? {error:'AUTH_REQUIRED'});
  }
  if (path==='/rest/v1/beagu_level_sessions') {
    const tokenHash = q.get('token_sha256')?.replace(/^eq\./,'');
    const row = verified.get(tokenHash);
    if (!row?.level) return Response.json([]);
    const isEarned = row.authKind==='personal' && row.level===2;
    return Response.json([{access_level:row.level,expires_at:row.expires_at,
      identity_campaign:isEarned?'2026':null,identity_visitor_id:isEarned?id(31):null}]);
  }
  if (path==='/rest/v1/rpc/beagu_has_earned_challenge_visitor') return Response.json(true);
  if (/^\/rest\/v1\/rpc\/qa_(?:get|consume|refund)_(?:subject_)?(?:burst|daily_usage)$/.test(path)) {
    audit.usage.push({path,data});
    if (path.endsWith('_burst') && fail.onBurst) fail.onBurst();
    const allowed = !fail.burst || !path.endsWith('_burst');
    return Response.json([{allowed,used_count:0,remaining:data.p_limit ?? 5,retry_after_seconds:10}]);
  }
  if (path==='/rest/v1/schools' && method==='GET') {
    audit.schools++;
    return Response.json([], {status:fail.schools?503:200});
  }
  if (path==='/rest/v1/qa_questions' && method==='POST') {
    audit.questions.push(data);
    return new Response(null,{status:201});
  }
  const table = path.match(/^\/rest\/v1\/qa_chat_(threads|messages)$/)?.[1];
  if (!table) return bad();
  audit.chats.push({table,method,q,data});
  if (fail[table]) return Response.json({}, {status:503});
  if (method==='POST') {
    const rows=[data].flat().map(o=>({...o,id:table==='threads'?id(++seq):++seq}));
    saved[table].push(...rows);
    return Response.json(rows,{status:201});
  }
  // Service-role operations receive no implicit owner restriction from this mock.
  const rows=saved[table].filter(row=>[...q].every(([k,v])=>!v.startsWith('eq.') || v==='eq.'+row[k]));
  if (method==='DELETE') {
    saved[table]=saved[table].filter(row=>!rows.includes(row));
    if (table==='threads') saved.messages=saved.messages.filter(m=>!rows.some(t=>t.id===m.thread_id));
    return Response.json(rows);
  }
  if (method==='PATCH') {
    rows.forEach(row=>Object.assign(row,data));
    return new Response(null,{status:204});
  }
  if (method!=='GET') return bad();
  if (q.get('order')?.endsWith('.desc')) rows.reverse();
  const cols=q.get('select')?.split(',');
  return Response.json(rows.slice(0,Number(q.get('limit') || rows.length)).map(row=>
    cols&&!cols.includes('*') ? Object.fromEntries(cols.map(c=>[c,row[c]])) : row));
};
await import(pathToFileURL(resolve(dir,'index.ts')).href);
assert.equal(typeof handler,'function');
beforeEach(()=>{
  verified=new Map(sessions.map(s=>[key(s),structuredClone(s.row)]));
  seq=100;
  saved={threads:[],messages:[]};
  audit={schools:0,questions:[],chats:[],verification:[],usage:[],unexpected:[]};
  fail={};
});
afterEach(()=>{
  assert.deepEqual(audit.unexpected,[]);
  for (const item of audit.chats) {
    if (item.method==='POST') continue;
    assert.match(item.q.get('user_id') || '',/^eq\.[a-f0-9-]{36}$/i);
    if (item.table==='messages') assert.match(item.q.get('thread_id') || '',/^eq\.[a-f0-9-]{36}$/i);
  }
  for (const rpc of audit.verification) {
    assert.equal(rpc.p_action,'verify');
    assert.equal(rpc.p_code_hash ?? null,null);
    assert.equal(rpc.p_personal_hash ?? null,null);
  }
  const serialized=JSON.stringify([saved,audit.questions,audit.usage,audit.verification]);
  for (const s of sessions) assert.ok(!serialized.includes(s.header['X-Beagu-Session']));
});
async function call(headers,action,body={}) {
  const r=await handler(new Request(origin+'/qa',{
    method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({action,...body}),
  }));
  assert.match(r.headers.get('cache-control') || '',/\bno-store\b/i);
  const value=await r.json();
  const text=JSON.stringify(value);
  for (const s of sessions) {
    assert.ok(!text.includes(s.header['X-Beagu-Session']));
    assert.ok(!text.includes(key(s)));
    if (s.row.memberId) assert.ok(!text.includes(s.row.memberId));
  }
  return {code:r.status, body:value};
}
const ask=(headers,body={})=>call(headers,'ask',{question:'배구지수란?',ai_level:'basic',...body});
const list=headers=>call(headers,'list_threads',{history_client:'separate-sessions-v1'});
test('Older tabs cannot use an Auth-only request for a shared browser history panel',async()=>{
  const thread=await create(admin);
  const snapshot=structuredClone(saved);
  const before=audit.chats.length;
  for(const action of ['list_threads','get_thread','delete_thread']){
    for(const history_client of [undefined, true, 'v0']){
      const r=await call(admin,action,{thread_id:thread,history_client});
      assert.equal(r.code,401);
      assert.ok(!JSON.stringify(r.body).includes(thread));
    }
    for(const headers of [shared.header, {...shared.header,...admin},ordinaryAuth]){
      const r=await call(headers,action,{thread_id:thread,history_client:'separate-sessions-v1'});
      assert.equal(r.code,401);
    }
  }
  assert.equal(audit.chats.length,before);
  assert.deepEqual(saved,snapshot);
  assert.deepEqual((await list(admin)).body.threads.map(t=>t.id),[thread]);
});
const historyActions=['list_threads','get_thread','delete_thread','ask'];
async function create(headers,question='배구지수란?') {
  const {code,body}=await ask(headers,{save_history:true,question});
  assert.equal(code,200);
  assert.equal(body.status,'service_answer');
  assert.match(body.thread_id || '',/^[a-f0-9-]{36}$/i);
  return body.thread_id;
}
async function denyAll(headers,thread_id,statuses=[401,403]) {
  const prior=structuredClone(saved);
  const count=audit.chats.length,stat=audit.questions.length;
  for (const action of historyActions) {
    const r=await call(headers,action,{...forged,thread_id,question:'배구지수란?',context:{year:2025}});
    assert.ok(statuses.includes(r.code), action+' '+r.code);
    assert.ok(!JSON.stringify(r.body).includes(thread_id));
  }
  assert.deepEqual(saved,prior);
  assert.equal(audit.chats.length,count);
  assert.equal(audit.questions.length,stat);
}

for (const sharedSession of [shared,shared2]) {
  test('Shared Lv.'+sharedSession.row.level+' keeps answers and quota but cannot persist any question',async()=>{
    const r=await call(sharedSession.header,'session',forged);
    assert.equal(r.code,200);
    assert.equal(r.body.history_allowed,false);
    assert.equal(r.body.history_kind,'shared');
    assert.equal(r.body.user_level,sharedSession.row.level);
    assert.equal(r.body.limit,sharedSession.row.level===1?15:40);
    for (const body of [{}, {save_history:false}, forged]) {
      const reply=await ask(sharedSession.header,body);
      assert.equal(reply.code,200);
      assert.equal(reply.body.status,'service_answer');
      assert.equal(reply.body.thread_id,undefined);
    }
    assert.ok(audit.verification.some(row=>row.p_token_hash===key(sharedSession)));
    assert.ok(audit.usage.some(u=>u.path.endsWith('_burst')));
    assert.deepEqual(audit.chats,[]);
    assert.deepEqual(audit.questions,[]);
  });
}
test('Shared cannot list, read, delete or resume even with forged client flags',async()=>{
  const thread=await create(alice.header);
  await denyAll(shared.header,thread);
  await denyAll(shared2.header,thread);
});
test('A shared password with a valid MFA admin token cannot access the admin history',async()=>{
  const thread=await create(admin);
  for (const extra of [ordinaryAuth,admin]) {
    const mixed={...shared.header,...extra};
    await denyAll(mixed,thread);
    const count=audit.chats.length,stat=audit.questions.length;
    const reply=await ask(mixed,forged);
    assert.ok([200,401,403].includes(reply.code));
    assert.equal(reply.body.thread_id,undefined);
    assert.equal(audit.chats.length,count);
    assert.equal(audit.questions.length,stat);
  }
});
test('Shared credentials cannot be promoted by returning an inconsistent member ID',async()=>{
  verified.get(key(shared)).memberId=id(1);
  await denyAll(shared.header,id(111));
});
test('Burst-limited shared questions also skip the question log',async()=>{
  fail.burst=true;
  const r=await ask(shared.header,forged);
  assert.equal(r.code,429);
  assert.deepEqual(audit.questions,[]);
  assert.deepEqual(audit.chats,[]);
});
test('Shared question does not become a saved thread after personal authentication',async()=>{
  const common=await ask(shared.header,{question:'배구지수란? 공통',save_history:true});
  assert.equal(common.code,200);
  const r=await list(alice.header);
  assert.equal(r.code,200);
  assert.deepEqual(r.body.threads,[]);
  assert.deepEqual(audit.questions,[]);
});
for (const person of [zero,alice,bob]) {
  test('Verified personal Lv.'+person.row.level+' can save and read their own history',async()=>{
    const r=await call(person.header,'session');
    assert.equal(r.code,200);
    assert.equal(r.body.history_allowed,true);
    assert.equal(r.body.history_kind,'personal');
    assert.equal(Date.parse(r.body.history_expires_at),Date.parse(expiry));
    const thread=await create(person.header);
    const result=await call(person.header,'get_thread',{thread_id:thread});
    assert.equal(result.code,200);
    assert.equal(result.body.messages.length,2);
    assert.equal(result.body.messages[0].content,'배구지수란?');
    assert.equal(saved.threads[0].user_id,saved.messages[0].user_id);
    assert.notEqual(saved.threads[0].user_id,person.row.memberId);
  });
}
test('Same person can use a new session to resume and delete the correct conversation',async()=>{
  const thread=await create(alice.header);
  const other=await create(bob.header,'레벨 어떻게 올려?');
  verified.delete(key(alice));
  const r=await list(aliceMobile.header);
  assert.deepEqual(r.body.threads.map(t=>t.id),[thread]);
  assert.equal((await ask(aliceMobile.header,{thread_id:thread,save_history:true})).body.thread_id,thread);
  assert.equal((await call(aliceMobile.header,'get_thread',{thread_id:thread})).body.messages.length,4);
  assert.equal((await call(aliceMobile.header,'delete_thread',{thread_id:thread})).code,200);
  assert.deepEqual(saved.threads.map(t=>t.id),[other]);
  assert.ok(saved.messages.every(m=>m.thread_id===other));
});
test('Concurrent personal and shared requests stay isolated',async()=>{
  const [a,b,r]=await Promise.all([
    create(alice.header),create(bob.header,'레벨 어떻게 올려?'),
    ask(shared.header,{question:'배구지수란? 공통',save_history:true}),
  ]);
  assert.equal(r.body.thread_id,undefined);
  const [ra,rb]=await Promise.all([list(alice.header),list(bob.header)]);
  assert.deepEqual(ra.body.threads.map(t=>t.id),[a]);
  assert.deepEqual(rb.body.threads.map(t=>t.id),[b]);
  assert.equal(saved.threads.length,2);
  assert.equal(saved.messages.length,4);
  assert.ok(!JSON.stringify([audit.questions,saved]).includes('공통'));
});
test('Other member’s ID cannot read, load previous context, write or delete',async()=>{
  const a=await create(alice.header);
  const b=await create(bob.header,'레벨 어떻게 올려?');
  const snapshot=structuredClone(saved),stat=audit.questions.length;
  audit.chats=[];
  for (const [headers,thread] of [[alice.header,b],[bob.header,a]]) {
    for (const action of ['get_thread','ask','delete_thread']) {
      const r=await call(headers,action,{...forged,thread_id:thread,question:'배구지수란?',previous_question:'untrusted'});
      assert.equal(r.code,action==='delete_thread'?200:404);
      assert.ok(!JSON.stringify(r.body).includes(thread));
    }
  }
  assert.deepEqual(saved,snapshot);
  assert.equal(audit.questions.length,stat);
  assert.ok(!audit.chats.some(c=>c.table==='messages'));
});
test('Standalone MFA administrator and a personal member have separate ID domains',async()=>{
  const r=await call(admin,'session');
  assert.equal(r.body.history_allowed,true);
  assert.equal(r.body.history_kind,'admin');
  const a=await create(admin),b=await create(alice.header);
  assert.notEqual(saved.threads[0].user_id,saved.threads[1].user_id);
  assert.deepEqual((await list(admin)).body.threads.map(t=>t.id),[a]);
  assert.deepEqual((await list(alice.header)).body.threads.map(t=>t.id),[b]);
});
test('An invalid or revoked token cannot read prior history or save new chats',async()=>{
  const thread=await create(alice.header);
  verified.delete(key(alice));
  await denyAll(alice.header,thread);
  const count=audit.questions.length;
  const r=await ask(alice.header,forged);
  assert.equal(r.body.thread_id,undefined);
  assert.equal(audit.questions.length,count);
});
test('Malformed and expired confirmations never grant access',async()=>{
  for (const change of [{memberId:null},{memberId:'00000000-0000-0000-0000-000000000000'},{memberId:'not-uuid'},{expires_at:'2000-01-01T00:00:00Z'},{expires_at:'unknown'},{authKind:'other'}]) {
    verified.set(key(alice),{...alice.row,...change});
    await denyAll(alice.header,id(123),[401,403,503]);
  }
});
test('A missing participation service never falls back to a legacy level session',async()=>{
  fail.verify=true;
  await denyAll(alice.header,id(123),[401,403,503]);
  const r=await ask(shared.header,forged);
  assert.equal(r.body.thread_id,undefined);
  assert.deepEqual(audit.questions,[]);
  assert.deepEqual(audit.chats,[]);
});
test('Guest, unprivileged Auth, AAL1 and revoked MFA cannot open old conversations',async()=>{
  for (const headers of [{},ordinaryAuth,singleFactor]) await denyAll(headers,id(123));
  fail.mfa=true;
  await denyAll(admin,id(123));
});
test('No automatic personal saves for evaluation, missing or non-boolean save flags',async()=>{
  for (const save_history of [false,undefined,'true',1,null]) {
    const r=await ask(alice.header,{save_history});
    assert.equal(r.code,200);
    assert.equal(r.body.thread_id,undefined);
  }
  assert.deepEqual(audit.chats,[]);
});
test('Failed ownership lookup cannot start another conversation',async()=>{
  const thread=await create(alice.header);
  const before=structuredClone(saved);
  fail.threads=true;
  const r=await ask(alice.header,{thread_id:thread,save_history:true});
  assert.equal(r.code,503);
  assert.deepEqual(saved,before);
});
test('A lingering second account does not select either personal or admin history',async()=>{
  const a=await create(alice.header);
  const b=await create(admin);
  for (const other of [ordinaryAuth,admin]) {
    const header={...alice.header,...other};
    const session=await call(header,'session');
    assert.equal(session.body.history_allowed,false);
    assert.equal(session.body.history_kind,'locked');
    await denyAll(header,a);
    await denyAll(header,b);
    const r=await ask(header,forged);
    assert.equal(r.body.thread_id,undefined);
  }
  assert.equal(saved.threads.length,2);
});
test('Logout between usage check and save rejects even a valid earlier request',async()=>{
  const a=await create(alice.header);
  const before=structuredClone(saved);
  fail.onBurst=()=>verified.delete(key(alice));
  const r=await ask(alice.header,{thread_id:a,save_history:true});
  assert.equal(r.code,401);
  assert.equal(r.body.thread_id,undefined);
  assert.equal(r.body.answer,undefined);
  assert.deepEqual(saved,before);
});
test('Owner, level and credential class are rechecked after generating an answer',async()=>{
  for (const change of [{memberId:id(6)},{level:2},{authKind:'shared',memberId:null}]) {
    verified.set(key(alice),structuredClone(alice.row));
    fail.onBurst=()=>Object.assign(verified.get(key(alice)),change);
    const r=await ask(alice.header,{save_history:true});
    assert.equal(r.code,401);
    assert.equal(r.body.thread_id,undefined);
    assert.deepEqual(audit.chats,[]);
  }
});
test('Nested school lookup and its outage path never log a shared question',async()=>{
  for (const isOutage of [false,true]) {
    fail.schools=isOutage;
    const r=await ask(shared.header,{question:'해강초 조퇴 구두보고 있어?',save_history:true});
    assert.equal(r.code,isOutage?503:200);
    if (!isOutage) assert.equal(r.body.status,'clarify');
    assert.equal(r.body.thread_id,undefined);
    assert.deepEqual(audit.questions,[]);
    assert.deepEqual(audit.chats,[]);
  }
  assert.ok(audit.schools>=2);
});
test('Administrator MFA revocation during generation also prevents saving',async()=>{
  fail.onBurst=()=>{fail.mfa=true;};
  const r=await ask(admin,{save_history:true});
  assert.equal(r.code,401);
  assert.deepEqual(audit.chats,[]);
});
