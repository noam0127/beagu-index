'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const ai=read('.github/workflows/v121-ai-mcp-publication.yml');
const school=read('.github/workflows/v121-school-data.yml');
const jobs=(workflow,name)=>{
 const start=workflow.indexOf('  '+name+':\n');
 assert.ok(start>=0,'job missing '+name);
 const rest=workflow.slice(start+1),next=rest.search(/\n  [A-Za-z0-9_-]+:\n/);
 return next<0?rest:rest.slice(0,next);
};
const selected=j=>{assert.match(j,/needs: scope/);assert.match(j,/needs\.scope\.outputs\.run == 'true'/);assert.match(j,/github\.event\.pull_request\.head\.sha/);};
const discovery=jobs(ai,'v11401-discovery__static-discovery'),citation=jobs(ai,'v11403-citation-code-only__citation');
selected(discovery);selected(citation);
assert.match(discovery,/node tests\/v11401-discovery\.mjs/);
assert.match(citation,/node tests\/survey-disclosure-v11122\.cjs/);
for(const pattern of [/node tests\/v11401-discovery\.mjs/g,/node tests\/survey-disclosure-v11122\.cjs/g])assert.equal([...ai.matchAll(pattern)].length,1);
assert.match(citation,/node tests\/2026-public-revalidation-fail-closed\.mjs/);
assert.match(citation,/node scripts\/release-manager\/future-version-regression\.cjs/);
const future=read('scripts/release-manager/future-version-regression.cjs');
assert.match(future,/tests\/v11401-discovery\.mjs/);assert.match(future,/tests\/survey-disclosure-v11122\.cjs/);
for(const job of [jobs(ai,'v11406-communication-court__browser'),jobs(school,'school-facilities-v11126__facilities')]){
 selected(job);assert.match(job,/playwright@1\.56\.1/);assert.match(job,/command -v google-chrome \|\| command -v chromium/);
 assert.match(job,/BEAGU_CHROMIUM_PATH=\$browser/);assert.match(job,/timeout 120s npx playwright install --with-deps chromium/);
 assert.match(job,/Block production Supabase/);
}
for(const p of ['tests/school-facilities-browser-v11126.mjs','tests/school-facts-browser-v112011.mjs','tests/v11406-communication-browser.cjs']){
 assert.match(read(p),/chromium\.launch\(\{headless:true,\.\.\.\(process\.env\.BEAGU_CHROMIUM_PATH\?\{executablePath:process\.env\.BEAGU_CHROMIUM_PATH\}:\{\}\)\}\)/);
 assert.match(ai+school,new RegExp('node '+p.replaceAll('.','\\.')));
}
assert.match(read('.github/workflows/v121-browser-ui.yml'),/webkit/);
console.log('PASS same-scope duplicate ownership, future regression, reusable Chromium and pinned fallback, WebKit preserved');
