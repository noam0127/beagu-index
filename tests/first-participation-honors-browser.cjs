'use strict';
// Focused, offline component integration: real page CSS, shared/compact card
// renderers and the actual report honor hook. Production APIs are unused.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const origin = 'http://first-participation-fixture.invalid';
const featureJS = 'js/beagu-first-participation-v1.js';
const featureCSS = 'styles/beagu-first-participation-v1.css';
const cardJS = 'js/school-search-card-v1.js';
const compactJS = 'js/beagu-home-feed-card-v1.js';
const badgeSelector = '.beagu-first-participation-badge';
const tooltipSelector = '.beagu-first-participation-tooltip';
const sheenSelector = '.beagu-first-participation-sheen';
const glintSelector = '.beagu-first-participation-glint';
const targets = [
  { id: '7441058', name: '대전대흥초등학교', year: 2023, rings: 3, tone: 'gold' },
  { id: '9151139', name: '가양초등학교', year: 2024, rings: 1, tone: 'gold' },
  { id: '7321046', name: '인천용현남초등학교', year: 2025, rings: 1, tone: 'gold' },
  { id: '7331195', name: '인천부현초등학교', year: 2026, rings: 2, tone: 'gold' }
];
const nonTargets = [{ id: '7832044', name: '강동초등학교' }, { id: '7001000', name: '일반검증초등학교' }];
const sources = Object.fromEntries(['index.html', 'search.html', 'search-lv1.html', 'school-report.html'].map(file => [file, read(file)]));
for (const [file, html] of Object.entries(sources)) {
  assert.equal(html.split(featureJS).length, 2, file + ': feature script linked once');
  assert.equal(html.split(featureCSS).length, 2, file + ': feature stylesheet linked once');
  assert.ok(html.indexOf(featureJS) < html.indexOf(cardJS), file + ': feature ready before shared card renderer');
}
assert.ok(sources['index.html'].indexOf(featureJS) < sources['index.html'].indexOf(compactJS), 'honor module is ready before the latest home compact renderer');
assert.doesNotMatch(read(featureJS), /\b\d{1,2}:\d{2}:\d{2}\b/, 'public honor module contains no original response timestamps');
assert.doesNotMatch(read(featureJS), /\b(?:requestAnimationFrame|setInterval)\s*\(/, 'metallic shimmer does not run a JavaScript animation loop');
const report = sources['school-report.html'];
const heroStart = report.indexOf('<section class="school-hero" id="reportSchoolBasics"');
const heroEnd = report.indexOf('<nav class="beagu-detail-jumps"', heroStart);
assert.ok(heroStart >= 0 && heroEnd > heroStart, 'real report hero located');
const hero = report.slice(heroStart, heroEnd);
const hookStart = report.indexOf('function renderHonorMembership(){');
const hookEnd = report.indexOf('async function refreshHonorOnly(', hookStart);
assert.ok(hookStart >= 0 && hookEnd > hookStart, 'real report hook located');
const reportHook = report.slice(hookStart, hookEnd);
assert.match(reportHook, /BeaguFirstParticipation\?\.decorate\(/, 'real report hook calls decoration');
const pageStyles = html => (html.match(/<style\b[^>]*>[\s\S]*?<\/style>|<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi) || []).join('\n');
const bodyClass = html => html.match(/<body\b[^>]*class="([^"]*)"/)?.[1] || '';
function fixtureHTML(kind) {
  const home = kind === 'feed' || kind === 'compact';
  const source = sources[home ? 'index.html' : kind === 'report' ? 'school-report.html' : 'search.html'];
  const content = kind === 'report' ? '<div id="mainContent">' + hero + '</div>'
    : home ? '<section id="beaguUnifiedDiscovery"><div id="beaguUnifiedCards" class="region-feed-grid"></div></section>'
      : '<div id="results" class="results"></div>';
  return '<!doctype html><html lang="ko"' + (home ? ' data-unified-ready="1"' : '') + '><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + pageStyles(source) + '</head><body class="' + bodyClass(source) + '">'
    + '<button id="fixtureOutside" type="button" style="width:auto;margin:12px;min-height:44px">안내 닫기 검증</button>'
    + '<main style="max-width:1160px;margin:auto;padding:14px;min-width:0">' + content + '</main>'
    + '<script src="/' + featureJS + '"></script><script src="/' + cardJS + '"></script>'
    + (kind === 'compact' ? '<script src="/' + compactJS + '"></script>' : '') + '</body></html>';
}
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function closed(page) {
  await page.waitForFunction(selector => !document.querySelector(selector) || document.querySelector(selector).hidden, tooltipSelector);
}
async function opened(page, year) {
  const tip = page.locator(tooltipSelector);
  await tip.waitFor({ state: 'visible' });
  assert.equal(await tip.getAttribute('role'), 'tooltip');
  assert.match(await tip.innerText(), new RegExp(String(year)));
  assert.doesNotMatch(await tip.innerText(), /\b\d{1,2}:\d{2}:\d{2}\b/);
  const box = await tip.boundingBox(), width = page.viewportSize().width;
  assert.ok(box.x >= -1 && box.x + box.width <= width + 1, 'tooltip stays within viewport');
}
async function noOverflow(page, label) {
  const geometry = await page.evaluate(() => ({ width: innerWidth, document: document.documentElement.scrollWidth,
    hosts: [...document.querySelectorAll('.school-card, #reportSchoolBasics')].map(el => ({ width: el.clientWidth, scroll: el.scrollWidth })) }));
  assert.ok(geometry.document <= geometry.width + 2, label + ': page horizontal overflow ' + JSON.stringify(geometry));
  assert.ok(geometry.hosts.length && geometry.hosts.every(host => host.width > 0), label + ': component fixtures are visible');
  assert.ok(geometry.hosts.every(host => host.scroll <= host.width + 2), label + ': card contents fit ' + JSON.stringify(geometry));
}
async function capture(page, name) {
  if (!process.env.BEAGU_FIRST_CAPTURE_DIR) return;
  fs.mkdirSync(process.env.BEAGU_FIRST_CAPTURE_DIR, { recursive: true });
  await page.screenshot({ path: path.join(process.env.BEAGU_FIRST_CAPTURE_DIR, name + '.png'), fullPage: page.viewportSize().width >= 768 });
}

async function honorsBrowser(browser) {
    for (const width of [1280, 1024, 769, 390, 320]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, hasTouch: width < 768, reducedMotion: 'reduce' });
      const errors = [], unexpected = [];
      let page;
      try {
        await context.route('**/*', async route => {
          const request = route.request(), url = new URL(request.url()), file = url.pathname.slice(1);
          // Optional source font imports stay offline without replacing the product CSS.
          if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
          if (url.origin !== origin) { unexpected.push(url.origin + url.pathname); return route.abort(); }
          if (/^(feed|compact|search|report)-fixture\.html$/.test(file)) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: fixtureHTML(file.split('-')[0]) });
          if ([featureJS, cardJS, compactJS].includes(file)) return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: read(file) });
          if (/^(styles|css)\/[\w./-]+\.css$/.test(file) && !file.includes('..') && fs.existsSync(path.join(root, file))) {
            return route.fulfill({ contentType: 'text/css; charset=utf-8', body: read(file) });
          }
          if (/^assets\/fonts\/[\w./-]+\.woff2$/.test(file) && !file.includes('..') && fs.existsSync(path.join(root, file))) {
            return route.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(path.join(root, file)) });
          }
          if (request.resourceType() === 'image' || file === 'favicon.ico') return route.abort();
          unexpected.push(file); return route.abort();
        });
        page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        for (const kind of [1024, 769].includes(width) ? ['compact'] : ['feed', 'compact', 'search']) {
          await page.goto(origin + '/' + kind + '-fixture.html');
          await page.evaluate(({ schools, kind, width }) => {
            const S = window.BeaguSchoolSearchCard;
            const home = kind === 'feed' || kind === 'compact';
            const host = document.getElementById(home ? 'beaguUnifiedCards' : 'results');
            window.fixtureLinkActivations = [];
            if (kind === 'compact') {
              // Existing award slots deliberately coexist with the special one.
              // These glyphs are synthetic layout fixtures, not actual awards.
              const award = cls => {
                const link = document.createElement('a'); link.className = cls; link.href = 'honor.html';
                link.setAttribute('aria-label', '검증용 기존 훈장');
                link.innerHTML = '<svg viewBox="0 0 24 28" aria-hidden="true"><circle cx="12" cy="14" r="9" fill="#d6a44c"/></svg>';
                return link;
              };
              window.BeaguHonorUI = {
                historicalCard(card) { const slot = document.createElement('span'); slot.className = 'beagu-honor-card-slot'; slot.append(award('beagu-honor-medal')); card.querySelector('.school-name').append(slot); },
                publicListTrophies(host) { host.append(award('beagu-game-medal')); }
              };
            }
            for (const item of schools) {
              const school = { school_id: item.id, school_name: item.name, sido_standard: '검증지역', support_office: '검증교육지원청',
                establishment: '공립', student_count: 100, teacher_total: 10, male_teacher_ratio: 30, second_grade_teacher_ratio: 20 };
              const percentile = S.percentiles({ publicValues: [30, 40, 50], viewerTier: 0, locked: true });
              const result = kind === 'compact'
                ? BeaguHomeFeedCard.create({ id: item.id, name: item.name, region: school.sido_standard, office: school.support_office, facts: school })
                : S.createCard(school, { level: 0, percentile, directDetail: true, compactFacts: kind === 'feed' });
              if (kind === 'compact') BeaguHomeFeedCard.updateMean(result.card, { status: 'ready', mean: 50, years: [2023, 2024, 2025, 2026], schoolCount: 1 });
              if (home) result.card.dataset.unifiedSource = 'school';
              for (const link of [result.open, result.experience].filter(Boolean)) link.addEventListener('click', event => {
                event.preventDefault(); window.fixtureLinkActivations.push({ id: item.id, href: link.getAttribute('href') });
              });
              host.append(result.card);
            }
            // Match the current desktop shelf ancestors. Its stronger card
            // background/box-shadow rules must not erase the honor treatment.
            if (home && width >= 769) {
              const row = document.createElement('section'), track = document.createElement('div');
              row.className = 'home-topic-row'; track.className = 'home-topic-track';
              track.dataset.topicViewport = ''; track.append(...host.children);
              row.append(track); host.append(row); document.documentElement.dataset.homeTopicRows = '1';
            }
          }, { schools: [...targets, ...nonTargets], kind, width });
          for (const target of targets) {
            const card = page.locator('[data-school-id="' + target.id + '"].school-card');
            assert.equal(await card.getAttribute('data-beagu-first-participation'), String(target.year));
            assert.equal(await card.getAttribute('data-beagu-first-school'), target.id);
            assert.equal(await card.getAttribute('data-beagu-first-rings'), String(target.rings));
            assert.equal(await card.getAttribute('data-beagu-first-tone'), target.tone);
            assert.equal(await card.locator(badgeSelector).count(), 1, kind + ': one badge per school');
            assert.equal(await card.locator(badgeSelector).textContent(), '', 'icon only, no visible year or first participation text');
            assert.equal(await card.locator(badgeSelector+' svg').getAttribute('data-first-kind'),target.year===2023?'first-ever':'first-year');
            assert.equal(await card.locator('.school-name ' + badgeSelector).count(), 1, 'badge joins the actual card identity row');
            assert.equal(await card.locator(':scope > ' + sheenSelector).count(), 1, 'one direct decorative sheen layer');
            assert.equal(await card.locator(sheenSelector).getAttribute('aria-hidden'), 'true', 'decorative sheen stays out of accessibility text');
            assert.equal(await card.locator(sheenSelector).evaluate(el => getComputedStyle(el).pointerEvents), 'none', 'sheen never captures navigation or tooltip input');
            assert.equal(await card.locator(glintSelector).evaluate(el => getComputedStyle(el).animationName), 'none', 'reduced motion disables shimmer');
          }
          for (const school of nonTargets) {
            const card = page.locator('[data-school-id="' + school.id + '"].school-card');
            assert.equal(await card.getAttribute('data-beagu-first-participation'), null, 'non-target is not decorated: ' + school.id);
            assert.equal(await card.locator(badgeSelector).count(), 0);
            assert.equal(await card.locator(sheenSelector).count(), 0);
            assert.equal(await page.evaluate(id => !!BeaguFirstParticipation.get(id), school.id), false);
          }
          const visuals = await page.locator('.school-card').evaluateAll(cards => cards.map(card => {
            const css = getComputedStyle(card); return { id: card.dataset.schoolId, background: css.backgroundImage + '|' + css.backgroundColor,
              edge: css.border + '|' + css.boxShadow + '|' + css.outline };
          }));
          const regular = visuals.find(card => card.id === '7001000');
          for (const target of targets) {
            const style = visuals.find(card => card.id === target.id);
            assert.notEqual(style.edge, regular.edge, 'visible honor border: ' + target.year);
            assert.notEqual(style.background, regular.background, 'metallic gold background: ' + target.year);
          }
          await settle(page); await noOverflow(page, kind + ' ' + width);
          if (kind === 'compact') {
            for (const target of targets) {
              const compact = page.locator('.beagu-feed-card[data-school-id="' + target.id + '"]');
              const title = compact.locator('.beagu-feed-name'), special = compact.locator(badgeSelector);
              assert.equal(await compact.getAttribute('data-feed-compact'), '1', 'actual home compact renderer ' + target.year);
              assert.equal(await title.innerText(), target.name.replace(/초등학교$/, '초'), 'compact short name stays intact');
              assert.equal(await title.getAttribute('title'), target.name, 'full school name remains available');
              assert.equal(await title.getAttribute('aria-label'), target.name + ' 상세 보기');
              const layout = await compact.evaluate(host => {
                const name = host.querySelector('.beagu-feed-name'), heading = host.querySelector('.beagu-feed-title-row');
                const box = node => { const r = node.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
                const range = document.createRange(); range.selectNodeContents(name);
                const css = getComputedStyle(host), nameBox = box(name), text = range.getBoundingClientRect();
                return { card: box(host), name: nameBox, text: { left: text.left, right: text.right, height: text.height },
                  children: [...heading.children].filter(n => n.getBoundingClientRect().width > 0).map(box),
                  header: box(host.querySelector('.beagu-feed-card-header')), metrics: box(host.querySelector('.beagu-feed-metrics')),
                  background: css.backgroundImage, shadow: css.boxShadow, edge: css.borderLeftColor, edgeWidth: css.borderLeftWidth };
              });
              assert.ok(layout.text.left >= layout.name.left - 1 && layout.text.right <= layout.name.right + 1,
                'compact school title is not clipped at ' + width + 'px: ' + JSON.stringify({ school: target.name, ...layout }));
              assert.ok(layout.header.bottom <= layout.metrics.top + 1, 'compact title and medals do not overlap metrics');
              for (const [index, child] of layout.children.entries()) {
                assert.ok(child.left >= layout.card.left && child.right <= layout.card.right + 1, 'compact name and award slots stay within card');
                for (const other of layout.children.slice(index + 1)) {
                  assert.ok(child.right <= other.left + 1 || other.right <= child.left + 1 || child.bottom <= other.top + 1 || other.bottom <= child.top + 1,
                    'compact school title and award slots do not overlap at ' + width + 'px');
                }
              }
              assert.match(layout.background, /^linear-gradient\(115deg,/, 'compact card keeps the metallic gradient');
              for (const color of ['rgb(246, 242, 232)', 'rgb(255, 254, 249)', 'rgb(203, 181, 125)']) assert.ok(layout.background.includes(color), 'compact metallic highlight/shadow ' + color);
              assert.equal((layout.shadow.match(/rgb\(155, 125, 66\)/g) || []).length, target.rings, 'actual compact gold ring count ' + target.year);
              assert.equal(layout.edge, 'rgb(71, 124, 231)', 'existing blue school edge stays visible');
              assert.equal(layout.edgeWidth, '4px');
              assert.deepEqual(await compact.locator('.beagu-feed-metric-value').allTextContents(), ['100', '10', '30%', '20%']);
              assert.equal(await compact.locator('.beagu-feed-mean-value').innerText(), '50.0%', 'existing common mean remains');
              assert.equal(await compact.locator('.beagu-honor-medal').count(), 1, 'ordinary participation slot remains');
              assert.equal(await compact.locator('.beagu-game-medal').count(), 1, 'ordinary trophy slot remains');
              await compact.scrollIntoViewIfNeeded();
              if (width >= 769) {
                await page.locator('#fixtureOutside').hover();
                await compact.hover({ position: { x: 2, y: 42 } }); await opened(page, target.year);
                await page.locator('#fixtureOutside').hover(); await closed(page);
                await compact.hover({ position: { x: 10, y: layout.card.height - 5 } }); await opened(page, target.year);
                await page.locator('#fixtureOutside').hover(); await closed(page);
                await special.focus(); await opened(page, target.year);
                await special.press('Escape'); await closed(page);
              } else {
                await special.tap(); await opened(page, target.year);
                assert.equal(await page.locator(tooltipSelector).getAttribute('data-school-id'), target.id);
                await page.locator('#fixtureOutside').tap(); await closed(page);
                assert.ok((await special.boundingBox()).height >= 44, 'compact mobile special badge is touch sized');
              }
            }
            const ordinary = page.locator('.beagu-feed-card[data-school-id="7001000"]');
            assert.equal(await ordinary.evaluate(el => getComputedStyle(el).backgroundImage), 'none', 'ordinary compact card has no gold background');
            assert.equal(await ordinary.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
            assert.equal(await ordinary.locator('.beagu-feed-name').evaluate(el => getComputedStyle(el).whiteSpace), 'nowrap', 'ordinary compact title keeps one-line layout');
            assert.equal(await ordinary.locator('[data-feed-metric]').count(), 4, 'ordinary compact metrics remain');
            assert.equal(await ordinary.locator('.beagu-honor-medal,.beagu-game-medal').count(), 2, 'ordinary compact awards remain');
            assert.deepEqual(await page.evaluate(() => fixtureLinkActivations), [], 'compact honor hover/focus/tap does not navigate');
          }
          const card = page.locator('.school-card[data-school-id="7441058"]');
          const badge = card.locator(badgeSelector);
          await card.scrollIntoViewIfNeeded();
          if ((kind === 'feed' || kind === 'compact') && [1280, 390].includes(width)) {
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            await page.waitForFunction(() => document.querySelector('.school-card[data-school-id="7441058"]')?.getAttribute('data-beagu-first-visible') === '1');
            const animation = await card.locator(glintSelector).evaluate(el => { const css = getComputedStyle(el); return {
              name: css.animationName, duration: css.animationDuration, state: css.animationPlayState }; });
            assert.equal(animation.name, 'beagu-first-metal-sheen', 'CSS shimmer is available on desktop and touch layouts');
            assert.equal(animation.duration, '12s', 'shimmer has a slow twelve-second cycle');
            assert.equal(animation.state, 'running', 'visible card runs its CSS shimmer');
            if (width === 1280) {
              // createCard decorates before append. Feed refreshes can then
              // detach/reinsert that same node or scroll it outside the shelf.
              await card.evaluate(host => { window.fixtureMotionNode = host; window.fixtureMotionParent = host.parentNode;
                window.fixtureMotionNext = host.nextSibling; host.remove(); });
              await page.waitForFunction(() => !fixtureMotionNode.hasAttribute('data-beagu-first-visible'));
              await page.evaluate(() => { fixtureMotionParent.insertBefore(fixtureMotionNode, fixtureMotionNext);
                fixtureMotionNode.scrollIntoView({ block: 'nearest', inline: 'start', behavior: 'instant' }); });
              await page.waitForFunction(() => fixtureMotionNode.getAttribute('data-beagu-first-visible') === '1');
              assert.equal(await card.locator(glintSelector).evaluate(el => getComputedStyle(el).animationPlayState), 'running', 'reinserted card resumes CSS shimmer');
              await card.evaluate(host => { const track = host.closest('.home-topic-track'); track.scrollTo({ left: track.scrollWidth, behavior: 'instant' }); });
              await page.waitForFunction(() => !fixtureMotionNode.hasAttribute('data-beagu-first-visible'));
              assert.equal(await card.locator(glintSelector).evaluate(el => getComputedStyle(el).animationPlayState), 'paused', 'offscreen card pauses its CSS shimmer');
              await card.evaluate(host => host.closest('.home-topic-track').scrollTo({ left: 0, behavior: 'instant' }));
              await page.waitForFunction(() => fixtureMotionNode.getAttribute('data-beagu-first-visible') === '1');
              await page.evaluate(() => { delete window.fixtureMotionNode; delete window.fixtureMotionParent; delete window.fixtureMotionNext; });
            }
            await page.emulateMedia({ reducedMotion: 'reduce' });
            assert.equal(await card.locator(glintSelector).evaluate(el => getComputedStyle(el).animationName), 'none');
            assert.equal(await card.locator(sheenSelector).evaluate(el => getComputedStyle(el).display), 'none', 'reduced motion removes the moving overlay');
          }
          if (width === 1280 && (kind === 'feed' || kind === 'compact')) {
            await card.hover({ position: { x: 2, y: 42 } }); await opened(page, 2023);
            await card.hover({ position: { x: 10, y: 65 } }); await opened(page, 2023);
            await page.locator('#fixtureOutside').hover(); await closed(page);
            await badge.focus(); await opened(page, 2023);
            assert.equal(await badge.getAttribute('aria-expanded'), 'true');
            assert.equal(await badge.getAttribute('aria-describedby'), await page.locator(tooltipSelector).getAttribute('id'));
            await badge.press('Enter'); await opened(page, 2023);
            await badge.press('Enter'); await closed(page);
            await badge.press('Space'); await opened(page, 2023);
            await badge.press('Escape'); await closed(page);
            await badge.press('Space'); await opened(page, 2023);
            await badge.press('Space'); await closed(page);
          }
          if (width < 768) {
            await page.locator('#fixtureOutside').tap();
            await badge.tap(); await opened(page, 2023);
            await page.locator('#fixtureOutside').tap(); await closed(page);
          } else {
            await page.locator('#fixtureOutside').click();
            await badge.click(); await opened(page, 2023);
          }
          assert.deepEqual(await page.evaluate(() => fixtureLinkActivations), [], 'badge activation must not open a school or game');
          assert.ok((await badge.boundingBox()).height >= 24, 'badge remains usable without hiding the school name');
          if ((kind === 'feed' && width !== 320) || kind === 'compact') await capture(page, kind + '-' + width);
          await page.locator('#fixtureOutside').click(); await closed(page);
          await card.locator('.school-name-link').click();
          if (kind !== 'compact') assert.equal(await card.locator('.court-school-experience').getAttribute('href'), 'teacher-volleyball.html?school_id=7441058');
          if (kind === 'search') await card.locator('.court-school-experience').click();
          assert.deepEqual(await page.evaluate(() => fixtureLinkActivations.map(item => item.href)),
            ['school-report.html?school_id=7441058', ...(kind === 'search' ? ['teacher-volleyball.html?school_id=7441058'] : [])], 'existing school and game links remain usable');
          await page.evaluate(() => {
            const host = document.querySelector('.school-card[data-school-id="7441058"]');
            for (let i = 0; i < 8; i++) BeaguFirstParticipation.decorate(host, '7441058');
          });
          assert.equal(await card.locator(badgeSelector).count(), 1, 'redecoration does not duplicate a badge');
          assert.equal(await card.locator(sheenSelector).count(), 1, 'redecoration does not duplicate shimmer');
          assert.ok(await page.locator(tooltipSelector).count() <= 1, 'one reusable tooltip');
          await badge.focus(); await opened(page, 2023);
          await page.evaluate(() => BeaguFirstParticipation.decorate(document.querySelector('.school-card[data-school-id="7441058"]'), '7832044'));
          assert.equal(await card.locator(badgeSelector).count(), 0, 'switching to excluded school clears badge');
          assert.equal(await card.locator(sheenSelector).count(), 0, 'switching to excluded school clears shimmer');
          assert.equal(await card.getAttribute('data-beagu-first-visible'), null, 'school switch clears shimmer visibility state');
          assert.equal(await card.getAttribute('data-beagu-first-participation'), null);
          await closed(page);
          await page.mouse.move(0, 0); await settle(page);
          const cleaned = await card.evaluate(el => { const css = getComputedStyle(el); return {
            background: css.backgroundImage + '|' + css.backgroundColor, edge: css.border + '|' + css.boxShadow + '|' + css.outline }; });
          assert.equal(cleaned.background, regular.background, 'school switch restores the ordinary background');
          assert.equal(cleaned.edge, regular.edge, 'school switch removes the special border');
          await noOverflow(page, kind + ' after cleanup ' + width);
        }
        if ([1024, 769].includes(width)) {
          assert.deepEqual(errors, [], 'no compact browser exceptions');
          assert.deepEqual(unexpected, [], 'no compact production or unexpected data requests');
          continue;
        }
        await page.goto(origin + '/report-fixture.html');
        await page.mouse.move(0, 0);
        await page.evaluate(hook => {
          const render = new Function('state', '$', 'remembered', hook + '\nrenderHonorMembership();');
          window.fixtureRenderReport = (id, name, demo = false) => {
            document.getElementById('schoolName').textContent = name;
            document.getElementById('regionText').textContent = '검증지역';
            document.getElementById('schoolOffice').textContent = '검증교육지원청';
            render({ school: { school_id: id }, demo, tier: 0, authLevel: 0, authToken: null, publicParticipationByYear: null },
              key => document.getElementById(key), () => null);
          };
        }, reportHook);
        const detail = page.locator('#reportSchoolBasics');
        const plainDetail = await detail.evaluate(el => { const css = getComputedStyle(el); return {
          background: css.backgroundImage + '|' + css.backgroundColor, edge: css.border + '|' + css.boxShadow + '|' + css.outline }; });
        for (const target of targets) {
          await page.evaluate(target => fixtureRenderReport(target.id, target.name), target);
          assert.equal(await detail.getAttribute('data-beagu-first-participation'), String(target.year), 'actual report hook ' + target.year);
          assert.equal(await detail.locator('.beagu-report-name-row ' + badgeSelector).count(), 1);
          assert.equal(await detail.locator(sheenSelector).count(), 1, 'detail school changes keep one shimmer layer');
          const style = await detail.evaluate(el => { const css = getComputedStyle(el); return {
            background: css.backgroundImage + '|' + css.backgroundColor, edge: css.border + '|' + css.boxShadow + '|' + css.outline }; });
          assert.notEqual(style.edge, plainDetail.edge, 'visible detail border: ' + target.year);
          assert.notEqual(style.background, plainDetail.background, 'metallic gold detail background: ' + target.year);
          await settle(page); await noOverflow(page, 'report ' + target.year + ' ' + width);
        }
        await page.evaluate(() => fixtureRenderReport('7441058', '대전대흥초등학교'));
        if (width === 1280) {
          await detail.hover({ position: { x: 2, y: 42 } }); await opened(page, 2023);
          await page.locator('#fixtureOutside').hover(); await closed(page);
        }
        await detail.locator(badgeSelector).click(); await opened(page, 2023);
        if (width !== 390) await capture(page, 'report-' + width);
        await page.evaluate(() => fixtureRenderReport('7832044', '강동초등학교'));
        assert.equal(await detail.locator(badgeSelector).count(), 0); await closed(page);
        assert.equal(await detail.locator(sheenSelector).count(), 0, 'excluded detail has no shimmer');
        await page.evaluate(() => fixtureRenderReport('7441058', '대전대흥초등학교', true));
        assert.equal(await detail.getAttribute('data-beagu-first-participation'), null, 'demo report cannot inherit a real-school award');
        assert.deepEqual(errors, [], 'no browser exceptions');
        assert.deepEqual(unexpected, [], 'no production or unexpected data requests');
      } catch (error) {
        if (page) await capture(page, 'failure-' + width).catch(() => {});
        throw error;
      } finally { await context.close(); }
    }
    console.log('first participation honors PASS: 4 metallic gold schools, exclusions, actual compact home + shared feed/search cards, 3/1/1/2 painted rings, uncut compact titles and existing awards at 1280/1024/769/390/320, report hook, pointer/keyboard/touch, CSS shimmer/reduced motion, navigation, cleanup and overflow');
}
module.exports = honorsBrowser;
if (require.main === module) (async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'],
    ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try { await honorsBrowser(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
