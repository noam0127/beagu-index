// DEV-0591. Static contract and synthetic interleavings ONLY.
// This is not a PostgreSQL, Edge, authorization or production integration test.
// Run: node scripts/test-referral-policy-atomic-v1.cjs
const assert=require('node:assert/strict');
const fs=require('node:fs');
const sql=fs.readFileSync('docs/referral-policy-atomic-v1-candidate.sql','utf8').replace(/^\s*--.*$/gm,'');
let checks=0;
const check=(ok,label)=>{assert.ok(ok,label);checks++;};
const ordered=(...terms)=>terms.every((t,i)=>sql.indexOf(t)>=0&&(i===0||sql.indexOf(t)>sql.indexOf(terms[i-1])));
check(/security invoker set search_path = ''/.test(sql),'invoker and fixed search path');
check(/pg_try_advisory_xact_lock_shared\(11600001::bigint\)/.test(sql),'same existing writer lock');
check(ordered("current_setting('transaction_isolation')","pg_try_advisory_xact_lock_shared","select revision, config","latest_revision is distinct from p_expected_revision","bound := public.beagu_issue_challenge_identity_bound","enrollment := public.beagu_referral_enroll","short_code := public.beagu_referral_short_issue"),'fresh policy checks before every mutating RPC');
check(sql.includes("raise exception 'policy transition busy' using errcode='55P03'"),'lock conflict is retryable');
check(sql.includes("return pg_catalog.jsonb_build_object('decision','policy_changed')"),'stale policy returns without mutation');
check(sql.includes("cfg->>'surveyUrl' is distinct from p_expected_survey_url"),'exact alias match');
check(sql.includes("return pg_catalog.jsonb_build_object('decision','inactive')"),'inactive returns without mutation');
check(sql.includes("bound->>'identity_code' is distinct from p_identity_code"),'existing ownership check');
check(sql.includes("short_code !~ '^[A-Za-z0-9_-]{8}$'"),'short code validation');
check(/from public,anon,authenticated;/.test(sql)&&/to service_role;/.test(sql),'service-role-only grants');
check(!/exception\s+when/i.test(sql),'no partial-transaction catch');
check(!/https?:\/\//.test(sql),'no literal form URLs');

// Model the transaction contract using entirely synthetic state. It cannot
// establish PostgreSQL snapshot or lock behavior; that needs disposable DB tests.
function issue(s,expected,alias,fail){
  if(s.writerHeld)return 'retry';
  if(s.revision!==expected)return 'changed';
  if(!s.open||s.alias!==alias)return 'inactive';
  if(fail)return 'rolled_back';
  const old=s.code;
  s.claim=true;s.profile=true;s.code=old||'TEST0001';
  return 'issued';
}
const base=()=>({revision:1,open:true,alias:'synthetic-form',claim:false,profile:false,code:null,credit:0,writerHeld:false});
const close=s=>{s.revision++;s.open=false;};
const snapshot=s=>JSON.stringify([s.claim,s.profile,s.code,s.credit]);
let s=base();close(s);let before=snapshot(s);check(issue(s,1,s.alias)==='changed'&&snapshot(s)===before,'close before stale issuer');
s=base();s.writerHeld=true;before=snapshot(s);check(issue(s,1,s.alias)==='retry'&&snapshot(s)===before,'exclusive policy lock held');
s=base();close(s);before=snapshot(s);check(issue(s,2,s.alias)==='inactive'&&snapshot(s)===before,'closed current revision');
s=base();before=snapshot(s);check(issue(s,1,'another-form')==='inactive'&&snapshot(s)===before,'alias mismatch');
s=base();before=snapshot(s);check(issue(s,1,s.alias,true)==='rolled_back'&&snapshot(s)===before,'allocation failure rolls back claim/profile');
s=base();check(issue(s,1,s.alias)==='issued','issuer first succeeds');before=snapshot(s);close(s);check(snapshot(s)===before&&issue(s,1,s.alias)==='changed'&&snapshot(s)===before,'later close preserves issued link');
s=base();issue(s,1,s.alias);s.credit=2;before=snapshot(s);check(issue(s,1,s.alias)==='issued'&&snapshot(s)===before,'duplicate issue preserves short code and credit');
s=base();s.revision=2;before=snapshot(s);check(issue(s,1,s.alias)==='changed'&&snapshot(s)===before,'open-to-open revision mismatch');
s=base();close(s);s.revision++;s.open=true;check(issue(s,1,s.alias)==='changed'&&issue(s,3,s.alias)==='issued','reopen requires fresh revision');
console.log('PASS '+checks+' static/synthetic assertions; actual DB concurrency untested');
