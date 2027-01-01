'use strict';
/*
 * 2027-01-01 로컬 후보 Playwright 검증 — 모바일 스페이스바 예시 문장 자동 입력 (로컬 전용 · 네트워크 없음)
 * usage: node tests/v20270101-mobile-space-browser.cjs [screenshotDir]
 *
 * 실제 index.html(인라인 스크립트만 걷어내고 CSS 인라인) + 실제 js/beagu-chat-example-space-v1.js 를
 * HTML 의 캐시 키 그대로 불러 390px(모바일 · 터치)와 1440px(데스크탑)에서 확인한다.
 *  - 데스크탑 Space 키다운 → 예시 입력 + 커서 끝 + 힌트 숨김
 *  - 안드로이드 IME 시뮬레이션: keydown Unidentified/keyCode 229/isComposing → beforeinput(data ' ', insertText) → 예시 입력
 *  - beforeinput 없는 구형 IME: 직전 '' → ' ' + input 이벤트 → 예시 입력
 *  - 미발동: 기존 문장에서 지워 ' '만 남김 · 이미 글자 있을 때 스페이스 · 붙여넣기 ' ' · Shift/Ctrl/Alt+Space · beforeinput 비대상
 *  - #exampleSpaceHint 버튼 클릭/탭 → 예시 입력 + 포커스 + 커서 끝 + 폼 submit 0
 *  - 콘솔 오류 0 · pageerror 0 · 4xx/5xx 0 · 가로 넘침 0
 */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { chromium } = require('playwright');
const exeCandidates = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  process.env.CHROMIUM_PATH,
  path.join(os.homedir(), '.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell'),
  path.join(os.homedir(), '.cache/ms-playwright/chromium-1234/chrome-linux64/chrome'),
].filter(Boolean);
const exe = exeCandidates.find((p) => fs.existsSync(p));
const root = path.resolve(__dirname, '..'), origin = 'https://preview.invalid';
const outDir = process.argv[2] || '';
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 500))); throw new Error(name); }
  total += 1;
};

const EXAMPLE = '서울답십리초는 어떤 학교야?';
const SCRIPT_PATH = 'js/beagu-chat-example-space-v1.js';

function prepare(htmlFile) {
  let h = read(htmlFile);
  const tag = (h.match(/<script defer src="js\/beagu-chat-example-space-v1\.js\?v=[^"]+"><\/script>/) || [])[0];
  if (!tag) throw new Error('example-space loader tag missing in ' + htmlFile);
  h = h.replace(/<link\b[^>]*href="(styles\/[.\w-]+\.css)[^"]*"[^>]*>/gi, (m, css) => '<style>' + read(css) + '</style>');
  h = h.replace(/<link\b[^>]*>/gi, '');
  h = h.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  h = h.replace(/<\/body>/i, tag + '\n</body>');
  return { html: h, tag };
}
const prepared = new Map();

async function openPage(browser, width, htmlFile) {
  htmlFile = htmlFile || 'index.html';
  const mobile = width <= 768;
  const ctx = await browser.newContext({ viewport: { width, height: mobile ? 844 : 900 }, deviceScaleFactor: width === 390 ? 2 : 1, hasTouch: mobile, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = [], consoleErrors = [], badResponses = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push('console.error: ' + m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) badResponses.push(r.status() + ' ' + r.url()); });
  if (!prepared.has(htmlFile)) prepared.set(htmlFile, prepare(htmlFile));
  const cache = prepared.get(htmlFile).html;
  await ctx.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname.replace(/^\//, '');
    if (u.origin !== origin) return route.fulfill({ status: 200, body: '', contentType: 'text/plain' });
    if (p === '' || p === htmlFile) return route.fulfill({ body: cache, contentType: 'text/html; charset=utf-8' });
    if (/^(styles|js|data)\/[.\w-]+\.[\w-]+$/.test(p) && fs.existsSync(path.join(root, p))) return route.fulfill({ path: path.join(root, p) });
    return route.fulfill({ body: '', contentType: p.endsWith('.js') ? 'application/javascript' : p.endsWith('.css') ? 'text/css' : 'text/plain' });
  });
  await page.goto(origin + '/' + htmlFile, { waitUntil: 'load' });
  await page.evaluate(() => { document.getElementById('chat-view')?.classList.remove('hidden'); });
  await page.waitForFunction(() => window.BeaguChatExampleSpace && window.BeaguChatExampleSpace.ready());
  await page.evaluate(() => {
    window.__submits = 0;
    window.__inputEvents = 0;
    document.getElementById('composer').addEventListener('submit', (e) => { window.__submits += 1; e.preventDefault(); }, true);
    document.getElementById('question').addEventListener('input', () => { window.__inputEvents += 1; });
  });
  return { ctx, page, errors, consoleErrors, badResponses };
}

