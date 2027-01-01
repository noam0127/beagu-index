'use strict';
/*
 * v2.02.45 로컬 후보(2027-01-01) — 위젯 볼리 HUD 클릭 설명(#68455) + 메뉴 바로가기 칩(#68493) Playwright 실측.
 *   · 1440×900 로그인 Lv.2: EXP 클릭 · 배구공 클릭(마우스·키보드 Enter/Space) → 대화창 열림 · 설명 문장 · 링크 칩(href) · 44px 터치 영역 · 대화 로그 유지
 *   · 1440×900 비로그인·Lv.0: 로그인/회원증 안내 · Lv.0 게이트 안내 · 잡담/인사엔 칩 없음
 *   · 390×844 터치: HUD 숨김 정책 유지 · explainHud() 로 연 대화창 레이아웃(겹침·가로 넘침 0)
 *   · 지시 2 회귀: 기존 안내 답(pushBot)에 칩 1~2개 · 서버 answer_links/실패 링크는 중복으로 붙지 않음 · 잡담·오류엔 없음
 *   · 이전 대화(history)가 설명 말풍선을 지우지 않음
 * usage: node tests/v20270101-widgethud-browser.cjs
 *   BEAGU_SHOTS=경로   스크린샷 저장 위치(기본 attachments/2027-01-01/widgethud)
 *   BEAGU_BASE_ROOT=경로  기능 이전(base c3e44999 워크트리) 화면만 골라 「before」 스크린샷을 찍는다
 * 자체 모의 서버 + 모의 Supabase 로 외부 네트워크 없이 돈다.
 */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const BASE_ROOT = process.env.BEAGU_BASE_ROOT ? path.resolve(process.env.BEAGU_BASE_ROOT) : '';
const SHOTS = process.env.BEAGU_SHOTS || path.resolve(root, '../../attachments/2027-01-01/widgethud');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon' };

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 600))); throw new Error(name); }
  total += 1;
};
const shot = async (page, name) => { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); };

const FAKE_SUPABASE = `
window.supabase = { createClient: function () {
  return {
    auth: { getSession: async function () { return { data: { session: null } }; }, onAuthStateChange: function(){ return { data:{ subscription:{ unsubscribe(){} } } }; } },
    from: function () { return { select: function(){ return this; }, eq: function(){ return this; }, limit: function(){ return this; }, order: function(){ return this; }, then: function(r){ return Promise.resolve({data:[],error:null}).then(r); } }; },
    functions: { invoke: async function(){ return { data: {}, error: null }; } },
    rpc: async function(){ return { data: null, error: null }; }
  };
} };`;

function makeServer(serveRoot) {
  return http.createServer((req, res) => {
    try {
      const u = new URL(req.url, 'http://x');
      let p = decodeURIComponent(u.pathname);
      if (p === '/') p = '/index.html';
      const f = path.join(serveRoot, p);
      if (!f.startsWith(serveRoot) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
      res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(f).pipe(res);
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });
}

async function openPage(browser, origin, opts) {
  const context = await browser.newContext({ viewport: { width: opts.width, height: opts.height || 900 }, hasTouch: !!opts.mobile, isMobile: !!opts.mobile });
  await context.addInitScript(() => { try { localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true })); localStorage.setItem('beagu-bolly-quiet-v1', '1'); } catch (e) {} });
  if (opts.login) await context.addInitScript(() => { try { localStorage.setItem('beagu-level-session-v1', 'a'.repeat(64)); } catch (e) {} });
  await context.addInitScript({ content: FAKE_SUPABASE });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 300)); });
  page.setDefaultTimeout(20000);
  const summary = opts.summary || { ok: true, level: 2, exp: 200, exp_points: 240, balls: 100, total_points: 130, member_number: '6HH5R7NEKQ' };
  await page.route('**/*', (route) => {
    const request = route.request(), u = new URL(request.url());
    if (u.origin === origin) return route.continue();
    if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.hostname.endsWith('.supabase.co')) {
      let body = null; try { body = JSON.parse(request.postData() || '{}'); } catch (e) {}
      if (body && body.action === 'points_summary') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(summary) });
      if (body && body.action === 'history') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(opts.history || { ok: true }) });
      if (body && body.action === 'ask') {
        const q = String(body.question || '');
        const a = opts.ask || (() => ({ status: 'answered', message: '답변이에요.' }));
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Object.assign({ ok: true }, a(q))) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  return { context, page, errors };
}

