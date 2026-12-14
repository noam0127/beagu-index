'use strict';
// Keep every request in the browser fixture. In particular, the SDK, site JS,
// retries and JSON responses can all return HTTP 200 with no bytes.
const assert = require('node:assert/strict');
const fs = require('node:fs');

const origin = 'https://example.invalid';
const rosterPath = 'data/public-compare-school-directory-v1.json';
const roster = JSON.parse(fs.readFileSync(rosterPath, 'utf8'));
const fresh = JSON.stringify({
  ...roster, generated_at: new Date().toISOString(),
  rows: roster.rows.map(row => row[0] === '7832055' ? [row[0], '새명주초등학교', ...row.slice(2)] : row)
});
const namesakes = [['7832070', '강릉'], ['8911032', '청도'], ['8951025', '예천']];

module.exports = async function checkEmbeddedDirectory(browser) {
  await Promise.all([390, 1366].map(async width => {
    const page = await browser.newPage({
      viewport: {width, height: 850}, isMobile: width === 390, hasTouch: width === 390,
      serviceWorkers: 'block', locale: 'ko-KR'
    });
    page.setDefaultTimeout(12000);
    let directory = '', reads = 0, pageReads = 0;
    await page.context().addCookies([{name: 'testPreference', value: 'day', url: origin}]);
    const unexpected = [];
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url()), file = url.pathname.slice(1);
      if (request.method() !== 'GET') {
        unexpected.push('write');
        return route.abort();
      }
      if (request.resourceType() === 'document') pageReads = 0;
      if (request.resourceType() === 'script')
        return route.fulfill({contentType: 'application/javascript', body: ''});
      if (url.origin !== origin) return route.abort();
      if (['index.html', 'search.html', 'school-report.html'].includes(file) ||
          (/^styles\/[a-z0-9.-]+\.css$/i.test(file) && fs.existsSync(file)))
        return route.fulfill({path: file});
      if (file === rosterPath) {
        reads++;
        if (++pageReads > 2) unexpected.push('too many retries');
        const headers = await request.allHeaders();
        if (headers.authorization || headers.cookie || headers.referer) unexpected.push('credentials or referrer');
        return route.fulfill({contentType: 'application/json', body: directory});
      }
      if (file.endsWith('.json')) return route.fulfill({contentType: 'application/json', body: ''});
      return route.abort();
    });

    const input = page.locator('#homeSchoolSearch');
    const search = page.locator('.beagu-home-school-search button[type=submit]');
    const box = page.locator('[aria-label="공개 학교 명부"]');
    const links = box.locator('a[href^="school-report.html?school_id="]');
    const link = id => box.locator('a[href="school-report.html?school_id=' + id + '"]');
    const basics = page.locator('[aria-label="공개 학교 기본정보"]');
    function checkEmbeddedLabel(text) {
      assert.match(text, /2026-11-22 기준/);
      assert.match(text, /저장된 공개 명부/);
    }
    async function detail(id, name) {
      await link(id).click();
      await page.waitForURL(origin + '/school-report.html?school_id=' + id);
      await basics.filter({hasText: name}).waitFor();
      const summary = await basics.innerText();
      assert.match(summary, /강릉/);
      if (directory === fresh) assert.doesNotMatch(summary, /저장된 공개 명부/);
      else checkEmbeddedLabel(summary);
      assert.equal(await page.locator('#mainContent').isVisible(), false);
      assert.equal(await page.locator('#schoolAiEnabled, #reportSurvey').evaluateAll(
        nodes => nodes.some(n => n.getClientRects().length > 0)), false);
    }
    try {
      await page.goto(origin + '/index.html');
      await input.fill('유천초');
      for (const [id, district] of namesakes) {
        await link(id).waitFor();
        assert.match(await link(id).innerText(), /유천초등학교/);
        assert.ok((await link(id).innerText()).includes(district));
      }
      assert.ok(reads > 0, 'try the current directory before using the embedded copy');
      checkEmbeddedLabel(await box.innerText());
      // Only a completed submit includes a match count. A preview cannot pass.
      await search.click();
      await box.filter({hasText: /5곳/}).waitFor();
      await link('7832070').waitFor();
      assert.equal(await links.count(), 5);
      for (const [id, district] of namesakes) {
        assert.equal(await link(id).count(), 1);
        assert.ok((await link(id).innerText()).includes(district));
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await detail('7832070', '유천초등학교');

      directory = '{"schema_version":2,"rows":[';
      await page.goto(origin + '/index.html');
      await input.fill('명주초');
      await input.press('Enter');
      await box.filter({hasText: /1곳/}).waitFor();
      await link('7832055').waitFor();
      assert.equal(await links.count(), 1);
      checkEmbeddedLabel(await box.innerText());
      await detail('7832055', '명주초등학교');

      await page.goto(origin + '/index.html');
      await page.locator('[data-discovery-mode="region"]').click();
      await input.fill('강릉');
      await search.click();
      await box.filter({hasText: /37곳/}).waitFor();
      const more = box.getByRole('button', {name: '더 보기'});
      for (const count of [12, 24, 36]) {
        assert.equal(await links.count(), count);
        await more.click();
      }
      assert.equal(await more.count(), 0);
      assert.equal(await links.count(), 37);
      assert.equal(new Set(await links.evaluateAll(items => items.map(item => item.href))).size, 37);
      assert.ok((await links.allInnerTexts()).every(text => text.includes('강릉')));
      assert.equal(await link('7832070').count(), 1);
      assert.equal(await link('7832055').count(), 1);

      await page.goto(origin + '/search.html?q=' + encodeURIComponent('명주초'));
      await link('7832055').waitFor();
      assert.match(await link('7832055').innerText(), /명주초등학교/);

      directory = fresh;
      reads = 0;
      await page.goto(origin + '/index.html');
      await input.fill('명주초');
      await link('7832055').filter({hasText: '새명주초등학교'}).waitFor();
      assert.equal(await links.count(), 1);
      assert.doesNotMatch(await box.innerText(), /저장된 공개 명부/);
      await detail('7832055', '새명주초등학교');
      assert.ok(reads >= 2, 'each page must prefer current public records');

      const invalid = '7832055"><img data-invalid-id src=x>';
      await page.goto(origin + '/school-report.html?school_id=' + encodeURIComponent(invalid));
      assert.equal(await page.locator('[data-invalid-id]').count(), 0);
      assert.equal(await page.locator('#mainContent').isVisible(), false);
      assert.doesNotMatch(await page.locator('body').innerText(), /명주초등학교/);
      assert.deepEqual(unexpected, []);
      console.log('PASS embedded public directory, empty scripts, truncated JSON, current roster, safe details', width);
    } finally { await page.close(); }
  }));
};
