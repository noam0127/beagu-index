/* Actual history page and home strip, isolated network and synthetic local history. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');
const { checkPocketMenu } = require('./helpers/pocket-court-contract.cjs');
const origin = 'http://recent-views.invalid';
const captureDir = process.env.BEAGU_RECENT_CAPTURE_DIR;
const directory = {
  schema_version: 2, source: 'public.schools', generated_at: '2026-12-13T00:00:00Z', count: 2,
  rows: [['A123456', '검증초등학교', '강원', '강릉교육지원청', '공립'],
    ['B123456', '두번째초등학교', '부산', '동래교육지원청', '공립']]
};
const assets = new Set([
  'recent-schools.html', 'js/personal-discovery-v1.js', 'js/beagu-recent-views-v1.js',
  'js/supabase-config.js',
  'js/beagu-game-rank-reader-v12304.js',
  'js/beagu-game-rank-snapshot-v12304.js',
  'js/beagu-honor-core-v12310.js',
  'js/beagu-game-medals-v12304.js',
  'js/beagu-honor-ui-v12311.js',
  'js/beagu-first-participation-v1.js',
  'js/beagu-region-honor-v1.js',
  'styles/beagu-game-medals-v12304.css',
  'styles/beagu-honor-v12311.css',
  'styles/beagu-region-honor-v1.css',
  'styles/beagu-first-participation-v1.css',
  'js/beagu-recent-views-ui-v1.js', 'styles/beagu-recent-views-v1.css',
  'styles/beagu-design-system-v1.css', 'styles/beagu-site-header-v1.css',
  'styles/beagu-level-state-v1.css', 'styles/beagu-harmonious-court-v11500.css',
  'styles/beagu-wordmark-v11509.css', 'styles/beagu-participation-auth-v2.css',
  'styles/beagu-page-layout-v1.css', 'styles/beagu-pocket-court-v2.css',
  'js/beagu-level-state-v1.js', 'js/beagu-communication-court-v11406.js',
  'js/beagu-pocket-court-v2.js', 'js/beagu-participation-auth-v2.js'
]);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css' };

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'],
    ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: 'dark' });
      try {
        const home = await fs.readFile('index.html', 'utf8');
        const section = home.match(/<section id="beaguRecentViews"[^]*?<\/section>/)[0];
        const historyLinks = home.match(/<a\b[^>]*\bid="beaguHomeHistoryLink"[^>]*>[\s\S]*?<\/a>/g) || [];
        assert.equal(historyLinks.length, 1, 'one persistent history entry from the real home markup');
        assert.match(section, /최근 본 학교·지역/, 'home history title includes both schools and regions');
        const homeFixture = '<!doctype html><html lang="ko"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="styles/beagu-recent-views-v1.css"></head><body>' + historyLinks[0] + section + '<script src="js/personal-discovery-v1.js"></script><script src="js/beagu-recent-views-v1.js"></script><script src="js/beagu-recent-views-ui-v1.js"></script></body></html>';
        const unexpected = [];
        let directoryFails = false;
        await context.route('**/*', async route => {
          const url = new URL(route.request().url()), file = url.pathname.slice(1);
          // The existing shared header imports its optional font. Keep this test offline.
          if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
          if (url.pathname.endsWith('/beagu_home_cumulative_stats')) return route.fulfill({ json: [{participation2026:{scope:'public_valid_school_participation_v1',year:2026,status:'complete',revision:'a'.repeat(32),schoolIds:['7441058']}}] });
          if (url.searchParams.get('school_rank_snapshot')==='1') return route.fulfill({json:{scope:'verified_complete',basis:'retained_official_records',categories:{total:[],volleyFastest:[],volleyScore:[],runScore:[]}}});
          if (file==='data/public-2023-2025-school-records-v2.json') return route.fulfill({ json: { schoolIdsByYear: {2023:['7441058'],2024:[],2025:[]} } });
          if (url.origin !== origin) { unexpected.push(url.href); return route.abort(); }
          if (file === 'home-fixture.html') return route.fulfill({ contentType: 'text/html', body: homeFixture });
          if (file === 'data/public-compare-school-directory-v1.json') {
            return directoryFails ? route.fulfill({ status: 503, body: '{}' }) : route.fulfill({ json: directory });
          }
          if (file === 'favicon.ico') return route.fulfill({ status: 404, body: '' });
          if (!assets.has(file)) { unexpected.push(url.href); return route.abort(); }
          return route.fulfill({ contentType: mime[path.extname(file)], body: await fs.readFile(file) });
        });
        const page = await context.newPage(), other = await context.newPage(), errors = [];
        page.on('pageerror', error => errors.push(error.message));
        other.on('pageerror', error => errors.push(error.message));
        await page.goto(origin + '/recent-schools.html');
        await page.locator('[data-recent-empty-title]').getByText('아직 본 학교와 지역이 없습니다.').waitFor();
        assert.equal(await page.locator('html').getAttribute('data-beagu-theme'), 'light');
        assert.equal(await page.locator('.beagu-unified-header').count(), 1);
        assert.equal(await page.locator('[data-recent-clear]').isDisabled(), true);
        assert.equal(await page.locator('[data-recent-empty-link]').getAttribute('href'), 'index.html');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        if (width <= 768) {
          assert.equal(await checkPocketMenu(page, width, { active: 'recent', resize: true }), true);
        } else {
          await require('./helpers/desktop-menu-contract.cjs').checkDesktopMenu(page);
        }
        await other.goto(origin + '/home-fixture.html');
        assert.equal(await other.locator('#beaguRecentViews').isVisible(), false);
        const historyLink = other.locator('#beaguHomeHistoryLink');
        assert.equal(await historyLink.getAttribute('href'), 'recent-schools.html');
        assert.equal(await historyLink.isVisible(), true, 'history management remains reachable with an empty strip');
        await historyLink.focus();
        await historyLink.press('Enter');
        await other.waitForURL(origin + '/recent-schools.html');
        await other.locator('[data-recent-empty-title]').getByText('아직 본 학교와 지역이 없습니다.').waitFor();
        await other.goBack();
        await other.locator('#beaguHomeHistoryLink').waitFor({ state: 'visible' });
        await page.bringToFront();
        await page.evaluate(() => {
          BeaguRecentViews.record('school', 'A123456');
          BeaguRecentViews.record('region', '강원' + String.fromCharCode(31) + '강릉교육지원청');
          BeaguRecentViews.record('region', 'national');
        });
        await page.locator('.recent-row').nth(2).waitFor();
        assert.equal(await page.locator('.recent-row').count(), 3);
        assert.equal(await page.locator('[data-recent-empty]').isVisible(), false);
        await other.locator('.recent-row').nth(2).waitFor();
        assert.equal(await other.locator('#beaguRecentViews').isVisible(), true);
        assert.equal(await page.locator('.recent-row a').filter({ hasText: '검증초등학교' }).getAttribute('href'), 'school-report.html?school_id=A123456');
        assert.equal(await page.locator('.recent-row a').filter({ hasText: '대한민국' }).getAttribute('href'), 'search.html#region-detail=national');
        const columns = await page.locator('[data-recent-list]').evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length);
        assert.equal(columns, width <= 768 ? 1 : 2);
        if (captureDir) {
          await fs.mkdir(captureDir, { recursive: true });
          await page.evaluate(() => {
            const badge = document.createElement('div');
            badge.id = 'history-preview-fixture-label';
            badge.textContent = '개발 미리보기 · 검증용 예시 데이터';
            badge.setAttribute('aria-hidden', 'true');
            badge.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9999;padding:7px 10px;border:1px solid #94a3b8;border-radius:8px;background:#fff;color:#334155;font:12px/1.4 system-ui;box-shadow:0 2px 8px #172b4d18';
            document.body.append(badge);
          });
          await page.screenshot({ path: path.join(captureDir, '03-history-' + (width <= 768 ? 'mobile' : 'desktop') + '.png'), fullPage: true });
          await page.locator('#history-preview-fixture-label').evaluate(element => element.remove());
        }
        await page.locator('#recentQuery').fill('검증');
        await page.waitForFunction(() => document.querySelectorAll('.recent-row').length === 1);
        await page.getByRole('button', { name: '검증초등학교 기록 삭제' }).click();
        await page.getByRole('heading', { name: '검색 결과가 없습니다.' }).waitFor();
        assert.equal(await page.locator('[data-recent-status]').textContent(), '검색 결과가 없습니다.');
        assert.equal(await page.locator('[data-recent-empty-link]').isVisible(), false);
        await page.locator('#recentQuery').fill('');
        await page.waitForFunction(() => document.querySelectorAll('.recent-row').length === 2);
        await page.getByRole('button', { name: '기록 중지', exact: true }).click();
        assert.equal(await page.evaluate(() => BeaguRecentViews.record('school', 'B123456')), false);
        await page.reload();
        await page.getByRole('button', { name: '기록 다시 시작' }).waitFor();
        await page.getByRole('button', { name: '기록 다시 시작' }).click();
        assert.equal(await page.evaluate(() => BeaguRecentViews.record('school', 'B123456')), true);
        await page.locator('.recent-row').nth(2).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        page.once('dialog', dialog => dialog.dismiss());
        await page.getByRole('button', { name: '전체 삭제' }).click();
        assert.equal(await page.locator('.recent-row').count(), 3, 'cancel keeps history');
        page.once('dialog', dialog => dialog.accept());
        await page.getByRole('button', { name: '전체 삭제' }).click();
        await page.getByRole('heading', { name: '아직 본 학교와 지역이 없습니다.' }).waitFor();
        await other.locator('#beaguRecentViews').waitFor({ state: 'hidden' });
        directoryFails = true;
        await page.reload();
        await page.evaluate(() => BeaguRecentViews.record('school', 'A123456'));
        await page.getByRole('heading', { name: '명부를 확인하지 못했습니다.' }).waitFor();
        assert.equal(await page.locator('[data-recent-status]').textContent(), '명부를 확인하지 못했습니다.');
        assert.equal(await page.evaluate(() => BeaguRecentViews.read().rows.length), 1, 'failed directory preserves history');
        directoryFails = false;
        await page.reload();
        await page.locator('.recent-row').waitFor();
        assert.deepEqual(errors, []);
        assert.deepEqual(unexpected, []);
      } finally { await context.close(); }
    }
    console.log('recent views Chromium 390/1440: shared shell, menu, light theme, responsive cards, search, tab sync, pause, delete/cancel, error preservation');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
