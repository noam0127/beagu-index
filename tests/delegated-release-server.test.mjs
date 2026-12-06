import test from "node:test";
import assert from "node:assert/strict";
import {WORKFLOWS} from "../supabase/functions/beagu-release-manager-v1/delegation-policy.mjs";
import {exactRuns,verifiedDelegationClaims,hashBody,handleDelegatedRequest,delegatedScope} from "../supabase/functions/beagu-release-manager-v1/delegation-server.mjs";
const base="a".repeat(40),candidate="b".repeat(40),repo="noam0127/beagu-index";
const now=Date.parse("2026-12-07T00:00:00Z"), user=128855058, app=1144995;
function fixture(){
 const comment={id:12,issue_url:"https://api.github.com/repos/"+repo+"/issues/501",user:{id:user,type:"User"},author_association:"OWNER",performed_via_github_app:{id:app},created_at:"2026-12-06T23:58:00Z",updated_at:"2026-12-06T23:58:00Z",body:"BAEGU_RELEASE_REQUEST_V1\nbase="+base+"\ncandidate="+candidate+"\nversion=v1.32.00"};
 const grant={id:"synthetic-grant",ownerId:"synthetic-owner",active:true,ownerMfaVerified:true,scope:"production_release",repo,issue:501,githubUserId:user,githubAppId:app,issuedAt:"2026-12-06T23:00:00Z",expiresAt:"2026-12-07T01:00:00Z"};
 const claims={repository:repo,ref:"refs/heads/main",workflow_ref:repo+"/.github/workflows/beagu-release-controller.yml@refs/heads/main",event_name:"issue_comment",actor_id:String(user),run_attempt:"1",runner_environment:"github-hosted",run_id:"17"};
 const runs={total_count:6,workflow_runs:WORKFLOWS.map((name,i)=>({id:i+1,path:".github/workflows/"+name,head_sha:candidate,head_repository:{full_name:repo},run_number:1,run_attempt:1,event:"pull_request",status:"completed",conclusion:"success"}))};
 const current={productionSha:base,draftSha:base,activeJob:false,candidateAlreadyPublished:false};
 const state={comment,grant,claims,runs,current,candidate:{version:"v1.32.00",summary:"synthetic release",scopeFiles:["index.html","styles/theme.css"]},submits:[],result:{id:"synthetic-job"},reads:0};
 state.deps={now:()=>now,readGrant:async()=>state.grant,current:async()=>state.current,directCandidate:async()=>state.candidate,
  github:async path=>{if(path.startsWith("/actions/runs?"))return state.runs;state.reads++;return state.reads===2&&state.second?state.second:state.comment;},
  submit:async payload=>{state.submits.push(payload);return state.result;}};
 return state;
}
async function run(x,hash){
 return handleDelegatedRequest({comment_id:12,body_sha256:hash??await hashBody(x.comment.body)},x.claims,x.deps);
}
test("real SHA-256 reference vector",async()=>assert.equal(await hashBody("abc"),"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"));
test("verified event reaches transaction once",async()=>{const x=fixture();const r=await run(x);assert.equal(r.ok,true);assert.equal(r.job_id,"synthetic-job");assert.equal(x.submits.length,1);assert.equal(x.submits[0].base,base);assert.equal(x.submits[0].candidate,candidate);});
const cases=[
 ["wrong signed event",x=>x.claims.event_name="push","worker_unverified"],
 ["wrong signed actor",x=>x.claims.actor_id="42","worker_unverified"],
 ["rerun denied",x=>x.claims.run_attempt="2","worker_unverified"],
 ["wrong runner",x=>x.claims.runner_environment="self-hosted","worker_unverified"],
 ["inactive grant",x=>x.grant.active=false,"delegation_inactive"],
 ["wrong issue",x=>x.comment.issue_url+="1","event_snapshot_mismatch"],
 ["wrong app",x=>x.comment.performed_via_github_app.id=42,"event_snapshot_mismatch"],
 ["wrong user",x=>x.comment.user.id=42,"event_snapshot_mismatch"],
 ["different snapshot",x=>x.second={...x.comment,body:"edited"},"event_snapshot_mismatch"],
 ["stale baseline",x=>x.current.productionSha="c".repeat(40),"state_conflict"],
 ["active job",x=>x.current.activeJob=true,"state_conflict"],
 ["scope blocks release manager",x=>x.candidate.scopeFiles=["scripts/release-manager/worker.py"],"delegation_scope_denied"],
 ["scope blocks CI edit",x=>x.candidate.scopeFiles=[".github/workflows/clean-release-validation.yml"],"delegation_scope_denied"],
 ["scope blocks renamed backend file",x=>x.candidate.scopeFiles=["index.html","supabase/functions/old/index.ts"],"delegation_scope_denied"],
 ["scope requires known files",x=>delete x.candidate.scopeFiles,"delegation_scope_denied"],
 ["candidate gate rejects",x=>x.candidate={error:"direct_ci_required"},"candidate_unverified"],
 ["incomplete runs page",x=>x.runs.total_count=7,"ci_unverified"],
 ["newer failure overrides old success",x=>{x.runs.workflow_runs.push({...x.runs.workflow_runs[0],id:7,run_number:2,conclusion:"failure"});x.runs.total_count=7;},"ci_unverified"],
 ["already deployed candidate",x=>x.current.candidateAlreadyPublished=true,"state_conflict"],
 ["expired grant",x=>x.grant.expiresAt="2026-12-06T23:59:00Z","grant_expired"]
];
for(const [name,mutate,reason] of cases)test(name,async()=>{const x=fixture();mutate(x);const r=await run(x);assert.equal(r.ok,false);assert.equal(r.reason,reason);assert.equal(x.submits.length,0);});
test("event body hash mismatch denied",async()=>{const x=fixture();const r=await run(x,"0".repeat(64));assert.equal(r.reason,"event_snapshot_mismatch");assert.equal(x.submits.length,0);});
test("atomic replay check denies without dispatch",async()=>{const x=fixture();x.result={error:"delegation_request_consumed"};const r=await run(x);assert.equal(r.reason,"delegation_request_consumed");assert.equal(x.submits.length,1);});
test("atomic revocation race denies",async()=>{const x=fixture();x.result={error:"delegation_inactive"};const r=await run(x);assert.equal(r.reason,"delegation_inactive");assert.equal(x.submits.length,1);});
test("latest exact run attempt used",()=>{const x=fixture();x.runs.workflow_runs.push({...x.runs.workflow_runs[0],id:7,run_attempt:2,conclusion:"failure"});x.runs.total_count=7;assert.equal(exactRuns(x.runs,candidate)[0].conclusion,"failure");});

test("scope accepts routine website metadata",()=>assert.equal(delegatedScope(["index.html","scripts/release-manager/candidate-source.json"]),true));
test("scope rejects ambiguous paths",()=>{for(const f of ["../index.html","a//b","/index.html","a\\b",""])assert.equal(delegatedScope([f]),false)});
