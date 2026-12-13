// REVIEW ONLY: read actual provider evidence for the existing data-only preflight.
// The policy pins are server-installation inputs, never request fields. No writes.
import {Buffer} from 'node:buffer';
import {createHash,randomUUID} from 'node:crypto';
import preflight from './pages-data-refresh-preflight-candidate.cjs';
const {decideDataRefresh,pushMatches}=preflight;
const repo='noam0127/beagu-index',api='https://api.github.com/repos/'+repo;
const path='.github/workflows/refresh-public-compare-directory.yml',controller='.github/workflows/beagu-release-controller.yml';
const data='data/public-compare-school-directory-v1.json',sha=/^[a-f0-9]{40}$/;
// Match the bounded artifact verifier; actual v2.00.14 changelog is 48,113 bytes.
const MAX_RELEASE_INFO=256*1024;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const need=(v,e)=>{if(!v)throw Error(e);};
const unique=rows=>Array.isArray(rows)&&rows.every(x=>positive(x?.id))&&new Set(rows.map(x=>x.id)).size===rows.length;
const gitBlob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
export const generatorPaths=Object.freeze([path,'scripts/build-public-compare-directory.cjs','tests/public-compare-directory-static.cjs','js/supabase-config.js','js/statistics-directory-v2.js','supabase/functions/beagu-level-api/index.ts','supabase/migrations/20261120_lv1_sort_cache_v1.sql','supabase/migrations/20261120_lv1_school_sort_approved_cache.sql']);
async function bounded(r,limit){
 const h=r.headers.get('content-length');need(h===null||(/^\d+$/.test(h)&&Number(h)<=limit),'read_too_large');
 need(r.body,'empty_body');const reader=r.body.getReader();const chunks=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;need(n<=limit,'read_too_large');chunks.push(Buffer.from(value));}}
 finally{await reader.cancel().catch(()=>{});}return Buffer.concat(chunks,n);
}
function decode(b){return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));}
/** @param {{token:string, sourcePins:Record<string,string>, logHosts:string[], installBridgePin?:string, fetcher?:typeof fetch, nonce?:()=>string}} options */
export function createDataRefreshReadAdapter({token,sourcePins,logHosts,installBridgePin,fetcher=globalThis.fetch,nonce=randomUUID}={}){
 need(typeof token==='string'&&token.length>0&&token.trim()===token&&!/[\r\n]/.test(token),'server_credential_required');
 need(sourcePins&&Object.keys(sourcePins).length===generatorPaths.length&&generatorPaths.every(p=>sha.test(sourcePins[p]||'')),'trusted_source_pins_required');
 need(Array.isArray(logHosts)&&logHosts.length>0&&logHosts.every(h=>typeof h==='string'&&/^[a-z0-9]+(?:[.-][a-z0-9]+)+$/.test(h)),'trusted_log_hosts_required');
 need(installBridgePin===undefined||sha.test(installBridgePin||''),'invalid_install_bridge_pin');
 const pins=Object.freeze({...sourcePins}),hosts=new Set(logHosts);
 const opts=()=>({method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
 const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'beagu-data-refresh-read-v1'};
 async function gh(p,limit=2_000_000){
  const r=await fetcher(api+p,{...opts(),headers});need(r.status===200,'github_read_failed');
  return {body:decode(await bounded(r,limit)),link:r.headers.get('link'),http:r.status};
 }
 async function log(id){
  need(positive(id),'invalid_job_id');
  const r=await fetcher(api+'/actions/jobs/'+id+'/logs',{...opts(),redirect:'manual',headers});
  need(r.status===302&&r.headers.get('location'),'log_redirect_required');
  let u;try{u=new URL(r.headers.get('location'));}catch{throw Error('untrusted_log_host');}
  need(u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&hosts.has(u.hostname),'untrusted_log_host');
  // No bearer or signed redirect URL in logs or errors. No second redirect.
  const content=await fetcher(u.href,{...opts(),headers:{Accept:'text/plain'}});
  need(content.status===200,'generator_log_read_failed');
  return new TextDecoder('utf-8',{fatal:true}).decode(await bounded(content,2_000_000));
 }
 async function readPublic(){
  async function get(p,max){
   const u=new URL('/'+p,'https://baeguindex.com');u.searchParams.set('release_check',String(nonce()));
   const r=await fetcher(u.href,{...opts(),headers:{'Cache-Control':'no-cache'}});
   need(r.status===200,'public_read_failed');return bounded(r,max);
  }
  const m=decode(await get('release-info.json',MAX_RELEASE_INFO)),blob=gitBlob(await get(data,16_000_000));
  return {http:200,schema:m.schema,environment:m.environment,version:m.version,commit:m.commit,blob};
 }
 async function gather({signed,state,activeJobs,lastPublication}){
  // These four objects are internal verified OIDC and DB reads, not external payloads.
  const head=signed?.sha,previous=lastPublication?.controller,run=String(signed?.run_id||'');
  need(signed?.repository===repo&&signed.ref==='refs/heads/main'&&signed.workflow_ref===repo+'/'+controller+'@refs/heads/main'&&signed.event_name==='schedule'&&String(signed.run_attempt)==='1'&&!signed.environment&&/^[1-9][0-9]{0,15}$/.test(run)&&sha.test(head||'')&&sha.test(previous||''),'refresh_signed_schedule_required');
  const [c,base,main,wr,access,pages,deploys,list]=await Promise.all([
   gh('/commits/'+head),gh('/git/commits/'+previous),gh('/git/ref/heads/main'),gh('/actions/runs/'+run),
   gh('/pages'),gh('/pages/deployments/'+head),gh('/deployments?sha='+head+'&environment=github-pages&per_page=100'),
   gh('/actions/workflows/refresh-public-compare-directory.yml/runs?event=schedule&head_sha='+previous+'&per_page=100')
  ]);
  need(!c.link&&c.body?.sha===head&&Array.isArray(c.body.files),'refresh_commit_incomplete');
  let dataCommit=c,bridge;
  const direct=c.body.files.length===1&&c.body.files[0].filename===data;
  if(!direct){
   need(installBridgePin===head&&c.body.parents?.length===1&&sha.test(c.body.parents[0].sha||'')&&c.body.files.length>0&&c.body.files.every(f=>f.filename!==data&&f.previous_filename!==data),'refresh_install_bridge_unapproved');
   dataCommit=await gh('/commits/'+c.body.parents[0].sha);
   need(!dataCommit.link&&dataCommit.body?.sha===c.body.parents[0].sha&&dataCommit.body?.files?.length===1&&dataCommit.body.files[0].filename===data,'refresh_bridge_data_commit_incomplete');
   const b=await gh('/contents/'+data+'?ref='+head,25_000_000);
   need(b.body?.type==='file'&&b.body.path===data&&b.body.sha===dataCommit.body.files[0].sha,'refresh_bridge_blob_changed');
   bridge={approvedExact:true,complete:true,pin:installBridgePin,commit:c.body,blob:b.body.sha};
  }
  const dataHead=dataCommit.body.sha;
  need(base.body?.sha===previous&&sha.test(base.body?.tree?.sha||''),'generator_tree_unverified');
  const t=await gh('/git/trees/'+base.body.tree.sha+'?recursive=1',12_000_000);
  need(t.body?.sha===base.body.tree.sha&&t.body.truncated===false&&Array.isArray(t.body.tree)&&generatorPaths.every(p=>{const rows=t.body.tree.filter(x=>x.path===p);return rows.length===1&&rows[0].type==='blob'&&rows[0].mode==='100644'&&rows[0].sha===pins[p];}),'generator_source_untrusted');
  need(main.body?.object?.type==='commit'&&main.body.object.sha===head,'real_main_mismatch');
  need(access.body?.cname==='baeguindex.com'&&access.body?.build_type==='workflow'&&typeof pages.body?.status==='string'&&!deploys.link&&unique(deploys.body)&&deploys.body.length===0,'refresh_deployment_not_fresh');
  const rows=list.body?.workflow_runs;
  need(!list.link&&unique(rows)&&list.body.total_count===rows.length&&rows.length<=8,'generator_run_listing_incomplete');
  const matches=[];
  for(const g of rows){
   if(g.status!=='completed'||g.conclusion!=='success')continue;
   need(g.path===path&&g.head_sha===previous&&g.head_branch==='main'&&g.event==='schedule'&&g.run_attempt===1&&g.repository?.full_name===repo&&g.head_repository?.full_name===repo,'generator_run_unverified');
   const jobs=await gh('/actions/runs/'+g.id+'/attempts/1/jobs?per_page=100'),js=jobs.body?.jobs;
   need(!jobs.link&&unique(js)&&jobs.body.total_count===js.length&&js.length===1&&js[0].name==='update-public-directory','generator_job_listing_incomplete');
   const j=js[0],raw=await log(j.id);
   // A completed unchanged generator may coexist. It is not a publication.
   if(/(?:^|\n)[0-9TZ:.+-]+Z\s+Directory unchanged\s*(?:\r?\n|$)/.test(raw)&&!raw.includes('HEAD -> main'))continue;
   pushMatches(raw,previous,dataHead);
   matches.push({trustedWorkflowSource:true,run:g,job:j,log:raw});
  }
  need(matches.length===1,'generator_push_not_unique');
  const oldPublic=[await readPublic(),await readPublic()];
  const evidence={signed,state,activeJobs,lastPublication,commit:dataCommit.body,commitComplete:true,bridge,generator:matches[0],oldPublic,
   provider:{mainSha:main.body.object.sha,commitSha:c.body.sha,blob:dataCommit.body.files[0].sha,run:wr.body,pagesAccess:access.http,pagesStatusHttp:pages.http,pagesStatus:pages.body.status,genericHttp:deploys.http,genericComplete:true,generic:[]}};
  // Only the reduced decision leaves this adapter, not raw logs/URLs/credentials.
  return decideDataRefresh(evidence);
 }
 // The signed controller installation may test only this fixed, completed CI log.
 return Object.freeze({gather,checkDownload:async()=> (await log(151167498848)).length>0});
}
