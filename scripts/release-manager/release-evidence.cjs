'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const {policy,evaluate,registrationReport}=require('./ci-readiness.cjs');
const {diagnose}=require('./operation-agent.cjs');
const SHA=/^[0-9a-f]{40}$/;
const OFFICIAL=[...policy.required,policy.reporter];
const REQUIRED=[...OFFICIAL,...policy.supplemental];
const FILES=['beagu-release-readiness.json','beagu-operation-audit.json'];
const MANIFEST='beagu-release-evidence.json';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const read=(dir,p)=>fs.readFileSync(path.join(dir,p));
function identity(x){
 assert.equal(x.repository,policy.repository);assert.match(x.sha,SHA);assert.match(x.base,SHA);assert.notEqual(x.sha,x.base);
 assert.match(x.version,/^v\d+\.\d+\.\d+(?:\.\d+)?$/);
 assert.ok(Number.isSafeInteger(x.runId)&&x.runId>0&&Number.isSafeInteger(x.attempt)&&x.attempt>0);
 return x;
}
function validateReports(report,audit,id){
 identity(id);
 assert.equal(report.schema,1);assert.equal(report.sha,id.sha);assert.equal(report.base,id.base);assert.equal(report.version,id.version);
 assert.equal(report.status,'AWAIT_REPORTER_SUCCESS');assert.equal(report.eligible,false);assert.equal(report.upstreamReady,true);
 assert.equal(report.updateUrl,null);assert.equal(report.conditionalPreviewUrl,'https://baeguindex.com/admin-updates.html#candidate='+id.sha);
 assert.deepEqual(report.checks,{metadata:true,ancestry:true});
 const ci=report.ci;assert.equal(ci.sha,id.sha);assert.equal(ci.requiredCount,OFFICIAL.length);assert.equal(ci.upstreamRequired,policy.required.length);
 assert.equal(ci.supplementalRequired,policy.supplemental.length);assert.equal(ci.officialSuccess,policy.required.length);assert.equal(ci.supplementalSuccess,policy.supplemental.length);
 assert.equal(ci.ready,false);assert.equal(ci.upstreamReady,true);assert.equal(ci.hardBlock,false);
 assert.deepEqual(ci.counts,{success:REQUIRED.length-1,pending:0,missing:0,failed:0,skipped:0,unexpected:0,identity_mismatch:0,self_pending:1});
 assert.equal(ci.rows.length,REQUIRED.length);assert.equal(new Set(ci.rows.map(r=>r.path)).size,REQUIRED.length);
 for(const e of REQUIRED){
  const r=ci.rows.find(r=>r.path===e.path);assert.ok(r,'missing evidence row');assert.equal(r.name,e.name);assert.equal(r.required,true);
  assert.ok(Number.isSafeInteger(r.id)&&r.id>0&&Number.isSafeInteger(r.attempt)&&r.attempt>0);
  if(e.path===policy.reporter.path){assert.equal(r.state,'self_pending');assert.equal(r.id,id.runId);assert.equal(r.attempt,id.attempt);}
  else {assert.equal(r.state,'success');assert.equal(r.status,'completed');assert.equal(r.conclusion,'success');}
 }
 assert.equal(audit.schema,1);assert.equal(audit.sha,id.sha);assert.equal(audit.base,id.base);assert.equal(audit.scope,'release/base-pages-v11211-ai-open-court');
 assert.equal(audit.safe,true);assert.equal(audit.status,'CLEAR');
 const counts={self:0,incorporated:0,content_equivalent:0,competing:0,unreconciled:0,unverified:0,external:0};
 assert.ok(Array.isArray(audit.rows));assert.equal(new Set(audit.rows.map(r=>r.number)).size,audit.rows.length);
 for(const r of audit.rows){assert.ok(Object.hasOwn(counts,r.category));assert.match(r.sha,SHA);assert.ok(Number.isSafeInteger(r.number)&&r.number>0);assert.deepEqual(r.unmatchedPaths,[]);counts[r.category]++;if(r.category==='self')assert.equal(r.sha,id.sha);}
 assert.deepEqual(audit.counts,counts);assert.equal(counts.self,1);assert.equal(counts.competing+counts.unreconciled+counts.unverified+counts.external,0);
 assert.deepEqual(report.operationAudit,{status:'CLEAR',counts});assert.deepEqual(report.diagnostics,diagnose(ci));
 return report;
}
function seal(dir,id){
 const bytes=FILES.map(p=>read(dir,p));validateReports(...bytes.map(b=>JSON.parse(b)),id);
 const manifest={schema:1,...identity(id),files:Object.fromEntries(FILES.map((p,i)=>[p,{sha256:hash(bytes[i]),bytes:bytes[i].length}]))};
 fs.writeFileSync(path.join(dir,MANIFEST),JSON.stringify(manifest,null,2)+'\n',{mode:0o600});
 return manifest;
}
function verify(dir,id){
 const m=JSON.parse(read(dir,MANIFEST));assert.equal(m.schema,1);
 for(const k of Object.keys(identity(id)))assert.equal(m[k],id[k],'evidence identity mismatch: '+k);
 assert.deepEqual(Object.keys(m.files).sort(),[...FILES].sort());
 const bytes=FILES.map(p=>read(dir,p));
 for(let i=0;i<FILES.length;i++)assert.deepEqual(m.files[FILES[i]],{sha256:hash(bytes[i]),bytes:bytes[i].length},'evidence byte mismatch: '+FILES[i]);
 return validateReports(...bytes.map(b=>JSON.parse(b)),id);
}
function reconcile(report,id,api){
 const ci=evaluate(api,id.sha);assert.equal(ci.ready,true,'latest CI not all green');
 for(const row of report.ci.rows){
  const current=ci.rows.find(r=>r.path===row.path);assert.ok(current);
  assert.equal(current.id,row.id,'run changed since evidence: '+row.path);
  assert.equal(current.attempt,row.attempt,'attempt changed since evidence: '+row.path);
 }
 return registrationReport({sha:id.sha,base:id.base,version:id.version,name:report.name,ci,metadataPassed:true,ancestryPassed:true});
}
module.exports={seal,verify,reconcile,validateReports,FILES,MANIFEST};
