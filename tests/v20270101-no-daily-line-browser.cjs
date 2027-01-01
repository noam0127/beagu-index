'use strict';
/*
 * v2.02.45 로컬 후보(2027-01-01) — 지시 #69158(index.html)·#69343(school-qa.html) 「오늘의 한 줄」 상자 삭제 Playwright 실측.
 *   두 페이지 × 390×844 · 1440×900: 「오늘의 한 줄」·「이 질문으로 시작하기」·「날짜마다 바뀌는 질문」 텍스트 0건,
 *   #today-card·#today-ask 노드 0, 볼리 아래 「이렇게 물어봐도 좋아요」 라벨·예시 칩 정상 표시,
 *   볼리 말풍선과 라벨 사이 자연스러운 여백, 입력→질문 전송 동작 정상, console/page error 0, 가로 넘침 0.
 * 자체 모의 서버 + 모의 Supabase 로 외부 네트워크 없이 돈다.
 * usage: node tests/v20270101-no-daily-line-browser.cjs   (BEAGU_SHOTS=/경로 를 주면 스크린샷 저장)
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
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 700))); throw new Error(name); }
  total += 1;
};

const FAKE_SUPABASE = `
window.supabase = { createClient: function () {
  return {
    auth: { getSession: async function () { return { data: { session: null } }; }, onAuthStateChange: function(){ return { data:{ subscription:{ unsubscribe(){} } } }; }, getUser: async function(){ return { data: { user: null }, error: null }; } },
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
    viewport: { width: opts.width, height: opts.height },
    hasTouch: !!opts.mobile, isMobile: !!opts.mobile,
  });
  await context.addInitScript(() => {
    try {
      localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true, closedAt: '2027-01-01T00:00:00.000Z', step: 0, reason: 'done' }));
      localStorage.setItem('beagu-bolly-quiet-v1', '1');
    } catch (e) {}
  });
  await context.addInitScript({ content: FAKE_SUPABASE });
  const page = await context.newPage();
  const errors = [];
  const asks = [];
  page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 300)); });
  page.setDefaultTimeout(20000);
  await page.route('**/*', (route) => {
    const request = route.request(), u = new URL(request.url());
    if (u.origin === origin) return route.continue();
    if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: FAKE_SUPABASE });
    if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.hostname.endsWith('.supabase.co')) {
      let body = null; try { body = JSON.parse(request.postData() || '{}'); } catch (e) {}
      if (body && body.action === 'session') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'ok', remaining: 40, limit: 40, history_allowed: false, history_kind: 'locked', user_level: 0, auth_kind: 'guest' }) });
      if (body && body.action === 'ask') {
        asks.push(body);
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'service_answer', answer: '테스트용 볼리 답변입니다.', message: '테스트용 볼리 답변입니다.', remaining: 39, limit: 40, user_level: 0, auth_kind: 'guest' }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  return { context, page, errors, asks };
}

const measure = (page) => page.evaluate(() => {
  const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
  const rr = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const bubble = document.querySelector('.welcome-bubble');
  const label = document.querySelector('.examples-label');
  const chips = [...document.querySelectorAll('#examples button')];
  const text = document.body.innerText;
  const html = document.documentElement.innerHTML;
  const welcomeKids = [...document.querySelectorAll('.welcome > *')].filter((el) => vis(el) && !el.classList.contains('sr-only')).map((el) => el.id || el.className || el.tagName);
  return {
    textHits: ['오늘의 한 줄', '이 질문으로 시작하기', '날짜마다 바뀌는 질문'].filter((t) => text.includes(t)),
    htmlHits: html.match(/today-card|today-ask|today-line|today-badge|today-note|today-head|today-foot|TODAY_LINES|renderTodayLine|이 질문으로 시작하기|날짜마다 바뀌는 질문/g) || [],
    todayNodes: document.querySelectorAll('#today-card, #today-ask, .today-card, .today-ask, #today-line').length,
    labelText: label ? label.textContent.trim() : null,
    labelVisible: vis(label),
    bubbleVisible: vis(bubble),
    bubble: rr(bubble),
    label: rr(label),
    gap: bubble && label ? Math.round(label.getBoundingClientRect().top - bubble.getBoundingClientRect().bottom) : null,
    welcomeKids,
    chipsTotal: chips.length,
    chipsVisible: chips.filter(vis).length,
    chipsDisabled: chips.filter((c) => c.disabled).length,
    chipTexts: chips.slice(0, 3).map((c) => c.textContent.trim()),
    chipLastBottom: chips.length ? Math.round(Math.max(...chips.map((c) => c.getBoundingClientRect().bottom))) : null,
    tourOpen: !!document.querySelector('.beagu-tour-layer[open]'),
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  };
});

