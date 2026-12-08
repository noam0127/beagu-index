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

// R8: the development report is advisory, never a release gate.
const {JOBS,diagnose}=require('../scripts/release-manager/ci-v121-development-report.cjs');
const base='b'.repeat(40),scopeGroups=WORKFLOWS.map(w=>w.id);
const jobFixture=Object.fromEntries(runs.map((r,i)=>[r.id,{total_count:JOBS[WORKFLOWS[i].id].length,jobs:JOBS[WORKFLOWS[i].id].map((name,k)=>({name,id:1000+i*100+k,head_sha:sha,run_id:r.id,run_attempt:r.run_attempt,status:'completed',conclusion:'success'}))}]));
const make=(rs=runs,js=jobFixture,live={environment:'production',commit:base,version:'v1.31.14'},groups=scopeGroups)=>diagnose({sha,base,groups,runs:{total_count:rs.length,workflow_runs:rs},jobsById:js,live});
const green=make();assert.equal(green.action,'PRESERVE_EXACT_SHA_RESULTS');assert.equal(green.passedJobs,37);assert.equal(green.developmentChecksPassed,true);assert.equal(green.releaseEligible,false);
const badGate=structuredClone(jobFixture);badGate[1].jobs.find(j=>j.name==='exact SHA release gate').conclusion='failure';
const badRuns=runs.map((r,i)=>i===0?{...r,conclusion:'failure'}:r);
const stale=make(badRuns,badGate,{environment:'production',commit:'c'.repeat(40),version:'v1.31.15'});
assert.equal(stale.action,'CENTRAL_INTEGRATION_REQUIRED');assert.equal(stale.developmentChecksPassed,true);assert.equal(stale.passedJobs,36);assert.equal(stale.failedJobs.length,1);assert.equal(stale.officialWorkflowSuccess,false);assert.equal(stale.releaseEligible,false);
assert.equal(make(badRuns,badGate).action,'INSPECT_FAILED_JOBS_ONLY');
assert.equal(make(runs,jobFixture,null).action,'VERIFY_LIVE_BASELINE');
for(const field of ['head_sha','run_id','run_attempt','name']){
 const changed=structuredClone(jobFixture);changed[2].jobs[0][field]='wrong';
 const out=make(runs,changed);assert.equal(out.developmentChecksPassed,false);assert.equal(out.action,'INSPECT_INCOMPLETE_EVIDENCE');
}
const incomplete=structuredClone(jobFixture);incomplete[2].jobs.pop();assert.equal(make(runs,incomplete).developmentChecksPassed,false);
const selected=['release-integrity','authorization-privacy','browser-ui'],skips=structuredClone(jobFixture);
for(const [i,w] of WORKFLOWS.entries())if(!selected.includes(w.id))for(const j of skips[runs[i].id].jobs)if(j.name!=='scope')j.conclusion='skipped';
const limited=make(runs,skips,undefined,selected);assert.equal(limited.developmentChecksPassed,true);assert.ok(limited.skippedJobs>0);assert.equal(limited.releaseEligible,false);
assert.equal(make(runs,jobFixture,undefined,selected).developmentChecksPassed,false);
console.log('PASS exact SHA development evidence, 36/37 stale baseline, scope skips, job/attempt mismatch rejection; no release authorization');


// Exact one-line ownership verification metadata: positive and adversarial fixtures.
const {metadataOnly}=require('../scripts/release-manager/reviewed-metadata-scope.cjs');
const head='<!DOCTYPE html>\n<html lang="ko">\n<head>\n';
const body='<meta charset="UTF-8">\n</head>\n<body><p>unchanged</p></body>\n';
const before=head+body;
const naver='  <meta name="naver-site-verification" content="'+'a'.repeat(40)+'" />\n';
const google='  <meta name="google-site-verification" content="'+'A_b-'.repeat(10)+'" />\n';
const paths=['index.html','release-info.json','release-candidate.json','scripts/release-manager/candidate-source.json','development-roadmap.json'];
assert.equal(metadataOnly(paths,before,head+naver+body),true);
assert.equal(metadataOnly(paths,before,head+google+body),true);
for(const bad of [
 before,head+naver+naver+body,head+naver+google+body,head+naver+body.replace('unchanged','changed'),
 head+naver.replace(' />',' onclick="alert(1)" />')+body,
 head+naver.replace('naver-site-verification','refresh')+body,
 head+naver.replace('a'.repeat(40),'<script>')+body,
 before+naver,head+naver+body.replace('</head>','</head></head>'),
])assert.equal(metadataOnly(paths,before,bad),false);
assert.equal(metadataOnly(paths,head+naver+body,head+naver+naver+body),false);
assert.equal(metadataOnly([...paths,'supabase/functions/beagu-level-api/index.ts'],before,head+naver+body),false);
assert.equal(metadataOnly([...paths,'.github/workflows/v121-school-data.yml'],before,head+naver+body),false);
assert.equal(metadataOnly([...paths,'tests/v121-ci-policy.cjs'],before,head+naver+body),false);
assert.equal(metadataOnly([...paths,'index.html'],before,head+naver+body),false);
assert.equal(select(paths).full,true,'path-only call must not reduce scope without proof');
console.log('PASS ownership metadata exact insertion, unknown/shared changes retain full scope');
