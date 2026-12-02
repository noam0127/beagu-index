'use strict';
const assert=require('node:assert/strict');
const {policy,evaluate,registrationReport}=require('../../scripts/release-manager/ci-readiness.cjs');
const sha='a'.repeat(40),base='b'.repeat(40);
const entries=[...policy.required,...policy.supplemental,policy.reporter];
const fixture=()=>entries.map((x,i)=>({...x,id:i+1,run_attempt:1,head_sha:sha,head_repository:{full_name:policy.repository},event:'pull_request',status:'completed',conclusion:'success'}));
const result=r=>evaluate({total_count:r.length,workflow_runs:r},sha);
const report=(ci,over={})=>registrationReport({sha,base,version:'v9.99.97',name:'fixture',ci,metadataPassed:true,ancestryPassed:true,...over});
let r=fixture();assert.equal(result(r).ready,true);assert.equal(report(result(r)).updateUrl,'https://baeguindex.com/admin-updates.html#candidate='+sha);
assert.equal(report(result(r),{metadataPassed:false}).updateUrl,null);assert.equal(report(result(r),{ancestryPassed:false}).eligible,false);
assert.throws(()=>report(result(r),{sha:base}));
for(const [patch,state] of [[{status:'queued',conclusion:null},'pending'],[{status:'completed',conclusion:'failure'},'failed'],[{status:'completed',conclusion:'cancelled'},'failed'],[{status:'completed',conclusion:'skipped'},'skipped'],[{status:'completed',conclusion:'neutral'},'skipped'],[{name:'fake'},'identity_mismatch']]){
 r=fixture();Object.assign(r[0],patch);const ci=result(r);assert.equal(ci.counts[state],1);assert.equal(report(ci).eligible,false);assert.equal(report(ci).updateUrl,null);
}
for(const patch of [{head_sha:base},{head_repository:{full_name:'other/repo'}},{event:'push'}]){r=fixture();Object.assign(r[0],patch);assert.equal(result(r).counts.missing,1);}
r=fixture();r.pop();assert.equal(result(r).counts.missing,1);assert.equal(report(result(r)).updateUrl,null);
r=fixture();r.push({...r[0],id:1000,conclusion:'failure'});assert.equal(result(r).counts.failed,1);
r.push({...r.at(-1),run_attempt:2,conclusion:'success'});assert.equal(result(r).ready,true);
r=fixture();r.push({...r[0],id:1001,path:'.github/workflows/unexpected.yml'});assert.equal(result(r).counts.unexpected,1);
assert.throws(()=>evaluate({total_count:1000,workflow_runs:fixture()},sha));
r=fixture();const self=r.at(-1);self.status='in_progress';self.conclusion=null;
const ci=evaluate({total_count:r.length,workflow_runs:r},sha,{reporterRunId:self.id});
assert.equal(ci.upstreamReady,true);assert.equal(ci.ready,false);
const pending=report(ci);assert.equal(pending.updateUrl,null);assert.equal(pending.eligible,false);assert.ok(pending.conditionalPreviewUrl);
assert.equal(result(r).counts.pending,1);assert.equal(report(result(r)).updateUrl,null);
r[0].conclusion='failure';assert.equal(evaluate({total_count:r.length,workflow_runs:r},sha,{reporterRunId:self.id}).upstreamReady,false);
for(const extra of policy.supplemental){
 const index=entries.findIndex(e=>e.path===extra.path);
 for(const patch of [{status:'queued',conclusion:null},{conclusion:'failure'},{conclusion:'skipped'},{name:'spoof'}]){
  r=fixture();Object.assign(r[index],patch);assert.equal(result(r).ready,false);assert.equal(report(result(r)).updateUrl,null);
 }
 r=fixture();r.splice(index,1);assert.equal(result(r).counts.missing,1);assert.equal(result(r).ready,false);
}
r=fixture();assert.equal(result(r).requiredCount,41);assert.equal(result(r).officialSuccess,41);assert.equal(result(r).supplementalSuccess,7);assert.equal(result(r).counts.success,48);
console.log('PASS CI exact SHA, required identity, latest retry, failure/skipped/missing blocking, partial API rejection, self-pending and conditional preview contract');
