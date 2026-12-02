'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {validateCandidate,compare}=require('../../tests/helpers/release-contract.cjs');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:20*1024*1024}).trim();
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const info=validateCandidate(),entry=read('development-roadmap.json').versions.find(v=>v.version===info.version);
assert.match(entry.baseline_sha,/^[0-9a-f]{40}$/);
const live=read(process.argv[2]);
assert.equal(live.environment,'production');assert.match(live.commit,/^[0-9a-f]{40}$/);
assert.equal(live.commit,entry.baseline_sha,'stale candidate: production SHA differs from planned baseline');
const previous=JSON.parse(git('show',live.commit+':release-info.json'));
assert.equal(live.version,previous.version);assert.equal(live.name,previous.name);
assert.ok(compare(info.version,live.version)>0,'candidate version must advance');
assert.ok(entry.dependencies.includes(live.version),'missing predecessor dependency');
const head=git('rev-parse','HEAD');assert.notEqual(head,live.commit);
execFileSync('git',['merge-base','--is-ancestor',live.commit,head]);
const changed=git('diff','--name-only',live.commit,head).split('\n').filter(Boolean);
assert.ok(changed.length>0&&changed.length<300,'candidate diff exceeds registration bounds');
if(entry.scope_type==='verification-only'){
 const allowed=/^(tests\/|\.github\/workflows\/|scripts\/release-manager\/|docs\/releases\/|release-info\.json$|release-candidate\.json$|development-roadmap\.json$)/;
 for(const file of changed)assert.match(file,allowed,'unexpected production change: '+file);
}
console.log('PASS live baseline, version, predecessor, ancestry, diff and scope',JSON.stringify({version:info.version,sha:head,baseline:live.commit,changed:changed.length}));
