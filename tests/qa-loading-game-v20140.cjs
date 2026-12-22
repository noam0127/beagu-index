'use strict';
/*
 * v2.01.40 school-qa.html — 실사용자 질문 예시 6개, 간결한 시작 화면·남은 질문 배지,
 * 「답을 2초 넘게 기다리면 나타나는 로딩 패널 + 배구공 토스」 계약 검증.
 * VM DOM 스텁과 지연된 합성 응답만 쓴다. 실제 서버·네트워크·한도는 건드리지 않는다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'school-qa.html'), 'utf8');
const match = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
assert.ok(match, 'school-qa.html inline script found');
const script = match[1];

// ---------------------------------------------------------------------------
// 1) 정적 계약 — 문구·예시·접근성·금지 문자열
// ---------------------------------------------------------------------------
const EXPECTED_EXAMPLES = [
  '부산 거제초는 어떤 학교야?',
  '2026년 강원도는 배구지수 몇 위야?',
  '부산 초등학교들은 조퇴할 때 교감에게 말해야 해?',
  '배구점수가 높으면 어떤 성향이야?',
  '서울에서 내게 맞는 학교 추천해줘',
  '2026년 문항은 아직이야?',
];
{
  const block = html.match(/<div class="examples" id="examples">([\s\S]*?)<\/div>/);
  assert.ok(block, 'examples block found');
  const examples = [...block[1].matchAll(/<button type="button">([^<]+)<\/button>/g)].map((m) => m[1]);
  assert.deepEqual(examples, EXPECTED_EXAMPLES, 'six polished real-visitor example questions');
  for (const old of ['2025년 부산 토요근무 비율 알려줘', '부산 해강초 어디 있어?', '강원도의 학교들',
    '제주 한라초에 친목회가 있어?', '2025년 서울 수업시수 비율 알려줘', '배구지수 레벨은 어떻게 올려?']) {
    assert.ok(!block[1].includes(old), 'old example removed: ' + old);
  }
  assert.ok(html.includes('placeholder="부산 거제초는 어떤 학교야?"'), 'placeholder is one of the examples');
  assert.ok(html.includes('<p class="welcome-line">무엇이 궁금하세요?</p>'), 'single short welcome line');
  assert.doesNotMatch(html, /welcome-mark|welcome-title|welcome-sub|login-hint/, 'welcome icon・title・long copy removed');
  assert.ok(html.includes('<h1 class="sr-only">학교정보 Q&amp;A</h1>'), 'screen-reader heading kept');
  assert.ok(html.includes('id="remaining-badge" class="remaining-pill" role="status" aria-label="오늘 남은 질문 확인 중" title="오늘 남은 질문 확인 중">확인 중…</span>'), 'compact remaining badge');
  assert.ok(html.includes('질문 한도는 매일 한국 시간(KST) 자정에 초기화됩니다.'), 'reset time kept in the notice sheet');
  assert.ok(html.includes('id="loading-game" class="loading-game hidden"'), 'loading panel hidden by default');
  assert.ok(html.includes('id="toss-stage" class="toss-stage"'), 'toss stage exists');
  assert.ok(html.includes('aria-label="배구공 튀기기 · 누르면 공이 위로 튀어요"'), 'toss button has an accessible name');
  assert.ok(/id="toss-stage"[\s\S]*?aria-describedby="toss-hint"/.test(html), 'toss button described by sr-only hint');
  assert.ok(html.includes('<span class="sr-only" id="toss-hint">'), 'sr-only game hint exists');
  assert.ok(html.includes('@media (prefers-reduced-motion: reduce)'), 'reduced-motion stylesheet rule');
  assert.ok(html.includes('beagu-qa-toss-best-v1'), 'best record storage key');
  assert.doesNotMatch(script, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, 'no HTML string sinks');
  assert.match(script, /function beginLoadingGame\(pending\)/, 'beginLoadingGame defined');
  assert.match(script, /function endLoadingGame\(\)/, 'endLoadingGame defined');
  assert.match(script, /const LOADING_GAME_DELAY_MS = 2000;/, 'loading panel delay is 2 seconds');
}

// ---------------------------------------------------------------------------
// 2) VM 실행 — 2초 지연 표시·응답 즉시 숨김·배구공 토스 카운트·저장
// ---------------------------------------------------------------------------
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
    this.parent = null;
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
    this.clientHeight = 0;
    this.href = '';
    this.title = '';
    this.type = '';
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  appendChild(child) { child.parent = this; this.children.push(child); return child; }
  append(...nodes) { for (const node of nodes) { if (node) node.parent = this; this.children.push(node); } }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  focus() {}
  scrollIntoView() {}
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); }
  removeAttribute(k) { delete this.attrs[k]; }
  contains(node) { return this.children.includes(node); }
  matches() { return false; }
  closest() { return null; }
  querySelector(sel) {
    const found = this.querySelectorAll(sel)[0];
    if (found) return found;
    this[`__qs_${sel}`] ||= new El('div');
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

const SESSION = { status: 'ok', user_level: 0, level: 0, auth_kind: 'public', remaining: 5, limit: 5, resets_at: null };
const ANSWER = {
  status: 'answered', intent: 'interpretation', message: '합성 답변입니다.',
  ai_level: 'smart', auth_kind: 'public', remaining: 4, limit: 5, user_level: 0,
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const wait = async (fn, label) => {
  for (let i = 0; i < 200; i++) { if (fn()) return; await sleep(5); }
  throw new Error('timeout: ' + label);
};

function createPage({ seed = {}, reduced = false } = {}) {
  const elements = new Map();
  const elementFor = (id) => {
    if (!elements.has(id)) elements.set(id, new El('div', id));
    return elements.get(id);
  };
  const documentStub = {
    getElementById: elementFor,
    querySelector: (sel) => elementFor('query:' + sel),
    querySelectorAll: () => [],
    createElement: (tag) => new El(tag),
    addEventListener() {},
    activeElement: null,
    documentElement: Object.assign(new El('html'), { style: { setProperty() {} } }),
    body: new El('body'),
  };
  for (const id of ['history-panel', 'history-toggle', 'chat-view', 'limit-view', 'loading-game']) {
    elementFor(id).classList.add('hidden');
  }
  const storage = new Map(Object.entries(seed));
  const localStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => { storage.set(key, String(value)); },
    removeItem: (key) => { storage.delete(key); },
  };
  let answer = null; // 지연 응답 제어
  const fetchStub = async (url, options) => {
    const body = JSON.parse(options.body || '{}');
    if (body.action === 'session') return { status: 200, json: async () => SESSION };
    return new Promise((resolve) => {
      answer = () => resolve({ status: 200, json: async () => ANSWER });
    });
  };
  const context = vm.createContext({
    document: documentStub,
    window: { location: { href: 'https://qa.invalid/school-qa.html' }, addEventListener() {}, dispatchEvent() {}, confirm: () => true },
    localStorage,
    fetch: fetchStub,
    console,
    setTimeout,
    clearTimeout,
    URL,
    Intl,
    ...(reduced ? { matchMedia: () => ({ matches: true }) } : {}),
  });
  vm.runInContext(script, context, { filename: 'school-qa.html' });
  const el = (id) => elementFor(id);
  const tapToss = (times = 1) => {
    const stage = el('toss-stage');
    for (let i = 0; i < times; i++) {
      for (const fn of stage.listeners.click || []) fn({ preventDefault() {} });
    }
  };
  const ask = (text) => {
    const promise = vm.runInContext('submitQuestion(' + JSON.stringify(text) + ')', context);
    return { promise, answer: () => { assert.ok(answer, 'deferred answer exists'); const fn = answer; answer = null; fn(); } };
  };
  const value = (expr) => vm.runInContext(expr, context);
  return { el, tapToss, ask, value, storage };
}

let passed = 0;
const check = (ok, label) => { assert.ok(ok, label); passed++; };

async function main() {
  // 시나리오 A — 2초 전 응답, 2초 뒤 응답, 토스 카운트·저장, 느린 문구 전환
  {
    const page = createPage();
    const { el, tapToss, ask, value, storage } = page;
    await wait(() => !el('chat-view').classList.contains('hidden'), 'chat view opened');
    await wait(() => el('remaining-badge').textContent === '오늘 5/5', 'compact remaining badge');
    check(el('remaining-badge').title === '오늘 남은 질문 5회 / 5회 · 자정 KST 초기화', 'full limit detail kept in title');
    check(el('remaining-badge').attrs['aria-label'] === '오늘 남은 질문 5회 / 5회 · 자정 KST 초기화', 'full limit detail kept in aria-label');
    check(el('ai-level-button-label').textContent === '자세히', 'short AI level label');
    check(el('ai-level-button').attrs['aria-label'] === 'AI 수준: 자세한 답변 · 눌러서 바꾸기', 'full AI level aria-label kept');
    check(el('notice-bar').textContent === '대화 저장 꺼짐 · 질문은 서비스 개선에 활용', 'short notice bar');
    check(el('loading-game').classList.contains('hidden'), 'loading panel hidden at start');

    // A1) 2초 안에 답이 오면 로딩 패널이 뜨지 않는다.
    const fast = ask('빠른 질문');
    await sleep(350);
    check(el('loading-game').classList.contains('hidden'), 'panel stays hidden before 2 seconds');
    fast.answer();
    await fast.promise;
    await sleep(30);
    check(el('loading-game').classList.contains('hidden'), 'fast answer never shows panel');
    check(el('messages').textContent.includes('빠른 질문') && el('messages').textContent.includes('합성 답변입니다.'), 'fast answer rendered');
    check(!el('messages').children.some((c) => c.classList.contains('pending')), 'pending bubble removed after answer');

    // A2) 2초를 넘기면 패널이 뜨고, 응답이 오면 바로 사라진다.
    const slow = ask('느린 질문');
    await sleep(1300);
    check(el('loading-game').classList.contains('hidden'), 'panel still hidden at 1.3 seconds');
    await sleep(900); // 총 약 2.2초
    check(!el('loading-game').classList.contains('hidden'), 'panel shown after 2 seconds');
    check(el('loading-status').textContent === '답을 생각하는 중…', 'initial loading copy');
    const pendingBubble = el('messages').children.at(-1);
    check(pendingBubble.classList.contains('pending') && pendingBubble.classList.contains('hidden'), 'pending bubble hidden behind panel');

    tapToss(3);
    check(el('toss-score').textContent === '터치 3 · 최고 3', 'taps counted and best updated');
    check(storage.get('beagu-qa-toss-best-v1') === '3', 'best record saved to localStorage');
    check(value('tossRunning') === true, 'toss loop starts on tap');
    await sleep(60);
    check(String(el('toss-ball').style.transform).startsWith('translateY(-'), 'ball moves up while tapped');

    await sleep(3400); // 패널 표시 후 약 3.5초
    check(el('loading-status').textContent === '좋은 대답을 위해 고민 중이에요…', 'slow loading copy after delay');
    check(el('toss-score').textContent === '터치 0 · 최고 3', 'round resets after the ball falls');
    check(storage.get('beagu-qa-toss-best-v1') === '3', 'best record survives round reset');

    slow.answer();
    await slow.promise;
    await sleep(20);
    check(el('loading-game').classList.contains('hidden'), 'panel hidden immediately on answer');
    check(value('tossRunning') === false, 'toss loop stopped on answer');
    check(value('loadingTimer') === null && value('loadingSlowTimer') === null, 'loading timers cleared on answer');
    check(el('messages').textContent.includes('느린 질문') && el('messages').textContent.includes('합성 답변입니다.'), 'slow answer rendered');

    // A3) 다음 질문에서도 최고 기록이 이어진다.
    const next = ask('다음 질문');
    await sleep(2200);
    check(!el('loading-game').classList.contains('hidden'), 'panel shown again for the next slow question');
    check(el('toss-score').textContent === '터치 0 · 최고 3', 'best record carried to the next panel');
    tapToss(5);
    check(el('toss-score').textContent === '터치 5 · 최고 5', 'new best saved');
    check(storage.get('beagu-qa-toss-best-v1') === '5', 'new best stored');
    next.answer();
    await next.promise;
    await sleep(20);
    check(el('loading-game').classList.contains('hidden'), 'panel hidden after next answer');
  }

  // 시나리오 B — 저장된 최고 기록 복원 + prefers-reduced-motion(애니메이션 없이 카운트)
  {
    const page = createPage({ seed: { 'beagu-qa-toss-best-v1': '7' }, reduced: true });
    const { el, tapToss, ask, value } = page;
    await wait(() => !el('chat-view').classList.contains('hidden'), 'reduced chat view opened');
    check(el('toss-score').textContent === '터치 0 · 최고 7', 'stored best record restored on load');
    const asked = ask('움직임 줄임 질문');
    await sleep(2200);
    check(!el('loading-game').classList.contains('hidden'), 'panel shown in reduced motion');
    tapToss(2);
    check(el('toss-score').textContent === '터치 2 · 최고 7', 'reduced motion still counts taps');
    check(value('tossRunning') === false, 'no animation loop in reduced motion');
    check(el('toss-ball').style.transform === 'translateY(0px)', 'ball stays still in reduced motion');
    asked.answer();
    await asked.promise;
    await sleep(20);
    check(el('loading-game').classList.contains('hidden'), 'panel hidden after reduced motion answer');
  }

  console.log('PASS: school-qa.html v2.01.40 examples·compact UI·loading toss game contract (' + passed + ' checks)');
}

main().catch((error) => { console.error('FAIL', error); process.exit(1); });
