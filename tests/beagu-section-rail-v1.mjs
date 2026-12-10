/* DEV-0632: cheap built-in-node contract checks; no network or browser dependencies. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../js/beagu-section-rail-v1.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles/beagu-section-rail-v1.css', import.meta.url), 'utf8');
const school = fs.readFileSync(new URL('../school-report.html', import.meta.url), 'utf8');
const survey = fs.readFileSync(new URL('../survey.html', import.meta.url), 'utf8');

new vm.Script(source); // syntax before any runtime hooks
for (const [name, html] of [['school-report.html', school], ['survey.html', survey]]) {
  assert.equal((html.match(/beagu-section-rail-v1\.js/g) || []).length, 1, name + ' JS loader');
  assert.equal((html.match(/beagu-section-rail-v1\.css/g) || []).length, 1, name + ' CSS loader');
}
for (const id of ['mainContent', 'reportSchoolBasics', 'reportBasicCard',
  'reportPublicBasics2026', 'reportHistory', 'reportSurvey', 'sections']) {
  assert.ok(school.includes('id="' + id + '"'), 'Missing school anchor ' + id);
}
for (const id of ['main-content', 'tc-title', 'tc-collective',
  'tc-region-map-title', 'tc-promise', 'tc-date', 'tc-history']) {
  assert.ok(survey.includes('id="' + id + '"'), 'Missing participation anchor ' + id);
}
const regionalJs = fs.readFileSync(new URL('../js/beagu-history-participation-v12802.js', import.meta.url), 'utf8');
assert.match(regionalJs, /detail\.id='tc-region-stories'/, 'Dynamic regional-story anchor still exists');

// No restricted field fetch, local visitor log, new API, or privilege escalation.
for (const word of ['fetch(', 'localStorage', 'sessionStorage', 'supabaseClient', 'getUser', 'levelApi']) {
  assert.equal(source.includes(word), false, 'Guide should not touch data path: ' + word);
}
assert.match(source, /el\.closest\('\[hidden\], \[inert\], \[aria-hidden="true"\]'\)/);
assert.match(source, /getComputedStyle\(el\)\.visibility === 'visible'/);
assert.match(source, /if \(!visible\(item\.el\)\)/);
assert.match(source, /if \(!visible\(root\)\)/);
assert.match(source, /document\.getElementById\('sections'\)/);
assert.match(source, /observer\.observe\(groups, \{childList: true, subtree: true, attributes: true/);
assert.match(source, /data-report-panel/);
assert.match(source, /observer\.observe\(reportHeading, \{childList: true, characterData: true, subtree: true\}\)/);
assert.match(source, /new ResizeObserver\(scheduleRefresh\)/);
assert.match(source, /topics = \[\];\s*list\.replaceChildren\(\);\s*rail\.hidden = true/);
assert.match(source, /document\.getElementById\('tc-region-map'\)/);
assert.match(source, /requestAnimationFrame/);
assert.match(source, /prefers-reduced-motion: reduce/);
assert.match(source, /aria-current/);
assert.match(source, /aria-expanded/);
assert.match(source, /scrollIntoView/);
assert.match(css, /position:fixed/);
assert.match(css, /\.beagu-section-rail\[data-wide="true"\]/);
assert.doesNotMatch(css, /@media \(min-width:1500px\)/);
assert.match(css, /--beagu-guide-right/);
assert.match(css, /@media \(max-width:600px\)/);
assert.match(css, /focus-visible/);
assert.match(css, /safe-area-inset-right/);
// Desktop workspace widths are not the same as window.innerWidth.
// Assert a 150px panel never overlays the current 1360px school or 1240px survey grid.
const placementCode = source.slice(source.indexOf('  function guidePlacement('),
  source.indexOf('\n  function init()'));
assert.ok(placementCode.includes('function guidePlacement('));
const place = vm.runInNewContext(placementCode + '\n;guidePlacement');
for (const [view, gutter, mouse, expectedWide] of [
  [390,0,false,false], [768,4,false,false],
  [1100,52,true,false], [1280,52,true,false],
  [1440,52,true,false], [1500,70,true,false],
  [1536,88,true,false], [1600,180,true,false],
  [1700,230,true,true], [1920,280,true,true],
  [1920,280,false,false]
]) {
  const layout = place(view,gutter,mouse);
  assert.equal(layout.wide,expectedWide,'gutter-dependent width '+view+'/'+gutter);
  assert.ok(Number.isFinite(layout.right) && layout.right>=5);
  const railWidth = layout.wide?150:view<=600?34:40;
  if(gutter>=railWidth+(layout.wide?18:10)){
    assert.ok(view-layout.right-railWidth >= view-gutter,
      'rail must not overlap content at '+view+'/'+gutter);
  }
}
assert.match(source,/contentFrame\.getBoundingClientRect\(\)\.right/);
assert.match(source,/document\.querySelector\(page === 'school-report\.html'/);
assert.match(source,/preferredTopic = item\.el/);
assert.match(source,/tc-research-section/,'future research subject is optional');
assert.match(source,/reportHeading/,'current school year label');
assert.doesNotMatch(source,/activeButton\?\.scrollIntoView/,'menu opening must not move page');
assert.ok(school.includes('beagu-wide-workspaces-v1.css'), 'current desktop layout retained');
assert.ok(survey.includes('beagu-survey-desktop-v1.css'), 'current survey dashboard retained');

console.log('DEV-0632 right-side section rail static, visibility and responsive checks passed');
