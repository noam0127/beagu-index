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
  'reportSchoolFacts', 'reportPublicBasics2026', 'reportHistory', 'reportSurvey', 'sections']) {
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
assert.match(source, /if \(!visible\(root\) \|\|/);
assert.match(source, /document\.getElementById\('sections'\)/);
assert.match(source, /observer\.observe\(groups, \{childList: true, subtree: true, attributes: true/);
assert.match(source, /data-report-panel/);
assert.ok(source.includes("(root.dataset.reportPanel || 'basics') === 'basics'"),'school basics guide suppressed at every width');
assert.match(source,/page === 'school-report.html' &&\s*\(root.dataset.reportPanel \|\| 'basics'\) === 'basics'/,'participation statistics unaffected');
assert.match(source, /observer\.observe\(reportHeading, \{childList: true, characterData: true, subtree: true\}\)/);
assert.match(source, /new ResizeObserver\(scheduleRefresh\)/);
assert.match(source, /topics = \[\];\s*list\.replaceChildren\(\);\s*rail\.hidden = true/);
assert.match(source, /document\.getElementById\('tc-region-map'\)/);
assert.match(source, /requestAnimationFrame/);
assert.match(source, /prefers-reduced-motion: reduce/);
assert.match(source, /aria-current/);
assert.match(source, /document\.createElement\('nav'\)/);
assert.match(source, /list\.scrollTop/);
assert.doesNotMatch(source, /beagu-section-rail-(toggle|panel)|aria-expanded|guidePlacement|dataset\.wide|dataset\.open/);
assert.match(source, /scrollIntoView/);
assert.match(css, /position:fixed/);
assert.match(css, /position:fixed;right:max\(8px,env\(safe-area-inset-right\)\)/);
assert.match(css, /background:transparent;box-shadow:none/);
assert.match(css, /pointer-events:none/);
assert.match(css, /cursor:pointer;pointer-events:auto/);
assert.match(css, /font:500 11px/);
assert.match(css, /font-size:10px/);
assert.match(css, /\.beagu-section-rail-link\.is-active\{color:#17439e;font-weight:800/);
assert.match(css, /@media \(max-width:600px\)/);
assert.match(css, /focus-visible/);
assert.match(css, /safe-area-inset-right/);
assert.doesNotMatch(css, /beagu-section-rail-(toggle|panel)|data-wide|data-open/);
assert.match(source,/preferredTopic = item\.el/);
assert.match(source,/tc-research-section/,'future research subject is optional');
assert.match(source,/reportHeading/,'current school year label');
assert.ok(source.includes("['reportBasicCard', '배구지수']"));
assert.ok(source.includes("['reportSchoolFacts', '2026 학교정보']"));
assert.ok(source.includes("['reportFacilities', '한눈에 보는 학교']"));
assert.ok(!source.includes("['reportReferenceFacts', '"),'reference facts have no separate guide entry');
assert.ok(source.includes("for (const id of ['reportPublicBasics2026', 'reportReferenceFacts'])"),'merged card observes both independent hosts');
assert.match(source,/if \(child\) observer\.observe\(child, \{\s*attributes: true,\s*attributeFilter: \['hidden', 'class', 'style'\]/,'refresh guide when either fact host visibility changes');
assert.doesNotMatch(source,/activeButton\?\.scrollIntoView/,'menu opening must not move page');
assert.ok(school.includes('beagu-wide-workspaces-v1.css'), 'current desktop layout retained');
assert.ok(survey.includes('beagu-survey-desktop-v1.css'), 'current survey dashboard retained');

console.log('DEV-0632 transparent right-edge text guide static and visibility checks passed');
