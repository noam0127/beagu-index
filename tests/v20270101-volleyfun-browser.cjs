'use strict';
/* v20270101-volleyfun · 선생님배구 재미 개선 브라우저 검증 (Chromium · 요청은 모두 가로채 fixture)
 *  - 컴퓨터 대결: 효과음 모듈 로드 · 🔊 상태에 따라 서브 소리(392Hz)가 실제로 합성되는지 · 끄면 조용한지 · 오류 0
 *  - 1:1 대결: 🔊/🔇 토글 버튼 · localStorage 새 키(beagu-volley-duel-sound-v1) 저장·복원 · 렌더러 오류 0
 */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = 'https://baeguindex.com';
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
let passed = 0;
const check = (name, cond, detail) => { assert.ok(cond, name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); passed += 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SCHOOL = { school_id: '7003915', school_name: '검증초등학교', region: '부산', sido_standard: '부산', eligible: true, difficulty: 'hard' };

// 효과음 호출을 기록한다(실제 합성은 volleyfun-contract 의 VM 검증에서 확인). BeaguVolleySfx.create 를 감싼다.
function audioRecorderInit() {
  if (location.origin !== 'https://baeguindex.com') return;
  try {
    localStorage.setItem('beagu-level-session-v1', 'a'.repeat(64));
    localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true, reason: 'fixture' }));
  } catch (e) {}
  if (window.__sfxSpyInstalled) return;
  window.__sfxSpyInstalled = true;
  window.__sfxLog = [];
  let real;
  Object.defineProperty(window, 'BeaguVolleySfx', {
    configurable: true, get() { return real; },
    set(v) {
      real = { STORAGE_KEY: v.STORAGE_KEY, create(opts) {
        const inst = v.create(opts);
        const origPlay = inst.play.bind(inst);
        inst.play = (name) => { const r = origPlay(name); window.__sfxLog.push({ name, enabled: inst.isEnabled(), r }); return r; };
        return inst;
      } };
    }
  });
}

