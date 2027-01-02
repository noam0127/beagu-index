'use strict';
/*
 * v2.02.44 로컬 후보(2027-01-01) — 석담님 실안드로이드(390px) UI 지시 3건 Playwright 실측.
 *   A. 체류 배구공: 모바일 터치로 움직이는 공을 잡는다(pointerdown) · 아래 페이지로 click 이 새지 않는다 · z-index 1900 · 남은 공 안내
 *   B. 볼리 말풍선이 회원증 버튼(z 881) 등 페이지 콘텐츠 뒤로 가리지 않는다(위젯 z 2000)
 *   C. 첫 방문 둘러보기: 「☰ 메뉴」를 실제로 눌러 서랍을 열고 메뉴 항목을 스포트라이트+화살표로 짚는다 · 중지 안내 · 390px 한 줄 버튼 · 첫 접속에만
 * 자체 모의 서버 + 모의 Supabase 로 외부 네트워크 없이 돈다.
 * usage: node tests/v20270101-tourfix-browser.cjs   (BEAGU_SHOTS=/경로 를 주면 전·후 스크린샷 저장)
 */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const SHOTS = process.env.BEAGU_SHOTS || '';
const shot = async (page, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); };

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 500))); throw new Error(name); }
  total += 1;
};

const FAKE_SUPABASE = `
window.supabase = { createClient: function () {
  return {
    auth: { getSession: async function () { return { data: { session: null } }; }, onAuthStateChange: function(){ return { data:{ subscription:{ unsubscribe(){} } } }; } },
    from: function () { return { select: function(){ return this; }, eq: function(){ return this; }, limit: function(){ return this; }, order: function(){ return this; }, then: function(r){ return Promise.resolve({data:[],error:null}).then(r); } }; },
    functions: { invoke: async function(){ return { data: {}, error: null }; } },
    rpc: async function(){ return { data: null, error: null }; }
  };
} };`;

const server = http.createServer((req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    let p = decodeURIComponent(u.pathname);
    if (p === '/') p = '/index.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});

async function openPage(browser, origin, opts) {
  const context = await browser.newContext({
    viewport: { width: opts.width, height: opts.height || 844 },
    hasTouch: !!opts.mobile, isMobile: !!opts.mobile,
    reducedMotion: opts.reducedMotion ? 'reduce' : 'no-preference'
  });
  await context.addInitScript(() => {
    try {
      if (window.__tourSeenFlag) localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true }));
      localStorage.setItem('beagu-bolly-quiet-v1', '1');
    } catch (e) {}
  });
  if (opts.tourSeen) await context.addInitScript(() => { try { localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true })); } catch (e) {} });
  if (opts.login) await context.addInitScript(() => { try { localStorage.setItem('beagu-level-session-v1', 'a'.repeat(64)); localStorage.setItem('beagu-member-login-session-v2', 'a'.repeat(64)); } catch (e) {} });
  await context.addInitScript({ content: FAKE_SUPABASE });
  const page = await context.newPage();
  const errors = [];
  const awards = [];
  page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 300)); });
  page.setDefaultTimeout(20000);
  await page.route('**/*', (route) => {
    const request = route.request(), u = new URL(request.url());
    if (u.origin === origin) return route.continue();
    if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.hostname.endsWith('.supabase.co')) {
      let body = null; try { body = JSON.parse(request.postData() || '{}'); } catch (e) {}
      if (body && body.action === 'session') {
        return route.fulfill({json:{status:'ok',user_level:opts.login?(opts.level??2):0,auth_kind:opts.login?'personal':'public',
          history_allowed:false,history_kind:'locked',remaining:5}});
      }
      if (body && body.action === 'verify' && opts.login) {
        const level = opts.level ?? 2;
        return route.fulfill({json:{ok:true,level,provisional:false,authKind:'personal',accountLevel:level,expLevel:level,memberId:'11111111-1111-4111-8111-111111111111'}});
      }
      if (body && body.action === 'stay_ball_award') {
        awards.push(body); const n = awards.length;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, awarded: true, outcome: 'awarded', delta: 1, balls: 1, exp: 0, daily_used: 2 + n, daily_limit: 12, total_points: 100 + n, level: 2 }) });
      }
      if (body && body.action === 'points_summary') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, level: 2, exp: 200, exp_points: 200, balls: 100, total_points: 100, member_number: '6HH5R7NEKQ' }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  return { context, page, errors, awards };
}

