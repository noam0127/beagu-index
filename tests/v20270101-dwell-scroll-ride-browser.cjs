'use strict';
/*
 * v2.02.44(로컬 후보 · 2027-01-01 dwell2) 체류 배구공 Playwright 실측 —
 *  A. 스크롤 상자 걸림 물리(석담님 #68889): 390×844(store·home) · 1440×900(store·region-finder)에서
 *     공을 띄운 뒤 부드러운 스크롤(0→300→700→1200→끝→0)을 하며 매 rAF 좌표를 모아
 *      ① 화면 아래에서 올라오는 상자 윗면에 공이 걸려 실제로 위로 올라갔는지(공 바닥 == 상자 윗면, 내려간 폭 ≥ 100px)
 *      ② 상자 윗면이 안전선(SAFE_TOP)을 넘어가면 떨어져(phase drop) 다음 상자·바닥에 다시 내려앉는지
 *      ③ 스크롤을 올리면 바닥 레인까지 따라 내려오는지
 *      ④ 어떤 표본에서도 공이 화면 밖(y<0 또는 y>vh)으로 사라지지 않는지 · 가로 넘침 0 · console/page error 0
 *  B. 위젯 볼리가 공을 채 가는 연출(석담님 #68911): 올라탄 상태의 공을 실제 터치/마우스로 잡아
 *     복제 공(.beagu-db-fly, z 2050, pointer-events none)이 위젯 FAB(#beaguBwFab) 중심으로 수렴한 뒤 제거되는지,
 *     FAB 「채 가기」 튕김(.beagu-db-fab-grab)이 붙는지, 적립 요청이 비행(440ms)을 기다리지 않고 즉시 나가는지 확인.
 *  C. 바구니 도착 시점 +1 연출(석담님 #69044): 비행 중간(t≈0.2s)에는 +1 🏐 팝·🧺 바구니 연출·토스트가 0건이고,
 *     비행 도착 직후(t≥0.48s)에 한꺼번에 표시되는지 rAF 프레임 시각으로 수치 검증.
 *     스크린샷 08-midflight-no-plus1.png(비행 중간, +1 없음) · 09-landed-plus1-basket.png(도착 순간, +1 + 🧺 바구니).
 *  D. 폴백: prefers-reduced-motion 에서는 비행 없이 제자리 팝 · 위젯이 없는 index.html 에서도 제자리 팝·+1 🐐.
 *  E. 획득 토스트 한 줄(석담님 #69323 · dwell4): 토스트 문구는 정확히 「배구공 획득!」 한 줄(390px 모바일 · 높이 1줄).
 *     경험치·체류·+1·남은 공 문구 없음. 스크린샷 10-toast-baegu-acquired-mobile.png · 11-toast-baegu-acquired-crop.png.
 * 자체 정적 서버 + 모의 Supabase(외부 네트워크 없음).
 * usage: node tests/v20270101-dwell-scroll-ride-browser.cjs
 *   BEAGU_SHOTS=/경로 (기본 /workspace/attachments/2027-01-01/dwellscroll) · BEAGU_CHROMIUM_PATH
 */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const SHOTS = process.env.BEAGU_SHOTS || '/workspace/attachments/2027-01-01/dwellscroll';
const shot = async (page, name) => { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }); };

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 700))); throw new Error(name); }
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
      localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true }));
      localStorage.setItem('beagu-bolly-quiet-v1', '1');
    } catch (e) {}
  });
  if (opts.login) await context.addInitScript(() => { try { localStorage.setItem('beagu-level-session-v1', 'a'.repeat(64)); localStorage.setItem('beagu-member-login-session-v2', 'a'.repeat(64)); } catch (e) {} });
  await context.addInitScript({ content: FAKE_SUPABASE });
  const page = await context.newPage();
  const errors = [];
  const awards = [];
  let awardAt = 0;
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
      if (body && body.action === 'stay_ball_award') {
        awards.push(body);
        if (!awardAt) awardAt = Date.now();
        const n = awards.length;
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, awarded: true, outcome: 'awarded', delta: 1, balls: 1, exp: 0, daily_used: 2 + n, daily_limit: 12, total_points: 100 + n, level: 2 }) });
      }
      if (body && body.action === 'points_summary') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, level: 2, exp: 200, exp_points: 200, balls: 100, total_points: 100, member_number: '6HH5R7NEKQ' }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  return { context, page, errors, awards, awardTime: () => awardAt, resetAwardTime: () => { awardAt = 0; } };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(page, fn, arg, timeout) {
  const t0 = Date.now();
  for (;;) {
    if (await page.evaluate(fn, arg)) return true;
    if (Date.now() - t0 > (timeout || 6000)) return false;
    await sleep(60);
  }
}

// rAF 샘플러: 공 중심(y = 물리 중심, 원래 getBoundingClientRect 는 회전 때문에 부풀므로 둘 다 기록)
const installSampler = (page) => page.evaluate(() => {
  window.__samples = [];
  const tick = () => {
    const b = document.querySelector('.beagu-db-ball');
    const st = window.__beaguDwellBall.state();
    if (b && st.ball && st.ball.dbg) {
      const r = b.getBoundingClientRect();
      const d = st.ball.dbg;
      const m = /rotate\(([-0-9.]+)deg\)/.exec(b.style.transform || '');
      window.__samples.push({
        t: Math.round(performance.now()), sy: Math.round(scrollY), phase: d.phase, x: d.x, y: d.y,
        bottom: Math.round((d.y + 22) * 10) / 10, top: Math.round((d.y - 22) * 10) / 10,
        cur: d.cur || '', curTop: d.curTop, floor: !!d.floor, safeTop: d.safeTop,
        rectTop: Math.round(r.top), rectBottom: Math.round(r.bottom), vh: innerHeight,
        rot: m ? Number(m[1]) : 0, cands: d.cands, surf: d.surf
      });
    }
    if (window.__sampling) requestAnimationFrame(tick);
  };
  window.__sampling = true;
  requestAnimationFrame(tick);
});
const stopSampler = (page) => page.evaluate(() => { window.__sampling = false; const s = window.__samples || []; window.__samples = []; return s; });

