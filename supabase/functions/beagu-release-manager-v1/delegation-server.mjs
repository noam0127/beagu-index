import {parseRequest,checkRelease,WORKFLOWS} from "./delegation-policy.mjs";
const REPO="noam0127/beagu-index", USER=128855058, APP=1144995, ISSUE=501;
const ISSUE_URL="https://api.github.com/repos/"+REPO+"/issues/"+ISSUE;
const deny=reason=>({ok:false,reason});
function exactRuns(data,sha){
 if(!data||!Array.isArray(data.workflow_runs)||data.total_count!==data.workflow_runs.length||data.total_count>100)return null;
 const rows=data.workflow_runs;
 if(rows.some(r=>!r||!Number.isSafeInteger(r.id)||r.id<=0)||new Set(rows.map(r=>r.id)).size!==rows.length)return null;
 const latest=[];
 for(const file of WORKFLOWS){
  const path=".github/workflows/"+file;
  const found=rows.filter(r=>r.path===path&&r.head_sha===sha&&r.head_repository?.full_name===REPO);
  if(!found.length||found.some(r=>!Number.isSafeInteger(r.run_number)||r.run_number<=0||!Number.isSafeInteger(r.run_attempt)||r.run_attempt<=0))return null;
  found.sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt);
  if(found.length>1&&found[0].run_number===found[1].run_number&&found[0].run_attempt===found[1].run_attempt)return null;
  const r=found[0];
  latest.push({path,headSha:r.head_sha,headRepo:r.head_repository.full_name,event:r.event,status:r.status,conclusion:r.conclusion,latestAttempt:true});
 }
 return latest;
}
function verifiedDelegationClaims(p){
 return p?.repository===REPO&&p.ref==="refs/heads/main"&&
  p.workflow_ref===REPO+"/.github/workflows/beagu-release-controller.yml@refs/heads/main"&&
  p.event_name==="issue_comment"&&String(p.actor_id)===String(USER)&&
  String(p.run_attempt)==="1"&&p.runner_environment==="github-hosted"&&
  /^[1-9][0-9]{0,19}$/.test(String(p.run_id));
}
// Delegation cannot modify its own authority, CI workflow definitions or backend deployment code.
function delegatedScope(files){
 if(!Array.isArray(files)||files.length===0||files.length>=300)return false;
 return files.every(f=>{
  if(typeof f!=="string"||!f||f.startsWith("/")||f.split("/").some(p=>!p||p==="."||p==="..")||f.includes("\\"))return false;
  if(f==="scripts/release-manager/candidate-source.json")return true;
  return !/^(?:\.github\/|supabase\/|scripts\/release-manager\/|admin-release-delegation\.html$|js\/beagu-release-delegation-v1\.js$)/i.test(f);
 });
}
async function hashBody(body){
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(body));
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");
}
async function handleDelegatedRequest(input,claims,deps){
 // claims is returned only after signature/audience verification by the existing Edge server.
 if(!verifiedDelegationClaims(claims))return deny("worker_unverified");
 if(!Number.isSafeInteger(input?.comment_id)||input.comment_id<=0||typeof input.body_sha256!=="string"||!/^[0-9a-f]{64}$/.test(input.body_sha256))return deny("request_invalid");
 const grant=await deps.readGrant();
 if(!grant||grant.error||grant.active!==true)return deny("delegation_inactive");
 const path="/issues/comments/"+input.comment_id;
 const comment=await deps.github(path);
 if(!comment||comment.id!==input.comment_id||comment.issue_url!==ISSUE_URL||comment.user?.id!==USER||comment.performed_via_github_app?.id!==APP||
    typeof comment.body!=="string"||await hashBody(comment.body)!==input.body_sha256)return deny("event_snapshot_mismatch");
 const request=parseRequest(comment.body);
 if(!request)return deny("request_invalid");
 const current=await deps.current(request.candidate);
 if(!current||current.productionSha!==request.base||current.activeJob!==false)return deny("state_conflict");
 const candidate=await deps.directCandidate(request.base,request.candidate);
 if(!candidate||candidate.error||candidate.version!==request.version)return deny("candidate_unverified");
 if(!delegatedScope(candidate.scopeFiles))return deny("delegation_scope_denied");
 const runs=await deps.github("/actions/runs?head_sha="+request.candidate+"&per_page=100");
 const latestRuns=exactRuns(runs,request.candidate);
 if(!latestRuns)return deny("ci_unverified");
 const second=await deps.github(path);
 if(!second||second.id!==comment.id||second.issue_url!==ISSUE_URL||second.user?.id!==USER||second.performed_via_github_app?.id!==APP||
    second.updated_at!==comment.updated_at||second.created_at!==comment.created_at||second.body!==comment.body)return deny("event_snapshot_mismatch");
 const proof=checkRelease({workerVerified:true,grant,comment:{...comment,repo:REPO,issue:ISSUE},current,
  evidence:{repo:REPO,sha:request.candidate,base:request.base,ancestor:true,manifestVersion:candidate.version,manifestValid:true,latestRuns},
  now:deps.now(),consumedIds:new Set()});
 if(!proof.ok)return proof;
 // Replay and current grant, base, ownership and active job are rechecked atomically by the RPC.
 const result=await deps.submit({grant_id:proof.grantId,owner_id:proof.ownerId,request_id:String(proof.requestId),
  github_user_id:USER,github_app_id:APP,created_at:comment.created_at,body_sha256:input.body_sha256,run_id:String(claims.run_id),
  base:proof.base,candidate:proof.candidate,version:proof.version,summary:candidate.summary});
 if(!result||result.error||typeof result.id!=="string")return deny(result?.error||"delegation_transition_conflict");
 return {ok:true,job_id:result.id,candidate_sha:proof.candidate};
}
export {exactRuns,verifiedDelegationClaims,hashBody,handleDelegatedRequest,delegatedScope};
