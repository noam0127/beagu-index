'use strict';
// Run against the directory unpacked from the Pages artifact, then the live site.
// Usage: node public-journeys.cjs http://127.0.0.1:8841
// Uses real public dependencies. Never accept cookies, saved sessions, login details,
// candidate hashes, query strings or arbitrary target hosts from the caller.
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');

const target = process.argv[2];
if (process.argv.length !== 3 || !/^(?:https:\/\/baeguindex\.com|http:\/\/127\.0\.0\.1:[1-9][0-9]{0,4})\/?$/.test(target) ||
    (target.startsWith('http:') && Number(target.split(':')[2].replace('/', '')) > 65535)) {
  console.error('Expected https://baeguindex.com or http://127.0.0.1:PORT');
  process.exit(2);
}
const origin = new URL(target).origin;
const namesakes = [['7832070', '강릉'], ['8911032', '청도'], ['8951025', '예천']];
const types = {html: /^text\/html$/, js: /^(application|text)\/javascript$/, css: /^text\/css$/, json: /^application\/json$/};

async function check(browser, width) {
  const tag = browser.browserType().name() + ' ' + width;
  const ctx = await browser.newContext({
    viewport: {width, height: 850}, locale: 'ko-KR',
    isMobile: width < 600, hasTouch: width < 600
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(25000);
  const errors = new Set(), inspections = [], verified = new Set();
  let localCors = 0;
  const inflight = new Set();
  const assetType = path => path === '/' ? 'html' : path.match(/\.(js|css|html|json)$/)?.[1];
  page.on('request', req => {
    const u = new URL(req.url());
    if (req.method() === 'GET' && u.origin === origin && assetType(u.pathname)) inflight.add(req);
  });
  page.on('requestfinished', req => inflight.delete(req));
  page.on('requestfailed', req => {
    if (inflight.delete(req)) errors.add(new URL(req.url()).pathname + ' failed');
  });
  async function inspectBeforeLeaving() {
    // A navigation discards the previous document's response handles. Wait
    // for dependent JSON requests and their browser-side reads to finish.
    const deadline = Date.now() + 15000;
    await page.waitForLoadState('load');
    do {
      if (Date.now() >= deadline) throw Error('asset timeout');
      await new Promise(resolve => setTimeout(resolve, 150));
    } while (inflight.size);
    let timer;
    try {
      await Promise.race([
        Promise.all(inspections.splice(0)),
        new Promise((_, reject) => { timer = setTimeout(() => reject(Error('asset timeout')), 15000); })
      ]);
    } finally { clearTimeout(timer); }
  }
  // Inspect the bytes obtained by the browser. An independent GET may hit a
  // different cache. Do not print query strings, response bodies or exceptions.
  page.on('response', response => {
    const u = new URL(response.url());
    if (u.origin !== origin || response.request().method() !== 'GET') return;
    const file = u.pathname, type = assetType(file);
    if (!type) return;
    const status = response.status(), headers = response.headers();
    // A 304 may only reuse bytes checked in this very browser context.
    if (status === 304 && verified.has(response.url())) return;
    if (status !== 200) return errors.add(file + ' HTTP ' + status);
    if (!types[type].test((headers['content-type'] || '').split(';')[0])) errors.add(file + ' MIME');
    if (headers['content-length'] === '0') errors.add(file + ' empty');
    inspections.push((async () => {
      const text = (await response.body()).toString('utf8');
      if (!text.trim()) return errors.add(file + ' empty');
      else if (type === 'json') {
        try { JSON.parse(text); } catch { return errors.add(file + ' invalid JSON'); }
      }
      verified.add(response.url());
    })().catch(() => { errors.add(file + ' unreadable'); }));
  });
  page.on('pageerror', err => {
    // WebKit reports CORS diagnostics as pageerror events, including handled
    // fetches. Localhost has no production origin privileges. Report these
    // separately, retaining strict checks for scripts and all live errors.
    if (origin.startsWith('http:') && err.name === 'Fetch API cannot load https' &&
        /^\/{1,2}[a-z0-9]+\.supabase\.co\/(?:functions\/v1\/(?:beagu-telemetry-v2|beagu-level-api|beagu-notice-audience-v1|arcade-leaderboard\?school_rank_snapshot=1)|rest\/v1\/rpc\/beagu_perf_record_v2) due to access control checks\.$/.test(err.message)) {
      localCors++;
      return;
    }
    const error = /^[a-zA-Z]*Error$/.test(err.name) ? err.name : 'page error';
    errors.add(new URL(page.url()).pathname + ' ' + error);
  });
  const el = s => page.locator(s);
  const open = async path => {
    const response = await page.goto(origin + path, {waitUntil: 'domcontentloaded'});
    assert.equal(page.url(), origin + path);
    assert.equal(response?.status(), 200);
    assert.ok((await response.body()).length);
  };
  const visible = async (s, text) => {
    const loc = text ? el(s).filter({hasText: text}) : el(s);
    await loc.waitFor({state:'visible'});
    return loc;
  };
  // Keep collecting independent diagnostics even when the home page is down.
  async function step(label, run) {
    try {
      await run();
      await inspectBeforeLeaving();
      console.log('PASS', tag, label);
    } catch (err) {
      console.error('FAIL', tag, label, err.name);
      process.exitCode = 1;
    }
  }
  const input = el('#homeSchoolSearch');
  const submit = el('.beagu-home-school-search button[type="submit"]');
  const result = id => '#beaguUnifiedCards [data-unified-source="search"][data-school-id="' + id + '"]';
  const candidate = '#beaguUnifiedSuggestions button[data-kind="school"]';
  async function detail(link, id, name) {
    const path = '/school-report.html?school_id=' + id;
    assert.equal(await link.evaluate(a => a.href), origin + path);
    await inspectBeforeLeaving();
    await link.click();
    await page.waitForURL(origin + path);
    await visible('#reportSchoolBasics #schoolName', name);
    await visible('#schoolOffice', '강릉');
    assert.doesNotMatch(await el('#searchHelp').textContent(), /초기화 중 오류|조회하지 못/);
  }
  try {
    await step('유천초 자동완성, 동명이교, 강릉 상세', async () => {
      await open('/');
      await input.fill('유천초');
      for (const [id, office] of namesakes) {
        const item = await visible(candidate + '[aria-label*="' + id + '"]', office);
        assert.match(await item.innerText(), /유천초등학교/);
      }
      await submit.click();
      for (const [id, office] of namesakes) {
        await visible(result(id), office);
        await visible(result(id) + ' a[href="school-report.html?school_id=' + id + '"]', '유천초등학교');
      }
      await detail(el(result('7832070') + ' a.school-name-link'), '7832070', '유천초등학교');
    });
    for (const method of ['button', 'Enter']) {
      await step('명주초 ' + method, async () => {
        await open('/');
        await input.fill('명주초');
        await visible(candidate, '명주초등학교');
        // An autocomplete option or recommendation is never a submitted result.
        assert.equal(await el(result('7832055')).count(), 0);
        if (method === 'button') await submit.click();
        else await input.press('Enter');
        const link = await visible(result('7832055') + ' a.school-name-link', '명주초등학교');
        assert.ok(await el('#beaguUnifiedSuggestions').isHidden());
        if (method === 'Enter') await detail(link, '7832055', '명주초등학교');
      });
    }
    await step('강릉 지역 검색과 소속 학교', async () => {
      await open('/');
      await el('button[data-discovery-mode="region"]').click();
      await input.fill('강릉');
      await visible('#beaguUnifiedSuggestions button[data-kind="region"]', '강릉');
      await submit.click();
      await visible('#beaguUnifiedHeading', '검색 결과');
      const region = await visible('#beaguUnifiedCards [data-unified-source="region"] .region-feed-card-title', '강릉');
      await inspectBeforeLeaving();
      await region.click();
      await page.waitForURL(url => url.origin === origin && url.pathname === '/search.html' && url.hash.startsWith('#region-detail='));
      await visible('.region-feed-detail-name', '강릉');
      await visible('#results .school-card:first-child .school-meta', '강릉교육지원청');
    });
    await step('검색 페이지 명주초', async () => {
      await open('/search.html?q=' + encodeURIComponent('명주초'));
      await visible('#results [data-school-id="7832055"] a.school-name-link', '명주초등학교');
    });
    for (const updates of [false, true]) {
      await step(updates ? '업데이트 관리 비로그인 차단' : '관리자 로그인 폼 초기화', async () => {
        await open(updates ? '/admin-updates.html' : '/admin.html');
        assert.ok(await page.evaluate(() =>
          typeof window.supabase?.createClient === 'function' && typeof SUPABASE_URL === 'string' &&
          typeof supabaseClient !== 'undefined' && typeof supabaseClient?.auth?.getSession === 'function'
        ));
        if (updates) {
          await visible('#releaseLogin a[href="admin.html"]', '관리자 로그인');
          await visible('#releaseStatus', '관리자 인증 필요');
        } else {
          await visible('#adminLoginForm #adminEmail');
          await visible('#adminLoginForm #adminPassword');
          await visible('#adminLoginForm button[type="submit"]');
          await visible('#adminNotice', '관리자 계정으로 로그인해 주세요.');
        }
        const dashboard = el(updates ? '#releaseDashboard' : '#adminDashboard');
        assert.equal(await dashboard.count(), 1);
        assert.ok(await dashboard.isHidden());
      });
    }
    await inspectBeforeLeaving();
    if (localCors) console.warn('INFO', tag, localCors, 'local Supabase CORS diagnostics');
    if (errors.size) {
      console.error('FAIL', tag, 'resources/runtime', [...errors].sort().join(', '));
      process.exitCode = 1;
    } else console.log('PASS', tag, 'resources/runtime');
  } finally { await ctx.close(); }
}

(async () => {
  for (const [engine, executablePath] of [[chromium, process.env.BEAGU_CHROMIUM_PATH], [webkit, process.env.BEAGU_WEBKIT_PATH]]) {
    const browser = await engine.launch({executablePath});
    try { await Promise.all([390, 1366].map(width => check(browser, width))); }
    finally { await browser.close(); }
  }
})().catch(err => { console.error('FAIL browser runner', err.name); process.exitCode = 1; });