const rectOf = (page, sel, inside) => page.evaluate(({ sel, inside }) => {
  const root = inside ? document.querySelector(inside) : document;
  const els = [...root.querySelectorAll(sel)].filter((el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; });
  if (!els.length) return null;
  const r = els[0].getBoundingClientRect();
  return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
}, { sel, inside });

const tourState = (page) => page.evaluate(() => {
  const layer = document.querySelector('.beagu-tour-layer');
  const card = layer && layer.querySelector('.beagu-tour-card');
  const spot = layer && layer.querySelector('.beagu-tour-spot');
  const arrow = layer && layer.querySelector('.beagu-tour-arrow');
  const rr = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const dlg = document.getElementById('beaguPocketDrawer');
  const toggle = document.getElementById('beagu-pocket-toggle');
  return {
    layer: !!layer, open: !!(layer && layer.open), tag: layer ? layer.tagName : null,
    card: rr(card), spotHidden: spot ? spot.hidden : true, spot: rr(spot), arrowHidden: arrow ? arrow.hidden : true, arrow: rr(arrow), arrowT: arrow ? arrow.style.transform : '',
    title: card ? card.querySelector('.beagu-tour-title').textContent : '', stop: card ? card.querySelector('.beagu-tour-stop').textContent : '',
    lead: card && !card.querySelector('.beagu-tour-lead').hidden ? card.querySelector('.beagu-tour-lead').textContent : '',
    stepLabel: card ? card.querySelector('.beagu-tour-step').textContent : '',
    footBtns: card ? [...card.querySelectorAll('.beagu-tour-foot button')].filter((b) => !b.hidden).map((b) => { const x = b.getBoundingClientRect(); return { text: b.textContent, l: x.left, r: x.right, t: x.top, h: x.height, w: x.width, sw: b.scrollWidth, cw: b.clientWidth }; }) : [],
    dots: card ? rr(card.querySelector('.beagu-tour-dots')) : null,
    drawerOpen: !!(dlg && dlg.open), expanded: toggle ? toggle.getAttribute('aria-expanded') : null,
    stored: (() => { try { return localStorage.getItem('beagu_first_visit_tour_v1'); } catch (e) { return null; } })(),
    overflow: document.documentElement.scrollWidth - window.innerWidth
  };
});

async function waitFor(page, fn, arg, timeout) {
  const t0 = Date.now();
  for (;;) {
    if (await page.evaluate(fn, arg)) return true;
    if (Date.now() - t0 > (timeout || 6000)) return false;
    await page.waitForTimeout(60);
  }
}
const near = (a, b, eps) => Math.abs(a - b) <= (eps === undefined ? 8 : eps);

async function assertSpotOn(page, expectedSel, label) {
  // 대상 요소(보이는 첫 번째)의 rect 와 스포트라이트 상자(대상 + 5px 여백)가 맞는지 — 전환(0.24s)이 끝날 때까지 기다린다.
  let last = null;
  const t0 = Date.now();
  for (;;) {
    const st = await tourState(page);
    const t = await rectOf(page, expectedSel);
    last = { st, t };
    if (t && !st.spotHidden && st.spot && near(st.spot.l, t.l - 5, 6) && near(st.spot.t, t.t - 5, 6) && near(st.spot.w, t.w + 10, 10)) break;
    if (Date.now() - t0 > 3000) break;
    await page.waitForTimeout(80);
  }
  const st = last.st, t = last.t;
  ok(label + ' 대상 요소 있음', !!t, last);
  ok(label + ' 스포트라이트가 실제 대상(' + expectedSel + ')을 감쌈', !st.spotHidden && st.spot && near(st.spot.l, t.l - 5, 8) && near(st.spot.t, t.t - 5, 8) && near(st.spot.w, t.w + 10, 12) && near(st.spot.h, t.h + 10, 12), { spot: st.spot, target: t });
  ok(label + ' 화살표가 보이고 화면 안', !st.arrowHidden && st.arrow && st.arrow.w > 0 && st.arrow.l >= -1 && st.arrow.t >= -1 && st.arrow.r <= (await page.evaluate(() => window.innerWidth)) + 1 && st.arrow.b <= (await page.evaluate(() => window.innerHeight)) + 1, st.arrow);
  return { st, t };
}

