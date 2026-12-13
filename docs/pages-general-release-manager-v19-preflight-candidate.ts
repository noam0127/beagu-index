// Secure release command API. User-facing operations require owner Auth + active AAL2.
// GitHub Actions worker operations require a signed GitHub OIDC token restricted to this repo/workflow.
import {createClient} from "https://esm.sh/@supabase/supabase-js@2.58.0";
import {createRemoteJWKSet,jwtVerify} from "https://esm.sh/jose@5.10.0";
import {createNormalPreflight} from "./pages-general-edge-preflight-candidate.mjs";
import {createNormalPublish} from "./pages-general-edge-publish-candidate.mjs";
import {createNormalPostflight} from "./pages-general-edge-postflight-candidate.mjs";
import {createEdgeArtifactReader} from "./pages-general-edge-artifact-candidate.mjs";
import {inspectCredential} from "./pages-general-access-evidence.mjs";
import {createNormalDispatcher} from "./pages-general-dispatch-candidate.mjs";
import {inspectController,assertDispatchReadback} from "./pages-general-eligibility-candidate.mjs";
import {reviewSuccessor} from "./pages-general-successor-candidate.mjs";
import {allowedHosts as reviewedHosts} from "./pages-general-download-hosts.mjs";
import {createDataRefreshReadAdapter} from "./pages-data-refresh-read-adapter-candidate.mjs";
import {onSchedule,sourcePins} from "./pages-general-schedule-candidate.mjs";
import {releasePhase,createNormalFailure} from "./pages-general-failure-phase-candidate.mjs";
// Install only as a reviewed unit with the staged controller and its RPCs.
// No legacy repair, generic completion or automatic takeover on this route.
const allowedHosts=(key:string)=>reviewedHosts(Deno.env.get(key));
function archiveReader(){
 return createEdgeArtifactReader({token:dispatchToken,fetcher:fetch,downloadHosts:allowedHosts("BEAGU_RELEASE_ARTIFACT_DOWNLOAD_HOSTS")});
}

