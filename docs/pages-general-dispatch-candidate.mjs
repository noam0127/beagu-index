// REVIEW ONLY: one authenticated admin job, one durable reservation, at most one POST.
// An ambiguous response is not evidence of rejection. Never retry that job.
import {explainForbidden} from './pages-general-access-evidence.mjs';
import {classifyDispatchResponse} from './pages-general-dispatch-diagnostic-candidate.mjs';
const URL='https://api.github.com/repos/noam0127/beagu-index/actions/workflows/beagu-release-controller.yml/dispatches';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,SHA=/^[a-f0-9]{40}$/;
const validRun=n=>Number.isSafeInteger(n)&&n>0;
/** @param {{token:string, reserve:(a:Record<string,unknown>)=>Promise<unknown>, record:(a:Record<string,unknown>)=>Promise<unknown>, fetcher?:typeof fetch}} options */
export function createNormalDispatcher({token,reserve,record,fetcher=globalThis.fetch}={}){
 if(typeof reserve!=='function'||typeof record!=='function'||typeof fetcher!=='function')throw Error('dispatch_dependency_missing');
 return async (job,candidate)=>{
  if(!UUID.test(job||'')||!SHA.test(candidate||''))return 'dispatch_unavailable';
  if(typeof token!=='string'||!token||token.length>4096||/[\x00-\x20\x7f]/.test(token))return 'dispatch_unavailable';
  let permit;
  try{permit=await reserve({p_job:job,p_candidate:candidate});}catch{return 'dispatch_unavailable';}
  if(permit?.error==='dispatch_already_reserved')return 'dispatch_reconciliation_required';
  if(permit?.ok!==true||permit.job_id!==job||permit.candidate_sha!==candidate||typeof permit.reserved_at!=='string'||!Number.isFinite(Date.parse(permit.reserved_at)))return 'dispatch_unavailable';
  let denied=null;
  let outcome='dispatch_unavailable',http=null,run=null;
  try{
   const r=await fetcher(URL,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json','X-GitHub-Api-Version':'2026-03-10','User-Agent':'beaguindex-release-v2'},body:JSON.stringify({ref:'main'}),signal:AbortSignal.timeout(8000)});
   if(Number.isInteger(r.status)&&r.status>=100&&r.status<=599)http=r.status;
   if(http===200){let data;try{data=await r.json();}catch{}if(validRun(data?.workflow_run_id)){run=data.workflow_run_id;outcome='dispatched';}}
   else {
    outcome=classifyDispatchResponse(r);
    if(http===403)denied=r;
   }
   // A 204 or malformed 200 may have created a run. No retry or fabricated run ID.
  }catch{/* The reservation remains consumed even on ambiguous transport errors. */}
  let result;
  try{result=await record({p_job:job,p_candidate:candidate,p_reserved_at:permit.reserved_at,p_outcome:outcome,p_http:http,p_run:run});}
  catch{return 'dispatch_reconciliation_required';}
  // Evidence is optional and collected only after the durable response record.
  if(denied)try{console.info('BEAGU_RELEASE_DENIED_V1 '+JSON.stringify(await explainForbidden(denied)));}catch{}
  if(result?.ok!==true||result.job_id!==job||result.candidate_sha!==candidate||result.reserved_at!==permit.reserved_at||result.outcome!==outcome||result.http_status!==http||result.run_id!==run)return 'dispatch_reconciliation_required';
  return outcome==='dispatch_unavailable'?'dispatch_reconciliation_required':outcome;
 };
}