const smoothScroll = (page, y, ms) => page.evaluate(({ y, ms }) => new Promise((res) => {
  const max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  const target = Math.min(Math.max(0, y), max), s0 = window.scrollY, t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / ms);
    window.scrollTo(0, s0 + (target - s0) * p);
    if (p < 1) requestAnimationFrame(step); else res(target);
  };
  requestAnimationFrame(step);
}), { y, ms });

async function spawnAndWaitRoll(page, timeout) {
  await page.evaluate(() => window.__beaguDwellBall.spawn({}));
  const okRoll = await waitFor(page, () => {
    const st = window.__beaguDwellBall.state();
    return !!(st.ball && st.ball.dbg && st.ball.dbg.phase === 'roll');
  }, null, timeout || 7000);
  return okRoll;
}
const ballInfo = (page) => page.evaluate(() => {
  const b = document.querySelector('.beagu-db-ball');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  const st = window.__beaguDwellBall.state();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const ef = document.elementFromPoint(cx, cy);
  return { cx, cy, rect: { l: r.left, t: r.top, r: r.right, b: r.bottom }, dbg: st.ball && st.ball.dbg, active: st.active, onBall: !!(ef && ef.closest && ef.closest('.beagu-db-ball')) };
});

// 스크롤 표본 분석 — 화면 안 · 상자에 걸려 상승 · 안전선에서 낙하 · 다시 착지 · 바닥 도달
function analyzeSamples(s, label) {
  const vis = s.filter((x) => x.y >= 0); // 첫 등장(화면 위 y<0) 표본은 제외
  const out = { n: s.length, vis: vis.length };
  out.off = vis.filter((x) => x.y < 0 || x.y > x.vh || x.bottom > x.vh + 0.5);
  out.rectOff = vis.filter((x) => x.rectBottom > x.vh + 12 || x.rectTop < -12);
  out.rollCard = vis.filter((x) => x.phase === 'roll' && !x.floor);
  out.rollFloor = vis.filter((x) => x.phase === 'roll' && x.floor);
  out.fracOnTop = out.rollCard.length ? out.rollCard.filter((x) => Math.abs(x.bottom - x.curTop) <= 1.5).length / out.rollCard.length : 0;
  // ① 같은 상자에 걸려 위로 올라간 구간(스크롤 아래로 · curTop 이 100px 이상 감소)
  out.lifted = null;
  for (let i = 0; i < vis.length; i += 1) {
    const a = vis[i];
    if (a.phase !== 'roll' || a.floor) continue;
    for (let j = i + 1; j < vis.length && vis[j].t - a.t < 2500; j += 1) {
      const b = vis[j];
      if (b.phase !== 'roll' || b.floor || b.cur !== a.cur) continue;
      if (b.curTop <= a.curTop - 100 && b.sy > a.sy && Math.abs(b.bottom - b.curTop) <= 1.5) { out.lifted = { from: a, to: b, rise: Math.round(a.curTop - b.curTop) }; break; }
    }
    if (out.lifted) break;
  }
  // ② 안전선에서 풀려 떨어짐: roll(상자, curTop ≤ safeTop+30) 직후 phase drop
  out.released = null;
  for (let i = 1; i < vis.length; i += 1) {
    const d = vis[i];
    if (d.phase !== 'drop') continue;
    const p = vis[i - 1];
    if (p.phase === 'roll' && !p.floor && p.curTop <= p.safeTop + 40 && p.curTop >= p.safeTop - 2 && d.t - p.t <= 140) {
      let landed = null;
      for (let j = i + 1; j < vis.length && vis[j].t - d.t < 2500; j += 1) {
        if (vis[j].phase === 'roll' && vis[j].bottom > d.bottom + 40) { landed = vis[j]; break; }
      }
      out.released = { last: p, drop: d, landed };
      break;
    }
  }
  // ②b 상자를 벗어나 아래 상자·바닥으로 떨어진 뒤 다시 구르는 표본이 있는지(위 released 가 늦게 잡힐 때 대비)
  out.releasedAny = null;
  for (let i = 0; i < vis.length; i += 1) {
    const p = vis[i];
    if (p.phase !== 'roll' || p.floor) continue;
    if (p.curTop > p.safeTop + 40) continue;
    for (let j = i + 2; j < vis.length && vis[j].t - p.t < 2500; j += 1) {
      if (vis[j].phase === 'drop' && vis[j].bottom > p.bottom + 40) { out.releasedAny = { last: p, later: vis[j] }; break; }
    }
    if (out.releasedAny) break;
  }
  // ③ 바닥 레인 → 올라오는 상자로 갈아타기(바닥에서 구르다가 1.2s 안에 상자 윗면 위로 올라탄다. 바닥 굴러가기는 가장자리가 없어 상자에 걸려 오르는 길밖에 없다)
  out.takeover = null;
  for (let i = 0; i < vis.length; i += 1) {
    const a = vis[i];
    if (a.phase !== 'roll' || !a.floor) continue;
    for (let j = i + 1; j < vis.length && vis[j].t - a.t < 1200; j += 1) {
      const b = vis[j];
      if (b.phase === 'roll' && !b.floor && b.curTop <= a.curTop && b.curTop >= b.safeTop && Math.abs(b.bottom - b.curTop) <= 1.5) { out.takeover = { floor: a, card: b, dt: b.t - a.t }; break; }
    }
    if (out.takeover) break;
  }
  out.maxCands = Math.max(...vis.map((x) => x.cands || 0));
  out.liftedSummary = out.lifted ? { cur: out.lifted.to.cur, rise: out.lifted.rise, fromBottom: out.lifted.from.bottom, toBottom: out.lifted.to.bottom, syFrom: out.lifted.from.sy, syTo: out.lifted.to.sy } : null;
  out.releasedSummary = out.released ? { lastBottom: out.released.last.bottom, lastCurTop: out.released.last.curTop, safeTop: out.released.last.safeTop, dropBottom: out.released.drop.bottom, landedBottom: out.released.landed ? out.released.landed.bottom : null, landedCur: out.released.landed ? (out.released.landed.floor ? 'floor' : out.released.landed.cur) : null } : (out.releasedAny ? { lastBottom: out.releasedAny.last.bottom, lastCurTop: out.releasedAny.last.curTop, safeTop: out.releasedAny.last.safeTop, laterBottom: out.releasedAny.later.bottom, laterPhase: out.releasedAny.later.phase } : null);
  return out;
}

