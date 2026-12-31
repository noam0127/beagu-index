'use strict';
const { inlineAppsInSync } = require('./helpers/inline-app-sync.cjs');
/*
 * v2.02.10 기본대화 볼리 — 회원번호 재발급 접수·내 접수 상태 직접 처리 계약 검증 (브라우저·네트워크 없음)
 *  · index.html·school-qa.html 인라인 앱: 회원번호 분실 문형 → 대화 안 재발급 카드(학교·대략 시기)
 *    → beagu-web-feedback-v1 submit(익명, 위젯과 같은 device key) · 「내 접수 상태」 → status 말풍선
 *  · 기존 참여코드→회원번호 확인 카드 유지(이번에 index.html에도 같은 코드로 추가)
 *  · 상시 위젯 classify: 회원번호 분실·재발급이 참여코드 규칙보다 먼저(「참여코드를 잊어버렸어」 버그 수정)
 *  · 위젯 스크립트 캐시 키 v20210 · 개인 학교명(명주초·유천초) 예시 노출 없음 · innerHTML sink 없음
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

const widget = read('js/beagu-bolly-widget-v1.js');

// ── 1. 정적 계약: 두 기본대화 페이지 모두 같은 인라인 기능을 가진다 ──────────
for (const file of pages) {
  const html = read(file);
  const m = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
  check(file + ' inline app found', !!m);
  const js = m[1];
  for (const token of [
    'const WEB_FEEDBACK_API = "https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-web-feedback-v1";',
    'const FEEDBACK_DEVICE_KEY = "beagu-widget-device-v1";',
    'function memberLostQuestion(text)', 'function feedbackStatusQuestion(text)',
    'function appendMemberLostCard(el)', 'function appendMemberCodeCard(el)',
    'function fillFeedbackStatusMessage(el)', 'function feedbackStatusCard(it)',
    'function lookupMemberByChatCode(codeRaw)',
    'kind: "member_lost"', 'action: "status"',
  ]) check(file + ' has ' + token.slice(0, 48), js.includes(token));
  check(file + ' lost hook after answer', js.includes('if (memberLostQuestion(question) && !memberCodeLookupQuestion(question)) {'));
  check(file + ' status hook before edge ask', js.indexOf('if (feedbackStatusQuestion(question)) {') > 0 && js.indexOf('if (feedbackStatusQuestion(question)) {') < js.indexOf('const askPayload = { action: "ask"'));
  const reissueCode = js.slice(js.indexOf('v2.02.10 기본대화 안 회원번호 재발급'), js.indexOf('function renderAssistantPayload'));
  check(file + ' lost card examples no personal school', js.includes('placeholder = "예: 서울 OO초등학교"') && js.includes('placeholder = "예: 12월 3일 · 12월 · 12월 첫째 주"') && reissueCode.length > 1000 && !reissueCode.includes('명주초') && !reissueCode.includes('유천초'));
  check(file + ' no html sinks in inline app', !/innerHTML|outerHTML|insertAdjacentHTML/.test(js));
  check(file + ' css has lost card + status card', html.includes('.msg.bot .member-lost-card {') && html.includes('.msg.bot .feedback-status-card {') && html.includes('.msg.bot .member-code-card {'));
  check(file + ' css mobile input 16px', html.includes('@media (max-width: 640px)') && html.includes('font-size: 16px;'));
  check(file + ' widget not loaded on chat page', !html.includes('beagu-bolly-widget-v1.js'));
}
// 두 페이지 인라인 앱은 같은 계약(주석 한 줄 차이만 허용)
{
  // v2.02.45(지시 #69158): index.html 만 「오늘의 한 줄」 상자를 지워 school-qa.html 과 그 조각만큼 다르다 — 그 조각을 걷어 내고 나머지가 같은지 본다.
  check('index.html and school-qa.html inline apps stay in sync', inlineAppsInSync(read('index.html'), read('school-qa.html')));
}

// ── 2. 상시 위젯: classify 순서·캐시 키 ────────────────────────────────
{
  const iCode = widget.indexOf('if (needsCodeLookup(t)) return \'school\';');
  const iLost = widget.indexOf('if (memberLostText(t)) return \'member_lost\';');
  const iSchool = widget.indexOf('if (/참여\\s*코드|적립\\s*코드/.test(t) && !/등록이\\s*안|안\\s*돼|안돼|오류|버그/.test(t)) return \'school\';');
  check('widget classify order: codeLookup -> member_lost -> 참여코드 school', iCode > 0 && iLost > iCode && iSchool > iLost);
  check('widget memberLostText covers 참여코드 잊', widget.includes('function memberLostText(text)') && widget.includes('if (/적립\\s*코드|공통\\s*참여\\s*코드|응답자|선생님\\s*이름/.test(t)) return false;'));
  check('widget keeps shared device key', widget.includes("const DEVICE_KEY = 'beagu-widget-device-v1';"));
  for (const f of ['home.html', 'about.html', 'member-card.html', 'faq.html']) check('widget cache key v202219 in ' + f, read(f).includes('beagu-bolly-widget-v1.js?v=20270101-v202244a'));
  let old = 0;
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) if (read(f).includes('beagu-bolly-widget-v1.js?v=20261225-v20211')) old += 1;
  check('no page keeps old widget cache key', old === 0);
}

// ── 3. VM: school-qa.html 인라인 앱의 문형 분류·카드·상태 렌더 ──────────────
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
    this.placeholder = '';
    this.removed = false;
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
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
    const wantTag = !wantClass && !sel.startsWith('[') ? sel.toUpperCase() : null;
    const visit = (node) => {
      for (const child of node.children || []) {
        const classes = String(child.className || '').split(/\s+/).filter(Boolean);
        if ((wantClass && classes.includes(wantClass)) || (wantTag && child.tagName === wantTag)) out.push(child);
        visit(child);
      }
    };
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
const feedbackCalls = [];
let feedbackReply = { status: 200, body: { ok: true, items: [] } };
const fetchStub = async (url, opts) => {
  if (String(url).includes('beagu-web-feedback-v1')) {
    const body = JSON.parse((opts && opts.body) || '{}');
    feedbackCalls.push(body);
    return { status: feedbackReply.status, ok: feedbackReply.status < 400, json: async () => feedbackReply.body };
  }
  return { status: 200, ok: true, json: async () => ({ status: 'ok', user_level: 0, auth_kind: 'public', remaining: 5, limit: 5 }) };
};
const storage = new Map();
const intervals = [];
const tossMounts = [];
const windowStub = {
  addEventListener() {}, confirm: () => true,
  dispatchEvent() {}, location: { href: 'https://baeguindex.com/school-qa.html', pathname: '/school-qa.html', search: '' },
  // v2.02.19 단일 토스 게임 관리자 확인용 엔진 스텁
  BeaguBollyToss: {
    version: 'v2.02.19',
    mount: (slot, opts) => {
      const ctl = {
        slot, opts, stopped: false, exited: false,
        stop() { ctl.stopped = true; },
        exit: async () => { ctl.exited = true; },
        setLabel(t) { ctl.label = t; },
        getState: () => ({ stopped: ctl.stopped, exiting: ctl.exited }),
      };
      tossMounts.push(ctl);
      return ctl;
    },
  },
};
const context = vm.createContext({
  document: documentStub, window: windowStub,
  localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
  fetch: fetchStub, console, setTimeout, clearTimeout, Intl, URL, crypto: webcrypto,
  setInterval: (fn, ms) => { intervals.push({ fn, ms, cleared: false }); return intervals.length; },
  clearInterval: (id) => { if (intervals[id - 1]) intervals[id - 1].cleared = true; },
  location: windowStub.location,
  CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
  Event: class Event { constructor(type) { this.type = type; } },
});
const html = read('school-qa.html');
const script = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1];
vm.runInContext(script, context, { filename: 'school-qa.html' });

// 3-1) 문형 분류
const L = (s) => context.memberLostQuestion(s);
check('lost: 설문 후 참여코드를 잊어버렸어', L('설문 후 참여코드를 잊어버렸어') === true);
check('lost: 회원번호가 기억이 안 나요', L('회원번호가 기억이 안 나요') === true);
check('lost: 참여코드 분실', L('참여코드 분실했어요') === true);
check('lost: 회원번호 재발급 받고 싶어요', L('회원번호 재발급 받고 싶어요') === true);
check('not lost (code lookup): 참여코드를 아는데 회원번호를 모르겠어', L('설문 후 참여코드를 아는데 회원번호를 모르겠어') === false);
check('not lost: 내 접수 상태', L('내 접수 상태 확인') === false);
check('not lost: 적립코드 잊음(적립코드 안내로)', L('적립코드를 잊어버렸어') === false);
check('not lost: 일반 질문', L('2025년 서울 조퇴 비율 알려줘') === false && L('전보 기간 잊었어') === false);
const S = (s) => context.feedbackStatusQuestion(s);
check('status: 내 접수 상태', S('내 접수 상태') === true && S('내 접수 상태 확인해줘') === true);
check('status: 재발급 접수 상태 확인', S('재발급 접수 상태 확인') === true && S('회원번호 재발급 됐어?') === true);
check('status: not lost/other', S('설문 후 참여코드를 잊어버렸어') === false && S('2025년 부산 통계') === false);

// 3-2) 재발급 카드 렌더 + 검증 + 제출(성공·중복·오류)
(async () => {
  const bubble = new El('div');
  context.appendMemberLostCard(bubble);
  const card = bubble.querySelector('.member-lost-card');
  check('lost card appended', !!card);
  check('lost card lead', card.textContent.includes('설문에 참여한 학교와 대략적인 시기를 적어 주시면 확인해서 새 회원번호를 발급해 드려요.'));
  check('lost card privacy note', card.textContent.includes('회원번호와 설문 학교·응답은 서로 연결되지 않아요. 이번에 대조한 내용은 발급 확인 용도로만 쓰이고 따로 기록되지 않아요.'));
  check('lost card has code-lookup alt button', card.querySelector('.member-lost-code') && card.querySelector('.member-lost-code').textContent === '예전 참여코드를 알고 있어요');
  context.appendMemberLostCard(bubble);
  check('lost card not duplicated in one bubble', bubble.querySelectorAll('.member-lost-card').length === 1);
  const inputs = card.querySelectorAll('input');
  check('two inputs school/date', inputs.length === 2 && inputs[0].placeholder === '예: 서울 OO초등학교' && inputs[1].placeholder === '예: 12월 3일 · 12월 · 12월 첫째 주');
  const submitBtn = card.querySelector('.member-lost-submit');
  const status = card.querySelector('.member-lost-status');
  const click = async () => { for (const fn of submitBtn.listeners.click || []) await fn(); };
  await click();
  check('empty school blocked client-side', status.textContent.includes('두 글자 이상') && feedbackCalls.length === 0);
  inputs[0].value = '배구지수 테스트초';
  await click();
  check('empty date blocked client-side', status.textContent.includes('대략적인 시기') && feedbackCalls.length === 0);
  inputs[1].value = '12월 첫째 주';
  // v2.02.15: 대조 실패·확인 대기(pending) → 카드 안 토스 게임(종료하기)을 두고 2.5초마다 상태를 확인한다.
  feedbackReply = { status: 200, body: { ok: true, id: 41, duplicate: false, status: 'pending' } };
  await click();
  const call = feedbackCalls[feedbackCalls.length - 1];
  check('submit payload member_lost with shared device key', call.action === 'submit' && call.kind === 'member_lost' && call.school_text === '배구지수 테스트초' && call.date_text === '12월 첫째 주' && /^[a-f0-9]{32}$/.test(call.device_id) && call.page.startsWith('/school-qa.html'));
  check('device id stored under beagu-widget-device-v1', storage.get('beagu-widget-device-v1') === call.device_id);
  check('pending keeps card with status', bubble.querySelector('.member-lost-card') !== null && bubble.querySelector('.member-lost-toss') === null && status.textContent.includes('설문 참여를 확인하고 있어요'));
  check('pending opens the single unified toss game in lost mode', tossMounts.length === 1 && tossMounts[0].opts.stageLine.querySelector('.pending-stage').textContent.includes('설문 참여를 확인하고 있어요') && tossMounts[0].opts.stageLine.querySelector('.pending-dots').style.display === 'none');
  check('pending starts 2.5s poll', intervals.length === 1 && intervals[0].ms === 2500);
  // 폴링 1회: issued가 되면 게임을 끝내고 새 회원번호 결과 카드를 바로 띄운다.
  feedbackReply = { status: 200, body: { ok: true, items: [{ id: 41, kind: 'member_lost', status: 'issued', result_code: 'NEWCODE123', admin_note: 'auto_matched', created_at: '2026-12-25T10:00:00Z' }] } };
  await intervals[0].fn();
  check('poll issued replaces card with new code', bubble.querySelector('.member-lost-card') === null && bubble.querySelector('.member-lost-result') !== null && bubble.textContent.includes('NEWCODE123') && bubble.textContent.includes('접수 #41번') && bubble.textContent.includes('내 접수 상태 확인'));
  check('poll stopped after issued', intervals[0].cleared === true);
  // v2.02.28: 새 회원번호 결과가 오면 게임 오버레이를 닫는다(볼리가 제자리로 날아간 뒤 stop).
  check('issued closes the toss overlay (finish then stop, no manual exit)', tossMounts.length === 1 && tossMounts[0].exited === false && tossMounts[0].stopped === true);

  // 즉시 자동 대조 발급(issued) → 폴링 없이 바로 결과 카드
  const bubbleIssued = new El('div');
  context.appendMemberLostCard(bubbleIssued);
  const ci = bubbleIssued.querySelector('.member-lost-card');
  const ii = ci.querySelectorAll('input');
  ii[0].value = '유천초등학교'; ii[1].value = '10월 30일정도';
  feedbackReply = { status: 200, body: { ok: true, id: 42, duplicate: false, status: 'issued', result_code: 'ABCD2345EF', admin_note: 'auto_matched', auto_matched: true } };
  for (const fn of ci.querySelector('.member-lost-submit').listeners.click || []) await fn();
  check('immediate issued shows new code without poll', bubbleIssued.textContent.includes('ABCD2345EF') && bubbleIssued.textContent.includes('설문 참여가 확인돼서 새 회원번호를 바로 발급했어요') && bubbleIssued.textContent.includes('Lv.2') && bubbleIssued.textContent.includes('내 접수 상태 확인') && intervals.length === 1);

  // 중복(같은 학교·시기 대기 건)
  const bubble2 = new El('div');
  context.appendMemberLostCard(bubble2);
  const c2 = bubble2.querySelector('.member-lost-card');
  const i2 = c2.querySelectorAll('input');
  i2[0].value = '배구지수 테스트초'; i2[1].value = '12월 첫째 주';
  const b2 = c2.querySelector('.member-lost-submit');
  feedbackReply = { status: 200, body: { ok: true, id: 41, duplicate: true, status: 'pending' } };
  for (const fn of b2.listeners.click || []) await fn();
  check('duplicate shows existing id message', bubble2.textContent.includes('이미 접수한 내용이에요 (#41번)'));

  // 같은 기기에 이미 발급된 회원번호(기기 1회 제한 안내)
  const bubbleOld = new El('div');
  context.appendMemberLostCard(bubbleOld);
  const co = bubbleOld.querySelector('.member-lost-card');
  const io = co.querySelectorAll('input');
  io[0].value = '유천초등학교'; io[1].value = '10월 30일정도';
  feedbackReply = { status: 200, body: { ok: true, id: 41, duplicate: true, already_issued: true, status: 'issued', result_code: 'OLDCODE123', admin_note: 'auto_matched' } };
  for (const fn of co.querySelector('.member-lost-submit').listeners.click || []) await fn();
  check('already issued shows existing code', bubbleOld.textContent.includes('이미 발급된 회원번호가 있어요') && bubbleOld.textContent.includes('OLDCODE123'));
  // 오류(429)
  const bubble3 = new El('div');
  context.appendMemberLostCard(bubble3);
  const c3 = bubble3.querySelector('.member-lost-card');
  const i3 = c3.querySelectorAll('input');
  // v2.02.37f(로컬 배치 43차): '11월'처럼 넓은 시기는 주차 질문 단계가 먼저 열리므로, 바로 접수되는 구체적 시기로 429 오류 경로를 확인한다.
  i3[0].value = '배구지수 테스트초'; i3[1].value = '11월 셋째 주';
  const b3 = c3.querySelector('.member-lost-submit');
  feedbackReply = { status: 429, body: { ok: false, error: 'RATE_LIMITED' } };
  for (const fn of b3.listeners.click || []) await fn();
  check('rate limited message', c3.querySelector('.member-lost-status').textContent.includes('짧은 시간에 접수를 여러 번 보내') && c3.querySelector('.member-lost-status').textContent.includes('다시 시도해 주세요') && c3.querying !== true && bubble3.querySelector('.member-lost-card') !== null);
  // 결과 도착(발급·중복·이미 발급)마다 오버레이를 닫고, 오류(429)에서는 방금 연 게임이 그대로 남는다.
  check('reissue results close each overlay; error keeps the latest game active', tossMounts.length === 5 && tossMounts.slice(0, 4).every(m => m.stopped === true) && tossMounts[4].exited === false && tossMounts[4].stopped === false);

  // 3-3) 내 접수 상태 말풍선
  feedbackReply = { status: 200, body: { ok: true, items: [
    { id: 41, kind: 'member_lost', school_text: '배구지수 테스트초', date_text: '12월 첫째 주', status: 'issued', result_code: 'NEWCODE123', admin_note: '확인 후 발급', created_at: '2026-12-25T10:00:00Z' },
    { id: 40, kind: 'web_issue', body: '버튼이 안 눌러져요', status: 'pending', created_at: '2026-12-25T09:00:00Z' },
  ] } };
  const msg = new El('div');
  msg.textContent = '내 접수 상태를 불러오고 있어요…';
  await context.fillFeedbackStatusMessage(msg);
  const cards = msg.querySelectorAll('.feedback-status-card');
  check('status list renders items', cards.length === 2 && msg.textContent.includes('이 브라우저에서 접수한 내역이에요'));
  check('issued item shows new member code', cards[0].textContent.includes('회원번호 재발급 · #41') && cards[0].textContent.includes('발급 완료') && cards[0].textContent.includes('새 회원번호') && cards[0].textContent.includes('NEWCODE123') && cards[0].textContent.includes('확인 후 발급'));
  check('pending issue item shows body + badge', cards[1].textContent.includes('웹 불편 · #40') && cards[1].textContent.includes('버튼이 안 눌러져요') && cards[1].textContent.includes('대기중'));
  feedbackReply = { status: 200, body: { ok: true, items: [{ id: 43, kind: 'member_lost', school_text: '유천초등학교', date_text: '10월', status: 'issued', result_code: 'AUTOCODE12', admin_note: 'auto_matched', created_at: '2026-12-25T10:00:00Z' }] } };
  const msgAuto = new El('div');
  await context.fillFeedbackStatusMessage(msgAuto);
  check('auto_matched note is shown in Korean, not raw', msgAuto.textContent.includes('설문 참여 자동 확인') && !msgAuto.textContent.includes('auto_matched'));
  feedbackReply = { status: 200, body: { ok: true, items: [] } };
  const msgEmpty = new El('div');
  await context.fillFeedbackStatusMessage(msgEmpty);
  check('empty status message', msgEmpty.textContent.includes('이 브라우저에서 접수한 내용이 없어요'));
  feedbackReply = { status: 503, body: { error: 'FEEDBACK_UNAVAILABLE' } };
  const msgErr = new El('div');
  await context.fillFeedbackStatusMessage(msgErr);
  check('status error message', msgErr.textContent.includes('접수 상태를 불러오지 못했어요'));
  console.log('PASS: bolly chat reissue v2.02.10 (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exit(1); });
