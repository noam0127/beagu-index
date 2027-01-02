'use strict';
/*
 * 2027-01-02 로컬 — 초대 링크 Lv.0 발급 힌트 실측 (Playwright, 로컬 모의 서버·모의 API)
 *   ① member-card.html Lv.0 회원: 「내 초대 링크」를 열면 설문·사이트 초대 힌트가 「회원번호가 있으면 Lv.0부터」로 보이고
 *      옛 「Lv.1(경험치 100)부터」 문구가 없다. 두 「만들기」 버튼이 보이고 눌러서 링크가 만들어·복사된다.
 *   ② levels.html Lv.0 회원(포인트 위젯): 「내 초대 링크 만들기」 버튼이 숨겨지지 않고, 눌러서 링크를 만든다.
 *      옛 「Lv.1부터 초대 링크를 만들 수 있어요」 문구가 없다.
 * usage: BEAGU_SHOTS=경로 node tests/v20270102-invite-hint-browser.cjs
 */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const SHOTS = process.env.BEAGU_SHOTS || '/workspace/attachments/2027-01-02/invite-hint';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const LEVEL_API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
const TOKEN = 'b'.repeat(64);
const MEMBER_ID = '11111111-1111-4111-8111-111111111111';

let total = 0;
const ok = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 600))); throw new Error(name); }
  total += 1;
};
const shot = async (page, name) => { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name), fullPage: false }); ok('스크린샷 ' + name, fs.existsSync(path.join(SHOTS, name))); };

const SUPABASE_STUB = `window.supabase = { createClient: function () {
  function builder() { var b = { select: function () { return b; }, eq: function () { return b; }, neq: function () { return b; }, order: function () { return b; }, limit: function () { return b; }, range: function () { return b; },
      maybeSingle: function () { return Promise.resolve({ data: null, error: null }); },
      single: function () { return Promise.resolve({ data: null, error: null }); },
      then: function (res) { return Promise.resolve({ data: [], error: null, count: 0 }).then(res); } }; return b; }
  return { from: function () { return builder(); }, auth: { getSession: function () { return Promise.resolve({ data: { session: null }, error: null }); }, getUser: function () { return Promise.resolve({ data: { user: null }, error: null }); } },
    rpc: function () { return Promise.resolve({ data: [], error: null }); }, functions: { invoke: function () { return Promise.resolve({ data: null, error: null }); } } };
} };`;

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
        if (!rel) rel = 'index.html';
        const file = path.join(root, rel);
        if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(file).pipe(res);
      } catch (e) { res.writeHead(500); res.end(String(e)); }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: 'http://127.0.0.1:' + server.address().port }));
  });
}

const initMember = `try { localStorage.setItem('beagu-member-login-session-v2', '${TOKEN}'); localStorage.setItem('beagu-level-session-v1', '${TOKEN}'); localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({done:true, closedAt:'2027-01-02T00:00:00Z', step:0, reason:'test'})); } catch (_) {}`;

function pointsSummary0(w) {
  return { ok: true, level: 0, effective_level: 0, exp_points: 0, earned_points: 0, total_points: 0, personal_code: 'ABCDEFGHJK', referral_code: null, next_level: 1, points_to_next: 100, ledger: [], entries: [] };
}

