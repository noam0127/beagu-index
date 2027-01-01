'use strict';
/* v20270101-gameentry · 세 게임 입장 통일 브라우저 검증 (실제 Chromium · 요청은 모두 가로채 fixture)
 * 공개된 3게임(선생님배구 1.0 · 험난한 교직생활/별빛교직 · 볼리 토스)이
 * 「공용 학교 선택기(인라인) → 고른 학교·난이도 표시 → 「▶ 이 학교로 시작」 → 시작」 순서로 같다.
 *  390 / 1440px · 미선택 / 선택 / 비적격 / 저장된 학교(?school_id=) · 가로 넘침 0 · 콘솔 오류 0
 */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const origin = 'https://baeguindex.com';
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const SHOTS = process.env.GAMEENTRY_SHOTS || '';
let passed = 0;
const check = (name, cond, detail) => { assert.ok(cond, name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); passed += 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SCHOOL = { school_id: '7003915', school_name: '검증초등학교', region: '부산', sido_standard: '부산', eligible: true, difficulty: 'hard' };
const MISSING = { school_id: '7003999', school_name: '미참여초등학교', region: '부산', sido_standard: '부산', eligible: false, difficulty: null };

async function newContext(browser, width) {
  const touch = width <= 600;
  const context = await browser.newContext({ viewport: { width, height: touch ? 844 : 900 }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  await context.addInitScript(() => {
    if (location.origin !== 'https://baeguindex.com') return;
    try {
      localStorage.setItem('beagu-level-session-v1', 'a'.repeat(64));
      localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true, reason: 'fixture' }));
    } catch (e) {}
  });
  const lobbyCalls = [];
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
      if (url.hostname === 'cdn.jsdelivr.net' || url.pathname.includes('supabase-js')) {
        return route.fulfill({ status: 200, contentType: mime['.js'], headers, body: `window.supabase={createClient(){return {functions:{invoke:async()=>({data:{ok:true},error:null})},rpc:async()=>({data:[],error:null}),auth:{getSession:async()=>({data:{session:null}})}};}};` });
      }
      if (url.pathname.endsWith('/beagu-level-api')) {
        let body = {}; try { body = req.postDataJSON() || {}; } catch (e) {}
        if (body.action === 'verify') return route.fulfill({ status: 200, headers, body: JSON.stringify({ level: 2, provisional: false }) });
        return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true }) });
      }
      if (url.pathname.endsWith('/arcade-leaderboard')) {
        let body = {}; try { body = req.postDataJSON() || {}; } catch (e) {}
        const find = (id) => (id === MISSING.school_id ? MISSING : id === SCHOOL.school_id ? SCHOOL : null);
        if (url.searchParams.get('duel_lobby') === '1') {
          lobbyCalls.push(body.action);
          if (body.action === 'session') return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true, token: 'a'.repeat(48) }) });
          if (body.action === 'school') return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true, schoolName: SCHOOL.school_name, room: null }) });
          if (body.action === 'resume') return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true, schoolName: SCHOOL.school_name, room: null }) });
          return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true }) });
        }
        if (url.searchParams.get('school_rank_snapshot') === '1') return route.fulfill({ status: 200, headers, body: JSON.stringify({ categories: {} }) });
        if (url.searchParams.has('schools')) return route.fulfill({ status: 200, headers, body: JSON.stringify({ schools: [SCHOOL, MISSING] }) });
        if (url.searchParams.has('recommend')) return route.fulfill({ status: 200, headers, body: JSON.stringify({ school: SCHOOL }) });
        if (url.searchParams.has('school_id')) return route.fulfill({ status: 200, headers, body: JSON.stringify({ school: find(url.searchParams.get('school_id')) }) });
        if (req.method() === 'POST' && body.action === 'start') return route.fulfill({ status: 200, headers, body: JSON.stringify({ session: '11111111-1111-4111-8111-111111111111', school: SCHOOL }) });
        if (req.method() === 'POST' && body.action === 'submit') return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true, score: 100, recorded: true, rank: 1, duelMultiplier: 1 }) });
        if (req.method() === 'POST') return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true }) });
        return route.fulfill({ status: 200, headers, body: JSON.stringify({ top10: [], fastestTop10: [] }) });
      }
      return route.fulfill({ status: 200, headers, body: JSON.stringify({ ok: true, data: [] }) });
    }
    return route.fulfill({ status: 200, contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/plain', body: '' });
  });
  return { context, lobbyCalls };
}

