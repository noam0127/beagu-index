'use strict';
const assert = require('node:assert/strict');

const {routes,labels}=require('./school-menu-contract.cjs');
async function checkSubscriptionMenu(page,section) {
  assert.equal(await section.count(),0,'no separate subscription group');
  const nav=page.locator('[data-school-menu]');
  const recent=nav.locator('[data-school-route=recent]');
  assert.equal(await recent.locator('.bsm-hint').textContent(),'최근 본 곳 · 좋아요 · 구독');
  assert.equal(await recent.getAttribute('href'),'recent-schools.html');
  assert.equal(await recent.isVisible(),await page.evaluate(()=>document.documentElement.dataset.beaguMember==='1'));
}
async function checkDesktopMenu(page) {
  const file = new URL(page.url()).pathname.split('/').pop() || 'index.html';
  const nav = page.locator('#beagu-primary-nav');
  if (await page.locator('#beaguParticipationOverlay').isVisible()) await page.keyboard.press('Escape');
  // v2.01.53 「볼리 같은 코트」: the sidebar is the Bolly menu — always open on desktop, no hamburger toggle.
  await nav.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(await page.locator('#beaguHomeSidebarToggle:visible, #beagu-nav-toggle:visible, #beagu-pocket-toggle:visible').count(), 0, file + ' no desktop toggle');
  assert.equal(await page.locator('.beagu-unified-header .beagu-unified-inner > .beagu-unified-brand:visible').count(), 0, file + ' brand lives in the sidebar');
  assert.equal(await nav.locator('.bsm-head .bsm-brand').count(), 1, file + ' sidebar brand');
  const box = await nav.boundingBox();
  assert.equal(Math.round(box.width), 232, file + ' Bolly sidebar width');
  assert.ok(Math.abs(box.x) <= 1 && Math.abs(box.y) <= 1, file + ' sidebar starts at the top-left');
  const all=nav.locator('a[data-home-service]');
  assert.deepEqual(await all.evaluateAll(as=>as.map(a=>a.getAttribute('href'))),routes,file);
  assert.deepEqual(await all.locator('.bsm-label').allTextContents(),labels,file);
  const more=nav.locator('details.bsm-more'),summary=more.locator('summary');
  assert.equal(await summary.isVisible(),true);
  assert.equal(await more.locator('a').count(),5);
  const expanded=await more.evaluate(n=>n.open);
  if(!expanded)await summary.click();
  const member=await page.evaluate(()=>document.documentElement.dataset.beaguMember==='1');
  const links=nav.locator('a[data-home-service]:visible');
  const visibleRoutes=routes.filter(r=>member||r!=='recent-schools.html');
  assert.deepEqual(await links.evaluateAll(as=>as.map(a=>a.getAttribute('href'))),visibleRoutes,file);
  assert.equal(await links.locator('svg[stroke="currentColor"]:visible').count(),visibleRoutes.length);
  if(!expanded)await summary.click();
  const current = nav.locator('[aria-current="page"]');
  assert.ok(await current.count() <= 1);
  const expected = routes.includes(file) ? file :
    ['search.html', 'search-lv1.html', 'school-report.html'].includes(file) ? 'home.html' :
    /^teacher-(volleyball|run)/.test(file) ? 'games.html' : null;
  if (expected) {
    assert.equal(await current.count(), 1, file + ' active item');
    assert.equal(await current.getAttribute('href'), expected, file);
  }
  assert.equal(await nav.locator('.bsm-group').count(),3);
  await checkSubscriptionMenu(page, nav.locator('.beagu-subscription-section'));
  const main = page.locator('main').first();
  const mainBox = await main.boundingBox();
  if (mainBox && mainBox.width > 0) assert.ok(mainBox.x >= box.x + box.width - 1, file + ' content starts after the sidebar');
  // The Bolly sidebar never collapses: Escape and wheel do not hide it.
  await links.first().focus();
  await page.keyboard.press('Escape');
  assert.equal(await nav.isVisible(), true, file + ' sidebar stays open');
  assert.equal(Math.round((await nav.boundingBox()).width), 232, file + ' sidebar keeps its Bolly width');
}
module.exports = { checkDesktopMenu, checkSubscriptionMenu, routes, labels };