async function setupRoutes(page, w) {
  await page.route('**/*', async (route) => {
    const req = route.request(); const url = req.url();
    if (url.startsWith('http://127.0.0.1')) return route.continue();
    const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(o) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, apikey, authorization, x-beagu-session', 'access-control-allow-methods': 'GET, POST, OPTIONS' } });
    if (url.includes('supabase-js')) return route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: SUPABASE_STUB });
    if (url.includes('html2canvas')) return route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: 'window.html2canvas=function(){return Promise.resolve(document.createElement("canvas"))};' });
    if (url.includes('fonts.googleapis.com')) return route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: '' });
    if (url.includes('fonts.gstatic.com')) return route.fulfill({ status: 204, body: '' });
    if (url.startsWith(LEVEL_API)) {
      let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (_) {}
      w.calls[body.action] = (w.calls[body.action] || 0) + 1;
      if (body.action === 'verify') return json({ level: 0, expLevel: 0, accountLevel: 0, authKind: 'personal', memberId: MEMBER_ID, provisional: false });
      if (body.action === 'points_summary') return json(pointsSummary0(w));
      if (body.action === 'referral_code') { w.referralIssue = body; return json({ ok: true, code: 'R2X9K4M7Q1' }); }
      if (body.action === 'site_invite') { w.siteInvite = body; return json({ ok: true, code: 'BCDFGHJKLM' }); }
      if (body.action === 'daily_attendance') return json({ ok: true, awarded: false, outcome: 'already_attended', day: '2027-01-02', delta: 0, exp: 0, total_points: 0 });
      if (body.action === 'store_summary') return json({ ok: true, level: 0, total_points: 0, items: [], equipped_item_id: '', equipped_bolly_skin: 'bolly_base', compare_slots: 2, compare_slot_unlocks: 0, question_tickets: 0, feed_card_decoration_placements: [] });
      return json({ ok: true, schools: [], total: 0, rows: [], items: [] });
    }
    if (url.includes('/functions/v1/')) return json({ ok: true, status: 'ok', items: [], notices: [], level: 0, rows: [], schools: [], total: 0, message: '', answer_links: [], follow_ups: [], question: null });
    if (url.includes('supabase.co/rest/v1/')) return json([]);
    return route.abort();
  });
}

