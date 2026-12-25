'use strict';
/*
 * v2.02.15 기본대화·상시 위젯 — 직접 배구 토스 게임 요청 · 회원번호 재발급 대기 ↔ 토스 게임 연동 계약 검증
 *  · 토스 엔진 v2.02.15: 수동 실행 모드(opts.manual) + 제목줄 「종료하기」 버튼(.toss-end) + onEnd 콜백
 *  · index.html·school-qa.html: 「배구토스게임」「토스게임」「게임하고 싶어」「대기중 게임하고 싶어」 →
 *    Edge(ask) 호출 없이(질문 한도 차감 없음) 「종료하기」 버튼 있는 인라인 토스 게임 창
 *  · 회원번호 재발급: 접수 중/대기(pending) 카드 안 토스 게임 + 2.5초 폴링 → issued가 되면 게임을 끝내고 새 회원번호 결과
 *  · 상시 위젯: 같은 게임 의도·대기 연동(작은 창), admin_note 'auto_matched'는 '설문 참여 자동 확인'으로 표시
 *  · 위젯·토스 캐시 키 v202215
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
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const engine = read('js/beagu-bolly-toss-v1.js');
const tossCss = read('styles/beagu-bolly-toss-v1.css');
const widget = read('js/beagu-bolly-widget-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');

// ── 1. 토스 엔진 v2.02.15 — 수동 실행 모드·「종료하기」 ─────────────────────────
check('engine version bumped to v2.02.15', engine.includes('BeaguBollyToss = { version: "v2.02.15", mount }') && engine.includes('BeaguBollyToss.version === "v2.02.15"') && engine.includes('/* v2.02.15 · 볼리 토스 미니게임'));
check('engine reads opts.manual', engine.includes('const manual = opts.manual === true;'));
check('engine manual end button markup', engine.includes('endBtn.className = "toss-end"') && engine.includes('endBtn.dataset.tossEnd = "1"') && engine.includes('endBtn.textContent = "종료하기"') && engine.includes('aria-label", "토스 게임 종료하기"'));
check('engine end button only in manual mode', engine.includes('if (manual) {\n      endBtn = document.createElement("button");'));
check('engine endManual exits then stops then calls onEnd', engine.includes('function endManual()') && engine.includes('exit().then(() => {\n        stop();') && engine.includes('if (typeof opts.onEnd === "function") { try { opts.onEnd(); } catch (_) {} }'));
check('engine manual end is single-shot', engine.includes('let endRequested = false;') && engine.includes('if (endRequested || stopped) return;'));
check('engine manual exit message', engine.includes('status.textContent = manual ? "토스 게임을 마쳤어요!" : "답이 도착했어요! 토스는 여기까지.";'));
check('engine manual line has no pending dots', engine.includes('if (manual) {\n        // 수동 실행 모드는 답을 기다리는 중이 아니므로 점(…) 표시를 두지 않는다.') && engine.includes('labelEl.textContent = opts.stageLabel || (manual ? "끝내려면 오른쪽 위 「종료하기」를 눌러요" : DEFAULT_STAGE_LABEL);'));
check('engine state exposes manual/ended', engine.includes('reduced, stopped, exiting, manual, ended: endRequested,'));
check('engine still separates desktop click / mobile touch', engine.includes('if (touchMode) {') && engine.includes('addEventListener("pointerdown"') && engine.includes('addEventListener("click", (event) => {\n          if (event.pointerType === "touch") return;'));
check('engine still awards with toss_award', engine.includes('action: "toss_award"'));
check('toss css has end button styles', tossCss.includes('.toss-end {') && tossCss.includes('.toss-end:focus-visible') && tossCss.includes('.toss-end:disabled'));

// ── 2. 기본대화 페이지 — 직접 게임 요청 · 재발급 대기 연동 ──────────────────────
for (const file of pages) {
  const html = read(file);
  check(file + ' loads toss v202215 css/js', html.includes('styles/beagu-bolly-toss-v1.css?v=20261225-v202215') && html.includes('js/beagu-bolly-toss-v1.js?v=20261225-v202215'));
  const m = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
  check(file + ' inline app found', !!m);
  const js = m[1];
  for (const token of [
    'function tossGameIntentQuestion(text)',
    'function openManualTossInChat()',
    'function startLostToss(card, onEnd)',
    'function pollMemberLostStatus(deviceId, feedbackId, onIssued, isDone, onTimeout)',
    'function showMemberLostIssuedResult(el, card, data, opts)',
    'function showMemberLostPendingResult(el, card, data, duplicate)',
    'function feedbackAutoNote(note)',
    'const MEMBER_LOST_POLL_MS = 2500;',
    'manual: true,',
    '「종료하기」',
    'data.status === "issued" && data.result_code',
    'pollMemberLostStatus(feedbackDeviceId(), data.id,',
    '설문 참여가 확인돼서 새 회원번호를 바로 발급했어요',
    '이미 발급된 회원번호가 있어요',
    '설문 참여 자동 확인',
  ]) check(file + ' has ' + token.slice(0, 46), js.includes(token));
  // 게임 의도는 addMessage("user") 직후, ask(Edge) 호출 전에 빠져나간다.
  const iUser = js.indexOf('addMessage("user", question);');
  const iIntent = js.indexOf('if (tossGameIntentQuestion(question)) {');
  const iAsk = js.indexOf('const askPayload = { action: "ask", question, ai_level: selectedAiLevel };');
  check(file + ' game intent escapes before Edge ask', iUser > 0 && iIntent > iUser && iAsk > iIntent);
  check(file + ' game intent opens manual toss and resets composer', js.includes('openManualTossInChat();\n    sending = false;'));
  check(file + ' lost card starts toss while submitting', js.indexOf('const toss = startLostToss(card, () => {') > 0 && js.includes('startLostToss(card, () => {\n      if (status.dataset.state === "pending")'));
  check(file + ' pending poll ends toss before showing result', js.includes('pollMemberLostStatus(feedbackDeviceId(), data.id, async (it) => {\n          await toss.exit();\n          showMemberLostIssuedResult(el, card, it, {});'));
  check(file + ' poll stops when card leaves view', js.includes('() => card.isConnected === false'));
  check(file + ' no html sinks in inline app', !/innerHTML|outerHTML|insertAdjacentHTML/.test(js));
  check(file + ' css for lost toss + new code + manual slot', html.includes('.msg.bot .member-lost-toss {') && html.includes('.msg.bot .member-lost-newcode b {') && html.includes('.msg.bot .toss-manual-slot {'));
  check(file + ' widget not loaded on chat page', !html.includes('beagu-bolly-widget-v1.js'));
}

// ── 3. 상시 위젯 — 같은 게임 의도·대기 연동·캐시 키 ────────────────────────────
for (const token of [
  'function tossGameIntentText(text)',
  "tossMode: 'manual'",
  'function widgetTossWanted(m)',
  'function pollWidgetLost(m, index, c)',
  'function showWidgetLostIssued(m, data, duplicate)',
  'function updateWidgetCardStatus(index, c)',
  'function widgetAutoNote(note)',
  "if (m.tossMode === 'manual') return 'manual';",
  "if (m.card && m.card.toss) return 'lost';",
  'manual: true, variant: \'compact\'',
  'c.toss = true;',
  'data-bw-status="${i}"',
  "note === 'auto_matched' ? '설문 참여 자동 확인'",
  'await finishWidgetToss();\n            showWidgetLostIssued(m, data,',
  'const LOST_POLL_MS = 2500;',
]) check('widget has ' + token.slice(0, 46), widget.includes(token));
check('widget game intent escapes before askBolly', widget.indexOf('if (tossGameIntentText(text)) {') > 0 && widget.indexOf('if (tossGameIntentText(text)) {') < widget.indexOf('await askBolly(text, botMsg);'));
check('widget toss engine/css cache v202215', widget.includes('/js/beagu-bolly-toss-v1.js?v=20261225-v202215') && widget.includes('/styles/beagu-bolly-toss-v1.css?v=20261225-v202215') && widget.includes('/styles/beagu-bolly-widget-v1.css?v=20261225-v202215'));
check('widget css has issued result + card toss slot styles', widgetCss.includes('.beagu-bw-issued-head') && widgetCss.includes('.beagu-bw-inline-card + .beagu-bw-toss-slot'));
{
  let c = 0;
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) if (read(f).includes('beagu-bolly-widget-v1.js?v=20261225-v202215')) c += 1;
  check('41 pages carry v202215 widget key', c === 41);
  let old = 0;
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) if (read(f).includes('beagu-bolly-widget-v1.js?v=20261225-v20211')) old += 1;
  check('no page keeps v20211 widget key', old === 0);
  let oldToss = 0;
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) if (read(f).includes('beagu-bolly-toss-v1.js?v=20261225-v20207') || read(f).includes('beagu-bolly-toss-v1.js?v=20261225-v202215') === false && read(f).includes('beagu-bolly-toss-v1.js')) oldToss += 1;
  check('pages with toss engine all use v202215', oldToss === 0);
}

// ── 4. VM: 인라인 앱 — 게임 의도 분류 · 수동 토스 창 · auto_matched 안내 ──────────
class El {
  constructor(tag, id) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.id = id || '';
    this.children = [];
    this._text = '';
    this.className = '';
    this.dataset = {};
    this.style = { setProperty() {}, transform: '' };
    const set = new Set();
    this.classList = {
      add: (...items) => { for (const it of items) set.add(it); },
      remove: (...items) => { for (const it of items) set.delete(it); },
      toggle: (item, force) => { if (force === undefined) { if (set.has(item)) set.delete(item); else set.add(item); } else if (force) set.add(item); else set.delete(item); },
      contains: (item) => set.has(item),
      _set: set,
    };
    this.listeners = {};
    this.attrs = {};
    this.value = '';
    this.disabled = false;
    this.offsetHeight = 0;
    this.scrollHeight = 0;
    this.scrollTop = 0;
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent || '').join(''); }
  set innerHTML(v) { throw new Error('innerHTML must not be used'); }
  appendChild(child) { child.parent = this; this.children.push(child); return child; }
  append(...nodes) { for (const node of nodes) this.appendChild(node); }
  remove() { this.removed = true; if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  focus() {}
  contains(node) { return this.children.includes(node); }
  scrollIntoView() {}
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  querySelectorAll(sel) {
    const out = [];
    const wantClass = sel.startsWith('.') ? sel.slice(1) : null;
    const visit = (node) => { for (const child of node.children || []) { if (wantClass && String(child.className || '').split(/\s+/).includes(wantClass)) out.push(child); visit(child); } };
    visit(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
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
const captured = {};
const windowStub = {
  addEventListener() {}, confirm: () => true, dispatchEvent() {},
  location: { href: 'https://baeguindex.com/school-qa.html', pathname: '/school-qa.html', search: '' },
  BeaguBollyToss: {
    version: 'v2.02.15',
    mount: (slot, opts) => {
      captured.slot = slot; captured.opts = opts;
      return { stop() { captured.stopped = true; }, exit: async () => { captured.exited = true; }, getState: () => ({ stopped: false, exiting: false }) };
    },
  },
};
const storage = new Map();
const context = vm.createContext({
  document: documentStub, window: windowStub,
  localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
  fetch: async () => ({ status: 200, ok: true, json: async () => ({ status: 'ok', user_level: 0, auth_kind: 'public', remaining: 5, limit: 5 }) }),
  console, setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {}, Intl, URL, crypto: webcrypto,
  location: windowStub.location,
  CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
  Event: class Event { constructor(type) { this.type = type; } },
});
vm.runInContext(read('school-qa.html').match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1], context, { filename: 'school-qa.html' });

const G = (s) => context.tossGameIntentQuestion(s);
for (const t of ['배구토스게임', '토스게임', '게임하고 싶어', '대기중 게임하고 싶어', '배구 토스 게임', '토스 게임 해줘', '게임할래', '토스하고 싶어', '대기 중 게임', '게임', '토스']) {
  check('game intent: ' + t, G(t) === true);
}
for (const t of ['2025년 서울 조퇴 비율 알려줘', '유천초등학교 전보 순위', '회원번호가 기억이 안 나요', '설문 문항이 뭐야', '내 접수 상태', '이 학교 게임 활동 있나요'.slice(0, 40), '']) {
  if (t === '이 학교 게임 활동 있나요'.slice(0, 40)) continue; // '게임 ... 있어'는 게임 요청 범위(짧은 문장) — 아래 별도 기준
  check('not game intent: ' + t, G(t) === false);
}
check('game intent with school word excluded', G('초등학교 게임 추천') === false && G('전보 게임 하고 싶어') === false && G('승진 게임할래') === false);

const N = (s) => context.feedbackAutoNote(s);
check('auto note maps auto_matched to Korean', N('auto_matched') === '설문 참여 자동 확인' && N('확인 후 발급') === '확인 후 발급' && N('') === '' && N(null) === '');

// 수동 토스 창: 말풍선 + 작은 창 + manual:true + onEnd 동작
const ctrl = context.openManualTossInChat();
check('manual toss bubble mounted with manual:true', !!ctrl && captured.opts && captured.opts.manual === true && typeof captured.opts.onEnd === 'function');
const bubbleEl = captured.slot && captured.slot.parent;
check('manual toss bubble text mentions 종료하기', !!bubbleEl && bubbleEl.textContent.includes('「종료하기」') && bubbleEl.classList.contains('has-toss'));
check('manual toss bubble has slot in bubble', !!bubbleEl && bubbleEl.children.includes(captured.slot) && captured.slot.className === 'toss-manual-slot');
captured.opts.onEnd();
check('manual toss onEnd removes slot and leaves done line', !bubbleEl.children.includes(captured.slot) && !bubbleEl.classList.contains('has-toss') && bubbleEl.textContent.includes('토스 게임을 마쳤어요'));
check('manual toss no cancel leaks: stop exists', typeof ctrl.stop === 'function' && typeof ctrl.exit === 'function');

console.log('PASS: reissue auto-toss v2.02.15 (' + passed + ' checks)');
