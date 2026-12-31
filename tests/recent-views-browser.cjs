/* Actual history page and persistent home link, isolated network and synthetic local history. */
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
  'js/public-school-basics-2026-v1.js', 'js/beagu-school-subscription-v1.js',
  'js/school-likes-v1.js', 'js/school-view-counts-v1.js', 'js/school-game-points-v1.js',
  'js/home-feed-percentile-mean-v1.js', 'js/beagu-home-feed-card-v1.js',
  'styles/school-likes-v1.css', 'styles/beagu-home-feed-card-v1.css',
  'styles/beagu-design-system-v1.css', 'styles/beagu-site-header-v1.css',
  'styles/beagu-level-state-v1.css', 'styles/beagu-harmonious-court-v11500.css',
  'styles/beagu-wordmark-v11509.css', 'styles/beagu-participation-auth-v2.css',
  'styles/beagu-page-layout-v1.css', 'styles/beagu-pocket-court-v2.css',
  'js/beagu-level-state-v1.js', 'js/beagu-communication-court-v11406.js',
  'js/beagu-pocket-court-v2.js', 'js/beagu-participation-auth-v2.js',
  'js/beagu-christmas-brand-v1.js',
  'js/beagu-bolly-widget-v1.js', 'styles/beagu-bolly-widget-v1.css',
  // v2.02.28 볼리 스킨: 볼리 위젯이 동적으로 읽는 스킨 스크립트
  'js/beagu-bolly-skins-v1.js',
  // v2.02.28: recent-schools.html 에 visit-stats.js 추가 (자동화 브라우저는 전송 없음)
  'js/visit-stats.js',
  // v2.02.26 — 첫 화면 최하단 공지사항(#107·백로그 38)
  'js/beagu-home-notice-public-v1.js',
  // v2.02.37 로컬 배치 33차: recent-schools.html 피드카드 꾸미기 자산
  'styles/beagu-feed-card-deco-v1.css', 'js/beagu-feed-card-deco-v1.js',
  // v2.02.40 첫 방문 둘러보기: recent-schools.html에서 읽는 둘러보기 자산
  'styles/beagu-first-visit-tour-v1.css', 'js/beagu-first-visit-tour-v1.js',
  // v2.02.42d 체류 배구공(공개 48쪽 공통)
  'js/beagu-dwell-ball-v1.js'
]);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css' };

