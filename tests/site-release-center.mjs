import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=path=>readFileSync(path,"utf8");

test("release center preserves production controls and retires stage UI when requested",()=>{
 const html=source("admin-updates.html");
 const retired=source("index.html").includes("beagu-minimal-home");
 const stageIds=["releaseStageApply","releaseStageRollback","releaseStageHistory","releaseStageVersion","releaseStageSha"];
 if(retired)for(const id of stageIds)assert.ok(!html.includes('id="'+id+'"'),id+" must be absent");
 for(const id of [...(retired?[]:stageIds.slice(0,3)),"releaseProdApply",
  "releaseProdRollback","releaseProdHistory",
  "releaseVersionInput","releaseCandidateSha","releaseSummaryInput","releaseDraftForm","releaseQueueText"]){
  assert.ok(html.includes('id="'+id+'"'),id);
 }
 assert.match(source("admin.html"),/admin-updates\.html/);
});

test("controls are wired to server, not just decorative",()=>{
 const js=source("js/beagu-admin-updates-v1.js");
 for(const action of ["stage_apply","stage_rollback","prod_apply","prod_rollback",
   "register_direct","status","confirmed_direct","prod_direct_apply","expected_production_sha"])assert.ok(js.includes(action),action);
 assert.match(js,/\.textContent\s*=/);
 assert.doesNotMatch(js,/innerHTML\s*=/);
});

test("private release queue has RLS and only service role access",()=>{
 const sql=source("supabase/migrations/20261121_site_release_manager.sql");
 assert.match(sql,/alter table public\.beagu_site_release_state_v1 enable row level security/i);
 assert.match(sql,/alter table public\.beagu_site_release_jobs_v1 enable row level security/i);
 assert.match(sql,/alter table public\.beagu_site_release_history_v1 enable row level security/i);
 assert.match(sql,/revoke all on public\.beagu_site_release_state_v1/i);
 assert.match(sql,/from public, anon, authenticated/i);
 assert.match(sql,/one_active_job/i);
});

test("server checks admin session and signed GitHub OIDC identity",()=>{
 const edge=source("supabase/functions/beagu-release-manager-v1/index.ts");
 for(const p of ["getUser(token)","beagu_admin_accounts","beagu_admin_active_mfa_session",
  "aal2","owner","jwtVerify","createRemoteJWKSet","workflow_ref",
  "beagu-release-worker","worker_next","worker_complete","worker_fail",
  "direct_candidate_stale","direct_ci_required","direct_confirmation_required","confirmed_direct","direct_route_required","staging_route_retired"]){
  assert.ok(edge.includes(p),p);
 }
 assert.match(edge,/payload\.ref==="refs\/heads\/main"/);
 assert.match(edge,/payload\.repository===repo/);
});

test("the old workflow may no longer deploy main automatically",()=>{
 const legacy=source(".github/workflows/deploy-github-pages-direct.yml");
 assert.doesNotMatch(legacy,/\bpush:/);
 assert.match(legacy,/if: \$\{\{ false \}\}/);
 const release=source(".github/workflows/beagu-release-controller.yml");
 assert.match(release,/cron: '\*\/5 \* \* \* \*'/);
 assert.match(release,/id-token: write/);
 assert.match(release,/fetch-depth: 0/);
 assert.match(release,/actions\/deploy-pages@v4/);
});

