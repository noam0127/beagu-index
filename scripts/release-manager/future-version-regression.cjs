'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {validateCandidate,hasFeature,MILESTONES,compare}=require('../../tests/helpers/release-contract.cjs');
const tests=[
  "tests/2026-approved-search-refresh.mjs",
  "tests/2026-lv2-immediate.mjs",
  "tests/2026-level-final-approval-ui.cjs",
  "tests/2026-lv2-n1-policy-ui.mjs",
  "tests/survey-disclosure-v11122.cjs",
  "tests/2026-lv2-school-first-v1.mjs",
  "tests/2026-home-ranking-daily.mjs",
  "tests/ai-open-court-v11211.mjs",
  "tests/v11119-court-tidy.mjs",
  "tests/v11407-editorial-release.mjs",
  "tests/v11405-transfer-court.cjs",
  "tests/v11406-communication-court.cjs",
  "tests/playback-contract.cjs",
  "tests/2026-public-revalidation-fail-closed.mjs",
  "tests/participation-code-unified.mjs",
  "tests/v11401-discovery.mjs",
  "tests/v11500-harmonious-navigation.mjs"
];
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'beagu-future-')),root=path.join(temp,'repo');
const future='v9.99.97',name='미래 버전 격리 검증';
assert.ok(compare(future,validateCandidate().version)>0);
for(const key of Object.keys(MILESTONES))assert.equal(hasFeature(key,future),true,key);
assert.equal(hasFeature('manualEditionLv2','v1.12.08'),false);
assert.equal(hasFeature('representativePrivacy','v1.12.09.2'),false);
assert.throws(()=>hasFeature('unknown',future));assert.throws(()=>compare('not-a-version',future));
try{
 execFileSync('git',['worktree','add','--detach',root,'HEAD'],{stdio:'inherit'});
 const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
 const write=(p,d)=>fs.writeFileSync(path.join(root,p),JSON.stringify(d,null,2)+'\n');
 const info=read('release-info.json'),candidate=read('release-candidate.json'),roadmap=read('development-roadmap.json');
 const prev=roadmap.versions.find(x=>x.version===info.version);assert.ok(prev);
 assert.ok(!roadmap.versions.some(x=>x.version===future));
 info.version=future;info.name=name;candidate.version=future;
 roadmap.versions.push({...prev,order:Math.max(...roadmap.versions.map(x=>x.order))+1,version:future,name,dependencies:[prev.version]});
 write('release-info.json',info);write('release-candidate.json',candidate);write('development-roadmap.json',roadmap);
 assert.equal(validateCandidate(root).version,future);
 write('release-candidate.json',{...candidate,version:'v9.99.98'});assert.throws(()=>validateCandidate(root));write('release-candidate.json',candidate);
 write('release-info.json',{...info,name:'mismatch'});assert.throws(()=>validateCandidate(root));write('release-info.json',info);
 for(const test of tests){console.log('FUTURE',test);execFileSync(process.execPath,[test],{cwd:root,stdio:'inherit',timeout:60000});}
 console.log('PASS isolated future release regression',future,tests.length);
}finally{
 if(fs.existsSync(root))execFileSync('git',['worktree','remove','--force',root],{stdio:'inherit'});
 fs.rmSync(temp,{recursive:true,force:true});
}
