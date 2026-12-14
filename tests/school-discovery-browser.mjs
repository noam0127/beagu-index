import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import fs from 'node:fs';

const read = path => fs.readFileSync(path, 'utf8');
const discovery = read('js/school-discovery-v1.js');
const cardRenderer = read('js/school-search-card-v1.js');
const mbtiParser = read('js/mbti-registered-transport-v12307.js');
const mbtiChip = read('js/mbti-chip.js');
const feed = read('js/today-school-feed-v1.js');
const styles = read('styles/school-discovery-v1.css') + '\n' + read('styles/beagu-card-edge-v1.css');
const selector = '#reportSimilarSchools .discovery-card-grid > .school-card';

async function ready(page, count = 12) {
  await page.waitForFunction(({ selector, count }) => document.querySelectorAll(selector).length === count && document.querySelector('#reportSimilarSchools .discovery-card-grid')?.getAttribute('aria-busy') === 'false', { selector, count });
  // Production cards use content-visibility:auto. WebKit correctly skips the
  // offscreen subtree until the reader scrolls to it; inspect rendered text
  // only after the first actual card has entered the viewport and painted.
  await page.locator(selector).first().scrollIntoViewIfNeeded();
  await settle(page);
  await page.waitForFunction(selector => !!document.querySelector(selector)?.innerText.trim(), selector);
}
const identities = page => page.locator(selector).evaluateAll(cards => cards.map(card => card.dataset.schoolId));
const settle = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

