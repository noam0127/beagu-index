// v2.02.37b 로컬 배치 39차 계약 테스트 — #1818 · #1841 · #1828
//  · #1818: result 응답의 서버 공개 안내문(result.message · data.answer · data.message)을
//           최빈표(템플릿 문장) 앞에 표시. private·level_locked 가드·분모 줄·링크·후속 칩 유지.
//  · #1841·#1828: 한도는 AI 해석 질문만 차감(서버 계약). 배지는 「오늘 남은 AI 질문 N/M」,
//           남은 값 null이면 이전 숫자를 남기지 않음, 0회여도 입력창을 잠그지 않고 안내 카드만
//           띄운다(차단 판정은 서버 429가 맡는다).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('node:vm');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) pass++; else { fail++; console.log('FAIL ' + name + (detail !== undefined ? ' :: ' + String(detail).slice(0, 400) : '')); } };

const PAGES = ['school-qa.html', 'index.html'];
const src = Object.fromEntries(PAGES.map((p) => [p, read(p)]));

// ── 1. 정적 계약 (두 화면) ────────────────────────────────────────────────────
for (const p of PAGES) {
  const h = src[p];
  // #1818
  check(`${p}: resultAnswerMessage·renderResult(result, data) 정의`,
    h.includes('function resultAnswerMessage(data, result) {') &&
    h.includes('function renderResult(result, data) {'));
  check(`${p}: renderResult 호출부가 최상위 응답(data)을 함께 넘긴다`,
    h.includes('renderResult(data.result, data);'));
  check(`${p}: 안내문 우선순위 answer → result.message → message`,
    h.includes('return (data ? textOf(data.answer) : "") ||\n    textOf(result && result.message) ||\n    (data ? textOf(data.message) : "");'));
  check(`${p}: 안내문이 최빈표 문장을 포함하면 중복으로 덧붙이지 않는다`,
    h.includes('? (notice.includes(headline) ? notice : `${notice}\\n\\n${headline}`)'));
  check(`${p}: private·level_locked 가드 불변`, 
    h.includes('if (!result || result.status === "private" || result.status === "level_locked") {') &&
    h.includes('if (result && result.status === "level_locked") appendDenominator(el, result);'));
  check(`${p}: 분모 줄(appendDenominator) 호출 유지`, h.includes('const el = addMessage("bot", body);\n  appendDenominator(el, result);'));
  check(`${p}: 금액 안내를 프론트가 만들지 않는다(금액 문구·변수 없음)`,
    !h.includes('원 단위 금액') && !h.includes('socialClubAmountLead'));
  // #1841·#1828
  check(`${p}: 배지 문구 「오늘 남은 AI 질문 N/M」`,
    h.includes('? `오늘 남은 AI 질문 ${data.remaining}/${limit}`') &&
    h.includes(': `오늘 남은 AI 질문 ${data.remaining}회`;'));
  check(`${p}: 배지 title·aria — AI 질문·자정 초기화·차감되지 않아요 안내`,
    h.includes('오늘 남은 AI 질문 ${data.remaining}회 / ${limit}회 · 자정 KST 초기화 · 규칙으로 바로 답하는 질문과 서비스 안내는 차감되지 않아요') &&
    h.includes('remainingBadge.setAttribute("aria-label", remainingBadge.title);'));
  check(`${p}: remaining 없음 → 이전 숫자를 남기지 않고 확인 중 + title/aria 갱신`,
    h.includes('remainingBadge.textContent = "오늘 남은 AI 질문 확인 중";\n    remainingBadge.title = "오늘 남은 AI 질문을 확인하고 있어요";\n    remainingBadge.setAttribute("aria-label", remainingBadge.title);'));
  check(`${p}: 한도 카드 제목·안내(계속 물어볼 수 있음) 새 문구`,
    h.includes('heading.textContent = "오늘 AI 질문 한도를 모두 사용했습니다";') &&
    h.includes('AI가 해석해서 답하는 질문의 하루 한도가 있습니다.') &&
    h.includes('AI 해석이 필요 없는 질문과 배구지수 서비스 안내는 오늘도 계속 물어볼 수 있어요.'));
  const showFn = (h.match(/function showLimitExceeded\(data\) \{[\s\S]*?\n\}/) || [''])[0];
  check(`${p}: showLimitExceeded 는 입력창을 잠그지 않는다(setComposerEnabled 없음)`,
    showFn.length > 50 && !showFn.includes('setComposerEnabled'));
  check(`${p}: 제출 가드에서 limitReached 제거`,
    h.includes('if (!question || sending || !session || chatView.classList.contains("hidden")) return;') &&
    !h.includes('if (!question || sending || limitReached ||'));
  check(`${p}: finally·초기 분기에서 setComposerEnabled(true) 고정`,
    h.includes('setComposerEnabled(!!activeSession);\n  rotateWelcomeBubble();') &&
    !h.includes('if (limitView.classList.contains("hidden")) setComposerEnabled(true);'));
  check(`${p}: init — 0회여도 카드만 띄우고 입력창 열림`,
    h.includes('      showLimitExceeded(data);\n    }\n    setComposerEnabled(true);\n    questionEl.focus();\n    maybeAutoAsk();'));
  check(`${p}: 429 응답은 서버 문구 우선`, 
    h.includes('addMessage("bot", data.message || "오늘 AI 질문 한도를 모두 사용했습니다.");'));
  check(`${p}: remaining 양수로 돌아오면 한도 카드 접기`,
    h.includes('} else if (limitReached) {\n      // 자정이 지나 서버 remaining이 다시 양수로 돌아온 경우 등 — 안내 카드를 접는다.\n      limitReached = false;\n      limitView.classList.add("hidden");\n    }'));
  check(`${p}: 확인 중 문구 「오늘 남은 AI 질문 확인 중…」`,
    h.includes('remainingBadge.textContent = "오늘 남은 AI 질문 확인 중…";'));
}