function stateOf(page) {
  return page.evaluate(() => {
    const q = document.getElementById('question'), h = document.getElementById('exampleSpaceHint');
    const r = h ? h.getBoundingClientRect() : null;
    const txt = h ? h.querySelector('.example-space-hint-text') : null;
    return {
      value: q.value, sel: q.selectionStart, selEnd: q.selectionEnd,
      focused: document.activeElement === q, activeId: document.activeElement ? document.activeElement.id : '',
      hintExists: !!h, hintTag: h ? h.tagName : null, hintType: h ? h.getAttribute('type') : null,
      hintShow: h ? h.getAttribute('data-show') : null,
      hintDisplay: h ? getComputedStyle(h).display : null,
      kbdDisplay: h && h.querySelector('kbd') ? getComputedStyle(h.querySelector('kbd')).display : null,
      textDisplay: txt ? getComputedStyle(txt).display : null,
      hintRect: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
      inComposer: h ? h.closest('form#composer') === document.getElementById('composer') : false,
      nextIsSpacer: h ? h.nextElementSibling && h.nextElementSibling.classList.contains('composer-spacer') : false,
      describedBy: q.getAttribute('aria-describedby') || '',
      submits: window.__submits || 0, inputEvents: window.__inputEvents || 0,
      scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
    };
  });
}

async function resetValue(page) {
  await page.evaluate(() => {
    const q = document.getElementById('question');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(q, '');
    q.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }));
  });
}
// 값 직접 설정 + input 이벤트(구형 IME · 브라우저 기본 삽입 흉내). inputType === null 이면 inputType 없는 평범한 Event.
async function simulateInput(page, value, inputType) {
  return page.evaluate(({ value, inputType }) => {
    const q = document.getElementById('question');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(q, value);
    if (inputType === null) q.dispatchEvent(new Event('input', { bubbles: true }));
    else q.dispatchEvent(new InputEvent('input', { bubbles: true, inputType }));
    return q.value;
  }, { value, inputType });
}
async function dispatchBeforeInput(page, inputType, data) {
  return page.evaluate(({ inputType, data }) => {
    const q = document.getElementById('question');
    const ev = new InputEvent('beforeinput', { bubbles: true, cancelable: true, inputType, data });
    const notCancelled = q.dispatchEvent(ev);
    return { notCancelled, prevented: ev.defaultPrevented, value: q.value, sel: q.selectionStart };
  }, { inputType, data });
}
async function focusEmpty(page) {
  await resetValue(page);
  await page.focus('#question');
  await page.waitForFunction(() => document.getElementById('exampleSpaceHint') && document.getElementById('exampleSpaceHint').getAttribute('data-show') === '1');
}

