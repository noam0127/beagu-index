'use strict';
/*
 * v2.02.19 기본대화·상시 위젯 — 직접 배구 토스 게임 요청 · 회원번호 재발급 대기 ↔ 토스 게임 · 게임 하나로 통일 계약 검증
 *  · 토스 엔진 v2.02.19: 한 공(볼리 이미지) · 상·좌·우 불규칙 튕김 · 하단 채팅창 패배/「다시 도전」 ·
 *    모든 게임 창에 「종료하기」 버튼(.toss-end) + onEnd 콜백
 *  · index.html·school-qa.html: 「배구토스게임」「토스게임」「게임하고 싶어」 → Edge(ask) 호출 없이(질문 한도 차감 없음)
 *    하나뿐인 토스 게임 창(이미 열려 있으면 그 게임을 이어 간다)
 *  · 전역 단일 관리자: 대기 자동 열림(wait) · 직접 요청(manual) · 회원번호 재발급 대기(lost)가 모두 같은 게임 하나를 쓴다.
 *    답이 도착해도 게임은 끊지 않고(exit 없음), 「종료하기」를 누를 때만 닫힌다.
 *  · 상시 위젯: 같은 단일 게임 관리자(작은 창), admin_note 'auto_matched'는 '설문 참여 자동 확인'으로 표시
 *  · 위젯·토스 캐시 키 v202219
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

// ── 1. 토스 엔진 v2.02.19 — 한 공 볼리 · 패배/다시 도전 · 「종료하기」 ─────────────
check('engine version bumped to v2.02.21', engine.includes('BeaguBollyToss = { version: "v2.02.28", mount, tossTrophy, readTossHall, recordTossRound') && engine.includes('BeaguBollyToss.version === "v2.02.28"') && engine.includes('v2.02.21: 모바일 보조 입력'));
check('engine end button always present', engine.includes('titlebar.append(dots, title, titleSub, endBtn);') && engine.includes('endBtn.className = "toss-end"') && engine.includes('endBtn.dataset.tossEnd = "1"') && engine.includes('endBtn.textContent = "종료하기"') && engine.includes('aria-label", "토스 게임 종료하기"'));
check('engine no longer depends on opts.manual', !engine.includes('const manual = opts.manual === true;'));
check('engine endManual exits then stops then calls onEnd', engine.includes('function endManual()') && engine.includes('exit().then(() => {\n        stop();') && engine.includes('if (typeof opts.onEnd === "function") { try { opts.onEnd(); } catch (_) {} }'));
check('engine end is single-shot', engine.includes('let endRequested = false;') && engine.includes('if (endRequested || stopped) return;'));
check('engine exit message', engine.includes('status.textContent = "토스 게임을 마쳤어요!";'));
check('engine builds its own stage line when none supplied', engine.includes('labelEl.textContent = opts.stageLabel || DEFAULT_STAGE_LABEL;') && engine.includes('function setWaiting(value)'));
check('engine state exposes state/lost/hits/waiting', engine.includes('state, lost: state === "lost", hits, waiting,'));
check('engine restarts after losing', engine.includes('function restart()') && engine.includes('if (stopped || exiting || state !== "lost") return;'));
check('engine still separates desktop click / mobile touch', engine.includes('if (touchMode) {') && engine.includes('addEventListener("pointerdown"') && engine.includes('addEventListener("click", (event) => {\n          if (event.pointerType === "touch") return;'));
check('engine still awards with toss_award', engine.includes('action: "toss_award"'));
check('toss css has end + restart button styles', tossCss.includes('.toss-end {') && tossCss.includes('.toss-end:focus-visible') && tossCss.includes('.toss-end:disabled') && tossCss.includes('.toss-restart {') && tossCss.includes('.toss-status.is-lost'));

// ── 2. 기본대화 페이지 — 단일 토스 게임 관리자 · 직접 요청 · 재발급 대기 연동 ──────
for (const file of pages) {
  const html = read(file);
  check(file + ' loads toss v202219 css/js', html.includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') && html.includes('js/beagu-bolly-toss-v1.js?v=20261228-v202232'));
  const m = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
  check(file + ' inline app found', !!m);
  const js = m[1];
  for (const token of [
    'function tossGameIntentQuestion(text)',
    'function tossGameActive()',
    'function tossGameOpen(opts)',
    'function tossGameLabel(text, waiting)',
    'function tossGameWaitDone()',
    'function tossGameClose()',
    'function tossGameEnded()',
    'function openManualTossInChat()',
    'function startLostToss()',
    'function pollMemberLostStatus(deviceId, feedbackId, onIssued, isDone, onTimeout)',
    'function showMemberLostIssuedResult(el, card, data, opts)',
    'function showMemberLostPendingResult(el, card, data, duplicate)',
    'function feedbackAutoNote(note)',
    'const MEMBER_LOST_POLL_MS = 2500;',
    'tossGameOpen({ mode: "wait", label: "답이 도착할 때까지 볼리 토스! 「종료하기」로 닫을 수 있어요" })',
    'tossGameOpen({ mode: "manual", label: "끝내려면 오른쪽 위 「종료하기」를 눌러요" })',
    'tossGameOpen({ mode: "lost", label: "설문 참여를 확인하고 있어요 — 끝내려면 「종료하기」" })',
    '「종료하기」',
    'data.status === "issued" && data.result_code',
    'pollMemberLostStatus(feedbackDeviceId(), data.id, (it) => {',
    '설문 참여가 확인돼서 새 회원번호를 바로 발급했어요',
    '이미 발급된 회원번호가 있어요',
    '설문 참여 자동 확인',
  ]) check(file + ' has ' + token.slice(0, 46), js.includes(token));
  // 단일 인스턴스: 이미 활성이면 새로 만들지 않고 같은 게임을 이어 간다.
  check(file + ' reuses active game instead of mounting another', js.includes('if (tossGameActive()) {\n    // 이미 진행 중인 게임은 그대로 이어 간다 — 새 게임을 만들지 않는다.\n    tossMode = mode;\n    tossGameLabel(label, mode === "wait");\n    tossGameScroll();\n    return tossCtrl;\n  }'));
  check(file + ' mounts engine only from tossGameOpen', (js.match(/engine\.mount\(/g) || []).length === 1 && js.includes('function tossGameOpen(opts)') && js.indexOf('engine.mount(slot, {') > js.indexOf('function tossGameOpen(opts)'));
  check(file + ' toss host is one element outside #messages', js.includes('tossHost.className = "toss-host"') && js.includes('const hostParent = chatView || (messagesEl && messagesEl.parentNode) || messagesEl;\n  hostParent.appendChild(tossHost);'));
  // 게임 의도는 addMessage("user") 직후, ask(Edge) 호출 전에 빠져나간다.
  const iUser = js.indexOf('addMessage("user", question);');
  const iIntent = js.indexOf('if (tossGameIntentQuestion(question)) {');
  const iAsk = js.indexOf('const askPayload = { action: "ask", question, ai_level: selectedAiLevel };');
  check(file + ' game intent escapes before Edge ask', iUser > 0 && iIntent > iUser && iAsk > iIntent);
  check(file + ' game intent opens manual toss and resets composer', js.includes('openManualTossInChat();\n    sending = false;'));
  check(file + ' lost card starts toss while submitting', js.includes('// v2.02.19: 접수·확인을 기다리는 동안 하나뿐인 배구 토스 게임 창을 쓴다. 결과가 와도 게임은 끊지 않는다.\n    startLostToss();'));
  check(file + ' pending wait auto-opens toss inside startPendingStages', js.includes('tossGameOpen({ mode: "wait", label: "답이 도착할 때까지 볼리 토스! 「종료하기」로 닫을 수 있어요" });\n  const stop = () => { timers.forEach(clearTimeout); };'));
  // 답이 도착해도 게임을 끝내지 않는다(exit 없음) — 대기 표시만 끝낸다.
  check(file + ' answer arrival keeps the toss game (no exit)', js.includes('tossGameWaitDone();\n    stopPendingStages();\n    pending.remove();') && !js.includes('stopPendingStages.exit'));
  // v2.02.28: 새 회원번호가 발급돼도 결과 카드가 보이도록 게임 오버레이를 닫는다(강제 exit 대신 finish → 볼리 귀환 애니메이션).
  check(file + ' lost issued closes the overlay after return animation (no manual toss.exit)', !js.includes('await toss.exit()') && js.includes('tossGameFinish();\n          showMemberLostIssuedResult(el, card, it, {});'));
  check(file + ' poll stops when card leaves view', js.includes('() => card.isConnected === false'));
  check(file + ' new conversation closes the toss game', js.includes('messagesEl.textContent = "";\n  tossGameClose();'));
  check(file + ' no html sinks in inline app', !/innerHTML|outerHTML|insertAdjacentHTML/.test(js));
  check(file + ' css for toss host + new code', html.includes('.toss-host { position: absolute; inset: 0; z-index: 30; pointer-events: none; }') && html.includes('.msg.bot .member-lost-newcode b {'));
  check(file + ' old per-bubble toss slots removed', !html.includes('.msg.bot .member-lost-toss') && !html.includes('.msg.bot .toss-manual-slot'));
  check(file + ' widget not loaded on chat page', !html.includes('beagu-bolly-widget-v1.js'));
}

// ── 3. 상시 위젯 — 같은 단일 게임 관리자·캐시 키 ────────────────────────────────
for (const token of [
  'function tossGameIntentText(text)',
  "widgetTossOpen({ mode: 'manual', label: '끝내려면 오른쪽 위 「종료하기」를 눌러요' })",
  'function widgetTossActive()',
  'function widgetTossOpen(opts)',
  'function widgetTossLabel(text, waiting)',
  'function widgetTossWaitDone()',
  'function widgetTossRemove()',
  'function widgetTossEnded()',
  "variant: 'overlay'",
  'widgetTossFinish();',
  'if (gen !== chatGen) return;\n        // v2.02.19: 답이 도착해도 토스 게임은 끊지 않는다 — 같은 게임을 그대로 이어 간다.\n        widgetTossWaitDone();',
  'if (!engine || widgetTossHost !== host) return;',
  'const LOST_POLL_MS = 2500;',
  "note === 'auto_matched' ? '설문 참여 자동 확인'",
]) check('widget has ' + token.slice(0, 46), widget.includes(token));
check('widget game intent escapes before askBolly', widget.indexOf('if (tossGameIntentText(text)) {') > 0 && widget.indexOf('if (tossGameIntentText(text)) {') < widget.indexOf('await askBolly(text, botMsg, gen);'));
check('widget no longer ends toss on answer or result', !widget.includes('finishWidgetToss') && !widget.includes('syncWidgetToss'));
check('widget toss engine/css cache v202219', widget.includes('/js/beagu-bolly-toss-v1.js?v=20261228-v202232') && widget.includes('/styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') && widget.includes('/styles/beagu-bolly-widget-v1.css?v=20261228-v202232'));
check('widget css has issued result + toss host styles', widgetCss.includes('.beagu-bw-issued-head') && widgetCss.includes('.beagu-bw-toss-host{') && widgetCss.includes('.beagu-bw-toss-host .beagu-bw-toss-slot{'));
{
  let c = 0;
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) if (read(f).includes('beagu-bolly-widget-v1.js?v=20261228-v202232')) c += 1;
  check('45 pages carry v202219 widget key', c === 45); // v2.02.28f 41→43 · v2.02.28l participate 44 · v2.02.30d teacher-bolly-toss 45
  let old = 0;
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) if (read(f).includes('beagu-bolly-widget-v1.js?v=20261225-v202215')) old += 1;
  check('no page keeps v202215 widget key', old === 0);
  let oldToss = 0;
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) if (read(f).includes('beagu-bolly-toss-v1.js?v=20261225-v202215') || read(f).includes('beagu-bolly-toss-v1.js?v=20261228-v202232') === false && read(f).includes('beagu-bolly-toss-v1.js')) oldToss += 1;
  check('pages with toss engine all use v202219', oldToss === 0);
}

// ── 4. VM: 인라인 앱 — 게임 의도 분류 · 단일 토스 게임 관리자 · auto_matched 안내 ────
class El {
  constructor(tag, id) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.id = id || '';
    this.children = [];
    this._text = '';
    this.className = '';
    this.dataset = {};
    this.style = { setProperty() {}, transform: '', display: '' };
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
const captured = { mounts: [] };
const windowStub = {
  addEventListener() {}, confirm: () => true, dispatchEvent() {},
  location: { href: 'https://baeguindex.com/school-qa.html', pathname: '/school-qa.html', search: '' },
  BeaguBollyToss: {
    version: 'v2.02.19',
    mount: (slot, opts) => {
      const ctl = {
        slot, opts, stopped: false, exited: false, label: opts && opts.stageLine ? opts.stageLine.textContent : '',
        stop() { ctl.stopped = true; },
        exit: async () => { ctl.exited = true; },
        setLabel(t) { ctl.label = t; },
        getState: () => ({ stopped: ctl.stopped, exiting: ctl.exited }),
      };
      captured.mounts.push(ctl);
      captured.slot = slot; captured.opts = opts;
      return ctl;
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
const messagesEl = vm.runInContext('messagesEl', context);

const G = (s) => context.tossGameIntentQuestion(s);
for (const t of ['배구토스게임', '토스게임', '게임하고 싶어', '대기중 게임하고 싶어', '배구 토스 게임', '토스 게임 해줘', '게임할래', '토스하고 싶어', '대기 중 게임', '게임', '토스']) {
  check('game intent: ' + t, G(t) === true);
}
for (const t of ['2025년 서울 조퇴 비율 알려줘', '해강초등학교 전보 순위', '회원번호가 기억이 안 나요', '설문 문항이 뭐야', '내 접수 상태', '']) {
  check('not game intent: ' + t, G(t) === false);
}
check('game intent with school word excluded', G('초등학교 게임 추천') === false && G('전보 게임 하고 싶어') === false && G('승진 게임할래') === false);

const N = (s) => context.feedbackAutoNote(s);
check('auto note maps auto_matched to Korean', N('auto_matched') === '설문 참여 자동 확인' && N('확인 후 발급') === '확인 후 발급' && N('') === '' && N(null) === '');

// 수동 토스 창: 말풍선 + 하나뿐인 게임 창 + 「종료하기」
const ctrl = context.openManualTossInChat();
check('manual toss mounts one unified game window', !!ctrl && captured.mounts.length === 1 && typeof captured.opts.onEnd === 'function');
check('manual toss passes a stage line without dots', !!captured.opts.stageLine && captured.opts.stageLine.querySelector('.pending-stage').textContent === '끝내려면 오른쪽 위 「종료하기」를 눌러요' && captured.opts.stageLine.querySelector('.pending-dots').style.display === 'none');
check('manual toss bubble text mentions 종료하기 + losing', captured.slot.parent.className === 'toss-host' && [...messagesEl.children].some((c) => c.textContent.includes('「종료하기」') && c.textContent.includes('하단 채팅창')));
// v2.02.28: 호스트는 #messages가 아니라 채팅 화면 전체를 덮는 #chat-view 오버레이에 붙는다.
{const chatViewEl = vm.runInContext('chatView', context);
 check('manual toss host overlays the chat view (outside #messages)', (chatViewEl.children || []).some((c) => c && c.className === 'toss-host') && !(messagesEl.children || []).some((c) => c && c.className === 'toss-host'));}
// 두 번째 요청은 새 게임을 만들지 않고 같은 게임을 이어 간다.
const ctrl2 = context.openManualTossInChat();
check('second manual request reuses the same game (no new mount)', captured.mounts.length === 1 && ctrl2 === ctrl);
// 답이 도착해도 게임은 끊지 않는다 — 대기 표시만 끝낸다.
const waitCtrl = context.tossGameOpen({ mode: 'wait', label: '질문을 읽고 있어요' });
check('wait open reuses the same game and sets label with dots', captured.mounts.length === 1 && waitCtrl === ctrl && captured.opts.stageLine.querySelector('.pending-stage').textContent === '질문을 읽고 있어요' && captured.opts.stageLine.querySelector('.pending-dots').style.display === '');
context.tossGameWaitDone();
// v2.02.28: 답이 도착하면 오버레이를 닫는다(엔진이 finish를 제공하지 않는 목이면 즉시 제거).
check('answer arrival closes the overlay (finish then stop, no manual exit)', captured.mounts.length === 1 && ctrl.stopped === true && ctrl.exited === false);
// 재발급 대기: 닫힌 뒤 새로 하나 열어 쓴다.
const lostCtrl = context.startLostToss();
check('lost mode after answer closes opens one fresh game', captured.mounts.length === 2 && lostCtrl !== ctrl && captured.opts.stageLine.querySelector('.pending-stage').textContent.includes('설문 참여를 확인하고 있어요'));
// 「종료하기」 → onEnd: 창이 닫힌다(호스트 제거). 재발급 대기 모드는 마침 안내를 붙이지 않는다.
captured.opts.onEnd();
check('end removes the toss host (lost mode adds no done line)', !messagesEl.children.some((c) => c.className === 'toss-host') && ![...messagesEl.children].some((c) => c.textContent.includes('토스 게임을 마쳤어요')));
// 닫힌 뒤 새 요청 → 새 게임을 하나 연다.
context.openManualTossInChat();
check('after closing, a new request mounts a fresh single game', captured.mounts.length === 3);
// 수동 요청에서 「종료하기」 → 마침 안내 한 줄.
captured.opts.onEnd();
check('manual end adds a done line', !messagesEl.children.some((c) => c.className === 'toss-host') && [...messagesEl.children].some((c) => c.textContent.includes('토스 게임을 마쳤어요. 또 하고 싶으면 「토스게임」이라고 말해 주세요.')));
// 새 대화(clearConversation)는 열린 게임을 함께 닫는다.
context.openManualTossInChat();
check('reopened game is active before close', captured.mounts.length === 4 && context.tossGameActive() === true);
context.tossGameClose();
check('tossGameClose removes the host and resets active state', context.tossGameActive() === false && !messagesEl.children.some((c) => c.className === 'toss-host'));

console.log('PASS: reissue auto-toss v2.02.19 (' + passed + ' checks)');
