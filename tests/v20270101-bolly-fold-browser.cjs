'use strict';
/*
 * v2.02.45b 로컬 후보(2027-01-01) — 석담님 승인 #69122 · #69147 「위젯 볼리 접기 토글」 Playwright 실측.
 *   · 390×844 터치: 펼침(22px − 버튼) → − 클릭 → 접힘(우측 끝 28×64 탭 · FAB/말풍선/패널 숨김 · localStorage '1')
 *     · 3.2초 기다려도 자동 말풍선 0건 · 새로고침 유지 · 다른 페이지 이동 유지
 *     · 접힌 채 announceGain({balls:1,exp:0}) → 쏙 튀어나와 바구니·+1 🏐 → 1.5초 뒤 다시 접힘(저장 유지)
 *     · ‹ 탭 클릭 → 즉시 펼침 + localStorage 해제 · peekForBall()/peekForBall(600) · peek 중 수동 펼침
 *   · 1440×900 로그인 Lv.2: HUD 있는 펼침 → − 클릭(대화창 열린 채) → 패널 닫힘·HUD 숨김·접힘 → 쏙 · 탭 → HUD 복귀 · 새로고침 유지
 *   · prefers-reduced-motion: reduce — 트랜지션 없이 상태 전환만 정상
 *   · console/page error 0 · 가로 넘침 0
 * usage: node tests/v20270101-bolly-fold-browser.cjs
 *   BEAGU_SHOTS=경로   스크린샷 저장 위치(기본 attachments/2027-01-01/bolly-fold)
 * 자체 모의 서버 + 모의 Supabase 로 외부 네트워크 없이 돈다.
 */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const SHOTS = process.env.BEAGU_SHOTS || path.resolve(root, '../../attachments/2027-01-01/bolly-fold');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon' };

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 700))); throw new Error(name); }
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
  const context = await browser.newContext({
    viewport: { width: opts.width, height: opts.height || 900 },
    hasTouch: !!opts.mobile, isMobile: !!opts.mobile,
    ...(opts.reducedMotion ? { reducedMotion: opts.reducedMotion } : {}),
  });
  await context.addInitScript(() => { try { localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true })); } catch (e) {} });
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
      if (body && body.action === 'history') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  return { context, page, errors };
}

// 접힘/펼침/쏙 상태를 한 번에 읽는다.
const snapshot = (page) => page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const rr = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left * 10) / 10, t: Math.round(r.top * 10) / 10, r: Math.round(r.right * 10) / 10, b: Math.round(r.bottom * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; };
  const cs = (el) => { if (!el) return null; const c = getComputedStyle(el); return { display: c.display, visibility: c.visibility, opacity: Number(c.opacity), pointerEvents: c.pointerEvents, transform: c.transform }; };
  const root = q('#beaguBwRoot'), fb = q('.beagu-bw-fabbox'), fab = q('#beaguBwFab'), fold = q('#beaguBwFoldBtn'), tab = q('#beaguBwEdgeTab');
  const panel = q('#beaguBwPanel'), bubble = q('#beaguBwBubble'), gain = q('#beaguBwGain'), catchEl = q('#beaguBwCatch'), hud = q('#beaguBwHud');
  let folded = null; try { folded = localStorage.getItem('beagu_bolly_folded_v1'); } catch (_) {}
  return {
    vw: window.innerWidth, vh: window.innerHeight,
    folded, isFolded: !!root && root.classList.contains('is-folded'), isPeeking: !!root && root.classList.contains('is-peeking'),
    panelHidden: !!panel && panel.hidden, bubbleHidden: !bubble || bubble.hidden, bubbleShown: !!bubble && bubble.classList.contains('is-show'), bubbleText: bubble ? bubble.textContent : '',
    gainHidden: !gain || gain.hidden, gainShown: !!gain && gain.classList.contains('is-show'), gainText: gain ? gain.textContent : '',
    catchHidden: !catchEl || catchEl.hidden, catchBalls: catchEl ? catchEl.querySelectorAll('.beagu-bw-catch-ball').length : 0,
    hudHiddenAttr: !hud || hud.hidden, hudCss: cs(hud),
    rootClass: root ? root.className : '',
    fabbox: cs(fb), fabboxRect: rr(fb), fabCss: cs(fab), fabRect: rr(fab), foldRect: rr(fold), foldCss: cs(fold),
    tabHidden: !tab || tab.hidden, tabCss: cs(tab), tabRect: rr(tab), tabText: tab ? tab.textContent : '',
    tabDot: tab && tab.querySelector('.beagu-bw-edge-dot') ? cs(tab.querySelector('.beagu-bw-edge-dot')) : null,
    tabDotRect: tab && tab.querySelector('.beagu-bw-edge-dot') ? rr(tab.querySelector('.beagu-bw-edge-dot')) : null,
    foldLabel: fold ? fold.getAttribute('aria-label') : '', foldTitle: fold ? fold.getAttribute('title') : '', foldTag: fold ? fold.tagName : '', foldText: fold ? fold.textContent : '',
    tabLabel: tab ? tab.getAttribute('aria-label') : '', tabTitle: tab ? tab.getAttribute('title') : '', tabTag: tab ? tab.tagName : '',
    gainCss: cs(gain), bubbleCss: cs(bubble), panelCss: cs(panel),
    docOverflow: document.documentElement.scrollWidth - window.innerWidth,
  };
});

