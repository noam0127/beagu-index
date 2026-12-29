'use strict';
/*
 * v2.01.36 school-qa.html — answer_links 링크 칩 렌더링 정적·VM 계약 검증.
 * 브라우저·네트워크 없이 school-qa.html의 인라인 스크립트를 최소 DOM 스텁에서
 * 실행해 answered 응답의 answer_links / result.answer_links가 어떻게 그려지는지,
 * 없는 응답은 이전과 같은지, 위험한 href가 걸러지는지, 같은 링크가 중복되지
 * 않는지 확인한다. 서버 응답은 모두 합성이며 실제 학교·설문 자료가 아니다.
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
const render = (data) => { reset(); context.renderAssistantPayload(data); return lastBot(); };
const chipsOf = (el) => el.querySelectorAll('.answer-link');
const chipView = (el) => chipsOf(el).map((a) => ({ href: a.href, text: a.textContent }));

const FALLBACK = '대상 학교가 적어 답변을 공개할 수 없습니다.';
let passed = 0;
const check = (ok, label) => { assert.ok(ok, label); passed++; };

// 1) answer_links 정상 칩 렌더 — answered 응답의 링크 2개가 textContent 칩으로 붙는다.
{
  const el = render({
    status: 'answered', intent: 'compare', metric: 'percentile', year: 2025,
    values: [{ school_name: '해강초등학교', value: 99.52 }, { school_name: '한라초등학교', value: 93.82 }],
    message: '2025년 공개 백분위 비교입니다.',
    answer_text_source: 'ai',
    answer_links: [
      { label: '통계 보기', href: '/statistics.html' },
      { label: '학교 검색', href: '/search.html' },
    ],
  });
  check(el.textContent.includes('2025년 공개 백분위 비교입니다.'), 'compare message kept');
  check(el.querySelectorAll('.answer-row').length === 2, 'compare rows kept');
  assert.deepEqual(chipView(el), [
    { href: '/statistics.html', text: '통계 보기' },
    { href: '/search.html', text: '학교 검색' },
  ]);
  check(el.querySelectorAll('.answer-links').length === 1, 'one answer-links container');
  check(chipsOf(el)[0].className.includes('service-link'), 'chip uses service-link style');
  passed++;
}
// interpretation — message + answer_links, answer_text_source는 화면에 나오지 않는다.
{
  const el = render({
    status: 'answered', intent: 'interpretation', topic: 'index_meaning',
    message: '배구지수는 순위 지표가 아닙니다.',
    answer_text_source: 'ai',
    answer_links: [{ label: '통계 보기', href: '/statistics.html' }],
  });
  check(el.textContent === '배구지수는 순위 지표가 아닙니다.통계 보기', 'interpretation text + chip label only');
  check(!el.textContent.includes('answer_text_source'), 'answer_text_source not rendered');
  check(!el.textContent.includes('ai') && !el.textContent.includes('template'), 'answer_text_source value not rendered');
  assert.deepEqual(chipView(el), [{ href: '/statistics.html', text: '통계 보기' }]);
  passed++;
}
// 학교 리포트 상대경로(school-report.html?school_id=...)와 절대 같은 출처 주소도 허용.
{
  const el = render({
    status: 'answered', intent: 'trend', metric: 'percentile', school_name: '한라초등학교',
    series: { '2025': 58.3 }, message: '2025년 기준 공개 백분위입니다.',
    answer_links: [
      { label: '한라초등학교 학교 리포트', href: 'school-report.html?school_id=7211080' },
      { label: '통계 보기', href: 'https://baeguindex.com/statistics.html' },
    ],
  });
  assert.deepEqual(chipView(el), [
    { href: 'school-report.html?school_id=7211080', text: '한라초등학교 학교 리포트' },
    { href: 'https://baeguindex.com/statistics.html', text: '통계 보기' },
  ]);
  passed++;
}

// 2) result.answer_links (집계 ratio·list) — result 쪽에만 있어도 칩이 그려진다.
{
  const links = [
    { label: '통계 보기', href: '/statistics.html' },
    { label: '학교 검색', href: '/search.html' },
  ];
  for (const intent of ['ratio', 'list']) {
    const el = render({
      status: 'answered', intent,
      answer_text_source: 'ai',
      result: {
        status: 'answered', year: 2025, region: '부산광역시', item_label: '토요일 방과후 근무',
        value_label: '없다', numerator_schools: 82, denominator_schools: 100,
        region_total_schools: 305, response_rate_percent: 32.8, excluded_tie_schools: 0,
        answer_text_source: 'ai', answer_links: links,
      },
    });
    check(el.textContent.includes('가장 많이 나온 답은 「없다」입니다.'), intent + ' result headline kept');
    check(el.textContent.includes('유효 응답 학교 100개교 · 지역 전체 305개교 · 조사 결과를 확인할 수 있는 학교 비율 32.8%'), intent + ' denominator kept');
    check(!el.textContent.includes('응답률'), intent + ' no 응답률 wording');
    assert.deepEqual(chipView(el), [
      { href: '/statistics.html', text: '통계 보기' },
      { href: '/search.html', text: '학교 검색' },
    ]);
    passed++;
  }
  // 최상위와 result 양쪽에 같은 값이 있으면 한 벌만 그린다.
  const both = render({
    status: 'answered', intent: 'ratio',
    answer_links: links,
    result: {
      status: 'answered', year: 2025, region: '부산광역시', item_label: '토요일 방과후 근무',
      value_label: '없다', numerator_schools: 82, denominator_schools: 100,
      region_total_schools: 305, response_rate_percent: 32.8, excluded_tie_schools: 0,
      answer_links: links,
    },
  });
  check(chipsOf(both).length === 2, 'top-level + result answer_links not duplicated');
}

// 3) answer_links 미포함 / 빈 배열 하위 호환 — 기존 화면 그대로.
{
  const el = render({
    status: 'answered', intent: 'compare', metric: 'percentile', year: 2025,
    values: [{ school_name: '해강초등학교', value: 99.52 }],
    message: '2025년 공개 백분위 비교입니다.',
  });
  check(el.querySelectorAll('.answer-links').length === 0, 'no answer_links -> no container');
  check(el.querySelectorAll('a').length === 0, 'no answer_links -> no anchor');
  check(el.textContent.includes('백분위 99.52'), 'no answer_links -> rows unchanged');
  passed++;
}
{
  const el = render({
    status: 'answered', intent: 'interpretation', message: '안내입니다.',
    answer_links: [],
  });
  check(el.textContent === '안내입니다.', 'empty answer_links -> text unchanged');
  check(el.querySelectorAll('a').length === 0, 'empty answer_links -> no anchor');
  passed++;
}
{
  const el = render({
    status: 'answered', intent: 'school_item', year: 2025, item_label: '친목회', value_label: '① 안 한다',
    message: '2025년 해강초등학교의 「친목회」 대표값은 「① 안 한다」입니다.',
    school_url: 'school-report.html?school_id=7211080',
  });
  const anchors = el.querySelectorAll('a');
  assert.equal(anchors.length, 1);
  assert.equal(anchors[0].href, 'school-report.html?school_id=7211080');
  assert.equal(anchors[0].textContent, '학교 상세 보기 →');
  passed++;
}
{
  const el = render({
    status: 'answered', intent: 'region_schools', region: '강원특별자치도',
    total_schools: 355, message: '강원특별자치도의 운영 중인 초등학교는 모두 355개교입니다.',
    sample_schools: [{ school_name: '가산초등학교', school_url: 'school-report.html?school_id=7812050', support_office: '강원특별자치도춘천교육지원청' }],
    links: { home: '/', school_report: 'school-report.html' },
  });
  check(el.querySelectorAll('.region-school-item').length === 1, 'region_schools list kept');
  const linkChips = [];
  for (const wrap of el.querySelectorAll('.msg-links')) for (const a of wrap.children) if (a.tagName === 'A') linkChips.push(a);
  assert.equal(linkChips.length, 2, 'region_schools link chips unchanged');
  assert.equal(linkChips[0].href, 'school-report.html');
  assert.equal(linkChips[1].href, '/');
  passed++;
}
// answered가 아닌 상태에는 answer_links가 와도 그리지 않는다(서버 계약 밖).
{
  const el = render({
    status: 'clarify', message: '어느 지역을 말씀하시나요?',
    clarify_options: ['부산', '강원'],
    answer_links: [{ label: '통계 보기', href: '/statistics.html' }],
  });
  check(el.querySelectorAll('a').length === 0, 'non-answered status ignores answer_links');
  check(el.querySelectorAll('button').length === 2, 'clarify options kept');
  passed++;
}

// 4) javascript: · data: · 외부 URL 차단 — 안전한 내부 .html만 칩이 된다.
{
  const el = render({
    status: 'answered', intent: 'interpretation', message: '안내입니다.',
    answer_links: [
      { label: '자바스크립트', href: 'javascript:alert(1)' },
      { label: '자바스크립트 html', href: 'javascript:alert(1)//x.html' },
      { label: '데이터', href: 'data:text/html,<script>alert(1)</script>' },
      { label: '외부', href: 'https://evil.example/statistics.html' },
      { label: '비슷한 도메인', href: 'https://baeguindex.com.evil.example/statistics.html' },
      { label: '사용자정보', href: 'https://baeguindex.com@evil.example/statistics.html' },
      { label: '프로토콜 상대', href: '//evil.example/statistics.html' },
      { label: 'http', href: 'http://baeguindex.com/statistics.html' },
      { label: 'html 아님', href: '/statistics' },
      { label: '상위 경로', href: '/a/../../secret.txt' },
      { label: '빈 href', href: '' },
      { label: '문자열 아님', href: null },
      { label: '정상', href: '/school-report.html?school_id=7021083' },
      { label: '', href: '/search.html' },
    ],
  });
  assert.deepEqual(chipView(el), [
    { href: '/school-report.html?school_id=7021083', text: '정상' },
    { href: '/search.html', text: '바로가기' },
  ]);
  check(el.querySelectorAll('a').length === 2, 'unsafe hrefs produce no anchor');
  check(!el.textContent.includes('javascript:') && !el.textContent.includes('evil.example'), 'unsafe label/href not rendered');
  passed++;
}

// 5) 중복 링크 제거 — 이미 그 말풍선에 같은 주소가 그려졌으면 칩을 만들지 않는다.
{
  const el = render({
    status: 'answered', intent: 'school_info', school_name: '해강초등학교',
    message: '해강초등학교 기본정보입니다.',
    school_url: 'school-report.html?school_id=7211080',
    answer_text_source: 'ai',
    answer_links: [
      { label: '해강초등학교 학교 리포트', href: 'school-report.html?school_id=7211080' },
      { label: '통계 보기', href: '/statistics.html' },
    ],
  });
  const anchors = el.querySelectorAll('a');
  assert.equal(anchors.length, 2, 'school_info existing link + one new chip');
  assert.equal(anchors[0].textContent, '학교 상세 보기 →');
  assert.deepEqual(chipView(el), [{ href: '/statistics.html', text: '통계 보기' }]);
  passed++;
}
{
  const el = render({
    status: 'answered', intent: 'school_item', year: 2025, item_label: '친목회', value_label: '① 안 한다',
    message: '대표값입니다.', school_url: 'school-report.html?school_id=7211080',
    answer_links: [{ label: '해강초등학교 학교 리포트', href: 'school-report.html?school_id=7211080' }],
  });
  check(el.querySelectorAll('a').length === 1, 'school_item duplicate link removed');
  check(el.querySelectorAll('.answer-links').length === 0, 'school_item no empty container');
  passed++;
}
{
  const el = render({
    status: 'answered', intent: 'region_schools', region: '강원특별자치도', total_schools: 1,
    message: '강원특별자치도의 운영 중인 초등학교는 모두 1개교입니다.',
    sample_schools: [{ school_name: '가산초등학교', school_url: 'school-report.html?school_id=7812050' }],
    links: { home: '/', school_report: 'school-report.html' },
    answer_links: [
      { label: '학교별 리포트 보기 →', href: 'school-report.html' },
      { label: '통계 보기', href: '/statistics.html' },
    ],
  });
  assert.deepEqual(chipView(el), [{ href: '/statistics.html', text: '통계 보기' }]);
  let regionAnchors = 0;
  for (const wrap of el.querySelectorAll('.msg-links')) regionAnchors += wrap.children.length;
  check(regionAnchors === 3, 'region_schools existing chips + one new chip');
  passed++;
}
{
  const el = render({
    status: 'answered', intent: 'composite_search', matched_count: 1, valid_school_count: 7,
    matched_schools: [{ school_id: '7201001', school_name: '가람초등학교', school_url: 'school-report.html?school_id=7201001' }],
    message: '조건을 모두 만족하는 학교는 1개교입니다.',
    answer_links: [{ label: '가람초등학교 학교 리포트', href: 'school-report.html?school_id=7201001' }],
  });
  check(el.querySelectorAll('a').length === 1, 'composite_search duplicate school link removed');
  check(el.querySelectorAll('.answer-links').length === 0, 'composite_search no chip for duplicate');
  passed++;
}
{
  const el = render({
    status: 'answered', intent: 'interpretation', message: '안내입니다.',
    answer_links: [
      { label: '통계 보기', href: '/statistics.html' },
      { label: '통계 보기2', href: 'https://baeguindex.com/statistics.html' },
      { label: '통계 보기3', href: 'statistics.html' },
    ],
  });
  assert.deepEqual(chipView(el), [{ href: '/statistics.html', text: '통계 보기' }]);
  passed++;
}

// 6) 정적 계약 — innerHTML 등 미사용, answer_text_source 미사용, renderAssistantPayload에서 연결.
{
  assert.doesNotMatch(script, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, 'no HTML string sinks');
  assert.match(script, /function safeAnswerLinkHref\(value\)/);
  assert.match(script, /function appendAnswerLinks\(el, data\)/);
  assert.match(script, /appendAnswerLinks\(messagesEl\.children\[messagesEl\.children\.length - 1\], data\);/);
  assert.doesNotMatch(script, /data\.answer_text_source|answer_text_source\)/, 'answer_text_source is never read for display');
  passed++;
}

console.log(`PASS: school-qa.html v2.01.36 answer_links chip rendering contract (${passed} checks)`);
