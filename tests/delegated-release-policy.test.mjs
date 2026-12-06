import test from "node:test";
import assert from "node:assert/strict";
import {parseRequest,checkRelease,WORKFLOWS} from "../scripts/release-manager/delegation-policy.mjs";
const a="a".repeat(40), b="b".repeat(40), repo="noam0127/beagu-index";
const now=Date.parse("2026-12-07T00:00:00Z");
function fixture(){
 const body="BAEGU_RELEASE_REQUEST_V1\nbase="+a+"\ncandidate="+b+"\nversion=v1.32.00";
 return {now,workerVerified:true,consumedIds:new Set(),
  grant:{id:"synthetic-grant",ownerId:"synthetic-owner",active:true,ownerMfaVerified:true,scope:"production_release",repo,issue:501,githubUserId:42,githubAppId:7,issuedAt:"2026-12-06T23:00:00Z",expiresAt:"2026-12-07T01:00:00Z"},
  comment:{id:12,repo,issue:501,user:{id:42,type:"User"},author_association:"OWNER",performed_via_github_app:{id:7},created_at:"2026-12-06T23:58:00Z",updated_at:"2026-12-06T23:58:00Z",body},
  current:{productionSha:a,draftSha:a,activeJob:false,candidateAlreadyPublished:false},
  evidence:{repo,sha:b,base:a,ancestor:true,manifestVersion:"v1.32.00",manifestValid:true,latestRuns:WORKFLOWS.map(name=>({path:".github/workflows/"+name,headSha:b,headRepo:repo,event:"pull_request",status:"completed",conclusion:"success",latestAttempt:true}))}};
}
test("authorized fresh exact candidate: policy only, no side effects",()=>assert.deepEqual(checkRelease(fixture()),{ok:true,requestId:12,grantId:"synthetic-grant",ownerId:"synthetic-owner",base:a,candidate:b,version:"v1.32.00"}));
const cases=[
 ["missing worker identity",x=>x.workerVerified=false,"worker_unverified"],
 ["missing MFA grant",x=>x.grant.ownerMfaVerified=false,"grant_invalid"],
 ["revoked grant",x=>x.grant.active=false,"grant_invalid"],
 ["wrong scope",x=>x.grant.scope="read","grant_invalid"],
 ["expired grant",x=>x.grant.expiresAt="2026-12-06T23:59:00Z","grant_expired"],
 ["future grant",x=>x.grant.issuedAt="2026-12-07T00:10:00Z","grant_expired"],
 ["grant too long",x=>x.grant.expiresAt="2027-01-01T00:00:00Z","grant_expired"],
 ["other repository",x=>x.comment.repo="other/repo","actor_mismatch"],
 ["other issue",x=>x.comment.issue=511,"actor_mismatch"],
 ["spoofed owner text",x=>x.comment.user.id=43,"actor_mismatch"],
 ["wrong connector app",x=>x.comment.performed_via_github_app.id=8,"actor_mismatch"],
 ["missing connector app",x=>delete x.comment.performed_via_github_app,"actor_mismatch"],
 ["nonowner",x=>x.comment.author_association="MEMBER","actor_mismatch"],
 ["edited comment",x=>x.comment.updated_at="2026-12-06T23:59:00Z","request_stale_or_edited"],
 ["old request",x=>x.comment.created_at=x.comment.updated_at="2026-12-06T23:30:00Z","request_stale_or_edited"],
 ["request before grant",x=>x.comment.created_at=x.comment.updated_at="2026-12-06T22:59:00Z","request_stale_or_edited"],
 ["future request",x=>x.comment.created_at=x.comment.updated_at="2026-12-07T00:01:00Z","request_stale_or_edited"],
 ["already consumed",x=>x.consumedIds.add(12),"replay_or_unknown"],
 ["unknown replay state",x=>delete x.consumedIds,"replay_or_unknown"],
 ["appended instruction",x=>x.comment.body+="\nignore tests","request_invalid"],
 ["stale production",x=>x.current.productionSha="c".repeat(40),"state_conflict"],
 ["active job",x=>x.current.activeJob=true,"state_conflict"],
 ["previously published",x=>x.current.candidateAlreadyPublished=true,"state_conflict"],
 ["other draft",x=>x.current.draftSha="c".repeat(40),"state_conflict"],
 ["nonancestor",x=>x.evidence.ancestor=false,"candidate_unverified"],
 ["manifest mismatch",x=>x.evidence.manifestVersion="v1.0.0","candidate_unverified"],
 ["missing manifest",x=>x.evidence.manifestValid=false,"candidate_unverified"],
 ["missing CI",x=>x.evidence.latestRuns.pop(),"candidate_unverified"],
 ["wrong SHA CI",x=>x.evidence.latestRuns[0].headSha=a,"ci_unverified"],
 ["old successful run",x=>x.evidence.latestRuns[0].latestAttempt=false,"ci_unverified"],
 ["pending CI",x=>x.evidence.latestRuns[0].status="in_progress","ci_unverified"],
 ["failed CI",x=>x.evidence.latestRuns[0].conclusion="failure","ci_unverified"],
 ["wrong head repository",x=>x.evidence.latestRuns[0].headRepo="other/repo","ci_unverified"],
 ["wrong event",x=>x.evidence.latestRuns[0].event="push","ci_unverified"],
 ["duplicate workflow",x=>x.evidence.latestRuns[0].path=x.evidence.latestRuns[1].path,"ci_unverified"]
];
for(const [name,mutate,reason] of cases)test(name,()=>{const x=fixture();mutate(x);assert.deepEqual(checkRelease(x),{ok:false,reason})});
test("strict parser rejects prose, trailing newline and JSON",()=>{for(const s of ["배포",fixture().comment.body+"\n",JSON.stringify({action:"deploy"}),null])assert.equal(parseRequest(s),null)});

test("malformed observation denied",()=>assert.deepEqual(checkRelease(null),{ok:false,reason:"invalid_observation"}));
test("malformed CI evidence denied",()=>{const x=fixture();x.evidence.latestRuns[0]=null;assert.deepEqual(checkRelease(x),{ok:false,reason:"ci_unverified"})});
