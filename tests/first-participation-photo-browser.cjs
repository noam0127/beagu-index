'use strict';
// Real canvas, SVG image decoding and downloadable PNGs. Only synthetic public
// participation/game fixtures enter the existing selected-school renderer.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const origin = 'http://first-participation-photo.invalid';
const scripts = ['js/beagu-honor-core-v12310.js', 'js/beagu-game-medals-v12304.js',
  'js/beagu-first-participation-v1.js', 'js/beagu-honor-ui-v12311.js', 'js/beagu-honor-photo-v1290601.js'];
const styles = ['styles/beagu-design-system-v1.css', 'styles/beagu-game-medals-v12304.css',
  'styles/beagu-honor-v12311.css', 'styles/beagu-first-participation-v1.css'];
const expected = [
  { id: '7441058', name: '대전대흥초등학교', year: 2023, rings: 3 },
  { id: '9151139', name: '가양초등학교', year: 2024, rings: 1 },
  { id: '7321046', name: '인천용현남초등학교', year: 2025, rings: 1 },
  { id: '7331195', name: '인천부현초등학교', year: 2026, rings: 2 }
];
const ordinaryName = '일반학교명비공개검증';
const allIds = [...expected.map(s => s.id), '7001000'];
const history = { schoolIdsByYear: Object.fromEntries([2023, 2024, 2025].map(year => [year, allIds])) };
const html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + styles.map(file => '<link rel="stylesheet" href="/' + file + '">').join('')
  + '<style>*{box-sizing:border-box}body{margin:0;padding:12px}main{max-width:760px;margin:auto}</style></head>'
  + '<body class="beagu-ui-page beagu-page-honor"><main><section id="firstHall"></section><section id="honor-live"></section></main>'
  + scripts.map(file => '<script src="/' + file + '"></script>').join('') + '</body></html>';

