// v2.02.34b 로컬 배치 38차 계약 테스트 — #1805 볼리 화면 분모 문구 「응답률」 교정
// (school-qa.html · index.html appendDenominator: 「조사 결과를 확인할 수 있는 학교 비율 N%」)
'use strict';
const fs = require('fs'), path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) pass++; else { fail++; console.log('FAIL ' + name + (detail !== undefined ? ' :: ' + String(detail).slice(0, 300) : '')); } };

const PAGES = ['school-qa.html', 'index.html'];
const OLD_PHRASE = '응답률 ${result.response_rate_percent}%';
const NEW_PHRASE = '조사 결과를 확인할 수 있는 학교 비율 ${result.response_rate_percent}%';
const EXPECT_LINE = '유효 응답 학교 100개교 · 지역 전체 305개교 · 조사 결과를 확인할 수 있는 학교 비율 32.8%';
const src = Object.fromEntries(PAGES.map((p) => [p, read(p)]));

// ── 문구 교체 (두 화면) ─────────────────────────────────────────────────────
for (const p of PAGES) {
  const h = src[p];
  check(`${p}: appendDenominator 표시 문구 = 「조사 결과를 확인할 수 있는 학교 비율 N%」`, h.includes(NEW_PHRASE) && !h.includes(OLD_PHRASE));
  check(`${p}: HTML 전체에 사용자 표시 「응답률」 0건(주석 포함)`, !h.includes('응답률'));
  check(`${p}: response_rate_percent 주석 정정 — 새 문구 + 교원 개인 응답률 아님`,
    h.includes('response_rate_percent — 조사 결과를 확인할 수 있는 학교 비율(%) = denominator / region_total (교원 개인의 응답 비율 아님)'));
  check(`${p}: 분모 병기 주석 정정`,
    h.includes('// 분모 병기: 유효 응답 학교 수 + 지역 전체 학교 수 + 조사 결과를 확인할 수 있는 학교 비율 + 동률 제외 수'));
  // API 필드명·조건·계산식 불변
  check(`${p}: API 필드명·표시 조건 불변(typeof result.response_rate_percent === "number")`,
    h.includes('if (typeof result.response_rate_percent === "number") {'));
  check(`${p}: 분모 필드·제외 학교 수 표시 조건 불변`,
    h.includes('if (typeof result.denominator_schools === "number") {') &&
    h.includes('parts.push(`유효 응답 학교 ${result.denominator_schools}개교`);') &&
    h.includes('if (typeof result.region_total_schools === "number") {') &&
    h.includes('parts.push(`지역 전체 ${result.region_total_schools}개교`);') &&
    h.includes('if (typeof result.excluded_tie_schools === "number" &&') &&
    h.includes('parts.push(`동률로 판단 보류해 제외한 학교 ${result.excluded_tie_schools}개교`);'));
  check(`${p}: private·level_locked 숫자 생성 금지 가드 불변`,
    h.includes('if (!result || result.status === "private" || result.status === "level_locked") {') &&
    h.includes('if (result && result.status === "level_locked") appendDenominator(el, result);'));
  check(`${p}: 비율 계산식 불변(denominator_schools 분모)`,
    h.includes('(result.numerator_schools / result.denominator_schools) * 100);'));
}

// appendDenominator 함수 본문이 두 화면에서 동일
const fnOf = (h) => (h.match(/function appendDenominator\(el, result\) \{[\s\S]*?\n\}/) || [''])[0];
const fnA = fnOf(src['school-qa.html']), fnB = fnOf(src['index.html']);
check('school-qa.html · index.html appendDenominator 함수 본문 동일', fnA.length > 200 && fnA === fnB, fnA.length + '/' + fnB.length);