const db=createClient(Deno.env.get("SUPABASE_URL")||"",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",{
  auth:{persistSession:false,autoRefreshToken:false}
});
const repo="noam0127/beagu-index";
const mainApi="https://api.github.com/repos/"+repo;
const dispatchToken=(Deno.env.get("BEAGU_RELEASE_DISPATCH_TOKEN")||"").trim();
async function wakeDispatcher(jobId:string,candidateSha:string){
 const dispatch=createNormalDispatcher({token:dispatchToken,fetcher:fetch,
  reserve:async(args:Record<string,unknown>)=>{
   const {data,error:e}=await db.rpc("beagu_release_reserve_normal_dispatch_v1",args);
   if(e||!data)throw Error("dispatch_reserve_unavailable");return data;
  },
  record:async(args:Record<string,unknown>)=>{
   const {data,error:e}=await db.rpc("beagu_release_record_normal_dispatch_v1",args);
   if(e||!data||data.error)throw Error("dispatch_record_unavailable");
   const saved=await db.from("beagu_site_release_jobs_v1")
    .select("id,to_sha,dispatch_requested_at,dispatch_result_at,dispatch_outcome,dispatch_http_status,dispatch_workflow_run_id")
    .eq("id",jobId).single();
   if(saved.error)throw Error("dispatch_readback_unavailable");
   assertDispatchReadback(saved.data,args);
   return data;
  }
 });
 return dispatch(jobId,candidateSha);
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
 const response=await fetch(mainApi+path,{redirect:"error",cache:"no-store",headers:{
  "Accept":"application/vnd.github+json","User-Agent":"beaguindex-release-v1",...(dispatchToken?{"Authorization":"Bearer "+dispatchToken}:{})
 },signal:AbortSignal.timeout(11000)});
 if(!response.ok)throw Error("github_unavailable");
 return response.json();
}
function exactCleanProof(runs:any,sha:string,repo:string){
 if(!runs||!Array.isArray(runs.workflow_runs)||!Number.isSafeInteger(runs.total_count)||runs.total_count!==runs.workflow_runs.length||runs.total_count>100)return false;
 const rows:Array<{id:number;head_sha:string;path:string;head_repository?:{full_name:string};run_number:number;run_attempt:number;status:string;conclusion:string}>=runs.workflow_runs;
 if(rows.some(r=>!r||!Number.isSafeInteger(r.id)||r.id<=0)||new Set(rows.map(r=>r.id)).size!==rows.length)return false;
 const required=["clean-release-validation","v121-browser-ui","v121-games-challenge",
  "v121-authorization-privacy","v121-school-data","v121-ai-mcp-publication"];
 return required.every(name=>{
  const matches=rows.filter(r=>r.head_sha===sha&&r.path===".github/workflows/"+name+".yml"&&r.head_repository?.full_name===repo);
  if(!matches.length||matches.some(r=>!Number.isSafeInteger(r.run_number)||r.run_number<=0||!Number.isSafeInteger(r.run_attempt)||r.run_attempt<=0))return false;
  matches.sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt);
  if(matches.length>1&&matches[0].run_number===matches[1].run_number&&matches[0].run_attempt===matches[1].run_attempt)return false;
  return matches[0].status==="completed"&&matches[0].conclusion==="success";
 });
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
  .select("*").in("status",["queued","running"]).maybeSingle();
 if(error)throw Error("job_unavailable");return data;
}
// GET evidence is never a dispatch permission or an approval.
async function checkAccess(){
 const identity=await inspectCredential(dispatchToken,fetch);
 console.info("BEAGU_RELEASE_IDENTITY_V1 "+JSON.stringify(identity));
 return identity.account==="owner"&&identity.repository==="exact"&&identity.kind==="fine_grained"&&identity.push;
}
async function gate(s:any,job:any){
 const report=await inspectController({token:dispatchToken,state:s,job,fetcher:fetch});
 if(!report.ready)return report;
 if(!await checkAccess())return {...report,ready:false,reason:"dispatch_identity_unverified"};
 try{archiveReader();allowedHosts("BEAGU_RELEASE_LOG_DOWNLOAD_HOSTS");}catch{return {...report,ready:false,reason:"archive_host_policy_required"};}
 return report;
}
async function adminAction(input:Record<string,unknown>,userId:string,origin:string):Promise<Response>{
 const action=String(input.action||"");
 const s=await state();
 const current=await activeJob();
 // Owner + active AAL2 is enforced before adminAction. Read-only, fixed destination.
 if(action==="dispatch_diagnose"){
  const report=await gate(s,current||{action:"prod_apply",from_sha:s.production_sha,to_sha:s.draft_sha,version:s.draft_version});
  const last=await db.from("beagu_site_release_jobs_v1").select("dispatch_outcome,dispatch_http_status")
    .eq("target","production").in("action",["prod_apply","prod_rollback"]).order("created_at",{ascending:false}).limit(1).maybeSingle();
  if(last.error)throw Error("job_unavailable");
  return respond({...report,active:!!current,last_outcome:last.data?.dispatch_outcome||null,last_http:last.data?.dispatch_http_status??null},200,origin);
 }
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
     else if(candidate.version===s.draft_version&&candidate.summary===s.draft_summary){
      const report=await gate(s,{action:"prod_apply",from_sha:s.production_sha,to_sha:s.draft_sha,version:s.draft_version});
      ready=report.ready&&!current;
      if(!ready)reason=current?"release_in_progress":("reason" in report?report.reason:"controller_read_unverified");
     }
     else reason="direct_version_mismatch";
    }catch{reason="github_unavailable";}
   }
  }
  return respond({direct_release_v1:true,quick_apply_v1:true,control_tower_v2:true,dispatch_configured:!!dispatchToken,recent_jobs:recent.data||[],direct_candidate_ready:ready,direct_candidate_reason:reason,state:s,job:current,job_phase:releasePhase(current),head_sha:null,suggested_draft:null,staging_history:stageHistory,
    production_history:prodHistory,staging_url:null,production_url:"https://baeguindex.com/"},200,origin);
 }
 if(action==="wake_approved_job"){
  if(!current||current.id!==input.job_id||current.status!=="queued"||current.target!=="production"||current.from_sha!==s.production_sha||current.to_sha!==input.candidate_sha||!["prod_apply","prod_rollback"].includes(current.action))return error("direct_confirmation_required",409,origin);
  if(current.dispatch_requested_at||current.dispatch_result_at)return error("dispatch_reconciliation_required",409,origin);
  const checked=await gate(s,current);
  if(!checked.ready||!("controller" in checked)||current.normal_expected_controller!==checked.controller)return error("controller_read_unverified",409,origin);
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
  if(!prev||prev.to_sha!==s.production_sha||!prev.from_sha||prev.from_sha===s.production_sha)
   return error("no_production_rollback",409,origin);
  job={action,target:"production",from_sha:s.production_sha,to_sha:prev.from_sha,
   version:"이전 운영 버전",summary:"관리자 요청에 따라 직전 운영 배포 복원",created_by:userId};
  if(input.expected_production_sha!==s.production_sha||input.expected_rollback_sha!==prev.from_sha||input.confirmed_direct!==true)return error("direct_confirmation_required",409,origin);
  const doc=await github("/contents/release-info.json?ref="+prev.from_sha);
  const meta=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(doc.content.replace(/\s/g,"")),ch=>ch.charCodeAt(0))));
  if(meta.schema!==1||!/^v\d+\.\d+\.\d+(?:\.\d+)?$/.test(meta.version))return error("rollback_metadata_invalid",409,origin);
  job.version=meta.version;
 }else return error("invalid_action",400,origin);
 // No job, registration or dispatch on missing read permissions, used controller, or wrong manifest.
 const checked=await gate(s,job);
 if(!checked.ready||!("controller" in checked))return error("reason" in checked?checked.reason:"controller_read_unverified",409,origin);
 const {data:queued,error:qe}=await db.rpc("beagu_release_enqueue_approved_v1",{
  p_job:job,p_controller:checked.controller,p_blob:s.public_data_blob_sha,
  p_quick:action==="prod_quick_apply",p_draft:s.draft_sha
 });
 if(qe||!queued)throw Error("queue_unavailable");
 if(queued.error||!queued.id)return error(queued.error||"queue_unavailable",409,origin);
 const dispatch=await wakeDispatcher(queued.id,job.to_sha||"").catch(()=>"dispatch_reconciliation_required");
 return respond({queued:true,job_id:queued.id,action,dispatch,service:"GitHub Actions"},202,origin);
}

