'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process'),{setTimeout:sleep}=require('node:timers/promises');
const expected=new Map(["release-admin","privacy","school-ui","ai-mcp","games-challenge"].map(g=>['.github/workflows/v121-final-'+g+'.yml','v1.21 QA '+g]));
const record=require('./candidate-source.json');
const repo='noam0127/beagu-index';
async function main(){
 const sha=process.env.QA_EXECUTION_SHA;assert.match(sha,/^[0-9a-f]{40}$/);
 assert.equal(process.env.GITHUB_REPOSITORY,repo);assert.equal(process.env.GITHUB_BASE_REF,'qa/v12100-final-base');
 const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 const liveURL=new URL('https://baeguindex.com/release-info.json');liveURL.searchParams.set('check',process.env.GITHUB_RUN_ID);
 const response=await fetch(liveURL,{redirect:'error',cache:'no-store',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(15000)});
 assert.equal(response.status,200);
 const live=await response.json();
 assert.equal(live.environment,'production');assert.match(live.commit,/^[0-9a-f]{40}$/);
 console.log('INDEPENDENT_LIVE_VERSION',live.version,'INDEPENDENT_LIVE_SHA',live.commit);
 assert.equal(live.version,record.baseline.version);assert.equal(live.commit,record.baseline.sha,'live SHA mismatch');
 execFileSync('git',['merge-base','--is-ancestor',live.commit,source]);
 const url=new URL('https://api.github.com/repos/'+repo+'/actions/runs');
 for(const [k,v] of Object.entries({event:'pull_request',head_sha:sha,per_page:'100'}))url.searchParams.set(k,v);
 const end=Date.now()+14*60*1000;
 while(true){
  const res=await fetch(url,{headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+process.env.GITHUB_TOKEN},signal:AbortSignal.timeout(15000),redirect:'error'});
  assert.equal(res.status,200);const data=await res.json();
  assert.ok(Number.isSafeInteger(data.total_count)&&data.total_count===data.workflow_runs.length,'incomplete Actions response');
  const latest=new Map();
  for(const r of data.workflow_runs){
   if(r.head_sha!==sha||r.head_repository?.full_name!==repo||r.event!=='pull_request')continue;
   assert.ok(expected.has(r.path)||r.path==='.github/workflows/v121-final-readiness.yml','unexpected '+r.path);
   if(!expected.has(r.path))continue;
   assert.equal(r.name,expected.get(r.path));assert.ok(Number.isSafeInteger(r.id)&&r.id>0&&Number.isSafeInteger(r.run_attempt)&&r.run_attempt>0);
   const p=latest.get(r.path);if(!p||r.id>p.id||(r.id===p.id&&r.run_attempt>p.run_attempt))latest.set(r.path,r);
  }
  const rows=[...expected].map(([path,name])=>{const r=latest.get(path);return {path,name,id:r?.id,attempt:r?.run_attempt,status:r?.status??'missing',conclusion:r?.conclusion??null}});
  const failed=rows.some(x=>x.status==='completed'&&x.conclusion!=='success'),ready=rows.every(x=>x.status==='completed'&&x.conclusion==='success');
  fs.writeFileSync('/tmp/v121-final-qa.json',JSON.stringify({schema:1,source,executionSha:sha,live:{version:live.version,sha:live.commit},releaseEligible:false,status:ready?'QA_UPSTREAM_SUCCESS':failed?'QA_UPSTREAM_FAILED':'QA_PENDING',rows},null,2)+'\n');
  if(failed)throw Error('QA upstream failed');
  if(ready)return;
  if(Date.now()>=end)throw Error('QA upstream not complete');
  await sleep(15000);
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