// 두 화면의 해당 함수 본문이 동일
const fnOf = (h, re) => (h.match(re) || [''])[0];
const pairs = [
  ['resultAnswerMessage', /function resultAnswerMessage\(data, result\) \{[\s\S]*?\n\}/],
  ['renderResult', /function renderResult\(result, data\) \{[\s\S]*?\n\}/],
  ['renderRemaining', /function renderRemaining\(data\) \{[\s\S]*?\n\}/],
  ['renderLimitCard', /function renderLimitCard\(\) \{[\s\S]*?\n\}/],
  ['showLimitExceeded', /function showLimitExceeded\(data\) \{[\s\S]*?\n\}/],
];
for (const [name, re] of pairs) {
  const a = fnOf(src['school-qa.html'], re), b = fnOf(src['index.html'], re);
  check(`school-qa.html · index.html ${name} 함수 본문 동일`, a.length > 80 && a === b, a.length + '/' + b.length);
}

// ── 2. VM 렌더 검증 (두 화면 인라인 스크립트) ─────────────────────────────────
function makeContext(html) {
  const script = (html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/) || [])[1];
  if (!script) throw new Error('inline script not found');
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
  vm.runInContext(script, context, { filename: 'page.html' });
  return { context, elementFor, El };
}

const NOTICE = '이 조사에서는 친목회 월 회비가 얼마인지(원 단위 금액)는 묻지 않아 금액 자체는 알 수 없어요. 대신 회비 유무와 자율·강요 형태만 조사했어요.\n\n2025년 부산광역시 「친목회 강제 여부」 문항 기준입니다. 가장 비율이 높은 보기(최빈 보기)는 「③ 매달 회비 걷는 친목회(자율)」 59.4%예요.';
const RESULT = { status: 'answered', year: 2025, region: '부산광역시', item_label: '친목회 강제 여부', value_label: '③ 매달 회비 걷는 친목회(자율)', numerator_schools: 60, denominator_schools: 101, region_total_schools: 305, response_rate_percent: 33.1, excluded_tie_schools: null };
const HEADLINE = '2025년 부산광역시 친목회 강제 여부: 가장 많이 나온 답은 「③ 매달 회비 걷는 친목회(자율)」입니다. 유효 응답 학교 101개교 중 60개교(59%)가 그렇게 답했습니다.';
const DENOM = '유효 응답 학교 101개교 · 지역 전체 305개교 · 조사 결과를 확인할 수 있는 학교 비율 33.1%';

