'use strict';
/*
 * v2.02.21 「자리를 지키는 코트」 — 미니볼리 위젯 입력(한글 IME)·스크롤·문맥(닫기/초기화)·토스 보조 입력 계약 검증 (브라우저·네트워크 없음)
 *  · 공유 노트 95:  askInput(및 참여코드 입력) keydown은 한글 IME 조합 중(isComposing || keyCode === 229)에는
 *                  전송하지 않고 입력을 보존한다. 조합이 끝난 Enter만 1회 전송한다(메인 index.html·school-qa.html과 같은 기준).
 *  · 공유 노트 50(백로그 7-1): 닫기·새 대화마다 대화 세대(chatGen)를 올린다. 닫기 전 요청의 늦은 응답은
 *                  lastQuestion(previous_question)·대화·busy를 건드리지 못한다. 닫지 않은 A→B는 previous_question=A를 유지한다.
 *  · 공유 노트 110: 기존 답변의 👍/👎 투표(성공·실패)는 render({keepScroll:true}) — 읽던 scrollTop과 투표 영역 포커스를
 *                  유지하고, 새 질문·답변이 붙을 때만 맨 아래로 내린다.
 *  · 공유 노트 230: touchMode(모바일)에서도 외장 키보드·보조기기의 Enter/Space·합성 click(detail 0)이 1회 토스로 이어진다.
 *                  터치 1회의 호환 click(pointerType touch·detail>0·터치 직후 700ms)은 두 번 세지 않는다. 점수·한도·보상 그대로.
 *  · 캐시 키: 위젯 스크립트 41쪽 · 토스 엔진(index·school-qa·위젯 내부) v202221.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const widget = read('js/beagu-bolly-widget-v1.js');
const engineSrc = read('js/beagu-bolly-toss-v1.js');
const htmlFiles = fs.readdirSync(root).filter((x) => x.endsWith('.html'));
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

// ── 1. 정적 계약: 한글 IME 조합 중 Enter (노트 95) ────────────────────────────
{
  const askBlock = widget.slice(widget.indexOf("askInput.addEventListener('keydown'"), widget.indexOf("root.querySelector('#beaguBwSend')"));
  check('askInput keydown guards IME composition before sending',
    askBlock.includes("if (event.isComposing || event.keyCode === 229) return;") &&
    askBlock.indexOf('event.isComposing') < askBlock.indexOf('askFromComposer()') &&
    !askBlock.slice(0, askBlock.indexOf('event.isComposing')).includes('preventDefault'));
  check('askInput keydown still sends on plain Enter', askBlock.includes("if (event.key !== 'Enter') return;") && askBlock.includes('event.preventDefault();') && askBlock.includes('askFromComposer();'));
  const bodyKey = widget.slice(widget.indexOf("body.addEventListener('keydown'"), widget.indexOf("askInput.addEventListener('input'"));
  check('code input keydown also guards IME composition', bodyKey.includes('if (event.isComposing || event.keyCode === 229) return;') && bodyKey.indexOf('isComposing') < bodyKey.indexOf('submitCodeForMessage'));
  check('widget keeps one shared IME criterion with main chat', read('index.html').includes('!event.isComposing') && read('school-qa.html').includes('!event.isComposing'));
}

// ── 2. 정적 계약: 대화 세대(chatGen) — 닫기·새 대화 초기화 (노트 50 · 백로그 7-1) ──
check('widget declares a conversation generation counter', widget.includes('let chatGen = 0;'));
check('close() bumps generation and clears chat/busy/lastQuestion',
  /function close\(\) \{[\s\S]*?chatGen \+= 1;[\s\S]*?state\.chat = \[\];[\s\S]*?state\.busy = false;[\s\S]*?lastQuestion = '';/.test(widget));
check('startChat() bumps generation and resets busy', /function startChat\(\) \{[\s\S]*?chatGen \+= 1;[\s\S]*?state\.busy = false;/.test(widget));
check('askBolly ignores late answers from an older generation before writing lastQuestion',
  widget.indexOf('if (gen !== chatGen) return;') > 0 && widget.indexOf('if (gen !== chatGen) return;') < widget.indexOf('lastQuestion = question;'));
check('askBolly catch path also guards generation', /catch \(_\) \{\s*if \(gen !== chatGen\) return;\s*botMsg\.pending = false;/.test(widget));
check('sendUserText finally clears busy only for its own generation', widget.includes('if (gen === chatGen) { state.busy = false; render(); }'));
check('sendUserText skips toss label after stale answer', widget.includes("if (gen !== chatGen) return;\n        // v2.02.19: 답이 도착해도 토스 게임은 끊지 않는다 — 같은 게임을 그대로 이어 간다.\n        widgetTossWaitDone();"));
check('submitCard / submitCode / lost poll / mine / vote all carry generation guards',
  (widget.match(/gen !== chatGen/g) || []).length >= 12 &&
  widget.includes('if (gen !== chatGen || !state.open || !state.chat.includes(m)) { clearInterval(timer); return; }'));
check('close still clears chat without persisting it (privacy policy unchanged)',
  widget.includes('개인 기록을 남기지 않는다: 창을 닫으면 대화를 비운다') && !/localStorage\.setItem\([^)]*chat/i.test(widget));
check('previous_question is still sent from lastQuestion only', widget.includes('if (lastQuestion) payload.previous_question = lastQuestion;'));
check('no personal school names in widget', !widget.includes('명주초') && !widget.includes('유천초'));

// ── 3. 정적 계약: 투표 스크롤·포커스 유지 (노트 110) ─────────────────────────
check('render accepts keepScroll and restores scrollTop then falls back to bottom', /function render\(opts\) \{[\s\S]*?const keepScroll = o\.keepScroll === true;[\s\S]*?if \(keepScroll\) \{[\s\S]*?body\.scrollTop = prevTop;[\s\S]*?\} else \{\s*body\.scrollTop = body\.scrollHeight;\s*\}/.test(widget));
check('render keepScroll restores vote area focus with preventScroll', widget.includes("body.querySelector('[data-feedback=\"' + focusFb + '\"]')") && widget.includes('target.focus({ preventScroll: true });'));
check('voteFeedback renders with keepScroll (success and failure path)', /async function voteFeedback[\s\S]*?if \(gen !== chatGen\) return;[\s\S]*?if \(state\.open\) render\(\{ keepScroll: true \}\);/.test(widget));
check('feedback row is a focusable group and result is a live status', widget.includes('data-feedback="${i}" tabindex="-1"') && widget.includes('beagu-bw-fb-status" role="status" aria-live="polite">고마워요!') && widget.includes('beagu-bw-fb-status is-error" role="status" aria-live="polite">잠시 후 다시 시도해 주세요.'));
check('new questions/answers still scroll to the bottom by default', widget.includes('let gen = chatGen;\n    state.busy = true;\n    pushUser(text);\n    render();') || /const gen = chatGen;\n    state\.busy = true;\n    pushUser\(text\);\n    render\(\);/.test(widget));

// ── 4. 정적 계약: 모바일 토스 보조 입력 (노트 230) ───────────────────────────
check('toss engine is v2.02.21', engineSrc.includes('BeaguBollyToss = { version: "v2.02.28", mount, tossTrophy, readTossHall, recordTossRound') && engineSrc.includes('BeaguBollyToss.version === "v2.02.28"'));
check('touch branch adds a narrow assistive click fallback', engineSrc.includes('const TOSS_TOUCH_CLICK_GUARD_MS = 700;') && engineSrc.includes('lastTouchDownAt = nowMs();') && engineSrc.includes('if (event.pointerType === "touch") return; // 터치가 만든 click') && engineSrc.includes('if (typeof event.detail === "number" && event.detail > 0) return;') && engineSrc.includes('if (nowMs() - lastTouchDownAt < TOSS_TOUCH_CLICK_GUARD_MS) return;'));
check('#131 데스크탑은 pointerdown(마우스) + 키보드 click(detail=0) 보조', engineSrc.includes('el.addEventListener("pointerdown", (event) => {\n          if (event.pointerType === "touch") return;\n          if (event.pointerType === "mouse" && typeof event.button === "number" && event.button !== 0) return;') && engineSrc.includes('if (typeof event.detail === "number" && event.detail > 0) return; // 마우스·펜 포인터 클릭은 pointerdown 이 이미 셌다'));
check('toss score/limit/award policy untouched', engineSrc.includes('const TOSS_SURVIVE_MS = 10000;') && engineSrc.includes('action: "toss_award"') && !engineSrc.includes('daily_limit:'));
check('no hover/mousemove added', !/mousemove|mouseover|mouseenter|pointermove|onmousemove/.test(engineSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')));
check('no personal school names in toss engine', !engineSrc.includes('명주초') && !engineSrc.includes('유천초'));

// ── 5. 캐시 키 v202221 ────────────────────────────────────────────────────
{
  const widgetNew = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261230-v202238p'));
  const widgetOld = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261226-v202220'));
  check('45 pages carry v202221 widget key', widgetNew.length === 45 && widgetOld.length === 0); // v2.02.28f 41→43 · v2.02.28l participate 44 · v2.02.30d teacher-bolly-toss 45
  for (const f of ['index.html', 'school-qa.html']) {
    check(f + ' loads toss engine v202221', read(f).includes('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1') && !read(f).includes('js/beagu-bolly-toss-v1.js?v=20261226-v202219'));
  }
  check('widget lazy-loads toss engine v202221', widget.includes('/js/beagu-bolly-toss-v1.js?v=20270101-gamefun1') && widget.includes("'js/beagu-bolly-toss-v1.js?v=20270101-gamefun1'"));
  check('toss css key unchanged (css untouched)', widget.includes('/styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') && read('index.html').includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c'));
}

// ── 6. VM: 미니볼리 위젯 — IME · 닫기 문맥 · 투표 스크롤 ───────────────────────
function makeStubEl(tag) {
  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    children: [], attrs: {}, dataset: {}, style: {}, listeners: {},
    hidden: false, value: '', scrollTop: 0, scrollLeft: 0, scrollHeight: 0,
    parentNode: null, _className: '', _html: '', _text: '', focusCalls: 0,
  };
  const set = new Set();
  el.classList = { add: (...c) => c.forEach((x) => set.add(x)), remove: (...c) => c.forEach((x) => set.delete(x)), contains: (c) => set.has(c) };
  Object.defineProperty(el, 'className', { get: () => el._className, set: (v) => { el._className = String(v); } });
  Object.defineProperty(el, 'innerHTML', { get: () => el._html, set: (v) => { el._html = String(v); } });
  el.setAttribute = (k, v) => { el.attrs[k] = String(v); };
  el.getAttribute = (k) => (Object.prototype.hasOwnProperty.call(el.attrs, k) ? el.attrs[k] : null);
  el.appendChild = (c) => { el.children.push(c); if (c) c.parentNode = el; return c; };
  el.append = (...nodes) => { nodes.forEach((n) => el.appendChild(n)); };
  el.removeChild = (c) => { el.children = el.children.filter((x) => x !== c); };
  el.remove = () => { if (el.parentNode) el.parentNode.removeChild(el); };
  el.addEventListener = (t, fn) => { (el.listeners[t] ||= []).push(fn); };
  el.focus = (o) => { el.focusCalls += 1; el.lastFocusOpts = o || null; };
  el.contains = () => false;
  el.querySelector = () => null;
  el.closest = () => null;
  return el;
}
function fire(el, type, event) { (el.listeners[type] || []).forEach((fn) => fn(event)); }

function runWidget() {
  const panel = makeStubEl('section'), body = makeStubEl('div'), fab = makeStubEl('button'), closeBtn = makeStubEl('button');
  const flag = makeStubEl('span'), askInput = makeStubEl('input'), sendBtn = makeStubEl('button');
  panel.hidden = true;
  const rootEl = makeStubEl('div');
  const byId = { '#beaguBwPanel': panel, '#beaguBwBody': body, '#beaguBwFab': fab, '#beaguBwClose': closeBtn, '#beaguBwFlag': flag, '#beaguBwAsk': askInput, '#beaguBwSend': sendBtn };
  rootEl.querySelector = (s) => byId[s] || null;
  const feedbackNodes = {};
  const focusLog = [];
  body.contains = (x) => !!(x && x._inBody);
  body.querySelector = (sel) => {
    const m = /^\[data-feedback="(\d+)"\]$/.exec(sel);
    if (!m) return null;
    const n = makeStubEl('div');
    n._inBody = true;
    n.attrs['data-feedback'] = m[1];
    n.closest = (s) => (s === '[data-feedback]' ? n : null);
    n.focus = () => { focusLog.push(m[1]); };
    feedbackNodes[m[1]] = n;
    return n;
  };
  let createdRoot = null;
  const doc = {
    body: makeStubEl('body'), head: makeStubEl('head'), documentElement: makeStubEl('html'),
    activeElement: null, currentScript: { src: 'https://baeguindex.com/js/beagu-bolly-widget-v1.js?v=20261226-v202228i' },
    listeners: {},
    createElement: (tag) => { const n = makeStubEl(tag); if (tag === 'div' && !createdRoot) { createdRoot = n; return rootEl; } return n; },
    querySelector: () => null,
    addEventListener: (t, fn) => { (doc.listeners[t] ||= []).push(fn); },
  };
  const storage = new Map();
  const win = {};
  win.self = win; win.top = win;
  win.addEventListener = () => {};
  win.dispatchEvent = () => {};
  const pendingAsks = [];
  const feedbackCalls = [];
  let feedbackMode = 'ok';
  const fetchStub = (url, opts) => {
    let payload = {};
    try { payload = JSON.parse((opts && opts.body) || '{}'); } catch (_) {}
    if (String(url).includes('beagu-school-qa-v1')) {
      let resolve;
      const promise = new Promise((r) => { resolve = r; });
      pendingAsks.push({ payload, resolve });
      return promise;
    }
    if (String(url).includes('beagu-web-feedback-v1')) {
      feedbackCalls.push(payload);
      if (payload.action === 'qa_feedback') {
        const ok = feedbackMode === 'ok';
        return Promise.resolve({ ok, status: ok ? 200 : 500, json: async () => (ok ? { ok: true } : { ok: false }) });
      }
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, items: [] }) });
    }
    return Promise.resolve({ ok: true, status: 200, json: async () => ({}) });
  };
  // v2.02.28p: 위젯이 마운트 때 비서 말풍선 예약(setTimeout)·체류 배구공 주기(setInterval)를 걸므로
  // 시험 VM 타이머는 unref해 PASS 뒤 프로세스가 살아남지 않게 한다.
  const unrefTimer = (fn) => (...args) => { const t = fn(...args); if (t && typeof t.unref === 'function') t.unref(); return t; };
  const ctx = vm.createContext({
    window: win, self: win, top: win, document: doc, location: { pathname: '/faq.html', search: '' },
    navigator: { webdriver: false }, localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
    crypto: webcrypto, fetch: fetchStub, setTimeout: unrefTimer(setTimeout), clearTimeout, setInterval: unrefTimer(setInterval), clearInterval,
    console, Event: class Event { constructor(t) { this.type = t; } }, CustomEvent: class CustomEvent { constructor(t, i) { this.type = t; this.detail = i && i.detail; } },
    navigator_webdriver: false,
  });
  ctx.MutationObserver = class { observe() {} disconnect() {} };
  vm.runInContext(widget, ctx, { filename: 'beagu-bolly-widget-v1.js' });
  const flush = async () => { await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0)); };
  const openWidget = () => fire(fab, 'click', {});
  const ask = (text) => { askInput.value = text; fire(askInput, 'keydown', { key: 'Enter', isComposing: false, keyCode: 13, preventDefault() {} }); };
  return { panel, body, fab, closeBtn, flag, askInput, sendBtn, doc, win, pendingAsks, feedbackCalls, focusLog, flush, openWidget, ask, setFeedbackMode: (m) => { feedbackMode = m; }, getRoot: () => rootEl };
}

(async () => {
  // 6-1) 한글 IME 조합 중 Enter는 보내지 않고 입력을 지킨다 (노트 95)
  {
    const w = runWidget();
    w.openWidget();
    await w.flush();
    w.askInput.value = '학교 풍토가 궁금해요';
    let prevented = 0;
    fire(w.askInput, 'keydown', { key: 'Enter', isComposing: true, keyCode: 229, preventDefault() { prevented += 1; } });
    await w.flush();
    check('IME composing Enter (isComposing) does not send and keeps the text', w.pendingAsks.length === 0 && w.askInput.value === '학교 풍토가 궁금해요' && prevented === 0);
    fire(w.askInput, 'keydown', { key: 'Enter', isComposing: false, keyCode: 229, preventDefault() { prevented += 1; } });
    await w.flush();
    check('keyCode 229 Enter (Safari composition end) does not send either', w.pendingAsks.length === 0 && w.askInput.value === '학교 풍토가 궁금해요' && prevented === 0);
    fire(w.askInput, 'keydown', { key: 'Enter', isComposing: false, keyCode: 13, preventDefault() { prevented += 1; } });
    await w.flush();
    check('Enter after composition ends sends exactly once with the whole text', w.pendingAsks.length === 1 && w.pendingAsks[0].payload.question === '학교 풍토가 궁금해요' && w.askInput.value === '' && prevented === 1);
    check('English/plain Enter still sends', w.pendingAsks[0].payload.action === 'ask');
    w.pendingAsks[0].resolve({ ok: true, status: 200, json: async () => ({ status: 'answered', answer: '첫 응답입니다' }) });
    await w.flush();
    // 전송 버튼 회귀 확인
    w.askInput.value = '두번째 질문입니다';
    fire(w.sendBtn, 'click', {});
    await w.flush();
    check('send button still sends', w.pendingAsks.length === 2 && w.pendingAsks[1].payload.question === '두번째 질문입니다');
  }

  // 6-2) 닫기 뒤 늦은 응답은 문맥·대화·busy를 오염시키지 않는다 (노트 50 · 백로그 7-1)
  {
    const w = runWidget();
    w.openWidget();
    await w.flush();
    w.ask('첫 질문입니다');
    await w.flush();
    check('unanswered question is sent without previous_question', w.pendingAsks.length === 1 && !('previous_question' in w.pendingAsks[0].payload));
    // 응답 대기 중 닫기 (닫기 버튼)
    fire(w.closeBtn, 'click', {});
    check('close hides panel and marks the fab collapsed', w.panel.hidden === true && w.fab.attrs['aria-expanded'] === 'false');
    // 뒤늦게 A 응답 도착
    w.pendingAsks[0].resolve({ ok: true, status: 200, json: async () => ({ status: 'answered', answer: '에이 응답입니다' }) });
    await w.flush();
    // 다시 열기 → 새 대화
    w.openWidget();
    await w.flush();
    check('reopen starts a fresh conversation without the late answer', !w.body.innerHTML.includes('에이 응답입니다') && w.body.innerHTML.includes('안녕하세요, 선생님!'));
    // 무관한 B 질문 — A 문맥이 없어야 한다
    w.ask('두번째 질문입니다');
    await w.flush();
    check('question after close carries no previous_question', w.pendingAsks.length === 2 && !('previous_question' in w.pendingAsks[1].payload));
    check('stale answer did not block the new question (busy not stuck)', w.pendingAsks[1].payload.question === '두번째 질문입니다');
    // B 응답 완료 뒤 C 질문 → B가 previous_question
    w.pendingAsks[1].resolve({ ok: true, status: 200, json: async () => ({ status: 'answered', answer: '비 응답입니다' }) });
    await w.flush();
    check('fresh answer shows in the new conversation', w.body.innerHTML.includes('비 응답입니다'));
    w.ask('세번째 질문입니다');
    await w.flush();
    check('normal follow-up inside one conversation keeps previous_question = B', w.pendingAsks[2].payload.previous_question === '두번째 질문입니다');
  }

  // 6-2b) ESC·바깥 클릭 닫기 경로도 같은 초기화
  {
    const w = runWidget();
    w.openWidget();
    await w.flush();
    w.ask('첫 질문입니다');
    await w.flush();
    (w.doc.listeners.keydown || []).forEach((fn) => fn({ key: 'Escape' }));
    w.pendingAsks[0].resolve({ ok: true, status: 200, json: async () => ({ status: 'answered', answer: '에이 응답입니다' }) });
    await w.flush();
    w.openWidget();
    await w.flush();
    w.ask('ESC 뒤 질문입니다');
    await w.flush();
    check('ESC close resets previous_question the same way', w.pendingAsks.length === 2 && !('previous_question' in w.pendingAsks[1].payload) && !w.body.innerHTML.includes('에이 응답입니다'));
    (w.doc.listeners.click || []).forEach((fn) => fn({ target: { outside: true }, composedPath: () => [] }));
    w.pendingAsks[1].resolve({ ok: true, status: 200, json: async () => ({ status: 'answered', answer: '비 응답입니다' }) });
    await w.flush();
    w.openWidget();
    await w.flush();
    w.ask('닫은 뒤 질문입니다');
    await w.flush();
    check('outside click close resets previous_question too', w.pendingAsks.length === 3 && !('previous_question' in w.pendingAsks[2].payload));
  }

  // 6-2c) 닫지 않은 대조: A → B면 previous_question = A
  {
    const w = runWidget();
    w.openWidget();
    await w.flush();
    w.ask('첫 질문입니다');
    await w.flush();
    w.pendingAsks[0].resolve({ ok: true, status: 200, json: async () => ({ status: 'answered', answer: '에이 응답입니다' }) });
    await w.flush();
    w.ask('두번째 질문입니다');
    await w.flush();
    check('without closing, the next question carries previous_question = A', w.pendingAsks[1].payload.previous_question === '첫 질문입니다');
  }

  // 6-2d) 이전 세대의 늦은 응답이 새 요청의 busy를 풀지 않는다
  {
    const w = runWidget();
    w.openWidget();
    await w.flush();
    w.ask('첫 질문입니다');
    await w.flush();
    fire(w.closeBtn, 'click', {});
    w.openWidget();
    await w.flush();
    w.ask('두번째 질문입니다');
    await w.flush();
    // A 응답 도착 (세대 다름)
    w.pendingAsks[0].resolve({ ok: true, status: 200, json: async () => ({ status: 'answered', answer: '에이 응답입니다' }) });
    await w.flush();
    w.ask('세번째 질문입니다');
    await w.flush();
    check('old generation answer neither clears the new busy nor lets a question cut in', w.pendingAsks.length === 2 && w.pendingAsks[1].payload.question === '두번째 질문입니다');
    w.pendingAsks[1].resolve({ ok: true, status: 200, json: async () => ({ status: 'answered', answer: '비 응답입니다' }) });
    await w.flush();
    check('new generation answer shows and stale one never does', w.body.innerHTML.includes('비 응답입니다') && !w.body.innerHTML.includes('에이 응답입니다'));
  }

  // 6-3) 긴 대화 중간 답변 투표 — 읽던 스크롤 위치·포커스 유지 (노트 110)
  {
    const w = runWidget();
    w.openWidget();
    await w.flush();
    w.body.scrollHeight = 2400;
    for (let n = 0; n < 4; n += 1) {
      w.ask('질문 ' + (n + 1) + '번입니다');
      await w.flush();
      w.pendingAsks[n].resolve({ ok: true, status: 200, json: async () => ({ status: 'answered', answer: '답변 ' + (n + 1) + '번입니다' }) });
      await w.flush();
    }
    // chat: [0 greeting, 1 u, 2 b(meta), 3 u, 4 b(meta), 5 u, 6 b(meta), 7 u, 8 b(meta)]
    check('four answers rendered with feedback rows', (w.body.innerHTML.match(/data-feedback="/g) || []).length === 4);
    check('new answer scrolls to the bottom by default', w.body.scrollTop === 2400);
    // 중간 답변(4번째 답변 index 4)으로 스크롤을 올려 둔다
    w.body.scrollTop = 640; w.body.scrollLeft = 0;
    const fbNode = { _inBody: true, getAttribute: (k) => (k === 'data-feedback' ? '4' : null), closest: (s) => (s === '[data-feedback]' ? fbNode : null) };
    w.doc.activeElement = { closest: (s) => (s === '[data-feedback]' ? fbNode : null) };
    const voteTarget = { dataset: { fbVote: 'up', fbIndex: '4' }, closest: (s) => (s === '[data-fb-vote]' ? voteTarget : null) };
    fire(w.body, 'click', { target: voteTarget, composedPath: () => [] });
    await w.flush();
    check('vote success keeps scrollTop (no jump to bottom)', w.body.scrollTop === 640);
    check('vote success shows 고마워요! and chosen state', w.body.innerHTML.includes('고마워요!') && /data-fb-vote="up" data-fb-index="4" aria-pressed="true" disabled/.test(w.body.innerHTML));
    check('vote success restores focus to the same vote area (preventScroll)', w.focusLog[w.focusLog.length - 1] === '4' && w.body.querySelector !== null);
    // 실패 경로 — 다른 답변(index 6)으로 스크롤 80
    w.body.scrollTop = 80;
    w.setFeedbackMode('fail');
    const voteTarget2 = { dataset: { fbVote: 'down', fbIndex: '6' }, closest: (s) => (s === '[data-fb-vote]' ? voteTarget2 : null) };
    w.doc.activeElement = { closest: (s) => (s === '[data-feedback]' ? { _inBody: true, getAttribute: () => '6' } : null) };
    fire(w.body, 'click', { target: voteTarget2, composedPath: () => [] });
    await w.flush();
    check('vote failure keeps scrollTop and shows retry message', w.body.scrollTop === 80 && w.body.innerHTML.includes('잠시 후 다시 시도해 주세요.'));
    check('vote failure leaves buttons enabled for retry and not chosen', /data-fb-vote="down" data-fb-index="6" aria-pressed="false">/.test(w.body.innerHTML));
    // 새 질문은 다시 맨 아래로
    w.ask('다섯번째 질문입니다');
    await w.flush();
    check('a new question still scrolls to the bottom', w.body.scrollTop === 2400);
  }

  // ── 7. VM: 토스 엔진 — 모바일 touchMode 보조 입력(Enter·Space·합성 click detail 0)과 이중 카운트 방지 (노트 230) ──
  {
    const runEngine = ({ touch = true, withPointerEvent = true } = {}) => {
      const created = [];
      const mk = (tag) => {
        const n = {
          tagName: String(tag || 'div').toUpperCase(), children: [], attrs: {}, dataset: {}, style: {}, listeners: {}, _text: '', _className: '',
          offsetWidth: 0, offsetTop: 0, clientWidth: 0, clientHeight: 0, isConnected: true, parentNode: null,
          classList: { _s: new Set(), add(...c) { c.forEach((x) => this._s.add(x)); }, remove(...c) { c.forEach((x) => this._s.delete(x)); }, contains(c) { return this._s.has(c); } },
          setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
          appendChild(c) { c.parentNode = this; this.children.push(c); return c; }, append(...nodes) { nodes.forEach((x) => { if (x && typeof x === 'object') x.parentNode = this; this.children.push(x); }); },
          removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; },
          remove() { if (this.parentNode) this.parentNode.removeChild(this); },
          addEventListener(t, fn) { (this.listeners[t] ||= []).push(fn); },
          querySelector(sel) { return null; },
        };
        Object.defineProperty(n, 'className', { get() { return n._className; }, set(v) { n._className = String(v); n.classList._s = new Set(String(v).split(/\s+/).filter(Boolean)); } });
        Object.defineProperty(n, 'textContent', { get() { return n._text + n.children.map((x) => x.textContent || '').join(''); }, set(v) { n._text = String(v); n.children = []; } });
        return n;
      };
      const docStub = { createElement: (t) => { const n = mk(t); created.push(n); return n; }, createElementNS: (ns, t) => { const n = mk(t); created.push(n); return n; }, createTextNode: (t) => ({ textContent: String(t) }) };
      let now = 1000; let rafSeq = 0; const rafs = new Map(); const fetches = []; const winListeners = {};
      const winStub = {
        addEventListener: (t, fn) => { (winListeners[t] ||= []).push(fn); }, removeEventListener: () => {}, dispatchEvent() {},
        matchMedia: (q) => ({ matches: q.includes('pointer: coarse') || q.includes('hover: none') ? touch : false }),
      };
      if (withPointerEvent) winStub.PointerEvent = function PointerEvent() {};
      const storage = new Map();
      const ctx = vm.createContext({
        window: winStub, document: docStub, console, setTimeout, clearTimeout,
        performance: { now: () => now }, requestAnimationFrame: (cb) => { rafSeq += 1; rafs.set(rafSeq, cb); return rafSeq; }, cancelAnimationFrame: (id) => rafs.delete(id),
        getComputedStyle: () => ({ getPropertyValue: (p) => (p === '--toss-ball' ? '88px' : '') }),
        localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
        fetch: async (url, opts) => { fetches.push(JSON.parse((opts && opts.body) || '{}')); return { ok: true, status: 200, json: async () => ({ ok: true, awarded: true, daily_used: 1, daily_limit: 5 }) }; },
        crypto: webcrypto, Date,
      });
      vm.runInContext(engineSrc, ctx, { filename: 'beagu-bolly-toss-v1.js' });
      const container = mk('div');
      const ctrl = winStub.BeaguBollyToss.mount(container, {});
      const find = (cls) => created.find((n) => String(n.className).split(/\s+/).includes(cls));
      const ball = find('toss-ball');
      const step = (ms) => { now += ms; const cbs = [...rafs.values()]; rafs.clear(); cbs.forEach((cb) => cb(now)); };
      return { ctrl, ball, step, fetches, get now() { return now; } };
    };
    // 7-1) 터치 1회 = 1 bump, 뒤따르는 호환 click은 무시
    {
      const env = runEngine({ touch: true });
      check('touch device mounts pointerdown + assistive click listeners', (env.ball.listeners.pointerdown || []).length === 1 && (env.ball.listeners.click || []).length === 1);
      let pd = 0;
      fire(env.ball, 'pointerdown', { pointerType: 'touch', preventDefault() { pd += 1; } });
      check('one touch pointerdown counts exactly one bump', env.ctrl.getState().hits === 1 && env.ctrl.getState().state === 'live' && pd === 1);
      // Chrome: 터치 뒤 PointerEvent click(pointerType touch, detail 1)
      fire(env.ball, 'click', { pointerType: 'touch', detail: 1, preventDefault() {} });
      // Safari 등: pointerType 없는 호환 click(detail 1) — 타임스탬프 가드
      fire(env.ball, 'click', { pointerType: '', detail: 1, preventDefault() {} });
      check('compatibility click after a touch does not double count', env.ctrl.getState().hits === 1);
      // 터치 직후의 접근성 합성 click(detail 0)도 같은 터치로 보고 무시(700ms 가드)
      fire(env.ball, 'click', { pointerType: '', detail: 0, preventDefault() {} });
      check('synthetic detail-0 click within the 700ms guard window is ignored', env.ctrl.getState().hits === 1);
      // 700ms가 지나면 외장 키보드 Enter/Space의 click(detail 0) → 1 bump
      env.step(750);
      fire(env.ball, 'click', { pointerType: '', detail: 0, preventDefault() {} });
      check('keyboard Enter/Space click (detail 0) counts one bump on touch device', env.ctrl.getState().hits === 2);
      fire(env.ball, 'click', { pointerType: '', detail: 0, preventDefault() {} });
      check('assistive click (detail 0) counts one bump each time', env.ctrl.getState().hits === 3);
      // 마우스 pointerdown은 여전히 무시
      const before = env.ctrl.getState().hits;
      fire(env.ball, 'pointerdown', { pointerType: 'mouse', preventDefault() {} });
      check('mouse pointerdown still ignored on touch device', env.ctrl.getState().hits === before);
      env.ctrl.stop();
    }
    // 7-2) PointerEvent 없는 구형 모바일: touchstart + 보조 click
    {
      const env = runEngine({ touch: true, withPointerEvent: false });
      check('no-PointerEvent touch device attaches touchstart fallback', (env.ball.listeners.touchstart || []).length === 1 && (env.ball.listeners.click || []).length === 1);
      fire(env.ball, 'touchstart', { preventDefault() {} });
      check('touchstart counts one bump', env.ctrl.getState().hits === 1);
      fire(env.ball, 'click', { detail: 1, preventDefault() {} });
      check('touchstart then compatibility click stays at one bump', env.ctrl.getState().hits === 1);
      env.step(750);
      fire(env.ball, 'click', { detail: 0, preventDefault() {} });
      check('assistive click works after the touch guard window', env.ctrl.getState().hits === 2);
      env.ctrl.stop();
    }
    // 7-3) 데스크탑(#131): 마우스는 pointerdown 즉시, 키보드(click detail 0)는 보조로 한 번, 터치·마우스 click은 무시
    {
      const env = runEngine({ touch: false });
      check('desktop attaches pointerdown and keyboard click fallback (#131)', (env.ball.listeners.pointerdown || []).length === 1 && (env.ball.listeners.click || []).length === 1);
      fire(env.ball, 'pointerdown', { pointerType: 'touch', detail: 1, preventDefault() {} });
      check('desktop ignores touch pointerdown', env.ctrl.getState().hits === 0);
      fire(env.ball, 'pointerdown', { pointerType: 'mouse', button: 0, detail: 1, preventDefault() {} });
      check('desktop mouse pointerdown bumps once', env.ctrl.getState().hits === 1);
      fire(env.ball, 'click', { pointerType: 'mouse', detail: 1, preventDefault() {} });
      check('mouse click after pointerdown does not double count', env.ctrl.getState().hits === 1);
      env.step(800);
      fire(env.ball, 'click', { pointerType: '', detail: 0, preventDefault() {} });
      check('desktop keyboard click (detail 0) bumps once', env.ctrl.getState().hits === 2);
      check('toss_award server policy untouched (no fetch before 10s)', env.fetches.length === 0);
      env.ctrl.stop();
    }
  }

  console.log('PASS: v2.02.21 widget IME · scroll · context · toss a11y (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exit(1); });
