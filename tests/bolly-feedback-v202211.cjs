'use strict';
const { inlineAppsInSync } = require('./helpers/inline-app-sync.cjs');
/*
 * v2.02.11 볼리 답변 실전 반응 지표 — 👍 도움 됐어요 / 👎 아쉬워요 · 후속 질문 칩 클릭 계약 검증
 * (브라우저·네트워크 없음, 정적 + VM)
 *  · index.html·school-qa.html 인라인 앱: 답변 말풍선(.msg-feedback) 아래 투표 버튼 2개,
 *    클릭 → beagu-web-feedback-v1 {action:'qa_feedback', event_type:'vote'} (한 번 누르면 잠김·중복 전송 없음),
 *    후속 질문 칩 클릭 → followup_click 이벤트 + 기존 질문 전송 유지
 *  · 답변 상태(answered·service_answer·clarify·tie_hold·private)에만 붙고 잠금·안내·오류 카드와
 *    지난 대화 재생(live=false)에는 붙지 않는다. 운영자 기기·자동화 브라우저는 is_test=true.
 *  · 상시 위젯 js/beagu-bolly-widget-v1.js: 같은 투표 버튼·followup_click·캐시 키 v20211
 *  · innerHTML sink 없음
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
const widgetCss = read('styles/beagu-bolly-widget-v1.css');

// ── 1. 정적 계약: 두 기본대화 페이지 ─────────────────────────────────────────
for (const file of pages) {
  const html = read(file);
  const m = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
  check(file + ' inline app found', !!m);
  const js = m[1];
  for (const token of [
    'const QA_FEEDBACK_STATUSES = ["answered", "service_answer", "clarify", "tie_hold", "private"];',
    'function qaFeedbackSource()', 'function qaFeedbackIsTest()', 'function qaFeedbackPreview(text)',
    'function sendQaFeedback(payload)', 'function trackFollowupClick(meta, followupText)',
    'function appendAnswerFeedback(el, meta)', 'function appendBeforeFeedback(el, node)',
    'action: "qa_feedback"', 'event_type: "vote"', 'event_type: "followup_click"',
    '👍 도움 됐어요', '👎 아쉬워요', '소중한 의견 고마워요!', '잠시 후 다시 시도해 주세요.',
    'beagu-owner-device-v1', 'navigator.webdriver === true', 'keepalive: true',
    'source_kind: qaFeedbackSource()', 'is_test: qaFeedbackIsTest()',
  ]) check(file + ' has ' + token.slice(0, 46), js.includes(token));
  check(file + ' answer preview capped at 120', js.includes('slice(0, 120)') && js.includes('slice(0, 300)'));
  check(file + ' vote meta from response', js.includes('outcome: data.status') && js.includes('data.matched_by') && js.includes('data.intent') && !js.includes('data.answer_text_source'));
  check(file + ' followup chip tracks question', js.includes('if (meta) trackFollowupClick(meta, item.question.trim());'));
  check(file + ' submitQuestion passes question to renderer', js.includes('renderAssistantPayload(data, true, question);'));
  check(file + ' feedback appended after followups', js.indexOf('appendFollowUps(messagesEl.children[messagesEl.children.length - 1], data, live, feedbackMeta);') > 0 &&
    js.indexOf('appendAnswerFeedback(messagesEl.children[messagesEl.children.length - 1], feedbackMeta);') > js.indexOf('appendFollowUps(messagesEl.children[messagesEl.children.length - 1], data, live, feedbackMeta);'));
  // v2.02.15: 재발급 결과 카드 경로가 즉시 발급·대기 확인 둘로 나뉘어 appendBeforeFeedback(el, done) 호출이 하나 늘었다(4 → 5).
  // v2.02.18: 대화 안 웹 불편 접수 카드(appendWebIssueCard의 card·결과 done)가 둘 늘었다(5 → 7).
  // v2.02.28p: 옛 초대링크 복구 카드(appendLegacyRecoverCard의 card)가 하나 늘었다(7 → 8).
  // v2.02.33a: 홈 볼리 회원번호 찾기 카드(appendMemberFinderCard)가 하나 늘었다(8 → 9).
  check(file + ' member cards stay above feedback', (js.match(/appendBeforeFeedback\(el, (card|done)\);/g) || []).length === 9 && js.includes('function appendBeforeFeedback(el, node)'));
  check(file + ' no html sinks in inline app', !/innerHTML|outerHTML|insertAdjacentHTML/.test(js));
  check(file + ' css has feedback buttons', html.includes('.msg.bot .msg-feedback {') && html.includes('.msg.bot .msg-feedback .fb-btn {') && html.includes('.msg.bot .msg-feedback .fb-btn.fb-up.is-chosen') && html.includes('.msg.bot .msg-feedback .fb-btn.fb-down.is-chosen'));
  check(file + ' css mobile tap target', html.includes('@media (max-width: 640px)') && html.includes('.msg.bot .msg-feedback .fb-btn { min-height: 34px;'));
  check(file + ' widget not loaded on chat page', !html.includes('beagu-bolly-widget-v1.js'));
}
// 두 페이지 인라인 앱 동기화
{
  // v2.02.45(지시 #69158): index.html 만 「오늘의 한 줄」 상자를 지워 school-qa.html 과 그 조각만큼 다르다 — 그 조각을 걷어 내고 나머지가 같은지 본다.
  check('index.html and school-qa.html inline apps stay in sync', inlineAppsInSync(read('index.html'), read('school-qa.html')));
}

// ── 2. 상시 위젯 정적 계약 ──────────────────────────────────────────────────
for (const token of [
  'function feedbackHtml(m, i)', 'function voteFeedback(index, vote)', 'function trackWidgetFollowup(index, followupText)',
  'function sendQaFeedback(payload)', 'function widgetQaFeedbackIsTest()',
  "action: 'qa_feedback'", "event_type: 'vote'", "event_type: 'followup_click'",
  "source_kind: 'widget'", 'is_test: widgetQaFeedbackIsTest()', 'keepalive: true',
  '👍 도움 됐어요', '👎 아쉬워요', 'data-fb-vote="up"', 'data-fb-vote="down"', 'data-followup-index="${i}"',
  'beagu-bw-feedback', 'answerMeta', 'todo',
]) {
  if (token === 'todo') continue;
  check('widget has ' + token.slice(0, 46), widget.includes(token));
}
check('widget tracks chip before sending', widget.indexOf('trackWidgetFollowup(Number(question.dataset.followupIndex), question.dataset.question)') > 0 &&
  widget.indexOf('trackWidgetFollowup(Number(question.dataset.followupIndex), question.dataset.question)') < widget.indexOf('void sendUserText(question.dataset.question);', widget.indexOf('trackWidgetFollowup(Number(question.dataset.followupIndex)')) && true);
check('widget answerMeta only for answer statuses', widget.includes("const FB_STATUSES = ['answered', 'service_answer', 'clarify', 'tie_hold', 'private'];") && widget.includes('if (FB_STATUSES.includes(data.status) && botMsg.text)'));
check('widget feedback row rendered after chips', widget.includes('</div>${chips}${feedbackHtml(m, i)}</div></div>'));
check('widget css feedback styles', widgetCss.includes('.beagu-bw-feedback{') && widgetCss.includes('.beagu-bw-fb-btn{') && widgetCss.includes('.beagu-bw-fb-btn[data-fb-vote="up"].is-chosen') && widgetCss.includes('.beagu-bw-fb-btn:focus-visible'));
check('widget css cache bumped', widget.includes('/styles/beagu-bolly-widget-v1.css?v=20261230-v202238p') && widget.includes("'styles/beagu-bolly-widget-v1.css?v=20261230-v202238p'"));
for (const f of ['home.html', 'about.html', 'member-card.html', 'faq.html', 'guide.html']) check('widget cache key v20211 in ' + f, read(f).includes('beagu-bolly-widget-v1.js?v=20261230-v202238p'));
{
  let oldKey = 0;
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) if (read(f).includes('beagu-bolly-widget-v1.js?v=20261225-v20210')) oldKey += 1;
  check('no page keeps v20210 widget key', oldKey === 0);
  let newKey = 0;
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) if (read(f).includes('beagu-bolly-widget-v1.js?v=20261230-v202238p')) newKey += 1;
  check('45 pages carry v20211 widget key', newKey === 45); // v2.02.28f 41→43 · v2.02.28l participate 44 · v2.02.30d teacher-bolly-toss 45
}

// ── 3. VM: school-qa.html 인라인 앱 — 투표·후속 질문 추적 동작 ────────────────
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
let feedbackReply = { status: 200, body: { ok: true, duplicate: false, id: 1 } };
const fetchStub = async (url, opts) => {
  if (String(url).includes('beagu-web-feedback-v1')) {
    const body = JSON.parse((opts && opts.body) || '{}');
    feedbackCalls.push({ body, opts: opts || {} });
    return { status: feedbackReply.status, ok: feedbackReply.status < 400, json: async () => feedbackReply.body };
  }
  return { status: 200, ok: true, json: async () => ({ status: 'ok', user_level: 0, auth_kind: 'public', remaining: 5, limit: 5 }) };
};
const storage = new Map();
const navStub = { webdriver: false };
const windowStub = {
  addEventListener() {}, confirm: () => true,
  dispatchEvent() {}, location: { href: 'https://baeguindex.com/school-qa.html', pathname: '/school-qa.html', search: '' },
};
const context = vm.createContext({
  document: documentStub, window: windowStub,
  localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
  fetch: fetchStub, console, setTimeout, clearTimeout, Intl, URL, crypto: webcrypto,
  location: windowStub.location, navigator: navStub,
  CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
  Event: class Event { constructor(type) { this.type = type; } },
});
const html = read('school-qa.html');
const script = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1];
vm.runInContext(script, context, { filename: 'school-qa.html' });

const messagesEl = elementFor('messages');
function resetMessages() { messagesEl.children = []; }
function lastBot() { return messagesEl.children[messagesEl.children.length - 1]; }
function render(data, live = true, q = '') { resetMessages(); context.renderAssistantPayload(data, live, q); return lastBot(); }
async function clickAll(el) { for (const fn of el.listeners.click || []) await fn(); }
const flush = () => new Promise((r) => setTimeout(r, 0));

(async () => {
  // 3-1) source_kind · is_test 판정
  check('source school_qa', context.qaFeedbackSource() === 'school_qa');
  windowStub.location.pathname = '/index.html';
  check('source index', context.qaFeedbackSource() === 'index');
  windowStub.location.pathname = '/';
  check('source root is index', context.qaFeedbackSource() === 'index');
  windowStub.location.pathname = '/school-qa.html';
  check('is_test false by default', context.qaFeedbackIsTest() === false);
  storage.set('beagu-owner-device-v1', '1');
  check('is_test owner device', context.qaFeedbackIsTest() === true);
  storage.delete('beagu-owner-device-v1');
  navStub.webdriver = true;
  check('is_test webdriver', context.qaFeedbackIsTest() === true);
  navStub.webdriver = false;
  check('preview collapsed and capped to 120', context.qaFeedbackPreview('  가\n\n나   다 ' + 'x'.repeat(200)).length === 120 && context.qaFeedbackPreview('  가\n\n나   다 ') === '가 나 다');

  // 3-2) answered 답변 → 투표 버튼 2개 + 👍 클릭 → qa_feedback vote up
  const answered = {
    status: 'answered', intent: 'ratio', matched_by: 'rule',
    message: '2025년 서울 조퇴 구두보고 비율은 12.3%입니다. 유효 응답 학교 412개교 기준이에요.',
    answer_links: [{ label: '서울 조퇴 비교', href: 'search.html#q=...' }],
    follow_ups: [
      { id: 'f1', label: '그럼 작년에는?', question: '2024년 서울 조퇴 구두보고 비율 알려줘' },
      { id: 'f2', label: '전국과 비교해 줘', question: '2025년 전국 조퇴 구두보고 비율 알려줘' },
    ],
  };
  const b1 = render(answered, true, '2025년 서울 조퇴 구두보고 비율 알려줘');
  const fb1 = b1.querySelector('.msg-feedback');
  check('feedback appended to answered bubble', !!fb1);
  check('feedback is last child after followups', b1.children[b1.children.length - 1] === fb1 && b1.querySelectorAll('.follow-up-chip').length === 2);
  const up1 = fb1.querySelector('.fb-up'); const down1 = fb1.querySelector('.fb-down'); const st1 = fb1.querySelector('.fb-status');
  check('two vote buttons labelled', up1.textContent === '👍 도움 됐어요' && down1.textContent === '👎 아쉬워요' && up1.getAttribute('aria-pressed') === 'false' && down1.getAttribute('aria-pressed') === 'false');
  check('no feedback call before click', feedbackCalls.length === 0);
  feedbackReply = { status: 200, body: { ok: true, duplicate: false, id: 1, event_type: 'vote', vote: 'up' } };
  await clickAll(up1);
  const c1 = feedbackCalls[feedbackCalls.length - 1];
  check('vote up payload', c1.body.action === 'qa_feedback' && c1.body.event_type === 'vote' && c1.body.vote === 'up' && c1.body.source_kind === 'school_qa' && c1.body.is_test === false, c1.body);
  check('vote payload question/preview/outcome/matched_by/intent', c1.body.question_text === '2025년 서울 조퇴 구두보고 비율 알려줘' && c1.body.answer_preview.startsWith('2025년 서울 조퇴 구두보고 비율은 12.3%입니다.') && c1.body.answer_preview.length <= 120 && c1.body.outcome === 'answered' && c1.body.matched_by === 'rule' && c1.body.intent === 'ratio', c1.body);
  check('vote device id 32hex stored in shared key', /^[a-f0-9]{32}$/.test(c1.body.device_id) && storage.get('beagu-widget-device-v1') === c1.body.device_id);
  check('vote uses keepalive', c1.opts.keepalive === true && c1.opts.method === 'POST');
  check('vote locked + thanks', up1.disabled === true && down1.disabled === true && up1.getAttribute('aria-pressed') === 'true' && up1.classList.contains('is-chosen') && st1.textContent === '소중한 의견 고마워요!');
  await clickAll(down1); await clickAll(up1); await flush();
  check('no duplicate send after vote', feedbackCalls.length === 1);
  // 다시 렌더해도 같은 말풍선에는 버튼 한 벌만
  context.appendAnswerFeedback(b1, { question: 'q', answerPreview: 'a', outcome: 'answered', matchedBy: null, intent: null });
  check('feedback not duplicated in one bubble', b1.querySelectorAll('.msg-feedback').length === 1);

  // 3-3) 전송 실패 → 되돌리고 다시 누를 수 있다
  const b2 = render({ status: 'service_answer', intent: 'service_faq', message: 'FAQ 답변입니다.', follow_ups: [] }, true, '배구지수 높으면 좋은 학교인가요?');
  const fb2 = b2.querySelector('.msg-feedback');
  const up2 = fb2.querySelector('.fb-up'); const st2 = fb2.querySelector('.fb-status');
  feedbackReply = { status: 503, body: { error: 'FEEDBACK_UNAVAILABLE' } };
  await clickAll(up2);
  check('failed vote re-enables buttons', up2.disabled === false && fb2.querySelector('.fb-down').disabled === false && st2.textContent === '잠시 후 다시 시도해 주세요.' && !up2.classList.contains('is-chosen'));
  feedbackReply = { status: 200, body: { ok: true, duplicate: false, id: 2 } };
  const votesBeforeRetry = feedbackCalls.filter((x) => x.body.event_type === 'vote').length;
  await clickAll(up2);
  check('retry after failure sends once', feedbackCalls.filter((x) => x.body.event_type === 'vote').length === votesBeforeRetry + 1 && st2.textContent === '소중한 의견 고마워요!' && up2.disabled === true);
  const c2 = feedbackCalls[feedbackCalls.length - 1].body;
  check('service_answer vote outcome', c2.outcome === 'service_answer' && c2.intent === 'service_faq' && c2.matched_by === null, c2);

  // 3-4) 후속 질문 칩 클릭 → followup_click + 기존 질문 전송 유지(추적만, 질문 전송은 그대로 호출)
  const b3 = render(answered, true, '2025년 서울 조퇴 구두보고 비율 알려줘');
  const chip = b3.querySelectorAll('.follow-up-chip')[0];
  check('follow-up chip rendered', !!chip && chip.textContent === '그럼 작년에는?');
  const sent = [];
  const origSubmit = context.submitQuestion;
  context.submitQuestion = (q) => { sent.push(q); };
  const before = feedbackCalls.length;
  await clickAll(chip);
  context.submitQuestion = origSubmit;
  await flush();
  const fc = feedbackCalls[before];
  check('followup click sends followup_click', feedbackCalls.length === before + 1 && fc.body.action === 'qa_feedback' && fc.body.event_type === 'followup_click' && fc.body.vote === null, fc && fc.body);
  check('followup payload text/question/outcome', fc.body.followup_text === '2024년 서울 조퇴 구두보고 비율 알려줘' && fc.body.question_text === '2025년 서울 조퇴 구두보고 비율 알려줘' && fc.body.outcome === 'answered' && fc.body.intent === 'ratio' && fc.body.source_kind === 'school_qa', fc.body);
  check('followup still submits question', sent.length === 1 && sent[0] === '2024년 서울 조퇴 구두보고 비율 알려줘');
  check('followup click uses keepalive', fc.opts.keepalive === true);

  // 3-5) 운영자 기기·자동화 브라우저 → is_test true
  storage.set('beagu-owner-device-v1', '1');
  const b4 = render({ status: 'clarify', message: '어느 학교를 말씀하시는 걸까요?', follow_ups: [] }, true, '그 학교 어때?');
  check('clarify bubble gets feedback', !!b4.querySelector('.msg-feedback'));
  await clickAll(b4.querySelector('.fb-down'));
  check('owner device sends is_test true', feedbackCalls[feedbackCalls.length - 1].body.is_test === true && feedbackCalls[feedbackCalls.length - 1].body.vote === 'down');
  storage.delete('beagu-owner-device-v1');
  navStub.webdriver = true;
  const b5 = render({ status: 'tie_hold', message: '동률로 판단 보류된 항목이에요.', follow_ups: [] }, true, '서울 뭐야?');
  await clickAll(b5.querySelector('.fb-up'));
  check('webdriver sends is_test true', feedbackCalls[feedbackCalls.length - 1].body.is_test === true && feedbackCalls[feedbackCalls.length - 1].body.outcome === 'tie_hold');
  navStub.webdriver = false;

  // 3-6) 제외: 잠금·안내 카드, 오류, 지난 대화 재생
  for (const [label, data] of [
    ['level_locked', { status: 'level_locked', message: '개별 학교 상세는 Lv.1 이상만 볼 수 있어요.' }],
    ['level_required', { status: 'level_required', required_level: 2, message: '이 정보는 Lv.2 이상에서 열려요.' }],
    ['provider_unavailable', { status: 'provider_unavailable', message: '지금은 답을 만들지 못했어요.' }],
    ['burst_limited', { status: 'burst_limited', message: '질문이 너무 빨라요.' }],
  ]) {
    const b = render(data, true, '질문');
    check('no feedback for ' + label, !b.querySelector('.msg-feedback'));
  }
  const replay = render(answered, false);
  check('no feedback on history replay (live=false)', !replay.querySelector('.msg-feedback'));
  const replayChipCalls = feedbackCalls.length;
  const replayChip = replay.querySelectorAll('.follow-up-chip')[0];
  const submitBackup = context.submitQuestion; context.submitQuestion = () => {};
  await clickAll(replayChip); await flush();
  context.submitQuestion = submitBackup;
  check('replay chip click does not track', feedbackCalls.length === replayChipCalls);

  // 3-7) 회원번호 카드·결과는 투표 버튼 위에 온다
  const b6 = render(answered, true, '2025년 서울 조퇴 구두보고 비율 알려줘');
  context.appendMemberLostCard(b6);
  const order = b6.children.map((c) => c.className);
  check('member lost card inserted before feedback', b6.querySelector('.member-lost-card') && order.indexOf('member-lost-card') < order.indexOf('msg-feedback'), order);
  const b7 = render(answered, true, '2025년 서울 조퇴 구두보고 비율 알려줘');
  context.appendMemberCodeCard(b7);
  const order2 = b7.children.map((c) => c.className);
  check('member code card inserted before feedback', b7.querySelector('.member-code-card') && order2.indexOf('member-code-card') < order2.indexOf('msg-feedback'), order2);

  // 3-8) fail-closed: fetch가 던져도 흐름을 막지 않는다
  const b8 = render(answered, true, '질문');
  const realFetch = context.fetch;
  context.fetch = async () => { throw new Error('offline'); };
  await clickAll(b8.querySelector('.fb-up'));
  context.fetch = realFetch;
  check('network throw handled gracefully', b8.querySelector('.fb-status').textContent === '잠시 후 다시 시도해 주세요.' && b8.querySelector('.fb-up').disabled === false);

  console.log('PASS: bolly feedback v2.02.11 (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exit(1); });
