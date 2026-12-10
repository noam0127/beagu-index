import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const root=fs.readFileSync(new URL('../js/beagu-rotary-picker-v1.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../styles/beagu-rotary-picker-v1.css',import.meta.url),'utf8');
new vm.Script(root);
const helper=root.slice(root.indexOf('  const wrap='),root.indexOf('  function button('));
const result=vm.runInNewContext(helper+';JSON.stringify([positions(4,3),positions(4,0),positions(3,1),positions(2,0),positions(1,0),wrap(-1,4),wrap(4,4)])');
assert.deepEqual(JSON.parse(result),[['next','off','previous','center'],['center','next','off','previous'],['previous','center','next'],['center','next'],['center'],3,0]);
assert.match(root,/touch-action|pointercancel/);
assert.match(root,/select\.dispatchEvent\(new Event\('change'/);
assert.match(root,/e\.defaultPrevented/);
assert.match(root,/articles\.forEach|for\(const a of articles\)/);
assert.match(css,/touch-action:pan-y/);
assert.match(css,/prefers-reduced-motion:reduce/);
for(const name of ['school-report.html','survey.html','levels.html','statistics.html']){
 const html=fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
 assert.equal((html.match(/beagu-rotary-picker-v1\.js/g)||[]).length,1);
 assert.equal((html.match(/beagu-rotary-picker-v1\.css/g)||[]).length,1);
}
assert.match(fs.readFileSync(new URL('../school-report.html',import.meta.url),'utf8'),/BeaguRotary\?\.clearButtons/);
console.log('rotary picker structural and circular-position checks passed');
