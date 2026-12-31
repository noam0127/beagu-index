'use strict';
const assert = require('node:assert/strict');

const routes = ['index.html', 'home.html', 'participate.html', 'recent-schools.html', 'challenge.html', 'member-card.html', 'store.html', 'region-finder.html', 'statistics.html', 'survey.html', 'honor-hall.html', 'school-mbti.html', 'games.html', 'culture-reports.html', 'guide.html'];
const labels = ['기본대화','둘러보기','설문참여','나의 기록','챌린지','회원증','스토어','지역찾기','지역·학교비교','통계','명예의 전당','학교 MBTI','플레이','리포트','안내'];

// Non-card pages must defer private reads until the signed-in visitor requests the list.
async function checkSubscriptionMenu(page, section) {
  const signedIn = await page.evaluate(() => /^[a-f0-9]{64}$/.test(localStorage.getItem('beagu-level-session-v1') || ''));
  assert.equal(await section.count(), 1);
  if (signedIn) {
    // v2.02.28: 「내 구독 보기」 클릭 없이도 로그인 상태면 구독 학교 목록을 자동으로 불러와 보여 준다.
    const handle = await section.elementHandle();
    if (handle) await page.waitForFunction((node) => node && !String(node.textContent || '').includes('구독 확인 중'), handle, { timeout: 8000 }).catch(() => {});
    const text = await section.innerText();
    assert.ok(!text.includes('내 구독 보기'), 'subscription loads without click');
    if (await section.locator('ul li a').count() > 0) {
      assert.equal(await section.locator('button').count(), 0);
    } else {
      // v2.02.28m: 잠금 상태는 긴 안내문 없이 「🔒 Lv.0」 잠금 항목 하나만 보여 준다.
      assert.match(text, /🔒 Lv\.0|구독 목록을 불러오지 못했어요|구독한 학교가 없습니다/);
    }
  } else {
    // v2.02.25: 회원 세션(Lv.0 등)으로 메뉴를 연 직후에는 「구독 확인 중…」이 먼저 그려질 수 있으니 상태가 정해질 때까지 기다린다.
    const handle = await section.elementHandle();
    if (handle) await page.waitForFunction((node) => node && !String(node.textContent || '').includes('구독 확인 중'), handle, { timeout: 8000 }).catch(() => {});
    // v2.02.28m: 비회원 구독 메뉴 — 긴 안내문 삭제, 「🔒 Lv.0」 표시 + 누르면 회원번호 입력/회원번호 만들기 창.
    assert.equal(await section.locator('p').count(), 0);
    assert.equal(await section.locator('button').count(), 0);
    const lock = section.locator('a.beagu-sub-lock');
    assert.equal(await lock.count(), 1);
    assert.equal((await lock.innerText()).trim(), '🔒 Lv.0');
    assert.equal(await lock.getAttribute('href'), '#subscription-lv0');
    assert.equal(await lock.getAttribute('role'), 'button');
    assert.equal(await lock.getAttribute('aria-label'), '구독 · Lv.0 잠금 · 눌러서 회원번호 입력');
  }
}
async function checkDesktopMenu(page) {
  const file = new URL(page.url()).pathname.split('/').pop() || 'index.html';
  const nav = page.locator('#beagu-primary-nav');
  if (await page.locator('#beaguParticipationOverlay').isVisible()) await page.keyboard.press('Escape');
  // v2.01.53 「볼리 같은 코트」: the sidebar is the Bolly menu — always open on desktop, no hamburger toggle.
  await nav.waitFor({ state: 'visible', timeout: 10000 });
  assert.equal(await page.locator('#beaguHomeSidebarToggle:visible, #beagu-nav-toggle:visible, #beagu-pocket-toggle:visible').count(), 0, file + ' no desktop toggle');
  assert.equal(await page.locator('.beagu-unified-header .beagu-unified-inner > .beagu-unified-brand:visible').count(), 0, file + ' brand lives in the sidebar');
  assert.equal(await nav.locator(':scope > a.beagu-unified-brand, :scope > a.beagu-menu-brand').count(), 1, file + ' sidebar brand');
  const box = await nav.boundingBox();
  assert.equal(Math.round(box.width), 232, file + ' Bolly sidebar width');
  assert.ok(Math.abs(box.x) <= 1 && Math.abs(box.y) <= 1, file + ' sidebar starts at the top-left');
  // v2.01.17: the subscription section may add its level-guide link inside nav.
  assert.equal(await nav.locator('a').evaluateAll(as => as.filter(a => !a.closest('.beagu-subscription-section') && !a.matches('.beagu-unified-brand,.beagu-menu-brand')).length), routes.length);
  assert.equal(await nav.locator('summary:visible, #beaguUnifiedSettings:visible').count(), 0);
  // v2.02.25: 「나의 기록」은 회원번호로 로그인(Lv.0부터)한 회원에게만 보인다 — 비회원 메뉴에서는 감춰진다.
  // 게이트 스크립트를 스텁으로 바꾼 테스트에서는 dataset이 없다 → 게이트가 감추지 않으므로 전체 메뉴를 기대한다.
  const member = await page.evaluate(() => document.documentElement.dataset.beaguMember !== '0');
  const visibleRoutes = member ? routes : routes.filter((r) => r !== 'recent-schools.html');
  const visibleLabels = labels.filter((_, i) => visibleRoutes.includes(routes[i]));
  const links = nav.locator('a[data-home-service]:visible');
  assert.deepEqual(await links.evaluateAll(as => as.map(a => a.getAttribute('href'))), visibleRoutes, file);
  assert.deepEqual(await links.allTextContents(), visibleLabels, file);
  assert.deepEqual(await links.evaluateAll(as => as.map(a => a.getAttribute('aria-label'))), visibleLabels, file);
  assert.equal(await links.locator('svg[stroke="currentColor"]:visible').count(), visibleRoutes.length);
  const current = nav.locator('[aria-current="page"]');
  assert.ok(await current.count() <= 1);
  const expected = routes.includes(file) ? file :
    ['search.html', 'search-lv1.html', 'school-report.html'].includes(file) ? 'home.html' :
    /^teacher-(volleyball|run)/.test(file) ? 'games.html' : null;
  if (expected) {
    assert.equal(await current.count(), 1, file + ' active item');
    assert.equal(await current.getAttribute('href'), expected, file);
  }
  assert.deepEqual(await nav.locator('h3').allTextContents(), ['나의 페이지', '구독']);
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