(async () => {
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  try {
    for (const width of [1440, 390]) {
      const mobile = width === 390;
      const t = await openPage(browser, width);
      const { page } = t;
      const tag = width + ':';

      // ── A. 구조 + 포커스 시 힌트 표시 ────────────────────────────────────
      ok(tag + ' 기본 예시 문장은 placeholder 그대로', (await page.evaluate(() => window.BeaguChatExampleSpace.currentExample())) === EXAMPLE);
      await focusEmpty(page);
      let s = await stateOf(page);
      ok(tag + ' 빈 입력창 포커스 → 힌트 표시(data-show=1, display)', s.hintShow === '1' && s.hintDisplay !== 'none', s);
      ok(tag + ' 힌트는 <button type="button">', s.hintTag === 'BUTTON' && s.hintType === 'button', s);
      ok(tag + ' 힌트는 composer-row 안 · .composer-spacer 바로 앞', s.inComposer && s.nextIsSpacer, s);
      ok(tag + ' aria-describedby 에 exampleSpaceHint 유지', s.describedBy.split(/\s+/).includes('exampleSpaceHint'), s.describedBy);
      ok(tag + ' Space 키캡 보임', s.kbdDisplay !== 'none', s);
      if (mobile) {
        ok(tag + ' 모바일: 터치 영역 높이 36px 이상 · 너비 44px 이상', s.hintRect.h >= 36 && s.hintRect.w >= 44, s.hintRect);
        ok(tag + ' 모바일: 글자 라벨은 숨기고 키캡만(기존 미디어쿼리 유지)', s.textDisplay === 'none', s.textDisplay);
        if (outDir) await page.screenshot({ path: path.join(outDir, '01-mobile-before-space-hint.png') });
      } else {
        ok(tag + ' 데스크탑: 「예시 문장 넣기」 라벨 보임', s.textDisplay !== 'none', s.textDisplay);
      }
      ok(tag + ' 가로 넘침 없음(힌트 표시 중)', s.scrollW <= s.innerW, { sw: s.scrollW, iw: s.innerW });

      // ── B. 데스크탑 Space 키다운(기존 동작 100% 보존) ─────────────────────
      if (!mobile) {
        await page.evaluate(() => { window.__inputEvents = 0; });
        await page.keyboard.press('Space');
        s = await stateOf(page);
        ok(tag + ' Space 키다운 → 예시 문장 입력', s.value === EXAMPLE, s.value);
        ok(tag + ' 커서가 문장 끝', s.sel === EXAMPLE.length && s.selEnd === EXAMPLE.length, { sel: s.sel, selEnd: s.selEnd });
        ok(tag + ' 값이 차면 힌트 숨김', s.hintShow === '0', s.hintShow);
        ok(tag + ' 자동 크기 조절용 input 이벤트 디스패치됨', s.inputEvents >= 1, s.inputEvents);

        // 수정키 조합은 예시 자동 입력 무시(공백은 평소처럼)
        for (const chord of ['Shift+Space', 'Control+Space', 'Alt+Space']) {
          await resetValue(page);
          await page.focus('#question');
          await page.keyboard.press(chord);
          await page.waitForTimeout(30);
          s = await stateOf(page);
          ok(tag + ' ' + chord + ' → 예시 자동 입력 미발동', s.value !== EXAMPLE, { chord, value: s.value });
        }

        // 한글 IME 조합 중 keydown(keyCode 229)은 건드리지 않는다.
        await focusEmpty(page);
        const imeKd = await page.evaluate(() => {
          const q = document.getElementById('question');
          const ev = new KeyboardEvent('keydown', { key: ' ', code: 'Space', keyCode: 229, which: 229, isComposing: true, bubbles: true, cancelable: true });
          const notCancelled = q.dispatchEvent(ev);
          return { notCancelled, prevented: ev.defaultPrevented, value: q.value };
        });
        ok(tag + ' 조합 중 keydown(Space, keyCode 229)은 막지도 넣지도 않는다', imeKd.notCancelled && !imeKd.prevented && imeKd.value === '', imeKd);
      }

      // ── C. 안드로이드 IME 시뮬레이션: keydown Unidentified/229 → beforeinput ─
      await focusEmpty(page);
      const androidKd = await page.evaluate(() => {
        const q = document.getElementById('question');
        const ev = new KeyboardEvent('keydown', { key: 'Unidentified', code: '', keyCode: 229, which: 229, isComposing: true, bubbles: true, cancelable: true });
        const notCancelled = q.dispatchEvent(ev);
        return { notCancelled, value: q.value };
      });
      ok(tag + ' 안드로이드 keydown(Unidentified·229·isComposing) → 아직 입력 없음', androidKd.notCancelled && androidKd.value === '', androidKd);
      let bi = await dispatchBeforeInput(page, 'insertText', ' ');
      s = await stateOf(page);
      ok(tag + ' beforeinput(insertText, " ") → preventDefault', bi.prevented && !bi.notCancelled, bi);
      ok(tag + ' beforeinput → 예시 문장 입력 + 커서 끝', s.value === EXAMPLE && s.sel === EXAMPLE.length, s);
      if (mobile && outDir) await page.screenshot({ path: path.join(outDir, '02-mobile-after-example-filled.png') });

      await resetValue(page);
      await page.focus('#question');
      bi = await dispatchBeforeInput(page, 'insertCompositionText', ' ');
      s = await stateOf(page);
      ok(tag + ' beforeinput(insertCompositionText, " ") → 예시 문장 입력', bi.prevented && s.value === EXAMPLE && s.sel === EXAMPLE.length, { bi, value: s.value });

      // ── D. beforeinput 없는 구형 IME 폴백(input 만) ──────────────────────
      for (const [label, type] of [['insertText', 'insertText'], ['insertCompositionText', 'insertCompositionText'], ['inputType 없음', null]]) {
        await resetValue(page);
        const v = await simulateInput(page, ' ', type);
        s = await stateOf(page);
        ok(tag + ' 구형 IME 폴백(' + label + '): 빈 값 → " " → 예시 입력 + 커서 끝', v === EXAMPLE && s.value === EXAMPLE && s.sel === EXAMPLE.length, { v, value: s.value, sel: s.sel });
      }

      // ── E. 미발동 가드 ───────────────────────────────────────────────────
      // E1. 이미 글자가 있을 때 스페이스 → 공백만 그대로.
      await resetValue(page);
      await simulateInput(page, '서울', 'insertText');
      if (mobile) {
        const v = await simulateInput(page, '서울 ', 'insertText');
        ok(tag + ' 기존 글자 뒤 공백(모바일 input) → 자동 입력 미발동', v === '서울 ', v);
      } else {
        await page.focus('#question');
        await page.keyboard.press('Space');
        s = await stateOf(page);
        ok(tag + ' 기존 글자 뒤 Space 키 → 공백만 입력', s.value === '서울 ', s.value);
      }
      // E2. 기존 문장을 지우다 앞 공백 1글자만 남긴 경우(deleteContentBackward).
      await resetValue(page);
      await simulateInput(page, '가나 다', 'insertText');
      let v = await simulateInput(page, ' ', 'deleteContentBackward');
      ok(tag + ' 기존 문장 삭제 후 " "만 남김(deleteContentBackward) → 미발동', v === ' ', v);
      // E3. 같은 상황을 삭제 inputType 없이.
      await resetValue(page);
      await simulateInput(page, '가나', 'insertText');
      v = await simulateInput(page, ' ', null);
      ok(tag + ' 기존 문장 삭제 후 " "(inputType 없음) → 직전 값 비어있지 않아 미발동', v === ' ', v);
      // E4. 직전 값이 한 글자여도 '' 가 아니면 미발동.
      await resetValue(page);
      await simulateInput(page, '가', 'insertText');
      v = await simulateInput(page, ' ', 'deleteContentBackward');
      ok(tag + ' 직전 값 한 글자("가") → " "(삭제) → 미발동', v === ' ', v);
      // E5. 붙여넣기 ' ' → 미발동.
      await resetValue(page);
      v = await simulateInput(page, ' ', 'insertFromPaste');
      ok(tag + ' 붙여넣기 " "(insertFromPaste) → 미발동', v === ' ', v);
      // E6. 공백 두 글자 → 미발동.
      await resetValue(page);
      v = await simulateInput(page, '  ', 'insertText');
      ok(tag + ' 공백 두 글자 → 미발동', v === '  ', v);
      // E7. beforeinput: 값이 이미 있으면 가로채지 않음.
      await resetValue(page);
      await simulateInput(page, '가', 'insertText');
      bi = await dispatchBeforeInput(page, 'insertText', ' ');
      ok(tag + ' beforeinput(값 이미 있음) → preventDefault 안 함', bi.notCancelled && !bi.prevented && bi.value === '가', bi);
      // E8. beforeinput: insertFromPaste → 가로채지 않음.
      await resetValue(page);
      bi = await dispatchBeforeInput(page, 'insertFromPaste', ' ');
      ok(tag + ' beforeinput(insertFromPaste) → preventDefault 안 함', bi.notCancelled && !bi.prevented && bi.value === '', bi);
      // E9. beforeinput: data 가 공백이 아니면 가로채지 않음.
      await resetValue(page);
      bi = await dispatchBeforeInput(page, 'insertText', 'a');
      ok(tag + ' beforeinput(data "a") → preventDefault 안 함', bi.notCancelled && !bi.prevented && bi.value === '', bi);
      // E10. beforeinput: 삭제 계열 → 가로채지 않음.
      await resetValue(page);
      bi = await dispatchBeforeInput(page, 'deleteContentBackward', null);
      ok(tag + ' beforeinput(deleteContentBackward) → preventDefault 안 함', bi.notCancelled && !bi.prevented && bi.value === '', bi);

      // ── F. #exampleSpaceHint 직접 클릭/탭 ────────────────────────────────
      await focusEmpty(page);
      s = await stateOf(page);
      ok(tag + ' 탭 전 힌트 표시', s.hintShow === '1' && s.hintRect, s);
      if (mobile) {
        await page.touchscreen.tap(s.hintRect.x + s.hintRect.w / 2, s.hintRect.y + s.hintRect.h / 2);
      } else {
        await page.click('#exampleSpaceHint');
      }
      await page.waitForTimeout(80);
      s = await stateOf(page);
      ok(tag + ' 힌트 버튼 ' + (mobile ? '탭' : '클릭') + ' → 예시 문장 입력', s.value === EXAMPLE, s.value);
      ok(tag + ' 입력 후 포커스는 입력창에 유지 + 커서 문장 끝', s.focused && s.activeId === 'question' && s.sel === EXAMPLE.length, { focused: s.focused, active: s.activeId, sel: s.sel });
      ok(tag + ' 입력 후 힌트 숨김', s.hintShow === '0', s.hintShow);
      ok(tag + ' 폼 submit 0회 · 페이지 유지', s.submits === 0 && new URL(page.url()).pathname === '/index.html', { submits: s.submits, url: page.url() });

      // F2. 값이 있으면 힌트를 눌러도 덮어쓰지 않는다.
      await resetValue(page);
      await simulateInput(page, '가', 'insertText');
      await page.evaluate(() => document.getElementById('exampleSpaceHint').click());
      await page.waitForTimeout(40);
      s = await stateOf(page);
      ok(tag + ' 값이 있을 때 힌트 클릭 → 덮어쓰기 없음 · submit 0', s.value === '가' && s.submits === 0, { value: s.value, submits: s.submits });

      // ── G. 오류 0 · 넘침 0 ──────────────────────────────────────────────
      await page.evaluate(() => document.getElementById('chat-view')?.classList.remove('hidden'));
      s = await stateOf(page);
      ok(tag + ' 가로 넘침 없음(최종)', s.scrollW <= s.innerW, { sw: s.scrollW, iw: s.innerW });
      ok(tag + ' pageerror 0', t.errors.length === 0, t.errors);
      ok(tag + ' console.error 0', t.consoleErrors.length === 0, t.consoleErrors);
      ok(tag + ' 4xx/5xx 응답 0', t.badResponses.length === 0, t.badResponses);
      await t.ctx.close();
    }

    // ── H. school-qa.html 도 같은 로더·같은 동작 ───────────────────────────
    {
      const t = await openPage(browser, 1440, 'school-qa.html');
      const { page } = t;
      await focusEmpty(page);
      let s = await stateOf(page);
      ok('school-qa: 힌트 <button type="button"> 표시', s.hintTag === 'BUTTON' && s.hintType === 'button' && s.hintShow === '1', s);
      await page.keyboard.press('Space');
      s = await stateOf(page);
      ok('school-qa: Space 키다운 → 예시 입력 + 커서 끝 + 힌트 숨김', s.value === EXAMPLE && s.sel === EXAMPLE.length && s.hintShow === '0', s);
      await focusEmpty(page);
      const bi = await dispatchBeforeInput(page, 'insertText', ' ');
      s = await stateOf(page);
      ok('school-qa: beforeinput(insertText, " ") → 예시 입력', bi.prevented && s.value === EXAMPLE, { bi, value: s.value });
      ok('school-qa: pageerror·console.error·4xx 0', t.errors.length === 0 && t.consoleErrors.length === 0 && t.badResponses.length === 0, { e: t.errors, c: t.consoleErrors, b: t.badResponses });
      await t.ctx.close();
    }

    console.log('PASS 2027-01-01 mobile space browser — ' + total + ' assertions (1440·390 · index.html·school-qa.html)');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
