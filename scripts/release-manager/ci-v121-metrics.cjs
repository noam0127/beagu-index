'use strict';
// Read-only, bounded observation; no scheduler, storage, writes or reruns.
const {WORKFLOWS,REPO,SHA}=require('./ci-v121-policy.cjs');
const sec=(a,b)=>{if(typeof a!=='string'||typeof b!=='string')return null;const n=(Date.parse(b)-Date.parse(a))/1000;return Number.isFinite(n)&&n>=0?n:null;};
const stats=values=>{const a=values.filter(x=>Number.isFinite(x)&&x>=0).sort((a,b)=>a-b);return {n:a.length,mean:a.length?Math.round(a.reduce((s,x)=>s+x,0)/a.length*10)/10:null,p50:a.length?a[Math.ceil(a.length*.5)-1]:null,p95:a.length?a[Math.ceil(a.length*.95)-1]:null,max:a.length?a.at(-1):null,total:a.reduce((s,x)=>s+x,0)};};
function summarize(data,jobSamples={}){
 if(!Array.isArray(data?.workflow_runs)||data.workflow_runs.length>100||!Number.isSafeInteger(data.total_count)||data.total_count<data.workflow_runs.length)throw Error('invalid run sample');
 const runs=data.workflow_runs;
 if(new Set(runs.map(r=>r.id)).size!==runs.length||runs.some(r=>!Number.isSafeInteger(r.id)||r.id<=0))throw Error('duplicate/invalid run identity');
 const official=runs.filter(r=>r.event==='pull_request'&&r.head_repository?.full_name===REPO&&SHA.test(r.head_sha)&&Number.isSafeInteger(r.run_attempt)&&r.run_attempt>0&&WORKFLOWS.some(w=>w.name===r.name&&w.path===r.path));
 const groups=WORKFLOWS.map(w=>{
  const rows=official.filter(r=>r.path===w.path),done=rows.filter(r=>r.status==='completed');
  const outcomes={};for(const r of done)outcomes[r.conclusion||'unknown']=(outcomes[r.conclusion||'unknown']||0)+1;
  return {id:w.id,name:w.name,runs:rows.length,completed:done.length,pending:rows.length-done.length,outcomes,attemptsAboveOne:rows.filter(r=>r.run_attempt>1).length,dispatchDelaySeconds:stats(rows.map(r=>r.run_attempt===1?sec(r.created_at,r.run_started_at):null)),elapsedProxySeconds:stats(done.map(r=>sec(r.run_started_at,r.updated_at)))};
 });
 // Repeated exact workflow/SHA/PR/base identities, not assumed unnecessary.
 // Missing or ambiguous PR metadata is deliberately excluded.
 const buckets=new Map();for(const r of official){const p=r.pull_requests;if(!Array.isArray(p)||p.length!==1||!Number.isSafeInteger(p[0].number)||!SHA.test(p[0].base?.sha)||p[0].head?.sha!==r.head_sha)continue;const k=[r.path,r.head_sha,p[0].number,p[0].base.sha].join('|');if(!buckets.has(k))buckets.set(k,[]);buckets.get(k).push(r.id);}
 const repeats=[...buckets.values()].filter(a=>a.length>1);
 const samples=[],excludedJobSamples=[];for(const [key,raw] of Object.entries(jobSamples)){
  const r=official.find(x=>String(x.id)===key);
  if(!r||r.status!=='completed'||!Array.isArray(raw?.jobs)||raw.total_count!==raw.jobs.length||!raw.jobs.every(j=>j.head_sha===r.head_sha&&j.run_id===r.id&&j.run_attempt===r.run_attempt)||new Set(raw.jobs.map(j=>j.id)).size!==raw.jobs.length){excludedJobSamples.push(key);continue;}
  const jobs=raw.jobs.filter(j=>j.status==='completed'&&j.conclusion!=='skipped'),steps=[];
  for(const j of jobs)for(const s of j.steps||[]){const duration=sec(s.started_at,s.completed_at);if(duration!==null&&s.conclusion!=='skipped')steps.push({job:j.name,step:s.name,seconds:duration});}
  samples.push({id:r.id,workflow:r.name,sha:r.head_sha,jobs:jobs.length,jobElapsedSeconds:stats(jobs.map(j=>sec(j.started_at,j.completed_at))),jobQueueSeconds:stats(jobs.map(j=>sec(j.created_at,j.started_at))),slowSteps:steps.sort((a,b)=>b.seconds-a.seconds).slice(0,5),browserSetupSteps:steps.filter(s=>/install.*(?:chromium|webkit|browser)|(?:chromium|browser).*toolchain|reuse runner chromium/i.test(s.step))});
 }
 return {schema:1,sample:{returned:runs.length,totalReported:data.total_count,official:official.length,other:runs.length-official.length,oldestCreatedAt:runs.map(r=>r.created_at).filter(Boolean).sort()[0]||null,newestCreatedAt:runs.map(r=>r.created_at).filter(Boolean).sort().at(-1)||null},groups,repeatedIdentities:repeats,repeatedRunExcess:repeats.reduce((n,a)=>n+a.length-1,0),jobSamples:samples,excludedJobSamples,notes:['Latest bounded sample, not lifetime totals.','Run elapsed is run_started_at to updated_at, a proxy; not runner usage or billing. Dispatch delay only first attempts.','Job elapsed includes setup; queue timing unavailable when created_at is absent. Parallel job elapsed sum is not wall time.','Repeated identity and retry count are candidates for review, not proof of redundant work. No release eligibility or automatic action.']};
}
async function main(){
 const root='https://api.github.com/repos/'+REPO,headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 if(process.env.GITHUB_TOKEN)headers.Authorization='Bearer '+process.env.GITHUB_TOKEN;
 const read=async url=>{const r=await fetch(url,{method:'GET',headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('read failed '+r.status);return r.json();};
 const data=await read(root+'/actions/runs?per_page=100'),samples={};
 // At most six detailed reads, one latest completed official run per group.
 if(process.argv.includes('--jobs'))for(const w of WORKFLOWS){const r=data.workflow_runs.find(r=>r.path===w.path&&r.name===w.name&&r.event==='pull_request'&&r.head_repository?.full_name===REPO&&r.status==='completed'&&Number.isSafeInteger(r.run_attempt)&&r.run_attempt>0&&Number.isSafeInteger(r.id)&&r.id>0);if(r)samples[r.id]=await read(root+'/actions/runs/'+r.id+'/attempts/'+r.run_attempt+'/jobs?per_page=100');}
 console.log(JSON.stringify(summarize(data,samples),null,2));
}
if(require.main===module)main().catch(e=>{console.error('CI metrics unavailable:',e.message);process.exitCode=1;});
module.exports={summarize,stats,sec};
