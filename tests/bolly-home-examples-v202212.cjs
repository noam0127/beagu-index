'use strict';
const { inlineAppsInSync } = require('./helpers/inline-app-sync.cjs');
/*
 * v2.02.12 홈 예시 질문 — 랜덤 회전 + 데이터 경로 계약 검증 (v2.02.16 갱신)
 * (브라우저·네트워크 없음, 정적 + VM)
 *  · index.html·school-qa.html 인라인 앱: 홈 예시 칩을 Supabase 공개 테이블
 *    public.bolly_home_examples_v1(활성 행)에서 불러오고, 웹 재배포 없이 질문을 바꿀 수 있는 경로.
 *  · 방문·새로고침마다 비율(학교1·전보1·안내2·이용법1·지역3)은 지키고 문항·순서는 무작위.
 *  · 항상 보이는 고정 회원증 2개(pinned) + 회전 8개 = 10개.
 *  · Supabase 실패 → data/bolly-home-examples-v1.json → 코드 기본 목록 순으로 폴백.
 *  · v2.02.16: 클라이언트는 승인된 원천(supabase·json·fallback)만 신뢰하고 브라우저 저장소
 *    목록은 그리지 않는다. 학교 이름 차단 목록은 코드에 두지 않는다(서버 DB CHECK·게시 전 검증).
 *    HTML 문자열 주입 없음.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const pages = ['index.html', 'school-qa.html'];
let passed = 0;
const check = (name, cond, extra) => { assert.ok(cond, name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); passed += 1; };

const dataDoc = JSON.parse(read('data/bolly-home-examples-v1.json'));
const dataItems = dataDoc.items;
const SYNTHETIC_SCHOOL = '가온초';
function hasEscapedHangul(text) {
  for (const m of String(text).matchAll(/\\u([0-9a-fA-F]{4})/g)) {
    const code = parseInt(m[1], 16);
    if (code >= 0xAC00 && code <= 0xD7A3) return true;
  }
  for (const m of String(text).matchAll(/\\u\{([0-9a-fA-F]+)\}/g)) {
    const code = parseInt(m[1], 16);
    if (code >= 0xAC00 && code <= 0xDFFF) return true;
  }
  return false;
}
const schoolTokens = (text) => [...new Set(String(text).match(/[가-힣]{1,12}(?:초등학교|초교|초)/g) || [])];
const approvedSchoolTokens = new Set();
for (const it of dataItems) if (it.kind === 'school') for (const tok of schoolTokens(it.label + ' ' + it.question)) approvedSchoolTokens.add(tok);
const PLAN = { school: 1, transfer: 1, tip: 2, guide: 1, region: 3 };

// ── 1. 정적 계약: 두 기본대화 페이지 ─────────────────────────────────────────
for (const file of pages) {
  const html = read(file);
  const m = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
  check(file + ' inline app found', !!m);
  const js = m[1];
  for (const token of [
    'const HOME_EXAMPLES_API = "https://snvzwrexuqavnfvzgxqj.supabase.co/rest/v1/bolly_home_examples_v1?select=id,kind,label,question,pinned,sort_order&active=eq.true&order=sort_order.asc,id.asc";',
    'const HOME_EXAMPLES_DATA_URL = "data/bolly-home-examples-v1.json?v=20261225-v202212";',
    'const HOME_EXAMPLE_PLAN = [["school", 1], ["transfer", 1], ["tip", 2], ["guide", 1], ["region", 3]];',
    'const HOME_EXAMPLE_SOURCES = ["supabase", "json", "fallback"];',
    'function normalizeHomeExamples(raw)', 'function pickHomeExampleChips(items)', 'function applyHomeExamples(raw, source, force)',
    'function fetchHomeExamplesJson(url, options, timeoutMs)',
    'async function refreshHomeExamples()', 'function homeExampleRandomIndex(max)',
    'crypto.getRandomValues(buf)', 'apikey: SUPABASE_PUBLISHABLE_KEY', 'credentials: "omit", cache: "no-store"',
    'dataset.exampleSource = source', 'host.dataset.exampleSource = source',
  ]) check(file + ' has ' + token.slice(0, 52), js.includes(token));
  check(file + ' old date-seeded chips removed', !js.includes('DAILY_CHIP_POOL') && !js.includes('renderDailyExamples') && !js.includes('DAILY_EXAMPLE_THEMES'));
  check(file + ' no html sinks in inline app', !/innerHTML|outerHTML|insertAdjacentHTML/.test(js));
  check(file + ' ratio plan kept', js.includes('HOME_EXAMPLE_PLAN.every(([kind, need]) => (pools[kind] || 0) >= need)'));
  check(file + ' no school-name blocklist symbol', !js.includes('BLOCKED_SCHOOLS'));
  check(file + ' no unicode-escaped Hangul in inline app', !hasEscapedHangul(js));
  check(file + ' no owner-relation comment', !/석담|개인 학교|본인 학교|내 학교/.test(js));
  check(file + ' no browser-storage example cache', !js.includes('beagu-bolly-home-examples-v1') && !js.includes('CachedHomeExamples'));
  check(file + ' source allowlist check in apply', js.includes('if (!HOME_EXAMPLE_SOURCES.includes(source)) return false;'));
  check(file + ' page school names stay in approved pool', schoolTokens(js).every((tok) => approvedSchoolTokens.has(tok)), schoolTokens(js));
  check(file + ' fallback chain order supabase -> json -> fallback', js.indexOf('applyHomeExamples(remote, "supabase", false)') > 0 &&
    js.indexOf('applyHomeExamples(remote, "supabase", false)') < js.indexOf('applyHomeExamples(local, "json", false)') &&
    js.indexOf('applyHomeExamples(local, "json", false)') < js.indexOf('return "fallback";'));
  check(file + ' same signature does not re-render', js.includes('if (!force && signature === homeExampleSignature) return true;'));
  check(file + ' boot draws from fallback then refreshes', js.includes('applyHomeExamples(HOME_EXAMPLE_FALLBACK_ITEMS, "fallback", true);\nrefreshHomeExamples();'));
}
// 두 페이지 인라인 앱 동기화
{
  // v2.02.45(지시 #69158): index.html 만 「오늘의 한 줄」 상자를 지워 school-qa.html 과 그 조각만큼 다르다 — 그 조각을 걷어 내고 나머지가 같은지 본다.
  check('index.html and school-qa.html inline apps stay in sync', inlineAppsInSync(read('index.html'), read('school-qa.html')));
}

// ── 2. 데이터 파일 계약 ─────────────────────────────────────────────────────
{
  check('data schema 1', dataDoc.schema === 1);
  check('data version v2.02.12', dataDoc.version === 'v2.02.12');
  check('data has 44 items', dataItems.length === 44, dataItems.length);
  const counts = {};
  for (const it of dataItems) counts[it.kind] = (counts[it.kind] || 0) + 1;
  check('data covers plan with room to rotate', Object.entries(PLAN).every(([k, n]) => (counts[k] || 0) > n), counts);
  check('data keeps pinned member chips', dataItems.filter((it) => it.pinned).length === 2 && dataItems.filter((it) => it.pinned).every((it) => it.kind === 'member'));
  check('data ids unique', new Set(dataItems.map((it) => it.id)).size === dataItems.length);
  check('data questions within length limits', dataItems.every((it) => it.label.length >= 1 && it.label.length <= 60 && it.question.length >= 1 && it.question.length <= 120));
  check('data school tokens equal approved pool', approvedSchoolTokens.size === 6 && schoolTokens(JSON.stringify(dataItems)).every((tok) => approvedSchoolTokens.has(tok)));
  check('data has no unicode-escaped Hangul', !hasEscapedHangul(read('data/bolly-home-examples-v1.json')));
  check('data carries no injected synthetic school', dataItems.every((it) => !it.label.includes(SYNTHETIC_SCHOOL) && !it.question.includes(SYNTHETIC_SCHOOL)));
  for (const it of dataItems) check('data item kind/label/question: ' + it.id, ['school', 'transfer', 'tip', 'guide', 'region', 'member'].includes(it.kind) && typeof it.label === 'string' && typeof it.question === 'string');
  const html = read('index.html');
  for (const it of dataItems) {
    check('embedded fallback carries ' + it.id, html.includes(JSON.stringify(it.label)) && html.includes(JSON.stringify(it.question)));
  }
}

// ── 3. VM: 랜덤 회전·비율·폴백·캐시 동작 ────────────────────────────────────
class ClassList {
  constructor() { this.set = new Set(); }
  add(...items) { for (const item of items) this.set.add(item); }
  remove(...items) { for (const item of items) this.set.delete(item); }
  toggle(item, force) {
    if (force === undefined) { if (this.set.has(item)) this.set.delete(item); else this.set.add(item); }
    else if (force) this.set.add(item); else this.set.delete(item);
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
    this.classList = new ClassList();
    this.style = { setProperty() {}, transform: '' };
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
    this.placeholder = '';
    this.removed = false;
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  appendChild(child) { child.parent = this; this.children.push(child); return child; }
  append(...nodes) { for (const node of nodes) this.appendChild(node); }
  insertBefore(node, ref) {
    const i = this.children.indexOf(ref);
    if (i < 0) return this.appendChild(node);
    node.parent = this; this.children.splice(i, 0, node); return node;
  }
  remove() { this.removed = true; if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  focus() {}
  contains(node) { return this.children.includes(node); }
  scrollIntoView() {}
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  querySelectorAll() { return []; }
  querySelector() { return null; }
}

function boot(fetchImpl, storageSeed) {
  const elements = new Map();
  const elementFor = (id) => { if (!elements.has(id)) elements.set(id, new El('div', id)); return elements.get(id); };
  const documentStub = {
    getElementById: elementFor,
    querySelector: (sel) => elementFor('query:' + sel),
    querySelectorAll: () => [],
    createElement: (tag) => new El(tag),
    createTextNode: (t) => ({ textContent: String(t) }),
    addEventListener() {},
    activeElement: null,
    documentElement: Object.assign(new El('html'), { style: { setProperty() {} } }),
    body: new El('body'),
  };
  const storage = new Map(Object.entries(storageSeed || {}));
  const calls = [];
  const fetchStub = (url, opts) => { calls.push({ url: String(url), opts: opts || {} }); return fetchImpl(String(url), opts || {}); };
  const windowStub = { addEventListener() {}, confirm: () => true, dispatchEvent() {}, location: { href: 'https://baeguindex.com/index.html', pathname: '/index.html', search: '' } };
  const context = vm.createContext({
    document: documentStub, window: windowStub,
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
    fetch: fetchStub, console, setTimeout, clearTimeout, Intl, URL, crypto: webcrypto,
    location: windowStub.location, navigator: { webdriver: false },
    SUPABASE_URL: 'https://snvzwrexuqavnfvzgxqj.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    Event: class Event { constructor(type) { this.type = type; } },
  });
  const script = read('index.html').match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1];
  vm.runInContext(script, context, { filename: 'index.html' });
  return { context, elementFor, storage, calls };
}

const okJson = (body) => Promise.resolve({ status: 200, ok: true, json: async () => body });
const failJson = (status) => Promise.resolve({ status: status || 500, ok: false, json: async () => ({}) });
const chipsOf = (host) => host.children.map((b) => ({ kind: b.dataset.kind, question: b.dataset.question, label: b.children[1] ? b.children[1].textContent : '', badge: b.children[0] ? b.children[0].textContent : '' }));
function rotatingCounts(chips) {
  const out = {};
  for (const c of chips) if (c.kind !== 'member') out[c.kind] = (out[c.kind] || 0) + 1;
  return out;
}
function samePlan(counts) {
  const keys = Object.keys(PLAN);
  const have = Object.keys(counts);
  return have.length === keys.length && keys.every((k) => counts[k] === PLAN[k]);
}

(async () => {
  // 3-1) 첫 방문: fetch 전에도 코드 기본 목록으로 10개(고정 2 + 회전 8)가 즉시 그려진다.
  {
    const { context, elementFor, calls } = boot(() => failJson(500));
    const host = elementFor('examples');
    const chips = chipsOf(host);
    check('boot renders 10 chips', chips.length === 10, chips.length);
    check('boot renders from fallback', host.dataset.exampleSource === 'fallback', host.dataset.exampleSource);
    check('pinned member chips first and fixed', chips[0].kind === 'member' && chips[0].question === '설문 후 받은 회원번호를 잊어버렸어' && chips[1].kind === 'member' && chips[1].question === '예전 참여코드는 아는데 회원번호를 모르겠어');
    check('boot ratio school1 transfer1 tip2 guide1 region3', samePlan(rotatingCounts(chips.slice(2))), rotatingCounts(chips.slice(2)));
    check('rotating chips all non-pinned from pool', chips.slice(2).every((c) => dataItems.some((it) => !it.pinned && it.kind === c.kind && it.question === c.question)));
    check('rotating chips unique', new Set(chips.slice(2).map((c) => c.kind + '|' + c.question)).size === 8);
    check('badges use kind labels', chips.every((c) => ({ school: '학교', transfer: '전보', tip: '안내', guide: '이용법', region: '지역', member: '회원증' })[c.kind] === c.badge), chips.map((c) => c.badge));
    await context.refreshHomeExamples();
    const restCall = calls.find((c) => c.url.includes('/rest/v1/bolly_home_examples_v1'));
    const jsonCall = calls.find((c) => c.url.includes('data/bolly-home-examples-v1.json'));
    check('supabase failure falls to json then keeps fallback when both fail', host.dataset.exampleSource === 'fallback' && !!restCall && !!jsonCall);
    check('supabase request carries apikey + no-store', restCall.opts.headers && restCall.opts.headers.apikey === 'sb_publishable_test' && restCall.opts.cache === 'no-store' && restCall.opts.credentials === 'omit');
  }

  // 3-2) Supabase 응답이 오면 그 목록으로 다시 고르고, 캐시에 남긴다.
  {
    const rows = dataItems.map((it) => ({ id: it.id, kind: it.kind, label: it.label, question: it.question, pinned: it.pinned, sort_order: it.sort_order }));
    const { context, elementFor, storage } = boot((url) => (url.includes('/rest/v1/bolly_home_examples_v1') ? okJson(rows) : failJson(404)));
    const host = elementFor('examples');
    const result = await context.refreshHomeExamples();
    check('supabase source used', result === 'supabase' && host.dataset.exampleSource === 'supabase', host.dataset.exampleSource);
    check('supabase list keeps ratio and 10 chips', host.children.length === 10 && samePlan(rotatingCounts(chipsOf(host).slice(2))));
    check('no browser-storage example cache written', ![...storage.keys()].some((k) => k.includes('home-examples')), [...storage.keys()]);
  }

  // 3-3) 브라우저 저장소에 남은 목록은 승인된 원천이 아니므로 그리지 않는다. 처음에는 기본 목록으로 그린다.
  {
    const stored = JSON.stringify({ savedAt: '2026-12-25T00:00:00.000Z', items: dataItems.map((it) => ({ kind: it.kind, label: it.label, question: it.question, pinned: it.pinned })) });
    const { elementFor } = boot(() => failJson(500), { 'beagu-bolly-home-examples-v1': stored });
    const host = elementFor('examples');
    check('stored browser list is ignored', host.dataset.exampleSource === 'fallback' && host.children.length === 10 && samePlan(rotatingCounts(chipsOf(host).slice(2))));
    const broken = boot(() => failJson(500), { 'beagu-bolly-home-examples-v1': '{not json' });
    check('broken storage still falls back to default list', broken.elementFor('examples').dataset.exampleSource === 'fallback' && broken.elementFor('examples').children.length === 10);
  }

  // 3-4) Supabase가 이상한 데이터(종류 부족·긴 문장·임의 주입)를 줘도 비율이 깨지지 않는다.
  {
    const bad = [
      { kind: 'school', label: SYNTHETIC_SCHOOL + '는 어떤 학교야?', question: SYNTHETIC_SCHOOL + '는 어떤 학교야?', pinned: false },
      { kind: 'school', label: '해강초는 어떤 학교야?', question: '해강초는 어떤 학교야?', pinned: false },
      { kind: 'transfer', label: '전보 전에 꼭 봐야 할 지표가 뭐야?', question: '전보 전에 꼭 봐야 할 지표가 뭐야?', pinned: false },
      { kind: 'tip', label: '배구지수 높으면 좋은 학교인가요?', question: '배구지수 높으면 좋은 학교인가요?', pinned: false },
      { kind: 'bogus', label: '이상한 종류', question: '이상한 종류 질문', pinned: false },
      { kind: 'guide', label: 'x'.repeat(61), question: '배구지수 어떻게 사용해요?', pinned: false },
      { kind: 'region', label: '2025 서울 조퇴보고 비율', question: '2025년 서울 조퇴 구두보고 비율 알려줘', pinned: false },
    ];
    const { context, elementFor } = boot(() => failJson(500));
    const host = elementFor('examples');
    const badDoc = { items: bad };
    const slow = () => Promise.resolve({ status: 200, ok: true, json: async () => badDoc });
    const ctx2 = boot((url) => (url.includes('/rest/v1/bolly_home_examples_v1') ? slow() : failJson(404)));
    const res = await ctx2.context.refreshHomeExamples();
    check('invalid supabase list ignored (json fail -> fallback)', res === 'fallback' && ctx2.elementFor('examples').dataset.exampleSource === 'fallback');
    check('ratio holds after invalid list', ctx2.elementFor('examples').children.length === 10 && samePlan(rotatingCounts(chipsOf(ctx2.elementFor('examples')).slice(2))));
    check('normalize rejects short list', context.normalizeHomeExamples(bad) === null);
    const withSynthetic = dataItems.concat([{ kind: 'school', label: SYNTHETIC_SCHOOL + '는 어떤 학교야?', question: SYNTHETIC_SCHOOL + '는 어떤 학교야?' }, { kind: 'tip', label: 'x'.repeat(99), question: '질문' }]);
    const filtered = context.normalizeHomeExamples(withSynthetic);
    check('normalize keeps generic validation only: drops overlong label', filtered.length === 45 && filtered.every((it) => it.label.length <= 60 && it.question.length <= 120));
    check('applyHomeExamples refuses invalid data', context.applyHomeExamples([{ kind: 'school', label: 'a', question: 'b' }], 'fallback', true) === false);
    check('applyHomeExamples refuses non-approved source', context.applyHomeExamples(dataItems, 'cache', true) === false && context.applyHomeExamples(withSynthetic, 'injected', true) === false);
    check('applyHomeExamples keeps previous chips after refusal', host.children.length === 10);
  }

  // 3-5) 방문·새로고침마다 랜덤: 강제로 다시 그리면 문항·순서가 달라진다. 비율은 매번 같다.
  {
    const { context, elementFor } = boot(() => failJson(500));
    const host = elementFor('examples');
    const signatures = new Set();
    const schoolPicks = new Set();
    const regionPicks = new Set();
    const orders = new Set();
    for (let i = 0; i < 120; i += 1) {
      context.applyHomeExamples(dataItems, 'fallback', true);
      const chips = chipsOf(host);
      check('ratio every draw #' + i, samePlan(rotatingCounts(chips.slice(2))), rotatingCounts(chips.slice(2)));
      signatures.add(chips.map((c) => c.kind + '|' + c.question).join('>'));
      orders.add(chips.slice(2).map((c) => c.kind).join('>'));
      chips.slice(2).filter((c) => c.kind === 'school').forEach((c) => schoolPicks.add(c.question));
      chips.slice(2).filter((c) => c.kind === 'region').forEach((c) => regionPicks.add(c.question));
    }
    check('random draws produce many different chip sets', signatures.size >= 30, signatures.size);
    check('random draws shuffle kind order', orders.size >= 10, orders.size);
    check('random draws vary school', schoolPicks.size >= 4, schoolPicks.size);
    check('random draws vary region', regionPicks.size >= 10, regionPicks.size);
    // 같은 내용을 force 없이 다시 적용하면 다시 그리지 않는다(화면 깜빡임 없음)
    const beforeChildren = host.children.slice();
    context.applyHomeExamples(dataItems, 'supabase', false);
    check('same data does not re-render', host.children.length === 10 && host.children.every((c, i) => c === beforeChildren[i]) && host.dataset.exampleSource === 'supabase');
    context.applyHomeExamples(dataItems, 'supabase', true);
    check('force re-renders with new random pick', host.children.length === 10);
  }

  // 3-6) 새 질문이 데이터에 추가되면 코드 재배포 없이 바로 후보가 된다.
  {
    const extra = dataItems.concat([{ kind: 'tip', label: '새로 넣은 안내 질문', question: '새로 넣은 안내 질문이에요?' }]);
    const { context, elementFor } = boot((url) => (url.includes('/rest/v1/bolly_home_examples_v1') ? okJson(extra) : failJson(404)));
    await context.refreshHomeExamples();
    const host = elementFor('examples');
    let seen = 0;
    for (let i = 0; i < 160; i += 1) {
      context.applyHomeExamples(extra, 'supabase', true);
      if (chipsOf(host).slice(2).some((c) => c.question === '새로 넣은 안내 질문이에요?')) seen += 1;
    }
    check('added row joins rotation without redeploy', seen > 0, seen);
  }

  // 3-7) 데이터 JSON 만 쓸 수 있을 때( supabase 실패 )는 JSON 목록을 쓴다.
  {
    const { context, elementFor } = boot((url) => (url.includes('/rest/v1/') ? failJson(503) : okJson(dataDoc)));
    const res = await context.refreshHomeExamples();
    check('json data file is second fallback', res === 'json' && elementFor('examples').dataset.exampleSource === 'json' && elementFor('examples').children.length === 10);
  }

  // 3-8) 승인된 원천이 아니면 어떤 목록도 그리지 않는다. 주입한 학교 맞춤 예시(합성 가온초)는 화면에 뜨지 않는다.
  {
    const { context, elementFor } = boot(() => failJson(500));
    const host = elementFor('examples');
    const before = host.children.slice();
    const injected = dataItems.map((it) => ({ ...it })).concat([{ kind: 'school', label: SYNTHETIC_SCHOOL + '는 어떤 학교야?', question: SYNTHETIC_SCHOOL + '는 어떤 학교야?' }]);
    check('injected source is refused', context.applyHomeExamples(injected, 'cache', true) === false && context.applyHomeExamples(injected, 'local', true) === false && context.applyHomeExamples(injected, undefined, true) === false);
    check('refused injection leaves chips unchanged', host.children.length === 10 && host.children.every((c, i) => c === before[i]));
    for (let i = 0; i < 40; i += 1) {
      context.applyHomeExamples(dataItems, 'fallback', true);
      const text = chipsOf(host).map((c) => c.label + ' ' + c.question).join(' ');
      check('rendered chips only use approved school names #' + i, schoolTokens(text).every((tok) => approvedSchoolTokens.has(tok)) && !text.includes(SYNTHETIC_SCHOOL));
    }
  }

  console.log('PASS: bolly home examples v2.02.12/v2.02.16 (' + passed + ' checks)');
})().catch((err) => { console.error(err); process.exit(1); });
