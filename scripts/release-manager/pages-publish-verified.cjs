'use strict';
// Sole signed Pages controller. Keep the immutable approved source SHA separate
// from the real controller commit Pages deployment identity. No alternate publisher.
// Candidate: refuse reused or indeterminate commit identities before any POST.
const REPO='noam0127/beagu-index',ORIGIN='https://baeguindex.com',API='https://api.github.com/repos/'+REPO;
const SHA=/^[a-f0-9]{40}$/,UUID=/^[a-f0-9-]{36}$/;
const FILES=['release-info.json','index.html','levels.html','data/public-compare-school-directory-v1.json'];
const TERMINAL=new Set(['deployment_failed','deployment_perms_error','deployment_content_failed','deployment_cancelled','deployment_lost']);
function insist(value,message){if(!value)throw Error(message);}
function context(env,plan,meta){
 insist(env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY===REPO&&env.GITHUB_REF==='refs/heads/main','trusted main workflow only');
 insist(env.GITHUB_WORKFLOW_REF===REPO+'/.github/workflows/beagu-release-controller.yml@refs/heads/main','trusted controller only');
 insist(/^[1-9]\d*$/.test(env.GITHUB_RUN_ID||'')&&/^[1-9]\d*$/.test(env.GITHUB_RUN_ATTEMPT||''),'missing run identity');
 insist(SHA.test(env.GITHUB_SHA||''),'missing real controller commit');
 insist(plan?.has_job===true&&plan.target==='production'&&plan.staging_sha===null&&UUID.test(plan.job_id||'')&&SHA.test(plan.production_sha||''),'missing signed production claim');
 insist(['bootstrap','prod_apply','prod_rollback','data_refresh','prod_repair'].includes(plan.action),'invalid job action');
 insist(meta?.schema===1&&meta.environment==='production'&&meta.commit===plan.production_sha&&/^v\d+\.\d+\.\d+(?:\.\d+)?$/.test(meta.version||''),'archive identity mismatch');
 if(/^v\d+\.\d+\.\d+(?:\.\d+)?$/.test(plan.version||''))insist(meta.version===plan.version,'archive version mismatch');
 if(plan.action==='prod_repair')insist(plan.production_sha==='b73cf32f0a9845dd62524a76e209c73d6e271578'&&meta.version==='v2.00.14','repair archive scope mismatch');
 let resume=false;
 if(plan.resume_lease){
  const l=plan.resume_lease;
  insist(plan.action==='prod_repair'&&plan.job_id==='01683dfc-d806-4cbf-b994-0df3cd1a2dd0'&&l.id===plan.job_id&&l.run_id===env.GITHUB_RUN_ID&&l.controller_sha===env.GITHUB_SHA&&l.attempt===1&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_EVENT_NAME==='push','invalid signed incident resume lease');
  resume=true;
 }
 const normal=plan.normal_lease;
 if(normal){
  const refresh=plan.action==='data_refresh';
  const keys=(plan.action==='prod_apply'?'':'action,')+'attempt,base,blob,candidate,controller,job_id,run_id';
  insist(!resume&&['prod_apply','prod_rollback','data_refresh'].includes(plan.action)&&
   (normal.action??'prod_apply')===plan.action&&env.GITHUB_EVENT_NAME===(refresh?'schedule':'workflow_dispatch')&&
   env.GITHUB_RUN_ATTEMPT==='1'&&Object.keys(normal).sort().join(',')===keys&&normal.job_id===plan.job_id&&normal.candidate===plan.production_sha&&normal.controller===env.GITHUB_SHA&&normal.run_id===env.GITHUB_RUN_ID&&normal.attempt===1&&SHA.test(normal.base||'')&&(normal.base===normal.candidate)===refresh&&![normal.base,normal.candidate].includes(normal.controller)&&SHA.test(normal.blob||'')&&plan.version===meta.version,'invalid normal signed lease');
 }
 return {run:env.GITHUB_RUN_ID,attempt:env.GITHUB_RUN_ATTEMPT,controllerSha:env.GITHUB_SHA,job:plan.job_id,sha:plan.production_sha,version:meta.version,resume,...(normal?{normal}: {})};
}
function artifactOf(data){
 insist(Array.isArray(data?.artifacts)&&data.total_count===data.artifacts.length,'incomplete artifact listing');
 const entries=data.artifacts.filter(a=>a.name==='github-pages'&&a.expired===false);
 insist(entries.length===1,'expected exactly one current Pages artifact');
 const a=entries[0];insist(Number.isSafeInteger(a.id)&&a.id>0&&Number.isSafeInteger(a.size_in_bytes)&&a.size_in_bytes>0&&a.size_in_bytes<=1073741824,'invalid Pages artifact');
 return a.id;
}
// REVIEW ONLY normal mode; legacy behavior remains unchanged until approved cutover.
function normalArtifactOf(data,ctx){
 const id=artifactOf(data),rows=data.artifacts;
 insist(rows.length<=100&&rows.every(a=>Number.isSafeInteger(a?.id)&&a.id>0)&&new Set(rows.map(a=>a.id)).size===rows.length&&rows.filter(a=>a.name==='github-pages').length===1,'normal artifact listing ambiguous');
 const a=rows.find(a=>a.id===id),w=a.workflow_run;
 insist(a.size_in_bytes<=16*1024*1024&&/^sha256:[a-f0-9]{64}$/.test(a.digest||'')&&String(w?.id)===ctx.run&&w.head_sha===ctx.controllerSha&&w.head_branch==='main'&&w.repository_id===1354330944&&w.head_repository_id===1354330944,'normal artifact identity mismatch');
 return {id,digest:a.digest};
}
function normalPermit(p,ctx,a){
 const l=p?.lease,n=ctx.normal;
 insist(n&&l&&Object.keys(l).length===Object.keys(n).length&&Object.keys(n).every(k=>l[k]===n[k])&&p.kind==='publish_once_no_ack'&&p.version===ctx.version&&p.artifact_id===a.id&&p.artifact_digest===a.digest,'normal publisher permit mismatch');
}
async function requireNormalUnused(id,api){
 const commit=await api('GET','/git/commits/'+id);
 insist(commit?.sha===id,'normal controller commit not proven');
 const site=await api('GET','/pages');
 insist(site?.cname==='baeguindex.com'&&site.build_type==='workflow','normal pages access not proven');
 const first=await api('GET','/pages/deployments/'+id),second=await api('GET','/pages/deployments/'+id);
 insist(first?.status===''&&second?.status==='','normal deployment no longer unused');
}
function buildId(ctx){
 insist(SHA.test(ctx.controllerSha||''),'invalid real controller commit');
 return ctx.controllerSha;
}
async function requireUnusedCommit(id,api,resume=false){
 const commit=await api('GET','/git/commits/'+id);
 insist(commit?.sha===id,'controller commit not proven');
 // A blank status is not sufficient by itself. Only the one-time incident
 // lease, signed current push, and independent Edge evidence may permit it.
 // General releases still fail closed until a durable per-job identity exists.
 let observed;
 try {observed=await api('GET','/pages/deployments/'+id);}
 catch(e){if(e?.httpStatus===404)return;throw e;}
 if(resume&&observed?.status===''){
  await api('GET','/pages');
  const second=await api('GET','/pages/deployments/'+id);
  insist(second?.status==='','incident deployment state changed');
  return;
 }
 throw Error('PAGES_ID_NOT_PROVEN_UNUSED: reconciliation required');
}
async function verifyPublic(ctx,expected,{readPublic,hash,now,sleep,log},budget=660000){
 const deadline=now()+budget;let streak=0;
 while(now()<deadline){
  let ok=false;
  try{
   const salt=ctx.run+'-'+ctx.attempt+'-'+now();
   const meta=await readPublic(FILES[0],salt),parsed=JSON.parse(meta);
   if(parsed.commit===ctx.sha&&parsed.version===ctx.version&&parsed.environment==='production'&&hash(meta)===expected[FILES[0]]){
    const results=await Promise.all(FILES.slice(1).map(async path=>hash(await readPublic(path,salt))===expected[path]));
    ok=results.every(Boolean);
   }
  }catch{/* Network failure, partial propagation and malformed bodies are not proof. */}
  streak=ok?streak+1:0;
  if(streak===2){log('PASS public metadata and three exact artifact files');return;}
  if(now()<deadline)await sleep(ok?3000:10000);
 }
 throw Error('PUBLICATION_UNCONFIRMED: live bytes do not match the approved archive; keep the signed job running for reconciliation');
}
async function publish(ctx,expected,io){
 const {api,oidc,hash,now,sleep,log,recordIntent}=io;
 const endpoint='/actions/runs/'+ctx.run+'/artifacts?per_page=100';
 const listing=await api('GET',endpoint);
 const bound=ctx.normal?normalArtifactOf(listing,ctx):null;
 const artifact=bound?bound.id:artifactOf(listing);
 const id=buildId(ctx);
 // Persist before POST. Never blindly repeat an ambiguous creation or mark a
 // possibly published job as failed.
 recordIntent({job:ctx.job,sha:ctx.sha,run:ctx.run,attempt:ctx.attempt,artifact,id});
 if(ctx.normal){
  insist(typeof io.authorizeNormal==='function','normal permit callback missing');
  // Once intent is persisted, consume the server's durable permit at most once.
  // No alternate POST, no legacy fallback, no automatic retry on lost response.
  const p=await io.authorizeNormal();
  normalPermit(p,ctx,bound);
  const again=normalArtifactOf(await api('GET',endpoint),ctx);
  normalPermit(p,ctx,again);
  await requireNormalUnused(id,api);
 }else await requireUnusedCommit(id,api,ctx.resume===true);
 const token=await oidc();
 insist(typeof token==='string'&&token.length>20,'missing Pages OIDC token');
 const deployed=await api('POST','/pages/deployments',{artifact_id:artifact,pages_build_version:id,oidc_token:token});
 insist(String(deployed?.id||'')===id,'unexpected Pages deployment identity; reconciliation required');
 log('Created unique Pages deployment '+id+' for '+ctx.sha.slice(0,8));
 const until=now()+600000;let ready=false;
 while(now()<until){
  let status;
  try{status=(await api('GET','/pages/deployments/'+id))?.status;}catch{/* Retry status reads only. */}
  if(status==='succeed'){ready=true;break;}
  if(TERMINAL.has(status))throw Error('Pages terminal status: '+status+'; reconciliation required');
  await sleep(5000);
 }
 insist(ready,'Pages status timeout; reconciliation required');
 await verifyPublic(ctx,expected,io);
 return {id,page_url:ORIGIN+'/'};
}
async function main(){
 const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
 const root=path.resolve(__dirname,'../..'),env=process.env;
 const plan=JSON.parse(fs.readFileSync(path.join(root,'.release-job.json'),'utf8')),site=path.join(root,'_release_site');
 const meta=JSON.parse(fs.readFileSync(path.join(site,FILES[0]),'utf8')),ctx=context(env,plan,meta);
 const normalMode=process.argv[2]==='--normal';
 insist(process.argv.length===(normalMode?3:2)&&normalMode===Boolean(ctx.normal),'normal publisher mode/lease mismatch');
 const authorizeNormal=normalMode?async()=>{
  // Same trusted runner; the Python helper uses existing signed Edge OIDC.
  const cp=require('node:child_process').spawnSync('python3',[path.join(root,'docs/pages-general-staged-worker-candidate.py'),'permit'],{cwd:root,encoding:'utf8',timeout:60000,maxBuffer:32768,stdio:['ignore','pipe','pipe']});
  insist(cp.status===0&&!cp.error,'normal signed permit unavailable; reconcile');
  try{return JSON.parse(cp.stdout);}catch{throw Error('normal signed permit malformed');}
 }:undefined;
 insist(env.GITHUB_TOKEN&&env.ACTIONS_ID_TOKEN_REQUEST_URL&&env.ACTIONS_ID_TOKEN_REQUEST_TOKEN&&env.GITHUB_OUTPUT,'missing trusted runner credentials');
 const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
 const expected=Object.fromEntries(FILES.map(p=>[p,hash(fs.readFileSync(path.join(site,p)))]));
 const request=async(url,options={})=>{
  const r=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok){const e=Error('HTTP '+r.status);e.httpStatus=r.status;throw e;}
  return r;
 };
 const api=async(method,endpoint,body)=>{
  const r=await request(API+endpoint,{method,headers:{Authorization:'Bearer '+env.GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  return r.json();
 };
 const oidc=async()=>{
  const url=new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
  insist(url.protocol==='https:','OIDC endpoint must use TLS');
  const r=await request(url,{headers:{Authorization:'Bearer '+env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}});
  return (await r.json()).value;
 };
 const readPublic=async(p,salt)=>{
  insist(FILES.includes(p),'unexpected public path');
  const url=new URL(p,ORIGIN+'/');url.searchParams.set('release_check',salt);
  // Never send GitHub or OIDC credentials to the public site.
  const r=await request(url,{cache:'no-store',headers:{'Cache-Control':'no-cache',Pragma:'no-cache','Accept-Encoding':'identity'}});
  const limit=ctx.normal&&p===FILES[3]?16000000:4000000;
  const length=r.headers.get('content-length');
  if(length!==null)insist(/^\d+$/.test(length)&&Number(length)<=limit,'public verification body too large');
  const reader=r.body.getReader(),chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;insist(size<=limit,'public verification body too large');chunks.push(Buffer.from(value));}}
  finally{await reader.cancel().catch(()=>{});}
  return Buffer.concat(chunks,size);
 };
 const result=await publish(ctx,expected,{api,oidc,hash,readPublic,now:Date.now,sleep:ms=>new Promise(r=>setTimeout(r,ms)),log:console.log,authorizeNormal,
  recordIntent:x=>fs.writeFileSync(path.join(root,'.pages-publish-intent.json'),JSON.stringify(x)+'\n',{flag:'wx',mode:0o600})});
 fs.appendFileSync(env.GITHUB_OUTPUT,'page_url='+result.page_url+'\n');
}
module.exports={context,artifactOf,normalArtifactOf,normalPermit,requireNormalUnused,buildId,requireUnusedCommit,verifyPublic,publish,FILES};
if(require.main===module)main().catch(e=>{console.error('Verified Pages publication stopped:',e instanceof Error?e.message:'unknown');process.exitCode=1;});