async function photoBrowser(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, acceptDownloads: true });
  const errors = [], unexpected = [];
  try {
    await context.addInitScript(() => {
      // Observe real drawing calls without replacing canvas, image loading or PNG encoding.
      const traces = new WeakMap();
      const add = (ctx, entry) => { if (!traces.has(ctx.canvas)) traces.set(ctx.canvas, []); traces.get(ctx.canvas).push(entry); };
      const P = CanvasRenderingContext2D.prototype;
      for (const kind of ['fillText', 'drawImage', 'stroke', 'fillRect']) {
        const original = P[kind];
        P[kind] = function (...args) {
          if (kind === 'fillText') add(this, { kind, text: String(args[0]), x: args[1], y: args[2] });
          if (kind === 'drawImage') add(this, { kind, x: args[1], y: args[2], width: args[3], height: args[4] });
          if (kind === 'stroke') add(this, { kind, color: this.strokeStyle });
          if (kind === 'fillRect') add(this, { kind, x: args[0], y: args[1], width: args[2], height: args[3], color: typeof this.fillStyle === 'string' ? this.fillStyle : '[gradient]' });
          return original.apply(this, args);
        };
      }
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, ...args) {
        const paint = { width: this.width, height: this.height, entries: [...(traces.get(this) || [])] };
        return toBlob.call(this, blob => { window.qaPaint = paint; window.qaBlob = blob; callback(blob); }, ...args);
      };
    });
    await context.route('**/*', async route => {
      const url = new URL(route.request().url()), file = url.pathname.slice(1);
      if (url.origin !== origin) { unexpected.push(url.origin + url.pathname); return route.abort(); }
      if (file === 'fixture.html') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
      if (scripts.includes(file)) return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: read(file) });
      if (styles.includes(file)) return route.fulfill({ contentType: 'text/css; charset=utf-8', body: read(file) });
      if (file === 'data/public-2023-2025-school-records-v2.json') return route.fulfill({ json: history });
      if (/^assets\/fonts\/[\w./-]+\.woff2$/.test(file) && !file.includes('..') && fs.existsSync(path.join(root, file))) {
        return route.fulfill({ contentType: 'font/woff2', body: fs.readFileSync(path.join(root, file)) });
      }
      if (file === 'favicon.ico') return route.abort();
      unexpected.push(file); return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/fixture.html');
    await page.evaluate(async () => {
      await BeaguHonorUI.readPublicHistory();
      BeaguFirstParticipation.mountHall(document.getElementById('firstHall'));
    });
    assert.equal(await page.locator('#firstHall .honor-school-panel').count(), 4, 'actual special hall mounts all four honorees');

    async function exportAndCheck(panel, honor, itemCount, label) {
      await page.evaluate(() => { window.qaPaint = null; window.qaBlob = null; });
      await panel.locator('.honor-photo-action').click();
      const dialog = page.locator('.honor-photo-dialog');
      await dialog.waitFor({ state: 'visible' });
      await page.waitForFunction(() => !!window.qaPaint && !!window.qaBlob && document.querySelector('.honor-photo-dialog img')?.complete);
      const result = await page.evaluate(async ({ rings, itemCount }) => {
        const paint = window.qaPaint, blob = window.qaBlob;
        const bitmap = await createImageBitmap(blob), sample = document.createElement('canvas');
        sample.width = bitmap.width; sample.height = bitmap.height;
        const c = sample.getContext('2d'); c.drawImage(bitmap, 0, 0);
        const pixel = (x, y) => [...c.getImageData(Math.round(x * 3), Math.round(y * 3), 1, 1).data];
        const columns = itemCount > 3 ? Math.ceil(itemCount / 2) : itemCount;
        const slotWidth = Math.min(156, (324 - (columns - 1) * 6) / columns);
        const firstX = (390 - columns * slotWidth - (columns - 1) * 6) / 2;
        return { type: blob.type, size: blob.size, width: bitmap.width, height: bitmap.height, paint,
          header: pixel(20, 20), mosaic: pixel(126, 174),
          bayHighlights: [pixel(firstX + slotWidth / 2, 410), pixel(firstX + slotWidth / 2, 440)],
          rings: Array.from({ length: rings }, (_, i) => pixel(firstX + 1 + i * 3, 346)) };
      }, { rings: honor?.rings || 0, itemCount });
      assert.equal(result.type, 'image/png');
      assert.ok(result.size > 1000, 'real nonempty PNG');
      assert.equal(result.width, 1170, '3x export retains the 390 logical pixel width');
      assert.equal(result.height, (238 + (itemCount > 3 ? 2 : 1) * 244) * 3, 'correct one/two row export height');
      assert.deepEqual(result.header, [24, 43, 71, 255], 'decoded PNG has the actual dark header pixels');
      const texts = result.paint.entries.filter(item => item.kind === 'fillText').map(item => item.text);
      const glyphs = result.paint.entries.filter(item => item.kind === 'drawImage');
      const ringStrokes = result.paint.entries.filter(item => item.kind === 'stroke' && item.color === '#b18428');
      const maskBlocks = result.paint.entries.filter(item => item.kind === 'fillRect' && item.width === 7 && item.height === 8 && item.y >= 173 && item.y <= 189);
      assert.equal(glyphs.length, itemCount, 'no award omitted from the exported image');
      assert.doesNotMatch(texts.join(' '), /\b\d{1,2}:\d{2}:\d{2}\b/, 'no raw survey timestamp');
      if (honor) {
        assert.ok(texts.includes(honor.name), 'recipient name is actually painted into PNG');
        assert.ok(texts.includes(honor.year + ' 특별훈장'), 'year and special honor are painted');
        assert.equal(ringStrokes.length, honor.rings, 'actual requested gold line count');
        for (const pixel of result.rings) assert.deepEqual(pixel, [177, 132, 40, 255], 'gold ring survives PNG encoding');
        assert.notDeepEqual(result.bayHighlights[0], result.bayHighlights[1], 'all four honorees retain a metallic gradient in the actual PNG');
        assert.ok(result.bayHighlights.every(pixel => pixel[3] === 255), 'metallic award background is fully painted');
        assert.equal(maskBlocks.length, 0, 'public honoree name is not mosaicked');
        assert.equal(await dialog.locator('.honor-photo-save').getAttribute('download'), 'baegu-first-participation-' + honor.year + '.png');
        assert.match(await dialog.innerText(), /특별훈장과 수여 학교명/);
      } else {
        assert.ok(!texts.some(text => text.includes(ordinaryName)), 'non-honoree name never reaches canvas text');
        assert.equal(ringStrokes.length, 0, 'ordinary school receives no special border');
        assert.equal(maskBlocks.length, 60, 'ordinary school keeps opaque mosaic blocks');
        assert.deepEqual(result.mosaic, [137, 150, 168, 255], 'mosaic is present in decoded PNG pixels');
        assert.equal(await dialog.locator('.honor-photo-save').getAttribute('download'), 'baegu-honor-photo.png');
        assert.match(await dialog.innerText(), /학교명은 모자이크/);
      }
      if (itemCount === 6) {
        assert.equal(glyphs.filter(image => image.y < 400).length, 3, 'six awards: three in first row');
        assert.equal(glyphs.filter(image => image.y >= 400).length, 3, 'six awards: three in second row');
      }
      const downloadPromise = page.waitForEvent('download');
      await dialog.locator('.honor-photo-save').click();
      const download = await downloadPromise, stream = await download.createReadStream(), chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'download is a real PNG file');
      assert.equal(bytes.length, result.size, 'download delivers the same PNG shown in the preview');
      if (process.env.BEAGU_FIRST_PHOTO_CAPTURE_DIR) {
        fs.mkdirSync(process.env.BEAGU_FIRST_PHOTO_CAPTURE_DIR, { recursive: true });
        fs.writeFileSync(path.join(process.env.BEAGU_FIRST_PHOTO_CAPTURE_DIR, label + '.png'), bytes);
      }
      await dialog.getByRole('button', { name: '닫기', exact: true }).click();
      assert.equal(await page.locator('.honor-photo-dialog').count(), 0);
    }

    for (const honor of expected) {
      await exportAndCheck(page.locator('#firstHall .honor-school-panel[data-school-id="' + honor.id + '"]'), honor, 1, 'hall-' + honor.year);
    }
    async function selectSchool(id, name) {
      await page.evaluate(({ id, name }) => {
        document.getElementById('firstHall').hidden = true;
        BeaguHonorUI.mountCompact({ selected: {
          schoolId: id, name, years: [2023, 2024, 2025], score: 50, participationPoints: 40, gamePoints: 10, rank: 1,
          awards: ['total', 'volleyFastest', 'volleyScore', 'runScore'].map((key, i) => ({ key, rank: i + 1 }))
        } });
      }, { id, name });
      const panel = page.locator('#honor-live .honor-school-panel');
      assert.equal(await panel.locator('.honor-selected-awards :is(.beagu-honor-medal,.honor-award-item)').count(), 5, 'actual selected renderer supplies five ordinary awards');
      return panel;
    }
    const selected = await selectSchool(expected[0].id, '선택화면의 별도 표시명');
    assert.equal(await selected.locator('.beagu-first-participation-badge').count(), 1, 'selected-school path includes special honor');
    await exportAndCheck(selected, expected[0], 6, 'selected-six-awards');
    const ordinary = await selectSchool('7001000', ordinaryName);
    assert.equal(await ordinary.locator('.beagu-first-participation-badge').count(), 0);
    await exportAndCheck(ordinary, null, 5, 'ordinary-masked');
    assert.deepEqual(errors, [], 'no browser exceptions');
    assert.deepEqual(unexpected, [], 'no production or unexpected requests');
    console.log('first participation photo PASS: four actual metallic gold hall PNGs (3/1/1/2 rings), selected six-award two-row PNG, ordinary mosaic, real canvas pixels and six downloads');
  } finally { await context.close(); }
}
module.exports = photoBrowser;
if (require.main === module) (async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'],
    ...(process.env.BEAGU_CHROMIUM_PATH ? { executablePath: process.env.BEAGU_CHROMIUM_PATH } : {}) });
  try { await photoBrowser(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