test("anonymous admin commands are denied by actual isolated server source",async()=>{
 const {stripTypeScriptTypes}=await import("node:module");
 const {runInNewContext}=await import("node:vm");
 let handler;const unexpected=[];
 const blocked=()=>{unexpected.push("unexpected privileged dependency");throw Error("isolated test forbids network and database");};
 const raw=source("supabase/functions/beagu-release-manager-v1/index.ts");
 const js=stripTypeScriptTypes(raw.replace(/^import[^\n]*;\s*$/gm,""),{mode:"strip"});
 runInNewContext(js,{Deno:{env:{get:()=>""},serve:fn=>{handler=fn}},createClient:()=>({rpc:blocked,from:blocked,auth:{getUser:blocked}}),createRemoteJWKSet:()=>blocked,jwtVerify:blocked,fetch:blocked,URL,Request,Response,Headers,AbortSignal,atob,console});
 assert.equal(typeof handler,"function");
 for(const action of ["status","stage_apply","prod_apply","prod_rollback","register_direct","prod_direct_apply"]){
  const res=await handler(new Request("https://fixture.invalid",{method:"POST",headers:{"Content-Type":"application/json","Origin":"https://baeguindex.com"},body:JSON.stringify({action,version:"1.0.0",summary:"fixture"})}));
  assert.equal(res.status,401,action);
  assert.equal((await res.json()).error,"authentication_required");
 }
 assert.deepEqual(unexpected,[]);
});

test("one click candidate proof rejects missing or failed latest CI, mismatched repository and stale ancestry",async()=>{
 const js=source("js/beagu-admin-updates-v1.js");
 const html=source("admin-updates.html");
 for(const id of ["releaseQuickSha","releaseQuickCheck","releaseQuickDiscover","releaseQuickChoices","releaseQuickPreview","releaseQuickApply"])assert.ok(html.includes('id="'+id+'"'),id);
 const begin=js.indexOf(" const githubRepo="),end=js.indexOf(" function quickPaint()",begin);
 assert.ok(begin>=0&&end>begin);
 const SHA=/^[0-9a-f]{40}$/,sha="a".repeat(40),base="b".repeat(40),repo="noam0127/beagu-index";
 let mode="ok",runs,comparison={status:"ahead",merge_base_commit:{sha:base},files:[{filename:"index.html"}]};
 const sourceText=js.slice(begin,end);
 const fn=new Function("SHA","fetch","AbortSignal",sourceText+";return {checkedRuns,readQuickCandidate,expectedCI};");
 const fixture=fn(SHA,async(url,options)=>{
  assert.equal(options.credentials,"omit");assert.equal(Object.hasOwn(options.headers,"Authorization"),false);
  let data=url.includes("/actions/runs?")?{total_count:runs.length,workflow_runs:runs}:url.includes("/compare/")?comparison:{version:"v1.13.02",summary:"원클릭 코트"};
  return {ok:true,json:async()=>data};
 },AbortSignal);
 runs=[...fixture.expectedCI].map((name,i)=>({id:i+1,run_attempt:1,head_sha:sha,head_repository:{full_name:repo},event:"pull_request",name,status:"completed",conclusion:"success",path:name==="Clean release code-only validation"?".github/workflows/clean-release-validation.yml":".github/workflows/other.yml"}));
 assert.equal((await fixture.readQuickCandidate(sha,base)).count,24);
 assert.throws(()=>fixture.checkedRuns({total_count:runs.length+1,workflow_runs:runs},sha));
 const failed={...runs[0],id:100,conclusion:"failure"};
 assert.throws(()=>fixture.checkedRuns({total_count:runs.length+1,workflow_runs:[...runs,failed]},sha));
 assert.throws(()=>fixture.checkedRuns({total_count:runs.length-1,workflow_runs:runs.slice(1)},sha));
 assert.throws(()=>fixture.checkedRuns({total_count:runs.length,workflow_runs:runs.map(r=>({...r,head_repository:{full_name:"other/repo"}}))},sha));
 comparison={...comparison,status:"diverged"};await assert.rejects(fixture.readQuickCandidate(sha,base));
 const start=js.indexOf(" async function applyQuick()"),stop=js.indexOf(" let draftEditing=",start);
 const apply=js.slice(start,stop);
 assert.ok(apply.includes("window.confirm("));assert.ok(apply.indexOf("window.confirm(")<apply.indexOf('request("register_direct"'));
 assert.ok(apply.indexOf('request("register_direct"')<apply.indexOf('request("prod_direct_apply"'));
 assert.match(apply,/expected_production_sha:c\.base,confirmed_direct:true/);
});