const waitWidget = async (page) => {
  await page.waitForSelector('#beaguBwRoot #beaguBwFab', { state: 'attached', timeout: 15000 });
  await page.waitForTimeout(350);
};

(async () => {
  const server = makeServer(root);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    // ══ 1. 390×844 터치 — 펼침 → 접힘 → 유지 → 쏙 → 복귀 → 탭 펼침 ═══════════════════════
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 390, height: 844, mobile: true });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      await waitWidget(page);

      let s = await snapshot(page);
      ok('390 펼침(기본): is-folded 아님 · 패널 닫힘 · 저장 없음', !s.isFolded && s.panelHidden && s.folded === null && s.docOverflow <= 0, s);
      ok('390 접기 버튼: 22×22 원형 · button · − · aria-label/title 「볼리 접기」', s.foldTag === 'BUTTON' && s.foldText === '−' && s.foldLabel === '볼리 접기' && s.foldTitle === '볼리 접기' && Math.abs(s.foldRect.w - 22) <= 0.6 && Math.abs(s.foldRect.h - 22) <= 0.6 && s.foldCss.display !== 'none' && s.foldCss.visibility === 'visible', s.foldRect);
      ok('390 접기 버튼은 FAB 우상단(FAB 중심보다 오른쪽 위) · 화면 안', s.foldRect.l + s.foldRect.w / 2 > s.fabRect.l + s.fabRect.w / 2 && s.foldRect.t + s.foldRect.h / 2 < s.fabRect.t + s.fabRect.h / 2 && s.foldRect.r <= s.vw + 0.5 && s.foldRect.t >= 0 && s.foldCss.pointerEvents === 'auto', { fold: s.foldRect, fab: s.fabRect });
      ok('390 펼침: 접힘 탭 숨김 · FAB 보임 · 말풍선 자동 안내 아직', s.tabHidden && s.fabbox.visibility === 'visible' && !s.bubbleShown);
      await shot(page, '01-expanded-with-fold-btn-390.png');
      ok('390 스크린샷 01', fs.existsSync(path.join(SHOTS, '01-expanded-with-fold-btn-390.png')));

      // − 클릭 → 접힘
      await page.click('#beaguBwFoldBtn');
      await page.waitForTimeout(500);
      s = await snapshot(page);
      ok('390 − 클릭: 저장 beagu_bolly_folded_v1=1 · is-folded · is-peeking 아님', s.folded === '1' && s.isFolded && !s.isPeeking, s);
      ok('390 − 클릭이 FAB 열기로 버블링되지 않음(패널 닫힘 유지)', s.panelHidden === true);
      ok('390 접힘: FAB 숨김(우측 밖 translateX·visibility hidden·pointer-events none)', s.fabbox.visibility === 'hidden' && s.fabbox.pointerEvents === 'none' && s.fabbox.opacity === 0 && s.fabboxRect.l >= s.vw && s.fabCss.visibility === 'hidden', { fabbox: s.fabbox, rect: s.fabboxRect, vw: s.vw });
      ok('390 접힘: 우측 끝 28×64 탭 · button · ‹ + 볼리 색 점 · aria-label 「볼리 펼치기」', s.tabTag === 'BUTTON' && !s.tabHidden && s.tabCss.display !== 'none' && s.tabCss.visibility === 'visible' && Math.abs(s.tabRect.w - 28) <= 0.6 && Math.abs(s.tabRect.h - 64) <= 0.6 && Math.abs(s.tabRect.r - s.vw) <= 0.6 && s.tabText.includes('‹') && s.tabLabel === '볼리 펼치기' && s.tabTitle === '볼리 펼치기' && s.tabDot && s.tabDotRect.w >= 9, { tab: s.tabRect, vw: s.vw, dot: s.tabDotRect, text: s.tabText });
      ok('390 접힘: 가로 넘침 0', s.docOverflow <= 0, s.docOverflow);

      // 접힌 채 3.2초 — 자동 말풍선·안내 0건
      await page.waitForTimeout(3200);
      s = await snapshot(page);
      ok('390 접힘 3.2초: 자동 말풍선 0건 · 여전히 접힘 · 저장 유지', s.bubbleHidden && !s.bubbleShown && s.isFolded && !s.isPeeking && s.folded === '1' && s.panelHidden, { bubbleHidden: s.bubbleHidden, bubbleShown: s.bubbleShown, text: s.bubbleText });
      await shot(page, '02-collapsed-edge-tab-390.png');
      ok('390 스크린샷 02', fs.existsSync(path.join(SHOTS, '02-collapsed-edge-tab-390.png')));

      // 새로고침 유지
      await page.reload({ waitUntil: 'load', timeout: 60000 });
      await waitWidget(page);
      s = await snapshot(page);
      ok('390 새로고침: 접힘 유지 · 저장 1 · 탭 보임 · FAB 숨김 · 자동 말풍선 없음', s.isFolded && !s.isPeeking && s.folded === '1' && !s.tabHidden && s.fabbox.visibility === 'hidden' && s.panelHidden && !s.bubbleShown && s.docOverflow <= 0, s);

      // 다른 페이지 이동 유지
      await page.goto(origin + '/member-card.html', { waitUntil: 'load', timeout: 60000 });
      await waitWidget(page);
      s = await snapshot(page);
      ok('390 페이지 이동: 접힘 유지 · 탭만 보임', s.isFolded && s.folded === '1' && !s.tabHidden && s.fabbox.visibility === 'hidden' && s.panelHidden && s.docOverflow <= 0, s);

      // 접힌 채 announceGain → 쏙 튀어나와 바구니·+1 🏐 → 1.5초 뒤 다시 접힘
      const announced = await page.evaluate(() => window.BeaguBollyWidget.announceGain({ balls: 1, exp: 0 }));
      ok('390 announceGain 반환 true', announced === true);
      await page.waitForTimeout(430);
      s = await snapshot(page);
      ok('390 쏙: is-folded + is-peeking · 저장은 1 그대로', s.isFolded && s.isPeeking && s.folded === '1', s);
      ok('390 쏙: 볼리가 우측에서 화면 안으로 나옴(fabbox visibility visible · opacity 1 · 화면 안)', s.fabbox.visibility === 'visible' && s.fabbox.opacity >= 0.9 && s.fabboxRect.l < s.vw && s.fabboxRect.r <= s.vw + 1 && s.fabCss.visibility === 'visible', { fabbox: s.fabbox, rect: s.fabboxRect, vw: s.vw });
      ok('390 쏙: +1 🏐 말풍선 표시(보임 · 문구 「+ 1 🏐」)', !s.gainHidden && s.gainShown && s.gainText.includes('+ 1 🏐') && s.gainCss.visibility === 'visible', { text: s.gainText, css: s.gainCss });
      ok('390 쏙: 바구니 연출 표시(catch hidden=false)', s.catchHidden === false, { catchHidden: s.catchHidden, balls: s.catchBalls });
      ok('390 쏙: 자동 말풍선은 여전히 조용히 · 채팅 패널은 닫힘 유지', !s.bubbleShown && s.bubbleHidden && s.panelHidden, { bubbleShown: s.bubbleShown, panelHidden: s.panelHidden });
      await shot(page, '03-peek-catch-ball-390.png');
      ok('390 스크린샷 03', fs.existsSync(path.join(SHOTS, '03-peek-catch-ball-390.png')));

      await page.waitForTimeout(600);
      s = await snapshot(page);
      ok('390 쏙 1.0초: 아직 나와 있음(is-peeking)', s.isPeeking && s.isFolded, s);
      await page.waitForTimeout(800);
      s = await snapshot(page);
      ok('390 쏙 1.8초: 다시 접힘 복귀(is-peeking 해제 · is-folded·저장 1 유지 · 탭 보임)', !s.isPeeking && s.isFolded && s.folded === '1' && !s.tabHidden, s);
      await page.waitForTimeout(400);
      s = await snapshot(page);
      ok('390 다시 접힘: FAB 숨김 · +1 말풍선 숨김(CSS)', s.fabbox.visibility === 'hidden' && s.fabboxRect.l >= s.vw && s.gainCss.visibility === 'hidden' && s.panelHidden, { fabbox: s.fabbox, rect: s.fabboxRect, gain: s.gainCss, vw: s.vw });

      // ‹ 탭 클릭 → 즉시 펼침 + localStorage 해제
      await page.click('#beaguBwEdgeTab');
      await page.waitForTimeout(500);
      s = await snapshot(page);
      ok('390 탭 클릭: 펼침 · 저장 해제(null) · is-folded/is-peeking 해제 · 탭 숨김', !s.isFolded && !s.isPeeking && s.folded === null && s.tabHidden, s);
      ok('390 탭 클릭: FAB 화면 안(visible·opacity 1) · 접기 버튼 다시 보임 · 패널은 닫힘 유지', s.fabbox.visibility === 'visible' && s.fabbox.opacity >= 0.9 && s.fabboxRect.r <= s.vw + 1 && s.foldCss.visibility === 'visible' && s.panelHidden && s.docOverflow <= 0, { fabbox: s.fabbox, rect: s.fabboxRect, fold: s.foldCss });

      // peekForBall() 기본 1500ms
      await page.click('#beaguBwFoldBtn');
      await page.waitForTimeout(450);
      s = await snapshot(page);
      ok('390 다시 접힘(저장 1)', s.isFolded && s.folded === '1' && !s.isPeeking, s);
      const peeked = await page.evaluate(() => window.BeaguBollyWidget.peekForBall());
      ok('390 peekForBall() true', peeked === true);
      await page.waitForTimeout(950);
      s = await snapshot(page);
      ok('390 peekForBall 기본: 0.95초 시점 아직 is-peeking', s.isPeeking && s.isFolded, s);
      await page.waitForTimeout(800);
      s = await snapshot(page);
      ok('390 peekForBall 기본: 1.75초 시점 다시 접힘 · 저장 1 유지', !s.isPeeking && s.isFolded && s.folded === '1', s);

      // peekForBall(600) 사용자 지정 ms
      const peeked600 = await page.evaluate(() => window.BeaguBollyWidget.peekForBall(600));
      ok('390 peekForBall(600) true', peeked600 === true);
      await page.waitForTimeout(300);
      s = await snapshot(page);
      ok('390 peekForBall(600): 0.3초 시점 is-peeking', s.isPeeking, s);
      await page.waitForTimeout(600);
      s = await snapshot(page);
      ok('390 peekForBall(600): 0.9초 시점 다시 접힘', !s.isPeeking && s.isFolded && s.folded === '1', s);

      // peek 중 사용자가 수동으로 FAB 클릭 → 펼쳐져 대화창이 열리고 접힘 해제
      await page.evaluate(() => window.BeaguBollyWidget.announceGain({ balls: 1, exp: 0 }));
      await page.waitForTimeout(450);
      await page.click('#beaguBwFab');
      await page.waitForTimeout(450);
      s = await snapshot(page);
      ok('390 쏙 중 FAB 클릭: 수동 펼침 — 대화창 열림 · is-folded 해제 · 저장 null', !s.isFolded && !s.isPeeking && s.folded === null && s.panelHidden === false && s.tabHidden, s);
      await page.click('#beaguBwClose');
      await page.waitForTimeout(300);
      s = await snapshot(page);
      ok('390 대화창 닫기: 펼침 유지 · 저장 null · 패널 닫힘', !s.isFolded && s.folded === null && s.panelHidden && s.docOverflow <= 0, s);

      ok('390 console/page error 0', errors.length === 0, errors.slice(0, 5));
      await context.close();
    }

    // ══ 2. 1440×900 로그인 Lv.2 — HUD 있는 펼침 → 접힘(패널 닫힘·HUD 숨김) → 쏙 → 탭 → HUD 복귀 ═══
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 1440, height: 900, login: true });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForSelector('#beaguBwHud:not([hidden])', { timeout: 15000 });
      await waitWidget(page);
      let s = await snapshot(page);
      ok('1440 펼침: HUD 보임 · 접기 버튼 22×22 · FAB 우상단 · 화면 안', !s.hudHiddenAttr && s.hudCss.display !== 'none' && Math.abs(s.foldRect.w - 22) <= 0.6 && Math.abs(s.foldRect.h - 22) <= 0.6 && s.foldRect.l + s.foldRect.w / 2 > s.fabRect.l + s.fabRect.w / 2 && s.foldRect.t + s.foldRect.h / 2 < s.fabRect.t + s.fabRect.h / 2 && s.foldRect.r <= s.vw, { fold: s.foldRect, fab: s.fabRect, hud: s.hudCss });

      // 대화창 연 뒤 − 클릭 → 패널 먼저 닫고 접힘
      await page.click('#beaguBwFab');
      await page.waitForTimeout(450);
      s = await snapshot(page);
      ok('1440 FAB 클릭: 대화창 열림', s.panelHidden === false);
      await page.click('#beaguBwFoldBtn');
      await page.waitForTimeout(500);
      s = await snapshot(page);
      ok('1440 대화창 연 채 −: 패널 닫힘 · 접힘 · 저장 1 · HUD display none · FAB 숨김', s.panelHidden === true && s.isFolded && s.folded === '1' && s.hudCss.display === 'none' && s.fabbox.visibility === 'hidden' && s.fabboxRect.l >= s.vw, { panelHidden: s.panelHidden, folded: s.isFolded, hud: s.hudCss, fabbox: s.fabbox, rect: s.fabboxRect, vw: s.vw });
      ok('1440 접힘: 28×64 탭 우측 끝 · 가로 넘침 0', !s.tabHidden && Math.abs(s.tabRect.w - 28) <= 0.6 && Math.abs(s.tabRect.h - 64) <= 0.6 && Math.abs(s.tabRect.r - s.vw) <= 0.6 && s.docOverflow <= 0, { tab: s.tabRect, vw: s.vw });

      await page.evaluate(() => window.BeaguBollyWidget.announceGain({ balls: 1, exp: 0 }));
      await page.waitForTimeout(430);
      s = await snapshot(page);
      ok('1440 쏙: is-peeking · 볼리 화면 안 · +1 🏐 · HUD 는 숨김 유지 · 패널 닫힘', s.isPeeking && s.fabbox.visibility === 'visible' && s.fabboxRect.l < s.vw && s.fabboxRect.r <= s.vw + 1 && s.gainShown && s.gainText.includes('+ 1 🏐') && s.hudCss.display === 'none' && s.panelHidden, { fabbox: s.fabbox, rect: s.fabboxRect, gain: s.gainText, hud: s.hudCss });
      await page.waitForTimeout(1750);
      s = await snapshot(page);
      ok('1440 쏙 2.2초: 다시 접힘 · 저장 1', !s.isPeeking && s.isFolded && s.folded === '1' && s.hudCss.display === 'none', s);

      // 새로고침 유지(로그인 HUD 있어도 접힘 유지 · HUD 숨김)
      await page.reload({ waitUntil: 'load', timeout: 60000 });
      await waitWidget(page);
      s = await snapshot(page);
      ok('1440 새로고침: 접힘 유지 · HUD 숨김 · 탭 보임', s.isFolded && s.folded === '1' && s.hudCss.display === 'none' && !s.tabHidden && s.fabbox.visibility === 'hidden', { hud: s.hudCss, tabHidden: s.tabHidden });

      // 탭 → 펼침 + HUD 복귀
      await page.click('#beaguBwEdgeTab');
      await page.waitForTimeout(500);
      s = await snapshot(page);
      ok('1440 탭 클릭: 펼침 · 저장 null · HUD 다시 보임(display flex) · FAB 화면 안 · 패널 닫힘', !s.isFolded && s.folded === null && s.tabHidden && s.hudHiddenAttr === false && s.hudCss.display !== 'none' && s.fabbox.visibility === 'visible' && s.fabboxRect.r <= s.vw + 1 && s.panelHidden && s.docOverflow <= 0, { hud: s.hudCss, fabbox: s.fabbox, rect: s.fabboxRect, vw: s.vw });

      ok('1440 console/page error 0', errors.length === 0, errors.slice(0, 5));
      await context.close();
    }

    // ══ 3. prefers-reduced-motion: reduce — 트랜지션 없이 상태 전환 정상 ═══════════════════
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, reducedMotion: 'reduce' });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      await waitWidget(page);
      await page.click('#beaguBwFoldBtn');
      await page.waitForTimeout(150);
      let s = await snapshot(page);
      ok('reduce: 접힘 즉시(FAB 숨김·탭 보임·저장 1)', s.isFolded && s.folded === '1' && !s.tabHidden && s.fabbox.visibility === 'hidden', s);
      await page.evaluate(() => window.BeaguBollyWidget.announceGain({ balls: 1, exp: 0 }));
      await page.waitForTimeout(150);
      s = await snapshot(page);
      ok('reduce: 쏙 즉시 보임(is-peeking · +1 🏐 · 바구니 모션은 생략되어도 무방)', s.isPeeking && s.fabbox.visibility === 'visible' && s.gainShown && s.gainText.includes('+ 1 🏐'), { fabbox: s.fabbox, gain: s.gainText });
      await page.waitForTimeout(1600);
      s = await snapshot(page);
      ok('reduce: 1.75초 뒤 다시 접힘 · 저장 1 · 가로 넘침 0', !s.isPeeking && s.isFolded && s.folded === '1' && s.fabbox.visibility === 'hidden' && s.docOverflow <= 0, s);
      await page.click('#beaguBwEdgeTab');
      await page.waitForTimeout(150);
      s = await snapshot(page);
      ok('reduce: 탭 클릭 즉시 펼침 · 저장 null', !s.isFolded && s.folded === null && s.tabHidden && s.fabbox.visibility === 'visible', s);
      ok('reduce: console/page error 0', errors.length === 0, errors.slice(0, 5));
      await context.close();
    }

    console.log('PASS: v2.02.45b bolly fold browser (' + total + ' checks)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error('FAILED', e && e.stack || e); process.exit(1); });