async function fixture(browser, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => route.request().url() === 'https://fixture.invalid/'
    ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:16px}#detailContent{min-height:950px}button{min-height:44px}</style><main id="mainContent" data-report-panel="basics"><section id="detailContent"><h1>검증 학교 상세</h1></section><section id="reportSimilarSchools" hidden></section><section id="beaguTodaySchoolFeed"><h2>오늘의 학교</h2><p class="discovery-description"></p><ul class="discovery-list"></ul><p class="discovery-status"></p></section></main></html>' })
    : route.abort());
  await page.goto('https://fixture.invalid/');
  await page.addStyleTag({ content: styles });
  await page.evaluate(options => {
    window.options = options;
    const ids = Array.from({ length: 6000 }, (_, i) => String(1000000 + i));
    const data = {
      schema_version: 2, source: 'public.schools', count: ids.length,
      generated_at: '2026-12-09T00:00:00Z',
      rows: ids.map((id, i) => [id, i === 11 || i === 12 ? '동명초등학교' : '테스트학교 ' + i, '지역', '긴 이름의 교육지원청 예시', '공립'])
    };
    window.SUPABASE_URL = 'https://fixture.invalid';
    window.calls = [];
    window.pending = [];
    window.directoryReads = 0;
    window.directoryAborts = 0;
    window.pendingDirectoryResponses = [];
    window.ctx = {
      id: ids[0], demo: false, level: 0, token: '', generation: 1,
      // Historical neighbors differ from the monotonic school-size order:
      // school 13 has the anchor's historical mean while school 1 is nearest
      // in size. Both sources must therefore contribute distinct first-page cards.
      index: new Map(ids.slice(0, 60).map((id, i) => [id, { percentiles: [20 + (i % 13) / 2, 40 + (i % 13) / 2, 60 + (i % 13) / 2] }]))
    };
    const basics = new Map(ids.slice(0, 150).map((id, i) => [id, { student_count: 320 + i, teacher_total: 12, male_teacher_ratio: 40, second_grade_teacher_ratio: 20 }]));
    window.BeaguPublicSchoolBasics2026 = {
      index: async () => basics,
      render(host, profile) {
        const facts = document.createElement('div');
        facts.className = 'glory-facts';
        const fact = document.createElement('div');
        fact.className = 'glory-fact';
        const label = document.createElement('span'), value = document.createElement('strong');
        label.className = 'glory-fact-label'; label.textContent = '학생 수';
        value.className = 'glory-fact-value'; value.textContent = profile ? profile.student_count + '명' : '자료 없음';
        fact.append(label, value); facts.append(fact); host.replaceChildren(facts);
      }
    };
    window.BeaguVerifyLevelSession = async () => ({ ok: true, json: async () => ({ level: options.verificationLevel ?? ctx.level, provisional: false }) });
    const response = (body, status = 200) => ({ ok: status === 200, status, json: async () => body });
    function reply(body) {
      if (body.action === 'percentiles') return response({ values: Object.fromEntries([...body.schoolIds.map(id => [id, 93.7]), ['9999999', 99.9]]) });
      if (body.action === 'batch') {
        const edition = '2026:1:12';
        return response({ status: 'ready', level: 2, edition, values: Object.fromEntries(body.schoolIds.map(id => [id, { status: 'published', schoolId: id, year: 2026, edition, type: 'ENFJ' }])) });
      }
      if (options.denySimilarity) return response({}, 403);
      const common = { status: 'ready', level: 2, schoolId: body.schoolId };
      if (body.action === 'similar-current') return response({
        ...common, year: options.invalidSimilarity ? 2025 : 2026, target: 60,
        matches: [{ schoolId: ids[99], value: 61 }, { schoolId: ids[99], value: 61 }, { schoolId: body.schoolId, value: 60 }, { schoolId: ids[103], value: NaN }, { schoolId: ids[104], value: 59 }]
      });
      return response({ ...common, type: 'ENFJ', edition: options.invalidSimilarity ? '2026:0:12' : '2026:1:12', matches: [{ schoolId: ids[99], type: 'ENFJ' }, { schoolId: ids[101], type: 'ENFJ' }, { schoolId: ids[102], type: 'INTJ' }] });
    }
    window.fetch = async (url, request) => {
      if (url.startsWith('data/')) {
        directoryReads++;
        if (!options.deferDirectory) return response(data);
        return new Promise((resolve, reject) => {
          const signal = request?.signal;
          let settled = false;
          const cleanup = () => signal?.removeEventListener('abort', abort);
          const abort = () => {
            if (settled) return;
            settled = true; directoryAborts++; cleanup();
            reject(new DOMException('Directory request aborted', 'AbortError'));
          };
          pendingDirectoryResponses.push(() => {
            if (settled) return;
            settled = true; cleanup(); resolve(response(data));
          });
          if (signal?.aborted) abort();
          else signal?.addEventListener('abort', abort, { once: true });
        });
      }
      if (url.includes('feed=today')) {
        calls.push({ action: 'feed' });
        return response({ status: 'ready', asOf: new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), window: 'previous7', rows: [{ school_id: ids[1], school_name: '피드학교', region: '지역', visitors: 999, visitor_digest: 'must-not-render' }] });
      }
      const body = JSON.parse(request.body);
      calls.push(body);
      const similarity = ['similar-current', 'similar'].includes(body.action);
      if ((similarity && options.deferSimilarity) || (body.action === 'percentiles' && options.deferHydration)) {
        // Deliberately permit a transport response after cancellation: the client
        // must reject its stale context independently of AbortController support.
        return new Promise(resolve => pending.push({ body, release: () => resolve(reply(body)) }));
      }
      return reply(body);
    };
    window.releasePending = () => pending.splice(0).forEach(item => item.release());
    window.releaseDirectory = () => pendingDirectoryResponses.splice(0).forEach(release => release());
    window.setLevel = level => {
      ctx.level = level; ctx.token = level ? 'a'.repeat(64) : ''; ctx.generation++;
      if (level) localStorage.setItem('beagu-level-session-v1', ctx.token);
      else localStorage.removeItem('beagu-level-session-v1');
      BeaguSchoolDiscovery.update(() => ctx);
    };
    window.setVisibility = hidden => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    };
  }, options);
  for (const source of [cardRenderer, mbtiParser, mbtiChip, discovery, feed]) await page.addScriptTag({ content: source });
  await page.evaluate(level => setLevel(level), options.level || 0);
  return { page, errors, close: () => context.close() };
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch({ headless: true, ...(engine === chromium && process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    // Native shared-card rendering and both ways to append the next twelve cards.
    let f = await fixture(browser), page = f.page;
    await ready(page);
    const root = page.locator('#reportSimilarSchools');
    assert.equal(await root.locator('.discovery-tabs,select,.discovery-list,.discovery-upgrade').count(), 0, 'old filter controls and compact lists are removed');
    assert.equal(await root.locator('.school-name-link').count(), 12, 'canonical cards keep their original detail links');
    assert.equal(await root.locator('.percentile-panel').count(), 12);
    assert.equal(await root.locator('.glory-facts').count(), 12);
    assert.deepEqual(await page.evaluate(() => calls.filter(call => call.action !== 'feed')), [], 'Lv0 makes no protected requests');
    await page.evaluate(() => { window.firstDiscoveryCard = document.querySelector('.discovery-card-grid').firstElementChild; document.querySelector('.discovery-more').click(); });
    await ready(page, 24);
    assert.equal(await page.evaluate(() => firstDiscoveryCard === document.querySelector('.discovery-card-grid').firstElementChild), true, 'append preserves existing card nodes');
    // Enter the observer's 240px lookahead without focusing/anchoring the
    // sentinel itself. Appending cards then moves it beyond that lookahead.
    await page.evaluate(() => {
      const sentinel = document.querySelector('.discovery-sentinel');
      window.scrollTo({ top: scrollY + sentinel.getBoundingClientRect().top - innerHeight - 120, behavior: 'instant' });
    });
    await ready(page, 36);
    await page.evaluate(() => window.scrollTo(0, 0));
    const ids = await identities(page);
    assert.equal(new Set(ids).size, ids.length, 'automatic and manual appends never repeat a school');
    assert.ok(!ids.includes('1000000'), 'the current school is excluded');
    assert.ok(ids.includes('1000011') && ids.includes('1000012'), 'same-name schools preserve separate IDs');
    for (const panel of ['basics', 'history', 'ai']) {
      await page.evaluate(panel => document.getElementById('mainContent').dataset.reportPanel = panel, panel);
      assert.equal(await root.isVisible(), true, 'recommendations remain below the ' + panel + ' panel');
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await settle(page);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), 'no horizontal overflow at ' + width);
      assert.ok((await root.locator('.discovery-more').boundingBox()).height >= 44, 'manual append is a touch target');
    }
    const home = page.locator('#beaguTodaySchoolFeed');
    await home.locator('li').first().waitFor();
    assert.match(await home.innerText(), /최근 7일/);
    assert.doesNotMatch(await home.innerText(), /999|must-not-render/, 'shared home stylesheet preserves aggregate-only privacy');
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')));
    assert.equal(await page.evaluate(() => calls.filter(call => call.action === 'feed').length), 1, 'home feed stays single-flight');
    assert.deepEqual(f.errors, []);
    await f.close();

    // The immutable directory request is shared across view changes. Its own
    // lifetime must survive cancellation of the school that requested it first.
    f = await fixture(browser, { deferDirectory: true }); page = f.page;
    await page.waitForFunction(() => directoryReads === 1 && pendingDirectoryResponses.length === 1);
    await page.evaluate(() => { ctx.id = '1000020'; ctx.generation++; BeaguSchoolDiscovery.update(() => ctx); });
    await settle(page);
    assert.equal(await page.locator(selector).count(), 0, 'new school waits for the existing directory response');
    assert.deepEqual(await page.evaluate(() => ({ reads: directoryReads, aborts: directoryAborts })), { reads: 1, aborts: 0 }, 'changing school preserves one live shared directory request');
    await page.evaluate(() => releaseDirectory());
    await ready(page);
    const directorySwitchIds = await identities(page);
    assert.ok(!directorySwitchIds.includes('1000020'), 'the newly selected school is excluded after the shared read completes');
    assert.deepEqual(directorySwitchIds.slice(0, 2), ['1000019', '1000021'], 'recommendations use the new school anchor');
    assert.equal(await page.evaluate(() => directoryReads), 1, 'shared directory resolution needs no retry fetch');
    assert.deepEqual(f.errors, []);
    await f.close();

    f = await fixture(browser, { level: 1 }); page = f.page;
    await ready(page);
    assert.deepEqual(await page.evaluate(() => calls.filter(call => ['similar-current', 'similar', 'batch'].includes(call.action))), [], 'Lv1 does not fetch current/MBTI similarity or MBTI cards');
    assert.equal(await page.locator(selector + '[data-recommendation-kind="history"]').count() > 0, true, 'Lv1 historical similarity remains available');
    assert.deepEqual(await page.locator(selector).evaluateAll(cards => cards.slice(0, 2).map(card => [card.dataset.schoolId, card.dataset.recommendationKind])), [['1000001', 'size'], ['1000013', 'history']], 'different nearest-size and nearest-history schools both lead the feed');
    assert.match(await page.locator(selector).first().innerText(), /93\.7%/, 'existing Lv1 card percentile authorization is retained');
    await page.evaluate(() => document.querySelector('.discovery-more').click());
    await ready(page, 24);
    const batches = await page.evaluate(() => calls.filter(call => call.action === 'percentiles').map(call => call.schoolIds));
    assert.equal(batches.length, 2);
    assert.ok(batches.every(ids => ids.length === 12));
    assert.equal(new Set(batches.flat()).size, 24, 'card hydration only requests each newly appended page');
    assert.deepEqual(f.errors, []);
    await f.close();

    f = await fixture(browser, { level: 2 }); page = f.page;
    await ready(page);
    assert.deepEqual((await identities(page)).slice(0, 3), ['1000099', '1000104', '1000101'], 'validated current and exact MBTI matches precede public recommendations');
    assert.equal(await page.locator(selector + '[data-school-id="1000099"]').count(), 1, 'duplicate current/MBTI match is a single card');
    assert.equal(await page.locator(selector + '[data-school-id="1000102"]').count(), 0, 'mismatched MBTI row is not promoted');
    assert.match(await page.locator(selector).first().innerText(), /93\.7%/);
    assert.match(await page.locator(selector).first().innerText(), /ENFJ/);
    assert.deepEqual(f.errors, []);
    await f.close();

    f = await fixture(browser, { level: 2, invalidSimilarity: true }); page = f.page;
    await ready(page);
    assert.equal(await page.locator(selector + '[data-recommendation-kind="current"],' + selector + '[data-recommendation-kind="mbti"]').count(), 0, 'wrong year and invalid MBTI edition cannot affect ranking');
    assert.deepEqual(f.errors, []);
    await f.close();

    // Late similarity and card-hydration responses cannot restore a logged-out tier.
    for (const delay of ['deferSimilarity', 'deferHydration']) {
      f = await fixture(browser, { level: 2, [delay]: true }); page = f.page;
      await page.waitForFunction(() => pending.length > 0);
      const cleared = await page.evaluate(() => {
        localStorage.removeItem('beagu-level-session-v1');
        window.dispatchEvent(new Event('beagu:participation-logged-out'));
        return document.querySelectorAll('.discovery-card-grid > .school-card').length;
      });
      assert.equal(cleared, 0, 'logout clears cards synchronously during ' + delay);
      await ready(page);
      await page.evaluate(() => releasePending());
      await settle(page);
      assert.ok(await page.locator(selector).evaluateAll(cards => cards.every(card => card.dataset.accessLevel === '0')), 'late responses cannot restore level after ' + delay);
      assert.equal(await page.locator(selector + '[data-recommendation-kind="current"],' + selector + '[data-recommendation-kind="mbti"]').count(), 0);
      assert.doesNotMatch(await page.locator('#reportSimilarSchools').innerText(), /93\.7%|ENFJ/, 'late protected values remain absent');
      assert.deepEqual(f.errors, []);
      await f.close();
    }

    f = await fixture(browser, { level: 2, deferSimilarity: true }); page = f.page;
    await page.waitForFunction(() => pending.length > 0);
    await page.evaluate(() => { setVisibility(true); releasePending(); });
    await settle(page);
    assert.equal(await page.locator(selector).count(), 0, 'background response cannot repopulate cleared cards');
    await page.evaluate(() => { options.deferSimilarity = false; setVisibility(false); });
    await ready(page);
    assert.deepEqual((await identities(page)).slice(0, 3), ['1000099', '1000104', '1000101'], 'returning to the page rechecks the current context');
    assert.deepEqual(f.errors, []);
    await f.close();

    f = await fixture(browser, { level: 2, deferSimilarity: true }); page = f.page;
    await page.waitForFunction(() => pending.length > 0);
    await page.evaluate(() => { options.deferSimilarity = false; ctx.id = '1000020'; ctx.generation++; BeaguSchoolDiscovery.update(() => ctx); });
    await ready(page);
    const newSchoolOrder = await identities(page);
    assert.ok(!newSchoolOrder.includes('1000020'));
    await page.evaluate(() => releasePending());
    await settle(page);
    assert.deepEqual(await identities(page), newSchoolOrder, 'old-school response cannot replace the new-school feed');
    assert.deepEqual(f.errors, []);
    await f.close();

    f = await fixture(browser, { level: 2, denySimilarity: true }); page = f.page;
    await ready(page);
    assert.ok(await page.locator(selector).evaluateAll(cards => cards.every(card => card.dataset.accessLevel === '0')), '403 returns to public cards');
    assert.equal(await page.evaluate(() => calls.filter(call => ['similar-current', 'similar'].includes(call.action)).length), 1, '403 does not loop or request further protected similarity');
    assert.deepEqual(f.errors, []);
    await f.close();
    console.log('PASS discovery ' + engine.name() + ': canonical cards, twelve-card manual/native scrolling, tier gates, response validation, logout/background/school teardown and unchanged aggregate-only home feed');
  } finally {
    await browser.close();
  }
}
