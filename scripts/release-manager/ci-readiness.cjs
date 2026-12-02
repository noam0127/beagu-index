'use strict';
const assert=require('node:assert/strict');
const policy=require('./ci-readiness-policy.json');
const SHA=/^[0-9a-f]{40}$/;
const officialRequired=[...policy.required,policy.reporter];
const allRequired=[...officialRequired,...policy.supplemental];
function checkPolicy(){
 assert.equal(policy.schema,1);assert.equal(policy.repository,'noam0127/beagu-index');
 assert.match(policy.reference_sha,SHA);assert.equal(policy.required.length,40);assert.equal(policy.supplemental.length,7);
 assert.equal(new Set(allRequired.map(x=>x.path)).size,allRequired.length);
 assert.equal(new Set(allRequired.map(x=>x.name)).size,allRequired.length);
 assert.ok(allRequired.every(x=>/^\.github\/workflows\/[a-zA-Z0-9._-]+\.yml$/.test(x.path)));
 assert.ok(policy.required.some(x=>x.path===policy.official_path&&x.name==='Clean release code-only validation'));
}
checkPolicy();
function evaluate(data,sha,{reporterRunId}={}){
 assert.match(sha,SHA);assert.ok(Array.isArray(data?.workflow_runs));
 assert.ok(Number.isInteger(data.total_count)&&data.total_count===data.workflow_runs.length,'incomplete Actions response');
 if(reporterRunId!==undefined)assert.ok(Number.isSafeInteger(reporterRunId)&&reporterRunId>0);
 const required=new Map(allRequired.map(x=>[x.path,x.name]));
 const latest=new Map();
 for(const run of data.workflow_runs){
  if(run.head_sha!==sha||run.head_repository?.full_name!==policy.repository||run.event!=='pull_request')continue;
  assert.equal(typeof run.name,'string');assert.equal(typeof run.path,'string');
  assert.ok(Number.isSafeInteger(run.id)&&run.id>0&&Number.isSafeInteger(run.run_attempt)&&run.run_attempt>0,'invalid run identity');
  const prior=latest.get(run.path);
  if(!prior||run.id>prior.id||(run.id===prior.id&&run.run_attempt>prior.run_attempt))latest.set(run.path,run);
 }
 const rows=[];
 const paths=new Set([...required.keys(),...latest.keys()]);
 for(const path of [...paths].sort()){
  const run=latest.get(path),expected=required.get(path);
  if(path===policy.reporter.path&&reporterRunId!==undefined&&run?.id===reporterRunId&&run?.name===policy.reporter.name&&run?.status==='in_progress'){
   rows.push({path,name:expected,required:true,state:'self_pending',id:run.id,attempt:run.run_attempt});continue;
  }
  if(!run){rows.push({path,name:expected,required:true,state:'missing'});continue;}
  let state;
  if(expected&&run.name!==expected)state='identity_mismatch';
  else if(!expected)state='unexpected';
  else if(run.status!=='completed')state='pending';
  else if(run.conclusion==='success')state='success';
  else if(run.conclusion==='skipped'||run.conclusion==='neutral')state='skipped';
  else state='failed';
  rows.push({path,name:run.name,required:!!expected,state,id:run.id,attempt:run.run_attempt,status:run.status,conclusion:run.conclusion});
 }
 const counts={success:0,pending:0,missing:0,failed:0,skipped:0,unexpected:0,identity_mismatch:0,self_pending:0};
 for(const row of rows)counts[row.state]++;
 const hardBlock=counts.failed+counts.skipped+counts.unexpected+counts.identity_mismatch>0;
 const ready=rows.length===allRequired.length&&counts.success===allRequired.length;
 const upstreamReady=reporterRunId!==undefined&&rows.length===allRequired.length&&counts.success===allRequired.length-1&&counts.self_pending===1;
 const successFor=entries=>entries.filter(e=>rows.some(r=>r.path===e.path&&r.state==='success')).length;
 return {sha,requiredCount:officialRequired.length,upstreamRequired:policy.required.length,supplementalRequired:policy.supplemental.length,officialSuccess:successFor(officialRequired),supplementalSuccess:successFor(policy.supplemental),counts,rows,hardBlock,ready,upstreamReady};
}
function registrationReport({sha,base,version,name,ci,metadataPassed,ancestryPassed}){
 assert.match(sha,SHA);assert.match(base,SHA);assert.notEqual(sha,base);
 assert.match(version,/^v\d+\.\d+\.\d+(?:\.\d+)?$/);
 assert.equal(typeof name,'string');assert.ok(name.trim());
 assert.equal(ci.sha,sha,'CI SHA mismatch');
 const safe=metadataPassed===true&&ancestryPassed===true;
 const eligible=safe&&ci.ready===true;
 const upstreamReady=safe&&ci.upstreamReady===true;
 const preview='https://baeguindex.com/admin-updates.html#candidate='+sha;
 return {schema:1,version,name,sha,base,eligible,upstreamReady,status:eligible?'ELIGIBLE':upstreamReady?'AWAIT_REPORTER_SUCCESS':'BLOCKED_OR_PENDING',updateUrl:eligible?preview:null,conditionalPreviewUrl:upstreamReady?preview:null,ci,checks:{metadata:metadataPassed===true,ancestry:ancestryPassed===true},note:'Read-only verification; authenticated administrator must recheck and approve before registering or applying.'};
}
module.exports={policy,evaluate,registrationReport};
