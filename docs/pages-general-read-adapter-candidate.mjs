// REVIEW ONLY. Server-side read adapter for the normal release stage contracts.
// No DB mutation, POST, dispatch, secret logging, or authorization decision here.
// Caller supplies only an already-verified signed identity and server credential.
import {createHash,randomUUID} from 'node:crypto';
import {Buffer} from 'node:buffer';
const repo='noam0127/beagu-index',origin='https://api.github.com',base='/repos/'+repo;
const publicOrigin='https://baeguindex.com',workflow='.github/workflows/beagu-release-controller.yml';
const manifestPath='scripts/release-manager/normal-release-manifest.json';
const blobPath='data/public-compare-school-directory-v1.json';
const paths=['release-info.json','index.html','levels.html',blobPath];
const sha=/^[a-f0-9]{40}$/,run=/^[1-9][0-9]{0,15}$/;
const positive=n=>Number.isSafeInteger(n)&&n>0;
function need(v,code){if(!v)throw Error(code);}
function unique(rows){return Array.isArray(rows)&&rows.every(x=>positive(x?.id))&&new Set(rows.map(x=>x.id)).size===rows.length;}
function complete(r){return r.http===200&&!r.link;}
function parse(raw){try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{throw Error('invalid_json');}}
async function bytes(response,limit){
 const size=response.headers.get('content-length');
 if(size!==null)need(/^\d+$/.test(size)&&Number(size)<=limit,'response_too_large');
 need(response.body,'empty_response');
 const reader=response.body.getReader(),chunks=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;need(total<=limit,'response_too_large');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const out=new Uint8Array(total);let offset=0;for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.byteLength;}return out;
}
function identity(s){
 const id=String(s?.run_id||''),head=s?.sha;
 need(s?.repository===repo&&s.ref==='refs/heads/main'&&s.workflow_ref===repo+'/'+workflow+'@refs/heads/main'&&s.event_name==='workflow_dispatch'&&String(s.run_attempt)==='1'&&run.test(id)&&sha.test(head||''),'invalid_signed_identity');
 return {id,head};
}
export function createReadAdapter({fetcher=globalThis.fetch,token,nonce=randomUUID}={}){
 need(typeof token==='string'&&token.trim()===token&&token.length>0&&!/[\r\n]/.test(token),'server_credential_required');
 async function gh(path,limit=2_000_000){
  const url=origin+base+path;
  const r=await fetcher(url,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'beagu-normal-read-v1'}});
  need(r.status===200,'github_read_failed');return {http:r.status,link:r.headers.get('link'),body:parse(await bytes(r,limit))};
 }
 async function publicFile(path){
  need(paths.includes(path),'unexpected_public_path');const u=new URL('/'+path,publicOrigin);
  u.searchParams.set('release_check',String(nonce()));
  const r=await fetcher(u.href,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),headers:{'Cache-Control':'no-cache',Accept:'*/*'}});
  need(r.status===200,'public_read_failed');
  return bytes(r,path===blobPath?16_000_000:4_000_000);
 }
 async function readPublic(withHashes=false,withBlob=false){
  const meta=await publicFile(paths[0]),m=parse(meta);
  need(m?.schema===1&&m.environment==='production'&&sha.test(m.commit||'')&&typeof m.version==='string','public_metadata_invalid');
  const observation={http:200,schema:m.schema,environment:m.environment,commit:m.commit,version:m.version};
  if(withBlob&&!withHashes){const b=await publicFile(blobPath);observation.blob=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');}
  if(withHashes){
   const rest=await Promise.all(paths.slice(1).map(publicFile));
   if(withBlob){const b=rest[2];observation.blob=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');}
   observation.hashes=Object.fromEntries([meta,...rest].map((b,i)=>[paths[i],createHash('sha256').update(b).digest('hex')]));
  }return observation;
 }
 async function provider(signed){
  const {id,head}=identity(signed);
  const [main,commit,manifest,blob,wr,access,pages,deploys]=await Promise.all([
   gh('/git/ref/heads/main'),gh('/git/commits/'+head),
   gh('/contents/'+manifestPath+'?ref='+head),gh('/contents/'+blobPath+'?ref='+head,25_000_000),
   gh('/actions/runs/'+id),gh('/pages'),gh('/pages/deployments/'+head),
   gh('/deployments?sha='+head+'&environment=github-pages&per_page=100')
  ]);
  need(main.body?.object?.type==='commit'&&main.body.object.sha===head&&commit.body?.sha===head,'real_main_mismatch');
  need(manifest.body?.type==='file'&&manifest.body.path===manifestPath&&manifest.body.encoding==='base64'&&sha.test(manifest.body.sha||'')&&typeof manifest.body.content==='string','manifest_read_invalid');
  const encoded=manifest.body.content.replace(/\s/g,'');need(/^[A-Za-z0-9+/]+={0,2}$/.test(encoded),'manifest_encoding_invalid');
  const decoded=Buffer.from(encoded,'base64');need(decoded.length<=8192&&createHash('sha1').update('blob '+decoded.length+'\0').update(decoded).digest('hex')===manifest.body.sha,'manifest_blob_mismatch');
  const m=parse(decoded);
  need(m?.schema===1&&[m.base,m.candidate,m.blob].every(x=>sha.test(x||''))&&m.base!==m.candidate&&typeof m.version==='string','manifest_invalid');
  need(blob.body?.type==='file'&&blob.body.path===blobPath&&blob.body.sha===m.blob,'public_blob_mismatch');
  need(String(wr.body?.id)===id&&wr.body.head_sha===head&&wr.body.head_branch==='main'&&wr.body.event==='workflow_dispatch'&&wr.body.path===workflow&&wr.body.repository?.full_name===repo&&wr.body.head_repository?.full_name===repo&&wr.body.run_attempt===1&&wr.body.status==='in_progress','provider_run_mismatch');
  need(access.body?.cname==='baeguindex.com'&&access.body?.build_type==='workflow','pages_site_mismatch');
  need(typeof pages.body?.status==='string'&&complete(deploys)&&unique(deploys.body)&&deploys.body.length<=1,'deployment_listing_unverified');
  const generic=await Promise.all(deploys.body.map(async d=>{
   need(d.sha===head&&d.environment==='github-pages'&&d.task==='deploy','foreign_deployment');
   const st=await gh('/deployments/'+d.id+'/statuses?per_page=100');
   need(complete(st)&&unique(st.body)&&st.body.length>0,'status_listing_unverified');
   return {id:d.id,sha:d.sha,environment:d.environment,task:d.task,statusHttp:st.http,statusComplete:true,statuses:st.body.map(x=>({state:x.state,log_url:x.log_url,target_url:x.target_url}))};
  }));
  return {manifest:m,provider:{mainSha:head,commitSha:head,manifestCommit:head,blob:m.blob,run:wr.body,pagesAccess:access.http,pagesStatusHttp:pages.http,pagesStatus:pages.body.status,genericHttp:deploys.http,genericComplete:true,generic}};
 }
 async function publisher(signed){
  const {id,head}=identity(signed),r=await gh('/actions/runs/'+id+'/attempts/1/jobs?per_page=100');
  const rows=r.body?.jobs;need(complete(r)&&unique(rows)&&r.body.total_count===rows.length,'jobs_listing_unverified');
  const matches=rows.filter(j=>j.name==='Publish only admin-requested, approved SHA');
  need(matches.length===1,'publisher_job_ambiguous');const j=matches[0];
  need(String(j.run_id)===id&&j.head_sha===head&&j.run_attempt===1&&j.status==='completed'&&j.conclusion==='success','publisher_not_success');
  need(Array.isArray(j.steps)&&j.steps.filter(s=>s.name==='Publish tested release artifact with unique ID and verify public bytes'&&s.status==='completed'&&s.conclusion==='success').length===1,'publisher_step_not_success');
  return {name:j.name,status:j.status,conclusion:j.conclusion,run_id:j.run_id,head_sha:j.head_sha,run_attempt:j.run_attempt};
 }
 async function failedPublisher(signed){
  const {id,head}=identity(signed),r=await gh('/actions/runs/'+id+'/attempts/1/jobs?per_page=100');
  const rows=r.body?.jobs;need(complete(r)&&unique(rows)&&r.body.total_count===rows.length,'jobs_listing_unverified');
  const matches=rows.filter(j=>j.name==='Publish only admin-requested, approved SHA');
  need(matches.length===1,'publisher_job_ambiguous');const j=matches[0];
  need(String(j.run_id)===id&&j.head_sha===head&&j.run_attempt===1&&j.status==='completed'&&j.conclusion==='failure','publisher_failure_unverified');
  const steps=j.steps;
  need(Array.isArray(steps)&&steps.filter(s=>s.name==='Publish tested release artifact with unique ID and verify public bytes').length<=1&&!steps.some(s=>s.name==='Publish tested release artifact with unique ID and verify public bytes'&&s.conclusion==='success'),'publisher_step_uncertain');
  return true;
 }
 async function artifact(signed){
  const {id,head}=identity(signed),r=await gh('/actions/runs/'+id+'/artifacts?per_page=100');
  const rows=r.body?.artifacts;
  need(complete(r)&&unique(rows)&&r.body.total_count===rows.length,'artifact_listing_unverified');
  const all=rows.filter(a=>a.name==='github-pages');need(all.length===1,'artifact_not_unique');
  const a=all[0],w=a.workflow_run;
  need(a.expired===false&&positive(a.size_in_bytes)&&a.size_in_bytes<=64*1024*1024&&/^sha256:[a-f0-9]{64}$/.test(a.digest||'')&&String(w?.id)===id&&w.head_sha===head&&w.head_branch==='main'&&w.repository_id===1354330944&&w.head_repository_id===1354330944,'artifact_identity_unverified');
  return {id:a.id,digest:a.digest};
 }
 return {provider,publisher,failedPublisher,artifact,readPublicTwice:async(withHashes=false,withBlob=false)=>[await readPublic(withHashes,withBlob),await readPublic(withHashes,withBlob)]};
}
