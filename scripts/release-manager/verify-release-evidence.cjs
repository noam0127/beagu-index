'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {run}=require('./generate-candidate-metadata.cjs');
const {fetchLive,validateLive}=require('./read-live-production.cjs');
const {policy}=require('./ci-readiness.cjs');
const {inspect}=require('./operation-agent.cjs');
const {seal,verify,reconcile,MANIFEST}=require('./release-evidence.cjs');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:20*1024*1024}).trim();
async function main(){
 const [mode,dir='/tmp',rid,attempt]=process.argv.slice(2);
 assert.ok(['--seal-workflow','--verify-final'].includes(mode),'unsupported mode');
 const record=run(process.cwd(),'--check'),sha=git('rev-parse','HEAD');
 const workflow=mode==='--seal-workflow';
 const id={repository:policy.repository,sha,base:record.baseline.sha,version:record.version,runId:Number(workflow?process.env.GITHUB_RUN_ID:rid),attempt:Number(workflow?process.env.GITHUB_RUN_ATTEMPT:attempt)};
 if(workflow){
  assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.GITHUB_REPOSITORY,policy.repository);
  assert.equal(process.env.GITHUB_WORKFLOW,policy.reporter.name);assert.equal(process.env.GITHUB_EVENT_NAME,'pull_request');
  seal(dir,id);verify(dir,id);console.log('PASS evidence bytes, candidate, run and attempt',id.sha,id.runId,id.attempt);return;
 }
 const report=verify(dir,id);
 const live=validateLive(await fetchLive(),record,x=>JSON.parse(git('show',x+':release-info.json')));
 execFileSync('git',['merge-base','--is-ancestor',live.commit,sha]);
 const changed=git('diff','--name-only',live.commit,sha).split('\n').filter(Boolean);assert.ok(changed.length>0&&changed.length<300);
 if(record.scope_type==='verification-only')for(const p of changed)assert.match(p,/^(tests\/|\.github\/workflows\/|scripts\/release-manager\/|docs\/releases\/|release-info\.json$|release-candidate\.json$|development-roadmap\.json$)/);
 // Current collision audit is separate from archived evidence; do not overwrite downloaded files.
 process.env.BEAGU_OPERATION_AUDIT_PATH='/tmp/beagu-current-operation-audit-'+process.pid+'.json';
 try{await inspect(record,sha);}finally{fs.rmSync(process.env.BEAGU_OPERATION_AUDIT_PATH,{force:true});}
 const url=new URL('https://api.github.com/repos/'+policy.repository+'/actions/runs');
 for(const [k,v] of Object.entries({event:'pull_request',head_sha:sha,per_page:'100'}))url.searchParams.set(k,v);
 const headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 if(process.env.GITHUB_TOKEN)headers.Authorization='Bearer '+process.env.GITHUB_TOKEN;
 const res=await fetch(url,{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});assert.equal(res.status,200);
 const final=reconcile(report,id,await res.json());assert.equal(final.eligible,true);
 console.log('PASS final evidence and current GitHub CI',JSON.stringify({version:id.version,sha,runId:id.runId,attempt:id.attempt,ci:final.ci.counts,updateUrl:final.updateUrl}));
}
main().catch(e=>{console.error('Evidence verification blocked:',e.message);process.exitCode=1;});
