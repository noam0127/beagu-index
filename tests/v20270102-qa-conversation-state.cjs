'use strict';
/*
 * 2027-01-02 로컬 후보(v2.02.46) — 웹 school-qa/index 볼리 멀티턴 conversation_state 저장·전송 계약.
 *  (네트워크·브라우저 없이 정적 계약 + 합성 DOM VM 동작 시험)
 *  - 응답 data.conversation_state(객체·비배열)에서 허용 6키만 골라 lastConversationState로 저장
 *    (레벨·회원번호·이름·자유서술 등 허용 밖 키는 버림 — 방어적 sanitize).
 *  - 같은 대화의 다음 질문 전송 시 body.conversation_state로 함께 보낸다(기존 plan_context=context 유지).
 *  - 응답이 오류·비정상(키 없음·타입 불일치·배열·허용 키 없음)이면 조용히 null, 다음 질문엔 상태 없이 plan_context만.
 *  - 새 대화(startNewConversation)·초기화·세션 전환/로그아웃·페이지 재로드 시 null.
 *  - 6턴 history 제한과 별개로 상태는 최신 1개만 유지.
 *  - index.html·school-qa.html 인라인 앱은 글자 하나까지 같은 계약을 유지한다.
 * usage: node tests/v20270102-qa-conversation-state.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const scriptOf = (html) => html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1];
let passed = 0;
const check = (name, cond, extra) => { if (!cond) throw new Error(name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 500))); passed += 1; };

const schoolQa = read('school-qa.html');
const indexHtml = read('index.html');
const schoolScript = scriptOf(schoolQa);
const indexScriptRaw = scriptOf(indexHtml);
const indexScript = indexScriptRaw.replace(' (school-qa.html과 같은 계약)', '');

// ── 1. 정적 계약 — 두 페이지 ─────────────────────────────────────────────────────────────────────
const STATE_KEYS = ['region', 'school_level', 'year', 'metric_id', 'size_type_filter', 'prev_response_type'];
for (const [file, script] of [['school-qa.html', schoolScript], ['index.html', indexScript]]) {
  check(file + ': lastConversationState 선언 + 6키 화이트리스트', script.includes('let lastConversationState = null;') &&
    script.includes('const CONVERSATION_STATE_KEYS = ["region", "school_level", "year", "metric_id", "size_type_filter", "prev_response_type"];'));
  check(file + ': sanitizeConversationState·rememberConversationState 정의', script.includes('function sanitizeConversationState(raw) {') &&
    script.includes('function rememberConversationState(status, data) {'));
  check(file + ': allowlist 밖 키는 순회 대상이 아니다(6키만 순회)', script.includes('for (const key of CONVERSATION_STATE_KEYS) {'));
  const iContext = script.indexOf('if (lastPlanContext) askPayload.context = lastPlanContext;');
  const iState = script.indexOf('if (lastConversationState) askPayload.conversation_state = { ...lastConversationState };');
  const iPrev = script.indexOf('if (lastAskedQuestion) askPayload.previous_question = lastAskedQuestion;');
  check(file + ': ask payload — context 다음·previous_question 앞에 conversation_state', iContext > 0 && iState > iContext && iPrev > iState);
  check(file + ': 응답 직후 이번 응답 기준으로만 상태를 기억한다(invalid_thread_id 분기 뒤·syncUserLevel 앞)', (() => {
    const iThread = script.indexOf('if (askPayload.thread_id && (status === 404 || (status === 400 && data?.error === "invalid_thread_id"))) {');
    const iRemember = script.indexOf('if (!session.ambiguous) rememberConversationState(status, data);');
    const iSync = script.indexOf('syncUserLevel(data);', iThread);
    return iThread > 0 && iRemember > iThread && iSync > iRemember;
  })());
  check(file + ': clearConversation 이 lastConversationState도 비운다(기존 lastPlanContext·lastAskedQuestion 인접 유지)', (() => {
    const m = script.match(/function clearConversation\(\) \{[\s\S]*?resetChatContextMemory\(\);\n  lastConversationState = null;/);
    const legacy = /function clearConversation\(\) \{[\s\S]*?lastPlanContext = null;\n  lastAskedQuestion = "";/.test(script);
    return !!m && legacy;
  })());
}
check('index.html·school-qa.html 인라인 앱 완전 동기', indexScript === schoolScript);
// 볼리 병합(js/school-qa-core.mjs)에 QUERY_STATE_KEYS가 들어오면 같은 6키여야 한다.
{
  const core = read('js/school-qa-core.mjs');
  const m = core.match(/export const QUERY_STATE_KEYS = Object\.freeze\(\[([^\]]*)\]\);/);
  if (m) {
    const coreKeys = m[1].split(',').map((s) => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
    check('js/school-qa-core.mjs QUERY_STATE_KEYS 와 웹 화이트리스트 6키 일치', JSON.stringify(coreKeys) === JSON.stringify(STATE_KEYS), coreKeys);
  }
}

// ── 2. VM 동작 시험 — 합성 DOM + 가짜 Edge ───────────────────────────────────────────────────────
const authScript = read('js/beagu-participation-auth-v2.js');

async function scenario(name, test, { query = '', user = 'anon' } = {}) {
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
      this.hidden = false;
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
    append(...nodes) { this.children.push(...nodes); for (const node of nodes) if (node.id) elements.set(node.id, node); }
    remove() {}
    focus() { documentStub.activeElement = this; }
    matches() { return false; }
    closest() { return null; }
    set innerHTML(value) { for (const [, id] of String(value).matchAll(/id="([^"]+)"/g)) elementFor(id); }
    hasAttribute(k) { return Object.hasOwn(this.attrs, k); }
    removeAttribute(k) { delete this.attrs[k]; }
    contains(node) { return this.children.includes(node); }
    scrollIntoView() {}
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
    querySelector(sel) {
      if (sel.startsWith('#')) return elements.get(sel.slice(1));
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
          if ((wantClass && classes.includes(wantClass)) || (wantTag && child.tagName === wantTag)) out.push(child);
          visit(child);
        }
      };
      visit(this);
      return out;
    }
  }
  const elements = new Map();
  const elementFor = (id) => { if (!elements.has(id)) elements.set(id, new El('div', id)); return elements.get(id); };
  const documentStub = {
    getElementById: id => id === 'beaguParticipationOverlay' ? elements.get(id) : elementFor(id),
    querySelector: (sel) => elementFor('query:' + sel),
    querySelectorAll: () => [],
    createElement: (tag) => new El(tag),
    addEventListener: (key, callback) => elementFor('doc').addEventListener(key, callback),
    activeElement: null,
    documentElement: Object.assign(new El('html'), { style: { setProperty() {} } }),
    body: new El('body'),
  };
  for (const id of ['history-panel', 'history-toggle', 'chat-view', 'limit-view']) elementFor(id).classList.add('hidden');
  elementFor('beaguLevelState').dataset.level = 'checking';
  const storage = new Map();
  const listeners = new Map();
  const window = {
    location: { href: 'https://qa.invalid/school-qa.html' + query },
    addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
    dispatchEvent(event) { for (const fn of listeners.get(event.type) || []) fn(event); },
    confirm: () => true,
  };
  const localStorage = {
    setItem: (key, value) => storage.set(key, value),
    getItem: key => storage.get(key) || null,
    removeItem: key => storage.delete(key),
  };
  const mock = window.mock = {
    user, calls: [], authRequests: [], askResponses: [],
    session: () => mock.user ? { access_token: mock.user, user: { id: mock.user, is_anonymous: mock.user === 'anon' } } : null,
    change(next) { mock.user = next; mock.changed?.(next ? 'SIGNED_IN' : 'SIGNED_OUT', mock.session()); },
  };
  window.supabaseClient = { auth: {
    getSession: async () => ({ data: { session: mock.session() } }),
    getUser: async token => ({ data: { user: { id: token } } }),
    onAuthStateChange: callback => { mock.changed = callback; },
  } };
  window.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    const action = body.action;
    const x = options.headers['X-Beagu-Session'];
    if (url.endsWith('/beagu-level-api')) return Response.json({ token: x, level: 0, authKind: 'public' });
    assert.match(url, /beagu-school-qa-v1$/);
    mock.calls.push({ ...body, x });
    if (action === 'session') {
      return { status: 200, json: async () => ({
        status: 'ok', user_level: 0, auth_kind: 'public', remaining: 5, limit: 5,
        history_allowed: false, history_kind: 'locked', history_expires_at: null,
      }) };
    }
    if (action === 'ask') {
      const next = mock.askResponses.shift() || { status: 200, data: { status: 'answered', intent: 'interpretation', message: 'answer-default' } };
      const status = next.status || 200;
      const data = Object.assign({ status: 'answered', user_level: 0, auth_kind: 'public', remaining: 5, limit: 5 }, next.data || {});
      return { status, json: async () => data };
    }
    return { status: 200, json: async () => ({ status: 'ok' }) };
  };

  const ctx = vm.createContext({
    window, document: documentStub, localStorage, URL, Intl, AbortController,
    Event, CustomEvent, crypto: require('node:crypto').webcrypto, sessionStorage: { setItem() {}, removeItem() {} },
    setTimeout: (fn, n) => n > 1000 ? setTimeout(fn, n).unref() : setTimeout(fn, n), clearTimeout,
    fetch: window.fetch, supabaseClient: window.supabaseClient, mock: window.mock,
    PageTransitionEvent: class { constructor(type, args) { this.type = type; Object.assign(this, args); } },
  });
  const run = (fn, value) => vm.runInContext('(' + fn.toString() + ')(' + JSON.stringify(value) + ')', ctx);
  documentStub.querySelector = (selector) => selector.startsWith('#') ? elementFor(selector.slice(1)) : elementFor('history-list').querySelectorAll(selector)[0];
  const waitForFn = async (fn, value) => {
    for (let i = 0; i < 200; ++i) { if (run(fn, value)) return; await new Promise(resolve => setTimeout(resolve, 2)); }
    throw new Error('condition timed out');
  };
  const page = {
    evaluate: async (fn, value) => { const result = await run(fn, value); return result === undefined ? undefined : JSON.parse(JSON.stringify(result)); },
    waitForFn,
    waitForVisible: (id) => waitForFn((target) => !document.getElementById(target).classList.contains('hidden'), id),
  };

  try {
    vm.runInContext(schoolScript, ctx, { filename: 'school-qa.html' });
    vm.runInContext(authScript, ctx, { filename: 'beagu-participation-auth-v2.js' });
    await page.waitForVisible('chat-view');
    await test(page, mock);
    passed += 1;
    console.log('PASS ' + name);
  } catch (error) {
    console.error('FAIL ' + name + ' :: ' + (error && error.message || error));
    throw error;
  }
}

const ask = (p, text) => p.evaluate((q) => submitQuestion(q), text);
const asks = (p) => p.evaluate(() => mock.calls.filter((c) => c.action === 'ask'));
const state = (p) => p.evaluate(() => lastConversationState);
const reset = (p) => p.evaluate(() => startNewConversation());
const sortedKeys = (obj) => Object.keys(obj || {}).sort();

const SIX = { region: '서울특별시', school_level: '초등', year: 2025, metric_id: 'q_alpha', size_type_filter: '소규모', prev_response_type: 'answered_ratio' };
const PLAN1 = { intent: 'ratio', questionKey: 'q_alpha', year: 2025, sido: '서울특별시' };

(async () => {
  await scenario('turn1 응답의 conversation_state 6키만 저장·turn2에 context와 함께 전송(레벨·회원번호·이름·자유서술 제거)', async (p, mock) => {
    mock.askResponses.push(
      { data: { status: 'answered', intent: 'ratio', message: '첫 답변', plan_context: PLAN1,
        conversation_state: { ...SIX, level: 2, member_number: 'SCPPG82YL8', name: '홍길동', free_text: '자유서술 원문 텍스트' } } },
      { data: { status: 'answered', intent: 'interpretation', message: '둘째 답변', plan_context: { intent: 'interpretation', topic: 'topic-2' },
        conversation_state: { region: '부산광역시', school_level: '초등', year: 2024, metric_id: 'q_beta', prev_response_type: 'answered_ratio' } } },
    );
    await ask(p, '합성 질문 1');
    let calls = await asks(p);
    check('첫 질문에는 conversation_state 없음', calls.length === 1 && !('conversation_state' in calls[0]) && !('context' in calls[0]), calls[0]);
    check('첫 응답 뒤 최신 상태 1개 저장', JSON.stringify(await state(p)) === JSON.stringify(SIX), await state(p));

    await ask(p, '합성 질문 2');
    calls = await asks(p);
    const second = calls[1];
    check('둘째 질문에 conversation_state(6키만) 전송', JSON.stringify(sortedKeys(second.conversation_state)) === JSON.stringify(sortedKeys(SIX)) &&
      JSON.stringify(second.conversation_state) === JSON.stringify(SIX), second.conversation_state);
    check('허용 밖 키(level·member_number·name·free_text) 미전송 — 정확히 6키만', JSON.stringify(sortedKeys(second.conversation_state)) === JSON.stringify([...STATE_KEYS].sort()) &&
      Object.keys(second.conversation_state).length === 6 && !/SCPPG82YL8|홍길동|자유서술/.test(JSON.stringify(second.conversation_state)), second.conversation_state);
    check('기존 plan_context(context) 전송 유지', JSON.stringify(second.context) === JSON.stringify(PLAN1), second.context);
    check('previous_question 유지', second.previous_question === '합성 질문 1', second.previous_question);
    check('둘째 응답의 상태로 최신 1개 교체(빠진 키는 클라이언트가 임의 병합하지 않음)', JSON.stringify(await state(p)) ===
      JSON.stringify({ region: '부산광역시', school_level: '초등', year: 2024, metric_id: 'q_beta', prev_response_type: 'answered_ratio' }), await state(p));

    const secondState = await state(p);
    await ask(p, '합성 질문 3');
    calls = await asks(p);
    check('셋째 질문은 둘째 응답 상태를 전송', JSON.stringify(calls[2].conversation_state) === JSON.stringify(secondState), calls[2].conversation_state);
  });

  await scenario('키 없는 정상 응답이면 상태를 조용히 null 처리·다음 질문은 plan_context만', async (p, mock) => {
    mock.askResponses.push(
      { data: { status: 'answered', intent: 'ratio', message: '답1', plan_context: PLAN1, conversation_state: { ...SIX } } },
      { data: { status: 'answered', intent: 'interpretation', message: '답2', plan_context: { intent: 'interpretation', topic: 'no-state' } } },
      { data: { status: 'answered', intent: 'interpretation', message: '답3', plan_context: { intent: 'interpretation', topic: 'still-none' } } },
    );
    await ask(p, '합성 질문 1');
    check('첫 응답 상태 저장', await state(p) !== null);
    await ask(p, '합성 질문 2');
    check('conversation_state 없는 응답 → null', await state(p) === null, await state(p));
    await ask(p, '합성 질문 3');
    const calls = await asks(p);
    check('셋째 질문에 conversation_state 없음·context는 유지', !('conversation_state' in calls[2]) &&
      JSON.stringify(calls[2].context) === JSON.stringify({ intent: 'interpretation', topic: 'no-state' }), calls[2]);
  });

  await scenario('비정상 conversation_state(배열·문자열·허용 키 없음·타입 불일치)는 null/키별 폐기', async (p, mock) => {
    mock.askResponses.push(
      { data: { status: 'answered', intent: 'ratio', message: '답1', plan_context: PLAN1, conversation_state: { ...SIX } } },
      { data: { status: 'answered', intent: 'interpretation', message: '답2', plan_context: { intent: 'interpretation' }, conversation_state: ['서울특별시'] } },
      { data: { status: 'answered', intent: 'interpretation', message: '답3', plan_context: { intent: 'interpretation' }, conversation_state: 'region=서울특별시' } },
      { data: { status: 'answered', intent: 'interpretation', message: '답4', plan_context: { intent: 'interpretation' }, conversation_state: { level: 2, member_number: 'SCPPG82YL8', name: '홍길동', free_text: '자유서술' } } },
      { data: { status: 'answered', intent: 'interpretation', message: '답5', plan_context: { intent: 'interpretation' },
        conversation_state: { region: '서울특별시', year: '2025', metric_id: 'q_good', size_type_filter: '알수없음', prev_response_type: 'answered_ratio', school_level: '초등' } } },
      { data: { status: 'answered', intent: 'interpretation', message: '답6', plan_context: { intent: 'interpretation' }, conversation_state: null } },
    );
    await ask(p, '합성 질문 1');
    check('기준 상태 저장', await state(p) !== null);
    await ask(p, '합성 질문 2');
    check('배열 conversation_state → null', await state(p) === null, await state(p));
    await ask(p, '합성 질문 3');
    check('문자열 conversation_state → null', await state(p) === null, await state(p));
    await ask(p, '합성 질문 4');
    check('허용 6키가 하나도 없는 객체 → null', await state(p) === null, await state(p));
    let calls = await asks(p);
    check('그 다음 질문들엔 conversation_state 없음(context만)', !('conversation_state' in calls[2]) && !('conversation_state' in calls[3]) && !!calls[3].context, calls[3]);
    await ask(p, '합성 질문 5');
    const partial = await state(p);
    check('타입 불일치 키(year 문자열·모르는 필터)는 버리고 유효 키만 유지', JSON.stringify(partial) ===
      JSON.stringify({ region: '서울특별시', school_level: '초등', metric_id: 'q_good', prev_response_type: 'answered_ratio' }), partial);
    await ask(p, '합성 질문 6');
    calls = await asks(p);
    check('유효 키만 다음 질문에 전송', JSON.stringify(calls[5].conversation_state) === JSON.stringify(partial), calls[5].conversation_state);
    check('null conversation_state → null', await state(p) === null);
  });

  await scenario('오류 응답(403 level_required·burst_limited)은 상태를 비우고 대화는 유지', async (p, mock) => {
    mock.askResponses.push(
      { data: { status: 'answered', intent: 'ratio', message: '답1', plan_context: PLAN1, conversation_state: { ...SIX } } },
      { status: 403, data: { error: 'level_required', message: 'Lv.2 이상에서 열려요.', required_level: 2,
        conversation_state: { region: '서울특별시' } } },
      { status: 200, data: { status: 'burst_limited', message: '질문이 너무 빠릅니다.', conversation_state: { region: '서울특별시' } } },
      { status: 200, data: { status: 'answered', intent: 'interpretation', message: '답4', plan_context: { intent: 'interpretation' } } },
    );
    await ask(p, '합성 질문 1');
    check('첫 응답 상태 저장', await state(p) !== null);
    await ask(p, '합성 질문 2');
    check('403 오류 응답의 conversation_state는 쓰지 않고 null', await state(p) === null, await state(p));
    await ask(p, '합성 질문 3');
    check('burst_limited 오류 응답도 null', await state(p) === null, await state(p));
    await ask(p, '합성 질문 4');
    const calls = await asks(p);
    check('오류 뒤 질문엔 conversation_state 없음', !('conversation_state' in calls[2]) && !('conversation_state' in calls[3]), calls.map(c => Object.keys(c)));
    check('오류 뒤에도 대화는 이어서 질문 가능', calls.length === 4 && calls[3].previous_question === '합성 질문 3', calls[3].previous_question);
  });

  await scenario('새 대화(startNewConversation) 시 상태를 비운다', async (p, mock) => {
    mock.askResponses.push(
      { data: { status: 'answered', intent: 'ratio', message: '답1', plan_context: PLAN1, conversation_state: { ...SIX } } },
      { data: { status: 'answered', intent: 'interpretation', message: '답2', plan_context: { intent: 'interpretation' } } },
    );
    await ask(p, '합성 질문 1');
    check('상태 저장됨', await state(p) !== null);
    await reset(p);
    check('새 대화 → lastConversationState null', await state(p) === null, await state(p));
    await ask(p, '새 대화 첫 질문');
    const calls = await asks(p);
    check('새 대화 첫 질문엔 conversation_state·context 없음', !('conversation_state' in calls[1]) && !('context' in calls[1]), calls[1]);
  });

  await scenario('세션 전환(로그아웃→재입장) 시 상태를 비운다', async (p, mock) => {
    mock.askResponses.push(
      { data: { status: 'answered', intent: 'ratio', message: '답1', plan_context: PLAN1, conversation_state: { ...SIX } } },
      { data: { status: 'answered', intent: 'interpretation', message: '답2', plan_context: { intent: 'interpretation' } } },
    );
    await ask(p, '합성 질문 1');
    check('전환 전 상태 저장', await state(p) !== null);
    await p.evaluate(() => mock.change(null));
    await p.waitForFn(() => document.getElementById('chat-view').classList.contains('hidden'));
    check('로그아웃 직후 상태 null', await state(p) === null, await state(p));
    await p.evaluate(() => mock.change('anon'));
    await p.waitForVisible('chat-view');
    check('재입장 후에도 상태 null', await state(p) === null, await state(p));
    await ask(p, '전환 뒤 질문');
    const calls = await asks(p);
    check('전환 뒤 첫 질문엔 conversation_state 없음', !('conversation_state' in calls[1]), calls[1]);
  });

  await scenario('6턴 history 제한과 별개로 conversation_state는 최신 1개 유지', async (p, mock) => {
    for (let i = 1; i <= 8; i += 1) {
      mock.askResponses.push({ data: { status: 'answered', intent: 'ratio', message: '답' + i, plan_context: { intent: 'ratio', questionKey: 'q' + i, year: 2025 },
        conversation_state: { region: '서울특별시', school_level: '초등', year: 2025, metric_id: 'q' + i, prev_response_type: 'answered_ratio' } } });
    }
    for (let i = 1; i <= 8; i += 1) await ask(p, '합성 질문 ' + i);
    const calls = await asks(p);
    check('8턴째 질문 history는 6턴 상한', calls.length === 8 && calls[7].history.length === 6, calls[7].history.length);
    check('8턴째 질문에도 conversation_state는 최신 1개(직전 응답 q7)', JSON.stringify(calls[7].conversation_state) ===
      JSON.stringify({ region: '서울특별시', school_level: '초등', year: 2025, metric_id: 'q7', prev_response_type: 'answered_ratio' }), calls[7].conversation_state);
    check('응답 뒤 상태는 최신 1개(q8)', (await state(p)).metric_id === 'q8');
  });

  console.log(`PASS v20270102 qa conversation_state contract (${passed} checks)`);
})().catch((error) => { console.error(error && error.stack || error); process.exitCode = 1; });
