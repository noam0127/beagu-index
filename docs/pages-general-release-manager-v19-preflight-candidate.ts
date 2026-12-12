// Secure release command API. User-facing operations require owner Auth + active AAL2.
// GitHub Actions worker operations require a signed GitHub OIDC token restricted to this repo/workflow.
import {createClient} from "https://esm.sh/@supabase/supabase-js@2.58.0";
import {createRemoteJWKSet,jwtVerify} from "https://esm.sh/jose@5.10.0";
import {createNormalPreflight} from "./pages-general-edge-preflight-candidate.mjs";
import {createNormalPublish} from "./pages-general-edge-publish-candidate.mjs";
import {createNormalPostflight} from "./pages-general-edge-postflight-candidate.mjs";
import {createEdgeArtifactReader} from "./pages-general-edge-artifact-candidate.mjs";
// REVIEW ONLY: incomplete multi-stage cutover; never install this candidate alone.

const db=createClient(Deno.env.get("SUPABASE_URL")||"",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",{
  auth:{persistSession:false,autoRefreshToken:false}
});
const repo="noam0127/beagu-index";
const mainApi="https://api.github.com/repos/"+repo;
const dispatchToken=(Deno.env.get("BEAGU_RELEASE_DISPATCH_TOKEN")||"").trim();
async function wakeDispatcher(jobId:string,candidateSha:string){
 let result="dispatch_unavailable",httpStatus:number|null=null,runId:number|null=null;
 const record=async()=>{
  try{
   const out=await db.from("beagu_site_release_jobs_v1").update({dispatch_outcome:result,dispatch_http_status:httpStatus,dispatch_workflow_run_id:runId,dispatch_result_at:new Date().toISOString()}).eq("id",jobId).eq("to_sha",candidateSha);
   if(out.error)console.warn("release_dispatch_record_failed");
  }catch{console.warn("release_dispatch_record_failed");}
  return result;
 };
 if(!dispatchToken){result="scheduled_only";return await record();}
 const permit=await transition("reserve_dispatch",{job_id:jobId,candidate_sha:candidateSha});
 if(permit.error)return permit.error==="dispatch_rate_limited"?"dispatch_rate_limited":"dispatch_unavailable";
 try{
  const response=await fetch(mainApi+"/actions/workflows/beagu-release-controller.yml/dispatches",{method:"POST",headers:{"Authorization":"Bearer "+dispatchToken,"Accept":"application/vnd.github+json","Content-Type":"application/json","X-GitHub-Api-Version":"2026-03-10","User-Agent":"beaguindex-release-v2"},body:JSON.stringify({ref:"main"}),signal:AbortSignal.timeout(8000)});
  httpStatus=response.status;
  if(response.status===200){
   // 2026-03-10 returns a concrete run ID. Acknowledgement never means deployed.
   let body:any=null;try{body=await response.json();}catch{}
   if(Number.isSafeInteger(body?.workflow_run_id)&&body.workflow_run_id>0){runId=body.workflow_run_id;result="dispatched";}
   else result="dispatch_unavailable";
  }else if(response.status===204)result="dispatched";
  else if(response.status===401)result="dispatch_auth_invalid";
  else if(response.status===429||(response.status===403&&response.headers.get("x-ratelimit-remaining")==="0"))result="dispatch_github_rate_limited";
  else if(response.status===403)result="dispatch_permission_denied";
  else if(response.status===422)result="dispatch_request_rejected";
 }catch{/* An ambiguous transport result is not proof of a run. Do not blindly retry. */}
 return await record();
}
async function transition(action:string,payload:Record<string,unknown>){
 const {data,error}=await db.rpc("beagu_release_transition_v2",{p_action:action,p_payload:payload});
 if(error||!data)throw Error("transition_unavailable");
 return data;
}
const trusted=new Set(["https://baeguindex.com","https://www.baeguindex.com"]);
const jwks=createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
const SHA=/^[0-9a-f]{40}$/;
const allowedVersion=/^[0-9A-Za-z][0-9A-Za-z._-]{0,31}$/;
const cors=(origin:string)=>({
 "Access-Control-Allow-Origin":trusted.has(origin)?origin:"https://baeguindex.com",
 "Access-Control-Allow-Methods":"POST,OPTIONS",
 "Access-Control-Allow-Headers":"authorization,apikey,content-type",
 "Access-Control-Max-Age":"3600","Cache-Control":"no-store","Vary":"Origin",
 "X-Content-Type-Options":"nosniff"
});
const respond=(value:unknown,status:number,origin:string)=>
 new Response(JSON.stringify(value),{status,headers:{...cors(origin),"Content-Type":"application/json;charset=utf-8"}});
