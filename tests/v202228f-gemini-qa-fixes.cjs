'use strict';
/*
 * v2.02.28f 로컬 배치 5차 계약 검증 — 제미니 실웹 42페이지 전수 QA(공유 노트 #566) P0·P1·P2 수정.
 *  [P0] ?owner-device=on 미작동: visit-stats.js가 빠져 있던 9개 페이지에 추가
 *  [P1] 미니 볼리 위젯 게임 페이지 4종 제외(우측 하단 FAB가 모바일 조작부를 가리지 않게)
 *  [P1] /privacy.html · /terms.html 신설 + index·home·guide·games·store 푸터 링크
 *  [P1] is_test 요청 X-Beagu-Test: 1 헤더 — 피드백은 즉시, School QA는 CORS 허용 시 자동·차단 시 헤더 없이 재시도
 *  [P2] 41개(신설 포함 43개) 페이지 정적 내비 현행화(기본대화→index, 둘러보기→home, 스토어 링크),
 *       games 라벨 불일치(모바일 '게임' → '플레이') 통일
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

(async () => {
const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
// 제미니 QA 42개 페이지 범위 + 신설 privacy·terms = 44개
const OUT_OF_SCOPE = new Set([
  'admin.html', 'admin-enroll.html', 'admin-updates.html', 'postit.html', 'result.html',
  'school-link.html', 'search-lv2.html', 'teacher-class-diary.html',
  'teacher-class-diary-entry.html', 'teacher-class-diary-play.html', 'teacher-run-4-preview.html',
]);
const qaPages = htmlFiles.filter((f) => !OUT_OF_SCOPE.has(f));
check('45개 QA 페이지(기존 42 + privacy·terms + participate)', qaPages.length === 45 && qaPages.includes('privacy.html') && qaPages.includes('terms.html') && qaPages.includes('participate.html'));

const navRe = /<nav id="beagu-primary-nav"[^>]*>([\s\S]*?)<\/nav>/;
const navPages = htmlFiles.filter((f) => navRe.test(read(f)));

// ── 1) [P0] visit-stats.js — ?owner-device=on ────────────────────────────────
{
  const nine = ['index.html', 'school-qa.html', 'honor-hall.html', 'recent-schools.html',
    'region-honor-hall.html', 'school-mbti.html', 'teacher-run.html',
    'teacher-volleyball-duel.html', 'teacher-volleyball.html'];
  const tag = '<script defer src="js/visit-stats.js?v=20261220-owner1"></script>';
  for (const f of nine) {
    const html = read(f);
    check('P0 ' + f + ' loads visit-stats.js (defer, same key as other pages)', html.includes(tag));
    // visit-stats.js는 defer(문서 파싱 뒤 실행)이고 supabase-config.js는 일반 스크립트(파싱 중 실행)라
    // HTML 위치와 무관하게 supabaseClient가 먼저 준비된다.
    check('P0 ' + f + ' has supabase-config.js; visit-stats is defer so it runs after the config script', html.includes('js/supabase-config.js') && html.includes(tag));
  }
  const missing = qaPages.filter((f) => !read(f).includes('js/visit-stats.js?v=20261220-owner1'));
  check('P0 all 44 QA pages load the owner-device-capable visit-stats.js', missing.length === 0);
  const stats = read('js/visit-stats.js');
  check('P0 visit-stats.js still sets the local-only owner flag from ?owner-device=on/off',
    stats.includes("params.get('owner-device')") && stats.includes("if(toggle==='on')localStorage.setItem(ownerKey,'1')") && stats.includes('history.replaceState'));
  // vm: ?owner-device=on sets flag & strips the parameter; ?owner-device=off clears it.
  const tick = () => new Promise((r) => setImmediate(r));
  async function ownerToggle(search, store) {
    const later = (fn, ms) => { const t = setTimeout(fn, ms); t.unref(); return t; };
    const win = { setTimeout: later, setInterval: later, addEventListener: () => {} };
    win.self = win; win.top = win;
    const replaced = [];
    let flagAtReady = null;
    vm.runInNewContext(stats, {
      window: win, location: { pathname: '/honor-hall.html', search, hash: '' },
      localStorage: store, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      document: { querySelector: () => null, visibilityState: 'visible', addEventListener() {} },
      history: { replaceState: (a, b, url) => replaced.push(url) },
      navigator: {}, supabaseClient: { auth: { getSession: () => Promise.resolve({ data: { session: null }, error: null }) }, functions: { invoke: () => Promise.resolve({ data: [{ today: 1, month: 2, total: 3 }], error: null }) } },
      URLSearchParams, Intl, Date, console, Promise, Map, Set,
      crypto: { randomUUID: () => '00000000-0000-4000-8000-0000000000bb' },
      setTimeout: later, setInterval: later, clearTimeout, AbortController,
    }, { filename: 'visit-stats.js' });
    flagAtReady = win.BeaguOwnerDevice?.ownerDevice?.();
    await tick(); await tick();
    return { replaced, flag: flagAtReady };
  }
  const store = new Map();
  const on = await ownerToggle('?owner-device=on', { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) });
  check('P0 vm: ?owner-device=on sets the local flag and strips the parameter', store.get('beagu-owner-device-v1') === '1' && on.replaced[0] === '/honor-hall.html' && on.flag === true);
  const off = await ownerToggle('?owner-device=off', { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) });
  check('P0 vm: ?owner-device=off clears the flag', store.get('beagu-owner-device-v1') === undefined && off.flag === false);
}

// ── 2) [P1] 미니 볼리 위젯 — 게임 페이지 4종 제외 ─────────────────────────────
{
  const widget = read('js/beagu-bolly-widget-v1.js');
  check('P1 widget excludes the four game pages in its path filter',
    widget.includes('|games|teacher-run|teacher-volleyball-duel|teacher-volleyball)\\.html$/'));
  check('P1 widget still excludes chat/admin pages', widget.includes('(index|school-qa|admin|admin-updates|admin-enroll|games|teacher-run|teacher-volleyball-duel|teacher-volleyball)'));
  const games = ['games.html', 'teacher-run.html', 'teacher-volleyball-duel.html', 'teacher-volleyball.html'];
  for (const f of games) check('P1 ' + f + ' still carries the widget script tag (exclusion is in the widget JS)', read(f).includes('js/beagu-bolly-widget-v1.js?v=20261226-v202228'));
  // vm: widget returns early (never touches DOM) on game pages; control page still mounts.
  function touchCount(pathname) {
    let touched = 0;
    const doc = new Proxy({}, { get() { touched += 1; throw new Error('doc-touch'); } });
    const win = {}; win.self = win; win.top = win;
    try {
      vm.runInNewContext(widget, { window: win, location: { pathname }, document: doc, navigator: {}, localStorage: { getItem: () => null, setItem() {} }, crypto: { getRandomValues: (a) => a } }, { filename: 'beagu-bolly-widget-v1.js' });
    } catch (_) { /* control page throws at first DOM touch — that is what we count */ }
    return touched;
  }
  for (const f of games) check('P1 vm: widget returns before DOM on /' + f, touchCount('/' + f) === 0);
  check('P1 vm: control page (/faq.html) still touches DOM and mounts the widget', touchCount('/faq.html') > 0);
}

