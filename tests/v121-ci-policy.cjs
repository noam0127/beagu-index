'use strict';
const assert=require('node:assert/strict');
const {WORKFLOWS,REPO,select,evaluate}=require('../scripts/release-manager/ci-v121-policy.cjs');
assert.equal(WORKFLOWS.length,6);assert.equal(new Set(WORKFLOWS.map(w=>w.path)).size,6);
assert.deepEqual(select(['docs/releases/note.md']).groups,['release-integrity','authorization-privacy']);
assert.deepEqual(select(['ai/public-school-search-v1.mjs']).groups,['release-integrity','authorization-privacy','ai-mcp-publication']);
assert.deepEqual(select(['js/arcade-bgm-v1.js']).groups,['release-integrity','authorization-privacy','school-data','browser-ui','games-challenge']);
for(const p of [[],['unknown.txt'],['.github/workflows/new.yml'],['js/beagu-level-state-v1.js'],['supabase/functions/beagu-level-api/index.ts'],['release-info.json'],['../foo']])assert.equal(select(p).full,true);
const sha='a'.repeat(40),runs=WORKFLOWS.map((w,i)=>({path:w.path,name:w.name,id:i+1,run_attempt:1,head_sha:sha,head_repository:{full_name:REPO},event:'pull_request',status:'completed',conclusion:'success'}));
const result=rs=>evaluate({total_count:rs.length,workflow_runs:rs},sha);
assert.equal(result(runs).ready,true);assert.equal(result(runs.slice(1)).ready,false);
for(const p of [{conclusion:'failure'},{conclusion:'skipped'},{status:'queued'},{head_sha:'b'.repeat(40)},{head_repository:{full_name:'other/repo'}},{event:'push'}])assert.equal(result(runs.map((r,i)=>i===0?{...r,...p}:r)).ready,false);
for(const p of [{name:'fake'},{path:'fake'},{run_attempt:0},{id:0}])assert.throws(()=>result(runs.map((r,i)=>i===0?{...r,...p}:r)));
assert.throws(()=>evaluate({total_count:7,workflow_runs:runs},sha));
assert.equal(result([...runs,{...runs[1],run_attempt:2,conclusion:'failure'}]).ready,false);
const pending=runs.map((r,i)=>i===0?{...r,status:'in_progress',conclusion:null}:r);
const self=evaluate({total_count:6,workflow_runs:pending},sha,{selfId:1});assert.equal(self.upstreamReady,true);assert.equal(self.ready,false);
assert.equal(evaluate({total_count:6,workflow_runs:pending},sha,{selfId:2}).upstreamReady,false);
console.log('PASS six exact workflow identities, latest attempt, fail-closed unknown scope and mandatory security, optional groups, final self-pending gate');

const {ISOLATED_TEST_OWNERS}=require('../scripts/release-manager/ci-v121-policy.cjs');
const required=['release-integrity','authorization-privacy'];
for(const [path,owner] of Object.entries(ISOLATED_TEST_OWNERS)){
 const plan=select([path,'release-info.json','docs/releases/ci.md']);
 assert.deepEqual(plan.groups,[...required,owner]);
 assert.equal(plan.full,false);
 for(const unsafe of ['js/beagu-level-state-v1.js','styles/beagu-harmonious-court-v11500.css','tests/helpers/release-contract.cjs','supabase/functions/beagu-level-api/index.ts','school-report.html','.github/workflows/v121-browser-ui.yml','tests/v12801-mbti-browser.mjs','tests/v12301-geography-browser.mjs','tests/unknown.cjs','../'+path,path+'.bak'])assert.equal(select([path,unsafe]).full,true);
}
assert.deepEqual(select(Object.keys(ISOLATED_TEST_OWNERS)).groups,['release-integrity','authorization-privacy','school-data','browser-ui','ai-mcp-publication']);
assert.equal(select([...Object.keys(ISOLATED_TEST_OWNERS),'js/arcade-bgm-v1.js']).full,true);
assert.equal(select(['tests/helpers/browser-matrix-v122.cjs']).full,true);
console.log('PASS isolated browser entrypoint scope and union, mandatory authorization, runtime/shared/unknown fail closed');