const error=(code:string,status:number,origin:string)=>respond({error:code},status,origin);

type Claims={sub?:string;aal?:string;session_id?:string};
function claims(jwt:string):Claims|null{
 try{const v=jwt.split(".")[1];if(!v)return null;
  const b=v.replace(/-/g,"+").replace(/_/g,"/");
  return JSON.parse(atob(b.padEnd(Math.ceil(b.length/4)*4,"=")));
 }catch{return null;}
}
async function owner(token:string):Promise<string|null>{
 const {data,error}=await db.auth.getUser(token);
 const id=data?.user?.id||"";
 const c=claims(token);
 if(error||!id||c?.sub!==id||!c?.session_id||c?.aal!=="aal2")return null;
 const {data:account,error:err}=await db.from("beagu_admin_accounts")
   .select("role,enabled").eq("user_id",id).maybeSingle();
 if(err||account?.enabled!==true||account.role!=="owner")return null;
 const {data:active,error:sessionError}=await db.rpc("beagu_admin_active_mfa_session",
    {p_user:id,p_session:c.session_id});
 if(sessionError||active!==true)return null;
 return id;
}
async function githubWorker(token:string):Promise<Record<string,unknown>|null>{
 try{
  const {payload}=await jwtVerify(token,jwks,{
   issuer:"https://token.actions.githubusercontent.com",audience:"beagu-release-worker"
  });
  return payload.repository===repo && payload.ref==="refs/heads/main" &&
   payload.workflow_ref===repo+"/.github/workflows/beagu-release-controller.yml@refs/heads/main" &&
   ["schedule","push","workflow_dispatch"].includes(String(payload.event_name||"")) ? payload : null;
 }catch{return null;}
}
async function github(path:string){
 const response=await fetch(mainApi+path,{headers:{
  "Accept":"application/vnd.github+json","User-Agent":"beaguindex-release-v1",...(dispatchToken?{"Authorization":"Bearer "+dispatchToken}:{})
 },signal:AbortSignal.timeout(11000)});
 if(!response.ok)throw Error("github_unavailable");
 return response.json();
}
async function latestManifest(){
 try{
  const doc=await github("/contents/release-candidate.json?ref=main");
  if(typeof doc?.content!=="string")return null;
  const decoded=atob(doc.content.replace(/\s/g,""));
  const value=JSON.parse(new TextDecoder().decode(Uint8Array.from(decoded,ch=>ch.charCodeAt(0))));
  const version=typeof value?.version==="string"?value.version.trim():"";
  const summary=typeof value?.summary==="string"?value.summary.trim():"";
  if(!allowedVersion.test(version)||summary.length<3||summary.length>500)return null;
  return {version,summary};
 }catch{return null;}
}
async function changedFiles(from:string,to:string){
 if(!SHA.test(from)||!SHA.test(to)||from===to)return [];
 const diff=await github("/compare/"+from+"..."+to);
 return (diff.files||[]).map((f:{filename?:string})=>f.filename||"")
  .filter((path:string)=>path&&path!=="release-candidate.json");
}
function exactCleanProof(runs:any,sha:string,repo:string){
 if(!runs||!Array.isArray(runs.workflow_runs)||!Number.isSafeInteger(runs.total_count)||runs.total_count!==runs.workflow_runs.length||runs.total_count>100)return false;
 const rows=runs.workflow_runs;
 if(rows.some(r=>!r||!Number.isSafeInteger(r.id)||r.id<=0)||new Set(rows.map(r=>r.id)).size!==rows.length)return false;
 const matches=rows.filter(r=>r.head_sha===sha&&r.path===".github/workflows/clean-release-validation.yml"&&r.head_repository?.full_name===repo);
 if(!matches.length||matches.some(r=>!Number.isSafeInteger(r.run_number)||r.run_number<=0||!Number.isSafeInteger(r.run_attempt)||r.run_attempt<=0))return false;
 matches.sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt);
 if(matches.length>1&&matches[0].run_number===matches[1].run_number&&matches[0].run_attempt===matches[1].run_attempt)return false;
 return matches[0].status==="completed"&&matches[0].conclusion==="success";
}
// Direct Pages release gate: exact candidate, current production ancestor, and server-read CI.
async function directCandidate(base:string,sha:string){
 if(!SHA.test(base)||!SHA.test(sha)||base===sha)return {error:"invalid_direct_sha",status:400};
 const delta=await github("/compare/"+base+"..."+sha);
 if(delta.status!=="ahead"||delta.merge_base_commit?.sha!==base||!Array.isArray(delta.files)||!delta.files.length||delta.files.length>=300)
  return {error:"direct_candidate_stale",status:409};
 const doc=await github("/contents/release-candidate.json?ref="+sha);
 if(typeof doc?.content!=="string")return {error:"invalid_direct_manifest",status:400};
 const value=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(doc.content.replace(/\s/g,"")),ch=>ch.charCodeAt(0))));
 const version=String(value.version||"").trim(),summary=String(value.summary||"").trim();
 if(!allowedVersion.test(version)||summary.length<3||summary.length>500)return {error:"invalid_direct_manifest",status:400};
 // Fetch the complete exact-SHA page without a success filter; do not hide failed or pending attempts.
 const runs=await github("/actions/runs?head_sha="+sha+"&per_page=100");
 if(!exactCleanProof(runs,sha,repo))return {error:"direct_ci_required",status:409};
 return {version,summary,files:delta.files.map((f:any)=>String(f.filename||"")).filter(Boolean)};
}
async function state(){
 const {data,error}=await db.from("beagu_site_release_state_v1").select("*").eq("id",1).single();
 if(error||!data)throw Error("state_unavailable");return data;
}
async function history(target:string){
 const {data,error}=await db.from("beagu_site_release_history_v1")
  .select("id,target,action,version,summary,from_sha,to_sha,deployed_at,deployed_url")
  .eq("target",target).neq("action","prod_repair").order("deployed_at",{ascending:false}).limit(35);
 if(error)throw Error("history_unavailable");return data||[];
}
async function activeJob(){
 const {data,error}=await db.from("beagu_site_release_jobs_v1")
  .select("*").in("status",["queued","running"]).order("created_at",{ascending:true}).limit(1).maybeSingle();
 if(error)throw Error("job_unavailable");return data;
}
async function enqueue(job:{action:string;target:string;to_sha:string|null;from_sha:string|null;
 version:string;summary:string;created_by:string}){
 if(await activeJob())return {error:"release_in_progress",status:409};
 const {data,error:e}=await db.from("beagu_site_release_jobs_v1").insert(job).select("id").single();
 if(e){if(e.code==="23505")return {error:"release_in_progress",status:409};
  throw Error("queue_unavailable");}
 return {id:data.id};
}
async function adminAction(input:Record<string,unknown>,userId:string,origin:string):Promise<Response>{
 const action=String(input.action||"");
 const s=await state();
 const current=await activeJob();
 if(action==="status"){
  const [stageHistory,prodHistory,recent]=await Promise.all([history("staging"),history("production"),db.from("beagu_site_release_jobs_v1").select("id,version,action,status,to_sha,from_sha,created_at,started_at,finished_at,error_code,dispatch_outcome,dispatch_http_status,dispatch_workflow_run_id,dispatch_result_at").eq("target","production").order("created_at",{ascending:false}).limit(8)]);
  if(recent.error)throw Error("job_unavailable");
  let ready:null|boolean=null, reason:string|null=null;
  if(input.check_latest===true){
   ready=false;
   if(s.draft_sha&&s.production_sha&&s.draft_sha!==s.production_sha){
    try{
     const candidate=await directCandidate(s.production_sha,s.draft_sha);
     if("error" in candidate)reason=candidate.error||"direct_candidate_invalid";
     else if(candidate.version===s.draft_version&&candidate.summary===s.draft_summary)ready=true;
     else reason="direct_version_mismatch";
    }catch{reason="github_unavailable";}
   }
  }
  return respond({direct_release_v1:true,quick_apply_v1:true,control_tower_v2:true,dispatch_configured:!!dispatchToken,recent_jobs:recent.data||[],direct_candidate_ready:ready,direct_candidate_reason:reason,state:s,job:current,head_sha:null,suggested_draft:null,staging_history:stageHistory,
    production_history:prodHistory,staging_url:null,production_url:"https://baeguindex.com/"},200,origin);
 }
 if(action==="wake_approved_job"){
  if(!current||current.id!==input.job_id||current.status!=="queued"||current.target!=="production"||current.from_sha!==s.production_sha||current.to_sha!==input.candidate_sha||!["prod_apply","prod_rollback"].includes(current.action))return error("direct_confirmation_required",409,origin);
  return respond({job_id:current.id,dispatch:await wakeDispatcher(current.id,current.to_sha)},200,origin);
 }
 if(current)return error("release_in_progress",409,origin);
 if(["register","stage_apply","stage_rollback","prod_apply"].includes(action))return error("direct_route_required",409,origin);
 if(!s.production_sha)return error("release_bootstrap_pending",409,origin);
 if(action==="register_direct"){
  const sha=String(input.candidate_sha||"");
  const candidate=await directCandidate(s.production_sha,sha);
  if("error" in candidate)return error(candidate.error!,candidate.status!,origin);
  if(candidate.version!==String(input.version||""))return error("direct_version_mismatch",409,origin);
  // Do not silently replace an unrelated registered draft.
  if(s.draft_sha&&s.draft_sha!==sha&&s.draft_sha!==s.production_sha&&input.replace_draft_sha!==s.draft_sha)
   return error("direct_draft_conflict",409,origin);
  const result=await transition("register",{base:s.production_sha,expected_draft:s.draft_sha,sha,version:candidate.version,summary:candidate.summary});
  if(result.error)return error(result.error,409,origin);
  if(result.draft_sha!==sha)return error("direct_draft_conflict",409,origin);
  await db.from("beagu_admin_audit_events").insert({actor_user_id:userId,event_type:"site_release_register_direct",outcome:"success",details:{sha,version:candidate.version,base:s.production_sha}});
  return respond({draft_sha:sha,version:candidate.version,summary:candidate.summary,changed_count:candidate.files.length,changed_files:candidate.files.slice(0,25)},200,origin);
 }
 let job:null|{action:string;target:string;to_sha:string|null;from_sha:string|null;version:string;summary:string;created_by:string}=null;
 if(action==="prod_quick_apply"){
  const sha=String(input.candidate_sha||"");
  // A single explicit owner approval; still use the same locked register/enqueue transitions.
  if(input.confirmed_direct!==true||input.expected_production_sha!==s.production_sha||input.expected_draft_sha!==s.draft_sha)
   return error("direct_confirmation_required",409,origin);
  const candidate=await directCandidate(s.production_sha,sha);
  if("error" in candidate)return error(candidate.error!,candidate.status!,origin);
  if(candidate.version!==input.version||candidate.summary!==input.summary)return error("direct_version_mismatch",409,origin);
  const registered=await transition("register",{base:s.production_sha,expected_draft:s.draft_sha,sha,version:candidate.version,summary:candidate.summary});
  if(registered.error)return error(registered.error,409,origin);
  if(registered.draft_sha!==sha)return error("direct_draft_conflict",409,origin);
  await db.from("beagu_admin_audit_events").insert({actor_user_id:userId,event_type:"site_release_register_direct",outcome:"success",details:{sha,version:candidate.version,base:s.production_sha}});
  job={action:"prod_apply",target:"production",from_sha:s.production_sha,to_sha:sha,version:candidate.version,summary:candidate.summary,created_by:userId};
 }else if(action==="prod_direct_apply"){
  const sha=String(input.candidate_sha||"");
  if(input.confirmed_direct!==true||!s.draft_sha||sha!==s.draft_sha||input.expected_production_sha!==s.production_sha)
   return error("direct_confirmation_required",409,origin);
  const candidate=await directCandidate(s.production_sha,sha);
  if("error" in candidate)return error(candidate.error!,candidate.status!,origin);
  if(candidate.version!==s.draft_version||candidate.summary!==s.draft_summary)return error("direct_version_mismatch",409,origin);
  // Keep the existing database action constraint and history format.
  job={action:"prod_apply",target:"production",from_sha:s.production_sha,to_sha:sha,version:candidate.version,summary:candidate.summary,created_by:userId};
 }else if(action==="prod_rollback"){
  const {data:recentRollbackTarget,error:previousError}=await db.from("beagu_site_release_history_v1")
   .select("from_sha,to_sha").eq("target","production").neq("action","data_refresh").neq("action","prod_repair")
   .order("deployed_at",{ascending:false}).limit(1).maybeSingle();
  if(previousError)throw Error("history_unavailable");
  const prev=recentRollbackTarget;
  if(!prev||!prev.from_sha||prev.from_sha===s.production_sha)
   return error("no_production_rollback",409,origin);
  job={action,target:"production",from_sha:s.production_sha,to_sha:prev.from_sha,
   version:"이전 운영 버전",summary:"관리자 요청에 따라 직전 운영 배포 복원",created_by:userId};
  if(input.expected_production_sha!==undefined&&(input.expected_production_sha!==s.production_sha||input.expected_rollback_sha!==prev.from_sha||input.confirmed_direct!==true))return error("direct_confirmation_required",409,origin);
  // Recover the exact restored version from the pinned historical manifest, not a generic label.
  try{const doc=await github("/contents/release-info.json?ref="+prev.from_sha);const meta=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(doc.content.replace(/\s/g,"")),ch=>ch.charCodeAt(0))));if(allowedVersion.test(meta.version))job.version=meta.version;}catch{/* Older pre-version history can lack metadata. */}
 }else return error("invalid_action",400,origin);
 const queued=await transition("enqueue",job);
 if(queued.error)return error(queued.error,409,origin);
 await db.from("beagu_admin_audit_events").insert({
  actor_user_id:userId,event_type:"site_release_"+(action==="prod_quick_apply"?"prod_direct_apply":action),outcome:"success",
  details:{job_id:queued.id,target:job.target,from_sha:job.from_sha,to_sha:job.to_sha,version:job.version}
 });
 const dispatch=await wakeDispatcher(queued.id,job.to_sha||'').catch(()=>"dispatch_unavailable");
 return respond({queued:true,job_id:queued.id,action,dispatch,service:"GitHub Actions"},202,origin);
}
// Incident-pinned replay: only the already authorized v2.00.14 archive and data.
const REPAIR_PROTOCOL="approved-v20014-publication-repair-v1",REPAIR_SHA="b73cf32f0a9845dd62524a76e209c73d6e271578",REPAIR_OLD="118d4b49475e0a6f56b5d462e39ebeddb3ef6c1d",REPAIR_DATA="d2cd2f8b3666d43d5084c12c8e20ea3bf6f026a3";
async function repairPublicIdentity():Promise<string|null>{
 try{
  const u=new URL("https://baeguindex.com/release-info.json");u.searchParams.set("repair_check",crypto.randomUUID());
  const r=await fetch(u,{headers:{"Cache-Control":"no-cache",Accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(6000)});
  if(r.status!==200)return null;const raw=await r.text();if(raw.length>1000000)return null;
  const m=JSON.parse(raw);if(m.schema!==1||m.environment!=="production")return null;
  if(m.version==="v2.00.14"&&m.commit===REPAIR_SHA)return REPAIR_SHA;
  if(m.version==="v2.00.13"&&m.commit===REPAIR_OLD)return REPAIR_OLD;
  return null;
 }catch{return null;}
}
async function repairPublicTwice():Promise<string|null>{
 const a=await repairPublicIdentity(),b=await repairPublicIdentity();return a&&a===b?a:null;
}


const RESUME_PROTOCOL="incident-785-same-job-resume-v1",RESUME_JOB="01683dfc-d806-4cbf-b994-0df3cd1a2dd0",FAILED_RUN="48930202354",FAILED_JOB=150490320422,FAILED_ARTIFACT=16596923364,FAILED_CONTROLLER="ecfcac62567177ae5e65ba856a9b6eedfe8fa3dc",OLD_CONTROLLER="fd85a77fa465c96dcb3f1c2ea6af98e83d8d5ce6",FAILED_BUILD="74d2d99108bc95fba80688a0d2cfa356cd49ac73";
function resumeIdentity(c:Record<string,unknown>){
 const run=String(c.run_id||""),sha=String(c.sha||"");
 return c.event_name==="push"&&String(c.run_attempt)==="1"&&c.environment==="github-pages"&&/^[1-9][0-9]{0,19}$/.test(run)&&run!==FAILED_RUN&&SHA.test(sha)&&![FAILED_CONTROLLER,OLD_CONTROLLER,FAILED_BUILD,REPAIR_SHA,REPAIR_OLD].includes(sha)?{run,sha}:null;
}
async function readProvider(path:string){
 if(!dispatchToken)throw Error("resume_provider_read_unavailable");
 const r=await fetch(mainApi+path,{method:"GET",redirect:"error",headers:{"Accept":"application/vnd.github+json","Authorization":"Bearer "+dispatchToken,"X-GitHub-Api-Version":"2022-11-28","User-Agent":"beaguindex-release-resume-785"},signal:AbortSignal.timeout(8000)});
 const body=await r.json().catch(()=>null);
 return {http:r.status,body};
}
// The exact prior POST returned HTTP 404 after intent, as recorded in reviewed #785/#789 logs.
// A blank 200 alone does not establish absence; require the pinned rejected request, prior
// terminal run, absent synthetic Git object, authenticated Pages read, fresh signed real main,
// no provider status for the old/new identity, and old public identity twice.
function noKnownDeployment(r:{http:number,body:any}){return r.http===404||(r.http===200&&r.body?.status==="");}
async function resumeProviderEvidence(run:string,sha:string){
 try{
  const [prior,jobs,artifacts,pages,badCommit,oldStatus,newStatus,newCommit,main,known,current]=await Promise.all([
   readProvider("/actions/runs/"+FAILED_RUN),readProvider("/actions/runs/"+FAILED_RUN+"/jobs?per_page=100"),readProvider("/actions/runs/"+FAILED_RUN+"/artifacts?per_page=100"),
   readProvider("/pages"),readProvider("/git/commits/"+FAILED_BUILD),readProvider("/pages/deployments/"+FAILED_BUILD),readProvider("/pages/deployments/"+sha),
   readProvider("/git/commits/"+sha),readProvider("/git/ref/heads/main"),readProvider("/pages/deployments/"+OLD_CONTROLLER),readProvider("/actions/runs/"+run)
  ]);
  const p=prior.body,j=jobs.body?.jobs?.find((x:any)=>x.id===FAILED_JOB),a=artifacts.body?.artifacts;
  const steps=j?.steps||[];
  const exact=(n:string,c:string)=>steps.filter((x:any)=>x.name===n&&x.conclusion===c).length===1;
  return prior.http===200&&String(p?.id)===FAILED_RUN&&p?.head_sha===FAILED_CONTROLLER&&p?.head_branch==="main"&&p?.event==="push"&&p?.run_attempt===1&&p?.status==="completed"&&p?.conclusion==="failure"
   &&jobs.http===200&&j?.status==="completed"&&j?.conclusion==="failure"
   &&exact("Claim signed release job (GitHub Actions OIDC)","success")&&exact("Build immutable production and optional preview snapshots","success")
   &&exact("Publish tested release artifact with unique ID and verify public bytes","failure")&&exact("Store successful release and history","skipped")
   &&artifacts.http===200&&Array.isArray(a)&&a.filter((x:any)=>x.id===FAILED_ARTIFACT&&x.name==="github-pages").length===1
   &&pages.http===200&&badCommit.http===404&&noKnownDeployment(oldStatus)&&noKnownDeployment(newStatus)
   &&newCommit.http===200&&newCommit.body?.sha===sha&&main.http===200&&main.body?.object?.sha===sha
   &&known.http===200&&known.body?.status==="succeed"
   &&current.http===200&&String(current.body?.id)===run&&current.body?.head_sha===sha&&current.body?.head_branch==="main"&&current.body?.event==="push"&&current.body?.run_attempt===1&&current.body?.status==="in_progress"
   &&await repairPublicTwice()===REPAIR_OLD;
 }catch{return false;}
}

async function workerAction(input:Record<string,unknown>,origin:string,signed:Record<string,unknown>):Promise<Response>{
 const action=String(input.action||"");
 if(action==="worker_normal_postflight"){
  try{
   // Exact server-reviewed hosts only. Empty or unknown configuration holds the job.
   const downloadHosts=(Deno.env.get("BEAGU_RELEASE_ARTIFACT_DOWNLOAD_HOSTS")||"").split(",").map(h=>h.trim()).filter(Boolean);
   const readArchive=createEdgeArtifactReader({token:dispatchToken,downloadHosts,fetcher:fetch});
   const verify=createNormalPostflight({readState:state,readActiveJob:activeJob,readArchive,token:dispatchToken,fetcher:fetch,ack:async(args:Record<string,unknown>)=>{
    const {data,error:e}=await db.rpc("beagu_release_ack_normal_v1",args);
    if(e||!data||data.error)throw Error("normal_ack_unavailable");return data;
   }});
   return respond(await verify(signed),200,origin);
  }catch{return error("normal_postflight_unverified",409,origin);}
 }
 if(action==="worker_normal_publish"){
  try{
   const permit=createNormalPublish({readState:state,readActiveJob:activeJob,token:dispatchToken,fetcher:fetch,authorize:async(args:Record<string,unknown>)=>{
    const {data,error:e}=await db.rpc("beagu_release_authorize_publish_v1",args);
    if(e||!data||data.error)throw Error("normal_publish_unavailable");return data;
   }});
   return respond(await permit(signed),200,origin);
  }catch{return error("normal_publish_unverified",409,origin);}
 }
 if(action==="worker_normal_preflight"){
  try{
   const preflight=createNormalPreflight({readState:state,readActiveJob:activeJob,token:dispatchToken,fetcher:fetch,claim:async(args:Record<string,unknown>)=>{
    const {data,error:e}=await db.rpc("beagu_release_claim_normal_v1",args);
    if(e||!data||data.error)throw Error("normal_claim_unavailable");return data;
   }});
   return respond(await preflight(signed),200,origin);
  }catch{return error("normal_preflight_unverified",409,origin);}
 }
 if(action==="worker_next"){
  const s=await state();
  // A timed-out worker might already have published Pages. Never automatically
  // clear a running job or claim a replacement; the owner must reconcile it.
  let job=await activeJob();
  const publicDataBlob=String(input.data_blob_sha||"");
  if(!SHA.test(publicDataBlob))return error("invalid_public_data_blob",400,origin);
  // Cutover guard: no legacy claim or auto-enqueue for the general route.
  // Rollback/bootstrap/data refresh require reviewed bindings before install.
  if((job&&job.action!=="prod_repair"&&job.target==="production")||(!job&&(!s.production_sha||s.public_data_blob_sha!==publicDataBlob)))return error("general_release_requires_reviewed_route",409,origin);
  // Only the new reviewed signed publisher sends this protocol. Old workers cannot claim a repair.
  if(!job&&input.repair_protocol===REPAIR_PROTOCOL&&s.production_sha===REPAIR_SHA&&s.production_version==="v2.00.14"&&s.public_data_blob_sha===REPAIR_DATA&&publicDataBlob===REPAIR_DATA){
   const prior=await db.from("beagu_site_release_jobs_v1").select("id").eq("action","prod_repair").eq("to_sha",REPAIR_SHA).limit(1).maybeSingle();
   if(prior.error)throw Error("repair_history_unavailable");
   if(!prior.data){
    const observed=await repairPublicTwice();
    if(observed===REPAIR_OLD){
     const queued=await transition("repair_v20014",{sha:REPAIR_SHA,observed_sha:REPAIR_OLD,data_blob_sha:REPAIR_DATA});
     if(queued.error)return error(queued.error,409,origin);
     job=await activeJob();if(!job||job.id!==queued.id||job.action!=="prod_repair")return error("repair_claim_conflict",409,origin);
    }else if(observed!==REPAIR_SHA)return error("repair_live_unverified",409,origin);
   }
  }
  if(job?.action==="prod_repair"&&(input.repair_protocol!==REPAIR_PROTOCOL||job.to_sha!==REPAIR_SHA||job.from_sha!==REPAIR_SHA||s.production_sha!==REPAIR_SHA||s.public_data_blob_sha!==REPAIR_DATA||publicDataBlob!==REPAIR_DATA))return error("repair_scope_mismatch",409,origin);
  if(!job&&!s.production_sha){
   const initial=String(input.head_sha||"");
   if(!SHA.test(initial))return error("invalid_bootstrap_sha",400,origin);
   const {data, error:e}=await db.from("beagu_site_release_jobs_v1").insert({
    action:"bootstrap",target:"production",to_sha:initial,from_sha:null,
    version:"관리자 배포 시스템 1.0",summary:"관리자 업데이트 페이지 최초 설치",status:"queued",
    public_data_blob_sha:publicDataBlob
   }).select("*").single();
   if(e)throw Error("bootstrap_unavailable");job=data;
  }
  if(!job&&s.production_sha&&s.public_data_blob_sha!==publicDataBlob){
   const {data,error:e}=await db.from("beagu_site_release_jobs_v1").insert({
    action:"data_refresh",target:"production",to_sha:s.production_sha,from_sha:s.production_sha,
    version:s.production_version||"운영 데이터",summary:"공개 학교 목록 자동 갱신",
    status:"queued",public_data_blob_sha:publicDataBlob
   }).select("*").single();
   if(e)throw Error("auto_data_refresh_unavailable");
   job=data;
  }
  if(job?.id===RESUME_JOB&&job.status==="running"&&input.resume_protocol===RESUME_PROTOCOL&&!job.repair_resume_run_id){
   const identity=resumeIdentity(signed);
   if(!identity)return respond({has_job:false,already_running:true},200,origin);
   if(input.head_sha!==identity.sha||publicDataBlob!==REPAIR_DATA)return error("resume_scope_mismatch",409,origin);
   if(!await resumeProviderEvidence(identity.run,identity.sha))return error("resume_provider_unverified",409,origin);
   const {data:lease,error:e}=await db.rpc("beagu_release_resume_785_v1",{p_run_id:identity.run,p_controller_sha:identity.sha,p_observed_sha:REPAIR_OLD});
   if(e||!lease)return error("resume_lease_unavailable",503,origin);
   if(lease.error)return error(lease.error,409,origin);
   if(lease.id!==RESUME_JOB||lease.run_id!==identity.run||lease.controller_sha!==identity.sha||lease.attempt!==1)return error("resume_lease_mismatch",409,origin);
   return respond({has_job:true,job_id:RESUME_JOB,action:"prod_repair",target:"production",production_sha:REPAIR_SHA,staging_sha:null,version:"v2.00.14",resume_lease:lease},200,origin);
  }
  if(!job)return respond({has_job:false},200,origin);
  if(job.status!=="queued")return respond({has_job:false,already_running:true},200,origin);
  if(job.target==="staging"){
   await db.from("beagu_site_release_jobs_v1").update({status:"failed",error_code:"staging_route_retired",finished_at:new Date().toISOString()}).eq("id",job.id).eq("status","queued");
   return respond({has_job:false,staging_route_retired:true},200,origin);
  }
  if(job.target==="production"&&job.action!=="bootstrap"&&job.from_sha!==s.production_sha){
   await db.from("beagu_site_release_jobs_v1").update({status:"failed",error_code:"stale_production_base",finished_at:new Date().toISOString()}).eq("id",job.id).eq("status","queued");
   return respond({has_job:false,stale_production_base:true},200,origin);
  }
  const {data:claimed,error:e}=await db.from("beagu_site_release_jobs_v1")
   .update({status:"running",started_at:new Date().toISOString(),
    public_data_blob_sha:publicDataBlob})
   .eq("id",job.id).eq("status","queued").select("*").maybeSingle();
  if(e)throw Error("claim_unavailable");
  if(!claimed)return respond({has_job:false},200,origin);
  const productionSha=claimed.target==="production"?claimed.to_sha:s.production_sha;
  const stagingSha=null; // No preview archive is produced. Retain old staging history in the database.
  if(!productionSha||!SHA.test(productionSha)||(stagingSha&&!SHA.test(stagingSha)))
   return error("invalid_release_pointer",503,origin);
  return respond({has_job:true,job_id:claimed.id,action:claimed.action,
   target:claimed.target,production_sha:productionSha,staging_sha:stagingSha||null,
   version:claimed.version},200,origin);
 }
 if(action==="worker_complete"||action==="worker_fail"){
  const id=String(input.job_id||"");
  if(!/^[0-9a-f-]{36}$/.test(id))return error("invalid_job_id",400,origin);
  const {data:job,error:e}=await db.from("beagu_site_release_jobs_v1")
    .select("*").eq("id",id).maybeSingle();
  if(e||!job)return error("job_not_found",404,origin);
  // Legacy ACK/fail must not touch a general lease.
  if(job.target==="production"&&job.action!=="prod_repair")return error("general_release_requires_reviewed_route",409,origin);
  if(job.status==="deployed"&&action==="worker_complete")return respond({ok:true,version:job.version,url:job.deployed_url},200,origin);
  if(job.status!=="running")return error("job_not_running",409,origin);
  if(job.id===RESUME_JOB){
   const identity=resumeIdentity(signed);
   if(!identity||input.resume_protocol!==RESUME_PROTOCOL||job.repair_resume_run_id!==identity.run||job.repair_resume_controller_sha!==identity.sha||!job.repair_resume_claimed_at)return error("resume_lease_mismatch",409,origin);
   if(action!=="worker_complete")return error("resume_reconciliation_required",409,origin);
   const proof=await readProvider("/pages/deployments/"+identity.sha);
   if(proof.http!==200||proof.body?.status!=="succeed")return error("resume_provider_unconfirmed",409,origin);
  }
  if(job.action==="prod_repair"){
   if(input.repair_protocol!==REPAIR_PROTOCOL||job.to_sha!==REPAIR_SHA||job.from_sha!==REPAIR_SHA||job.public_data_blob_sha!==REPAIR_DATA)return error("repair_scope_mismatch",409,origin);
   if(action==="worker_complete"&&await repairPublicTwice()!==REPAIR_SHA)return error("repair_publication_unconfirmed",409,origin);
  }
  if(action==="worker_fail"){
   await db.from("beagu_site_release_jobs_v1").update({
    status:"failed",finished_at:new Date().toISOString(),error_code:"deployment_failed"
   }).eq("id",id).eq("status","running");
   return respond({ok:true},200,origin);
  }
  const result=await transition("complete",{job_id:id});
  if(result.error)return error(result.error,409,origin);
  return respond(result,200,origin);
 }
 return error("invalid_action",400,origin);
}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("Origin")||"";
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors(origin)});
 if(req.method!=="POST")return error("method_not_allowed",405,origin);
 if(origin&&!trusted.has(origin))return error("origin_not_allowed",403,origin);
 const jwt=(req.headers.get("Authorization")||"").match(/^Bearer ([A-Za-z0-9._-]+)$/)?.[1];
 if(!jwt)return error("authentication_required",401,origin);
 const raw=await req.text();
 if(raw.length>14000)return error("body_too_large",413,origin);
 let input:Record<string,unknown>;
 try{input=JSON.parse(raw);if(!input||typeof input!=="object"||Array.isArray(input))throw Error();}
 catch{return error("invalid_json",400,origin);}
 const action=String(input.action||"");
 try{
  if(action.startsWith("worker_")){
   const signed=await githubWorker(jwt);
   if(!signed)return error("worker_auth_denied",403,origin);
   return await workerAction(input,origin,signed);
  }
  const userId=await owner(jwt);
  if(!userId)return error("admin_mfa_required",403,origin);
  return await adminAction(input,userId,origin);
 }catch(e){
  console.error("site_release_failure",e instanceof Error?e.message:"unknown");
  return error("release_service_unavailable",503,origin);
 }
});
