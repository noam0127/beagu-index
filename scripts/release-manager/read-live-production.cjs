'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {compare}=require('../../tests/helpers/release-contract.cjs');
const SHA=/^[a-f0-9]{40}$/;
function validateLive(live,record,readCommit){
 assert.equal(live.environment,'production');assert.match(live.commit,SHA);
 assert.equal(live.commit,record.baseline.sha,'stale candidate: live SHA changed');
 assert.equal(live.version,record.baseline.version,'live version mismatch');
 const previous=readCommit(live.commit);
 assert.equal(live.version,previous.version);assert.equal(live.name,previous.name);
 assert.ok(compare(record.version,live.version)>0);
 return live;
}
async function fetchLive(){
 const url=new URL('https://baeguindex.com/release-info.json');
 url.searchParams.set('check',process.env.GITHUB_RUN_ID||String(Date.now()));
 const response=await fetch(url,{cache:'no-store',headers:{'Cache-Control':'no-cache'},redirect:'error',signal:AbortSignal.timeout(15000)});
 assert.equal(response.status,200,'live metadata HTTP error');
 const body=await response.text();assert.ok(body.length<=1000000,'metadata too large');return JSON.parse(body);
}
async function main(){
 const record=JSON.parse(fs.readFileSync('scripts/release-manager/candidate-source.json','utf8'));
 const live=await fetchLive();
 validateLive(live,record,sha=>JSON.parse(execFileSync('git',['show',sha+':release-info.json'],{encoding:'utf8'})));
 const out=process.argv[2];assert.ok(out,'output file required');
 fs.writeFileSync(out,JSON.stringify(live)+'\n',{mode:0o600});
 console.log('PASS read-only live production',live.version,live.commit);
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={validateLive,fetchLive};
