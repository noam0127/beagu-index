// Fixed current incident, read-only PR CI. Does not change any ledger, release or approval.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createReadAdapter} from './pages-general-read-adapter-candidate.mjs';
import {createEdgeArtifactReader} from './pages-general-edge-artifact-candidate.mjs';
import {P,directoryDelta,decideCurrentEvidence} from './pages-data-refresh-current-evidence-candidate.mjs';
const e=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
const need=(v,c)=>{if(!v)throw Error(c);};
need(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_EVENT_NAME==='pull_request'&&process.env.GITHUB_REPOSITORY===P.repo&&e.pull_request?.number===794&&e.pull_request?.head?.repo?.full_name===P.repo,'wrong_review_context');
const token=process.env.GITHUB_TOKEN;need(typeof token==='string'&&token.length>0,'credential_unavailable');
const base='https://api.github.com/repos/'+P.repo,workflow='.github/workflows/beagu-release-controller.yml',generator='.github/workflows/refresh-public-compare-directory.yml',pub='scripts/release-manager/pages-publish-verified.cjs';
const fixed=new Set(['/git/ref/heads/main','/pages','/pages/deployments/'+P.controller,'/deployments?sha='+P.controller+'&environment=github-pages&per_page=100','/actions/runs/'+P.run,'/actions/runs/'+P.run+'/jobs?per_page=100','/actions/runs/'+P.run+'/artifacts?per_page=100','/actions/runs/'+P.generatorRun,'/actions/runs/'+P.generatorRun+'/jobs?per_page=100','/contents/'+pub+'?ref='+P.controller,'/contents/'+workflow+'?ref='+P.controller,'/contents/'+generator+'?ref='+P.parent,'/contents/'+P.directory+'?ref='+P.controller,'/contents/'+P.directory+'?ref='+P.parent,'/actions/artifacts/'+P.artifact+'/zip']);
for(const p of ['/pulls/809','/pulls/796','/contents/'+P.directory+'?ref='+P.restoredMain,'/contents/supabase/functions/sync-neis-schools/index.ts?ref='+P.restoredMain,'/contents/scripts/build-public-compare-directory.cjs?ref='+P.restoredMain'])fixed.add(p);
const activeStates=['queued','in_progress','requested','waiting','pending'];
for(const state of activeStates)fixed.add('/actions/workflows/425621535/runs?status='+state+'&per_page=100');
const paths=new Set(['/release-info.json','/index.html','/levels.html','/'+P.directory]);
const requests=[];
async function fetcher(url,opts){
 const u=new URL(url),h=new Headers(opts?.headers),suffix=url.slice(base.length);
 const provider=url.startsWith(base+'/')&&(fixed.has(suffix)||/^\/deployments\/[1-9][0-9]*\/statuses\?per_page=100$/.test(suffix))&&h.get('authorization')==='Bearer '+token;
 const publicRead=u.origin==='https://baeguindex.com'&&paths.has(u.pathname)&&!h.has('authorization')&&!h.has('cookie');
 // Exact hostname from run49101709283 diagnostic GET/302 for artifact16663124577; never forward bearer.
 const storage=u.origin==='https://productionresultssa31.blob.core.windows.net'&&!h.has('authorization')&&!h.has('cookie');
 need(opts?.method==='GET'&&u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&(provider||publicRead||storage)&&(opts.redirect==='error'||provider&&suffix==='/actions/artifacts/'+P.artifact+'/zip'&&opts.redirect==='manual'),'unexpected_read');
 const r=await fetch(u,opts);requests.push({kind:provider?'provider':publicRead?'public':'artifact',http:r.status});return r;
}
const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'beagu-current-incident-review'};
async function bounded(r,limit){
 need(r.status===200&&!r.headers.get('link')&&r.body,'read_incomplete');const reader=r.body.getReader(),chunks=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;need(n<=limit,'read_limit');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const b=new Uint8Array(n);let i=0;for(const c of chunks){b.set(c,i);i+=c.length;}return b;
}
async function gh(p){const r=await fetcher(base+p,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),headers});return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await bounded(r,2_000_000)));}
const pos=n=>Number.isSafeInteger(n)&&n>0,unique=a=>Array.isArray(a)&&a.every(x=>pos(x?.id))&&new Set(a.map(x=>x.id)).size===a.length;
const owned=url=>{try{const u=new URL(url),p='/'+P.repo+'/actions/runs/'+P.run;return u.origin==='https://github.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&(u.pathname===p||u.pathname===p+'/job/'+P.runnerJob);}catch{return false;}};
async function providerRound(){
 const [main,access,pages,ds,correction,noop,dir,sync,generator,...runs]=await Promise.all([gh('/git/ref/heads/main'),gh('/pages'),gh('/pages/deployments/'+P.controller),gh('/deployments?sha='+P.controller+'&environment=github-pages&per_page=100'),gh('/pulls/809'),gh('/pulls/796'),gh('/contents/'+P.directory+'?ref='+P.restoredMain),gh('/contents/supabase/functions/sync-neis-schools/index.ts?ref='+P.restoredMain),gh('/contents/scripts/build-public-compare-directory.cjs?ref='+P.restoredMain),...activeStates.map(state=>gh('/actions/workflows/425621535/runs?status='+state+'&per_page=100'))]);
 need(correction?.merged===true&&correction.head?.sha===P.correctionHead&&correction.merge_commit_sha===P.correctionMerge&&correction.base?.ref==='main'&&noop?.merged===true&&noop.head?.sha===P.noopHead&&noop.merge_commit_sha===P.restoredMain&&noop.base?.ref==='main'&&dir.sha===P.oldBlob&&sync.sha==='0540634544dbf432ae5c5fb29054387912b9534c'&&generator.sha==='ba4f04608eca23e02acc8813283d748c7b6a456e','restoration_identity_unverified');
 need(runs.every(r=>r.total_count===0&&Array.isArray(r.workflow_runs)&&r.workflow_runs.length===0),'active_controller_present_or_unverified');
 need(main?.object?.sha===P.restoredMain&&main.object.type==='commit'&&access?.cname==='baeguindex.com'&&access.build_type==='workflow'&&typeof pages?.status==='string'&&unique(ds)&&ds.length<=10,'provider_identity_unverified');
 const generic=await Promise.all(ds.map(async d=>{need(d.sha===P.controller&&d.environment==='github-pages'&&d.task==='deploy','foreign_deploy');const ss=await gh('/deployments/'+d.id+'/statuses?per_page=100');need(unique(ss)&&ss.length>0,'statuses_unverified');return {id:d.id,states:ss.map(s=>s.state),statusIds:ss.map(s=>s.id),owned:ss.every(s=>['queued','waiting','pending','in_progress','failure'].includes(s.state)&&owned(s.log_url)&&owned(s.target_url))};}));
 return {main:main.object.sha,correctedBlob:dir.sha,restorationVerified:true,activeControllerCount:0,pagesStatus:pages.status===''?'':pages.status==='succeed'?'succeed':'other',generic,terminalOwned:generic.length===1&&generic[0].owned&&generic[0].states[0]==='failure'&&generic[0].states.filter(s=>s==='failure').length===1};
}
function runOK(r,id,head,path,conclusion){return r?.id===id&&r.head_sha===head&&r.head_branch==='main'&&r.path===path&&r.event==='schedule'&&r.run_attempt===1&&r.status==='completed'&&r.conclusion===conclusion&&r.repository?.full_name===P.repo&&r.head_repository?.full_name===P.repo;}
function jobOK(list,id,run,head,name,conclusion,steps){
 need(unique(list?.jobs)&&list.total_count===list.jobs.length&&list.jobs.length===1,'job_list_unverified');const j=list.jobs[0];
 need(j.id===id&&j.run_id===run&&j.head_sha===head&&j.run_attempt===1&&j.name===name&&j.status==='completed'&&j.conclusion===conclusion&&Array.isArray(j.steps)&&steps.every(([n,c])=>j.steps.filter(s=>s.name===n).length===1&&j.steps.some(s=>s.name===n&&s.conclusion===c)),'job_unverified');
}
async function sourceAndRun(){
 const [r,j,a,g,gj,p,w,gw,d]=await Promise.all([gh('/actions/runs/'+P.run),gh('/actions/runs/'+P.run+'/jobs?per_page=100'),gh('/actions/runs/'+P.run+'/artifacts?per_page=100'),gh('/actions/runs/'+P.generatorRun),gh('/actions/runs/'+P.generatorRun+'/jobs?per_page=100'),gh('/contents/'+pub+'?ref='+P.controller),gh('/contents/'+workflow+'?ref='+P.controller),gh('/contents/'+generator+'?ref='+P.parent),gh('/contents/'+P.directory+'?ref='+P.controller)]);
 need(runOK(r,P.run,P.controller,workflow,'failure')&&runOK(g,P.generatorRun,P.parent,generator,'success'),'run_identity_unverified');
 jobOK(j,P.runnerJob,P.run,P.controller,'Publish only admin-requested, approved SHA','failure',[['Claim signed release job (GitHub Actions OIDC)','success'],['Build immutable production and optional preview snapshots','success'],['Run actions/upload-pages-artifact@v3','success'],['Publish tested release artifact with unique ID and verify public bytes','failure'],['Store successful release and history','skipped'],['Record deployment failure only before publish intent','success']]);
 jobOK(gj,P.generatorJob,P.generatorRun,P.parent,'update-public-directory','success',[['Generate public-only directory','success'],['Validate public-only directory','success'],['Publish changed verified directory','success']]);
 need(p.sha===P.publisher&&w.sha===P.workflow&&gw.sha===P.generatorWorkflow&&d.sha===P.newBlob,'source_blob_unverified');
 need(unique(a?.artifacts)&&a.total_count===1&&a.artifacts.length===1,'artifact_list_unverified');const q=a.artifacts[0],x=q.workflow_run;
 need(q.id===P.artifact&&q.name==='github-pages'&&!q.expired&&q.size_in_bytes===P.size&&q.digest===P.digest&&x?.id===P.run&&x.head_sha===P.controller&&x.head_branch==='main'&&x.repository_id===1354330944&&x.head_repository_id===1354330944,'artifact_identity_unverified');
 return {controller:P.controller,publisher:p.sha,workflow:w.sha,generatorWorkflow:gw.sha,artifact:q.id,digest:q.digest,generatorRun:g.id};
}
async function directory(ref,expected){
 const r=await fetcher(base+'/contents/'+P.directory+'?ref='+ref,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),headers:{...headers,Accept:'application/vnd.github.raw+json'}});
 const b=await bounded(r,16_000_000);need(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')===expected,'directory_blob_unverified');return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
}
// Observe only the redirect host from the exact original artifact; never log URL or follow an unknown host.
async function observeArtifactHost(){
 const r=await fetcher(base+'/actions/artifacts/'+P.artifact+'/zip',{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(12000),headers});
 if(r.status!==302)return {http:r.status,host:null};
 const u=new URL(r.headers.get('location'));return {http:302,host:u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash?u.hostname:null};
}
const adapter=createReadAdapter({token,fetcher});
const result={job:P.job,observedAt:new Date().toISOString()};
const tasks={artifactHost:observeArtifactHost,publicReads:()=>adapter.readPublicTwice(true,true),providerRounds:async()=>[await providerRound(),await providerRound()],source:sourceAndRun,delta:async()=>directoryDelta(await directory(P.parent,P.oldBlob),await directory(P.controller,P.newBlob)),artifactProof:()=>createEdgeArtifactReader({token,downloadHosts:['productionresultssa31.blob.core.windows.net'],fetcher})({job_id:P.job,controller:P.controller,candidate:P.production,blob:P.newBlob,run_id:String(P.run),attempt:1},P.version,{id:P.artifact,digest:P.digest})};
await Promise.all(Object.entries(tasks).map(async([k,fn])=>{try{result[k]=await fn();}catch(e){result[k+'Error']=e instanceof Error&&/^[a-z_]+$/.test(e.message)?e.message:'read_failed';}}));
result.review=decideCurrentEvidence(result);
result.requests=requests;
console.log('CURRENT_DATA_REFRESH_READ_ONLY '+JSON.stringify(result));
