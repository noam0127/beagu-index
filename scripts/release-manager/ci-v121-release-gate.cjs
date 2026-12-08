'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process'),{setTimeout:sleep}=require('node:timers/promises');
const {WORKFLOWS,REPO,evaluate}=require('./ci-v121-policy.cjs');
const {plan}=require('./ci-v121-scope.cjs');
const {run}=require('./generate-candidate-metadata.cjs');
const {fetchLive,validateLive}=require('./read-live-production.cjs');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024}).trim();
const write=x=>fs.writeFileSync('/tmp/beagu-v121-readiness.json',JSON.stringify(x,null,2)+'\n');
async function live(record,sha){
 const raw=await fetchLive();
 console.log('Public release identity',JSON.stringify({version:raw.version,commit:raw.commit,environment:raw.environment}));
 const actual=validateLive(raw,record,s=>JSON.parse(git('show',s+':release-info.json')));
 assert.equal(git('rev-parse','HEAD'),sha);execFileSync('git',['merge-base','--is-ancestor',actual.commit,sha]);
 return actual.commit;
}
async function main(){
 assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.GITHUB_EVENT_NAME,'pull_request');
 assert.equal(process.env.GITHUB_REPOSITORY,REPO);assert.equal(process.env.GITHUB_WORKFLOW,WORKFLOWS[0].name);
 assert.ok(/^release\/base-pages-v121/.test(process.env.GITHUB_BASE_REF||''),'not the consolidated candidate base');
 const sha=git('rev-parse','HEAD'),runId=Number(process.env.GITHUB_RUN_ID);
 assert.equal(sha,process.env.CANDIDATE_SHA);assert.ok(Number.isSafeInteger(runId)&&runId>0);
 const record=run(process.cwd(),'--check'),scope=plan();
 assert.equal(scope.head,sha);assert.ok(scope.paths.length>0&&scope.paths.length<300,'candidate diff bound');
 let baseline;
 try{baseline=await live(record,sha);}catch(error){
  const status=String(error?.message||'').startsWith('stale candidate: live SHA changed')?'BLOCKED_STALE_BASELINE':'BLOCKED_LIVE_VERIFICATION';
  write({schema:1,version:record.version,sha,baseline:record.baseline.sha,scope,status,releaseEligible:false,note:'Development workflow outcomes must be checked separately for this exact SHA. Do not rerun successful checks merely to change this release status.'});
  throw error;
 }
 const url=new URL('https://api.github.com/repos/'+REPO+'/actions/runs');
 for(const [k,v] of Object.entries({event:'pull_request',head_sha:sha,per_page:'100'}))url.searchParams.set(k,v);
 const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+process.env.GITHUB_TOKEN};
 const read=async url=>{const r=await fetch(url,{headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});assert.equal(r.status,200);return r.json();};
 const deadline=Date.now()+15*60*1000;
 while(true){
  const ci=evaluate(await read(url),sha,{selfId:runId});
  write({schema:1,version:record.version,sha,baseline,scope,ci,status:'BLOCKED_OR_PENDING',releaseEligible:false});
  if(ci.failed)throw Error('upstream CI failure');
  if(ci.upstreamReady){
   for(const w of ci.rows.slice(1)){
    const jobs=await read('https://api.github.com/repos/'+REPO+'/actions/runs/'+w.id+'/attempts/'+w.attempt+'/jobs?per_page=100');
    assert.ok(Array.isArray(jobs.jobs)&&jobs.total_count===jobs.jobs.length&&jobs.jobs.length>=2,'incomplete group job evidence');
    const gate=jobs.jobs.filter(j=>j.name==='scope');assert.equal(gate.length,1);assert.equal(gate[0].conclusion,'success');
    for(const j of jobs.jobs.filter(j=>j.name!=='scope'))assert.equal(j.conclusion,scope.groups.includes(w.id===null?'':WORKFLOWS.find(x=>x.path===w.path).id)?'success':'skipped','group selection evidence mismatch: '+j.name);
   }
   try{await live(record,sha);}catch(error){
    const status=String(error?.message||'').startsWith('stale candidate: live SHA changed')?'BLOCKED_STALE_BASELINE':'BLOCKED_LIVE_VERIFICATION';
    write({schema:1,version:record.version,sha,baseline,scope,ci,status,releaseEligible:false,note:'Prior successful checks apply only to this SHA; central integration required.'});
    throw error;
   }
   // The trusted default-branch publisher still executes its own archive checks.
   // A candidate must never be registered if that publisher cannot build the retired archive.
   const controllerUrl='https://api.github.com/repos/'+REPO+'/contents/.github/workflows/beagu-release-controller.yml?ref=main';
   const current=await read(controllerUrl);
   const activeController=Buffer.from(String(current.content||''),'base64').toString('utf8');
   if(!activeController.includes('Version-aware archive contract.')||!activeController.includes('retired public path:')){
    write({schema:1,version:record.version,sha,baseline,scope,ci,status:'BLOCKED_CONTROLLER_MIGRATION',releaseEligible:false,note:'Default-branch publisher is unchanged; separate owner authorization required.'});
    throw Error('trusted publisher still requires retired class diary source');
   }
   const final=evaluate(await read(url),sha,{selfId:runId});assert.ok(final.upstreamReady,'CI attempt changed');
   write({schema:1,version:record.version,sha,baseline,scope,ci:final,status:'AWAIT_OFFICIAL_SUCCESS',releaseEligible:false,note:'The official workflow must itself finish successfully; admin MFA and explicit approval are still required.'});
   console.log('PASS five upstream CI, exact SHA and attempt, scope evidence, live ancestry. Await official workflow completion.');return;
  }
  if(Date.now()>=deadline)throw Error('upstream CI not complete');
  await sleep(15000);
 }
}
main().catch(e=>{console.error('Consolidated release blocked:',e.message);process.exitCode=1;});
