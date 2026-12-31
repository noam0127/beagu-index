'use strict';
// node tests/culture-table-readability-v1.cjs
// Published-article table readability (v2.02.28 계열 자정 배치):
//  - report articles (culture-reports.html?article=rNNN) wrap Korean at word
//    boundaries, keep short values such as 61.7% whole, and scroll sideways;
//  - reading-page articles (guide-*.html, about, ai-guide, methodology,
//    privacy, release-policy) override the inherited overflow-wrap:anywhere,
//    which used to crush short columns to one character per line on phones.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

const magazine = read('styles/beagu-culture-magazine-v1.css');
const layout = read('styles/beagu-page-layout-v1.css');

// 1. Report article tables.
assert.match(magazine, /\.culture-table-wrap\{[^}]*overflow-x:auto/, 'report table wrapper scrolls sideways');
assert.match(magazine, /\.culture-table-wrap\{[^}]*-webkit-overflow-scrolling:touch/, 'report table wrapper uses touch scrolling');
assert.match(magazine, /\.culture-article-body table\{[^}]*overflow-wrap:normal/, 'report table resets inherited overflow-wrap:anywhere');
assert.match(magazine, /\.culture-article-body td,\.culture-article-body th\{[^}]*word-break:keep-all[^}]*overflow-wrap:break-word/, 'report cells keep Korean words whole');
assert.match(magazine, /\.culture-article-body td\{[^}]*font-variant-numeric:tabular-nums/, 'report numbers align by digit');
assert.match(magazine, /@media\(max-width:520px\)\{\.culture-article-body table\{font-size:\.86rem\}/, 'report table tightens on phones');
assert.doesNotMatch(magazine, /\.culture-article-body (?:td|th)[^{]*\{[^}]*overflow-wrap:anywhere/, 'no report cell may break mid-value');

// The report renderer keeps wrapping every markdown table in .culture-table-wrap.
const magJs = read('js/beagu-culture-magazine-v1.js');
assert.ok(magJs.includes("el('div',undefined,'culture-table-wrap')"), 'markdown tables keep the scroll wrapper');
assert.ok(magJs.includes("wrap.append(table);root.append(wrap)"), 'wrapper receives the table');

// Every published report that has a markdown table has well-formed rows.
const dir = path.join(__dirname, '..', 'publications', 'human');
let reportTables = 0;
for (const file of fs.readdirSync(dir).filter(f => /^r\d{3}\.json$/.test(f))) {
  const body = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')).body || '';
  const lines = body.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (!(s.startsWith('|') && i + 1 < lines.length && /^\|?[\s|:-]+\|?$/.test(lines[i + 1].trim()) && lines[i + 1].includes('-'))) continue;
    reportTables++;
    const cols = s.replace(/^\||\|$/g, '').split('|').length;
    let j = i + 2;
    while (j < lines.length && lines[j].trim().startsWith('|')) {
      assert.equal(lines[j].trim().replace(/^\||\|$/g, '').split('|').length, cols, file + ' table row width');
      j++;
    }
    i = j - 1;
  }
}
assert.ok(reportTables >= 13, 'all 13 published tables with data are present, saw ' + reportTables);
assert.match(read('culture-reports.html'), /styles\/beagu-culture-magazine-v1\.css\?v=20261231-v202243-footer1/, 'report page busts the stylesheet cache');

// 2. Reading-page articles (guides and the other published articles).
const TABLE = '[data-court-layout="reading"] main > article table';
assert.ok(layout.includes(TABLE + '{display:block;width:100%;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;overflow-wrap:normal}'), 'article table scrolls and resets wrapping');
assert.ok(layout.includes('[data-court-layout="reading"] main > article th,[data-court-layout="reading"] main > article td{word-break:keep-all;overflow-wrap:break-word}'), 'article cells wrap at Korean word boundaries');
assert.ok(layout.includes('@media(max-width:640px){[data-court-layout="reading"] main > article :is(th,td){padding:8px 7px}}'), 'phone cells give text more room');
// The shared block must stay outside the click-affordance marker block (contract test compares that block verbatim).
const begin = layout.indexOf('/* BEGIN beagu-click-affordance-v1');
assert.ok(begin >= 0 && layout.indexOf(TABLE) < begin, 'table rules sit outside the shared click-affordance block');

const readingPages = ['guide-start.html', 'guide-region-sort.html', 'guide-school-card.html', 'guide-honor.html', 'guide-mbti.html', 'guide-game.html', 'guide-levels.html',
  'about.html', 'ai-guide.html', 'methodology.html', 'privacy.html', 'release-policy.html'];
assert.ok(fs.readFileSync(path.join(__dirname, '..', 'guide-levels.html'), 'utf8').includes('guide-table-scroll'), 'guide-levels.html table stays untouched by this change');
for (const page of readingPages) {
  const html = read(page);
  assert.match(html, /<html[^>]*data-court-layout="reading"/, page + ' opts into the reading layout');
  assert.match(html, /<main><article>/, page + ' uses main > article');
  assert.match(html, /<link rel="stylesheet" href="styles\/beagu-page-layout-v1\.css">/, page + ' loads the shared layout sheet that carries the override');
  if (html.includes('<table')) {
    // The page-level inline style stays as shipped; the shared selector outranks it by specificity (0,1,3 vs 0,0,2).
    assert.match(html, /article table\{display:block;overflow-x:auto/, page + ' keeps its own inline table rule untouched');
  }
}
// The report detail article is not a direct child of main, so the shared reading rule never touches it.
assert.match(read('culture-reports.html'), /<main class="culture-main">/, 'culture-reports keeps its own table sheet scope');

console.log('Published table readability contract: report tables (' + reportTables + '), reading articles (' + readingPages.length + ' pages), wrapper and cache bust passed; not a browser layout test.');