async function openPage(browser, origin, pagePath, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  await context.addInitScript(initMember);
  await context.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (v) => { window.__copied.push(String(v)); } } });
    window.confirm = () => true;
  });
  const page = await context.newPage();
  page.setDefaultTimeout(16000);
  const errors = [], consoleErrors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
  const w = { calls: {}, referralIssue: null, siteInvite: null };
  await setupRoutes(page, w);
  await page.goto(origin + pagePath, { waitUntil: 'load' });
  return { context, page, errors, consoleErrors, w };
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { server, origin } = await startServer();
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'], ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    // ── ① member-card.html Lv.0 회원 ───────────────────────────────────────────────────────
    for (const width of [390, 1440]) {
      const height = width === 390 ? 844 : 900;
      const { context, page, errors, consoleErrors, w } = await openPage(browser, origin, '/member-card.html', width, height);
      await page.waitForFunction(() => window.BeaguMemberGate || document.getElementById('memberCardApp'));
      await page.waitForFunction(() => { const app = document.getElementById('memberCardApp'); return app && !app.hidden && document.getElementById('memberCardNumber').textContent === 'ABCDEFGHJK'; });
      const lv = (await page.locator('#memberCardLevelTag').innerText()).trim();
      ok(`${width} Lv.0 회원증 열림 (${lv})`, lv === 'Lv.0', lv);
      await page.locator('#memberCardInvitePanel summary').click();
      await page.waitForFunction(() => document.getElementById('memberCardInvitePanel').open === true);
      const hint = await page.locator('#memberCardInviteHint').innerText();
      const siteHint = await page.locator('#memberCardSiteInviteHint').innerText();
      ok(`${width} 설문 초대 힌트: 회원번호가 있으면 Lv.0부터`, hint.includes('회원번호가 있으면 Lv.0부터 만들 수 있어요') && !hint.includes('Lv.1'), hint);
      ok(`${width} 사이트 초대 힌트: 회원번호가 있으면 Lv.0부터`, siteHint.includes('회원번호가 있으면 Lv.0부터 만들 수 있어요') && !siteHint.includes('Lv.1'), siteHint);
      const surveyBtn = page.locator('#copyMemberInvite');
      const siteBtn = page.locator('#copyMemberSiteInvite');
      ok(`${width} 설문 초대 만들기 버튼 보임·활성`, await surveyBtn.isVisible() && !(await surveyBtn.isDisabled()) && (await surveyBtn.innerText()).includes('설문 초대 링크 만들기'), await surveyBtn.innerText());
      ok(`${width} 사이트 초대 만들기 버튼 보임·활성`, await siteBtn.isVisible() && !(await siteBtn.isDisabled()) && (await siteBtn.innerText()).includes('사이트 초대 링크 만들기'), await siteBtn.innerText());
      const bodyText = await page.evaluate(() => document.body.innerText);
      ok(`${width} 화면 글자에 옛 Lv.1 제한 힌트 0`, !bodyText.includes('Lv.1(경험치 100)부터') && !bodyText.includes('Lv.1부터 만들 수'));
      await shot(page, `member-card-lv0-invite-${width}.png`);

      await page.locator('#copyMemberInvite').click();
      await page.waitForFunction(() => document.getElementById('memberCardInviteFeedback').textContent.includes('복사했습니다'));
      ok(`${width} 설문 초대 링크 발급·복사 (issue:true)`, w.calls.referral_code === 1 && w.referralIssue?.issue === true && (await page.evaluate(() => window.__copied.at(-1) || '')).includes('participate.html?ref=R2X9K4M7Q1'), await page.evaluate(() => window.__copied.at(-1)));
      await page.locator('#copyMemberSiteInvite').click();
      await page.waitForFunction(() => document.getElementById('memberCardSiteInviteFeedback').textContent.includes('복사했습니다'));
      ok(`${width} 사이트 초대 링크 발급·복사 (?site_ref=)`, w.calls.site_invite === 1 && (await page.evaluate(() => window.__copied.at(-1) || '')) === 'https://baeguindex.com/?site_ref=BCDFGHJKLM', await page.evaluate(() => window.__copied.at(-1)));
      ok(`${width} member-card console/page error 0`, errors.length === 0 && consoleErrors.length === 0, { e: errors.slice(0, 3), c: consoleErrors.slice(0, 3) });
      await context.close();
    }

    // ── ② levels.html Lv.0 회원 — 포인트 위젯 초대 버튼 ─────────────────────────────────────
    for (const width of [390, 1440]) {
      const height = width === 390 ? 844 : 900;
      const { context, page, errors, consoleErrors, w } = await openPage(browser, origin, '/levels.html', width, height);
      await page.waitForFunction(() => { const b = document.getElementById('beaguPointsCopyInvite'); return b && !b.hidden && b.textContent.includes('내 초대 링크'); }, null, { timeout: 15000 });
      const btn = page.locator('#beaguPointsCopyInvite');
      ok(`${width} Lv.0 포인트 위젯: 초대 버튼 보임·활성`, await btn.isVisible() && !(await btn.isDisabled()), await btn.innerText());
      const hintText = await page.locator('#beaguPointsHint').innerText();
      ok(`${width} Lv.0 포인트 위젯 힌트에 옛 Lv.1 제한 없음`, !hintText.includes('Lv.1부터 초대 링크') && hintText.includes('Lv.0'), hintText);
      await btn.scrollIntoViewIfNeeded();
      await shot(page, `levels-lv0-widget-${width}.png`);
      await btn.click();
      await page.waitForFunction(() => window.__copied.length > 0 && window.__copied.at(-1).includes('participate.html?ref=R2X9K4M7Q1'));
      ok(`${width} Lv.0 포인트 위젯: 초대 링크 발급·복사`, w.calls.referral_code >= 1 && (await page.evaluate(() => window.__copied.at(-1) || '')).includes('participate.html?ref=R2X9K4M7Q1'), await page.evaluate(() => window.__copied.at(-1)));
      await page.waitForFunction(() => document.getElementById('beaguPointsCopyInvite').textContent === '초대 링크 복사됨');
      const pageText = await page.evaluate(() => document.body.innerText);
      ok(`${width} levels 화면에 옛 Lv.1 제한 문구 0`, !pageText.includes('Lv.1부터 초대 링크를 만들 수 있어요'));
      ok(`${width} levels console/page error 0`, errors.length === 0 && consoleErrors.length === 0, { e: errors.slice(0, 3), c: consoleErrors.slice(0, 3) });
      await context.close();
    }

    console.log(`PASS v20270102 invite hint browser (${total} checks)`);
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
