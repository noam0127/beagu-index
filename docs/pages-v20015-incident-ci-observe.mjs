// INCIDENT-ONLY read-only observation of #782's existing failed run.
// No approval creation, Pages POST, DB transition, wake, retry, or recovery endpoint.
import {readFileSync} from 'node:fs';
import {createReadAdapter} from './pages-general-read-adapter-candidate.mjs';
import {observeKnownNoop} from './pages-v20015-noop-evidence-candidate.mjs';
const repo='noam0127/beagu-index',controller='11ab74d052a4c5b73212a98c400342c8e7d3a5a3',run=49039877332,job=150843468187,releaseJob='b97e2009-b1ab-4cf9-a0ee-8577b1e59fe1';
const old='b73cf32f0a9845dd62524a76e209c73d6e271578',candidate='7f16abf45bbfed06275f229aa79e28bc486fdc62',blob='d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3',artifact=16644617933;
const digest='sha256:d33d7b2ed2927351bfc56e3f64774ad1392a39c46e71c5c5dfac99e05fab9b0a';
const hashes={'release-info.json':'e4ef1df63937c4b51805afec4037aea062ec2beeef179c3352034fb88986af2d','index.html':'ccae9f7d83ee07a35fc9bad6d447dbd0a13b64faab623ab7f7eff7d445f9f44d','levels.html':'63b333cf909d0411917bdf58625891e2848a4046661ee7482913e82ca698b3f0','data/public-compare-school-directory-v1.json':'8f76174d7c519a5c7ac8420182eb481a2b5d320ee00fb1739573d02de2ba61d7'};
const need=(v,e)=>{if(!v)throw Error(e);};
const event=JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
need(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_EVENT_NAME==='pull_request'&&process.env.GITHUB_REPOSITORY===repo&&event.pull_request?.number===794&&event.pull_request?.head?.repo?.full_name===repo,'wrong_incident_context');
const token=process.env.GITHUB_TOKEN;need(typeof token==='string'&&token.length>0,'existing_read_token_unavailable');
const base='https://api.github.com/repos/'+repo,workflow='.github/workflows/beagu-release-controller.yml',controllerRun='https://github.com/'+repo+'/actions/runs/'+run;
const requestPaths=new Set(['/git/ref/heads/main','/pages','/pages/deployments/'+controller,'/deployments?sha='+controller+'&environment=github-pages&per_page=100','/actions/runs/'+run,'/actions/runs/'+run+'/jobs?per_page=100','/actions/runs/'+run+'/artifacts?per_page=100','/contents/scripts/release-manager/pages-publish-verified.cjs?ref='+controller,'/contents/'+workflow+'?ref='+controller,'/contents/data/public-compare-school-directory-v1.json?ref='+controller]);
for(const p of ['/actions/runs/49034510411','/actions/runs/49034510411/jobs?per_page=100','/actions/runs/49034510411/artifacts?per_page=100'])requestPaths.add(p);
const reqs=[];
async function fetcher(url,o){
 const u=new URL(url),h=new Headers(o?.headers);
 need(o?.method==='GET'&&o?.redirect==='error'&&u.protocol==='https:'&&!u.username&&!u.password&&!u.hash,'incident_read_only');
 const suffix=url.slice(base.length);
 const publicAllowed=u.origin==='https://baeguindex.com'&&Object.hasOwn(hashes,u.pathname.slice(1))&&!h.has('authorization')&&!h.has('cookie');
 const providerAllowed=url.startsWith(base+'/')&&(requestPaths.has(suffix)||/^\/deployments\/[1-9][0-9]*\/statuses\?per_page=100$/.test(suffix))&&h.get('authorization')==='Bearer '+token;
 need(publicAllowed||providerAllowed,'unexpected_read_destination');
 const r=await fetch(u,o);reqs.push({type:publicAllowed?'public':'provider',http:r.status});return r;
}
async function gh(p){
 const r=await fetcher(base+p,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Cache-Control':'no-cache','User-Agent':'beagu-v20015-incident-review'}});
 need(r.status===200&&!r.headers.get('link')&&r.body,'provider_read_incomplete');
 const reader=r.body.getReader(),chunks=[];let size=0;try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;need(size<=2_000_000,'provider_body_limit');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let i=0;for(const b of chunks){bytes.set(b,i);i+=b.length;}return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
const positive=n=>Number.isSafeInteger(n)&&n>0,unique=rows=>Array.isArray(rows)&&rows.every(x=>positive(x?.id))&&new Set(rows.map(x=>x.id)).size===rows.length;
function owned(v){try{const u=new URL(v);return !u.username&&!u.password&&!u.search&&!u.hash&&(u.href===controllerRun||u.href===controllerRun+'/job/'+job);}catch{return false;}}
async function provider(){
 const [main,access,pages,ds,wr]=await Promise.all([gh('/git/ref/heads/main'),gh('/pages'),gh('/pages/deployments/'+controller),gh('/deployments?sha='+controller+'&environment=github-pages&per_page=100'),gh('/actions/runs/'+run)]);
 need(main?.object?.type==='commit'&&main.object.sha===controller,'main_changed');
 need(access?.cname==='baeguindex.com'&&access.build_type==='workflow','pages_site_changed');
 need(wr?.id===run&&wr.head_sha===controller&&wr.head_branch==='main'&&wr.event==='workflow_dispatch'&&wr.path===workflow&&wr.run_attempt===1&&wr.status==='completed'&&wr.conclusion==='failure'&&wr.repository?.full_name===repo&&wr.head_repository?.full_name===repo,'failed_run_identity_changed');
 // Report bounded provider facts even if ambiguous; NEVER convert ambiguity to proof.
 need(typeof pages?.status==='string'&&unique(ds)&&ds.length<=10,'provider_listing_unverified');
 const allowedStates=new Set(['queued','pending','waiting','in_progress','failure','success','error','inactive','cancelled']);
 const runOf=v=>{try{const u=new URL(v),m=u.pathname.match(/^\/noam0127\/beagu-index\/actions\/runs\/([1-9][0-9]*)(?:\/job\/[1-9][0-9]*)?$/);return u.origin==='https://github.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&m?m[1]:null;}catch{return null;}};
 const generic=await Promise.all(ds.map(async d=>{
  need(d.sha===controller&&d.environment==='github-pages'&&d.task==='deploy','deployment_identity_changed');
  const st=await gh('/deployments/'+d.id+'/statuses?per_page=100');
  need(unique(st)&&st.length>0,'deployment_status_incomplete');
  return {id:d.id,statusIds:st.map(x=>x.id),states:st.map(x=>allowedStates.has(x.state)?x.state:'unknown'),runs:[...new Set(st.flatMap(x=>[runOf(x.log_url),runOf(x.target_url)]))],exactFailedRun:st[0].state==='failure'&&st.filter(x=>x.state==='failure').length===1&&st.every(x=>['queued','pending','waiting','in_progress','failure'].includes(x.state)&&owned(x.log_url)&&owned(x.target_url))};
 }));
 const status=pages.status===''?'blank':['succeed','failure','building','built','queued','in_progress'].includes(pages.status)?pages.status:'other';
 return {controller,run,pagesHttp:200,pagesStatus:status,genericCount:generic.length,generic,uniqueTerminalFailure:pages.status===''&&generic.length===1&&generic[0].exactFailedRun};

}
async function sourceAndRun(){
 const [p,w,d,j,a]=await Promise.all([gh('/contents/scripts/release-manager/pages-publish-verified.cjs?ref='+controller),gh('/contents/'+workflow+'?ref='+controller),gh('/contents/data/public-compare-school-directory-v1.json?ref='+controller),gh('/actions/runs/'+run+'/jobs?per_page=100'),gh('/actions/runs/'+run+'/artifacts?per_page=100')]);
 need(p?.sha==='e971ee79d858f55c44adc0040ef4180dca623c51'&&w?.sha==='6a7422567265d9971b96a2de50538473fd30bd5b'&&d?.sha===blob,'incident_source_mismatch');
 need(unique(j?.jobs)&&j.total_count===j.jobs.length&&j.jobs.length===1,'job_list_incomplete');
 const x=j.jobs[0];
 need(x.id===job&&x.name==='Publish only admin-requested, approved SHA'&&x.run_id===run&&x.head_sha===controller&&x.run_attempt===1&&x.status==='completed'&&x.conclusion==='failure'&&Array.isArray(x.steps),'incident_job_mismatch');
 for(const [name,conclusion] of [['Claim signed release job (GitHub Actions OIDC)','success'],['Build immutable production and optional preview snapshots','success'],['Run actions/upload-pages-artifact@v3','success'],['Publish tested release artifact with unique ID and verify public bytes','failure'],['Store successful release and history','skipped'],['Record deployment failure only before publish intent','success']])need(x.steps.filter(s=>s.name===name&&s.conclusion===conclusion).length===1&&x.steps.filter(s=>s.name===name).length===1,'incident_step_mismatch');
 need(unique(a?.artifacts)&&a.total_count===a.artifacts.length&&a.artifacts.length===1,'artifact_list_incomplete');
 const q=a.artifacts[0],r=q.workflow_run;
 need(q.id===artifact&&q.name==='github-pages'&&q.expired===false&&q.size_in_bytes===2753750&&q.digest===digest&&r?.id===run&&r.head_sha===controller&&r.head_branch==='main'&&r.repository_id===1354330944&&r.head_repository_id===1354330944,'artifact_identity_mismatch');
 return {publisherBlob:p.sha,workflowBlob:w.sha,mainDirectoryBlob:d.sha,run,job,artifact,digest};
}
async function readKnownNoop(){
 const [run,jobs,artifacts]=await Promise.all([gh('/actions/runs/49034510411'),gh('/actions/runs/49034510411/jobs?per_page=100'),gh('/actions/runs/49034510411/artifacts?per_page=100')]);
 return observeKnownNoop({run,jobs,artifacts});
}
const adapter=createReadAdapter({token,fetcher});
const results={releaseJob,old,candidate,blob,run,job,artifact,observedAt:new Date().toISOString()};
const observed=await Promise.allSettled([adapter.readPublicTwice(true,true),(async()=>{const first=await provider(),last=await provider();return {reads:[first,last],stable:JSON.stringify(first)===JSON.stringify(last)};})(),sourceAndRun(),readKnownNoop()]);
const safeReason=e=>e instanceof Error&&/^[a-z_]+$/.test(e.message)?e.message:'read_failed';
if(observed[0].status==='fulfilled'){
 const a=observed[0].value;results.publicReads=a;
 results.oldPublicConfirmed=a.length===2&&a.every(x=>x.http===200&&x.schema===1&&x.environment==='production'&&x.commit===old&&x.version==='v2.00.14'&&x.blob===blob&&Object.keys(hashes).every(k=>x.hashes[k]===a[0].hashes[k])&&x.hashes['release-info.json']!==hashes['release-info.json']&&x.hashes['index.html']!==hashes['index.html']);
}else results.publicError=safeReason(observed[0].reason);
if(observed[1].status==='fulfilled'){
 results.provider=observed[1].value;
 results.uniqueTerminalFailure=results.provider.stable&&results.provider.reads.every(p=>p.uniqueTerminalFailure);
}else results.providerError=safeReason(observed[1].reason);
if(observed[2].status==='fulfilled')results.sourceAndRun=observed[2].value;else results.sourceError=safeReason(observed[2].reason);
if(observed[3].status==='fulfilled')results.knownNoop=observed[3].value;else results.knownNoopError=safeReason(observed[3].reason);
// This extra evidence does NOT change the strict unique-terminal-failure decision.
results.outcome=results.oldPublicConfirmed&&results.uniqueTerminalFailure&&results.sourceAndRun?'old_public_bytes_and_failed_run_observed':'incomplete_evidence_hold';

results.requests=reqs;
console.log('V20015_INCIDENT_READ_ONLY '+JSON.stringify(results));
// Only observations. A separate fresh DB/approval/reconciliation is required.