(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'],
    ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: 'dark' });
      try {
        const home = await fs.readFile('home.html', 'utf8');
        assert.doesNotMatch(home, /beaguRecentViews|최근 본 학교·지역|기록 전체 보기/);
        const historyLinks = home.match(/<a\b[^>]*\bid="beaguHomeHistoryLink"[^>]*>[\s\S]*?<\/a>/g) || [];
        assert.equal(historyLinks.length, 1, 'one persistent history entry from the real home markup');
        const homeFixture = '<!doctype html><html lang="ko"><body>' + historyLinks[0] + '</body></html>';
        const unexpected = [];
        let directoryFails = false;
        await context.route('**/*', async route => {
          const url = new URL(route.request().url()), file = url.pathname.slice(1);
          // The existing shared header imports its optional font. Keep this test offline.
          if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
          // v2.02.26 — 첫 화면 최하단 공지사항 스크립트의 공개 조회(빈 공지)
          if (url.pathname.endsWith('/functions/v1/beagu-notice-audience-v1')) return route.fulfill({ json: { level: 0, notices: [] } });
          if (url.pathname.endsWith('/beagu_home_cumulative_stats')) return route.fulfill({ json: [{participation2026:{scope:'public_valid_school_participation_v1',year:2026,status:'complete',revision:'a'.repeat(32),schoolIds:['7441058']}}] });
          if (url.searchParams.get('school_rank_snapshot')==='1') return route.fulfill({json:{scope:'verified_complete',basis:'retained_official_records',categories:{total:[],volleyFastest:[],volleyScore:[],runScore:[]}}});
          if (file==='data/public-2023-2025-school-records-v2.json') return route.fulfill({ json: { schoolIdsByYear: {2023:['7441058'],2024:[],2025:[]} } });
          if (file === 'home-fixture.html') return route.fulfill({ contentType: 'text/html', body: homeFixture });
          if (url.pathname.endsWith('/functions/v1/beagu-level-api')) {
            const body = JSON.parse(route.request().postData() || '{}');
            const token = route.request().headers()['x-beagu-session'] || '';
            const personal = token === 'a'.repeat(64);
            const day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
            // v2.02.25: 「나의 기록」은 회원번호로 로그인(Lv.0부터)한 회원에게만 보인다 — Lv.0 회원 세션 스텁.
            const member0 = token === 'b'.repeat(64);
            if (body.action === 'verify') return personal
              ? route.fulfill({ json: { level: 1, authKind: 'personal', accountLevel: 1, memberId: '123e4567-e89b-12d3-a456-426614174000', expires_at: new Date(Date.now() + 30 * 86400000).toISOString() } })
              : member0
                ? route.fulfill({ json: { level: 0, authKind: 'personal', accountLevel: 0, memberId: '123e4567-e89b-12d3-a456-426614174000', provisional: false, expires_at: new Date(Date.now() + 30 * 86400000).toISOString() } })
                : route.fulfill({ status: 403, json: { error: 'FORBIDDEN' } });
            if (body.action === 'school_subscription_list') return personal
              ? route.fulfill({ json: { schools: [{ id: 'A123456', name: '검증초등학교' }] } })
              : route.fulfill({ status: 403, json: { error: 'FORBIDDEN' } });
            if (body.action === 'school_like_state') return route.fulfill({ json: {
              canLike: personal, day,
              schools: (body.schoolIds || []).map(id => ({ school_id: id, likes: 3, liked: id === 'B123456' }))
            } });
            if (body.action === 'public_home_feed_means') return route.fulfill({ json: {
              schema: 1, period: [2023, 2026], method: 'available-year-mean-then-school-mean',
              schools: (body.schoolIds || []).map(id => ({ id, mean: 55.5, years: [2023, 2024], schoolCount: 1, status: 'ready' })),
              regions: (body.regionIds || []).map(id => ({ id, mean: 50, years: [2023], schoolCount: 2, status: 'ready' }))
            } });
            return route.fulfill({ status: 400, json: { error: 'UNKNOWN_ACTION' } });
          }
          if (url.pathname.endsWith('/rest/v1/rpc/beagu_school_game_points')) {
            return route.fulfill({ json: [] });
          }
          if (url.origin !== origin) { unexpected.push(url.href); return route.abort(); }
          if (file === 'data/public-school-basics-2026-v1.json') {
            return route.fulfill({ status: 503, body: '{}' });
          }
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
        // v2.02.25: 나의 기록은 회원번호 로그인(Lv.0부터) 회원에게만 보인다 — 첫 탭에 Lv.0 회원 세션을 심는다.
        await context.addInitScript(() => {
          try {
            if (!sessionStorage.getItem('beagu-recent-test-seeded')) {
              sessionStorage.setItem('beagu-recent-test-seeded', '1');
              localStorage.setItem('beagu-level-session-v1', 'b'.repeat(64));
            }
            // v2.02.40 첫 방문 둘러보기: 자동 노출을 닫힌 상태로 두고 기록 화면만 검증한다.
            localStorage.setItem('beagu_first_visit_tour_v1', JSON.stringify({ done: true, reason: 'fixture' }));
          } catch (_) {}
        });
        await page.goto(origin + '/recent-schools.html');
        await page.locator('[data-recent-empty-title]').getByText('아직 본 학교와 지역이 없습니다.').waitFor();
        assert.equal(await page.title(), '나의 기록 · 배구지수');
        assert.equal(await page.locator('h1').innerText(), '나의 기록');
        assert.deepEqual(await page.locator('[data-my-section]').evaluateAll(
          els => els.map(el => el.dataset.mySection)), ['recent', 'liked', 'subscribed'],
          '최근 본 학교·지역 → 좋아요 학교 → 구독 학교 order');
        assert.deepEqual(await page.locator('[data-my-tab]').evaluateAll(
          els => els.map(el => el.dataset.myTab)), ['recent', 'liked', 'subscribed'],
          'tab order matches section order');
        await page.locator('[data-my-tab="liked"]').click();
        await page.locator('[data-liked-empty-title]').getByText('아직 좋아요한 학교가 없습니다.').waitFor();
        await page.locator('[data-my-tab="subscribed"]').click();
        await page.locator('[data-subscribed-empty-title]')
          .getByText('구독 학교는 개인 회원만 볼 수 있어요.').waitFor();
        // v2.02.28m 배치 12차: 학교 구독은 회원증(회원번호) 로그인으로 Lv.0부터 쓸 수 있다.
        assert.match(await page.locator('[data-subscribed-empty-message]').innerText(), /학교 구독은 회원증\(회원번호\)으로 로그인하면 Lv\.0부터/);
        assert.equal(await page.locator('[data-subscribed-list] .beagu-feed-card').count(), 0,
          'signed-out visitor sees guidance, never a subscription list');
        // Device-local liked ids (stored from this candidate on) render as feed cards.
        await page.evaluate(() => {
          localStorage.setItem('beagu-liked-schools-v1', JSON.stringify(['B123456']));
          window.dispatchEvent(new StorageEvent('storage', { key: 'beagu-liked-schools-v1' }));
        });
        await page.locator('[data-my-tab="liked"]').click();
        await page.locator('[data-liked-list] .beagu-feed-card[data-school-id="B123456"]').waitFor();
        await page.locator('[data-my-tab="recent"]').click();
        assert.match(await page.locator('[data-liked-list]').innerText(), /두번째초/);
        assert.match(await page.locator('[data-liked-list]').innerText(), /이 기기에서 하트함/);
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
        assert.equal(await historyLink.isVisible(), true, 'history management remains reachable on the simplified home');
        await historyLink.focus();
        await historyLink.press('Enter');
        await other.waitForURL(origin + '/recent-schools.html');
        await other.locator('[data-recent-empty-title]').getByText('아직 본 학교와 지역이 없습니다.').waitFor();
        await other.goBack();
        await other.locator('#beaguHomeHistoryLink').waitFor({ state: 'visible' });
        await historyLink.click();
        await other.locator('[data-recent-empty-title]').waitFor();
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
        assert.equal(await page.locator('.recent-row a').filter({ hasText: '검증초' }).first().getAttribute('href'), 'school-report.html?school_id=A123456');
        assert.equal(await page.locator('[data-recent-list] .beagu-feed-card[data-feed-kind="national"] .beagu-feed-name').innerText(), '대한민국');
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
        await page.locator('[data-my-section="recent"]').getByRole('heading', { name: '검색 결과가 없습니다.' }).waitFor();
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
        assert.equal(await page.locator('[data-liked-list] .beagu-feed-card').count(), 1,
          'clearing recent history keeps liked schools');
        await other.locator('[data-recent-empty]').waitFor({ state: 'visible' });
        directoryFails = true;
        await page.reload();
        await page.evaluate(() => BeaguRecentViews.record('school', 'A123456'));
        await page.locator('[data-my-section="recent"]').getByRole('heading', { name: '명부를 확인하지 못했습니다.' }).waitFor();
        assert.equal(await page.locator('[data-recent-status]').textContent(), '명부를 확인하지 못했습니다.');
        assert.equal(await page.evaluate(() => BeaguRecentViews.read().rows.length), 1, 'failed directory preserves history');
        directoryFails = false;
        await page.reload();
        await page.locator('.recent-row').waitFor();
        // Personal Lv.1 account: only its own subscription list, from memory.
        await page.evaluate(() => {
          localStorage.setItem('beagu-level-session-v1', 'a'.repeat(64));
          window.dispatchEvent(new Event('beagu:level-state-change'));
        });
        await page.locator('[data-my-tab="subscribed"]').click();
        await page.locator('[data-subscribed-list] .beagu-feed-card[data-school-id="A123456"]').waitFor();
        assert.equal(await page.locator('[data-subscribed-list] .my-records-subscribe').innerText(), '구독 중');
        assert.equal(await page.evaluate(() => localStorage.getItem('beagu-school-subscription-change')), null,
          'subscription list is not persisted to localStorage');
        // Common-password / Lv.0 style token: guidance only, no list leaks.
        // v2.02.25: 만료·해제된 토큰(403)이면 회원 게이트가 다시 닫혀 나의 기록이 보이지 않는다.
        await page.evaluate(() => {
          localStorage.setItem('beagu-level-session-v1', 'c'.repeat(64));
          window.dispatchEvent(new Event('beagu:level-state-change'));
        });
        await page.locator('#myRecordsGate').waitFor({ state: 'visible' });
        assert.equal(await page.locator('#beaguRecentViews').isVisible(), false,
          'rejected session cannot see the records or the previous account list');
        await page.evaluate(() => localStorage.removeItem('beagu-level-session-v1'));
        // Signed-out visitor: gate only (no records), then the Lv.0 member sees them again.
        await page.reload();
        await page.locator('#myRecordsGate').waitFor({ state: 'visible' });
        assert.equal(await page.locator('#beaguRecentViews').isVisible(), false, 'signed-out visitor sees no records');
        assert.match(await page.locator('#myRecordsGate').innerText(), /회원번호로 로그인/);
        await page.evaluate(() => localStorage.setItem('beagu-level-session-v1', 'b'.repeat(64)));
        await page.reload();
        await page.locator('#beaguRecentViews').waitFor({ state: 'visible' });
        assert.equal(await page.locator('#myRecordsGate').isVisible(), false, 'Lv.0 member sees records, gate hidden');
        assert.deepEqual(errors, []);
        assert.deepEqual(unexpected, []);
      } finally { await context.close(); }
    }
    console.log('my records Chromium 390/1440: 나의 기록 sections, feed cards, liked device storage, subscription privacy, search, tab sync, pause, delete/cancel, error preservation');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