async function newContext(browser, width, init) {
  const context = await browser.newContext({ viewport: { width, height: width <= 600 ? 844 : 900 }, hasTouch: width <= 600 });
  await context.addInitScript(audioRecorderInit);
  if (init) await context.addInitScript(init);
  await context.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.hostname === 'baeguindex.com') {
      const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      if (!rel || rel.includes('..')) return route.abort();
      try { return route.fulfill({ status: 200, contentType: mime[path.extname(rel)] || 'application/octet-stream', body: await fs.readFile(path.join(process.cwd(), rel)) }); }
      catch { return route.fulfill({ status: 404, body: '' }); }
    }
    if (url.hostname.endsWith('supabase.co') || url.hostname === 'cdn.jsdelivr.net') {
      const headers = { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type,x-beagu-session', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'content-type': 'application/json' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (url.hostname === 'cdn.jsdelivr.net') return route.fulfill({ status: 200, contentType: mime['.js'], headers, body: `window.supabase={createClient(){return {functions:{invoke:async()=>({data:{ok:true},error:null})},rpc:async()=>({data:[],error:null}),auth:{getSession:async()=>({data:{session:null}})}};}};` });
      if (url.pathname.endsWith('/beagu-level-api')) return route.fulfill({ status: 200, headers, body: JSON.stringify({ level: 2, provisional: false }) });
      if (url.pathname.endsWith('/arcade-leaderboard')) {
        let body = {}; try { body = req.postDataJSON() || {}; } catch (e) {}
        if (url.searchParams.get('duel_lobby') === '1') {
          if (body.action === 'session') return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true, token: 'a'.repeat(48) }) });
          if (body.action === 'school' || body.action === 'resume') return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true, schoolName: SCHOOL.school_name, room: null }) });
          return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true }) });
        }
        if (url.searchParams.get('school_rank_snapshot') === '1') return route.fulfill({ status: 200, headers, body: JSON.stringify({ categories: {} }) });
        if (url.searchParams.has('schools')) return route.fulfill({ status: 200, headers, body: JSON.stringify({ schools: [SCHOOL] }) });
        if (url.searchParams.has('school_id')) return route.fulfill({ status: 200, headers, body: JSON.stringify({ school: SCHOOL }) });
        if (req.method() === 'POST' && body.action === 'start') return route.fulfill({ status: 200, headers, body: JSON.stringify({ session: '11111111-1111-4111-8111-111111111111', school: SCHOOL }) });
        if (req.method() === 'POST') return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true }) });
        return route.fulfill({ status: 200, headers, body: JSON.stringify({ top10: [], fastestTop10: [] }) });
      }
      return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true, data: [] }) });
    }
    return route.fulfill({ status: 200, contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/plain', body: '' });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return { context, page, errors };
}

async function solo(browser) {
  // 효과음 켬: 시작(서브) → 392Hz 합성 · 스파이크/리시브도 합성 · 페이지 위젯 소리 없음
  let { context, page, errors } = await newContext(browser, 390);
  await page.goto(origin + '/teacher-volleyball.html?school_id=7003915');
  await page.waitForFunction(() => !document.getElementById('start').disabled);
  const loaded = await page.evaluate(() => ({ sfx: typeof window.BeaguVolleySfx?.create === 'function', key: window.BeaguVolleySfx?.STORAGE_KEY, script: [...document.scripts].some((s) => s.src.includes('js/volley-fx-v1.js?v=20270101-volleyfun1')) }));
  check('컴퓨터 대결: 효과음 모듈(BeaguVolleySfx) 로드 · 새 키 20270101-volleyfun1', loaded.sfx === true && loaded.key === 'beagu-volley-duel-sound-v1' && loaded.script === true, loaded);
  await page.locator('#start').click();
  await page.waitForFunction(() => document.getElementById('start').textContent.includes('여기까지 기록'));
  await sleep(400);
  let log = await page.evaluate(() => window.__sfxLog || []);
  check('컴퓨터 대결: 「▶ 이 학교로 시작」 → 같은 효과음 모듈로 서브 소리 호출', log.some((e) => e.name === 'serve' && e.enabled === true && e.r === true), log.slice(0, 8));
  // 공이 바닥에 떨어져 득점/실점이 날 때까지 → 득점/실점 소리가 새로 호출된다
  await page.waitForFunction(() => (window.__sfxLog || []).some((e) => e.name === 'point' || e.name === 'against'), null, { timeout: 12000 });
  log = await page.evaluate(() => window.__sfxLog || []);
  check('컴퓨터 대결: 득점/실점 효과음(point 또는 against) 호출', log.some((e) => e.name === 'point' || e.name === 'against'), log.map((e) => e.name).slice(0, 20));
  // 소리 끄기 → 기존 🔊 상태·저장값
  await page.locator('#sound').click();
  const off = await page.evaluate(() => ({ pressed: document.getElementById('sound').getAttribute('aria-pressed'), stored: localStorage.getItem('teacherVolleyballSoundV1') }));
  check('컴퓨터 대결: 소리 끄면 기존 🔊 상태·저장값 유지', off.pressed === 'false' && off.stored === '0', off);
  check('컴퓨터 대결: 콘솔/페이지 오류 0', errors.length === 0, errors);
  await context.close();

  // 효과음 끔(로컬 저장값 0)으로 시작: 서브 소리 없음
  ({ context, page, errors } = await newContext(browser, 390, () => { try { localStorage.setItem('teacherVolleyballSoundV1', '0'); } catch (e) {} }));
  await page.goto(origin + '/teacher-volleyball.html?school_id=7003915');
  await page.waitForFunction(() => !document.getElementById('start').disabled);
  await page.evaluate(() => { window.__sfxLog = []; });
  await page.locator('#start').click();
  await page.waitForFunction(() => document.getElementById('start').textContent.includes('여기까지 기록'));
  await sleep(500);
  log = await page.evaluate(() => window.__sfxLog || []);
  check('컴퓨터 대결: 소리를 꺼 둔 채 시작하면 효과음이 꺼진 채로 호출된다(enabled=false · 재생 안 함)', log.some((e) => e.name === 'serve') && log.every((e) => e.enabled === false && e.r === false), log.slice(0, 6));
  check('컴퓨터 대결(소리 끔): 콘솔/페이지 오류 0', errors.length === 0, errors);
  await context.close();
}

async function duel(browser) {
  let { context, page, errors } = await newContext(browser, 390);
  await page.goto(origin + '/teacher-volleyball-duel.html?school_id=7003915');
  await page.waitForSelector('#duel-surface:not([hidden])');
  await page.waitForFunction(() => document.getElementById('duel-start-btn').textContent === '▶ 이 학교로 시작');
  let s = await page.evaluate(() => ({ btn: document.getElementById('duel-sound')?.textContent, pressed: document.getElementById('duel-sound')?.getAttribute('aria-pressed'), label: document.getElementById('duel-sound')?.getAttribute('aria-label'), sfx: typeof window.BeaguVolleySfx?.create === 'function', stored: localStorage.getItem('beagu-volley-duel-sound-v1') }));
  check('대결: 🔊 버튼 초기 상태(켬) · 효과음 모듈 로드 · 저장 전 기본 켬', s.btn === '🔊' && s.pressed === 'true' && s.label === '효과음 끄기' && s.sfx === true && s.stored === null, s);
  await page.locator('#duel-sound').click();
  s = await page.evaluate(() => ({ btn: document.getElementById('duel-sound').textContent, pressed: document.getElementById('duel-sound').getAttribute('aria-pressed'), label: document.getElementById('duel-sound').getAttribute('aria-label'), stored: localStorage.getItem('beagu-volley-duel-sound-v1') }));
  check('대결: 🔊 클릭 → 🔇 · aria-pressed=false · localStorage beagu-volley-duel-sound-v1=0', s.btn === '🔇' && s.pressed === 'false' && s.label === '효과음 켜기' && s.stored === '0', s);
  await page.reload();
  await page.waitForSelector('#duel-surface:not([hidden])');
  await page.waitForFunction(() => document.getElementById('duel-start-btn').textContent === '▶ 이 학교로 시작');
  s = await page.evaluate(() => ({ btn: document.getElementById('duel-sound').textContent, pressed: document.getElementById('duel-sound').getAttribute('aria-pressed') }));
  check('대결: 새로고침 뒤에도 끔 상태(🔇) 유지', s.btn === '🔇' && s.pressed === 'false', s);
  await page.locator('#duel-sound').click();
  s = await page.evaluate(() => ({ btn: document.getElementById('duel-sound').textContent, pressed: document.getElementById('duel-sound').getAttribute('aria-pressed'), stored: localStorage.getItem('beagu-volley-duel-sound-v1'), names: (window.__sfxLog || []).map((e) => e.name) }));
  check('대결: 다시 🔊 → 저장값 1 · 토글 확인음 호출', s.btn === '🔊' && s.pressed === 'true' && s.stored === '1' && s.names.includes('toss'), s);
  // 학교 선택 → 시작 → 로비 → 캔버스 렌더(연출 코드 포함)에 오류 없음
  await page.locator('#duel-start-btn').click();
  await page.waitForSelector('#lobby:not([hidden])');
  await sleep(700);
  check('대결: 효과음 토글 뒤에도 로비·코트 렌더 오류 0', errors.length === 0, errors);
  await context.close();

  // 1440px 에서도 버튼·헤더 가로 넘침 0
  ({ context, page, errors } = await newContext(browser, 1440));
  await page.goto(origin + '/teacher-volleyball-duel.html?school_id=7003915');
  await page.waitForSelector('#duel-surface:not([hidden])');
  await page.waitForFunction(() => document.getElementById('duel-start-btn').textContent === '▶ 이 학교로 시작');
  s = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth <= innerWidth + 1, btnVisible: (() => { const r = document.getElementById('duel-sound').getBoundingClientRect(); return r.width >= 36 && r.height >= 32 && r.right <= innerWidth; })() }));
  check('대결 1440: 효과음 버튼 보임 · 가로 넘침 0', s.overflow === true && s.btnVisible === true, s);
  check('대결 1440: 콘솔/페이지 오류 0', errors.length === 0, errors);
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu'] });
  try {
    for (const width of [390]) { await solo(browser, width); await duel(browser, width); }
    console.log('PASS v20270101 volleyfun browser (' + passed + ' checks)');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
