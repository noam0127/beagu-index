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

const ui=read('.github/workflows/v121-browser-ui.yml'),uiJob=jobs(ui,'browser_combined');
selected(uiJob);
assert.match(uiJob,/timeout 180s npx playwright install --with-deps webkit/);
assert.match(uiJob,/timeout 180s npx playwright install --with-deps chromium webkit/);
assert.match(uiJob,/BEAGU_CHROMIUM_PATH=\$browser/);
for(const p of ['scripts/test-school-first-landing.cjs','scripts/test-participation-browser.cjs','tests/v12301-geography-browser.mjs','tests/v12801-mbti-browser.mjs']){
 const code=read(p);assert.match(code,/BEAGU_CHROMIUM_PATH/);
 if(p.endsWith('.mjs'))assert.match(code,/engine===chromium&&process\.env\.BEAGU_CHROMIUM_PATH/);
}
assert.match(uiJob,/node scripts\/test-school-first-landing\.cjs --webkit/);
for(const p of ['scripts/release-manager/ci-v121-scope.cjs','tests/helpers/browser-matrix-v122.cjs']){
 assert.match(read(p),/git\('diff','--no-renames','--name-only','-z',base,head\)/);
 assert.match(read(p),/git\('status','--porcelain','--untracked-files=no'\)/);
}
console.log('PASS UI Chromium reuse, separate pinned WebKit and fail-closed rename/drift handling');

const release=read('.github/workflows/clean-release-validation.yml');
const mandatoryStatic=jobs(release,'static_combined'),releaseGate=jobs(release,'release_gate');
assert.match(releaseGate,/needs: \[[^\n]*static_combined[^\n]*\]/);
assert.match(mandatoryStatic,/github\.event\.pull_request\.head\.sha/);
for(const p of ['tests/2026-civic-feedback-safe.cjs','tests/2026-question-results-pipeline.mjs','tests/2026-level-final-approval-ui.cjs']){
 assert.ok(mandatoryStatic.includes('node '+p));
 assert.equal(release.split('node '+p).length,2);
}
const gateSource=read('scripts/release-manager/ci-v121-release-gate.cjs');
assert.match(gateSource,/BLOCKED_STALE_BASELINE/);
assert.match(gateSource,/BLOCKED_LIVE_VERIFICATION/);
assert.match(gateSource,/releaseEligible:false/);
assert.match(gateSource,/throw error;/);
assert.match(gateSource,/assert\.ok\(final\.upstreamReady/);
console.log('PASS same-SHA mandatory duplicate ownership and fail-closed baseline reporting');

// Exact test ownership is verified against all six existing workflow definitions.
// A future change in test ownership must update this contract, not silently skip it.
const {WORKFLOWS,ISOLATED_TEST_OWNERS}=require('../scripts/release-manager/ci-v121-policy.cjs');
for(const [p,owner] of Object.entries(ISOLATED_TEST_OWNERS)){
 assert.ok(fs.statSync(p).isFile());
 const owners=WORKFLOWS.filter(w=>read(w.path).includes('node '+p)).map(w=>w.id);
 assert.deepEqual(owners,[owner],'unexpected direct workflow test owner '+p);
 const workflow=read(WORKFLOWS.find(w=>w.id===owner).path);
 const owningJob=owner==='school-data'?'school-facilities-v11126__facilities':owner==='ai-mcp-publication'?'v11406-communication-court__browser':'browser_combined';
 const job=jobs(workflow,owningJob);selected(job);assert.ok(job.includes('node '+p));
}
console.log('PASS isolated test owner inventory against six official CI definitions');

require('./central-batch-plan.cjs');

require('./central-ledger-reconcile.cjs');
