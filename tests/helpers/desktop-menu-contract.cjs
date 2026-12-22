'use strict';
const assert = require('node:assert/strict');

const routes = ['index.html', 'home.html', 'recent-schools.html', 'challenge.html', 'statistics.html', 'survey.html', 'honor-hall.html', 'school-mbti.html', 'games.html', 'culture-reports.html', 'guide.html'];
const labels = ['볼리','둘러보기','나의 기록','챌린지','비교','참여통계','명예의 전당','학교 MBTI','플레이','리포트','안내'];

// Non-card pages must defer private reads until the signed-in visitor requests the list.
async function checkSubscriptionMenu(page, section) {
  const deferred = await page.evaluate(() => !window.BeaguSchoolSubscription &&
    /^[a-f0-9]{64}$/.test(localStorage.getItem('beagu-level-session-v1') || ''));
  assert.equal(await section.count(), 1);
  if (deferred) {
    const button = section.getByRole('button', { name: '내 구독 보기', exact: true });
    assert.equal(await button.count(), 1);
    assert.ok(await button.isVisible());
    assert.equal(await section.locator('p,a').count(), 0);
  } else {
    assert.equal(await section.locator('p').innerText(), '구독은 Lv.1 이상 개인참여코드로 로그인한 회원만 이용할 수 있어요. 공통참여코드나 Lv.0 코드로는 구독할 수 없으니, 개인참여코드로 다시 로그인해 주세요.');
    // v2.01.17 quickwins: locked/idle subscription state links to the level guide.
    assert.equal(await section.locator('button').count(), 0);
    const guide = section.locator('a');
    assert.equal(await guide.count(), 1);
    assert.equal(await guide.innerText(), '레벨 안내 보기');
    assert.equal(await guide.getAttribute('href'), 'levels.html');
  }
}
async function checkDesktopMenu(page) {
  const file = new URL(page.url()).pathname.split('/').pop() || 'index.html';
  const nav = page.locator('#beagu-primary-nav'), toggle = page.locator('#beaguHomeSidebarToggle');
  if (await page.locator('#beaguParticipationOverlay').isVisible()) await page.keyboard.press('Escape');
  await toggle.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(await page.locator('#beagu-nav-toggle:visible, #beagu-pocket-toggle:visible').count(), 0);
  assert.equal(await toggle.getAttribute('aria-controls'), 'beagu-primary-nav');
  const target = await toggle.boundingBox();
  assert.ok(target.x >= 0 && target.width >= 44 && target.height >= 44, file + ' sidebar toggle target');
  assert.equal(await toggle.locator('svg:visible').count(), 1);
  // v2.01.17: the subscription section may add its level-guide link inside nav.
  assert.equal(await nav.locator('a').evaluateAll(as => as.filter(a => !a.closest('.beagu-subscription-section')).length), routes.length);
  assert.equal(await nav.locator('summary:visible, #beaguUnifiedSettings:visible').count(), 0);
  const links = nav.locator(':scope > a[data-home-service]:visible');
  assert.deepEqual(await links.evaluateAll(as => as.map(a => a.getAttribute('href'))), routes, file);
  assert.deepEqual(await links.allTextContents(), labels, file);
  assert.deepEqual(await links.evaluateAll(as => as.map(a => a.getAttribute('aria-label'))), labels, file);
  assert.equal(await links.locator('svg[stroke="currentColor"]:visible').count(), routes.length);
  const current = nav.locator('[aria-current="page"]');
  assert.ok(await current.count() <= 1);
  const expected = routes.includes(file) ? file :
    ['search.html', 'search-lv1.html', 'school-report.html'].includes(file) ? 'home.html' :
    /^teacher-(volleyball|run)/.test(file) ? 'games.html' : null;
  if (expected) {
    assert.equal(await current.count(), 1, file + ' active item');
    assert.equal(await current.getAttribute('href'), expected, file);
  }

  const initial = await toggle.getAttribute('aria-expanded');
  assert.ok(['true', 'false'].includes(initial));
  const header = page.locator('.beagu-unified-header');
  const height = (await header.boundingBox()).height;
  const checkState = async expanded => {
    assert.equal(await toggle.getAttribute('aria-expanded'), String(expanded));
    assert.equal(await links.count(), routes.length, 'all eight destinations remain accessible');
    assert.equal((await nav.boundingBox()).width, expanded ? 208 : 72, file + ' sidebar width');
    assert.equal((await header.boundingBox()).height, height, file + ' stable header');
  };
  await toggle.click();
  await checkState(initial !== 'true');
  if (initial === 'true') await toggle.click();
  await checkState(true);
  assert.deepEqual(await nav.locator('h3').allTextContents(),['나의 페이지','구독']);
  await checkSubscriptionMenu(page, nav.locator('.beagu-subscription-section'));
  await links.first().focus();
  await page.keyboard.press('Escape');
  await checkState(false);
  assert.ok(await toggle.evaluate(el => el === document.activeElement), 'Escape restores focus');
  if (initial === 'true') await toggle.click();
  await checkState(initial === 'true');
}
module.exports = { checkDesktopMenu, checkSubscriptionMenu, routes, labels };
