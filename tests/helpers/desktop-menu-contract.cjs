'use strict';
const assert = require('node:assert/strict');

const routes = ['index.html', 'recent-schools.html', 'statistics.html', 'survey.html', 'culture-reports.html',
  'honor-hall.html', 'school-mbti.html', 'games.html', 'challenge.html'];
const labels = ['홈', '기록 보기', '학교 비교', '참여 통계', '교직문화 리포트', '명예의 전당', '학교 MBTI', '플레이', '챌린지'];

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
  assert.equal(await nav.locator('a').count(), 9);
  assert.equal(await nav.locator('summary:visible, #beaguUnifiedSettings:visible').count(), 0);
  const links = nav.locator(':scope > a[data-home-service]:visible');
  assert.deepEqual(await links.evaluateAll(as => as.map(a => a.getAttribute('href'))), routes, file);
  assert.deepEqual(await links.allTextContents(), labels, file);
  assert.deepEqual(await links.evaluateAll(as => as.map(a => a.getAttribute('aria-label'))), labels, file);
  assert.equal(await links.locator('svg[stroke="currentColor"]:visible').count(), 9);
  const current = nav.locator('[aria-current="page"]');
  assert.ok(await current.count() <= 1);
  const expected = routes.includes(file) ? file :
    ['search.html', 'search-lv1.html', 'school-report.html'].includes(file) ? 'index.html' :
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
    assert.equal(await links.count(), 9, 'all nine destinations remain accessible');
    assert.equal((await nav.boundingBox()).width, expanded ? 208 : 72, file + ' sidebar width');
    assert.equal((await header.boundingBox()).height, height, file + ' stable header');
  };
  await toggle.click();
  await checkState(initial !== 'true');
  if (initial === 'true') await toggle.click();
  await checkState(true);
  await links.first().focus();
  await page.keyboard.press('Escape');
  await checkState(false);
  assert.ok(await toggle.evaluate(el => el === document.activeElement), 'Escape restores focus');
  if (initial === 'true') await toggle.click();
  await checkState(initial === 'true');
}
module.exports = { checkDesktopMenu, routes, labels };