// ── 3) [P1] privacy.html · terms.html 신설 + 푸터 링크 ───────────────────────
{
  for (const [file, h1] of [['privacy.html', '<h1>개인정보처리방침</h1>'], ['terms.html', '<h1>이용약관</h1>']]) {
    const html = read(file);
    check('P1 ' + file + ' exists with the same reading-page shell', html.length > 6000 && html.includes(h1) &&
      html.includes('<html lang="ko" data-beagu-theme="light" data-beagu-theme-preference="light" data-beagu-reading-page data-court-layout="reading">') &&
      html.includes('<head><meta name="color-scheme" content="only light">'));
    check('P1 ' + file + ' canonical + og + ld+json', html.includes('<link rel="canonical" href="https://baeguindex.com/' + file + '">') && html.includes('"@type": "WebPage"'));
    check('P1 ' + file + ' shares the unified header nav (fixed hrefs)', navRe.test(html) && html.includes('<a href="index.html">💬 기본대화</a>') && html.includes('<a href="home.html">🧭 둘러보기</a>') && html.includes('<a href="store.html">스토어</a>'));
    check('P1 ' + file + ' has the common footer notice and policy links', html.includes('beagu-common-footer') && html.includes('beaguHomeNoticeBody') && html.includes('/privacy.html') && html.includes('/terms.html'));
    check('P1 ' + file + ' loads the shared scripts (visit-stats, notice, widget)', html.includes('js/visit-stats.js?v=20261220-owner1') && html.includes('js/beagu-home-notice-public-v1.js') && html.includes('js/beagu-bolly-widget-v1.js?v=20261226-v202228'));
    check('P1 ' + file + ' has no personal school names / operator personal info', !/명주초|유천초|최윤호|석담|5718|choiyunho/.test(html));
  }
  const privacy = read('privacy.html'), terms = read('terms.html');
  // v2.02.28o: 개인정보 관리에 대해서만 간결하게 — 내부 저장소 키·웹 구조 나열은 넣지 않는다.
  check('P1 privacy covers the service data facts', ['회원번호', '학교 단위 조사 통계', '개인 계정과 연결하지 않습니다', '볼리'].every((k) => privacy.includes(k)) &&
    privacy.includes('설문 원응답') && privacy.includes('학생 정보') && privacy.includes('이메일·전화번호·주민등록번호') && privacy.includes('release-policy.html'));
  check('P1 privacy omits internal web structure/storage keys', !/localStorage|sessionStorage|beagu-visitor-v1|beagu-widget-device-v1|beagu-level-session-v1|owner-device/.test((privacy.match(/<main>[\s\S]*?<\/main>/) || [''])[0]));
  // v2.02.28k: 내부 운영·집계 제외 규칙(운영자 기기·자동화 브라우저·X-Beagu-Test 등)은 공개 문서에 싣지 않는다.
  check('P1 privacy hides internal operator rules', !/owner-device|X-Beagu-Test|운영자 기기|자동화 브라우저|webdriver|navigator\.webdriver/.test(privacy));
  check('P1 terms covers service character and rules', ['자발적 인식조사', '공식 학교평가가 아닙니다', '회원번호', '배구공', '적립코드', '공개 승인', '금지행위', '준거법'].every((k) => terms.includes(k)));
  check('P1 privacy/terms do not claim paid checkout is open', !/결제가 가능|유료 결제를 받습니다/.test(privacy + terms));

  // 푸터 링크: index·home·guide·games·store (+ 같은 템플릿의 school-qa)
  const footerOf = (f, re) => (read(f).match(re) || [''])[0];
  for (const f of ['index.html', 'school-qa.html']) {
    const blk = footerOf(f, /<footer class="beagu-common-footer[^>]*>[\s\S]*?<\/footer>/);
    check('P1 ' + f + ' chat-notice footer has privacy·terms links', blk.includes('beagu-policy-links') && blk.includes('href="/privacy.html"') && blk.includes('href="/terms.html"'));
    check('P1 ' + f + ' loads the policy footer stylesheet', read(f).includes('styles/beagu-policy-footer-v1.css'));
  }
  for (const f of ['games.html', 'store.html']) {
    // 공통 공지 푸터와 페이지마다 똑같은 마크업을 유지하려고(21 matching footers 계약) 정책 링크는 별도 푸터로 둔다.
    const blk = footerOf(f, /<footer class="beagu-policy-footer"[^>]*>[\s\S]*?<\/footer>/);
    check('P1 ' + f + ' standalone policy footer has privacy·terms links after main', blk.includes('href="/privacy.html"') && blk.includes('href="/terms.html"') && read(f).indexOf('<footer class="beagu-policy-footer"') > read(f).indexOf('</main>'));
    check('P1 ' + f + ' common footer notice markup unchanged (same as other pages)', /<footer class="beagu-common-footer"[^>]*><section class="beagu-home-notice"[\s\S]*?<\/section><\/footer>/.test(read(f)));
    check('P1 ' + f + ' loads the policy footer stylesheet', read(f).includes('styles/beagu-policy-footer-v1.css'));
  }
  const homeFooter = footerOf('home.html', /<footer class="beagu-policy-footer"[^>]*>[\s\S]*?<\/footer>/);
  check('P1 home.html footer has privacy·terms links (home has no common footer)', homeFooter.includes('href="/privacy.html"') && homeFooter.includes('href="/terms.html"') && read('home.html').indexOf('<footer class="beagu-policy-footer"') > read('home.html').indexOf('</main>'));
  const guideFooter = footerOf('guide.html', /<footer>[\s\S]*?<\/footer>/);
  check('P1 guide.html footer has privacy·terms links', guideFooter.includes('href="/privacy.html"') && guideFooter.includes('href="/terms.html"') && guideFooter.includes('ai-guide.html'));
  const css = read('styles/beagu-policy-footer-v1.css');
  check('P1 policy footer css exists and is light-only', css.includes('.beagu-policy-links') && css.includes('.beagu-policy-footer') && !/prefers-color-scheme|data-beagu-theme=\["']dark/.test(css));
}

// ── 4) [P1] is_test 요청 X-Beagu-Test: 1 헤더 ────────────────────────────────
{
  for (const f of ['index.html', 'school-qa.html']) {
    const html = read(f);
    check('P1 ' + f + ' define qaTestHeaderState + fallback in callQa', html.includes('let qaTestHeaderState = "";') &&
      html.includes('if (payload && payload.is_test === true && qaTestHeaderState !== "unsupported")') &&
      html.includes('headers: Object.assign({}, headers, { "X-Beagu-Test": "1" }),') &&
      html.includes('qaTestHeaderState = "unsupported";'));
    check('P1 ' + f + ' sendQaFeedback adds X-Beagu-Test when is_test', html.includes('if (body.is_test === true) headers["X-Beagu-Test"] = "1";'));
  }
  const widget = read('js/beagu-bolly-widget-v1.js');
  check('P1 widget qa_feedback adds X-Beagu-Test when is_test', widget.includes("if (body.is_test === true) fbHeaders['X-Beagu-Test'] = '1';") && widget.includes('headers: fbHeaders,'));
  check('P1 widget ask uses qaAskFetch with header + CORS fallback', widget.includes('const res = await qaAskFetch(headers, payload);') &&
    widget.includes("return await fetch(QA_API, init(Object.assign({}, headers, { 'X-Beagu-Test': '1' })));") &&
    widget.includes("qaTestHeaderState = 'unsupported';") && widget.includes('function qaAskFetch(headers, payload) {'));

  const tick = () => new Promise((r) => setTimeout(r, 0));

  // 4a) vm: index.html sendQaFeedback — is_test → X-Beagu-Test: 1 헤더, 일반 요청은 헤더 없음
  {
    const html = read('index.html');
    const start = html.indexOf('function sendQaFeedback(payload) {');
    const end = html.indexOf('\n}\n', start) + 3;
    check('P1 index.html sendQaFeedback slice found', start > 0 && end > start);
    const fn = html.slice(start, end);
    const ctx = vm.createContext({
      __isTest: true, __calls: [],
      qaFeedbackSource: () => 'index', feedbackDeviceId: () => 'dev0', qaFeedbackIsTest: () => ctx.__isTest,
      WEB_FEEDBACK_API: 'https://example.test/functions/v1/beagu-web-feedback-v1',
      fetch: (url, opts) => { ctx.__calls.push({ url: String(url), headers: opts.headers, body: JSON.parse(opts.body) }); return Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true }) }); },
      JSON, Object, Promise,
    });
    vm.runInContext('var sendQaFeedback = ' + fn + ';', ctx);
    ctx.sendQaFeedback({ event_type: 'vote', vote: 'up' });
    await tick();
    check('P1 vm: is_test feedback carries X-Beagu-Test: 1 header and body is_test true',
      ctx.__calls.length === 1 && ctx.__calls[0].headers['X-Beagu-Test'] === '1' && ctx.__calls[0].body.is_test === true);
    ctx.__isTest = false;
    ctx.sendQaFeedback({ event_type: 'vote', vote: 'down' });
    await tick();
    check('P1 vm: ordinary feedback keeps no X-Beagu-Test header', ctx.__calls.length === 2 && !('X-Beagu-Test' in ctx.__calls[1].headers) && ctx.__calls[1].body.is_test === false);
  }

  // 4b) vm: widget qaAskFetch — CORS 차단(TypeError)이면 헤더 없이 재시도, 이후엔 헤더를 붙이지 않는다
  {
    const src = widget.slice(widget.indexOf("let qaTestHeaderState = '';"), widget.indexOf('function qaSessionToken()'));
    check('P1 widget qaAskFetch slice found', src.includes('async function qaAskFetch(headers, payload) {') && src.includes('qaTestHeaderState'));
    async function run({ isTest, firstThrows }) {
      const calls = [];
      const ctx = vm.createContext({
        QA_API: 'https://example.test/functions/v1/beagu-school-qa-v1', JSON, Object, Error, TypeError,
        fetch: async (url, init) => {
          calls.push(init.headers);
          if (firstThrows && calls.length === 1) throw new TypeError('Failed to fetch');
          return { ok: true, status: 200 };
        },
      });
      vm.runInContext(src, ctx);
      const payload = isTest ? { action: 'ask', is_test: true, source_kind: 'owner' } : { action: 'ask' };
      const res = await ctx.qaAskFetch({ 'Content-Type': 'application/json', apikey: 'k' }, payload);
      return { calls, res };
    }
    const fallback = await run({ isTest: true, firstThrows: true });
    check('P1 vm: CORS-blocked test ask retries without the header and still resolves',
      fallback.calls.length === 2 && fallback.calls[0]['X-Beagu-Test'] === '1' && !('X-Beagu-Test' in fallback.calls[1]) && fallback.res.ok === true);
    const plain = await run({ isTest: false, firstThrows: false });
    check('P1 vm: non-test ask never sends X-Beagu-Test', plain.calls.length === 1 && !('X-Beagu-Test' in plain.calls[0]));
    const allowed = await run({ isTest: true, firstThrows: false });
    check('P1 vm: test ask sends X-Beagu-Test: 1 when the Edge CORS allows it',
      allowed.calls.length === 1 && allowed.calls[0]['X-Beagu-Test'] === '1' && allowed.calls[0].apikey === 'k');
  }
}

