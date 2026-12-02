import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const pages=["index.html","search.html","statistics.html","games.html","challenge.html","school-report.html","faq.html","culture-reports.html","search-lv1.html","levels.html","survey.html","release-policy.html","about.html","ai-guide.html","research.html","methodology.html","school-culture.html","teacher-transfer.html","work-environment.html","democratic-culture.html","arcade-history.html"];
const expected=["index.html","search.html","statistics.html","culture-reports.html","faq.html","challenge.html","games.html","about.html","ai-guide.html","https://www.youtube.com/@CaribeManatee/community"];
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
for(const page of pages){
 const source=read(page);
 const nav=[...source.matchAll(/<nav id="beagu-primary-nav"[^>]*>([\s\S]*?)<\/nav>/g)];
 assert.equal(nav.length,1,page+' single primary nav');
 assert.deepEqual([...nav[0][1].matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(x=>x[1]),source.includes('beagu-minimal-home')?[...expected,'survey.html','methodology.html','release-policy.html']:expected,page+' static menu order');
 assert.match(source,/styles\/beagu-harmonious-court-v11500\.css\?v=11500-phase1/);
 assert.match(source,/js\/beagu-communication-court-v11406\.js\?v=11500-phase1/);
 assert.doesNotMatch(nav[0][1],/<small>|beagu-drawer-section|BBAEGUINDEX/);
}
const js=read('js/beagu-communication-court-v11406.js');
assert.match(js,/matchMedia\('\(max-width: 768px\)'\)/);
assert.match(js,/aria-expanded/);
assert.match(js,/beagu-nav-collapsed/);
assert.doesNotMatch(js,/createElement\('nav'\)|target\.prepend\(toggle\)/);
const css=read('styles/beagu-harmonious-court-v11500.css');
assert.match(css,/\.beagu-nav-toggle\[hidden\]\{display:none!important\}/);
assert.match(css,/search-tab\[aria-selected="true"\]/);
console.log('v1.15.00 phase 1: static navigation contracts pass for '+pages.length+' pages');
