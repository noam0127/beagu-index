'use strict';
// Diagnostic only. No write-capable API, no release eligibility, no rerun.
const {WORKFLOWS,REPO,SHA,evaluate}=require('./ci-v121-policy.cjs');
const JOBS=Object.freeze({
 'release-integrity':['admin-dashboard-security__gate','clean-release-validation__validate','direct-pages-controller-validation__validate','site-release-manager-validation__check','static_combined','telemetry-gateway-v2-validation__check','exact SHA release gate'],
 'authorization-privacy':['scope','authorization'],
 'school-data':['scope','static_combined','manual-master-validation__fixture','manual-master-validation__browser','perf-static-directory-lv1-cache-validation__performance-regressions','school-facilities-v11126__facilities','school-likes-validation__fixture','school-likes-validation__browser','school-view-client-validation__test','school-views-combined-validation__fixture'],
 'browser-ui':['scope','static_combined','browser_combined'],
 'ai-mcp-publication':['scope','ai-open-court-v11211__validate','v11300-public-ai-candidate__public-api','v11400-connected-court__local-mcp','v11401-discovery__static-discovery','v11402-measurement__measurement','v11403-citation-code-only__citation','v11406-communication-court__static','v11406-communication-court__browser','v11406-communication-court__isolated-postgres','v11406-communication-court__live-read-only','v11407-story-court__editorial-static'],
 'games-challenge':['scope','static_combined','Live arcade and ranking integration']
});
const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
function diagnose({sha,base,groups,runs,jobsById,live}){
 if(!SHA.test(sha)||!SHA.test(base)||sha===base||!Array.isArray(groups)||new Set(groups).size!==groups.length||!WORKFLOWS.filter(w=>w.mandatory).every(w=>groups.includes(w.id))||!groups.every(g=>Object.hasOwn(JOBS,g)))throw Error('invalid candidate scope');
 const evidence=evaluate(runs,sha);
 const rows=evidence.rows.map(w=>{
  const raw=jobsById?.[w.id===null?'':String(w.id)];
  const expected=JOBS[w.id===null?w.path:WORKFLOWS.find(x=>x.path===w.path).id];
  if(!raw||!Array.isArray(raw.jobs)||raw.total_count!==raw.jobs.length||!expected||!same(raw.jobs.map(j=>j.name),expected)||!raw.jobs.every(j=>j.head_sha===sha&&j.run_id===w.id&&j.run_attempt===w.attempt&&Number.isSafeInteger(j.id)&&j.id>0)||new Set(raw.jobs.map(j=>j.id)).size!==raw.jobs.length)
   return {...w,verified:false,passed:[],failed:[],pending:[],skipped:[],unexpected:[]};
  const group=WORKFLOWS.find(x=>x.path===w.path).id;
  const out={...w,verified:true,passed:[],failed:[],pending:[],skipped:[],unexpected:[]};
  for(const j of raw.jobs){
   const shouldRun=group==='release-integrity'||j.name==='scope'||groups.includes(group);
   const item={id:j.id,name:j.name};
   if(j.status!=='completed')out.pending.push(item);
   else if(shouldRun&&j.conclusion==='success')out.passed.push(item);
   else if(!shouldRun&&j.conclusion==='skipped')out.skipped.push(item);
   else if(shouldRun&&['failure','timed_out','cancelled','action_required','startup_failure'].includes(j.conclusion))out.failed.push(item);
   else out.unexpected.push(item);
  }
  return out;
 });
 const upstream=rows.slice(1),release=rows[0];
 const upstreamComplete=upstream.every(r=>r.verified&&r.state==='success'&&!r.failed.length&&!r.pending.length&&!r.unexpected.length);
 const gateName='exact SHA release gate';
 const releaseChecksPassed=release.verified&&JOBS['release-integrity'].filter(n=>n!==gateName).every(n=>release.passed.some(j=>j.name===n));
 const developmentChecksPassed=upstreamComplete&&releaseChecksPassed;
 const liveKnown=live?.environment==='production'&&SHA.test(live.commit)&&typeof live.version==='string'&&/^v\d+\.\d+\.\d+(?:\.\d+)?$/.test(live.version);
 const stale=liveKnown&&live.commit!==base;
 const failed=rows.flatMap(r=>r.failed.map(j=>({...j,runId:r.id,attempt:r.attempt,workflow:r.name})));
 let action='INSPECT_INCOMPLETE_EVIDENCE';
 if(stale)action='CENTRAL_INTEGRATION_REQUIRED';
 else if(!liveKnown)action='VERIFY_LIVE_BASELINE';
 else if(rows.every(r=>r.verified&&r.state==='success'&&!r.failed.length&&!r.pending.length&&!r.unexpected.length))action='PRESERVE_EXACT_SHA_RESULTS';
 else if(rows.every(r=>r.verified&&!r.pending.length&&!r.unexpected.length)&&failed.length)action='INSPECT_FAILED_JOBS_ONLY';
 return {schema:1,sha,base,live:liveKnown?{version:live.version,commit:live.commit}:null,baselineStatus:!liveKnown?'UNKNOWN':stale?'STALE':'MATCH',developmentChecksPassed,officialWorkflowSuccess:evidence.ready,releaseEligible:false,action,passedJobs:rows.reduce((n,r)=>n+r.passed.length,0),failedJobs:failed,skippedJobs:rows.reduce((n,r)=>n+r.skipped.length,0),pendingJobs:rows.reduce((n,r)=>n+r.pending.length,0),unverifiedWorkflows:rows.filter(r=>!r.verified).map(r=>r.name),rows,note:'Historical evidence for this exact SHA and latest observed attempts only. No deployment authorization or transfer to another SHA. Inspect failures before considering a rerun.'};
}
async function main(){
 const {plan}=require('./ci-v121-scope.cjs'),{fetchLive}=require('./read-live-production.cjs');
 const scope=plan(),root='https://api.github.com/repos/'+REPO;
 const headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 if(process.env.GITHUB_TOKEN)headers.Authorization='Bearer '+process.env.GITHUB_TOKEN;
 const read=async url=>{const r=await fetch(url,{method:'GET',headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Actions read failed: '+r.status);return r.json();};
 const url=root+'/actions/runs?event=pull_request&head_sha='+scope.head+'&per_page=100';
 const runs=await read(url),e=evaluate(runs,scope.head),jobsById={};
 for(const w of e.rows)if(w.id)jobsById[w.id]=await read(root+'/actions/runs/'+w.id+'/attempts/'+w.attempt+'/jobs?per_page=100');
 const again=await read(url),latest=evaluate(again,scope.head);
 if(JSON.stringify(e.rows)!==JSON.stringify(latest.rows))throw Error('CI evidence changed during read; no reuse decision');
 let live=null;try{live=await fetchLive();}catch{}
 console.log(JSON.stringify(diagnose({sha:scope.head,base:scope.base,groups:scope.groups,runs:again,jobsById,live}),null,2));
}
if(require.main===module)main().catch(e=>{console.error('Development diagnostic unavailable:',e.message);process.exitCode=1;});
module.exports={JOBS,diagnose};