async function open(browser, width, url) {
  const { context, lobbyCalls } = await newContext(browser, width);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(origin + url);
  return { page, errors, lobbyCalls, context };
}
const shot = async (page, name) => { if (!SHOTS) return; await fs.mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const pickSchool = async (page, scope = '') => {
  await page.locator(scope + ' .arcade-school-input').fill('검증');
  await page.waitForSelector(scope + ' .arcade-school-option');
  await page.locator(scope + ' .arcade-school-option').first().click();
  await sleep(450);
};

async function solo(browser, width) {
  // 미선택 → 선택 → 시작
  let { page, errors, context } = await open(browser, width, '/teacher-volleyball.html');
  await page.waitForSelector('#volley-ready-overlay:not([hidden])');
  await page.waitForSelector('.arcade-school-input');
  let s = await page.evaluate(() => ({ btn: document.getElementById('volley-school-choose').textContent, detail: document.getElementById('volley-ready-detail').textContent, start: document.getElementById('start').textContent, disabled: document.getElementById('start').disabled }));
  check(`배구 ${width}: 미선택 — 「🏫 학교 선택하기」· 난이도 안내(학교가 정한다)`, s.btn === '🏫 학교 선택하기' && s.detail === '게임 난이도는 고른 학교가 정합니다.' && s.start === '🏫 학교 선택하기' && s.disabled === true, s);
  check(`배구 ${width}: 입장 화면 가로 넘침 0`, await overflow(page));
  await shot(page, `solo-${width}-empty`);
  await pickSchool(page);
  s = await page.evaluate(() => ({ title: document.getElementById('volley-ready-title').textContent, btn: document.getElementById('volley-school-choose').textContent, detail: document.getElementById('volley-ready-detail').textContent, start: document.getElementById('start').textContent, disabled: document.getElementById('start').disabled, status: document.querySelector('.arcade-school-status').textContent }));
  check(`배구 ${width}: 선택 — 학교명·난이도 표시 · 「▶ 이 학교로 시작」 활성`, s.title === '검증초등학교' && s.btn === '▶ 이 학교로 시작' && s.detail.includes('게임 난이도 HARD') && s.start === '▶ 이 학교로 시작' && s.disabled === false && /검증초등학교 · 게임 난이도 HARD/.test(s.status), s);
  await shot(page, `solo-${width}-chosen`);
  await page.locator('#volley-school-choose').click();
  await page.waitForFunction(() => document.getElementById('start').textContent.includes('여기까지 기록'));
  check(`배구 ${width}: 「▶ 이 학교로 시작」 → 경기 시작`, await page.evaluate(() => document.getElementById('volley-ready-overlay').hidden));
  check(`배구 ${width}: 콘솔/페이지 오류 0`, errors.length === 0, errors);
  await context.close();

  // 비적격 — 「🏫 다른 학교 검색」 + 「2026년 조사 참여 후 시작 가능」
  ({ page, errors, context } = await open(browser, width, '/teacher-volleyball.html?school_id=7003999'));
  await page.waitForFunction(() => document.getElementById('volley-school-choose').textContent === '🏫 다른 학교 검색');
  s = await page.evaluate(() => ({ btn: document.getElementById('volley-school-choose').textContent, detail: document.getElementById('volley-ready-detail').textContent, disabled: document.getElementById('start').disabled }));
  check(`배구 ${width}: 비적격 — 「🏫 다른 학교 검색」·「2026년 조사 참여 후 시작 가능」·시작 잠금`, s.btn === '🏫 다른 학교 검색' && s.detail === '2026년 조사 참여 후 시작 가능' && s.disabled === true, s);
  await page.locator('#volley-school-choose').click();
  await sleep(250);
  check(`배구 ${width}: 「다른 학교 검색」 → 검색칸 비움`, await page.evaluate(() => document.querySelector('.arcade-school-input').value === '' && document.getElementById('start').disabled === true));
  await context.close();

  // ?school_id= 저장된 학교 → 검색 없이 시작 버튼 활성
  ({ page, errors, context } = await open(browser, width, '/teacher-volleyball.html?school_id=7003915'));
  await page.waitForFunction(() => document.getElementById('volley-school-choose').textContent === '▶ 이 학교로 시작' && !document.getElementById('start').disabled);
  check(`배구 ${width}: ?school_id= 복원 → 바로 「▶ 이 학교로 시작」`, await page.evaluate(() => document.getElementById('volley-ready-title').textContent === '검증초등학교'));
  await context.close();
}

async function run(browser, width) {
  let { page, errors, context } = await open(browser, width, '/teacher-run.html');
  await page.waitForSelector('#teacher-run-protected:not([hidden]) #overlay:not([hidden])');
  let s = await page.evaluate(() => ({ first: document.querySelector('#choices button')?.textContent || '', desc: document.getElementById('overlayDesc').textContent, semester: document.getElementById('semester-entry')?.textContent || null }));
  check(`런 ${width}: 미선택 — 「🏫 학교 선택하기」· 난이도 안내(학교가 정한다)`, s.first === '🏫 학교 선택하기' && s.desc === '게임 난이도는 고른 학교가 정합니다.' && s.semester === null, s);
  check(`런 ${width}: 입장 화면 가로 넘침 0`, await overflow(page));
  await shot(page, `run-${width}-empty`);
  await pickSchool(page);
  await page.waitForSelector('#semester-entry');
  s = await page.evaluate(() => ({ primary: document.getElementById('semester-entry').innerText.replace(/\s+/g, ' ').trim(), classic: document.getElementById('classic-entry')?.innerText.trim(), desc: document.getElementById('overlayDesc').textContent }));
  check(`런 ${width}: 선택 — 주 버튼 「▶ 이 학교로 시작」(별빛교직 최신) · 기존 티쳐런은 작은 보조 링크`, s.primary.includes('▶ 이 학교로 시작') && s.primary.includes('별빛교직') && s.classic === '기존 티쳐런으로 놀기' && s.desc === '검증초등학교 · HARD', s);
  await shot(page, `run-${width}-chosen`);
  await page.locator('#semester-entry').click();
  await page.waitForSelector('#semester', { timeout: 6000 });
  check(`런 ${width}: 주 버튼 → 별빛교직 시작`, (await page.title()).includes('별빛교직'));
  check(`런 ${width}: 콘솔/페이지 오류 0`, errors.length === 0, errors);
  await context.close();

  // 기존 티쳐런(작은 보조 링크) → 기존 게임 시작
  ({ page, errors, context } = await open(browser, width, '/teacher-run.html?school_id=7003915'));
  await page.waitForSelector('#classic-entry');
  await page.locator('#classic-entry').click();
  await page.waitForFunction(() => document.title === '험난한 교직생활 — 정년까지 살아남아라 | 배구지수' && !document.getElementById('overlay').hidden === false || document.title === '험난한 교직생활 — 정년까지 살아남아라 | 배구지수');
  await sleep(200);
  check(`런 ${width}: 「기존 티쳐런으로 놀기」 → 기존 게임(제목·일시정지 사용 가능)`, await page.evaluate(() => document.title === '험난한 교직생활 — 정년까지 살아남아라 | 배구지수' && document.getElementById('overlay').hidden === true && !document.getElementById('pause').hidden));
  await context.close();

  // 비적격
  ({ page, errors, context } = await open(browser, width, '/teacher-run.html?school_id=7003999'));
  await page.waitForFunction(() => document.querySelector('#choices button')?.textContent === '🏫 다른 학교 검색');
  s = await page.evaluate(() => ({ first: document.querySelector('#choices button').textContent, desc: document.getElementById('overlayDesc').textContent }));
  check(`런 ${width}: 비적격 — 「🏫 다른 학교 검색」·「2026년 조사 참여 후 시작 가능」`, s.first === '🏫 다른 학교 검색' && s.desc === '2026년 조사 참여 후 시작 가능', s);
  await page.locator('#choices button').first().click();
  await sleep(250);
  check(`런 ${width}: 「다른 학교 검색」 → 검색칸 비움`, await page.evaluate(() => document.querySelector('.arcade-school-input').value === ''));
  await context.close();
}

async function duel(browser, width) {
  let { page, errors, lobbyCalls, context } = await open(browser, width, '/teacher-volleyball-duel.html');
  await page.waitForSelector('#duel-surface:not([hidden])');
  await page.waitForSelector('.arcade-school-input');
  let s = await page.evaluate(() => ({ lobbyHidden: document.getElementById('lobby').hidden, startHidden: document.getElementById('duel-start-panel').hidden, btn: document.getElementById('duel-start-btn').textContent, detail: document.getElementById('duel-start-detail').textContent, stopHidden: document.getElementById('stop').hidden, dialog: document.getElementById('btfSchoolDlg') ? 'present' : 'none' }));
  check(`대결 ${width}: 시작 전 — 인라인 선택기 + 「🏫 학교 선택하기」, 로비 숨김·난이도 안내`, s.lobbyHidden === true && s.startHidden === false && s.btn === '🏫 학교 선택하기' && s.detail === '게임 난이도는 고른 학교가 정합니다.' && s.stopHidden === true, s);
  check(`대결 ${width}: 입장 화면 가로 넘침 0`, await overflow(page));
  await shot(page, `duel-${width}-empty`);
  await pickSchool(page);
  s = await page.evaluate(() => ({ lobbyHidden: document.getElementById('lobby').hidden, btn: document.getElementById('duel-start-btn').textContent, detail: document.getElementById('duel-start-detail').textContent }));
  check(`대결 ${width}: 선택만으로는 로비로 넘어가지 않는다 — 「▶ 이 학교로 시작」·학교·난이도 표시`, s.lobbyHidden === true && s.btn === '▶ 이 학교로 시작' && s.detail === '검증초등학교 · 게임 난이도 HARD' && lobbyCalls.length === 0, { s, lobbyCalls });
  await shot(page, `duel-${width}-chosen`);
  await page.locator('#duel-start-btn').click();
  await page.waitForSelector('#lobby:not([hidden])');
  s = await page.evaluate(() => ({ startHidden: document.getElementById('duel-start-panel').hidden, lobbyText: document.getElementById('lobby').innerText, stopHidden: document.getElementById('stop').hidden }));
  check(`대결 ${width}: 「▶ 이 학교로 시작」 → 로비(어떤 상대와 대결할까요?) 열림 · 시작 패널 숨김`, s.startHidden === true && s.lobbyText.includes('어떤 상대와 대결할까요?') && s.stopHidden === false && lobbyCalls.includes('school'), { s, lobbyCalls });
  check(`대결 ${width}: 콘솔/페이지 오류 0`, errors.length === 0, errors);
  await context.close();

  // ?school_id= 저장된 학교 → 시작 버튼 활성(자동 로비 진입 아님)
  ({ page, errors, lobbyCalls, context } = await open(browser, width, '/teacher-volleyball-duel.html?school_id=7003915'));
  await page.waitForFunction(() => document.getElementById('duel-start-btn').textContent === '▶ 이 학교로 시작');
  s = await page.evaluate(() => ({ lobbyHidden: document.getElementById('lobby').hidden, detail: document.getElementById('duel-start-detail').textContent }));
  check(`대결 ${width}: ?school_id= 복원 → 시작 버튼 활성 · 로비는 시작 전까지 숨김`, s.lobbyHidden === true && s.detail === '검증초등학교 · 게임 난이도 HARD', s);
  await context.close();

  // 비적격
  ({ page, errors, lobbyCalls, context } = await open(browser, width, '/teacher-volleyball-duel.html?school_id=7003999'));
  await page.waitForFunction(() => document.getElementById('duel-start-btn').textContent === '🏫 다른 학교 검색');
  s = await page.evaluate(() => ({ btn: document.getElementById('duel-start-btn').textContent, detail: document.getElementById('duel-start-detail').textContent }));
  check(`대결 ${width}: 비적격 — 「🏫 다른 학교 검색」·「2026년 조사 참여 후 시작 가능」`, s.btn === '🏫 다른 학교 검색' && s.detail === '2026년 조사 참여 후 시작 가능', s);
  await page.locator('#duel-start-btn').click();
  await sleep(250);
  check(`대결 ${width}: 「다른 학교 검색」 → 검색칸 비움`, await page.evaluate(() => document.querySelector('.arcade-school-input').value === ''));
  await context.close();
}

async function bolly(browser, width) {
  let { page, errors, context } = await open(browser, width, '/teacher-bolly-toss.html');
  await page.waitForSelector('#teacher-bolly-toss-protected:not([hidden]) #btfStart:not([hidden])', { timeout: 15000 });
  await page.waitForSelector('#btfStart .arcade-school-input', { timeout: 8000 });
  await sleep(600);
  let s = await page.evaluate(() => ({ arena: !!document.querySelector('.toss-arena'), gameHidden: document.getElementById('btfGame').hidden, btn: document.getElementById('btfStartBtn').textContent, detail: document.getElementById('btfStartDetail').textContent, practice: document.getElementById('btfStartPractice').textContent, dialog: document.getElementById('btfSchoolDlg').open, time: document.getElementById('btfTime').textContent }));
  check(`볼리 ${width}: 시작 전 — 인라인 선택기·「🏫 학교 선택하기」·「🏫 학교 없이 연습하기」·난이도 안내, 공·타이머 없음`, s.gameHidden === true && s.arena === false && s.btn === '🏫 학교 선택하기' && s.detail === '게임 난이도는 고른 학교가 정합니다.' && s.practice === '🏫 학교 없이 연습하기' && s.dialog === false && s.time === '0.0', s);
  check(`볼리 ${width}: 입장 화면 가로 넘침 0`, await overflow(page));
  await shot(page, `bolly-${width}-empty`);
  // 저장된 학교 복원 → 「▶ 이 학교로 시작」 활성 → 시작하면 학교·난이도 반영
  await page.goto(origin + '/teacher-bolly-toss.html?school_id=7003915');
  await page.waitForSelector('#teacher-bolly-toss-protected:not([hidden]) #btfStart:not([hidden])', { timeout: 15000 });
  await page.waitForFunction(() => document.getElementById('btfStartBtn').textContent === '▶ 이 학교로 시작');
  s = await page.evaluate(() => ({ detail: document.getElementById('btfStartDetail').textContent, diff: document.getElementById('btfDiffBtn').textContent, arena: !!document.querySelector('.toss-arena') }));
  check(`볼리 ${width}: ?school_id= 복원 → 「▶ 이 학교로 시작」·학교 난이도 표시·아직 시작 전`, s.detail === '검증초등학교 · 게임 난이도 HARD' && s.diff === '어려움' && s.arena === false, s);
  await shot(page, `bolly-${width}-chosen`);
  await page.locator('#btfStartBtn').click();
  await page.waitForSelector('.toss-arena', { timeout: 8000 });
  await sleep(250);
  s = await page.evaluate(() => ({ startHidden: document.getElementById('btfStart').hidden, state: document.querySelector('.toss-arena').beaguToss.getState().state, difficulty: document.querySelector('.toss-arena').beaguToss.getState().difficulty, school: document.getElementById('btfSchoolName').textContent }));
  check(`볼리 ${width}: 「▶ 이 학교로 시작」 → 게임 시작(학교·어려움 난이도 반영)`, s.startHidden === true && s.state === 'ready' && s.difficulty === 'hard' && s.school === '검증초등학교', s);
  check(`볼리 ${width}: 콘솔/페이지 오류 0`, errors.length === 0, errors);
  await context.close();

  // 학교 없이 연습하기
  ({ page, errors, context } = await open(browser, width, '/teacher-bolly-toss.html'));
  await page.waitForSelector('#btfStart:not([hidden]) .arcade-school-input', { timeout: 15000 });
  await page.locator('#btfStartPractice').click();
  await page.waitForSelector('.toss-arena', { timeout: 8000 });
  await sleep(250);
  s = await page.evaluate(() => ({ state: document.querySelector('.toss-arena').beaguToss.getState().state, school: document.getElementById('btfSchoolName').textContent }));
  check(`볼리 ${width}: 「🏫 학교 없이 연습하기」 → 학교 없이 시작`, s.state === 'ready' && s.school === '학교', s);
  await context.close();

  // 비적격
  ({ page, errors, context } = await open(browser, width, '/teacher-bolly-toss.html?school_id=7003999'));
  await page.waitForFunction(() => document.getElementById('btfStartBtn').textContent === '🏫 다른 학교 검색');
  s = await page.evaluate(() => ({ detail: document.getElementById('btfStartDetail').textContent, arena: !!document.querySelector('.toss-arena') }));
  check(`볼리 ${width}: 비적격 — 「🏫 다른 학교 검색」·「2026년 조사 참여 후 시작 가능」`, s.detail === '2026년 조사 참여 후 시작 가능' && s.arena === false, s);
  await page.locator('#btfStartBtn').click();
  await sleep(300);
  check(`볼리 ${width}: 「다른 학교 검색」 → 검색칸 비움`, await page.evaluate(() => document.querySelector('.arcade-school-input').value === ''));
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-gpu'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    for (const width of [390, 1440]) { await solo(browser, width); await run(browser, width); await duel(browser, width); await bolly(browser, width); }
    console.log('PASS v20270101 gameentry browser (' + passed + ' checks)');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