// 공을 실제로 잡고 비행·적립을 프레임 단위로 기록
async function armFlightSampler(page) {
  await page.evaluate(() => {
    window.__flight = [];
    window.__flightOn = true;
    const tick = () => {
      const f = document.querySelector('.beagu-db-fly');
      const fab = document.querySelector('#beaguBwFab') || document.querySelector('.beagu-bw-fab');
      const q = fab ? fab.getBoundingClientRect() : null;
      if (f) {
        const r = f.getBoundingClientRect();
        const cs = getComputedStyle(f);
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        window.__flight.push({
          t: Math.round(performance.now()), on: true,
          x: Math.round(cx), y: Math.round(cy), d: q ? Math.round(Math.hypot(cx - (q.left + q.width / 2), cy - (q.top + q.height / 2))) : -1,
          fx: q ? Math.round(q.left + q.width / 2) : null, fy: q ? Math.round(q.top + q.height / 2) : null,
          z: cs.zIndex, pe: cs.pointerEvents, op: Number(cs.opacity),
          pos: cs.position, grab: !!(fab && fab.classList.contains('beagu-db-fab-grab'))
        });
      } else if (window.__flightOn) {
        window.__flight.push({ t: Math.round(performance.now()), on: false, grab: !!(fab && fab.classList.contains('beagu-db-fab-grab')) });
      }
      if (window.__flightOn) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
const readFlight = async (page) => { await page.waitForTimeout(1250); return page.evaluate(() => { window.__flightOn = false; return { f: window.__flight || [], flyLeft: !!document.querySelector('.beagu-db-fly'), ball: !!document.querySelector('.beagu-db-ball'), grabNow: !!(document.querySelector('#beaguBwFab') && document.querySelector('#beaguBwFab').classList.contains('beagu-db-fab-grab')), toast: (document.querySelector('.beagu-db-toast') || {}).textContent || '', gain: (document.querySelector('#beaguBwGain') || {}).textContent || '', gainShow: (() => { const g = document.querySelector('#beaguBwGain'); return !!(g && g.classList.contains('is-show')); })(), catching: !!document.querySelector('.beagu-bw-fabbox.is-catching') }; }); };

function analyzeFlight(r) {
  const on = r.f.filter((x) => x.on);
  const out = { frames: on.length, samples: r.f.length };
  if (on.length) {
    out.d0 = on[0].d; out.dLast = on[on.length - 1].d; out.minD = Math.min(...on.map((x) => x.d));
    out.z = [...new Set(on.map((x) => x.z))]; out.pe = [...new Set(on.map((x) => x.pe))];
    out.converged = out.minD <= 48; out.decreasing = out.dLast < out.d0 - 100 || out.minD < out.d0 - 100;
    out.first = on[0]; out.last = on[on.length - 1];
    out.grabSeen = r.f.some((x) => x.grab);
    out.goneWhen = (r.f.find((x) => !x.on) || {}).t || null;
  }
  return out;
}

// +1 🏐 팝·🧺 바구니 연출·토스트가 언제 터지는지 rAF 프레임마다 기록 (석담님 #69044)
async function armCueSampler(page) {
  await page.evaluate(() => {
    window.__cue = { on: true, frames: [], catchAt: 0 };
    document.addEventListener('pointerdown', (e) => {
      try { if (e.target && e.target.closest && e.target.closest('.beagu-db-ball')) window.__cue.catchAt = Math.round(performance.now()); } catch (_) {}
    }, true);
    const tick = () => {
      if (!window.__cue.on) return;
      const catchEl = document.querySelector('#beaguBwCatch');
      const gain = document.querySelector('#beaguBwGain');
      const toast = document.querySelector('.beagu-db-toast');
      window.__cue.frames.push({
        t: Math.round(performance.now()),
        fly: !!document.querySelector('.beagu-db-fly'),
        pop: !!document.querySelector('.beagu-db-pop'),
        basket: !!(catchEl && !catchEl.hidden && catchEl.querySelector('.beagu-bw-catch-basket')),
        catchBalls: document.querySelectorAll('.beagu-bw-catch-ball').length,
        catching: !!document.querySelector('.beagu-bw-fabbox.is-catching'),
        gainShow: !!(gain && gain.classList.contains('is-show')),
        gainText: gain ? gain.textContent : '',
        toastShow: !!(toast && toast.classList.contains('is-show')),
        toastText: toast ? toast.textContent : ''
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
const readCue = (page) => page.evaluate(() => { window.__cue.on = false; return { frames: window.__cue.frames || [], catchAt: window.__cue.catchAt || 0 }; });
function analyzeCue(res) {
  const frames = res.frames || [];
  const out = { n: frames.length, catchAt: res.catchAt || 0 };
  const flyFrame = frames.find((f) => f.fly);
  if (!flyFrame) return out;
  const catchT = flyFrame.t; // 비행 요소가 처음 보인 프레임 ≈ 잡는 순간(pointerdown 직후)
  out.catchT = catchT;
  const rel = frames.map((f) => Object.assign({}, f, { dt: f.t - catchT }));
  // 비행 중간(t≈0.2s: 120~320ms) — +1·바구니 연출·토스트가 아직 0건이어야 한다
  out.mid = rel.filter((f) => f.dt >= 120 && f.dt <= 320);
  out.midLeak = out.mid.filter((f) => f.pop || f.basket || f.catchBalls > 0 || f.catching || f.gainShow || f.toastShow);
  out.midFly = out.mid.filter((f) => f.fly).length;
  const pop = rel.find((f) => f.pop);
  const gain = rel.find((f) => f.gainShow);
  const basket = rel.find((f) => f.basket);
  const toast = rel.find((f) => f.toastShow);
  out.firstPop = pop ? pop.dt : null;
  out.firstGain = gain ? gain.dt : null;
  out.firstBasket = basket ? basket.dt : null;
  out.firstToast = toast ? toast.dt : null;
  out.popFromCatch = pop && out.catchAt ? pop.t - out.catchAt : null;
  out.gainFromCatch = gain && out.catchAt ? gain.t - out.catchAt : null;
  out.basketFromCatch = basket && out.catchAt ? basket.t - out.catchAt : null;
  out.toastFromCatch = toast && out.catchAt ? toast.t - out.catchAt : null;
  out.popFrame = pop ? { dt: pop.dt, basket: pop.basket, catchBalls: pop.catchBalls, catching: pop.catching, gainShow: pop.gainShow, gainText: pop.gainText, toastShow: pop.toastShow, toastText: pop.toastText } : null;
  out.flyLast = Math.max(...rel.filter((f) => f.fly).map((f) => f.dt));
  return out;
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    // ══ A1. store.html 390×844 — 상자 걸림 물리 전체 시나리오 ═══════════════════
    {
      const { context, page, errors } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, login: true });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(900);
      ok('A1 store 모바일: 공 등장 뒤 굴러가기 시작', await spawnAndWaitRoll(page));
      await installSampler(page);
      await page.waitForTimeout(250);
      await shot(page, '01-store-mobile-rolling-start.png');
      // 0 → 300 → 700 → 1200 → 끝(2785 근처) → 600 → 0
      const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      ok('A1 store 모바일 문서가 스크롤 가능(> 1500px)', maxScroll > 1500, maxScroll);
      await smoothScroll(page, 300, 600); await page.waitForTimeout(500);
      await smoothScroll(page, 700, 600); await page.waitForTimeout(350);
      await shot(page, '02-store-mobile-lifted-riding-card.png'); // 상자에 걸려 위로 올라간 순간
      await page.waitForTimeout(550);
      await smoothScroll(page, 1200, 700); await page.waitForTimeout(700);
      await smoothScroll(page, maxScroll, 900); await page.waitForTimeout(900);
      await shot(page, '03-store-mobile-dropped-next-card.png'); // 상자가 위로 지나가 떨어진 뒤
      await smoothScroll(page, 600, 700); await page.waitForTimeout(600);
      await smoothScroll(page, 0, 800); await page.waitForTimeout(900);
      const s = await stopSampler(page);
      const a = analyzeSamples(s, 'store-mobile');
      console.log('A1 store-mobile analysis', JSON.stringify({ n: a.n, vis: a.vis, rollCard: a.rollCard.length, rollFloor: a.rollFloor.length, fracOnTop: Math.round(a.fracOnTop * 100) / 100, lifted: a.liftedSummary, released: a.releasedSummary, takeover: a.takeover ? { floorBottom: a.takeover.floor.bottom, cardTop: a.takeover.card.curTop, card: a.takeover.card.cur } : null, maxCands: a.maxCands }));
      ok('A1 store 모바일 표본 충분(rAF ≥ 300)', a.n >= 300, a.n);
      ok('A1 어떤 표본에서도 공이 화면 밖으로 사라지지 않는다(0 ≤ 중심 y ≤ vh · 원 바닥 ≤ vh)', a.off.length === 0, a.off.slice(0, 3));
      ok('A1 상자 위 굴러갈 때 공 바닥이 상자 윗면에 붙어 있다(표본 95% 이상 ±1.5px)', a.rollCard.length >= 20 && a.fracOnTop >= 0.95, { rollCard: a.rollCard.length, fracOnTop: a.fracOnTop });
      ok('A1 스크롤 아래로: 화면 아래에서 올라온 상자 윗면에 걸려 80px 이상 위로 밀려 올라갔다', !!a.lifted && a.lifted.rise >= 80, a.liftedSummary);
      ok('A1 상자 윗면이 안전선(SAFE_TOP)을 넘어가자 떨어져(phase drop) 아래로 40px 이상 내려가 다음 상자·바닥에 다시 내려앉았다', !!(a.released && a.released.landed) || !!a.releasedAny, a.releasedSummary);
      const end = s[s.length - 1];
      ok('A1 스크롤을 0으로 올리면 공이 바닥 레인(vh-30)까지 중력으로 따라 내려온다', !!end && end.phase === 'roll' && end.floor && Math.abs(end.bottom - (end.vh - 30)) <= 1.5, end);
      // 바닥 레인에 내려온 공이 다시 스크롤을 내릴 때 올라오는 상자 윗면에 걸려 오르는지(공 가로 위치에 따라 상자와 만나는 순간이 달라 여러 번 시도)
      let take = null, takeTries = 0;
      for (let k = 0; k < 4 && !take; k += 1) {
        takeTries += 1;
        await installSampler(page);
        await smoothScroll(page, 1000, 1500); await page.waitForTimeout(500);
        const ts = await stopSampler(page);
        const ta = analyzeSamples(ts, 'store-mobile-takeover');
        if (ta.takeover) take = ta.takeover;
        if (!take) { await smoothScroll(page, 0, 900); await page.waitForTimeout(600); }
      }
      ok('A1 바닥 레인 위에서도 올라오는 상자 윗면에 걸려 올라탔다(floor → card · 시도 ' + takeTries + '회)', !!take, take ? { card: take.card.cur, cardTop: take.card.curTop, floorBottom: take.floor.bottom, dt: take.dt } : null);
      const rots = s.map((x) => x.rot); ok('A1 굴러가는 회전 각도가 계속 돈다(각도 변화 ≥ 360°)', Math.max(...rots) - Math.min(...rots) >= 360, Math.round(Math.max(...rots) - Math.min(...rots)));
      ok('A1 상자 후보 목록이 작다(최대 ' + a.maxCands + '개 · 매 프레임 측정 부담 없음)', a.maxCands > 0 && a.maxCands <= 80, a.maxCands);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      ok('A1 가로 넘침 0 · console error·pageerror 0', ov <= 0 && errors.length === 0, { ov, errors });
      await context.close();
    }

    // ══ A2. region-finder.html 1440×900 — 올라탄 공을 마우스로 잡아 위젯 볼리가 채 간다 ══
    {
      const { context, page, errors, awards, awardTime, resetAwardTime } = await openPage(browser, origin, { width: 1440, height: 900, login: true });
      await page.goto(origin + '/region-finder.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(900);
      ok('A2 region-finder 데스크탑: 공 등장 뒤 굴러가기 시작', await spawnAndWaitRoll(page));
      await installSampler(page);
      // 곧바로 0→400(끝)으로 부드럽게 내려 상자 윗면이 안전선(109px)을 넘어 떨어지는 순간까지 본다
      await smoothScroll(page, 400, 650); await page.waitForTimeout(2300);
      await page.evaluate(() => { window.__pgClicks = 0; document.addEventListener('click', (e) => { if (!(e.target.closest && e.target.closest('.beagu-db-ball'))) window.__pgClicks += 1; }, true); });
      await shot(page, '05-region-finder-desktop-after-drop.png');
      const s1 = await page.evaluate(() => window.__samples);
      const a1 = analyzeSamples(s1, 'region-desktop');
      console.log('A2 region-desktop analysis', JSON.stringify({ n: a1.n, vis: a1.vis, lifted: a1.liftedSummary, released: a1.releasedSummary, releasedAny: a1.releasedAny ? { lastBottom: a1.releasedAny.last.bottom, laterBottom: a1.releasedAny.later.bottom } : null, rollCard: a1.rollCard.length, rollFloor: a1.rollFloor.length, tail: s1.slice(-3).map((x) => ({ t: x.t, sy: x.sy, phase: x.phase, bottom: x.bottom, cur: x.cur, curTop: x.curTop, floor: x.floor })) }));
      ok('A2 region-finder 데스크탑: 상자에 걸려 위로 올라갔다(≥80px)', !!a1.lifted && a1.lifted.rise >= 80, a1.liftedSummary);
      ok('A2 region-finder 데스크탑: 안전선 위로 지나가자 떨어져 다시 내려앉았다', !!(a1.released && a1.released.landed) || !!a1.releasedAny, a1.releasedSummary);
      ok('A2 region-finder 데스크탑: 화면 밖으로 사라진 표본 0', a1.off.length === 0, a1.off.slice(0, 2));
      // 위로(0) 올려 바닥 레인으로 내려온 뒤, 스크롤을 240쯤 내려 상자에 걸려 올라간 상태를 만든다
      await smoothScroll(page, 0, 600); await page.waitForTimeout(600);
      let riding = null;
      for (const target of [230, 260, 200, 290, 170]) {
        await smoothScroll(page, target, 450); await page.waitForTimeout(260);
        const bi = await ballInfo(page);
        if (bi && bi.dbg && bi.dbg.phase === 'roll' && !bi.dbg.floor) { riding = { bi, target }; break; }
      }
      ok('A2 region-finder 데스크탑: 스크롤로 상자에 올라탄 상태의 공을 확보', !!riding, riding && riding.bi.dbg);
      await armFlightSampler(page);
      await armCueSampler(page);
      resetAwardTime();
      const t0 = Date.now();
      await page.mouse.move(riding.bi.cx, riding.bi.cy);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(70);
      const midState = await page.evaluate(() => ({ flown: !!document.querySelector('.beagu-db-ball.is-flown'), fly: !!document.querySelector('.beagu-db-fly'), pop: !!document.querySelector('.beagu-db-pop'), basket: !!document.querySelector('#beaguBwCatch:not([hidden]) .beagu-bw-catch-ball'), gainShow: !!document.querySelector('#beaguBwGain.is-show'), toastShow: !!document.querySelector('.beagu-db-toast.is-show'), active: window.__beaguDwellBall.state().active }));
      const fl = await readFlight(page);
      const af = analyzeFlight(fl);
      const cue = analyzeCue(await readCue(page));
      const latency = awardTime() ? awardTime() - t0 : 99999;
      console.log('A2 flight', JSON.stringify({ af: { frames: af.frames, d0: af.d0, dLast: af.dLast, minD: af.minD, z: af.z, pe: af.pe, grabSeen: af.grabSeen, goneWhen: af.goneWhen }, latency, awards: awards.length, toast: fl.toast, gain: fl.gain, flyLeft: fl.flyLeft, ball: fl.ball, midState, cue: { n: cue.n, mid: cue.mid ? cue.mid.length : 0, midLeak: cue.midLeak ? cue.midLeak.length : null, firstPop: cue.firstPop, popFromCatch: cue.popFromCatch, gainFromCatch: cue.gainFromCatch, basketFromCatch: cue.basketFromCatch, toastFromCatch: cue.toastFromCatch, flyLast: cue.flyLast } }));
      ok('A2 올라탄 공을 마우스로 잡았다(공을 누르는 순간 잡음 · 페이지 click 0)', midState.active === false || midState.flown, midState);
      ok('A2 잡는 순간 복제 공(.beagu-db-fly)이 위젯 위 z-index 2050 · pointer-events none 으로 생성', af.frames >= 3 && af.z.length === 1 && af.z[0] === '2050' && af.pe.length === 1 && af.pe[0] === 'none', af);
      ok('A2 비행 공이 우측 하단 위젯 FAB 중심으로 수렴한다(d0→minD 100px 이상 감소 · minD ≤ 48px)', af.d0 > 120 && af.converged && af.decreasing, { d0: af.d0, minD: af.minD, dLast: af.dLast });
      ok('A2 비행이 끝나면 요소가 DOM 에서 깔끔히 제거된다(1.2s 뒤 .beagu-db-fly 없음)', fl.flyLeft === false && af.goneWhen !== null, { flyLeft: fl.flyLeft, goneWhen: af.goneWhen });
      ok('A2 도착 무렵 위젯 FAB 에 「채 가기」 튕김(.beagu-db-fab-grab)이 붙었다', af.grabSeen === true, af);
      ok('A2 적립 요청 stay_ball_award 는 비행(440ms)을 기다리지 않고 즉시 나갔다(' + latency + 'ms < 300ms) · 1회', awards.length === 1 && latency < 300, { latency, awards: awards.length });
      ok('A2 비행 도중(t≈0.2s)에는 +1 팝·🧺 바구니 연출·토스트 0건(응답은 이미 왔어도 미리 띄우지 않는다)', midState.fly === true && midState.pop === false && midState.basket === false && midState.gainShow === false && midState.toastShow === false && cue.mid.length >= 3 && cue.midLeak.length === 0 && cue.midFly >= 1, { midState, mid: cue.mid && cue.mid.length, midLeak: cue.midLeak && cue.midLeak.slice(0, 2) });
      ok('A2 도착 직후(t≥0.48s)에 +1 팝·🧺 바구니·토스트가 한꺼번에 표시(잡은 뒤 ' + cue.popFromCatch + 'ms 팝 · ' + cue.gainFromCatch + 'ms 위젯 🧺 · ' + cue.basketFromCatch + 'ms 바구니 · ' + cue.toastFromCatch + 'ms 토스트)', cue.popFromCatch >= 420 && cue.popFromCatch <= 700 && cue.gainFromCatch >= 420 && cue.gainFromCatch <= 700 && cue.basketFromCatch >= 420 && cue.basketFromCatch <= 700 && cue.toastFromCatch >= 420 && cue.toastFromCatch <= 700 && cue.firstPop >= cue.flyLast - 30 && cue.popFrame && cue.popFrame.basket && cue.popFrame.catchBalls >= 1 && cue.popFrame.catching && cue.popFrame.gainShow && cue.popFrame.toastShow && cue.popFrame.toastText === '배구공 획득!', cue);
      ok('A2 잡힘 피드백: 토스트 「배구공 획득!」 한 줄(#69323) · 위젯 🧺 알림(+ 1)', fl.toast === '배구공 획득!' && fl.gain.includes('+ 1') && fl.gainShow, { toast: fl.toast, gain: fl.gain, gainShow: fl.gainShow });
      const leak = await page.evaluate(() => window.__pgClicks);
      ok('A2 아래 페이지로 click 이 새지 않음 · console error·pageerror 0', leak === 0 && errors.length === 0, { leak, errors });
      await context.close();
    }

    // ══ A3. store.html 1440×900 — 데스크탑 넓은 페이지 물리 + 비행 스크린샷 ═════════
    {
      const { context, page, errors, awards } = await openPage(browser, origin, { width: 1440, height: 900, login: true });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(900);
      ok('A3 store 데스크탑: 공 등장 뒤 굴러가기 시작', await spawnAndWaitRoll(page));
      await installSampler(page);
      await smoothScroll(page, 700, 600); await page.waitForTimeout(400);
      await smoothScroll(page, 1200, 600); await page.waitForTimeout(300);
      await shot(page, '06-store-desktop-lifted-riding-card.png');
      await page.waitForTimeout(400);
      await smoothScroll(page, 2400, 900); await page.waitForTimeout(700);
      await smoothScroll(page, 0, 900); await page.waitForTimeout(800);
      const s = await stopSampler(page);
      const a = analyzeSamples(s, 'store-desktop');
      console.log('A3 store-desktop analysis', JSON.stringify({ n: a.n, vis: a.vis, lifted: a.liftedSummary, released: a.releasedSummary, takeover: !!a.takeover, rollCard: a.rollCard.length, rollFloor: a.rollFloor.length }));
      ok('A3 store 데스크탑: 상자에 걸려 위로 올라갔다(≥80px) · 상자 윗면에 붙어 굴러간다', !!a.lifted && a.lifted.rise >= 80 && a.fracOnTop >= 0.95, a.liftedSummary);
      ok('A3 store 데스크탑: 안전선에서 떨어져 다시 내려앉았다', !!(a.released && a.released.landed) || !!a.releasedAny, a.releasedSummary);
      ok('A3 store 데스크탑: 화면 밖 표본 0 · 끝에서 바닥 레인', a.off.length === 0 && s[s.length - 1].floor && s[s.length - 1].phase === 'roll', { off: a.off.length, end: s[s.length - 1] });
      // 올라탄 공을 마우스로 잡아 비행 중간 프레임 스크린샷
      await smoothScroll(page, 0, 400); await page.waitForTimeout(350);
      let riding = null;
      for (const target of [560, 620, 520, 660]) {
        await smoothScroll(page, target, 450); await page.waitForTimeout(280);
        const bi = await ballInfo(page);
        if (bi && bi.dbg && bi.dbg.phase === 'roll' && !bi.dbg.floor) { riding = bi; break; }
      }
      ok('A3 store 데스크탑: 상자에 올라탄 공 확보', !!riding, riding && riding.dbg);
      await armFlightSampler(page);
      await page.mouse.move(riding.cx, riding.cy);
      await page.mouse.down(); await page.mouse.up();
      await page.waitForTimeout(80);
      await page.screenshot({ path: (fs.mkdirSync(SHOTS, { recursive: true }), path.join(SHOTS, '04-store-desktop-fly-to-widget-midflight.png')) });
      const fl = await readFlight(page);
      const af = analyzeFlight(fl);
      ok('A3 store 데스크탑: 잡은 공이 위젯 볼리로 포물선 비행(수렴·제거·FAB 튕김·적립 1회)', af.frames >= 3 && af.converged && af.grabSeen && fl.flyLeft === false && awards.length === 1 && errors.length === 0, { af: { frames: af.frames, d0: af.d0, minD: af.minD, z: af.z, grab: af.grabSeen, goneWhen: af.goneWhen }, awards: awards.length, errors });
      await context.close();
    }

    // ══ B. home.html 390×844 — 모바일 터치로 올라탄 공을 잡아 위젯 볼리가 채 간다(중간 프레임 스크린샷) ══
    {
      const { context, page, errors, awards, awardTime, resetAwardTime } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, login: true });
      await page.goto(origin + '/home.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(900);
      ok('B home 모바일: 공 등장 뒤 굴러가기 시작', await spawnAndWaitRoll(page));
      await installSampler(page);
      // 0 → 300 → 575(끝) → 0 : store 보다 짧은 문서에서도 상자에 걸려 올라갔다 내려오는지
      await smoothScroll(page, 300, 600); await page.waitForTimeout(500);
      await smoothScroll(page, 575, 600); await page.waitForTimeout(500);
      await smoothScroll(page, 0, 700); await page.waitForTimeout(700);
      const sc = await stopSampler(page);
      const ah = analyzeSamples(sc, 'home-mobile');
      console.log('B home-mobile analysis', JSON.stringify({ n: ah.n, vis: ah.vis, lifted: ah.liftedSummary, released: ah.releasedSummary, takeover: !!ah.takeover, rollCard: ah.rollCard.length, rollFloor: ah.rollFloor.length }));
      ok('B home 모바일: 상자에 걸려 위로 올라갔다', !!ah.lifted && ah.lifted.rise >= 80, ah.liftedSummary);
      ok('B home 모바일: 화면 밖 표본 0 · 가로 넘침 0', ah.off.length === 0 && (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0, ah.off.slice(0, 2));
      // 스크롤을 조금 내려 상자에 올라탄 공을 만든 뒤 CDP 터치로 잡는다
      let riding = null;
      for (const target of [330, 380, 300, 420, 260]) {
        await smoothScroll(page, target, 420); await page.waitForTimeout(260);
        const bi = await ballInfo(page);
        if (bi && bi.dbg && bi.dbg.phase === 'roll' && !bi.dbg.floor) { riding = bi; break; }
      }
      ok('B home 모바일: 상자에 올라탄 공 확보(터치 잡기 대상)', !!riding, riding && riding.dbg);
      await page.evaluate(() => { window.__pgClicks = 0; document.addEventListener('click', (e) => { if (!(e.target.closest && e.target.closest('.beagu-db-ball'))) window.__pgClicks += 1; }, true); });
      const cdp = await context.newCDPSession(page);
      await armFlightSampler(page);
      await armCueSampler(page);
      resetAwardTime();
      const t0 = Date.now();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: riding.cx, y: riding.cy, id: 1 }] });
      const pressed = await page.evaluate(() => !!document.querySelector('.beagu-db-ball.is-flown, .beagu-db-ball.is-caught'));
      await page.waitForTimeout(60);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(30);
      // 비행 중간(t≈0.2s) — 비행 공은 떠 있고 +1 팝·🧺 바구니 연출·토스트는 아직 0건이어야 한다
      await waitFor(page, () => {
        const f = (window.__cue && window.__cue.frames) || [];
        const c = f.find((x) => x.fly);
        return !!(c && performance.now() - c.t >= 185);
      }, null, 1500);
      const midCue = await page.evaluate(() => {
        const f = (window.__cue && window.__cue.frames) || [];
        const c = f.find((x) => x.fly);
        const cur = f[f.length - 1] || {};
        return { dt: c ? Math.round(cur.t - c.t) : null, fly: !!document.querySelector('.beagu-db-fly'), pop: !!document.querySelector('.beagu-db-pop'), basket: !!document.querySelector('#beaguBwCatch:not([hidden]) .beagu-bw-catch-ball'), gainShow: !!document.querySelector('#beaguBwGain.is-show'), toastShow: !!document.querySelector('.beagu-db-toast.is-show') };
      });
      await page.screenshot({ path: (fs.mkdirSync(SHOTS, { recursive: true }), path.join(SHOTS, '08-midflight-no-plus1.png')) });
      // 도착 직후(t≥0.48s) — +1 팝·🧺 바구니·토스트가 한꺼번에 터진다
      await waitFor(page, () => !!document.querySelector('.beagu-db-pop') && !!document.querySelector('#beaguBwGain.is-show') && document.querySelectorAll('.beagu-bw-catch-ball').length >= 1 && !!document.querySelector('.beagu-bw-fabbox.is-catching'), null, 1500);
      await shot(page, '09-landed-plus1-basket.png');
      // E. 획득 토스트 한 줄(#69323) — 문구는 정확히 「배구공 획득!」, 390px 모바일에서 한 줄(높이 ≤ 48px)
      const toastInfo = await page.evaluate(() => {
        const t = document.querySelector('.beagu-db-toast');
        if (!t) return null;
        const r = t.getBoundingClientRect();
        const cs = getComputedStyle(t);
        return { text: t.textContent, cls: t.className, show: t.classList.contains('is-show'), h: Math.round(r.height), w: Math.round(r.width), bottom: Math.round(window.innerHeight - r.bottom), fontSize: cs.fontSize, lineHeight: cs.lineHeight, scrollW: t.scrollWidth, clientW: t.clientWidth };
      });
      ok('E 획득 토스트(#69323): 문구 정확히 「배구공 획득!」 · 한 줄(높이 ' + (toastInfo && toastInfo.h) + 'px · 390px 안 · 넘침 없음) · 경험치·체류·+1·남은 공 없음', !!toastInfo && toastInfo.show && toastInfo.text === '배구공 획득!' && toastInfo.h <= 48 && toastInfo.w <= 390 && toastInfo.scrollW <= toastInfo.clientW && !/경험치|체류|\+1|남은/.test(toastInfo.text), toastInfo);
      await page.screenshot({ path: (fs.mkdirSync(SHOTS, { recursive: true }), path.join(SHOTS, '10-toast-baegu-acquired-mobile.png')) });
      await page.locator('.beagu-db-toast').screenshot({ path: (fs.mkdirSync(SHOTS, { recursive: true }), path.join(SHOTS, '11-toast-baegu-acquired-crop.png')) });
      const fl = await readFlight(page);
      const af = analyzeFlight(fl);
      const cue = analyzeCue(await readCue(page));
      const latency = awardTime() ? awardTime() - t0 : 99999;
      const leak = await page.evaluate(() => window.__pgClicks);
      console.log('B flight', JSON.stringify({ af: { frames: af.frames, d0: af.d0, minD: af.minD, dLast: af.dLast, z: af.z, pe: af.pe, grabSeen: af.grabSeen, goneWhen: af.goneWhen }, pressed, midCue, latency, awards: awards.length, leak, toast: fl.toast, gain: fl.gain, flyLeft: fl.flyLeft, cue: { n: cue.n, mid: cue.mid ? cue.mid.length : 0, midLeak: cue.midLeak ? cue.midLeak.length : null, firstPop: cue.firstPop, popFromCatch: cue.popFromCatch, gainFromCatch: cue.gainFromCatch, basketFromCatch: cue.basketFromCatch, toastFromCatch: cue.toastFromCatch, flyLast: cue.flyLast } }));
      ok('B 올라탄 공을 누르는 순간(pointerdown) 잡았다 — 즉시 .is-flown', pressed === true, pressed);
      ok('B 비행 중간(t≈0.2s) 스크린샷 08: 비행 공은 떠 있고(flyingNow ' + midCue.fly + ' · ' + midCue.dt + 'ms) +1 팝·🧺 바구니·토스트 0건', midCue.fly === true && midCue.pop === false && midCue.basket === false && midCue.gainShow === false && midCue.toastShow === false && midCue.dt >= 150 && midCue.dt <= 360, midCue);
      ok('B 비행 공 z-index 2050 · pointer-events none · 위젯 FAB 중심으로 수렴(d0→minD 100px 이상 감소)', af.frames >= 3 && af.z[0] === '2050' && af.pe[0] === 'none' && af.d0 > 120 && af.converged, { frames: af.frames, d0: af.d0, minD: af.minD, z: af.z, pe: af.pe });
      ok('B 도착 직후(t≥0.48s) 스크린샷 09: +1 팝·🧺 바구니 연출·토스트가 한꺼번에(잡은 뒤 ' + cue.popFromCatch + 'ms 팝 · ' + cue.gainFromCatch + 'ms 위젯 🧺 · ' + cue.basketFromCatch + 'ms 바구니 · ' + cue.toastFromCatch + 'ms 토스트)', cue.mid.length >= 3 && cue.midLeak.length === 0 && cue.popFromCatch >= 420 && cue.popFromCatch <= 700 && cue.gainFromCatch >= 420 && cue.gainFromCatch <= 700 && cue.basketFromCatch >= 420 && cue.basketFromCatch <= 700 && cue.toastFromCatch >= 420 && cue.toastFromCatch <= 700 && cue.firstPop >= cue.flyLast - 30 && cue.popFrame && cue.popFrame.basket && cue.popFrame.catchBalls >= 1 && cue.popFrame.catching && cue.popFrame.gainShow && cue.popFrame.gainText.includes('+ 1') && cue.popFrame.toastShow && cue.popFrame.toastText === '배구공 획득!', cue);
      ok('B 비행 끝나면 제거 · FAB 채 가기 튕김 · 적립 즉시(비행 440ms 전송, ' + latency + 'ms) 1회', fl.flyLeft === false && af.goneWhen !== null && af.grabSeen === true && awards.length === 1 && latency < 300, { flyLeft: fl.flyLeft, goneWhen: af.goneWhen, grab: af.grabSeen, awards: awards.length, latency });
      ok('B 손을 떼며 생긴 click 이 아래 페이지로 새지 않음(0) · 토스트 「배구공 획득!」 · console error 0', leak === 0 && fl.toast === '배구공 획득!' && errors.length === 0, { leak, toast: fl.toast, errors });
      await context.close();
    }

    // ══ C. 폴백 — prefers-reduced-motion · 위젯 없는 index.html ════════════════════
    {
      const { context, page, errors, awards } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, login: true, reducedMotion: true });
      await page.goto(origin + '/store.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(800);
      await page.evaluate(() => {
        window.__flySeen = 0; window.__grabSeen = 0;
        new MutationObserver(() => { if (document.querySelector('.beagu-db-fly')) window.__flySeen += 1; if (document.querySelector('.beagu-db-fab-grab')) window.__grabSeen += 1; }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
        window.__beaguDwellBall.spawn({});
      });
      await page.waitForTimeout(250);
      const st = await page.evaluate(() => { const b = document.querySelector('.beagu-db-ball'); const r = b.getBoundingClientRect(); return { still: b.classList.contains('is-still'), cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; });
      await page.touchscreen.tap(st.cx, st.cy);
      await page.waitForTimeout(600);
      const res = await page.evaluate(() => ({ active: window.__beaguDwellBall.state().active, flySeen: window.__flySeen, grabSeen: window.__grabSeen, pop: !!document.querySelector('.beagu-db-pop'), toast: (document.querySelector('.beagu-db-toast') || {}).textContent || '' }));
      ok('C 감소 모션: 고정 공(.is-still) 잡힘 · 비행·FAB 튕김 없음(flySeen 0 · grabSeen 0) · 제자리 +1 팝·토스트·적립 1회', st.still && !res.active && res.flySeen === 0 && res.grabSeen === 0 && res.pop && res.toast === '배구공 획득!' && awards.length === 1 && errors.length === 0, { st, res, awards: awards.length, errors });
      await context.close();
    }
    {
      // 위젯이 없는 첫 화면 index.html(공개 48쪽 중 index.html 은 위젯 미탑재) → 제자리 팝 폴백
      const { context, page, errors, awards } = await openPage(browser, origin, { width: 390, height: 844, mobile: true, login: true });
      await page.goto(origin + '/index.html', { waitUntil: 'load', timeout: 60000 });
      await page.waitForTimeout(900);
      const hasFab = await page.evaluate(() => !!document.querySelector('#beaguBwFab, .beagu-bw-fab'));
      ok('C index.html 에는 위젯 FAB 이 없다(폴백 조건)', hasFab === false, hasFab);
      await page.evaluate(() => { window.__flySeen = 0; new MutationObserver(() => { if (document.querySelector('.beagu-db-fly')) window.__flySeen += 1; }).observe(document.body, { subtree: true, childList: true }); window.__beaguDwellBall.spawn({}); });
      let caught = false, info = null;
      for (let i = 0; i < 16 && !caught; i += 1) {
        const bi = await ballInfo(page);
        if (!bi || !bi.onBall || bi.cy < 40 || bi.cy > 835 || bi.cx < 16 || bi.cx > 374) { await page.waitForTimeout(100); continue; }
        await page.evaluate(() => { window.__flySeen = 0; });
        await page.touchscreen.tap(bi.cx, bi.cy);
        await page.waitForTimeout(450);
        const res = await page.evaluate(() => ({ active: window.__beaguDwellBall.state().active, flySeen: window.__flySeen, pop: !!document.querySelector('.beagu-db-pop'), caughtCls: !!document.querySelector('.beagu-db-ball.is-caught') || !document.querySelector('.beagu-db-ball'), toast: (document.querySelector('.beagu-db-toast') || {}).textContent || '' }));
        if (!res.active) { caught = true; info = res; }
      }
      ok('C 위젯 없는 index.html: 폴백 — 비행 요소 없음(flySeen 0) · 제자리 팡(+1 팝)·토스트·적립 1회', caught && info.flySeen === 0 && info.pop && info.toast === '배구공 획득!' && awards.length === 1 && errors.length === 0, { info, awards: awards.length, errors });
      await context.close();
    }

    console.log('PASS: v2.02.44 dwell scroll-ride + fly-to-widget browser (' + total + ' checks)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
