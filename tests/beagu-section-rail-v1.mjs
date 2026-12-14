/* Regression for retiring the floating contents guide without changing page navigation. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../js/beagu-section-rail-v1.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../styles/beagu-section-rail-v1.css', import.meta.url), 'utf8');
for (const name of ['school-report.html', 'survey.html', 'statistics.html']) {
  const html = fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');
  assert.doesNotMatch(html, /(?:src|href)=["'][^"']*beagu-section-rail-v1\.(?:js|css)/,
    name + ' does not load the retired guide');
}

// A cached host can still request the retired asset. It removes only its old
// floating guide, including on page restoration, and never creates new DOM.
for (const readyState of ['loading', 'complete']) {
  const listeners = new Map();
  const rails = [{removed: false}, {removed: false}];
  for (const rail of rails) rail.remove = () => { rail.removed = true; };
  const addListener = (event, handler) => { listeners.set(event, handler); };
  const document = {
    readyState,
    querySelectorAll(selector) {
      assert.equal(selector, '.beagu-section-rail', 'cleanup targets only the floating guide');
      return rails.filter(rail => !rail.removed);
    },
    addEventListener: addListener,
    createElement() { assert.fail('retired guide must not mount new UI'); }
  };
  const window = {addEventListener: addListener};
  vm.runInNewContext(source, {document, window});
  assert.ok(rails.every(rail => rail.removed), readyState + ': stale guides removed');
  assert.equal(listeners.has('DOMContentLoaded'), readyState === 'loading');
  assert.deepEqual([...listeners.keys()].sort(),
    readyState === 'loading' ? ['DOMContentLoaded', 'pageshow'] : ['pageshow'],
    'no scroll, resize or interaction interception remains');
  rails[0].removed = false;
  listeners.get('pageshow')();
  assert.ok(rails[0].removed, 'page restoration removes any stale guide');
  if (readyState === 'loading') listeners.get('DOMContentLoaded')();
}
assert.match(css, /\.beagu-section-rail\s*\{\s*display:\s*none\s*!important\s*\}/,
  'cached hosts have a CSS fallback');
console.log('Retired right contents guide: page loaders, cached-host cleanup and navigation isolation passed');
