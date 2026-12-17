const releaseContract=require('./helpers/release-contract.cjs');
const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
for(const p of ["index.html","search.html","statistics.html","games.html","challenge.html","school-report.html","about.html","ai-guide.html","school-culture.html","teacher-transfer.html","work-environment.html","democratic-culture.html","research.html","methodology.html","faq.html","culture-reports.html"]){const html=read(p);assert.match(html,/beagu-communication-court-v11406\.js/);assert.match(html,/beagu-communication-court-v11406\.css/);}
const faq=read('faq.html'),paused=faq.includes('data-editorial-paused="true"');assert.equal((faq.match(/data-beagu-qna/g)||[]).length,paused?0:14);if(!paused)assert.match(faq,/id="academic-faq"/);assert.doesNotMatch(faq,/id="beagu-question-form"|비공개 질문 접수|질문은 비공개 접수/);if(paused)assert.doesNotMatch(faq,/id="beagu-qna-search"|beagu-culture-board-public-v1\.js/);else assert.match(faq,/id="beagu-qna-search"/);
const reports=read('culture-reports.html');if(reports.includes('id="culture-grid"')){assert.match(reports,/id="culture-list-original"/);assert.match(reports,/id="culture-list-reading"/);assert.match(reports,/beagu-culture-magazine-v1\.js/);assert.doesNotMatch(reports,/data-editorial-paused="true"|beagu-culture-board-public-v1\.js/);}else if(paused)assert.doesNotMatch(reports,/id="beagu-published-reports"|beagu-culture-board-public-v1\.js/);else assert.match(reports,/id="beagu-published-reports"/);assert.match(reports,/공식 학교평가가 아닙니다/);assert.match(read('sitemap.xml'),/culture-reports\.html/);
const js=read('js/beagu-communication-court-v11406.js');assert.ok(js.includes("matchMedia('(max-width: 768px), (pointer: coarse) and (orientation: landscape) and (max-width: 1024px) and (max-height: 540px)')"));assert.doesNotMatch(js,/createElement\('nav'\)/);assert.match(js,/aria-expanded/);assert.doesNotMatch(js,/\bfetch\s*\(|sessionStorage|innerHTML/);assert.doesNotMatch(js,/prefers-color-scheme|\.mediaText|beaguThemeMode|dataset\.beaguTheme\s*=/);
for(const name of fs.readdirSync('.').filter(f=>f.endsWith('.html'))){
 const html=read(name);
 if(!html.includes('js/beagu-communication-court-v11406.js'))continue;
 assert.match(html,/<html lang="ko" data-beagu-theme="light" data-beagu-theme-preference="light"/);
 assert.match(html,/<head><meta name="color-scheme" content="only light">/);
 assert.doesNotMatch(html,/prefers-color-scheme/);
 for(const [,asset] of html.matchAll(/href="(styles\/[\w-]+\.css)(?:\?[^"]*)?"/g))assert.doesNotMatch(read(asset),/prefers-color-scheme|data-beagu-theme=["']dark/);
}
assert.match(js,/function compact\(\)\{return true;\}/);
assert.ok(releaseContract.hasFeature('editorialPublication',JSON.parse(read('release-candidate.json')).version));console.log('v1.14.06 static contract passed');