const QUESTION = '서울답십리초는 어떤 학교야?';

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    for (const pageName of ['index.html', 'school-qa.html']) {
      for (const vp of [{ name: '390', width: 390, height: 844, mobile: true }, { name: '1440', width: 1440, height: 900, mobile: false }]) {
        const tag = pageName + ' ' + vp.name + '×' + vp.height;
        const { context, page, errors, asks } = await openPage(browser, origin, vp);
        await page.goto(origin + '/' + pageName, { waitUntil: 'load', timeout: 60000 });
        // 입장 확인(모의 Supabase)이 끝나 첫 화면이 그려질 때까지
        await page.waitForFunction(() => {
          const label = document.querySelector('.examples-label');
          const badge = document.getElementById('remaining-badge') || document.querySelector('.remaining-pill');
          return !!label && label.getBoundingClientRect().height > 0 && !(badge && badge.textContent.includes('확인 중'));
        }, null, { timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(700);
        const m = await measure(page);
        ok(tag + ' 「오늘의 한 줄」·「이 질문으로 시작하기」·「날짜마다 바뀌는 질문」 텍스트 0건', m.textHits.length === 0, m.textHits);
        ok(tag + ' HTML 에 today-card·today-ask·TODAY_LINES·renderTodayLine 잔존 0', m.htmlHits.length === 0 && m.todayNodes === 0, { htmlHits: m.htmlHits, nodes: m.todayNodes });
        ok(tag + ' 「이렇게 물어봐도 좋아요」 라벨 보임', m.labelVisible && m.labelText === '이렇게 물어봐도 좋아요', { labelVisible: m.labelVisible, labelText: m.labelText });
        ok(tag + ' 예시 칩 정상 표시(숨김·비활성 0)', m.chipsTotal >= 5 && m.chipsVisible === m.chipsTotal && m.chipsDisabled === 0, { total: m.chipsTotal, visible: m.chipsVisible, disabled: m.chipsDisabled });
        ok(tag + ' 볼리 말풍선 바로 아래에 라벨(겹침 없음·여백 12~24px)', m.bubbleVisible && m.bubble && m.label && m.gap >= 12 && m.gap <= 24 && m.label.t >= m.bubble.b, { bubble: m.bubble, label: m.label, gap: m.gap });
        ok(tag + ' 첫 화면 순서: 말풍선 다음이 예시 라벨', m.welcomeKids.length >= 2 && m.welcomeKids[0] === 'welcome-bubble' && m.welcomeKids[1] === 'examples-label', m.welcomeKids);
        ok(tag + ' 둘러보기 레이어 없음(첫접속 아님)', !m.tourOpen);
        ok(tag + ' 가로 넘침 0', m.overflow <= 0, { overflow: m.overflow, scrollW: m.scrollW, innerW: m.innerW });
        ok(tag + ' console error·pageerror 0(첫 화면)', errors.length === 0, errors);
        ok(tag + ' 예시 칩이 화면 아래 입력창에 가리지 않음(라벨 아래 순서대로)', m.chipLastBottom !== null && m.label.b < m.chipLastBottom, { labelBottom: m.label && m.label.b, chipLastBottom: m.chipLastBottom });
        if (pageName === 'school-qa.html') await shot(page, 'after-' + vp.name + '.png');

        // 입력 → 질문 보내기 동작 (오늘의 한 줄 삭제 뒤에도 입력·전송 정상)
        await page.fill('#question', QUESTION);
        const typed = await page.inputValue('#question');
        await page.click('#send-button');
        await page.waitForFunction(() => !!document.querySelector('#messages .msg.user'), null, { timeout: 10000 });
        await page.waitForFunction(() => {
          const bots = [...document.querySelectorAll('#messages .msg.bot')];
          return bots.some((b) => b.textContent.includes('테스트용 볼리 답변입니다.'));
        }, null, { timeout: 10000 }).catch(() => {});
        const chat = await page.evaluate(() => ({
          userMsgs: [...document.querySelectorAll('#messages .msg.user')].map((el) => el.textContent.trim()),
          botMsgs: [...document.querySelectorAll('#messages .msg.bot')].map((el) => el.textContent.trim()),
          inputCleared: document.getElementById('question').value === '',
          sendEnabled: !document.getElementById('send-button').disabled,
        }));
        ok(tag + ' 입력창에 질문이 그대로 들어감', typed === QUESTION, typed);
        ok(tag + ' 전송 시 사용자 말풍선에 질문 표시', chat.userMsgs.includes(QUESTION), chat.userMsgs);
        ok(tag + ' 서버(모의)로 question 질문 전송(action ask)', asks.length === 1 && asks[0].action === 'ask' && asks[0].question === QUESTION, asks.map((a) => ({ action: a.action, question: a.question })));
        ok(tag + ' 볼리 답변 말풍선 표시 · 입력창 비워짐', chat.botMsgs.some((t) => t.includes('테스트용 볼리 답변입니다.')) && chat.inputCleared, chat);
        ok(tag + ' 질문 후에도 today-*·「오늘의 한 줄」 0 유지', await page.evaluate(() => !document.querySelector('#today-card, #today-ask, .today-card, .today-ask') && !document.body.innerText.includes('오늘의 한 줄')));
        ok(tag + ' console error·pageerror 0(질문 후)', errors.length === 0, errors);
        await shot(page, 'after-question-' + vp.name + '.png');
        console.log(tag + ' OK — gap=' + m.gap + 'px, chips=' + m.chipsVisible + '/' + m.chipsTotal + ', overflow=' + m.overflow + ', asks=' + asks.length + ', errors=' + errors.length);
        await context.close();
      }
    }
    console.log('PASS: v20270101 no-daily-line browser (' + total + ' checks)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e && e.stack || String(e)); process.exit(1); });
