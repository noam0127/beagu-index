'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process'),{setTimeout:sleep}=require('node:timers/promises');
const {run}=require('./generate-candidate-metadata.cjs');
const {fetchLive,validateLive}=require('./read-live-production.cjs');
const {policy,evaluate,registrationReport}=require('./ci-readiness.cjs');
const {inspect,diagnose}=require('./operation-agent.cjs');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:20*1024*1024}).trim();
const readCommit=sha=>JSON.parse(git('show',sha+':release-info.json'));
const options=new Set(process.argv.slice(2));
const auto=options.has('--workflow'),allowed=new Set(['--workflow']);
for(const o of options)assert.ok(allowed.has(o),'unknown argument');
const output=process.env.BEAGU_REPORT_PATH||'/tmp/beagu-release-readiness.json';
const deadline=Date.now()+(auto?14*60*1000:0);
async function runs(sha){
 const url=new URL('https://api.github.com/repos/'+policy.repository+'/actions/runs');
 for(const [k,v] of Object.entries({event:'pull_request',head_sha:sha,per_page:'100'}))url.searchParams.set(k,v);
 const headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 if(process.env.GITHUB_TOKEN)headers.Authorization='Bearer '+process.env.GITHUB_TOKEN;
 const r=await fetch(url,{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
 assert.equal(r.status,200,'Actions read failed: HTTP '+r.status);
 return r.json();
}
function write(report){
 fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n',{mode:0o600});
 console.log('CI readiness',report.version,JSON.stringify(report.ci.counts),report.status);
}
function summary(report){
 if(!process.env.GITHUB_STEP_SUMMARY)return;
 const c=report.ci.counts;
 const lines=['## '+report.version+' release readiness','',
  '- Candidate SHA: `'+report.sha+'`','- Production baseline: `'+report.base+'`',
  '- Status: **'+report.status+'**','- Official CI success: '+report.ci.officialSuccess+'/'+report.ci.requiredCount,
  '- Supplemental CI success: '+report.ci.supplementalSuccess+'/'+report.ci.supplementalRequired,
  '- Failed: '+c.failed+', pending: '+c.pending+', missing: '+c.missing+', skipped/neutral: '+c.skipped,
  '- Unexpected: '+c.unexpected+', identity mismatch: '+c.identity_mismatch+', self pending: '+c.self_pending,'',
  ...report.ci.rows.filter(r=>r.state!=='success').map(r=>'- '+r.state+': `'+r.path+'`'+(r.id?' — https://github.com/'+policy.repository+'/actions/runs/'+r.id:'')),
  '',report.updateUrl?'Update preview: '+report.updateUrl:report.conditionalPreviewUrl?'Conditional preview (use only after this reporter is green; administrator rechecks all CI): '+report.conditionalPreviewUrl:'Update link withheld.',
  'Candidate collision audit: '+report.operationAudit.status+'; '+JSON.stringify(report.operationAudit.counts),
  ...report.diagnostics.map(d=>'- Diagnostic: '+d.nextAction+' — `'+d.path+'` (root cause not yet confirmed)'),
  'No registration or deployment was performed.',''];
 fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n'));
}
async function verifyBaseline(record,sha){
 const live=validateLive(await fetchLive(),record,readCommit);
 assert.equal(git('rev-parse','HEAD'),sha);execFileSync('git',['merge-base','--is-ancestor',live.commit,sha]);
 const diff=git('diff','--name-only',live.commit,sha).split('\n').filter(Boolean);
 assert.ok(diff.length>0&&diff.length<300,'candidate diff bound');
 if(record.scope_type==='verification-only')for(const f of diff)assert.match(f,/^(tests\/|\.github\/workflows\/|scripts\/release-manager\/|docs\/releases\/|release-info\.json$|release-candidate\.json$|development-roadmap\.json$)/);
 return live.commit;
}
async function main(){
 const record=run(process.cwd(),'--check'),sha=git('rev-parse','HEAD');assert.notEqual(sha,record.baseline.sha);
 let reporterRunId;
 if(auto){
  assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.GITHUB_REPOSITORY,policy.repository);
  assert.equal(process.env.GITHUB_WORKFLOW,policy.reporter.name);assert.equal(process.env.GITHUB_EVENT_NAME,'pull_request');
  reporterRunId=Number(process.env.GITHUB_RUN_ID);assert.ok(Number.isSafeInteger(reporterRunId)&&reporterRunId>0);
 }
 await verifyBaseline(record,sha);
 let inventory=await inspect(record,sha);
 let last;
 for(;;){
  const ci=evaluate(await runs(sha),sha,{reporterRunId});
  last=registrationReport({sha,base:record.baseline.sha,version:record.version,name:record.name,ci,metadataPassed:true,ancestryPassed:false});
  if(ci.ready||ci.upstreamReady){
   await verifyBaseline(record,sha);run(process.cwd(),'--check');
   inventory=await inspect(record,sha);
   const finalCI=evaluate(await runs(sha),sha,{reporterRunId});
   last=registrationReport({sha,base:record.baseline.sha,version:record.version,name:record.name,ci:finalCI,metadataPassed:true,ancestryPassed:true});
  }
  last.operationAudit={status:inventory.status,counts:inventory.counts};
  last.diagnostics=diagnose(last.ci);
  write(last);
  if(last.eligible||last.upstreamReady){summary(last);return;}
  if(!auto||ci.hardBlock||Date.now()>=deadline){summary(last);process.exitCode=1;return;}
  await sleep(15000);
 }
}
main().catch(e=>{console.error('Readiness blocked:',e.message);try{fs.rmSync(output,{force:true});}catch{}process.exitCode=1;});