function assertFooterRow(st, label) {
  const btns = st.footBtns;
  ok(label + ' 하단 버튼이 한 줄(모두 같은 top)', btns.length >= 2 && btns.every((b) => Math.abs(b.t - btns[0].t) <= 1), btns);
  ok(label + ' 버튼이 줄어들거나 글자가 꺾이지 않음(높이 44 · scrollWidth ≤ clientWidth · 폭 ≥ 44)', btns.every((b) => Math.round(b.h) === 44 && b.sw <= b.cw + 1 && b.w >= 44), btns);
  ok(label + ' 버튼·점 줄이 카드 안에 들어옴', btns.every((b) => b.l >= st.card.l - 1 && b.r <= st.card.r + 1) && st.dots && st.dots.l >= st.card.l - 1 && st.dots.r <= st.card.r + 1, { btns, dots: st.dots, card: st.card });
  ok(label + ' 카드가 화면 안', st.card.l >= 0 && st.card.r <= 390.5 && st.card.t >= 0 && st.card.b <= 845, st.card);
}

module.exports = { openPage, server };
if (require.main === module) (async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    // ══ C. 모바일 첫 방문 둘러보기 (390×844) ═════════════════════════════════════
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 390, height: 844, mobile: true });
      await page.goto(origin + '/home.html', { waitUntil: 'load', timeout: 60000 });
      ok('C1 둘러보기 레이어가 top layer <dialog> 로 열림', await waitFor(page, () => { const l = document.querySelector('.beagu-tour-layer'); return !!(l && l.open && l.tagName === 'DIALOG'); }));
      let st = await tourState(page);
      ok('C1 첫 단계는 「☰ 메뉴」 버튼을 먼저 짚는다(리드 문구)', st.lead.includes('☰ 메뉴') && !st.drawerOpen, st);
      const tgl = await rectOf(page, '#beagu-pocket-toggle');
      ok('C1 스포트라이트가 실제 메뉴 버튼(#beagu-pocket-toggle)을 감쌈', st.spot && tgl && near(st.spot.l, tgl.l - 5, 8) && near(st.spot.t, tgl.t - 5, 8) && near(st.spot.w, tgl.w + 10, 12), { spot: st.spot, tgl });
      ok('C1 화살표가 메뉴 버튼을 가리킨다(아래에서 위로: rotate(-90deg))', !st.arrowHidden && st.arrowT === 'rotate(-90deg)' && st.arrow.t >= tgl.b - 2, { arrow: st.arrow, arrowT: st.arrowT, tgl });
      ok('C1 중지 안내(모바일): 안내창 바깥을 누르면 안내가 끝나요', st.stop.includes('안내창 바깥을 누르면 안내가 끝나요'), st.stop);
      await shot(page, 'after-tour-mobile-menu-button.png');
      // 실제로 메뉴(서랍)가 열린다
      ok('C1 안내가 「☰ 메뉴」를 실제로 눌러 서랍(#beaguPocketDrawer)을 연다', await waitFor(page, () => { const d = document.getElementById('beaguPocketDrawer'); return !!(d && d.open); }, null, 6000));
      ok('C1 열린 서랍이 토글 aria-expanded=true', (await tourState(page)).expanded === 'true');
      ok('C1 서랍이 열린 뒤 리드 문구가 사라진다', await waitFor(page, () => document.querySelector('.beagu-tour-lead').hidden, null, 3000));
      const steps = ['home','region','compare','chat','ask','stats','report','guide','more'];
      for (let i = 0; i < steps.length; i++) {
        const label = steps[i];
        const sel = '#beaguPocketDrawer [data-school-route="' + label + '"]';
        const { st: s } = await assertSpotOn(page, sel, 'C1 모바일 ' + (i + 1) + '단계(' + label + ')');
        ok('C1 모바일 ' + (i + 1) + '단계 제목 바뀜', s.title.length > 3 && !s.title.includes('☰ 메뉴'), s.title);
        ok('C1 모바일 ' + (i + 1) + '단계 중지 안내 유지', s.stop.includes('안내창 바깥을 누르면 안내가 끝나요'));
        ok('C1 모바일 ' + (i + 1) + '단계 서랍 열린 채 유지', s.drawerOpen);
        assertFooterRow(s, 'C1 모바일 ' + (i + 1) + '단계');
        if (i === 0) await shot(page, 'after-tour-mobile-step1.png');
        if (i === 2) await shot(page, 'after-tour-mobile-step3.png');
        if (i === steps.length - 1) {
          ok('C1 마지막 단계 버튼 글자 「마치기」', s.footBtns.some((b) => b.text === '마치기'), s.footBtns);
          await shot(page, 'after-tour-mobile-step7.png');
        }
        await page.click('.beagu-tour-next');
        if (i < steps.length - 1) await page.waitForTimeout(120);
      }
      await page.waitForTimeout(350);
      st = await tourState(page);
      ok('C1 마치면 레이어가 닫히고 연 서랍도 닫힌다', !st.layer && !st.drawerOpen && st.expanded === 'false', st);
      ok('C1 마치면 localStorage 에 done 기록', /"done":true/.test(st.stored || '') && /"reason":"done"/.test(st.stored || ''), st.stored);
      ok('C1 가로 넘침 0', st.overflow <= 0, st.overflow);
      ok('C1 console error·pageerror 0', errors.length === 0, errors);
      await context.close();
    }
    // ══ C2. 화면 탭(바깥)으로 중지 ═════════════════════════════════════════════━
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 390, height: 844, mobile: true });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      ok('C2 서랍 열림', await waitFor(page, () => { const d = document.getElementById('beaguPocketDrawer'); return !!(d && d.open); }, null, 6000));
      await page.waitForTimeout(500);
      await page.touchscreen.tap(370, 520);
      await page.waitForTimeout(350);
      const st = await tourState(page);
      ok('C2 화면을 탭하면 즉시 닫히고 서랍도 닫힌다(backdrop)', !st.layer && !st.drawerOpen && /"reason":"backdrop"/.test(st.stored || ''), st);
      ok('C2 pageerror 0', errors.length === 0, errors);
      await context.close();
    }
    // ══ C3. Esc 로 중지 ════════════════════════════════════════════════════════
    {
      const { context, page } = await openPage(browser, origin, { width: 390, height: 844, mobile: true });
      await page.goto(origin + '/region-finder.html', { waitUntil: 'load', timeout: 60000 });
      ok('C3 서랍 열림', await waitFor(page, () => { const d = document.getElementById('beaguPocketDrawer'); return !!(d && d.open); }, null, 6000));
      await page.waitForTimeout(400);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      const st = await tourState(page);
      ok('C3 Esc 로 즉시 닫히고 서랍도 닫힌다(escape)', !st.layer && !st.drawerOpen && /"reason":"escape"/.test(st.stored || ''), st);
      await context.close();
    }
    // ══ C4. 이미 본 브라우저엔 자동으로 안 뜸 + 「다시 보기」 수동 진입 유지 ════
    {
      const { context, page } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, tourSeen: true });
      await page.goto(origin + '/guide.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(1500);
      let st = await tourState(page);
      ok('C4 이미 본 브라우저: 자동으로 뜨지 않음', !st.layer, st);
      await page.evaluate(() => document.querySelector('[data-beagu-tour-open]').scrollIntoView({ block: 'center' }));
      await page.click('[data-beagu-tour-open]');
      ok('C4 「메뉴 안내 다시 보기」 수동 진입 — 레이어와 서랍이 열린다', await waitFor(page, () => { const l = document.querySelector('.beagu-tour-layer'); const d = document.getElementById('beaguPocketDrawer'); return !!(l && l.open && d && d.open); }, null, 5000));
      await page.waitForTimeout(500);
      await page.click('.beagu-tour-skip');
      await page.waitForTimeout(300);
      st = await tourState(page);
      ok('C4 건너뛰기 → 레이어·서랍 닫힘(skip)', !st.layer && !st.drawerOpen && /"reason":"skip"/.test(st.stored || ''), st);
      await context.close();
    }
    // ══ C5. 데스크탑(1440×900): 사이드바의 실제 메뉴 항목(브랜드 제외)을 짚는다 ═══
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 1440, height: 900 });
      await page.goto(origin + '/home.html', { waitUntil: 'load', timeout: 60000 });
      ok('C5 데스크탑 둘러보기 열림', await waitFor(page, () => { const l = document.querySelector('.beagu-tour-layer'); return !!(l && l.open); }));
      await page.waitForTimeout(350);
      let st = await tourState(page);
      ok('C5 데스크탑 중지 안내: Esc를 누르거나 안내창 바깥을 클릭하면 끝나요', st.stop.includes('Esc를 누르거나 안내창 바깥을 클릭하면 끝나요'), st.stop);
      const steps = ['home','region','compare','chat','ask','stats','report','guide','more'];
      for (let i = 0; i < steps.length; i++) {
        const sel = '#beagu-primary-nav [data-school-route="' + steps[i] + '"]';
        const { st: s, t } = await assertSpotOn(page, sel, 'C5 데스크탑 ' + (i + 1) + '단계');
        ok('C5 실제 메뉴 항목을 강조',t && t.l >= 0 && t.w > 100 && s.stepLabel.includes(await page.locator(sel+' .bsm-label').innerText()),t);
        ok('C5 데스크탑 카드는 대상 오른쪽에 있고 화살표가 왼쪽을 가리킨다(rotate(180deg))', s.card.l >= t.r - 2 && s.arrowT === 'rotate(180deg)', { card: s.card, target: t, arrowT: s.arrowT });
        ok('C5 데스크탑 가로 넘침 0', s.overflow <= 0);
        if (i === 0) await shot(page, 'after-tour-desktop-step1.png');
        await page.click('.beagu-tour-next');
        if (i < steps.length - 1) await page.waitForTimeout(120);
      }
      await page.waitForTimeout(300);
      st = await tourState(page);
      ok('C5 데스크탑 마치면 닫히고 done 기록', !st.layer && /"reason":"done"/.test(st.stored || ''), st);
      ok('C5 console error·pageerror 0', errors.length === 0, errors);
      await context.close();
    }

    // ══ B. 볼리 말풍선이 페이지 버튼 뒤로 가리지 않는다 ═══════════════════════════
    const showBubble = (page, text) => page.evaluate((tx) => {
      const b = document.querySelector('#beaguBwBubble'); const t = document.getElementById('beaguBwBubbleText');
      if (!b || !t) return false;
      t.textContent = tx; b.hidden = false; b.classList.add('is-show');
      return true;
    }, text);
    const bubbleProbe = (page) => page.evaluate(() => {
      const b = document.querySelector('#beaguBwBubble'); const r = b.getBoundingClientRect();
      const pts = [[r.left + 40, r.top + 6], [r.left + r.width / 2, r.top + r.height / 2], [r.right - 30, r.bottom - 6]];
      const at = pts.map(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? { tag: e.tagName, cls: String(e.className).slice(0, 40), widget: !!(e.closest && e.closest('#beaguBwRoot')) } : null; });
      const rootZ = Number(getComputedStyle(document.getElementById('beaguBwRoot')).zIndex) || 0;
      const acts = [...document.querySelectorAll('.beagu-mc-primary-actions')].map((el) => ({ z: Number(getComputedStyle(el).zIndex) || 0, r: el.getBoundingClientRect().toJSON() }));
      return { rect: { l: r.left, t: r.top, r: r.right, b: r.bottom }, at, rootZ, acts };
    });
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, tourSeen: true, login: true });
      await page.goto(origin + '/member-card.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(2200);
      const target = await page.evaluate(() => { const el = document.querySelectorAll('.beagu-mc-primary-actions')[1]; const r = el.getBoundingClientRect(); return { pageY: r.top + scrollY }; });
      await page.evaluate((yy) => window.scrollTo(0, yy), Math.round(target.pageY - 700));
      await page.waitForTimeout(350);
      ok('B1 말풍선 표시', await showBubble(page, '지금 경험치는 200 EXP, 배구공은 150개예요 🏐'));
      await page.waitForTimeout(150);
      const p = await bubbleProbe(page);
      await shot(page, 'after-bubble-membercard-390.png');
      ok('B1 회원증 버튼(.beagu-mc-primary-actions, z 881)이 말풍선과 실제로 겹치는 위치', p.acts.length >= 2 && p.acts.some((a) => a.z === 881 && a.r.top < p.rect.b && a.r.bottom > p.rect.t && a.r.left < p.rect.r && a.r.right > p.rect.l), { rect: p.rect, acts: p.acts.map((a) => ({ z: a.z, top: Math.round(a.r.top), bottom: Math.round(a.r.bottom) })) });
      ok('B1 위젯 루트 z 2000 > 회원증 버튼 z 881', p.rootZ === 2000 && p.acts.some((a) => a.z === 881 && p.rootZ > a.z), p.rootZ);
      ok('B1 말풍선 위 세 지점 모두에 위젯 말풍선이 페이지 버튼보다 위에 있음', p.at.every((a) => a && a.widget), p.at);
      ok('B1 row 의 「오늘 한 일 중…」 말풍선도 같은 위젯 z 계층(같은 루트)', await page.evaluate(() => { const b = document.getElementById('beaguBwBubble'); const r = document.getElementById('beaguBwRoot'); return !!(b && r && r.contains(b)); }));
      ok('B1 console error·pageerror 0', errors.length === 0, errors);
      await context.close();
    }
    for (const file of ['store.html', 'home.html']) {
      const { context, page, errors } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, tourSeen: true, login: true });
      await page.goto(origin + '/' + file, { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(1400);
      ok('B ' + file + ' 말풍선 표시', await showBubble(page, '오늘 한 일 중에 잘한 것 하나만 꼽아 보세요.'));
      await page.waitForTimeout(120);
      const p = await bubbleProbe(page);
      ok('B ' + file + ' 말풍선이 어떤 페이지 요소에도 가리지 않음(위젯 z ' + p.rootZ + ')', p.rootZ === 2000 && p.at.every((a) => a && a.widget), p.at);
      ok('B ' + file + ' console error·pageerror 0', errors.length === 0, errors);
      await context.close();
    }

    // ══ A. 체류 배구공: 모바일 터치로 잡힌다 ═══════════════════════════════════
    {
      const { context, page, errors, awards } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, tourSeen: true, login: true });
      await page.goto(origin + '/region-finder.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(700);
      await page.evaluate(() => {
        window.__pgClicks = 0; window.__ballPress = 0;
        document.addEventListener('click', (e) => { if (!(e.target.closest && e.target.closest('.beagu-db-ball'))) window.__pgClicks += 1; }, true);
        document.addEventListener('pointerdown', (e) => { if (e.target.closest && e.target.closest('.beagu-db-ball')) window.__ballPress += 1; }, true);
        window.__beaguDwellBall.spawn({});
      });
      const cdp = await context.newCDPSession(page);
      await page.waitForTimeout(1500);
      const geom = await page.evaluate(() => { const b = document.querySelector('.beagu-db-ball'); const r = b.getBoundingClientRect(); return { w: b.offsetWidth, h: b.offsetHeight, z: getComputedStyle(b).zIndex, pe: getComputedStyle(b).pointerEvents }; });
      ok('A1 배구공 버튼 44×44 · z-index 1900(페이지 881~1100 위 · 위젯 2000 아래) · pointer-events auto', geom.w === 44 && geom.h === 44 && geom.z === '1900' && geom.pe === 'auto', geom);
      let caught = false, leaked = null, caughtInfo = null;
      for (let attempt = 0; attempt < 12 && !caught; attempt++) {
        const pos = await page.evaluate(() => { const b = document.querySelector('.beagu-db-ball'); if (!b) return null; const r = b.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; });
        if (!pos || pos.cy < 70 || pos.cy > 790 || pos.cx < 30 || pos.cx > 360) { await page.waitForTimeout(120); continue; }
        const before = await page.evaluate(() => ({ c: window.__pgClicks, p: window.__ballPress }));
        const holdMs = 60 + attempt * 30;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pos.cx, y: pos.cy, id: 1 }] });
        await page.waitForTimeout(holdMs);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(380);
        const res = await page.evaluate(() => ({ c: window.__pgClicks, p: window.__ballPress, active: window.__beaguDwellBall.state().active, toast: (document.querySelector('.beagu-db-toast') || {}).textContent || '', gain: (document.querySelector('#beaguBwGain') || {}).textContent || '', gainShow: (() => { const g = document.querySelector('#beaguBwGain'); return !!(g && g.classList.contains('is-show')); })(), catching: !!document.querySelector('.beagu-bw-fabbox.is-catching') }));
        if (!res.active) { caught = true; caughtInfo = res; leaked = res.c - before.c; ok('A1 잡힘 순간 pointerdown 이 공에 닿았다', res.p > before.p, { before, res }); }
        else if (res.c !== before.c) { leaked = -1; }
      }
      ok('A1 움직이는 배구공을 모바일 손가락 터치(누르고 60~200ms 뒤 뗌)로 잡는다', caught && caughtInfo, caughtInfo);
      ok('A1 잡힘: 손을 떼며 생긴 click 이 아래 페이지로 새지 않는다(click 0)', leaked === 0, leaked);
      ok('A1 잡힘: 점수 반영 stay_ball_award 1회', awards.length === 1 && /stay_ball_award/.test(JSON.stringify(awards[0])), awards.length);
      ok('A1 잡힘 피드백: 토스트 「배구공 획득!」 한 줄(#69323)', caughtInfo && caughtInfo.toast === '배구공 획득!', caughtInfo && caughtInfo.toast);
      ok('A1 잡힘 피드백: 🧺 바구니 연출(위젯 gain 말풍선 + catching)', caughtInfo && caughtInfo.gain.includes('+ 1') && caughtInfo.gainShow && caughtInfo.catching, caughtInfo);
      await shot(page, 'after-ball-mobile.png');
      ok('A1 console error·pageerror 0', errors.length === 0, errors);
      await context.close();
    }
    // A2. 볼 뒤에 깔려 있던 회원증 버튼(z 881) 위에서도 공이 위에 있다
    {
      const { context, page } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, tourSeen: true, login: true });
      await page.goto(origin + '/member-card.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(1800);
      const r = await page.evaluate(() => { const acts = [...document.querySelectorAll('.beagu-mc-primary-actions')]; const z = acts.map((a) => Number(getComputedStyle(a).zIndex) || 0); window.__beaguDwellBall.spawn({}); const b = document.querySelector('.beagu-db-ball'); return { acts: z, ball: Number(getComputedStyle(b).zIndex) || 0 }; });
      ok('A2 체류 배구공 z 1900 > 회원증 버튼 z 881 (공이 버튼 뒤에 깔려 눌리지 않던 문제)', r.ball === 1900 && r.acts.some((z) => z === 881) && r.ball > 881, r);
      await context.close();
    }
    // A3. prefers-reduced-motion: 카드 위에 고정된 공도 터치로 잡힌다
    {
      const { context, page, awards, errors } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, tourSeen: true, login: true, reducedMotion: true });
      await page.goto(origin + '/region-finder.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(700);
      await page.evaluate(() => window.__beaguDwellBall.spawn({}));
      await page.waitForTimeout(200);
      const info = await page.evaluate(() => { const b = document.querySelector('.beagu-db-ball'); const r = b.getBoundingClientRect(); return { still: b.classList.contains('is-still'), cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; });
      ok('A3 감소 모션: 떨어지지 않고 카드 위 고정(.is-still)', info.still, info);
      await page.touchscreen.tap(info.cx, info.cy);
      await page.waitForTimeout(500);
      const res = await page.evaluate(() => ({ active: window.__beaguDwellBall.state().active, toast: (document.querySelector('.beagu-db-toast') || {}).textContent || '' }));
      ok('A3 고정된 공도 터치로 잡힘 + 토스트 「배구공 획득!」', !res.active && res.toast === '배구공 획득!', res);
      ok('A3 적립 1회 · error 0', awards.length === 1 && errors.length === 0, { awards: awards.length, errors });
      await context.close();
    }
    // A4. 데스크탑 마우스로도 잡힌다
    {
      const { context, page, awards, errors } = await openPage(browser, origin, { width: 1440, height: 900, tourSeen: true, login: true });
      await page.goto(origin + '/region-finder.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(700);
      await page.evaluate(() => window.__beaguDwellBall.spawn({}));
      await page.waitForTimeout(1500);
      let caught = false;
      for (let attempt = 0; attempt < 10 && !caught; attempt++) {
        const pos = await page.evaluate(() => { const b = document.querySelector('.beagu-db-ball'); if (!b) return null; const r = b.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; });
        if (!pos || pos.cy < 70 || pos.cy > 830) { await page.waitForTimeout(100); continue; }
        await page.mouse.move(pos.cx, pos.cy); await page.mouse.down(); await page.waitForTimeout(90); await page.mouse.up();
        await page.waitForTimeout(350);
        caught = !(await page.evaluate(() => window.__beaguDwellBall.state().active));
      }
      ok('A4 데스크탑 마우스 클릭으로도 잡힘(적립 1회)', caught && awards.length === 1 && errors.length === 0, { caught, awards: awards.length, errors });
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  console.log('PASS: v2.02.44 tourfix browser (' + total + ' checks)');
})().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