// A signed push can measure readiness during the v2.00.14 cutover, never claim
// or authorize a release. Old archive bytes are a transport fixture only. No
// approval, proof, lease or data from the fixture is persisted or returned.
async function installationReads(head:unknown){
 const s=await state();
 if(s.production_sha!=="b73cf32f0a9845dd62524a76e209c73d6e271578"||
    s.draft_sha!=="7f16abf45bbfed06275f229aa79e28bc486fdc62"||await activeJob())return;
 const result=await Promise.allSettled([
  (async()=>{
   const g=await gate(s,{action:"prod_apply",from_sha:s.production_sha,to_sha:s.draft_sha,version:s.draft_version});
   return g.ready&&"controller" in g&&g.controller===head?"ready":("reason" in g?g.reason:"head_mismatch");
  })(),
  (async()=>{
   const d=await directCandidate(s.production_sha,s.draft_sha);
   return d.version===s.draft_version&&d.summary===s.draft_summary?"ready":"candidate_mismatch";
  })(),
  (async()=>{
   await archiveReader()({job_id:"b97e2009-b1ab-4cf9-a0ee-8577b1e59fe1",controller:"11ab74d052a4c5b73212a98c400342c8e7d3a5a3",
    run_id:"49039877332",attempt:1,candidate:s.draft_sha,blob:s.public_data_blob_sha},s.draft_version,
    {id:16644617933,digest:"sha256:d33d7b2ed2927351bfc56e3f64774ad1392a39c46e71c5c5dfac99e05fab9b0a"});
   return "verified";
  })(),
  (async()=>{
   const logs=createDataRefreshReadAdapter({token:dispatchToken,sourcePins,logHosts:allowedHosts("BEAGU_RELEASE_LOG_DOWNLOAD_HOSTS"),fetcher:fetch});
   return await logs.checkDownload()?"verified":"empty";
  })()
 ]);
 const [controller,candidate,archive,log]=result.map(r=>r.status==="fulfilled"?r.value:"unverified");
 console.info("BEAGU_RELEASE_INSTALL_V1 "+JSON.stringify({head,controller,candidate,archive,log}));
}

