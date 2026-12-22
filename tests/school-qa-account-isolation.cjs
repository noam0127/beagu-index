'use strict';
// Run with node tests/school-qa-account-isolation.cjs. Inline script + synthetic DOM.
// Only synthetic sessions and messages. No network, production users, or quota changes.
const vm = require('node:vm');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'school-qa.html'), 'utf8');
const authScript = fs.readFileSync(path.join(__dirname,'..','js','beagu-participation-auth-v2.js'),'utf8');
assert.match(html,/src="js\/beagu-participation-auth-v2.js\?/);
assert.match(html,/href="levels.html#beaguLevelState"/);
assert.match(html,/id="history-get-code"[^>]+href="\/go\/survey\/"/);
// The page also carries a small inline menu script; the QA app is the
// inline script that wires the history toggle.
const script = html.split('<script>').slice(1).map(part=>part.split('</script>')[0])
  .find(part=>part.includes('historyToggle'));

async function scenario(name, test, { query = '', code = '', user = 'A', contract = {}, blocked = false } = {}) {
  // Small DOM stub mirrored from tests/school-qa-render-v20127.cjs.
  class ClassList {
    constructor() { this.set = new Set(); }
    add(...items) { for (const item of items) this.set.add(item); }
    remove(...items) { for (const item of items) this.set.delete(item); }
    toggle(item, force) {
      if (force === undefined) { if (this.set.has(item)) this.set.delete(item); else this.set.add(item); }
      else if (force) this.set.add(item);
      else this.set.delete(item);
    }
    contains(item) { return this.set.has(item); }
  }

  class El {
    constructor(tag, id) {
      this.tagName = String(tag || 'div').toUpperCase();
      this.id = id || '';
      this.children = [];
      this._text = '';
      this.className = '';
      this.dataset = {};
      this.style = { setProperty() {}, transform: '' };
      this.classList = new ClassList();
      this.listeners = {};
      this.attrs = {};
      this.value = '';
      this.disabled = false;
      this.offsetHeight = 0;
      this.scrollHeight = 0;
      this.scrollTop = 0;
      this.href = '';
      this.title = '';
      this.type = '';
    }
    set textContent(v) { this._text = String(v); this.children = []; }
    get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
    appendChild(child) { this.children.push(child); return child; }
    append(...nodes) {
      this.children.push(...nodes);
      for (const node of nodes) if (node.id) elements.set(node.id,node);
    }
    remove() {}
    focus() { documentStub.activeElement = this; }
    matches() { return false; }
    closest() { return null; }
    set innerHTML(value) {
      // Parse the ids in the real authentication modal, without running inline HTML.
      for (const [,id] of value.matchAll(/id="([^"]+)"/g)) elementFor(id);
    }
    hasAttribute(k) { return Object.hasOwn(this.attrs,k); }
    removeAttribute(k) { delete this.attrs[k]; }
    contains(node) { return this.children.includes(node); }
    scrollIntoView() {}
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
    querySelector(sel) {
      if(sel.startsWith('#')) return elements.get(sel.slice(1));
      const found = this.querySelectorAll(sel)[0];
      if (found) return found;
      const stub = new El('div');
      this[`__qs_${sel}`] ||= stub;
      return this[`__qs_${sel}`];
    }
    querySelectorAll(sel) {
      const out = [];
      const wantClass = sel.startsWith('.') ? sel.slice(1) : null;
      const wantTag = !wantClass && !sel.startsWith('[') ? sel.toUpperCase() : null;
      const visit = (node) => {
        for (const child of node.children) {
          const classes = String(child.className || '').split(/\s+/).filter(Boolean);
          if ((wantClass && classes.includes(wantClass)) ||
              (wantTag && child.tagName === wantTag) ||
              (wantClass === null && wantTag === null && sel === 'a' && child.tagName === 'A')) out.push(child);
          visit(child);
        }
      };
      visit(this);
      return out;
    }
  }

  const elements = new Map();
  const elementFor = (id) => {
    if (!elements.has(id)) elements.set(id, new El('div', id));
    return elements.get(id);
  };
  const documentStub = {
    getElementById: id => id === 'beaguParticipationOverlay' ? elements.get(id) : elementFor(id),
    querySelector: (sel) => elementFor('query:' + sel),
    querySelectorAll: () => [],
    createElement: (tag) => new El(tag),
    addEventListener: (key, callback) => elementFor("doc").addEventListener(key, callback),
    activeElement: null,
    documentElement: Object.assign(new El('html'), { style: { setProperty() {} } }),
    body: new El('body'),
  };


  for (const id of ['history-panel','history-toggle','chat-view','limit-view']) elementFor(id).classList.add('hidden');
  elementFor('beaguLevelState').dataset.level='checking';
  const storage = new Map();
  const listeners = new Map();
  const window = {
    location:{href:'https://qa.invalid/school-qa.html'+query},
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
    dispatchEvent(event) { for (const fn of listeners.get(event.type) || []) fn(event); },
    confirm: () => true
  };
  const localStorage = {
    setItem: (key,value) => storage.set(key,value), getItem: key => storage.get(key) || null,
    removeItem: key => storage.delete(key)
  };
  class PageTransitionEvent { constructor(type, args) { this.type=type; Object.assign(this,args); } }
  const setup = ({code, user}) => {
    if (code) localStorage.setItem('beagu-level-session-v1', code);
    const mock = window.mock = {
      user, calls: [], pause: '', release: null, failure: null,
      session: () => mock.user ? {access_token: mock.user, user:{id:mock.user, is_anonymous:mock.user==='anon'}} : null,
      change(next) {
        mock.user = next;
        mock.changed?.(next ? 'SIGNED_IN' : 'SIGNED_OUT', mock.session());
      }
    };
    window.supabaseClient = { auth: {
      getSession: async () => ({data:{session:mock.session()}}),
      getUser: async token => ({data:{user:{id:token}}}),
      onAuthStateChange: callback => { mock.changed = callback; }
    }};
    mock.authRequests=[];
    window.fetch = async (url, options) => {
      const body = JSON.parse(options.body);
      const id = (options.headers.Authorization || '').slice(7) || 'guest';
      const action = body.action;
      const x = options.headers['X-Beagu-Session'];
      if (url.endsWith('/beagu-member-v1')) {
        assert.equal(action,'issue_lv1');
        return Response.json({available:true,level:1,code:'M4K7Q2X9T8',promoted:false,created:true,
          token:'a'.repeat(64),memberId:'00000000-0000-4000-8000-000000000001'});
      }
      if (url.endsWith('/beagu-level-api')) {
        mock.authRequests.push({ action, x });
        const who = action==='login' ? (body.code==='my-new-code' ? 'a'.repeat(64) : 'f'.repeat(64)) : x;
        const personal = who==='a'.repeat(64);
        return Response.json({
          token: who, level:who==='shared2'?2:1, authKind:personal?'personal':'shared',
          memberId:personal?'00000000-0000-4000-8000-000000000001':null,
        });
      }
      assert.match(url,/beagu-school-qa-v1$/);
      if (['list_threads','get_thread','delete_thread'].includes(action))
        assert.equal(body.history_client,'separate-sessions-v1');
      mock.calls.push({ ...body, id, code:x });
      if (mock.pause === action) {
        mock.pause = '';
        // Intentionally ignore abort to simulate an already queued response.
        await new Promise(resolve => { mock.release = resolve; });
      }
      const status = mock.failure || 200;
      mock.failure = null;
      let data = { status:'ok', user_level:1, auth_kind:'session', remaining:10, limit:15 };
      if (action === 'session') {
        const personal = x && (x.startsWith('personal-') || x==='a'.repeat(64));
        const admin = !x && ['A','B'].includes(id);
        Object.assign(data,{
          history_allowed: Boolean(personal||admin),
          history_kind:personal?'personal':x?'shared':admin?'admin':'locked',
          auth_kind:admin?'admin':x?'session':'public',
          history_expires_at:personal?new Date(Date.now()+3600000).toISOString():null,
          ...contract
        });
      }
      if (action === 'list_threads') data.threads = [{id, title:'title-' + id}];
      if (action === 'get_thread') {
        data.thread = {id};
        data.messages = [{role:'user',content:'message-' + id}];
      }
      if (action === 'ask') Object.assign(data, {
        status:'answered', intent:'interpretation', message:'answer-' + id, thread_id:id,
        plan_context: {topic:'context-' + id}
      });
      return {status, json:async () => status === 200 ? data : {status:'auth_required'}};
    };
  };
  setup({code,user});
  const ctx = vm.createContext({
    window, document: documentStub, localStorage, PageTransitionEvent, URL, Intl, AbortController,
    Event, CustomEvent, crypto:require('node:crypto').webcrypto, sessionStorage:{setItem(){},removeItem(){}},
    setTimeout:(fn,n) => n>1000 ? setTimeout(fn,n).unref() : setTimeout(fn,n), clearTimeout, mock:window.mock, fetch:window.fetch, supabaseClient:window.supabaseClient
  });
  const run = (fn, value) => vm.runInContext('(' + fn.toString() + ')(' + JSON.stringify(value) + ')',ctx);
  const select = selector => selector.startsWith('#') ? elementFor(selector.slice(1)) : elementFor('history-list').querySelectorAll(selector)[0];
  documentStub.querySelector = select;
  const wait = async fn => {
    for (let i=0; i<80; ++i) {
      if (fn()) return;
      await new Promise(resolve => setTimeout(resolve,2));
    }
    throw Error('condition timed out');
  };
  const page = {
    evaluate: async (fn, value) => {
      const result = await run(fn,value);
      return result === undefined ? undefined : JSON.parse(JSON.stringify(result));
    },
    waitForFunction: (fn, value) => wait(() => run(fn,value)),
    waitForSelector: selector => wait(() => select(selector) && !select(selector).classList.contains('hidden')),
    isVisible: selector => !select(selector).classList.contains('hidden'),
    click: selector => {
      const target = select(selector);
      assert.ok(target && !target.classList.contains('hidden'), selector + ' missing');
      for (const fn of target.listeners.click || []) fn({target,preventDefault(){}});
    },
    submit: async selector => {
      const target = select(selector);
      assert.ok(target && !target.hidden && target.listeners.submit);
      await Promise.all(target.listeners.submit.map(fn=>fn({target,preventDefault(){}})));
    },
    fill: (selector, value) => { select(selector).value = value; },
    visibility(hidden) {
      documentStub.hidden = hidden;
      for (const fn of elementFor('doc').listeners.visibilitychange || []) fn();
    },
    storageChange(key,value) {
      if (value === null) localStorage.removeItem(key); else localStorage.setItem(key,value);
      window.dispatchEvent({type:'storage',key,storageArea:localStorage});
    }
  };
  try {
    vm.runInContext(script,ctx,{filename:'school-qa.html'});
    vm.runInContext(authScript,ctx,{filename:'beagu-participation-auth-v2.js'});
    if (blocked) await page.waitForFunction(()=>document.querySelector('#locked-message').textContent.includes('보호 설정'));
    else await page.waitForSelector('#chat-view');
    await test(page);
    console.log('PASS', name);
  } catch (error) {
    process.exitCode = 1;
    console.error('FAIL', name, error.message.slice(0, 270));
  }
}

const openList = async (p, id = 'A') => {
  await p.click('#history-toggle');
  await p.waitForFunction(id => document.querySelector('.history-title')?.textContent === 'title-' + id, id);
};
const openThread = async p => {
  await openList(p);
  await p.click('.history-open-btn');
  await p.waitForFunction(() => document.querySelector('#messages').textContent.includes('message-A'));
};
const finish = p => p.evaluate(async () => { mock.release(); await new Promise(resolve => setTimeout(resolve, 20)); });
const state = p => p.evaluate(() => ({
  messages: document.querySelector('#messages').textContent,
  title: document.querySelector('#history-list').textContent,
  draft: document.querySelector('#question').value,
  thread: currentThreadId,
  context: lastPlanContext
}));
const blank = {messages:'',title:'',draft:'',thread:null,context:null};
const switchTo = async (p, id) => {
  await p.evaluate(id => mock.change(id), id);
  await p.waitForSelector('#chat-view');
};
const isLocked = p => p.evaluate(() => document.querySelector('#history-toggle').dataset.locked === 'true');
const ask = p => p.evaluate(() => submitQuestion('synthetic'));
const lastAsk = p => p.evaluate(() => mock.calls.filter(call => call.action === 'ask').at(-1));

(async () => {
    await scenario('logout clears conversation, history DOM, follow-up and draft', async p => {
      await openThread(p);
      await ask(p);
      await p.fill('#question', 'draft-A');
      await switchTo(p, null);
      assert.deepEqual(await state(p), blank);
      assert.equal(await isLocked(p),true);
    });
    await scenario('same account can open its conversation and continue', async p => {
      await openThread(p); await ask(p);
      const request = await lastAsk(p);
      assert.equal(request.thread_id, 'A');
      assert.equal(request.save_history, true);
      assert.match((await state(p)).messages, /answer-A/);
    });
    await scenario('delayed list after account switch', async p => {
      await p.evaluate(() => { mock.pause = 'list_threads'; });
      await p.click('#history-toggle');
      await p.waitForFunction(() => !!mock.release);
      await switchTo(p, 'B'); await finish(p);
      assert.deepEqual(await state(p), blank);
      await openList(p, 'B');
      assert.doesNotMatch((await state(p)).title, /title-A/);
    });
    await scenario('delayed thread after account switch', async p => {
      await openList(p);
      await p.evaluate(() => { mock.pause = 'get_thread'; });
      await p.click('.history-open-btn');
      await p.waitForFunction(() => !!mock.release);
      await switchTo(p, 'B'); await finish(p);
      assert.deepEqual(await state(p), blank);
    });
    await scenario('late answer cannot reach B or seed the next question', async p => {
      await p.evaluate(() => { mock.pause='ask'; void submitQuestion('draft-A'); });
      await p.waitForFunction(() => !!mock.release);
      await switchTo(p, 'B'); await finish(p);
      assert.deepEqual(await state(p), blank);
      await ask(p);
      const request = await lastAsk(p);
      assert.equal(request.id,'B'); assert.equal(request.thread_id,undefined); assert.equal(request.context,undefined);
    });
    await scenario('silent credential change blocks submission before dispatch', async p => {
      await openThread(p);
      await p.evaluate(() => { mock.user = 'B'; });
      await ask(p);
      assert.equal(await lastAsk(p),undefined);
      assert.deepEqual(await state(p), blank);
    });
    await scenario('account change in a second tab and a lingering Auth login', async p => {
      await openThread(p);
      p.storageChange('beagu-level-session-v1','different');
      await p.waitForFunction(() => document.querySelector('#history-toggle').dataset.locked === 'true');
      assert.deepEqual(await state(p), blank);
      await p.waitForSelector('#chat-view');
      p.storageChange('beagu-level-session-v1',null);
      await p.waitForFunction(() => mock.calls.filter(c => c.action === 'session').length >= 3);
      assert.equal(await isLocked(p),true);
    });
    await scenario('shared password suppresses an unrelated admin Bearer and never saves', async p => {
      await ask(p); await ask(p);
      const request = await lastAsk(p);
      assert.equal(request.id,'guest'); assert.equal(request.code,'shared');
      assert.equal(request.save_history,false); assert.equal(request.thread_id,undefined);
      assert.equal((await state(p)).thread,null);
      assert.equal(await isLocked(p),true);
      assert.equal(await p.isVisible('#history-toggle'),true);
      await p.click('#history-toggle');
      assert.equal(await p.isVisible('#history-gate'),true);
      assert.match(await p.evaluate(()=>document.querySelector('#history-gate-copy').textContent),/공통비밀번호/);
      assert.match(await p.evaluate(()=>document.querySelector('#notice-bar').textContent),/저장하지 않/);
      const calls=await p.evaluate(()=>mock.calls);
      assert.ok(calls.every(c=>['session','ask'].includes(c.action) && c.code==='shared' && c.id==='guest'));
    }, {code:'shared'});
    await scenario('evaluation flag disables account history and preserves auth', async p => {
      await ask(p); await ask(p);
      const request = await lastAsk(p);
      assert.equal(request.id,'A'); assert.equal(request.save_history,false); assert.equal(request.thread_id,undefined);
      assert.equal(await isLocked(p),true);
      assert.equal(await p.evaluate(() => mock.calls.some(c => c.action === 'list_threads')), false);
    }, {query:'?qa_eval=1'});
    for (const status of [401,403]) await scenario('history denial clears everything ' + status, async p => {
      await openThread(p);
      await p.evaluate(code => { mock.failure = code; },status);
      await p.click('#history-toggle');
      await p.waitForSelector('#locked-view');
      assert.deepEqual(await state(p),blank);
    });
    await scenario('back-forward cache does not restore message state', async p => {
      await openThread(p);
      await p.evaluate(() => {
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted:true }));
        mock.user = 'B';
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted:true }));
      });
      await p.waitForSelector('#chat-view');
      assert.deepEqual(await state(p),blank);
    });
    await scenario('anonymous Auth session cannot restore private history', async p => {
      await ask(p);
      assert.equal((await lastAsk(p)).save_history,false);
      assert.equal(await isLocked(p),true);
    }, {user:'anon'});
    await scenario('a missing conversation is cleared without retransmitting its content', async p => {
      await openThread(p);
      await p.evaluate(() => { mock.failure = 404; });
      await ask(p);
      const after = await state(p);
      assert.doesNotMatch(after.messages, /message-A|synthetic/);
      assert.equal(after.thread,null);
      assert.equal(after.context,null);
      assert.equal(await p.evaluate(() => mock.calls.filter(c => c.action === 'ask').length), 1);
      await ask(p);
      assert.equal((await lastAsk(p)).thread_id,undefined);
    });
    await scenario('a stale delete result cannot clear a new account’s list', async p => {
      await openList(p);
      await p.evaluate(() => { mock.pause = 'delete_thread'; });
      await p.click('.history-delete');
      await p.waitForFunction(() => !!mock.release);
      await switchTo(p,'B'); await openList(p,'B'); await finish(p);
      assert.match((await state(p)).title,/title-B/);
      assert.doesNotMatch((await state(p)).title,/title-A/);
      assert.equal(await p.evaluate(() => mock.calls.filter(c=>c.action==='delete_thread').length),1);
      assert.equal(await p.evaluate(() => mock.calls.find(c=>c.action==='delete_thread').id),'A');
    });
    await scenario('changed credentials during a hidden tab are checked before redisplay', async p => {
      await openThread(p);
      p.visibility(true);
      assert.equal(await p.evaluate(() => document.body.classList.contains('qa-rechecking')),true);
      await p.evaluate(() => { mock.user='B'; });
      p.visibility(false);
      await p.waitForFunction(() => !document.body.classList.contains('qa-rechecking'));
      await p.waitForSelector('#chat-view');
      assert.deepEqual(await state(p),blank);
    });

    await scenario('shared2 common Lv.2 session is guided to a personal code, then switches', async p => {
      await ask(p);
      await p.click('#history-toggle');
      await p.click('#history-auth');
      await p.waitForFunction(()=>document.querySelector('#beaguParticipationOverlay').hidden===false &&
        document.querySelector('#beaguParticipationForm').hidden===false);
      await p.fill('#beaguParticipationCode','another-common-code');
      await p.submit('#beaguParticipationForm');
      await p.waitForFunction(()=>document.querySelector('#beaguParticipationMessage').textContent.length>0);
      assert.match(await p.evaluate(()=>document.querySelector('#beaguParticipationMessage').textContent),/개인참여코드/);
      assert.equal(await p.evaluate(()=>localStorage.getItem('beagu-level-session-v1')),'shared2');
      await p.fill('#beaguParticipationCode','my-new-code');
      await p.submit('#beaguParticipationForm');
      await p.waitForFunction(()=>document.querySelector('#history-toggle').dataset.locked==='false');
      assert.deepEqual(await state(p),blank);
    },{code:'shared2'});
    for (const code of ['shared']) await scenario(code+' unified dialog issues personal Lv.1 from common password, drops old chat', async p => {
      await ask(p);
      await p.click('#history-toggle');
      await p.click('#history-auth');
      await p.waitForFunction(()=>document.querySelector('#beaguParticipationOverlay').hidden===false &&
        document.querySelector('#beaguParticipationForm').hidden===false);
      assert.equal(await p.evaluate(()=>document.querySelector('#beaguParticipationTitle').textContent),'참여코드');
      await p.fill('#beaguParticipationCode','another-common-code');
      await p.submit('#beaguParticipationForm');
      await p.waitForFunction(()=>document.querySelector('#history-toggle').dataset.locked==='false');
      assert.deepEqual(await state(p),blank);
      await ask(p);
      const request=await lastAsk(p);
      assert.equal(request.code,'a'.repeat(64)); assert.equal(request.id,'guest');
      assert.equal(request.save_history,true);
      assert.equal(request.context,undefined); assert.equal(request.thread_id,undefined);
      await openList(p,'guest');
      const list=await p.evaluate(()=>mock.calls.at(-1));
      assert.equal(list.action,'list_threads'); assert.equal(list.id,'guest'); assert.equal(list.code,request.code);
      assert.ok(await p.evaluate(()=>mock.calls.every(c => !JSON.stringify(c).includes('another-common-code'))));
    },{code});
    await scenario('guest sees a lock and authentication link, no history requests', async p => {
      await p.click('#history-toggle'); await p.click('#history-auth');
      assert.equal(await p.evaluate(()=>document.querySelector('#beaguParticipationOverlay').hidden),false);
      assert.equal(await p.evaluate(()=>document.querySelector('#beaguParticipationForm').hidden),false);
      assert.deepEqual(await p.evaluate(()=>mock.calls.map(c=>c.action)),['session']);
    },{user:null});
    await scenario('personal session sends X only, including retrieval and deletion', async p => {
      await openList(p,'guest');
      await p.click('.history-open-btn');
      await p.waitForFunction(()=>currentThreadId==='guest');
      await ask(p);
      await openList(p,'guest');
      await p.click('.history-delete');
      await p.waitForFunction(()=>currentThreadId===null);
      const calls=await p.evaluate(()=>mock.calls);
      assert.ok(calls.every(c=>c.code==='personal-A'&&c.id==='guest'));
      assert.deepEqual(calls.map(c=>c.action),['session','list_threads','get_thread','ask','list_threads','delete_thread']);
    },{code:'personal-A'});
    await scenario('late personal response discarded on a switch to shared password', async p => {
      await p.evaluate(()=>{ mock.pause='ask'; void submitQuestion('new'); });
      await p.waitForFunction(()=>!!mock.release);
      p.storageChange('beagu-level-session-v1','shared');
      await p.waitForSelector('#chat-view');
      await finish(p);
      assert.deepEqual(await state(p),blank);
      await ask(p);
      const r=await lastAsk(p);
      assert.equal(r.save_history,false); assert.equal(r.thread_id,undefined); assert.equal(r.context,undefined);
    },{code:'personal-A'});
    await scenario('personal Lv0 key is isolated from a shared password', async p=>{
      p.storageChange('beagu-member-login-session-v2','personal-B');
      await p.waitForSelector('#chat-view');
      await ask(p);
      assert.equal((await lastAsk(p)).save_history,true);
      p.storageChange('beagu-level-session-v1','shared');
      await p.waitForSelector('#chat-view');
      assert.equal(await isLocked(p),true);
      assert.deepEqual(await state(p),blank);
    },{user:null});
    for(const contract of [
      {history_allowed:false},{history_kind:'shared'},
      {history_expires_at:null},
      {history_expires_at:'2020-01-01T00:00:00Z'}, {session_invalid:true},
    ]) await scenario('denies unverified or inconsistent session '+JSON.stringify(contract), async p=>{
      assert.equal(await isLocked(p),true);
      await p.click('#history-toggle');
      assert.ok(await p.evaluate(()=>mock.calls.every(c=>c.action==='session')));
      await ask(p);
      assert.equal((await lastAsk(p)).save_history,false);
    },{code:'personal-A',contract});

    for (const contract of [{history_allowed:'true'},{history_kind:'admin',auth_kind:'admin'}, {history_allowed:null,history_kind:null}]) {
      await scenario('stale server cannot log a shared question '+JSON.stringify(contract), async p=>{
        assert.equal(await isLocked(p),true);
        await ask(p);
        assert.ok(await p.evaluate(()=>mock.calls.every(c=>c.action==='session')));
      }, {code:'shared',contract,blocked:true});
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