const chatState = (page) => page.evaluate(() => {
  const msgs = [...document.querySelectorAll('.beagu-bw-body > .beagu-bw-row-bot, .beagu-bw-body > .beagu-bw-row-user')].map((row) => {
    const bubble = row.querySelector('.beagu-bw-msg');
    const links = [...row.querySelectorAll('.beagu-bw-link')].map((a) => ({ label: a.textContent.trim(), href: a.getAttribute('href'), prop: a.href, target: a.getAttribute('target') }));
    const rr = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    return {
      role: row.classList.contains('beagu-bw-row-user') ? 'user' : 'bot',
      text: (row.querySelector('.beagu-bw-bot-text') || bubble || {}).textContent || '',
      links, bubble: rr(bubble), linkRects: [...row.querySelectorAll('.beagu-bw-link')].map(rr),
    };
  });
  const panel = document.getElementById('beaguBwPanel');
  const body = document.getElementById('beaguBwBody');
  return {
    panelHidden: panel.hidden,
    msgs,
    panel: (() => { const r = panel.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })(),
    body: { sw: body.scrollWidth, cw: body.clientWidth },
    docOverflow: document.documentElement.scrollWidth - window.innerWidth,
    vw: window.innerWidth, vh: window.innerHeight,
  };
});

(async () => {
  const serveRoot = BASE_ROOT || root;
  const server = makeServer(serveRoot);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    if (BASE_ROOT) {
      // ── before(기능 이전 base) 화면만 기록 ─────────────────────────────────────────
      const { context, page } = await openPage(browser, origin, { width: 1440, height: 900, login: true });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForSelector('#beaguBwHud:not([hidden])', { timeout: 15000 });
      await page.waitForTimeout(700);
      await shot(page, 'before-desktop-hud.png');
      ok('before: HUD EXP 는 <span> 이다', await page.evaluate(() => document.getElementById('beaguBwHudExpText').tagName === 'SPAN'));
      await page.click('#beaguBwHudExpText');
      await page.waitForTimeout(400);
      ok('before: EXP 를 눌러도 대화창이 열리지 않는다', await page.evaluate(() => document.getElementById('beaguBwPanel').hidden === true));
      await shot(page, 'before-desktop-click-exp.png');
      await context.close();
      console.log('PASS: before screenshots only (' + total + ' checks)');
      return;
    }

    // ══ 1. 1440×900 · 로그인 Lv.2 — 지시 1 (마우스·키보드) · 링크 칩 ═══════════════════
    {
      const { context, page, errors } = await openPage(browser, origin, {
        width: 1440, height: 900, login: true,
        history: { ok: true, member: true, thread_id: '11111111-1111-1111-1111-111111111111', items: [{ role: 'user', text: '예전 질문이에요' }, { role: 'bot', text: '예전 답변이에요', links: [], chips: [] }] },
        ask: (q) => {
          if (q.includes('ANSWER_LINKS_TEST')) return { status: 'answered', message: '스토어와 레벨 안내예요. 스토어에서 배구공을 씁니다.', answer_links: [{ label: '서버 링크', href: 'store.html' }], follow_ups: [] };
          if (q.includes('AUTO_MENU_TEST')) return { status: 'answered', message: '레벨과 경험치는 여기서 확인해요. 설문 참여도 함께 안내해요.', answer_links: [], follow_ups: [] };
          if (q.includes('FAIL_TEST')) return { status: 'provider_unavailable', message: '', answer_links: [], follow_ups: [] };
          return { status: 'answered', message: '답변이에요.' };
        },
      });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForSelector('#beaguBwHud:not([hidden])', { timeout: 15000 });
      await page.waitForTimeout(700);
      const hud0 = await page.evaluate(() => ({
        expTag: document.getElementById('beaguBwHudExpText').tagName,
        ballsTag: document.getElementById('beaguBwHudBalls').tagName,
        expAria: document.getElementById('beaguBwHudExpText').getAttribute('aria-label'),
        ballsAria: document.getElementById('beaguBwHudBalls').getAttribute('aria-label'),
        expText: document.getElementById('beaguBwHudExpText').textContent.trim(),
        ballsText: document.getElementById('beaguBwHudBalls').textContent.replace(/\s+/g, ' ').trim(),
        hudDisplay: getComputedStyle(document.getElementById('beaguBwHud')).display,
        cursor: getComputedStyle(document.getElementById('beaguBwHudExpText')).cursor,
        cursorBalls: getComputedStyle(document.getElementById('beaguBwHudBalls')).cursor,
      }));
      ok('HUD EXP·배구공은 <button> · 현재 값이 aria-label 에 들어감', hud0.expTag === 'BUTTON' && hud0.ballsTag === 'BUTTON' && hud0.expAria.includes('경험치 EXP 20%') && hud0.ballsAria.includes('보유 배구공 130개'), hud0);
      ok('HUD EXP 20% · 🏐 130 · cursor:pointer', hud0.expText === 'EXP 20%' && hud0.ballsText === '🏐 130' && hud0.cursor === 'pointer' && hud0.cursorBalls === 'pointer' && hud0.hudDisplay !== 'none', hud0);
      // 44px 터치 영역: 버튼 중심에서 위아래 18px 지점도 같은 버튼이 잡힌다(::after 히트 영역)
      const hit = await page.evaluate(() => {
        const hitAt = (el, dy) => { const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2 + dy; const t = document.elementFromPoint(x, y); return !!(t && (t === el || el.contains(t))); };
        return { expUp: hitAt(document.getElementById('beaguBwHudExpText'), -18), expDown: hitAt(document.getElementById('beaguBwHudExpText'), 18), ballsUp: hitAt(document.getElementById('beaguBwHudBalls'), -18), ballsDown: hitAt(document.getElementById('beaguBwHudBalls'), 18) };
      });
      ok('HUD 버튼 터치 영역 44px(중심 ±18px 이 같은 버튼)', hit.expUp && hit.expDown && hit.ballsUp && hit.ballsDown, hit);
      await shot(page, 'after-desktop-store-hud.png');

      // EXP 클릭 → 대화창 열림 + 설명 + levels.html 칩
      await page.click('#beaguBwHudExpText');
      await page.waitForTimeout(700);
      let st = await chatState(page);
      ok('EXP 클릭: 대화창이 열린다', st.panelHidden === false);
      const expBot = st.msgs.filter((m) => m.role === 'bot').slice(-1)[0];
      ok('EXP 클릭: 무엇인지·어디에 쓰이는지 설명(레벨 기준 100/200/400 EXP · 설문 6스테이지 · 적립코드 · 동료 초대 · 게임/체류는 EXP 없음)', expBot.text.includes('경험치(EXP)는 레벨을 정하는 기준') && expBot.text.includes('Lv.1 100 EXP · Lv.2 200 EXP · Lv.3 400 EXP') && expBot.text.includes('설문 6스테이지') && expBot.text.includes('적립코드') && expBot.text.includes('동료 초대') && expBot.text.includes('경험치 없이 배구공만 늘어요'), expBot.text.slice(0, 200));
      ok('EXP 클릭: 내 현재 EXP 와 다음 레벨까지 남은 EXP(240 → Lv.3까지 160 EXP)', expBot.text.includes('지금은 Lv.2 · 경험치 240 EXP예요. Lv.3까지 160 EXP 남았어요.'), expBot.text.slice(-120));
      ok('EXP 클릭: 링크 칩 1개 — 레벨·경험치 안내 → levels.html (target=_blank 유지)', expBot.links.length === 1 && expBot.links[0].href === 'levels.html' && expBot.links[0].prop.endsWith('/levels.html') && expBot.links[0].target === '_blank', expBot.links);
      ok('EXP 클릭: 링크 칩은 말풍선 안에 들어온다', expBot.linkRects[0].l >= expBot.bubble.l - 1 && expBot.linkRects[0].r <= expBot.bubble.r + 1 && expBot.linkRects[0].b <= expBot.bubble.b + 1, { link: expBot.linkRects[0], bubble: expBot.bubble });
      // 이전 대화(history)가 설명 말풍선을 지우지 않는다
      await page.waitForTimeout(500);
      st = await chatState(page);
      ok('이전 대화(history)를 불러와도 방금 설명이 남아 있다', st.msgs.some((m) => m.role === 'bot' && m.text.includes('경험치(EXP)는 레벨을 정하는 기준')) && st.msgs.some((m) => m.role === 'bot' && m.text.includes('예전 답변이에요')), st.msgs.map((m) => m.text.slice(0, 20)));
      await shot(page, 'after-desktop-exp.png');

      // 배구공 클릭(마우스)
      const before = st.msgs.length;
      await page.click('#beaguBwHudBalls');
      await page.waitForTimeout(500);
      st = await chatState(page);
      const ballsBot = st.msgs.filter((m) => m.role === 'bot').slice(-1)[0];
      ok('배구공 클릭: 대화 로그에 새 설명이 붙는다(이전 설명 유지)', st.msgs.length > before && st.msgs.some((m) => m.text.includes('경험치(EXP)는 레벨을 정하는 기준')), { before, after: st.msgs.length });
      ok('배구공 클릭: 스토어 재화 · 쓰는 곳(스킨·회원증 디자인·질문권·비교 칸·피드카드) · 써도 EXP·레벨 줄지 않음 · 모으는 곳 · 내 보유 수', ballsBot.text.includes('배구지수 스토어에서 쓰는 재화') && ballsBot.text.includes('볼리 캐릭터 스킨(60·90·120·150개)') && ballsBot.text.includes('볼리 질문권(30개 · 오늘 볼리 질문 +5회)') && ballsBot.text.includes('비교 칸 확장권(80개') && ballsBot.text.includes('스토어에서 배구공을 써도 경험치(EXP)와 레벨은 줄지 않아요') && ballsBot.text.includes('🎒 인벤토리') && ballsBot.text.includes('지금 보유 배구공은 130개예요'), ballsBot.text.slice(0, 200));
      ok('배구공 클릭: 링크 칩 1개 — 스토어 → store.html (중복 없음)', ballsBot.links.length === 1 && ballsBot.links[0].href === 'store.html', ballsBot.links);
      await shot(page, 'after-desktop-balls.png');

      // 키보드 접근: 포커스를 주고 Enter / Space
      await page.focus('#beaguBwHudBalls');
      ok('키보드: 배구공 버튼에 포커스가 간다', await page.evaluate(() => document.activeElement && document.activeElement.id === 'beaguBwHudBalls'));
      const n1 = (await chatState(page)).msgs.length;
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
      ok('키보드 Enter 로 배구공 설명이 다시 나온다', (await chatState(page)).msgs.length > n1);
      await page.focus('#beaguBwHudExpText');
      const n2 = (await chatState(page)).msgs.length;
      await page.keyboard.press('Space');
      await page.waitForTimeout(400);
      st = await chatState(page);
      ok('키보드 Space 로 경험치 설명이 나온다', st.msgs.length > n2 && st.msgs.filter((m) => m.role === 'bot').slice(-1)[0].text.includes('경험치(EXP)는 레벨을 정하는 기준'));
      ok('대화 본문 가로 넘침 0 · 문서 가로 넘침 0', st.body.sw <= st.body.cw + 1 && st.docOverflow <= 0, { body: st.body, doc: st.docOverflow });

      // 지시 2 회귀 — 기존 결정적 안내(pushBot)에 칩 1~2개, 서버 answer_links 는 중복 없음
      const counts = await page.evaluate(() => ({
        menu: {
          store: BeaguBollyWidget.menuLinksForText('스토어에서 배구공을 씁니다'),
          levels: BeaguBollyWidget.menuLinksForText('경험치와 레벨을 올리는 방법'),
          survey: BeaguBollyWidget.menuLinksForText('설문 참여는 어디서 하나요'),
          greet: BeaguBollyWidget.menuLinksForText('안녕하세요, 선생님! 금요일이에요.'),
          chat: BeaguBollyWidget.menuLinksForText('오늘 날씨가 좋아요'),
          err: BeaguBollyWidget.menuLinksForText('답을 받지 못했어요. 잠시 후 다시 물어보세요.'),
          err2: BeaguBollyWidget.menuLinksForText('연결이 잠시 끊겼어요. 잠시 후 다시 시도해 주세요.'),
          three: BeaguBollyWidget.menuLinksForText('스토어 레벨 설문 지역찾기 명예의 전당 챌린지'),
        },
      }));
      ok('menuLinksForText: 스토어→store.html · 경험치/레벨→levels.html · 설문→participate.html', counts.menu.store.length === 1 && counts.menu.store[0].href === 'store.html' && counts.menu.levels[0].href === 'levels.html' && counts.menu.survey[0].href === 'participate.html', counts.menu);
      ok('menuLinksForText: 인사·잡담·오류에는 칩 없음', counts.menu.greet.length === 0 && counts.menu.chat.length === 0 && counts.menu.err.length === 0 && counts.menu.err2.length === 0, counts.menu);
      ok('menuLinksForText: 여러 메뉴가 나와도 최대 2개', counts.menu.three.length === 2, counts.menu.three);

      // quick chip 「회원번호 재발급」 → openLostFlow(pushBot) 답에 칩이 1~2개 붙는다
      await page.click('.beagu-bw-chip[data-quick="lost"]');
      await page.waitForTimeout(400);
      st = await chatState(page);
      const lostBot = st.msgs.filter((m) => m.role === 'bot').slice(-1)[0];
      ok('기존 안내 답(pushBot · 회원번호 재발급): 메뉴 칩이 1~2개 붙는다', lostBot.links.length >= 1 && lostBot.links.length <= 2 && lostBot.links.every((l) => l.href.endsWith('.html')), lostBot.links);
      const greetBot = st.msgs.find((m) => m.role === 'bot');
      ok('첫 인사 말풍선에는 메뉴 칩이 없다', greetBot && greetBot.links.length === 0, greetBot && greetBot.links);

      // QA 답: answer_links 가 있으면 그 링크만(중복으로 붙지 않음)
      await page.fill('#beaguBwAsk', 'ANSWER_LINKS_TEST');
      await page.press('#beaguBwAsk', 'Enter');
      await page.waitForTimeout(1200);
      st = await chatState(page);
      const qa1 = st.msgs.filter((m) => m.role === 'bot').slice(-1)[0];
      ok('AI 답에 서버 answer_links 가 있으면 그것만 보인다(중복 없음 · 본문에 스토어·레벨 단어가 있어도)', qa1.links.length === 1 && qa1.links[0].href === 'store.html' && qa1.links[0].label.includes('서버 링크'), qa1.links);
      // QA 답: 링크가 없으면 본문이 설명하는 메뉴 칩 자동
      await page.fill('#beaguBwAsk', 'AUTO_MENU_TEST');
      await page.press('#beaguBwAsk', 'Enter');
      await page.waitForTimeout(1200);
      st = await chatState(page);
      const qa2 = st.msgs.filter((m) => m.role === 'bot').slice(-1)[0];
      ok('AI 답에 링크가 없으면 본문이 설명하는 메뉴 칩 2개(레벨·설문)를 붙인다', qa2.links.length === 2 && qa2.links[0].href === 'levels.html' && qa2.links[1].href === 'participate.html', qa2.links);
      // QA 실패: 대안 링크 3개 그대로(중복 없음)
      await page.fill('#beaguBwAsk', 'FAIL_TEST');
      await page.press('#beaguBwAsk', 'Enter');
      await page.waitForTimeout(1200);
      st = await chatState(page);
      const qa3 = st.msgs.filter((m) => m.role === 'bot').slice(-1)[0];
      ok('AI 답 실패: 대안 링크 3개 그대로(메뉴 칩을 덧붙이지 않음)', qa3.links.length === 3 && qa3.links.map((l) => l.href).join(',') === '/search.html,/statistics.html,/home.html', qa3.links);
      ok('1440: console error·pageerror 0', errors.length === 0, errors);
      await context.close();
    }

    // ══ 2. 1440×900 · 비로그인 — HUD 없음 · explainHud() 는 로그인/회원증 안내 ═════════════
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 1440, height: 900, login: false, ask: () => ({ status: 'answered', message: '안녕하세요! 오늘도 힘내세요.' }) });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(1200);
      ok('비로그인: HUD 는 hidden', await page.evaluate(() => document.getElementById('beaguBwHud').hidden === true));
      await page.evaluate(() => BeaguBollyWidget.explainHud('exp'));
      await page.waitForTimeout(500);
      let st = await chatState(page);
      ok('비로그인 explainHud(exp): 대화창이 열리고 로그인·회원증 안내를 곁들인다', st.panelHidden === false && st.msgs.filter((m) => m.role === 'bot').slice(-1)[0].text.includes('회원번호로 로그인하면 내 경험치와 다음 레벨까지 남은 EXP를 보여 드려요. 회원증에서 회원번호를 만들거나 로그인해 주세요.'), st.msgs.slice(-1)[0].text.slice(0, 120));
      ok('비로그인 explainHud(exp): 링크 칩 levels.html', st.msgs.filter((m) => m.role === 'bot').slice(-1)[0].links.length === 1 && st.msgs.filter((m) => m.role === 'bot').slice(-1)[0].links[0].href === 'levels.html');
      await page.evaluate(() => BeaguBollyWidget.explainHud('balls'));
      await page.waitForTimeout(400);
      st = await chatState(page);
      const ballMsg = st.msgs.filter((m) => m.role === 'bot').slice(-1)[0];
      ok('비로그인 explainHud(balls): 로그인·회원증 안내 + 스토어 링크 칩', ballMsg.text.includes('회원번호로 로그인하면 모은 배구공을 스토어에서 쓸 수 있어요. 회원증에서 회원번호를 만들거나 로그인해 주세요.') && ballMsg.links.length === 1 && ballMsg.links[0].href === 'store.html', ballMsg.links);
      // 잡담 답에는 칩 없음
      await page.fill('#beaguBwAsk', '오늘 기분 어때');
      await page.press('#beaguBwAsk', 'Enter');
      await page.waitForTimeout(1200);
      st = await chatState(page);
      const talk = st.msgs.filter((m) => m.role === 'bot').slice(-1)[0];
      ok('잡담 답에는 메뉴 칩이 붙지 않는다', talk.text.includes('안녕하세요! 오늘도 힘내세요.') && talk.links.length === 0, talk.links);
      ok('비로그인: console error·pageerror 0', errors.length === 0, errors);
      await context.close();
    }

    // ══ 3. 1440×900 · Lv.0 회원 — Lv.1 조건 안내 + 링크 ═══════════════════════════════════
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 1440, height: 900, login: true, summary: { ok: true, level: 0, exp: 0, exp_points: 0, balls: 0, total_points: 0, member_number: 'LV0MEMBER' } });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForSelector('#beaguBwHud:not([hidden])', { timeout: 15000 });
      await page.waitForTimeout(500);
      ok('Lv.0: HUD Lv.0 · EXP 0% · 0', await page.evaluate(() => document.getElementById('beaguBwHudLevel').textContent === 'Lv.0' && document.getElementById('beaguBwHudExpText').textContent.trim() === 'EXP 0%'));
      await page.click('#beaguBwHudExpText');
      await page.waitForTimeout(500);
      const st = await chatState(page);
      const m0 = st.msgs.filter((m) => m.role === 'bot').slice(-1)[0];
      ok('Lv.0: 설문 1스테이지/적립코드로 Lv.1이 열린다는 안내', m0.text.includes('지금은 Lv.0 · 경험치 0 EXP예요. Lv.1이 되려면 설문 1스테이지(13문항)를 마치거나 적립코드를 등록해야 해요'), m0.text.slice(-140));
      ok('Lv.0: 링크 칩 levels.html 1개', m0.links.length === 1 && m0.links[0].href === 'levels.html');
      ok('Lv.0: console error·pageerror 0', errors.length === 0, errors);
      await context.close();
    }

    // ══ 4. 390×844 터치 — HUD 숨김 정책 유지 · 설명 대화창 레이아웃 ═══════════════════════
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, login: true });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(1500);
      ok('390: HUD 는 기존 정책대로 모바일에서 숨김(display:none)', await page.evaluate(() => getComputedStyle(document.getElementById('beaguBwHud')).display === 'none'));
      await page.evaluate(() => BeaguBollyWidget.explainHud('exp'));
      await page.waitForTimeout(600);
      let st = await chatState(page);
      ok('390: explainHud(exp) 로 대화창이 열리고 설명·링크 칩(levels.html) 표시', st.panelHidden === false && st.msgs.filter((m) => m.role === 'bot').slice(-1)[0].text.includes('경험치(EXP)는 레벨을 정하는 기준') && st.msgs.filter((m) => m.role === 'bot').slice(-1)[0].links[0].href === 'levels.html');
      let expMsg = st.msgs.filter((m) => m.role === 'bot').slice(-1)[0];
      ok('390: 패널이 화면 안(10,166~380,766) · 가로 넘침 0', st.panel.l >= 0 && st.panel.r <= st.vw && st.panel.t >= 0 && st.panel.b <= st.vh && st.docOverflow <= 0 && st.body.sw <= st.body.cw + 1, { panel: st.panel, vw: st.vw, vh: st.vh, doc: st.docOverflow, body: st.body });
      ok('390: 링크 칩(레벨 안내)이 말풍선 밖으로 넘치지 않는다', expMsg.linkRects[0].l >= expMsg.bubble.l - 1 && expMsg.linkRects[0].r <= expMsg.bubble.r + 1 && expMsg.linkRects[0].h >= 38, { link: expMsg.linkRects[0], bubble: expMsg.bubble });
      await shot(page, 'after-mobile-exp.png');
      await page.evaluate(() => BeaguBollyWidget.explainHud('balls'));
      await page.waitForTimeout(500);
      st = await chatState(page);
      const ballsMsg = st.msgs.filter((m) => m.role === 'bot').slice(-1)[0];
      ok('390: 배구공 설명·스토어 링크 칩 · 넘침 0', ballsMsg.text.includes('지금 보유 배구공은 130개예요') && ballsMsg.links[0].href === 'store.html' && st.docOverflow <= 0 && st.body.sw <= st.body.cw + 1 && ballsMsg.linkRects[0].r <= ballsMsg.bubble.r + 1, { link: ballsMsg.linkRects[0], bubble: ballsMsg.bubble });
      await shot(page, 'after-mobile-balls.png');
      ok('390: console error·pageerror 0', errors.length === 0, errors);
      await context.close();
    }

    console.log('PASS: v2.02.45 widgethud browser (' + total + ' checks)');
  } finally { await browser.close(); server.close(); }
})();
