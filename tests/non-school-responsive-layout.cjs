'use strict';
const assert = require('node:assert/strict');

module.exports = async function checkNonSchoolLayout(browser, origin) {
  const games = ['teacher-volleyball.html', 'teacher-volleyball-duel.html', 'teacher-run.html', 'teacher-run-4-preview.html'];
  // v2.02.25: 「나의 기록」은 회원번호로 로그인한 회원에게만 보이므로 비회원 메뉴 목록에서는 뺀다.
  const gameMenuDestinations = [
    'index.html', 'home.html', 'statistics.html', 'games.html', 'challenge.html', 'survey.html', 'culture-reports.html', 'guide.html',
    'https://www.youtube.com/@CaribeManatee/community'
  ];
  const reading = ['about.html', 'ai-guide.html', 'culture-reports.html', 'democratic-culture.html', 'faq.html', 'methodology.html', 'release-policy.html', 'research.html', 'school-culture.html', 'teacher-transfer.html', 'work-environment.html'];
  const browse = ['home.html', 'search.html', 'search-lv1.html', 'statistics.html', 'survey.html', 'challenge.html', 'games.html', 'arcade-history.html', 'levels.html', 'honor-hall.html', 'school-mbti.html'];
  const admin = ['admin.html', 'admin-enroll.html', 'admin-updates.html'];
  const retired = ['postit.html', 'teacher-class-diary.html', 'teacher-class-diary-play.html', 'teacher-class-diary-entry.html'];
  const routes = [...reading, ...browse, ...admin, ...games, ...retired];
  const fallbacks = ['go/index.html', 'go/archive/index.html', 'go/game-end/index.html', 'go/game/index.html', 'go/legacy/index.html', 'go/survey/index.html', 'js/challenge.html', 'r/index.html', 'search-lv2.html'];
  const failures = [];
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    try {
      await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(3500);
      for (const file of routes) {
        try {
          await page.goto(origin + '/' + file, { waitUntil: 'load' });
          const label = file + ' at ' + width + 'px';
          const metrics = await page.evaluate(() => ({
            width: document.documentElement.clientWidth,
            content: document.documentElement.scrollWidth,
            stylesheet: [...document.styleSheets].some(s => s.href?.endsWith('/beagu-page-layout-v1.css') && s.cssRules.length > 0)
          }));
          if (file !== 'home.html') assert.ok(metrics.stylesheet, label + ' loads the shared layout');
          if (metrics.content > metrics.width + 1) {
            const elements = await page.locator('body *').evaluateAll(nodes => nodes
              .filter(node => node.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
              .slice(0, 6).map(node => node.tagName + (node.id ? '#' + node.id : '.' + [...node.classList].join('.'))));
            failures.push(label + ' overflows by ' + (metrics.content - metrics.width) + 'px: ' + elements.join(', '));
          }
          if (reading.includes(file)) {
            const box = await page.locator('main').boundingBox();
            const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
            // v2.02.40 리포트 게시판: 게시판형 목록은 최대 1160px 보드 폭을 쓴다(본문 글은 48rem 이내).
            const measureCap = file === 'culture-reports.html' ? 1160 : 48 * rem;
            assert.ok(box.width <= measureCap + 1, label + ' article measure');
          }
          if (games.includes(file)) {
            const dialog = page.locator('dialog:modal');
            if (await dialog.count()) await page.keyboard.press('Escape');
            if (width > 768) {
              await require('./helpers/desktop-menu-contract.cjs').checkDesktopMenu(page);
              continue;
            }
            if (await require('./helpers/pocket-court-contract.cjs').checkPocketMenu(page, width)) continue;
            const menu = page.locator('#beagu-nav-toggle');
            await menu.click();
            assert.equal(await menu.getAttribute('aria-expanded'), 'true', label);
            const destinations = await page.locator('#beagu-primary-nav a:visible')
              .evaluateAll(links => links.map(link => link.getAttribute('href')));
            assert.deepEqual(destinations, gameMenuDestinations, label + ' menu destinations');
            await page.keyboard.press('Escape');
            assert.equal(await menu.getAttribute('aria-expanded'), 'false', label);
          }
          if (file === 'arcade-history.html') {
            assert.equal(await page.locator('.history-back').getAttribute('href'), 'games.html');
          }
          if (retired.includes(file)) {
            assert.ok((await page.locator('main a').boundingBox()).height >= 44, label + ' home action');
          }
        } catch (error) {
          failures.push(file + ' at ' + width + 'px: ' + error.message);
        }
      }
      // Isolate the manual continuation state from the automatic redirects being tested elsewhere.
      await page.route(url => url.origin === origin && url.pathname.endsWith('.html'), async route => {
        const response = await route.fetch();
        const body = (await response.text())
          .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
          .replace(/<meta\b[^>]*http-equiv=["']refresh["'][^>]*>/gi, '')
          .replace(/<\/?noscript>/gi, '');
        await route.fulfill({ response, body });
      });
      for (const file of fallbacks) {
        await page.goto(origin + '/' + file, { waitUntil: 'load' });
        const link = page.locator('a:visible').first();
        const box = await link.boundingBox();
        assert.ok(box && box.height >= 44 && box.x >= 0 && box.x + box.width <= width + 1, file + ' manual link at ' + width + 'px');
      }
      console.log('Manual continuations: ' + fallbacks.length + ' at ' + width + 'px');
      console.log('Non-school layout: ' + routes.length + ' live documents at ' + width + 'px');
    } finally {
      await context.close();
    }
  }
  assert.equal(failures.length, 0, failures.join('\n'));
};