// A fixed vocabulary keeps credentials, redirects and raw provider errors out of logs.
function blocked(stage:string,e:unknown){
 const known=new Set(["provider_run_mismatch","deployment_listing_unverified","pages_read_denied","deployments_read_denied",
  "contents_read_denied","public_read_failed","normal_dispatch_not_exact","normal_claim_unavailable","publish_provider_not_fresh",
  "publish_environment_not_owned","normal_publish_unavailable","archive_evidence_unverified","artifact_identity_unverified",
  "artifact_listing_unverified","publisher_not_success","publisher_step_not_success","provider_not_complete","deployment_run_mismatch",
  "normal_ack_unavailable","postflight_public_blob_mismatch","public_bytes_mismatch","normal_failure_unavailable","github_read_failed"]);
 console.info("BEAGU_RELEASE_HOLD_V1 "+stage+" "+(e instanceof Error&&known.has(e.message)?e.message:"unverified"));
}
async function workerAction(input:Record<string,unknown>,origin:string,signed:Record<string,unknown>):Promise<Response>{
 const action=String(input.action||"");
 if(action==="worker_review_successor"){
  if(signed.event_name!=="workflow_dispatch"||signed.environment||String(signed.run_attempt)!=="1"||
     !/^[1-9][0-9]{0,15}$/.test(String(signed.run_id)))return error("invalid_successor_identity",409,origin);
  const job=await db.from("beagu_site_release_jobs_v1").select("*").eq("normal_run_id",signed.run_id).maybeSingle();
  if(job.error||!job.data||job.data.status!=="deployed")return error("predecessor_unconfirmed",409,origin);
  const history=await db.from("beagu_site_release_history_v1").select("job_id,to_sha,version")
   .eq("target","production").order("deployed_at",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle();
  if(history.error||!history.data)return error("predecessor_unconfirmed",409,origin);
  return respond(await reviewSuccessor({signed,job:job.data,state:await state(),active:await activeJob(),
    history:history.data,github,check:directCandidate}),200,origin);
 }
 if(action==="worker_normal_reconcile_failure"){
  try{
   const reconcile=createNormalFailure({readState:state,readActiveJob:activeJob,token:dispatchToken,fetcher:fetch,fail:async(args:Record<string,unknown>)=>{
    const {data,error:e}=await db.rpc("beagu_release_fail_prepublish_v1",args);
    if(e||!data||data.error)throw Error("normal_failure_unavailable");return data;
   }});
   return respond(await reconcile(signed),200,origin);
  }catch(e){blocked("failure",e);return error("normal_failure_requires_reconciliation",409,origin);}
 }
 if(action==="worker_normal_postflight"){
  try{
   const readArchive=archiveReader();
   const verify=createNormalPostflight({readState:state,readActiveJob:activeJob,readArchive,token:dispatchToken,fetcher:fetch,ack:async(args:Record<string,unknown>)=>{
    const {data,error:e}=await db.rpc("beagu_release_ack_normal_v1",args);
    if(e||!data||data.error)throw Error("normal_ack_unavailable");return data;
   }});
   return respond(await verify(signed),200,origin);
  }catch(e){blocked("postflight",e);return error("normal_postflight_unverified",409,origin);}
 }
 if(action==="worker_normal_publish"){
  try{
   const permit=createNormalPublish({readArchive:archiveReader(),readState:state,readActiveJob:activeJob,token:dispatchToken,fetcher:fetch,authorize:async(args:Record<string,unknown>)=>{
    const {data,error:e}=await db.rpc("beagu_release_authorize_publish_v1",args);
    if(e||!data||data.error)throw Error("normal_publish_unavailable");return data;
   }});
   return respond(await permit(signed),200,origin);
  }catch(e){blocked("publish",e);return error("normal_publish_unverified",409,origin);}
 }
 if(action==="worker_normal_preflight"){
  try{
   if(signed.event_name!=="workflow_dispatch"){
    const decision=await onSchedule(signed,{
     readState:state,readActiveJob:activeJob,token:dispatchToken,fetcher:fetch,
     logHosts:allowedHosts("BEAGU_RELEASE_LOG_DOWNLOAD_HOSTS"),
     readPrevious:async()=>{
      const {data,error:e}=await db.rpc("beagu_release_previous_publication_v1");
      if(e||!data)throw Error("previous_publication_unavailable");
      return data;
     },
     claim:async(args:Record<string,unknown>)=>{
      const {data,error:e}=await db.rpc("beagu_release_claim_data_refresh_v1",args);
      if(e||!data||data.error)throw Error("refresh_claim_unavailable");return data;
     }
    });
    if(signed.event_name==="push"&&decision.has_job===false){
     if(await activeJob())await checkAccess();
     else await installationReads(signed.sha);
    }
    return respond(decision,200,origin);
   }
   const preflight=createNormalPreflight({readState:state,readActiveJob:activeJob,token:dispatchToken,fetcher:fetch,claim:async(args:Record<string,unknown>)=>{
    const {data,error:e}=await db.rpc("beagu_release_claim_normal_v1",args);
    if(e||!data||data.error)throw Error("normal_claim_unavailable");return data;
   }});
   return respond(await preflight(signed),200,origin);
  }catch(e){blocked("preflight",e);return error("normal_preflight_unverified",409,origin);}
 }
 // The v18 worker has no authority after cutover, even for a previously
 // failed repair. Do not auto-create a bootstrap on a populated installation.
 return error("staged_worker_required",409,origin);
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
 }catch{
  console.error("site_release_failure");
  return error("release_service_unavailable",503,origin);
 }
});
