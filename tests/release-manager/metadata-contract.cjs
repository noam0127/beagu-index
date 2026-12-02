'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {run,project,encode,sources}=require('../../scripts/release-manager/generate-candidate-metadata.cjs');
const {validateLive}=require('../../scripts/release-manager/read-live-production.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const record=run(process.cwd(),'--check');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'beagu-metadata-'));
try{
 for(const p of [...sources,'scripts/release-manager/candidate-source.json',...record.tests.map(t=>'.github/workflows/'+t)]){const target=path.join(root,p);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(p,target);}
 const write=(p,d)=>fs.writeFileSync(path.join(root,p),encode(d));
 const reread=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
 const manifest=reread('release-candidate.json'),info=reread('release-info.json'),roadmap=reread('development-roadmap.json');
 assert.equal(run(root,'--check').version,record.version);
 write('release-candidate.json',{...manifest,summary:'tampered'});assert.throws(()=>run(root,'--check'));run(root,'--write');run(root,'--check');
 write('release-info.json',{...info,name:'tampered'});assert.throws(()=>run(root,'--check'));run(root,'--write');
 write('development-roadmap.json',{...roadmap,versions:[...roadmap.versions,roadmap.versions.at(-1)]});assert.throws(()=>run(root,'--check'));write('development-roadmap.json',roadmap);
 const next={...record,version:'v9.99.98',name:'가상 후속 코트',summary:'가상 후속 코트 · 테스트',branch:'release/synthetic',baseline:{version:record.version,sha:'a'.repeat(40)}};
 const generated=project(root,next);assert.equal(generated['release-info.json'].version,next.version);assert.equal(generated['release-candidate.json'].summary,next.summary);assert.deepEqual(generated['development-roadmap.json'].versions.slice(0,-1),roadmap.versions);
 assert.throws(()=>project(root,{...next,version:record.version}));assert.throws(()=>project(root,{...next,baseline:{...next.baseline,sha:'invalid'}}));
 const live={environment:'production',commit:record.baseline.sha,version:record.baseline.version,name:'previous'};
 const commit=()=>({version:live.version,name:live.name});assert.equal(validateLive(live,record,commit).commit,record.baseline.sha);
 for(const bad of [{...live,commit:'b'.repeat(40)},{...live,version:'v1.0.0'},{...live,environment:'candidate'},{...live,name:'wrong'}])assert.throws(()=>validateLive(bad,record,commit));
 console.log('PASS metadata generation, idempotence, drift rejection, future candidate, duplicate/stale version and live baseline negative cases');
}finally{fs.rmSync(root,{recursive:true,force:true});}
