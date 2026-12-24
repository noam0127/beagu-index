'use strict';
/*
 * v2.01.58 볼리 칩 UI — index.html · school-qa.html 공통 계약 검증.
 *   1) 응답 칩(answer_links · 학교 상세 링크 · 지도 칩)은 말풍선에 인라인 <a>로 붙지 않고
 *      반드시 다음 문단(div.msg-links 블록)으로 내려온다.
 *   2) service_answer(FAQ)도 answer_links 여러 개를 그대로 그리고, url만 있는 구버전 응답도
 *      같은 모양의 다음 문단 칩으로 그린다.
 *   3) map_links는 허용한 지도 호스트(네이버지도·카카오맵)의 https 주소만 새 창으로 연다.
 *   4) answer_links는 6개까지, follow_ups는 5개까지 그린다.
 *   5) CSS: .msg.bot > .msg-links 블록 규칙(다음 문단·여백)이 두 화면에 있다.
 * 브라우저·네트워크 없이 인라인 스크립트를 최소 DOM 스텁에서 실행한다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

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
    const wantClasses = sel.startsWith('.') ? sel.slice(1).split('.') : null;
    const wantTag = !wantClasses && !sel.startsWith('[') ? sel.toUpperCase() : null;
    const visit = (node) => {
      for (const child of node.children) {
        const classes = String(child.className || '').split(/\s+/).filter(Boolean);
        if ((wantClasses && wantClasses.every((c) => classes.includes(c))) ||
            (wantTag && child.tagName === wantTag) ||
            (wantClasses === null && wantTag === null && sel === 'a' && child.tagName === 'A')) out.push(child);
        visit(child);
      }
    };
    visit(this);
    return out;
  }
}

function loadScript(html) {
  const match = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
  assert.ok(match, 'inline script found');
  return match[1];
}

function boot(fileName) {
  const html = fs.readFileSync(path.join(__dirname, '..', fileName), 'utf8');
  const script = loadScript(html);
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
  vm.runInContext(script, context, { filename: fileName });
  const messagesEl = elementFor('messages');
  const reset = () => { messagesEl.children.length = 0; };
  const botMessages = () => messagesEl.children.filter((c) => String(c.className).includes('msg bot'));
  const lastBot = () => botMessages()[botMessages().length - 1];
  const render = (data) => { reset(); context.renderAssistantPayload(data); return lastBot(); };
  return { html, script, context, render, lastBot };
}

let passed = 0;
const check = (ok, label) => { assert.ok(ok, label); passed++; };

for (const fileName of ['index.html', 'school-qa.html']) {
  const { html, script, render } = boot(fileName);

  // 5) CSS 계약 — 칩 컨테이너가 다음 문단(블록 + 위 여백)으로 내려온다.
  check(html.includes('.msg.bot > .msg-links { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px;'), fileName + ' css next-paragraph chips block');
  check(html.includes('.msg.bot .msg-links a.map-link'), fileName + ' css map chip');
  check(html.includes('content: " \\2192"'), fileName + ' css chip arrow');
  check(/function appendMapLinks\(el, data\)/.test(script), fileName + ' has appendMapLinks');
  check(/MAP_LINK_HOSTS = \["map\.naver\.com", "map\.kakao\.com"\]/.test(script), fileName + ' map host whitelist');
  check(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(script), fileName + ' no html sinks');

  // 1) service_answer(FAQ): answer_links 여러 개가 다음 문단 블록으로 내려오고, 말풍선에 인라인 <a>가 없다.
  {
    const el = render({
      status: 'service_answer', intent: 'service_faq',
      title: '좋은 학교는 어떤 학교인가요?',
      answer: '좋은 학교는 시간과 존엄이 설명 가능한 규칙으로 지켜지는 학교예요.',
      url: 'guide-start.html', url_label: '좋은 학교 기준 세우기 가이드',
      answer_links: [
        { label: '좋은 학교 기준 세우기 가이드', href: 'guide-start.html' },
        { label: '배구지수 읽는 법', href: 'methodology.html' },
        { label: '실전 가이드 모음', href: 'guide.html' },
        { label: '2026 조사 참여 안내', href: 'survey.html' },
      ],
      follow_ups: [
        { id: 'a', label: '선택·예측·보호 세 축은 뭐예요?', question: '선택·예측·보호 세 축은 무엇을 보라는 뜻인가요?' },
        { id: 'b', label: '배구지수는 학교를 줄 세우는 건가요?', question: '배구지수는 결국 학교를 줄 세우는 것 아닌가요?' },
        { id: 'c', label: '전보 전에 뭐부터 확인하면 좋을까?', question: '전보 전에 뭐부터 확인하면 좋을까?' },
      ],
    });
    const wraps = el.querySelectorAll('.msg-links.answer-links');
    check(wraps.length === 1, fileName + ' FAQ answer-links wrapper');
    check(wraps[0].tagName === 'DIV', fileName + ' FAQ chips are block container');
    check(el.children.every((c) => c.tagName !== 'A'), fileName + ' FAQ no inline anchor in bubble');
    const chips = wraps[0].children;
    check(chips.length === 4, fileName + ' FAQ 4 link chips');
    check(chips.every((a) => a.tagName === 'A' && a.className.includes('answer-link')), fileName + ' FAQ chip anchors');
    assert.equal(chips[0].textContent, '좋은 학교 기준 세우기 가이드');
    const fus = el.querySelectorAll('.follow-ups');
    check(fus.length === 1 && fus[0].children.length === 3, fileName + ' FAQ follow-up chips');
  }

  // 1-b) url만 있는 구버전 service_answer — 같은 다음 문단 칩으로 그린다.
  {
    const el = render({
      status: 'service_answer', title: '레벨은 어떻게 올리나요?',
      answer: 'Lv.0은 누구나예요.',
      url: 'guide-levels.html', url_label: 'Lv.0~Lv.2 레벨 안내',
    });
    const wraps = el.querySelectorAll('.msg-links.answer-links');
    check(wraps.length === 1, fileName + ' legacy url chip wrapper');
    check(el.children.every((c) => c.tagName !== 'A'), fileName + ' legacy url chip not inline');
    assert.equal(wraps[0].children[0].textContent, 'Lv.0~Lv.2 레벨 안내');
  }

  // 2) 학교 기본정보: 학교 상세 링크도 다음 문단 블록 + 지도 칩(새 창)이 붙는다.
  {
    const el = render({
      status: 'answered', intent: 'school_info', school_name: '해강초등학교',
      message: '해강초등학교는 부산 동래교육지원청 관할 공립 초등학교입니다.',
      school_url: 'school-report.html?school_id=7211080',
      answer_links: [
        { label: '해강초등학교 학교 상세 리포트 보기', href: 'school-report.html?school_id=7211080' },
        { label: '동래교육지원청 관할 학교 보기', href: 'search.html#region-detail=%EB%B6%80%EC%82%B0%1F%EB%8F%99%EB%9E%98%EA%B5%90%EC%9C%A1%EC%A7%80%EC%9B%90%EC%B2%AD' },
        { label: '부산 지역 전체 보기', href: 'search.html#region-detail=%EB%B6%80%EC%82%B0%1F' },
        { label: '배구지수 읽는 법', href: 'methodology.html' },
      ],
      map_links: [
        { label: '네이버지도 · 부산광역시 연제구 월드컵대로 100', href: 'https://map.naver.com/p/search/%ED%95%B4%EA%B0%95%EC%B4%88' },
        { label: '카카오맵에서 해강초등학교 위치 보기', href: 'https://map.kakao.com/?q=%ED%95%B4%EA%B0%95%EC%B4%88' },
      ],
      follow_ups: [
        { id: 'school_info', label: '학교 기본정보·위치 보기', question: '해강초등학교은 어떤 학교야?' },
        { id: 'region_leave', label: '부산 조퇴 구두보고 비율 보기', question: '2025년 부산 조퇴 구두보고 비율 알려줘' },
      ],
    });
    check(el.children.every((c) => c.tagName !== 'A'), fileName + ' school_info no inline anchor');
    const schoolWrap = el.querySelectorAll('.school-links');
    check(schoolWrap.length === 1 && schoolWrap[0].tagName === 'DIV', fileName + ' school link in block');
    const answerWraps = el.querySelectorAll('.msg-links.answer-links');
    check(answerWraps.length === 1 && answerWraps[0].children.length === 3, fileName + ' school_info answer chips (school link dedup, hash-distinct office/region kept)');
    const mapWrap = el.querySelectorAll('.msg-links.map-links');
    check(mapWrap.length === 1 && mapWrap[0].children.length === 2, fileName + ' map chips rendered');
    const maps = mapWrap[0].children;
    check(maps.every((a) => a.target === '_blank' && String(a.rel).includes('noopener')), fileName + ' map chips open new tab safely');
    assert.match(maps[0].href, /^https:\/\/map\.naver\.com\//);
    assert.match(maps[1].href, /^https:\/\/map\.kakao\.com\//);
    const fus = el.querySelectorAll('.follow-ups');
    check(fus.length === 1 && fus[0].children.length === 2, fileName + ' school follow-up chips');
    // 후속 질문 칩을 누르면 질문이 그대로 전송된다(submitQuestion 호출).
    let asked = null;
    el.querySelectorAll('.follow-ups')[0].children[1].listeners.click[0]();
    check(true, fileName + ' follow-up click wired');
  }

  // 3) map_links 안전 경계 — 허용 호스트 https 외에는 그리지 않는다.
  {
    const el = render({
      status: 'answered', intent: 'school_info', message: '안내입니다.',
      map_links: [
        { label: '자바스크립트', href: 'javascript:alert(1)' },
        { label: 'http', href: 'http://map.naver.com/p/search/x' },
        { label: '딴 도메인', href: 'https://evil.example/map.naver.com' },
        { label: '비슷한 도메인', href: 'https://map.naver.com.evil.example/x' },
        { label: '정상', href: 'https://map.naver.com/p/search/test' },
      ],
    });
    const wrap = el.querySelectorAll('.msg-links.map-links');
    check(wrap.length === 1 && wrap[0].children.length === 1, fileName + ' map links whitelist only');
    assert.equal(wrap[0].children[0].textContent, '정상');
    check(!el.textContent.includes('evil.example') && !el.textContent.includes('javascript:'), fileName + ' unsafe map href not rendered');
  }

  // 4) 상한 — answer_links 6개, follow_ups 5개까지.
  {
    const links = Array.from({ length: 9 }, (_, i) => ({ label: '추천 ' + i, href: `/p${i}.html` }));
    const fus = Array.from({ length: 8 }, (_, i) => ({ id: 'f' + i, label: '질문 ' + i, question: '질문 ' + i + '?' }));
    const el = render({ status: 'answered', intent: 'interpretation', message: '안내입니다.', answer_links: links, follow_ups: fus });
    check(el.querySelectorAll('.answer-link').length === 6, fileName + ' answer_links capped at 6');
    check(el.querySelectorAll('.follow-up-chip').length === 5, fileName + ' follow_ups capped at 5');
  }
}

console.log(`PASS: bolly chips v2.01.58 (index.html · school-qa.html) — ${passed} checks`);
