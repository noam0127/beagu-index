'use strict';
const { inlineAppsInSync } = require('./helpers/inline-app-sync.cjs');
/*
 * v2.02.37f 로컬 배치 43차 계약 검증 (2026-12-30 · 로컬 커밋만, 정오 통합 배포 대기)
 *
 * 석담님 지시: 회원번호 분실 찾기 폼 — '2학기'·'1학기'·'3월'처럼 대략적인 참여 주차(째 주·주차·초/중순/하순/말·
 * 모름·날짜 숫자 등) 없이 넓게 적었을 때, 폼에서 직접
 *   "대략 몇 월 몇째 주쯤 참여하셨나요? (기억나지 않으시면 '모름'을 입력해 주세요)"
 * 를 물어 답(주차 또는 '모름')을 받아 date_text 에 함께 저장(public.web_feedback_v1 · beagu-web-feedback-v1 submit)한다.
 *
 * 검증 범위
 *  1) 정적 계약 — 실제 분실 찾기 폼 4곳(기본대화 index.html·school-qa.html 인라인 카드, 볼리 위젯 lost 카드, 회원번호 찾기 ③ 참여 학교·시기)
 *  2) VM 단위 — lostDateNeedsWeek / lostWeekCombine (4곳의 같은 규칙)
 *  3) Edge(beagu-web-feedback-v1) 자동 대조 파서 정합성 — 합친 date_text 가 N월 N째 주 창으로 읽히는지
 *  4) VM 동작 — appendMemberLostCard: 모호 입력 → 질문 노출·전송 0 → 주차/모름 답 → combined date_text 로 1회 전송,
 *     구체적 입력은 질문 없이 바로 전송
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); } passed += 1; };

const QUESTION = "대략 몇 월 몇째 주쯤 참여하셨나요? (기억나지 않으시면 '모름'을 입력해 주세요)";
const widget = read('js/beagu-bolly-widget-v1.js');
const finder = read('js/beagu-member-finder-v1.js');
const pageHtml = { 'index.html': read('index.html'), 'school-qa.html': read('school-qa.html') };

// ── 1. 정적 계약: 4곳 모두 질문·헬퍼·'모름' 버튼·date_text 결합 저장 ──────────────
{
  check('위젯: 질문 문구 · 주차 질문 상자 · 모름 버튼', widget.includes(QUESTION) && widget.includes('data-lost-week-box=') && widget.includes('data-lost-week-unknown=') && widget.includes('data-lost-week=') && widget.includes('>모름</button>'));
  check('위젯: 헬퍼 2종 + date_text 결합 전송', widget.includes('function lostDateNeedsWeek(text)') && widget.includes('function lostWeekCombine(date, week)') && widget.includes("date_text: dateText") && widget.includes('dateText = lostWeekCombine(date, week)'));
  check('위젯: lost 카드 상태에 weekAsk·week 추가(재렌더에도 유지)', widget.includes("card: { type: 'lost', school: prefillSchool || '', date: prefillDate || '', weekAsk: false, week: '', status: '', error: false, busy: false, done: false }") && widget.includes('c.weekAsk') && widget.includes("wm.card.week = '모름'"));
  check('위젯: 입력·Enter·모름 클릭 핸들러', widget.includes("else if (t.dataset.lostWeek !== undefined) { const m = state.chat[Number(t.dataset.lostWeek)]; if (m && m.card) m.card.week = t.value; }") && widget.includes("if (t.dataset.lostWeek !== undefined) { event.preventDefault(); void submitCard(Number(t.dataset.lostWeek)); }") && widget.includes('data-lost-week-unknown]'));
  check('위젯: 질문 상자를 연 뒤 입력칸으로 초점', widget.includes("body.querySelector('[data-lost-week=\"' + index + '\"]')"));
  check('위젯: 기존 참여 주차 안내 문구 유지(배치 40차)', widget.includes('data-lost-week-hint="1"') && widget.includes('대략적인 참여 주차(예: ○월 ○째 주)라도 함께 적어 주세요.'));

  for (const p of ['index.html', 'school-qa.html']) {
    const html = pageHtml[p];
    check(p + ': 질문 문구 · 주차 질문 상자 · 모름 버튼', html.includes(QUESTION) && html.includes('member-lost-week') && html.includes('unknownBtn.textContent = "모름"'));
    check(p + ': 헬퍼 2종 + date_text 결합 전송', html.includes('function lostDateNeedsWeek(text)') && html.includes('function lostWeekCombine(date, week)') && html.includes('date_text: dateText') && html.includes('dateText = lostWeekCombine(date, week)'));
    check(p + ': weekBox 를 dateHint 아래에 두고(기존 흐름 유지) 처음엔 숨김', html.includes('weekBox.hidden = true;') && html.includes('card.appendChild(dateHint);\n  card.appendChild(weekBox);') && html.includes('.msg.bot .member-lost-card .member-lost-week[hidden] { display: none; }'));
    check(p + ': 모호할 때만 질문(needWeek && !weekAsked) · 답 없으면 안내', html.includes('if (needWeek && !weekAsked) {') && html.includes("대략적으로라도 참여한 주차를 적어 주시거나 '모름'을 눌러 주세요."));
    check(p + ': 주차 입력 Enter 제출(IME 조합 가드)', html.includes('if (event.isComposing || event.keyCode === 229) return; event.preventDefault(); void submit(); } });'));
  }
  {
    // v2.02.45(지시 #69158): index.html 만 「오늘의 한 줄」 상자를 지워 school-qa.html 과 그 조각만큼 다르다 — 그 조각을 걷어 내고 나머지가 같은지 본다.
    check('index.html and school-qa.html inline apps stay in sync', inlineAppsInSync(pageHtml['index.html'], pageHtml['school-qa.html']));
  }

  const finderUnescaped = finder.replace(/\\'/g, "'");
  check('회원번호 찾기 ③: 질문 문구 · 주차 질문 상자 · 모름 버튼 · 헬퍼', finderUnescaped.includes(QUESTION) && finder.includes('id="beaguMfWeekBox"') && finder.includes('id="beaguMfWeekUnknown"') && finder.includes('id="beaguMfWeek"') && finder.includes('function lostDateNeedsWeek(text)') && finder.includes('function lostWeekCombine(date, week)'));
  check('회원번호 찾기 ③: 모호할 때만 열리고(when + lostWeekCombine) 모름 클릭 → askBolly', finder.includes('var needWeek = lostDateNeedsWeek(when);') && finder.includes('els.weekUnknown.addEventListener') && finder.includes("els.week.value = '모름'; askBolly();") && finder.includes('when = lostWeekCombine(when, week);'));
  check('회원번호 찾기 ③: 기존 주차 안내 문구·placeholder 유지(배치 40차)', finder.includes('id="beaguMfWhenHint"') && finder.includes('대략적인 참여 주차(예: ○월 ○째 주)라도 함께 적어 주세요.') && finder.includes('3월 둘째 주'));
  check('회원번호 찾기: 다시 열면 주차 질문 상태 초기화', finder.includes('weekAsked = false;\n    if (els.weekBox) els.weekBox.hidden = true;'));
}

// ── 2. VM 단위: lostDateNeedsWeek · lostWeekCombine (4곳 같은 규칙) ───────────────
function loadHelpers(code, startAt, endAt) {
  const s = code.indexOf(startAt);
  const e = code.indexOf(endAt, s);
  assert.ok(s > 0 && e > s, 'slice ' + startAt);
  const slice = code.slice(s, e);
  const ctx = vm.createContext({});
  vm.runInContext(slice + '\nthis.__h = { lostDateNeedsWeek: lostDateNeedsWeek, lostWeekCombine: lostWeekCombine };', ctx, { filename: startAt });
  return ctx.__h;
}
const helperSources = {
  'index.html': loadHelpers(pageHtml['index.html'].match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1], 'function lostDateNeedsWeek', 'function appendMemberLostCard'),
  'school-qa.html': loadHelpers(pageHtml['school-qa.html'].match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1], 'function lostDateNeedsWeek', 'function appendMemberLostCard'),
  widget: loadHelpers(widget, 'function lostDateNeedsWeek', 'function openLostFlow'),
  finder: loadHelpers(finder, 'function lostDateNeedsWeek', 'function askBolly'),
};
const ASK = ['2학기', '1학기', '3월', '12월', '2025년 3월', '2025년', '지난 학기', '작년 2학기', '올해', '봄'];
const SKIP = ['', '12월 첫째 주', '12월 3일', '2025-03-12', '2025년 3월 12일', '3/12', '3월 초', '3월 초순', '3월 중순', '3월 말', '2학기 초', '2학기 말', '12월 2째 주', '12월 2주', '3주차', '모름', '3월 모름', '2학기 3월 둘째 주', '잘 모르겠어요', '어제', '지난주', '3주 전', '12월 3일 · 12월 · 12월 첫째 주'];
for (const [src, h] of Object.entries(helperSources)) {
  check(src + ': 넓은 시기(2학기·1학기·○월 등) → 주차 질문 필요', ASK.every((t) => h.lostDateNeedsWeek(t) === true), ASK.filter((t) => !h.lostDateNeedsWeek(t)));
  check(src + ': 구체적 주차·날짜·초/중/말·모름·상대표현 → 질문 없음', SKIP.every((t) => h.lostDateNeedsWeek(t) === false), SKIP.filter((t) => h.lostDateNeedsWeek(t)));
}
{
  const h = helperSources['index.html'];
  check('결합: 2학기 + 3월 둘째 주 → "2학기 3월 둘째 주"', h.lostWeekCombine('2학기', '3월 둘째 주') === '2학기 3월 둘째 주');
  check('결합: 3월 + 둘째 주 → "3월 둘째 주"(월과 주차가 붙어 Edge 주차 해석)', h.lostWeekCombine('3월', '둘째 주') === '3월 둘째 주');
  check('결합: 2학기 + 모름 → "2학기 모름"', h.lostWeekCombine('2학기', '모름') === '2학기 모름');
  check('결합: 답 없음 → 원래 시기 그대로', h.lostWeekCombine('3월', '') === '3월');
  check('결합: 원래 시기가 비어도 앞 공백 없음', h.lostWeekCombine('', '3월 첫째 주') === '3월 첫째 주');
  const longBase = '2025년 2학기 '.repeat(6).trim();
  const capped = h.lostWeekCombine(longBase, '3월 둘째 주');
  check('결합: date_text 60자 제한(Edge str(date_text, 60)) 안에서 주차 답 보존', capped.length <= 60 && capped.endsWith('3월 둘째 주'), { len: capped.length, capped });
  const longWeek = h.lostWeekCombine('2학기', '가'.repeat(40));
  check('결합: 주차 답은 24자까지만', longWeek.length <= 60 && longWeek.endsWith('가'.repeat(24)) && !longWeek.endsWith('가'.repeat(25)), longWeek.length);
}

// ── 3. Edge 자동 대조 파서(beagu-web-feedback-v1 parseReissueDate) 정합성 ─────────────
{
  // Edge parseReissueDate 3) N월 첫째·둘째…·마지막 주 정규식(공백 제거 후), 5) N월 만.
  const WEEK_RE = /(\d{1,2})월(첫째|첫|1째|1번째|1|둘째|2째|2번째|2|셋째|3째|3번째|3|넷째|4째|4번째|4|다섯째|5째|5번째|5|마지막)주/;
  const MONTH_RE = /(\d{1,2})월/;
  const comp = (s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  const h = helperSources['index.html'];
  const c1 = comp(h.lostWeekCombine('3월', '둘째 주'));
  const c2 = comp(h.lostWeekCombine('2학기', '3월 둘째 주'));
  const c3 = comp(h.lostWeekCombine('2학기', '모름'));
  check('Edge 파서: "3월"+"둘째 주" → N월 N째 주 정규식 일치(월 범위보다 좁은 주차 창)', WEEK_RE.test(c1) && WEEK_RE.exec(c1)[1] === '3');
  check('Edge 파서: "2학기"+"3월 둘째 주" → N월 N째 주 정규식 일치', WEEK_RE.test(c2) && WEEK_RE.exec(c2)[1] === '3');
  check('Edge 파서: "2학기"+"모름" → 날짜 해석 불가(수동 확인 대기 유지, 잘못된 자동 대조 없음)', !WEEK_RE.test(c3) && !MONTH_RE.test(c3));
  const c4 = comp(h.lostWeekCombine('2학기', '3월 12일'));
  check('Edge 파서: 주차 답에 날짜를 적어도 "3월 12일"로 읽힌다', /(\d{1,2})월(\d{1,2})일/.test(c4));
}

// ── 4. VM 동작: appendMemberLostCard — 모호 → 질문 → 답 → 결합 date_text 전송 ─────────
class ClassList {
  constructor() { this.set = new Set(); }
  add(...items) { for (const item of items) this.set.add(item); }
  remove(...items) { for (const item of items) this.set.delete(item); }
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
    this.style = { setProperty() {} };
    this.classList = new ClassList();
    this.listeners = {};
    this.attrs = {};
    this.value = '';
    this.disabled = false;
    this.hidden = false;
    this.type = '';
    this.placeholder = '';
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  appendChild(child) { child.parent = this; this.children.push(child); return child; }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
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
const documentStub = {
  createElement: (tag) => new El(tag),
  createTextNode: (t) => ({ textContent: String(t) }),
  querySelector: () => null,
  getElementById: () => null,
  addEventListener() {},
};
const calls = [];
const ctx = vm.createContext({
  document: documentStub, console,
  appendBeforeFeedback: (el, node) => el.appendChild(node),
  feedbackDeviceId: () => 'a'.repeat(32),
  feedbackApi: async (payload) => { calls.push(payload); return { ok: true, status: 200, data: { ok: true, id: 900 + calls.length, duplicate: false, status: 'pending' } }; },
  rateLimitNotice: () => 'rate limited',
  startLostToss: () => {},
  tossGameFinish: () => {},
  pollMemberLostStatus: () => {},
  showMemberLostIssuedResult: () => {},
  showMemberLostPendingResult: () => {},
  appendMemberCodeCard: () => {},
  appendLegacyRecoverCard: () => {},
  location: { pathname: '/school-qa.html', search: '' },
});
{
  const js = pageHtml['school-qa.html'].match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1];
  const slice = js.slice(js.indexOf('function lostDateNeedsWeek'), js.indexOf('function feedbackStatusCard(it)'));
  vm.runInContext(slice, ctx, { filename: 'appendMemberLostCard' });
}
const click = async (btn) => { for (const fn of btn.listeners.click || []) await fn(); };
(async () => {
  // 4-1) 모호 입력 '2학기' → 질문만 열고 전송 0 → 주차 답 '3월 둘째 주' → 결합 전송
  {
    const bubble = new El('div');
    ctx.appendMemberLostCard(bubble);
    const card = bubble.querySelector('.member-lost-card');
    const inputs0 = card.querySelectorAll('input');
    check('카드 생성 직후 입력칸은 학교·시기 2개(주차 질문 상자는 비어 있고 숨김)', inputs0.length === 2 && card.querySelector('.member-lost-week') !== null && card.querySelector('.member-lost-week').hidden === true);
    const school = inputs0[0], date = inputs0[1];
    const submit = card.querySelector('.member-lost-submit');
    const status = card.querySelector('.member-lost-status');
    school.value = '배구지수 테스트초'; date.value = '2학기';
    const before = calls.length;
    await click(submit);
    check('모호한 시기(2학기): 첫 클릭은 전송하지 않고 멈춘다', calls.length === before);
    const weekBox = card.querySelector('.member-lost-week');
    check('모호한 시기(2학기): 주차 질문 상자가 열린다', weekBox.hidden === false);
    const inputs1 = card.querySelectorAll('input');
    const weekInput = inputs1[2];
    check('질문 문구: 대략 몇 월 몇째 주쯤 참여하셨나요? (기억나지 않으시면 \'모름\'을 입력해 주세요)', weekBox.textContent.includes(QUESTION) && weekInput && weekInput.placeholder.includes('3월 둘째 주'));
    check('빠른 \'모름\' 버튼이 질문 상자 안에 있다', weekBox.querySelector('.member-lost-code') && weekBox.querySelector('.member-lost-code').textContent === '모름');
    // 답 없이 다시 제출 → 오류 안내 · 전송 0
    await click(submit);
    check('주차 답 없이 다시 제출하면 안내하고 전송하지 않는다', calls.length === before && status.textContent.includes('주차를 적어 주시거나') && status.classList.contains('is-error'));
    // 주차 답 입력 후 Enter 로 제출 → 함께 저장
    weekInput.value = '3월 둘째 주';
    for (const fn of weekInput.listeners.keydown || []) await fn({ key: 'Enter', preventDefault() {} });
    check('주차 답을 넣고 Enter → date_text 에 함께 저장해 1회 전송', calls.length === before + 1 && calls[before].kind === 'member_lost' && calls[before].school_text === '배구지수 테스트초' && calls[before].date_text === '2학기 3월 둘째 주', calls[before]);
  }
  // 4-2) 모호 입력 '3월' → 질문 → 빠른 '모름' 버튼 → "3월 모름" 전송
  {
    const bubble = new El('div');
    ctx.appendMemberLostCard(bubble);
    const card = bubble.querySelector('.member-lost-card');
    const inputs = card.querySelectorAll('input');
    inputs[0].value = '배구지수 테스트초'; inputs[1].value = '3월';
    const submit = card.querySelector('.member-lost-submit');
    const before = calls.length;
    await click(submit);
    check('모호한 시기(3월): 질문 상자가 열리고 전송 0', card.querySelector('.member-lost-week').hidden === false && calls.length === before);
    const unknownBtn = card.querySelector('.member-lost-week').querySelector('.member-lost-code');
    await click(unknownBtn);
    check("'모름' 버튼 → \"3월 모름\" 으로 정상 전송", calls.length === before + 1 && calls[before].date_text === '3월 모름' && calls[before].school_text === '배구지수 테스트초', calls[before]);
  }
  // 4-3) 구체적 입력 '12월 첫째 주' → 질문 없이 바로 전송(기존 흐름 그대로)
  {
    const bubble = new El('div');
    ctx.appendMemberLostCard(bubble);
    const card = bubble.querySelector('.member-lost-card');
    const inputs = card.querySelectorAll('input');
    inputs[0].value = '배구지수 테스트초'; inputs[1].value = '12월 첫째 주';
    const submit = card.querySelector('.member-lost-submit');
    const before = calls.length;
    await click(submit);
    check('구체적 시기(12월 첫째 주): 질문 없이 바로 1회 전송 · date_text 그대로', calls.length === before + 1 && calls[before].date_text === '12월 첫째 주' && card.querySelector('.member-lost-week').hidden === true, calls[before]);
  }
  // 4-4) 모호 → 질문 후 시기를 구체적으로 고치면 질문을 접고 바로 전송
  {
    const bubble = new El('div');
    ctx.appendMemberLostCard(bubble);
    const card = bubble.querySelector('.member-lost-card');
    const inputs = card.querySelectorAll('input');
    inputs[0].value = '배구지수 테스트초'; inputs[1].value = '2학기';
    const submit = card.querySelector('.member-lost-submit');
    const before = calls.length;
    await click(submit);
    inputs[1].value = '10월 30일';
    await click(submit);
    check('질문이 열린 뒤 시기를 구체적으로 고치면 질문을 접고 그 값으로 전송', calls.length === before + 1 && calls[before].date_text === '10월 30일' && card.querySelector('.member-lost-week').hidden === true, calls[before]);
  }
  console.log('PASS v202237f local batch 43 (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exit(1); });