// ── 5) [P2] 정적 내비게이션 · 라벨 · 스토어 링크 일관성 ─────────────────────
{
  check('P2 44 pages carry the shared static primary nav (41 + privacy·terms + participate)', navPages.length === 44 && navPages.includes('privacy.html') && navPages.includes('terms.html') && navPages.includes('participate.html'));
  for (const f of htmlFiles) {
    const html = read(f);
    check('P2 ' + f + ' has no inverted nav anchors', !/<a\b[^>]*href="school-qa\.html"[^>]*>[^<]*기본대화/.test(html) && !/<a\b[^>]*href="index\.html"[^>]*>[^<]*둘러보기/.test(html));
    if (f === 'recent-schools.html') check('P2 recent-schools noscript 둘러보기 link points to home.html', html.includes('<a href="home.html">학교·지역 둘러보기</a>'));
  }
  for (const f of navPages) {
    const html = read(f);
    const inner = (html.match(navRe) || ['', ''])[1];
    check('P2 ' + f + ' nav: 기본대화→index.html, 둘러보기→home.html, 스토어 link, games label 플레이',
      /<a href="index\.html">💬 기본대화<\/a>/.test(inner) &&
      /<a href="home\.html"(?: aria-current="page")?>🧭 둘러보기<\/a>/.test(inner) &&
      inner.includes('<a href="store.html">스토어</a>') &&
      /<a href="games\.html"[^>]*>플레이<\/a>/.test(inner) &&
      !/<a href="games\.html"[^>]*>게임<\/a>/.test(inner));
  }
  const homeNav = (read('home.html').match(navRe) || ['', ''])[1];
  check('P2 home.html keeps aria-current="page" on the fixed 둘러보기 link', homeNav.includes('<a href="home.html" aria-current="page">🧭 둘러보기</a>'));
  // index/school-qa Bolly side menu stays on the current structure
  for (const f of ['index.html', 'school-qa.html']) {
    const side = (read(f).match(/<nav class="bolly-side"[\s\S]*?<\/nav>/) || [''])[0];
    check('P2 ' + f + ' bolly side menu already uses 기본대화→index.html, 둘러보기→home.html, 스토어',
      side.includes('href="index.html" data-menu-route="chat"') && side.includes('href="home.html" data-menu-route="home"') && side.includes('href="store.html" data-menu-route="store"'));
  }
  const comm = read('js/beagu-communication-court-v11406.js');
  check('P2 comm nav lookup finds chat/home by label as well as href (new static hrefs + cached old HTML)',
    comm.includes("links.find(function(a){return a.getAttribute('href')==='school-qa.html';})||links.find(function(a){return a.getAttribute('href')==='index.html'&&/기본대화/.test(a.textContent);})") &&
    comm.includes("links.find(function(a){return a.getAttribute('href')==='home.html';})||links.find(function(a){return a.getAttribute('href')==='index.html'&&/둘러보기/.test(a.textContent);})"));
  check('P2 comm mobile drawer label for games is 플레이 (was 게임)', comm.includes("['games.html','플레이']") && !comm.includes("['games.html','게임']"));
  check('P2 comm desktop routes already use 플레이', comm.includes('["games.html", "플레이", "play"]'));
  // vm: with the new static nav the comm script still classifies chat/home correctly
  {
    const links = [
      { getAttribute: (k) => (k === 'href' ? 'index.html' : null), textContent: '💬 기본대화', classList: { toggle() {}, remove() {} }, setAttribute() {}, prepend() {} },
      { getAttribute: (k) => (k === 'href' ? 'home.html' : null), textContent: '🧭 둘러보기', classList: { toggle() {}, remove() {} }, setAttribute() {}, prepend() {} },
    ];
    const chat = links.find((a) => a.getAttribute('href') === 'school-qa.html') || links.find((a) => a.getAttribute('href') === 'index.html' && /기본대화/.test(a.textContent));
    const home = links.find((a) => a.getAttribute('href') === 'home.html') || links.find((a) => a.getAttribute('href') === 'index.html' && /둘러보기/.test(a.textContent));
    check('P2 vm: label-based lookup picks 기본대화(index) and 둘러보기(home) without crossing', chat === links[0] && home === links[1]);
    const old = [
      { getAttribute: (k) => (k === 'href' ? 'school-qa.html' : null), textContent: '💬 기본대화' },
      { getAttribute: (k) => (k === 'href' ? 'index.html' : null), textContent: '🧭 둘러보기' },
    ];
    const chatOld = old.find((a) => a.getAttribute('href') === 'school-qa.html') || old.find((a) => a.getAttribute('href') === 'index.html' && /기본대화/.test(a.textContent));
    const homeOld = old.find((a) => a.getAttribute('href') === 'home.html') || old.find((a) => a.getAttribute('href') === 'index.html' && /둘러보기/.test(a.textContent));
    check('P2 vm: cached inverted static HTML is still classified correctly', chatOld === old[0] && homeOld === old[1]);
  }
}

console.log(`PASS v2.02.28f Gemini 42-page QA fixes contract (${passed} checks)`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