for (const p of PAGES) {
  const { context, elementFor } = makeContext(src[p]);
  const messagesEl = elementFor('messages');
  const render = (data) => { messagesEl.children.length = 0; context.renderAssistantPayload(data); const bots = messagesEl.children.filter((c) => String(c.className).includes('msg bot')); return bots[bots.length - 1]; };

  // #1818-1 result.message (비율 응답의 서버 저장 본문) → 최빈표 앞에 표시
  {
    const el = render({ status: 'answered', result: { ...RESULT, message: NOTICE, answer_text_source: 'ai', answer_links: [{ label: '부산 지역 통계 보기', href: 'statistics.html' }] } });
    const t = el.textContent;
    check(`${p} VM #1818: 안내문 표시(금액 미집계 문장)`, t.includes('금액 자체는 알 수 없어요'), t.slice(0, 150));
    check(`${p} VM #1818: 안내문이 최빈표 앞에 온다`, t.indexOf('금액 자체는 알 수 없어요') < t.indexOf(HEADLINE));
    check(`${p} VM #1818: 최빈표 문장·분모 줄 그대로`, t.includes(HEADLINE) && t.includes(DENOM), t.slice(-200));
    check(`${p} VM #1818: 안내문 중복 없음(금액 문장 1회)`, (t.match(/금액 자체는 알 수 없어요/g) || []).length === 1);
    // answer_links(result.answer_links) 칩이 말풍선에 붙는다
    check(`${p} VM #1818: answer_links 칩 유지`, el.querySelectorAll('a').some((a) => a.textContent === '부산 지역 통계 보기' && a.href === 'statistics.html'));
  }
  // #1818-2 최상위 data.answer (result.message 없음)
  {
    const el = render({ status: 'answered', answer: NOTICE, result: RESULT });
    const t = el.textContent;
    check(`${p} VM #1818: 최상위 data.answer 도 최빈표 앞에 표시`, t.includes('금액 자체는 알 수 없어요') && t.indexOf('금액 자체는 알 수 없어요') < t.indexOf(HEADLINE) && t.includes(DENOM));
  }
  // #1818-3 data.answer 와 result.message 가 함께 와도 중복 출력 없음
  {
    const el = render({ status: 'answered', answer: NOTICE, result: { ...RESULT, message: NOTICE } });
    check(`${p} VM #1818: answer·result.message 동시 → 안내문 1회·최빈표 1회`,
      (el.textContent.match(/금액 자체는 알 수 없어요/g) || []).length === 1 &&
      (el.textContent.match(/가장 많이 나온 답은/g) || []).length === 1);
  }
  // #1818-4 안내문이 이미 최빈표 문장을 포함하면 같은 문장을 다시 붙이지 않는다
  {
    const el = render({ status: 'answered', answer: `${NOTICE}\n\n${HEADLINE}`, result: RESULT });
    check(`${p} VM #1818: 안내문에 최빈표가 이미 있으면 중복으로 덧붙이지 않는다`,
      (el.textContent.match(/가장 많이 나온 답은/g) || []).length === 1 && el.textContent.includes(DENOM));
  }
  // #1818-5 본문 없는 기존 응답은 그대로(회귀 없음)
  {
    const el = render({ status: 'answered', result: RESULT });
    check(`${p} VM #1818: 본문 없는 기존 응답은 템플릿 최빈표만`, el.textContent.startsWith(HEADLINE) && !el.textContent.includes('금액 자체는 알 수 없어요'));
  }
  // #1818-6 private·level_locked 가드 유지(숫자·비율 생성 금지)
  {
    const priv = render({ status: 'private', result: { status: 'private', message: '소표본 비공개입니다.' } });
    check(`${p} VM #1818: private 은 서버 문구만`, priv.textContent === '소표본 비공개입니다.', priv.textContent);
    const locked = render({ status: 'level_locked', message: 'Lv.1 이상만 볼 수 있습니다.', result: { status: 'level_locked', level_message: 'Lv.1 이상만 볼 수 있습니다.' } });
    check(`${p} VM #1818: level_locked 은 숫자·비율 없이 서버 문구만`, locked.textContent.includes('Lv.1 이상만 볼 수 있습니다.') && !locked.textContent.includes('조사 결과를 확인할 수 있는 학교 비율') && !locked.textContent.includes('개교'), locked.textContent);
  }
  // #1818-7 강제 여부 질문(금액 안내 없는 서버 본문) → 프론트가 금액 문구를 만들지 않는다
  {
    const forced = '선생님, 부산 지역 친목회 참여 분위기를 살펴봤어요. 강제 여부 문항은 자율 가입 원칙을 묻고 있어요.';
    const el = render({ status: 'answered', result: { ...RESULT, message: forced } });
    check(`${p} VM #1818: 금액 안내 없는 본문에 금액 문구를 지어내지 않는다`, !el.textContent.includes('원 단위 금액') && !el.textContent.includes('금액 자체는 알 수 없어요') && el.textContent.includes(forced));
  }

  // #1841·#1828 배지 — 서버 remaining 그대로 표시
  {
    const badge = elementFor('remaining-badge');
    context.renderRemaining({ remaining: 4, limit: 5 });
    check(`${p} VM #1841: 배지 「오늘 남은 AI 질문 4/5」`, badge.textContent === '오늘 남은 AI 질문 4/5', badge.textContent);
    check(`${p} VM #1841: title·aria에 AI 질문·차감되지 않아요`, badge.title === '오늘 남은 AI 질문 4회 / 5회 · 자정 KST 초기화 · 규칙으로 바로 답하는 질문과 서비스 안내는 차감되지 않아요' && badge.getAttribute('aria-label') === badge.title, badge.title);
    context.renderRemaining({ remaining: 4, limit: 5 });
    check(`${p} VM #1828: 같은 remaining 반복해도 클라이언트가 1씩 빼지 않는다`, badge.textContent === '오늘 남은 AI 질문 4/5');
    context.renderRemaining({ remaining: null, limit: 5 });
    check(`${p} VM #1828: remaining null → 이전 4/5를 남기지 않고 확인 중 + title/aria 갱신`,
      badge.textContent === '오늘 남은 AI 질문 확인 중' && badge.title === '오늘 남은 AI 질문을 확인하고 있어요' && badge.getAttribute('aria-label') === '오늘 남은 AI 질문을 확인하고 있어요', badge.textContent + ' / ' + badge.title);
    context.renderRemaining({ remaining: 0, limit: 5 });
    check(`${p} VM #1841: 0회 배지 「오늘 남은 AI 질문 0/5」`, badge.textContent === '오늘 남은 AI 질문 0/5', badge.textContent);
    context.renderRemaining({ remaining: 5 });
    check(`${p} VM #1841: limit 없으면 「오늘 남은 AI 질문 5회」`, badge.textContent === '오늘 남은 AI 질문 5회', badge.textContent);
  }

  // #1841 showLimitExceeded — 카드만 띄우고 composer를 잠그지 않는다
  {
    const h = src[p];
    const start = h.indexOf('function renderLimitCard() {');
    const end = h.indexOf('/*\n * 집계 결과 렌더링.');
    const fnSrc = h.slice(start, end);
    const fresh = new (makeContext(src[p]).El)('div', 'limitview'); fresh.classList = { _s: new Set(['hidden']), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } };
    let composerCalls = 0;
    const api = new Function('limitView', 'document', 'renderRemaining', 'setComposerEnabled',
      'let limitReached = false;\n' + fnSrc + '\nreturn { showLimitExceeded };')(
      fresh, { createElement: (t) => new (makeContext(src[p]).El)(t) }, () => {}, () => { composerCalls += 1; });
    api.showLimitExceeded({ remaining: 0, limit: 5 });
    const [h2, note, actions] = fresh.children;
    check(`${p} VM #1841: showLimitExceeded — 입력창 잠금 호출 없음(setComposerEnabled 0회)`, composerCalls === 0);
    check(`${p} VM #1841: 카드 표시 · 제목 「오늘 AI 질문 한도를 모두 사용했습니다」`, !fresh.classList.contains('hidden') && h2 && h2.textContent === '오늘 AI 질문 한도를 모두 사용했습니다');
    check(`${p} VM #1841: 카드 안내 — AI 질문 한도·계속 물어볼 수 있음·자정 초기화`, note && note.textContent.includes('AI가 해석해서 답하는 질문의 하루 한도가 있습니다.') && note.textContent.includes('AI 해석이 필요 없는 질문과 배구지수 서비스 안내는 오늘도 계속 물어볼 수 있어요.') && note.textContent.includes('한도는 한국 시간 자정에 초기화됩니다.'));
    check(`${p} VM #1841: 카드 링크 2개 그대로(지역검색·학교 비교)`, actions && actions.children.length === 2 && actions.children[0].href === 'search.html' && actions.children[1].href === 'statistics.html');
  }
}

console.log(fail ? `FAIL ${fail} / ${pass + fail}` : `PASS: v2.02.37b local batch 39 contract (${pass} checks)`);
process.exit(fail ? 1 : 0);