// 실제 렌더 함수로 문구·조건 확인 (school-qa.html 인라인 스크립트를 최소 DOM 스텁에서)
{
  const vm = require('node:vm');
  const script = (src['school-qa.html'].match(/<script>\n"use strict";([\s\S]*?)<\/script>/) || [])[1];
  check('school-qa.html 인라인 스크립트 추출', !!script);
  class El {
    constructor(tag, id) { this.tagName = String(tag || 'div').toUpperCase(); this.id = id || ''; this.children = []; this._text = ''; this.className = ''; this.dataset = {}; this.style = { setProperty() {}, transform: '' }; this.classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } }; this.attrs = {}; this.value = ''; this.disabled = false; this.offsetHeight = 0; this.scrollHeight = 0; this.scrollTop = 0; this.href = ''; this.title = ''; this.type = ''; }
    set textContent(v) { this._text = String(v); this.children = []; }
    get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
    appendChild(c) { this.children.push(c); return c; }
    append(...n) { for (const x of n) this.children.push(x); }
    remove() {} focus() {} contains(n) { return this.children.includes(n); } scrollIntoView() {}
    addEventListener() {} setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }
    querySelector(sel) { const f = this.querySelectorAll(sel)[0]; if (f) return f; this[`__qs_${sel}`] ||= new El('div'); return this[`__qs_${sel}`]; }
    querySelectorAll(sel) { const out = []; const wantClass = sel.startsWith('.') ? sel.slice(1) : null; const wantTag = !wantClass && !sel.startsWith('[') ? sel.toUpperCase() : null; const visit = (n) => { for (const c of n.children) { const cls = String(c.className || '').split(/\s+/).filter(Boolean); if ((wantClass && cls.includes(wantClass)) || (wantTag && c.tagName === wantTag) || (wantClass === null && wantTag === null && sel === 'a' && c.tagName === 'A')) out.push(c); visit(c); } }; visit(this); return out; }
  }
  const elements = new Map();
  const elementFor = (id) => { if (!elements.has(id)) elements.set(id, new El('div', id)); return elements.get(id); };
  const documentStub = { getElementById: elementFor, querySelector: (sel) => elementFor('query:' + sel), querySelectorAll: () => [], createElement: (tag) => new El(tag), addEventListener() {}, activeElement: null, documentElement: Object.assign(new El('html'), { style: { setProperty() {} } }), body: new El('body') };
  const context = vm.createContext({ document: documentStub, window: { addEventListener() {}, confirm: () => true }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, fetch: async () => ({ status: 200, json: async () => ({ status: 'ok', user_level: 0, auth_kind: 'public', remaining: 5, limit: 5 }) }), console, setTimeout, clearTimeout, Intl, URL });
  vm.runInContext(script, context, { filename: 'school-qa.html' });
  const messagesEl = elementFor('messages');
  const render = (data) => { messagesEl.children.length = 0; context.renderAssistantPayload(data); const bots = messagesEl.children.filter((c) => String(c.className).includes('msg bot')); return bots[bots.length - 1]; };
  const el = render({ status: 'answered', intent: 'ratio', result: { status: 'answered', year: 2026, region: '부산광역시', item_label: '방학 중 근무', value_label: '근무 안 함', numerator_schools: 82, denominator_schools: 100, region_total_schools: 305, response_rate_percent: 32.8, excluded_tie_schools: 0 } });
  check('VM 렌더: 새 문구 정확히 표시 · 「응답률」 0건', el.textContent.includes(EXPECT_LINE) && !el.textContent.includes('응답률'), el.textContent);
  check('VM 렌더: 학교 수·비율·분자 라인 그대로', el.textContent.includes('유효 응답 학교 100개교 중 82개교(82%)가 그렇게 답했습니다.'), el.textContent);
  const noRate = render({ status: 'answered', intent: 'ratio', result: { status: 'answered', year: 2026, region: '부산광역시', item_label: '방학 중 근무', value_label: '근무 안 함', numerator_schools: 82, denominator_schools: 100, region_total_schools: 305, excluded_tie_schools: 0 } });
  check('VM 렌더: response_rate_percent 없으면 비율 문구를 만들지 않는다', !noRate.textContent.includes('조사 결과를 확인할 수 있는 학교 비율') && !noRate.textContent.includes('응답률'), noRate.textContent);
  const priv = render({ status: 'private', result: { status: 'private', message: '소표본 비공개입니다.' } });
  check('VM 렌더: private 은 서버 문구만(숫자·비율 0건)', priv.textContent === '소표본 비공개입니다.', priv.textContent);
  const locked = render({ status: 'level_locked', message: 'Lv.1 이상만 볼 수 있습니다.', result: { status: 'level_locked', level_message: 'Lv.1 이상만 볼 수 있습니다.' } });
  check('VM 렌더: level_locked 은 숫자·비율 없이 서버 문구만', locked.textContent.includes('Lv.1 이상만 볼 수 있습니다.') && !locked.textContent.includes('조사 결과를 확인할 수 있는 학교 비율') && !locked.textContent.includes('개교'), locked.textContent);
}

// ── 레거시 js/school-qa-core.mjs denominatorText 는 화면 경로 아님 ──────────
{
  const core = read('js/school-qa-core.mjs');
  check('school-qa-core.mjs: denominatorText(유효 응답률) 는 레거시 사본 그대로(손대지 않음)', core.includes('(유효 응답률 ${round1(responseRate * 100)}%)'));
  const htmlFiles = fs.readdirSync(path.join(__dirname, '..')).filter((f) => f.endsWith('.html'));
  const jsFiles = fs.readdirSync(path.join(__dirname, '..', 'js')).filter((f) => /\.(m?js)$/.test(f));
  const refs = [];
  for (const f of [...htmlFiles.map((x) => path.join(__dirname, '..', x)), ...jsFiles.map((x) => path.join(__dirname, '..', 'js', x))]) {
    const t = fs.readFileSync(f, 'utf8');
    if (t.includes('school-qa-core')) refs.push(path.basename(f));
  }
  check('화면 HTML·js 어디서도 school-qa-core.mjs 를 로드/참조하지 않는다(테스트·문서 전용 사본)', refs.length === 0, refs);
  const testRefs = fs.readdirSync(__dirname).filter((f) => fs.statSync(path.join(__dirname, f)).isFile() && fs.readFileSync(path.join(__dirname, f), 'utf8').includes('school-qa-core'));
  const docRef = read('docs/school-qa-v1.md').includes('school-qa-core');
  check('school-qa-core.mjs 참조처는 tests·docs 뿐', testRefs.length > 0 && docRef, { testRefs: testRefs.length, docRef });
}

// ── 남은 「응답률」 점검: 테스트 기대값 갱신 ────────────────────────────────
for (const t of ['tests/school-qa-render-v20127.cjs', 'tests/school-qa-render-v20136.cjs']) {
  const s = read(t);
  check(`${t}: 기대값 새 문구로 갱신 · 옛 「응답률 32.8%」 없음`, s.includes('조사 결과를 확인할 수 있는 학교 비율 32.8%') && !s.includes('· 응답률 32.8%'));
}

console.log(fail ? `FAIL ${fail} / ${pass + fail}` : `PASS: v2.02.34b local batch 38 contract (${pass} checks)`);
process.exit(fail ? 1 : 0);
