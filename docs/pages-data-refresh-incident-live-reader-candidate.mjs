// REVIEW ONLY: read-only supplemental live evidence for the pinned 2026-12-13 incident.
// Never invoke as a recovery endpoint. No DB writes, deploy, retry, credential expansion.
// Existing trusted server credential only, never accept evidence from browser or worker outputs.
import {createReadAdapter} from './pages-general-read-adapter-candidate.mjs';
import incident from './pages-data-refresh-incident-review-candidate.cjs';
const {P}=incident;
const api='https://api.github.com/repos/'+P.repo;
const need=(ok,e)=>{if(!ok)throw Error(e);};
const positive=n=>Number.isSafeInteger(n)&&n>0;
const unique=rows=>Array.isArray(rows)&&rows.every(x=>positive(x?.id))&&new Set(rows.map(x=>x.id)).size===rows.length;
const runUrl='https://github.com/'+P.repo+'/actions/runs/'+P.run;
function ownedUrl(v){
 try{const u=new URL(v);return u.origin==='https://github.com'&&!u.username&&!u.password&&(u.pathname===new URL(runUrl).pathname||u.pathname===new URL(runUrl).pathname+'/job/'+P.runnerJob)&&!u.search&&!u.hash;}catch{return false;}
}
async function boundedJSON(r){
 const limit=2_000_000,h=r.headers.get('content-length');
 need(h===null||(/^\d+$/.test(h)&&Number(h)<=limit),'incident_read_too_large');
 need(r.body,'incident_empty_body');
 const reader=r.body.getReader(),chunks=[];let n=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;need(n<=limit,'incident_read_too_large');chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(n);let i=0;for(const c of chunks){bytes.set(c,i);i+=c.length;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
const RESTORED_MAIN='11ab74d052a4c5b73212a98c400342c8e7d3a5a3'; // exact approved #803 merge, diagnostic only
export function createIncidentLiveReader({token,fetcher=globalThis.fetch,nonce,expectedMain=P.controller}={}){
 need(expectedMain===P.controller||expectedMain===RESTORED_MAIN,'incident_main_not_pinned');
 need(typeof token==='string'&&token.length>0&&token.trim()===token&&!/[\r\n]/.test(token),'incident_server_credential_required');
 const reader=createReadAdapter({token,fetcher,nonce});
 async function gh(path){
  const r=await fetcher(api+path,{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Cache-Control':'no-cache','User-Agent':'beagu-incident-review-v1'}});
  need(r.status===200&&!r.headers.get('link'),'incident_provider_read_incomplete');return boundedJSON(r);
 }
 async function providerRound(){
  const [main,access,pages,deploys]=await Promise.all([
   gh('/git/ref/heads/main'),gh('/pages'),gh('/pages/deployments/'+P.controller),gh('/deployments?sha='+P.controller+'&environment=github-pages&per_page=100')
  ]);
  need(main?.object?.type==='commit'&&main.object.sha===expectedMain,'incident_main_changed');
  if(expectedMain===RESTORED_MAIN){
   const pr=await gh('/pulls/803');
   need(pr?.merged===true&&pr.merge_commit_sha===RESTORED_MAIN&&pr.head?.sha==='388454281fe0bf05edaecee1ca9cc9905b8ba21e'&&pr.base?.ref==='main','incident_restoration_pr_mismatch');
   const f=await gh('/contents/data/public-compare-school-directory-v1.json?ref='+expectedMain);
   need(f?.type==='file'&&f.path==='data/public-compare-school-directory-v1.json'&&f.sha===P.oldBlob,'incident_restoration_blob_mismatch');
  }
  need(access?.cname==='baeguindex.com'&&access?.build_type==='workflow','incident_pages_site_mismatch');
  need(pages?.status===''&&unique(deploys)&&deploys.length===1,'incident_provider_not_unused');
  const d=deploys[0];
  need(d.sha===P.controller&&d.environment==='github-pages'&&d.task==='deploy','incident_foreign_deployment');
  const statuses=await gh('/deployments/'+d.id+'/statuses?per_page=100');
  need(unique(statuses)&&statuses.length>0&&statuses[0].state==='failure'&&statuses.every(s=>['queued','pending','waiting','in_progress','failure'].includes(s.state)&&ownedUrl(s.log_url)&&ownedUrl(s.target_url))&&statuses.filter(s=>s.state==='failure').length===1,'incident_status_not_terminal_owned');
  return {id:d.id,statusIds:statuses.map(s=>s.id),statusStates:statuses.map(s=>s.state),pages:{http:200,status:pages.status}};
 }
 async function gather(){
  // Two complete independent provider observations; no 404 inference.
  // Network/parse errors reduce to absent evidence; never return URLs, tokens or response bodies.
  const out={};
  const results=await Promise.allSettled([reader.readPublicTwice(false,true),(async()=>{
   const first=await providerRound(),second=await providerRound();
   need(first.id===second.id&&JSON.stringify(first.statusIds)===JSON.stringify(second.statusIds)&&JSON.stringify(first.statusStates)===JSON.stringify(second.statusStates),'incident_provider_changed_between_reads');
   return {controller:P.controller,mainSha:expectedMain,pagesAccess:200,pagesReads:[first.pages,second.pages],genericComplete:true,generic:[{run_id:P.run,sha:P.controller,environment:'github-pages',terminal:'failure'}]};
  })()]);
  if(results[0].status==='fulfilled')out.publicReads=results[0].value;
  if(results[1].status==='fulfilled')out.provider=results[1].value;
  return Object.freeze(out);
 }
 return Object.freeze({gather});
}
