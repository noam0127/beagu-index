'use strict';
/* v20270101-gamefun · 별빛교직·볼리 토스 "더 재밌게" 브라우저 검증
 * 실제 Chromium · 후보 파일 그대로 · 요청은 모두 가로채 fixture 만 쓴다(배포 서버 안 씀).
 *   - 볼리 토스 390/1440: 코트 장식 · 효과음 토글 · PERFECT/GOOD 판정 · 콤보 · 10토스 마일스톤
 *     · 종료 화면(최고 콤보/PERFECT/다음 목표/지난 판 대비) · 다시 하기 초기화 · 레이아웃/오류 0
 *   - 별빛교직 390/1440(수동 프레임): 1장 배너 · 스침/보너스 피드백 · 피격 흔들림 · 결과 통계/새 최고점 강조
 * GAMEFUN_SHOTS=/경로 를 주면 대표 장면 스크린샷을 저장한다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = 'http://gamefun.invalid';
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const SHOTS = process.env.GAMEFUN_SHOTS || '';
let passed = 0;
const check = (name, cond, detail) => { assert.ok(cond, name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); passed += 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function setupContext(browser, { width, height, manual, extra }) {
  const touch = width <= 600;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: touch ? 2 : 1, hasTouch: touch, isMobile: touch });
  await context.addInitScript(({ touch, manual }) => {
    if (location.origin !== 'http://gamefun.invalid') return;
    localStorage.setItem('beagu-level-session-v1', 'a'.repeat(64));
    try { localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true, reason: 'fixture' })); } catch (e) {}
    if (manual) {
      let api;
      Object.defineProperty(window, 'TeacherSemester', { get: () => api, set: real => { api = { ...real, create(...args) { const g = real.create(...args); window.matchState = g; return g; } }; } });
      const raf = window.requestAnimationFrame.bind(window);
      let step; let now = 0;
      window.requestAnimationFrame = fn => { if (fn.name === 'tick') { step = fn; return -1; } return raf(fn); };
      window.advance = (ms, dt = 1000 / 60) => { const end = now + ms; while (now + 1e-6 < end) { now = Math.min(end, now + dt); step(now); } };
    }
  }, { touch, manual: !!manual });
  await context.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.hostname.endsWith('supabase.co')) {
      const headers = { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type,x-beagu-session', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'content-type': 'application/json' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (url.pathname.endsWith('/beagu-level-api')) {
        let body = {}; try { body = req.postDataJSON() || {}; } catch (e) {}
        if (body.action === 'verify') return route.fulfill({ status: 200, headers, body: JSON.stringify({ level: 2, provisional: false }) });
        return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true }) });
      }
      if (url.pathname.endsWith('/arcade-leaderboard')) {
        if (url.searchParams.get('school_rank_snapshot') === '1') return route.fulfill({ status: 200, headers, body: JSON.stringify({ categories: {} }) });
        if (url.searchParams.has('schools')) return route.fulfill({ status: 200, headers, body: JSON.stringify({ schools: [{ school_id: '7003915', school_name: '검증초등학교', sido_standard: '부산' }] }) });
        if (url.searchParams.has('school_id')) return route.fulfill({ status: 200, headers, body: JSON.stringify({ school: { school_id: url.searchParams.get('school_id'), school_name: '검증초등학교', region: '부산', eligible: true, difficulty: 'normal', missing_years: [], available_years: [2025], source_year: 2025 } }) });
        return route.fulfill({ status: 400, headers, body: JSON.stringify({ error: 'invalid_game' }) });
      }
      return route.fulfill({ status: 404, headers, body: '{}' });
    }
    if (url.origin === 'https://cdn.jsdelivr.net' && url.pathname.includes('supabase')) return route.fulfill({ contentType: mime['.js'], body: `window.supabase={createClient(){return {functions:{invoke:async(name,{body}={})=>({data:body&&body.action==='visit'?{today:1,month:2,total:3}:{ok:true},error:null})},rpc:async()=>({data:[],error:null})}}};` });
    if (url.origin !== origin) return route.fulfill({ status: 200, contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/plain', body: '' });
    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (!relative || relative.includes('..')) return route.abort();
    try { return route.fulfill({ status: 200, contentType: mime[path.extname(relative)] || 'application/octet-stream', body: await fs.readFile(path.join(process.cwd(), relative)) }); }
    catch { return route.fulfill({ status: 404, body: '' }); }
  });
  return context;
}

async function bolly(browser, width) {
  const height = width === 390 ? 844 : 900;
  const touch = width <= 600;
  const context = await setupContext(browser, { width, height });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = async (name) => { if (!SHOTS) return; await fs.mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

  await page.goto(origin + '/teacher-bolly-toss.html');
  // 2027-01-01 입장 통일: 게임 전 화면에서 학교 없이 연습하기로 바로 시작한다(자동 팝업 없음).
  await page.waitForSelector('#teacher-bolly-toss-protected:not([hidden]) #btfStart:not([hidden])', { timeout: 15000 });
  await page.waitForSelector('#btfStart #btfSchoolPicker.arcade-school-picker .arcade-school-input', { timeout: 8000 });
  await page.locator('#btfStartPractice').click();
  await page.waitForSelector('#teacher-bolly-toss-protected:not([hidden]) .toss-arena', { timeout: 15000 });
  await sleep(300);

  const layout = await page.evaluate(() => {
    const r = (sel) => document.querySelector(sel).getBoundingClientRect();
    const sound = document.getElementById('btfSound');
    return {
      vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth,
      stage: r('.toss-stage'), bar: r('.btf-bar'), court: !!document.querySelector('.btf-court svg'),
      soundPressed: sound.getAttribute('aria-pressed'), soundLabel: sound.getAttribute('aria-label'), soundText: sound.textContent,
      soundBox: r('#btfSound'),
    };
  });
  check(`볼리 ${width}: 새 코트 장식 SVG`, layout.court === true);
  check(`볼리 ${width}: 효과음 칩 초기 상태 🔊`, layout.soundPressed === 'true' && layout.soundLabel === '효과음 끄기' && layout.soundBox.width >= 30 && layout.soundBox.height >= 30, layout);
  check(`볼리 ${width}: 플레이 영역 유지(${(layout.stage.height / layout.vh * 100).toFixed(1)}%) · 가로 넘침 0 · 상단바 ≤ 60`, layout.stage.height / layout.vh >= (touch ? 0.65 : 0.6) && layout.scrollW <= layout.vw + 1 && layout.bar.height <= 60);

  // 효과음 토글 → 저장 → 다시 켜기
  await page.locator('#btfSound').click();
  let snd = await page.evaluate(() => ({ pressed: document.getElementById('btfSound').getAttribute('aria-pressed'), stored: localStorage.getItem('beagu-bolly-toss-sound-v1'), text: document.getElementById('btfSound').textContent }));
  check(`볼리 ${width}: 효과음 끄기 → aria-pressed=false · localStorage 0 · 🔇`, snd.pressed === 'false' && snd.stored === '0' && snd.text === '🔇', snd);
  await page.locator('#btfSound').click();
  snd = await page.evaluate(() => ({ pressed: document.getElementById('btfSound').getAttribute('aria-pressed'), stored: localStorage.getItem('beagu-bolly-toss-sound-v1'), text: document.getElementById('btfSound').textContent }));
  check(`볼리 ${width}: 효과음 다시 켜기 → aria-pressed=true · localStorage 1 · 🔊`, snd.pressed === 'true' && snd.stored === '1' && snd.text === '🔊', snd);

  const state = () => page.evaluate(() => document.querySelector('.toss-arena').beaguToss.getState());
  const bump = async () => {
    const b = await page.locator('.toss-ball').boundingBox();
    if (touch) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  };
  const judgeInfo = () => page.evaluate(() => {
    const j = document.querySelector('.toss-judge');
    const c = document.querySelector('.toss-combo');
    const m = document.querySelector('.toss-milestone');
    return { judge: j ? { text: j.textContent, kind: j.dataset.kind, show: j.classList.contains('is-show') } : null,
      combo: c ? { text: c.textContent, show: c.classList.contains('is-show') } : null,
      milestone: m ? { text: m.textContent, show: m.classList.contains('is-show') } : null,
      burst: document.querySelectorAll('.toss-burst i').length };
  });
  const waitSweet = async () => {
    for (let i = 0; i < 120; i++) {
      const st = await state(); const b = st.balls[0];
      if (!b || st.state !== 'live') return false;
      if (b.y >= st.floorY * 0.6 && b.vy > 0) return true;
      await sleep(25);
    }
    return false;
  };

  await bump();
  let st = await state();
  check(`볼리 ${width}: 첫 타격 — hits 1 · combo 1 · 판정 없음`, st.hits === 1 && st.combo === 1 && st.judgment === '' && st.perfects === 0);
  await bump();
  st = await state(); let ui = await judgeInfo();
  check(`볼리 ${width}: 천장 근처 빠른 타격 = GOOD · 2콤보 표시`, st.judgment === 'good' && st.perfects === 0 && st.combo === 2 && ui.judge && ui.judge.text === 'GOOD' && ui.judge.kind === 'good' && ui.combo && ui.combo.show && ui.combo.text.includes('2콤보'), { st: st.judgment, ui });
  check(`볼리 ${width}: 아래쪽 받아내기 대기`, await waitSweet() === true);
  await bump();
  st = await state(); ui = await judgeInfo();
  check(`볼리 ${width}: 아래쪽 받아내면 PERFECT`, st.judgment === 'perfect' && st.perfects === 1 && st.hits === 3 && ui.judge && ui.judge.text === 'PERFECT!' && ui.judge.kind === 'perfect', { j: st.judgment, ui });
  while (st.hits < 10) {
    await waitSweet();
    await bump();
    st = await state();
    await sleep(40);
  }
  ui = await judgeInfo();
  check(`볼리 ${width}: 10토스 마일스톤 — 문구·표시·파티클·콤보 10`, ui.milestone && ui.milestone.show && ui.milestone.text.includes('10토스 돌파!') && ui.burst === 14 && st.bestCombo === 10 && st.combo === 10, ui);
  await shot(`btf-${width}-mid`);
  // 놓쳐서 한 판 종료
  await page.waitForSelector('#btfEndDlg[open]', { timeout: 20000 });
  await sleep(200);
  const end1 = await page.evaluate(() => ({
    score: document.getElementById('btfEndScore').textContent,
    meta: document.getElementById('btfEndMeta').textContent,
    tip: document.getElementById('btfEndTip').textContent,
    last: JSON.parse(localStorage.getItem('beagu-bolly-toss-last-v1') || 'null'),
  }));
  check(`볼리 ${width}: 종료 화면 — 점수 10 · 최고 콤보 10 · PERFECT 표시`, end1.score === '10' && end1.meta.includes('최고 콤보 10') && /PERFECT \d+/.test(end1.meta), end1);
  check(`볼리 ${width}: 종료 팁 — 동메달까지 10토스 · 직전 판 저장`, end1.tip.includes('동메달까지 10토스') && end1.last && end1.last.hits === 10, end1);
  await shot(`btf-${width}-end`);
  // 다시 하기 → 새 판(초기화)
  await page.locator('#btfAgain').click();
  await page.waitForSelector('#btfEndDlg', { state: 'hidden' });
  await sleep(300);
  st = await state();
  check(`볼리 ${width}: 다시 하기 — 토스 0 · 콤보 0 · PERFECT 0`, st.state === 'ready' && st.hits === 0 && st.combo === 0 && st.perfects === 0 && st.bestCombo === 0);
  // 두 번째 판(2토스) → 지난 판 대비 팁
  await bump(); await sleep(120); await bump();
  await page.waitForSelector('#btfEndDlg[open]', { timeout: 20000 });
  const end2 = await page.evaluate(() => ({ score: document.getElementById('btfEndScore').textContent, tip: document.getElementById('btfEndTip').textContent }));
  check(`볼리 ${width}: 두 번째 판 — 지난 판 대비(-8토스) · 다음 목표(동메달까지 18토스)`, end2.score === '2' && end2.tip.includes('지난 판보다 8토스 아쉬워요') && end2.tip.includes('동메달까지 18토스'), end2);
  check(`볼리 ${width}: 콘솔/페이지 오류 0`, errors.length === 0, errors);
  await context.close();
}

async function stars(browser, width) {
  const height = width === 390 ? 844 : 900;
  const context = await setupContext(browser, { width, height, manual: true });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const shot = async (name) => { if (!SHOTS) return; await fs.mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

  await page.goto(origin + '/teacher-run.html?school_id=7003915');
  await page.locator('#semester-entry').waitFor({ timeout: 15000 });
  await sleep(1100);
  await page.locator('#semester-entry').click();
  await page.locator('[data-id="go"]').waitFor({ timeout: 8000 });
  await page.evaluate(() => localStorage.setItem('beagu.teacher.semester.v2.normal', '100'));
  await sleep(200);
  await page.locator('[data-id="go"]').click();
  await sleep(150);
  await page.evaluate(() => advance(700, 50));
  let banner = await page.evaluate(() => ({ t: matchState.s.time, banner: matchState.s.banner }));
  check(`별빛 ${width}: 새 학기 시작 배너(01 · 새 학기)`, !!banner.banner && banner.banner.kind === 'chapter' && banner.banner.title.includes('새 학기'), banner);
  await shot(`stars-${width}-chapter`);
  // 스침 피드백: 12연속 스침까지 (보너스/방어막 fx · bestChain)
  const graze = await page.evaluate(() => {
    const g = matchState, HZ = 60;
    let guard = 0; const kinds = new Set();
    while (!g.s.done && guard++ < 8000) {
      const x = g.path((g.s.tick + 1) / HZ) + 25 - 3 * g.s.rank;
      g.step(x - g.s.x, 0);
      for (const f of g.s.fx) kinds.add(f.kind);
      if (g.s.fx.some(f => f.kind === 'shield' || f.kind === 'bonus')) break;
    }
    return { kinds: [...kinds], bestChain: g.s.bestChain, graze: g.s.graze, tick: g.s.tick, fx: g.s.fx.map(f => f.kind + ':' + f.text) };
  });
  await page.evaluate(() => advance(50, 50));
  await shot(`stars-${width}-graze`);
  check(`별빛 ${width}: 스침 피드백(+12) · 12연속 보상(방어막/보너스) · bestChain 12`, graze.kinds.includes('graze') && (graze.kinds.includes('shield') || graze.kinds.includes('bonus')) && graze.bestChain >= 12 && graze.fx.length <= 16, graze);
  // 피격: 가만히 있어 맞으면 -23 · shake · hit fx
  const hit = await page.evaluate(() => {
    const g = matchState;
    let guard = 0;
    while (!g.s.done && !g.s.fx.some(f => f.kind === 'hit') && guard++ < 4000) g.step(0, 0);
    return { hit: g.s.fx.find(f => f.kind === 'hit'), shake: g.s.shake, hits: g.s.hits, chain: g.s.chain };
  });
  await page.evaluate(() => advance(30, 30));
  await shot(`stars-${width}-hit`);
  check(`별빛 ${width}: 피격 피드백(-23) · 화면 흔들림 · 연속 초기화`, !!hit.hit && hit.hit.text === '-23' && hit.shake > 0 && hit.hits >= 1 && hit.chain === 0, hit);
  // 결과 화면까지
  await page.evaluate(() => { const g = matchState; let guard = 0; while (!g.s.done && guard++ < 12000) advance(100, 100); });
  await sleep(250);
  const res = await page.evaluate(() => ({
    title: document.getElementById('term-title').textContent,
    desc: document.querySelector('#semester [data-id="desc"]').textContent,
    newbest: document.querySelector('#semester').classList.contains('term-newbest'),
    score: matchState.s.score, graze: matchState.s.graze, bestChain: matchState.s.bestChain,
    stored: localStorage.getItem('beagu.teacher.semester.v2.normal'),
  }));
  await shot(`stars-${width}-result`);
  check(`별빛 ${width}: 결과 통계 줄(스침·연속 스침 최고)`, res.desc.includes('스침 ' + res.graze + '번') && res.desc.includes('연속 스침 최고 ' + res.bestChain) && res.desc.includes('공식 순위·보상 제외'), res);
  check(`별빛 ${width}: 새 최고점 강조(term-newbest) · 저장`, res.newbest === true && Number(res.stored) === res.score && res.desc.includes('새 최고점'), res);
  check(`별빛 ${width}: 콘솔/페이지 오류 0`, errors.length === 0, errors);
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    for (const width of [390, 1440]) { await bolly(browser, width); await stars(browser, width); }
    console.log('PASS v20270101-gamefun browser (' + passed + ' checks)');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
