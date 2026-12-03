'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{setTimeout:sleep}=require('node:timers/promises');
const groups=["release-integrity","authorization-privacy","school-data","browser-ui","ai-mcp-publication","games-challenge","admin-telemetry"];
const policy=require('./ci-readiness-policy.json');
const plan=require('../../docs/releases/v12100-ci-consolidation-plan.json');
const expected=new Map(groups.map(g=>['.github/workflows/v121-qa-'+g+'.yml','v1.21 QA '+g]));
function validateCoverage(){
 const original=[...policy.required,policy.reporter].map(x=>x.path).sort();
 const covered=plan.groups.flatMap(x=>x.paths).sort();
 assert.deepEqual(covered,original);
 assert.equal(plan.groups.length,8);
 assert.equal(expected.size,7);
 for(const g of groups){
  const audit=require('../../docs/releases/v12100-qa/'+g+'.json');
  const mapped=plan.groups.find(x=>x.id===g);
  assert.equal(audit.sourceCount,mapped.paths.length);
  assert.ok(audit.newJobs>0&&audit.newJobs<=audit.originalJobs);
 }
}
function evaluate(data,sha,repo){
 assert.ok(Number.isSafeInteger(data.total_count)&&data.total_count===data.workflow_runs.length,'incomplete Actions API result');
 const latest=new Map();
 for(const r of data.workflow_runs){
  if(r.head_sha!==sha||r.head_repository?.full_name!==repo||r.event!=='pull_request')continue;
  assert.ok(expected.has(r.path)||r.path==='.github/workflows/v121-qa-readiness.yml','unexpected workflow '+r.path);
  if(!expected.has(r.path))continue;
  assert.equal(r.name,expected.get(r.path));assert.ok(Number.isSafeInteger(r.id)&&r.id>0&&Number.isSafeInteger(r.run_attempt)&&r.run_attempt>0);
  const p=latest.get(r.path);
  if(!p||r.id>p.id||(r.id===p.id&&r.run_attempt>p.run_attempt))latest.set(r.path,r);
 }
 const rows=[...expected].map(([path,name])=>{const r=latest.get(path);return {path,name,id:r?.id,attempt:r?.run_attempt,status:r?.status??'missing',conclusion:r?.conclusion??null}});
 return {rows,failed:rows.some(x=>x.status==='completed'&&x.conclusion!=='success'),ready:rows.every(x=>x.status==='completed'&&x.conclusion==='success')};
}
async function main(){
 validateCoverage();
 const sha=process.env.QA_EXECUTION_SHA,repo=process.env.GITHUB_REPOSITORY;
 assert.match(sha,/^[0-9a-f]{40}$/);assert.equal(repo,'noam0127/beagu-index');
 assert.equal(process.env.GITHUB_BASE_REF,'qa/v12100-base');
 const url=new URL('https://api.github.com/repos/'+repo+'/actions/runs');
 for(const [k,v] of Object.entries({event:'pull_request',head_sha:sha,per_page:'100'}))url.searchParams.set(k,v);
 const end=Date.now()+14*60*1000;
 while(true){
  const r=await fetch(url,{headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+process.env.GITHUB_TOKEN},signal:AbortSignal.timeout(15000),redirect:'error'});
  assert.equal(r.status,200);
  const result=evaluate(await r.json(),sha,repo);
  fs.writeFileSync('/tmp/v121-qa-readiness.json',JSON.stringify({schema:1,executionSha:sha,releaseEligible:false,status:result.ready?'QA_UPSTREAM_SUCCESS':result.failed?'QA_UPSTREAM_FAILED':'QA_PENDING',...result},null,2)+'\n');
  if(result.failed)throw Error('QA upstream failed');
  if(result.ready)return;
  if(Date.now()>=end)throw Error('QA upstream not complete');
  await sleep(15000);
 }
}
module.exports={validateCoverage,evaluate};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
