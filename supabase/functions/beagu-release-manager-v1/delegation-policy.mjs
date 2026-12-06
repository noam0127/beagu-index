// Pure server-side policy prototype. No credentials, DB writes, network or publishing.
// Inputs are authenticated server observations, never fields accepted from a request body.
const SHA = /^[0-9a-f]{40}$/;
const VERSION = /^v\d+\.\d+\.\d+(?:\.\d+)?$/;
const MAX_AGE_MS = 15 * 60 * 1000;
const MAX_GRANT_MS = 7 * 24 * 60 * 60 * 1000;
const REPO = "noam0127/beagu-index";
const ISSUE = 501;
const WORKFLOWS = Object.freeze([
 "clean-release-validation.yml", "v121-authorization-privacy.yml",
 "v121-school-data.yml", "v121-browser-ui.yml",
 "v121-ai-mcp-publication.yml", "v121-games-challenge.yml"
]);
function parseRequest(body) {
 if (typeof body !== "string" || body.length > 512) return null;
 const m = /^BAEGU_RELEASE_REQUEST_V1\nbase=([0-9a-f]{40})\ncandidate=([0-9a-f]{40})\nversion=(v\d+\.\d+\.\d+(?:\.\d+)?)$/.exec(body);
 return m && m[0] === body ? {base:m[1],candidate:m[2],version:m[3]} : null;
}
function time(value) {
 if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return NaN;
 return Date.parse(value);
}
function checkRelease(input = {}) {
 const deny = reason => ({ok:false,reason});
 if (!input || typeof input !== "object" || Array.isArray(input)) return deny("invalid_observation");
 const {grant, comment, evidence, current, now, consumedIds, workerVerified} = input;
 if(workerVerified !== true) return deny("worker_unverified");
 if(!Number.isFinite(now) || !grant || grant.active !== true || grant.scope !== "production_release" ||
    grant.repo !== REPO || grant.issue !== ISSUE || grant.ownerMfaVerified !== true ||
    !Number.isSafeInteger(grant.githubUserId) || grant.githubUserId <= 0 ||
    !Number.isSafeInteger(grant.githubAppId) || grant.githubAppId <= 0 ||
    typeof grant.ownerId !== "string" || !grant.ownerId ||
    typeof grant.id !== "string" || !grant.id) return deny("grant_invalid");
 const issued=time(grant.issuedAt), expires=time(grant.expiresAt);
 if(!Number.isFinite(issued) || !Number.isFinite(expires) || issued>now || expires<=now ||
    expires<=issued || expires-issued>MAX_GRANT_MS) return deny("grant_expired");
 // Only a fresh, unedited GitHub REST observation from the pinned repo/issue is accepted.
 if(!comment || comment.repo!==REPO || comment.issue!==ISSUE ||
    comment.user?.id!==grant.githubUserId || comment.user?.type!=="User" ||
    comment.author_association!=="OWNER" || comment.performed_via_github_app?.id!==grant.githubAppId ||
    !Number.isSafeInteger(comment.id) || comment.id<=0) return deny("actor_mismatch");
 const created=time(comment.created_at), updated=time(comment.updated_at);
 if(!Number.isFinite(created) || created!==updated || created<=issued ||
    created>now || now-created>MAX_AGE_MS) return deny("request_stale_or_edited");
 if(!(consumedIds instanceof Set) || consumedIds.has(comment.id)) return deny("replay_or_unknown");
 const request=parseRequest(comment.body);
 if(!request || !SHA.test(request.base) || !SHA.test(request.candidate) ||
    !VERSION.test(request.version) || request.base===request.candidate) return deny("request_invalid");
 if(!current || current.activeJob!==false || current.productionSha!==request.base ||
    current.candidateAlreadyPublished!==false ||
    (current.draftSha!==null && current.draftSha!==request.base && current.draftSha!==request.candidate))
   return deny("state_conflict");
 if(!evidence || evidence.repo!==REPO || evidence.sha!==request.candidate ||
    evidence.base!==request.base || evidence.ancestor!==true ||
    evidence.manifestVersion!==request.version || evidence.manifestValid!==true ||
    !Array.isArray(evidence.latestRuns) || evidence.latestRuns.length!==WORKFLOWS.length)
   return deny("candidate_unverified");
 if(evidence.latestRuns.some(run=>!run || typeof run!=="object" || typeof run.path!=="string")) return deny("ci_unverified");
 const byPath=new Map(evidence.latestRuns.map(run=>[run.path,run]));
 if(byPath.size!==WORKFLOWS.length || WORKFLOWS.some(name=>{
    const run=byPath.get(".github/workflows/"+name);
    return !run || run.headSha!==request.candidate || run.headRepo!==REPO ||
      run.event!=="pull_request" || run.status!=="completed" || run.conclusion!=="success" ||
      run.latestAttempt!==true;
 })) return deny("ci_unverified");
 // Policy success is NOT authorization to write a job. Adapter must atomically recheck
 // live grant, replay, queue and base in trusted storage, then use existing approval service.
 return {ok:true,requestId:comment.id,grantId:grant.id,ownerId:grant.ownerId,...request};
}
export {parseRequest,checkRelease,WORKFLOWS};
