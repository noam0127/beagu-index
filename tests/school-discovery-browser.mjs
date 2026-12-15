import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';
import fs from 'node:fs';

const read = path => fs.readFileSync(path, 'utf8');
const discovery = read('js/school-discovery-v1.js');
const readers = ['school-likes-v1', 'school-view-counts-v1', 'school-game-points-v1',
  'home-feed-percentile-mean-v1', 'beagu-home-feed-card-v1'].map(name => read('js/' + name + '.js'));
const feed = read('js/today-school-feed-v1.js');
const styles = read('styles/school-discovery-v1.css') + '\n' + read('styles/beagu-card-edge-v1.css') + '\n' + read('styles/beagu-home-feed-card-v1.css');
const selector = '#reportSimilarSchools .discovery-card-grid > .school-card';

async function ready(page, count = 6) {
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
    ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:16px}#detailContent{min-height:950px}button{min-height:44px}</style><body class="beagu-ui-page beagu-page-report"><main id="mainContent" data-report-panel="basics"><section id="detailContent"><h1>검증 학교 상세</h1></section><section id="reportSimilarSchools" hidden></section><section id="beaguTodaySchoolFeed"><h2>오늘의 학교</h2><p class="discovery-description"></p><ul class="discovery-list"></ul><p class="discovery-status"></p></section></main></html>' })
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
    window.meanHasIdentity = false;
    window.supabaseClient = { rpc: async (action, { p_school_ids: schoolIds }) => {
      calls.push({ action, schoolIds });
      return { data: schoolIds.map(school_id => ({ school_id, views: 813, points: 520 })), error: null };
    } };
    window.BeaguHonorUI = {
      historicalCard(card) {
        const medal = document.createElement('span');
        medal.className = 'beagu-honor-card-slot'; medal.textContent = '🥇';
        card.querySelector('.school-name').append(medal);
      },
      publicListTrophies(target) { target.textContent = '🏆'; }
    };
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
    window.BeaguPublicSchoolBasics2026 = { index: async () => basics };
    window.BeaguVerifyLevelSession = async () => ({ ok: true, json: async () => ({ level: options.verificationLevel ?? ctx.level, provisional: false }) });
    const response = (body, status = 200) => ({ ok: status === 200, status, json: async () => body });
    function reply(body) {
      if (body.action === 'public_home_feed_means') return response({
        schema: 1, period: [2023, 2026], method: 'available-year-mean-then-school-mean', regions: [],
        schools: body.schoolIds.map(id => ({ id, mean: 62.3, years: [2024, 2025], schoolCount: 1, status: 'ready' }))
      });
      if (body.action === 'school_like_state') return response({
        canLike: ctx.level >= 1, day: '2026-12-15',
        schools: body.schoolIds.map(school_id => ({ school_id, likes: 28, liked: false }))
      });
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
      if (body.action === 'public_home_feed_means' &&
        (new Headers(request.headers).has('x-beagu-session') || request.credentials !== 'omit')) meanHasIdentity = true;
      const similarity = ['similar-current', 'similar'].includes(body.action);
      if ((similarity && options.deferSimilarity) || (body.action === 'public_home_feed_means' && options.deferHydration)) {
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
  for (const source of [...readers, discovery, feed]) await page.addScriptTag({ content: source });
  await page.evaluate(level => setLevel(level), options.level || 0);
  return { page, errors, close: () => context.close() };
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch({ headless: true, ...(engine === chromium && process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try {
    // Use the real compact card + readers. No substitute full-card renderer is installed.
    let f = await fixture(browser), page = f.page;
    await ready(page);
    const root = page.locator('#reportSimilarSchools');
    assert.equal(await root.locator('.discovery-tabs,select,.discovery-list,.discovery-upgrade').count(), 0, 'old filter controls and compact lists are removed');
    assert.equal(await root.locator('.school-name-link').count(), 6, 'feed cards keep their original detail links');
    assert.equal(await root.locator('.beagu-feed-card[data-feed-compact="1"]').count(), 6);
    assert.equal(await root.locator('.beagu-feed-metric').count(), 24);
    assert.equal(await root.locator('.discovery-description,.discovery-reason,.percentile-panel,.glory-facts').count(), 0);
    assert.doesNotMatch(await root.innerText(), /구독|규모와 배구지수|훈장 구성과 참여/);
    const card = page.locator(selector).first();
    assert.equal(await card.locator('.school-name-link').getAttribute('href'), 'school-report.html?school_id=1000001');
    assert.deepEqual(await card.locator('.beagu-feed-metric-value').allTextContents(), ['321', '12', '40%', '20%']);
    assert.equal(await card.locator('.beagu-feed-mean-value').textContent(), '62.3%');
    assert.equal(await card.locator('.beagu-honor-card-slot').textContent(), '🥇');
    assert.equal(await card.locator('.beagu-feed-trophies').textContent(), '🏆');
    assert.equal(await card.locator('.school-like-count').textContent(), '28');
    assert.equal(await card.locator('.school-view-number').textContent(), '813');
    assert.equal(await card.locator('[data-school-game-points]').textContent(), '520 P');
    const publicReads = ['beagu_school_game_points', 'beagu_school_view_counts', 'public_home_feed_means', 'school_like_state'];
    assert.deepEqual(await page.evaluate(() => calls.map(c => c.action).filter(a => a !== 'feed').sort()), publicReads, 'Lv0 makes no protected requests');
    assert.equal(await page.evaluate(() => meanHasIdentity), false);
    await page.evaluate(() => { window.firstDiscoveryCard = document.querySelector('.discovery-card-grid').firstElementChild; document.querySelector('.discovery-more').click(); });
    await ready(page, 12);
    assert.equal(await page.evaluate(() => firstDiscoveryCard === document.querySelector('.discovery-card-grid').firstElementChild), true, 'append preserves existing card nodes');
    // Enter the observer's 240px lookahead without focusing/anchoring the
    // sentinel itself. Appending cards then moves it beyond that lookahead.
    await page.evaluate(() => {
      const sentinel = document.querySelector('.discovery-sentinel');
      window.scrollTo({ top: scrollY + sentinel.getBoundingClientRect().top - innerHeight - 120, behavior: 'instant' });
    });
    await ready(page, 18);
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
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await settle(page);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), 'no horizontal overflow at ' + width);
      assert.ok((await root.locator('.discovery-more').boundingBox()).height >= 44, 'manual append is a touch target');
    }
    // Repeated triggers in one frame cannot duplicate a batch, including
    // while asynchronous work for the same batch is still pending.
    for (let i = 4; i <= 10; i++) {
      await page.evaluate(() => {
        for (let n = 0; n < 8; n++) document.querySelector('.discovery-more').click();
      });
      await ready(page, i * 6);
    }
    const loaded = await identities(page);
    assert.equal(new Set(loaded).size, 60);
    assert.equal(await page.evaluate(() => directoryReads), 1);
    for (const action of publicReads) {
      const batches = await page.evaluate(action => calls.filter(c => c.action === action).map(c => c.schoolIds), action);
      assert.deepEqual(batches.flat(), loaded, action + ' reads only newly inserted IDs');
      assert.deepEqual(batches.map(b => b.length), Array(10).fill(6));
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
    assert.equal(await page.locator(selector).first().locator('.beagu-feed-mean-value').innerText(), '62.3%');
    assert.equal(await page.evaluate(() => meanHasIdentity), false);
    await page.evaluate(() => document.querySelector('.discovery-more').click());
    await ready(page, 12);
    const batches = await page.evaluate(() => calls.filter(call => call.action === 'public_home_feed_means').map(call => call.schoolIds));
    assert.equal(batches.length, 2);
    assert.ok(batches.every(ids => ids.length === 6));
    assert.equal(new Set(batches.flat()).size, 12, 'card hydration only requests each newly appended page');
    assert.deepEqual(f.errors, []);
    await f.close();

    f = await fixture(browser, { level: 2 }); page = f.page;
    await ready(page);
    assert.deepEqual((await identities(page)).slice(0, 3), ['1000099', '1000104', '1000101'], 'validated current and exact MBTI matches precede public recommendations');
    assert.equal(await page.locator(selector + '[data-school-id="1000099"]').count(), 1, 'duplicate current/MBTI match is a single card');
    assert.equal(await page.locator(selector + '[data-school-id="1000102"]').count(), 0, 'mismatched MBTI row is not promoted');
    assert.equal(await page.locator(selector).first().locator('.beagu-feed-mean-value').innerText(), '62.3%');
    assert.doesNotMatch(await page.locator('#reportSimilarSchools').innerText(), /ENFJ|구독/);
    assert.equal(await page.evaluate(() => meanHasIdentity), false);
    assert.deepEqual(await page.evaluate(() => calls.filter(c => ['batch', 'percentiles'].includes(c.action))), [], 'compact cards never request protected data for presentation');
    await page.evaluate(() => { options.verificationLevel = 0; document.querySelector('.discovery-more').click(); });
    await page.waitForFunction(() => document.querySelector('.discovery-card-grid .school-card')?.dataset.accessLevel === '0');
    await ready(page);
    assert.deepEqual((await identities(page)).slice(0, 2), ['1000001', '1000002'], 'loss of permission clears the ranked list on append');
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
      await page.evaluate(() => { options.deferHydration = false; releasePending(); });
      await ready(page);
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
    console.log('PASS discovery ' + engine.name() + ': shared compact cards, six-card manual/native scrolling, 60-card batch load, tier gates, response validation, logout/background/school teardown and unchanged aggregate-only home feed');
  } finally {
    await browser.close();
  }
}
