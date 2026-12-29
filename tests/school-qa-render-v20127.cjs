'use strict';
/*
 * v2.01.27 school-qa.html — 새 AI 의도 응답 렌더링 정적·VM 계약 검증.
 * 브라우저·네트워크 없이 school-qa.html의 인라인 스크립트를 최소 DOM 스텁에서
 * 실행해 renderAssistantPayload가 서버 응답(v23 계약)을 어떻게 그리는지 확인한다.
 * 서버 응답은 모두 합성이며 실제 학교·설문 자료가 아니다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'school-qa.html'), 'utf8');
const match = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
assert.ok(match, 'school-qa.html inline script found');
const script = match[1];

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
  append(...nodes) { for (const node of nodes) this.children.push(node); }
  remove() {}
  focus() {}
  contains(node) { return this.children.includes(node); }
  scrollIntoView() {}
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
  querySelector(sel) {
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
  getElementById: elementFor,
  querySelector: (sel) => elementFor('query:' + sel),
  querySelectorAll: () => [],
  createElement: (tag) => new El(tag),
  addEventListener() {},
  activeElement: null,
  documentElement: Object.assign(new El('html'), { style: { setProperty() {} } }),
  body: new El('body'),
};

const fetchStub = async () => ({
  status: 200,
  json: async () => ({ status: 'ok', user_level: 0, auth_kind: 'public', remaining: 5, limit: 5 }),
});

const context = vm.createContext({
  document: documentStub,
  window: { addEventListener() {}, confirm: () => true },
  localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  fetch: fetchStub,
  console,
  setTimeout,
  clearTimeout,
  Intl,
  URL,
});
vm.runInContext(script, context, { filename: 'school-qa.html' });

const messagesEl = elementFor('messages');
const reset = () => { messagesEl.children.length = 0; };
const botMessages = () => messagesEl.children.filter((c) => String(c.className).includes('msg bot'));
const lastBot = () => botMessages()[botMessages().length - 1];
const rowsOf = (el) => el.querySelectorAll('.answer-row').map((row) => ({
  key: row.querySelector('.answer-row-key').textContent,
  value: row.querySelector('.answer-row-val').textContent,
  muted: String(row.querySelector('.answer-row-val').className).split(/\s+/).includes('muted'),
}));
const render = (data) => { reset(); context.renderAssistantPayload(data); return lastBot(); };

const FALLBACK = '대상 학교가 적어 답변을 공개할 수 없습니다.';
let passed = 0;
const check = (ok, label) => { assert.ok(ok, label); passed++; };

// 1) interpretation — result 없는 answered도 서버 message를 그대로 보여 준다(폴백 아님).
{
  const el = render({ status: 'answered', intent: 'interpretation', topic: 'index_meaning', message: '배구지수는 순위 지표가 아닙니다.' });
  check(el.textContent === '배구지수는 순위 지표가 아닙니다.', 'interpretation message');
  check(el.querySelector('.answer-rows') === undefined || rowsOf(el).length === 0, 'interpretation has no rows');
}

// 2) compare(percentile / question) — message + 학교별 값 행.
{
  const el = render({
    status: 'answered', intent: 'compare', metric: 'percentile', year: 2025,
    values: [{ school_name: '해강초등학교', value: 99.52 }, { school_name: '한라초등학교', value: 93.82 }],
    message: '2025년 공개 백분위 비교입니다.',
  });
  check(el.textContent.includes('2025년 공개 백분위 비교입니다.'), 'compare percentile message');
  assert.deepEqual(rowsOf(el), [
    { key: '해강초등학교', value: '백분위 99.52', muted: false },
    { key: '한라초등학교', value: '백분위 93.82', muted: false },
  ]);
  passed++;
}
{
  const el = render({
    status: 'answered', intent: 'compare', metric: 'question', year: 2025,
    values: [
      { school_name: '해강초등학교', value_label: '④ 안 하면 누가 하라고 시킨다(강요)', status: 'answered' },
      { school_name: '한라초등학교', value_label: null, status: 'no_data' },
    ],
    message: '문항 대표값 비교입니다.',
  });
  assert.deepEqual(rowsOf(el), [
    { key: '해강초등학교', value: '「④ 안 하면 누가 하라고 시킨다(강요)」', muted: false },
    { key: '한라초등학교', value: '자료 없음', muted: true },
  ]);
  passed++;
}

// 3) region_compare — 시도별 값 행, private 쪽은 서버 문구.
{
  const el = render({
    status: 'answered', intent: 'region_compare', year: 2025,
    sides: [
      { sido: '강원특별자치도', status: 'answered', value_label: '① 믿을 수 없다', numerator: 1, denominator: 5, region_total: 355, percent: 20 },
      { sido: '제주특별자치도', status: 'private', message: '유효 응답이 3개교 미만이어 소표본 보호로 수치를 안내할 수 없습니다.' },
    ],
    message: '시도 비교입니다.',
  });
  assert.deepEqual(rowsOf(el), [
    { key: '강원특별자치도', value: '「① 믿을 수 없다」 · 유효 응답 5개교 중 1개교(20%) · 지역 전체 355개교', muted: false },
    { key: '제주특별자치도', value: '유효 응답이 3개교 미만이어 소표본 보호로 수치를 안내할 수 없습니다.', muted: true },
  ]);
  passed++;
}

// 4) trend(values) — 연도별 상태 행.
{
  const el = render({
    status: 'answered', intent: 'trend', year: null, item_label: '토요근무',
    values: [
      { year: 2023, status: 'not_surveyed' },
      { year: 2024, status: 'unpublished' },
      { year: 2025, status: 'answered', percent: 82, numerator: 82, denominator: 100, value_label: '없다' },
      { year: 2026, status: 'private' },
    ],
    message: '연도별 대표값입니다.',
  });
  assert.deepEqual(rowsOf(el), [
    { key: '2023년', value: '문항 없음', muted: true },
    { key: '2024년', value: '공개 승인 전', muted: true },
    { key: '2025년', value: '「없다」 (82/100개교, 82%)', muted: false },
    { key: '2026년', value: '소표본 비공개', muted: true },
  ]);
  passed++;
}

// 5) trend(series, percentile) — 연도 키 행.
{
  const el = render({
    status: 'answered', intent: 'trend', metric: 'percentile', school_name: '한라초등학교',
    series: { '2023': null, '2024': null, '2025': 58.3, '2026': null },
    message: '2025년 기준 공개 백분위입니다.',
  });
  assert.deepEqual(rowsOf(el), [
    { key: '2023년 백분위', value: '공개 자료 없음', muted: true },
    { key: '2024년 백분위', value: '공개 자료 없음', muted: true },
    { key: '2025년 백분위', value: '58.3', muted: false },
    { key: '2026년 백분위', value: '공개 자료 없음', muted: true },
  ]);
  passed++;
}

// 6) composite_search — matched_schools 목록(허용 형식만 링크), private는 서버 문구.
{
  const el = render({
    status: 'answered', intent: 'composite_search', matched_count: 3, valid_school_count: 7,
    matched_schools: [
      { school_id: '7201001', school_name: '가람초등학교', school_url: 'school-report.html?school_id=7201001' },
      { school_id: '7201002', school_name: '나래초등학교', school_url: 'school-report.html?school_id=7201002' },
      { school_id: '7201003', school_name: '라온초등학교', school_url: 'javascript:alert(1)' },
    ],
    message: '조건을 모두 만족하는 학교는 3개교입니다.',
  });
  check(el.textContent.includes('조건을 모두 만족하는 학교는 3개교입니다.'), 'composite message');
  const items = el.querySelectorAll('.region-school-item');
  assert.equal(items.length, 3);
  const anchors = el.querySelectorAll('a');
  assert.equal(anchors.length, 2, 'only internal school-report links allowed');
  assert.equal(anchors[0].href, 'school-report.html?school_id=7201001');
  check(!el.textContent.includes(FALLBACK), 'composite not fallback');
  passed++;
}
{
  const serverMessage = '조건을 확인할 수 있는 유효 응답 학교가 적어 답변을 공개할 수 없습니다.';
  const el = render({ status: 'private', intent: 'composite_search', message: serverMessage });
  check(el.textContent === serverMessage, 'composite private keeps server message');
  check(el.textContent !== FALLBACK, 'composite private not generic fallback');
}

// 7) result 없는 answered·기존 result 응답 회귀 없음.
{
  const el = render({ status: 'answered', intent: 'unknown_future', message: '새 응답 문구' });
  check(el.textContent === '새 응답 문구', 'answered without result uses message');
}
{
  const el = render({
    status: 'answered', intent: 'ratio',
    result: {
      status: 'answered', year: 2025, region: '부산광역시', item_label: '토요일 방과후 근무',
      value_label: '없다', numerator_schools: 82, denominator_schools: 100,
      region_total_schools: 305, response_rate_percent: 32.8, excluded_tie_schools: 0,
    },
  });
  check(el.textContent.includes('2025년 부산광역시 토요일 방과후 근무: 가장 많이 나온 답은 「없다」입니다.'), 'ratio headline');
  check(el.textContent.includes('유효 응답 학교 100개교 중 82개교(82%)가 그렇게 답했습니다.'), 'ratio numerator line');
  check(el.textContent.includes('유효 응답 학교 100개교 · 지역 전체 305개교 · 조사 결과를 확인할 수 있는 학교 비율 32.8%'), 'ratio denominator');
  check(!el.textContent.includes('응답률'), 'ratio denominator no 응답률 wording');
}
{
  const el = render({ status: 'private', result: { status: 'private', message: '소표본 비공개입니다.' } });
  check(el.textContent === '소표본 비공개입니다.', 'legacy private result');
}
{
  const el = render({ status: 'tie_hold', result: { status: 'tie_hold', year: 2025, region: '부산', item_label: '친목회' } });
  check(el.textContent.includes('응답이 갈려 하나로 단정하기 어려워 판단을 보류합니다.'), 'tie_hold headline');
}
{
  const el = render({ status: 'level_locked', intent: 'trend', message: '개별 학교의 연도별 조사 결과는 Lv.1 이상만 볼 수 있습니다.' });
  check(el.textContent === '개별 학교의 연도별 조사 결과는 Lv.1 이상만 볼 수 있습니다.', 'level_locked message');
}

// 8) 기존 의도 렌더링 회귀 없음: service_answer · clarify · region_schools · school_info · school_item.
{
  const el = render({ status: 'service_answer', answer: '배구지수는 참고 지표입니다.', url: 'faq.html', url_label: 'FAQ' });
  check(el.textContent.includes('배구지수는 참고 지표입니다.'), 'service_answer text');
  check(el.querySelectorAll('a')[0].href === 'faq.html', 'service_answer link');
}
{
  const el = render({
    status: 'clarify',
    message: 'clarify_question 없이 message만 있는 되묻기',
    clarify_options: ['2025년 제주 토요근무 비율 알려줘', '제주 초등학교 알려줘'],
  });
  check(el.textContent.includes('clarify_question 없이 message만 있는 되묻기'), 'clarify message fallback');
  assert.equal(el.querySelectorAll('button').length, 2, 'clarify options kept');
  passed++;
}
{
  const el = render({
    status: 'answered', intent: 'region_schools', region: '강원특별자치도',
    total_schools: 355, message: '강원특별자치도의 운영 중인 초등학교는 모두 355개교입니다.',
    sample_schools: [{ school_name: '가산초등학교', school_url: 'school-report.html?school_id=7812050', support_office: '강원특별자치도춘천교육지원청' }],
    links: { home: '/', school_report: 'school-report.html' },
  });
  check(el.textContent.includes('총 355개교'), 'region_schools badge');
  assert.equal(el.querySelectorAll('.region-school-item').length, 1);
  passed++;
}
{
  const el = render({ status: 'answered', intent: 'school_info', school_name: '해강초등학교', message: '해강초등학교 기본정보입니다.', school_url: 'school-report.html?school_id=7211080' });
  check(el.textContent.includes('해강초등학교 기본정보입니다.'), 'school_info message');
  check(el.querySelectorAll('a').length === 1, 'school_info link');
}
{
  const el = render({ status: 'answered', intent: 'school_item', year: 2025, item_label: '친목회', value_label: '① 안 한다', message: '2025년 해강초등학교의 「친목회」 대표값은 「① 안 한다」입니다.', school_url: 'school-report.html?school_id=7211080' });
  check(el.textContent.includes('대표값은 「① 안 한다」입니다.'), 'school_item message');
  check(el.querySelectorAll('a').length === 1, 'school_item link');
}

// 9) 정적 계약 — textContent만 사용(새 렌더러에 innerHTML 없음), plan_context 후속 문맥 연결.
{
  assert.doesNotMatch(script, /innerHTML/, 'no innerHTML in school-qa.html script');
  assert.match(script, /if \(lastPlanContext\) askPayload\.context = lastPlanContext;/);
  assert.match(script, /rememberPlanContext\(data\);/);
  assert.match(script, /lastPlanContext = null;/);
  assert.match(script, /function rememberPlanContext\(data\)/);
  passed++;
}

console.log(`PASS: school-qa.html v2.01.27 intent rendering contract (${passed} checks)`);
