'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const retired=require('./helpers/retired-test-paths-v122.json');
const tracked=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
assert.equal(new Set(retired).size,retired.length);
assert.equal(retired.length,50);
for(const p of retired)assert.ok(!fs.existsSync(p)&&!tracked.includes(p),'retired test remains: '+p);
const targets=new Set(retired.map(p=>path.basename(p)));
const candidates=tracked.filter(p=>/^(?:tests\/|scripts\/|\.github\/workflows\/)/.test(p)&&/\.(?:cjs|mjs|js|py|sql|yml|yaml)$/.test(p)&&p!=='tests/v122-retired-test-dependencies.cjs');
const findings=[];
for(const p of candidates){
 const src=fs.readFileSync(p,'utf8');
 for(const name of targets){
  if(!src.includes(name))continue;
  // Controller invokes these checks only inside the historical pre-v1.21 archive branch.
  if(p==='.github/workflows/beagu-release-controller.yml'&&['test-class-diary-progress.cjs','test-class-diary-play-page.cjs','test-class-diary-semester.cjs'].includes(name)&&src.includes('Version-aware archive contract.')&&src.includes('if [ "$retired" = yes ]; then'))continue;
  // Packaging retains only version-gated legacy assertions, never invokes the retired test.
  if(p==='tests/site-release-packaging.py'&&name==='test-class-diary-progress.cjs'&&src.includes(">= (1,22,0):")){
   const matches=src.split('\n').filter(l=>l.includes(name)).map(l=>l.trim());
   if(matches.length===2&&matches.every(l=>l==="assert (root/'scripts/"+name+"').is_file(), 'historical source retained'"||l==="assert (worker.OUTPUT / 'scripts/"+name+"').is_file(), 'legacy controller checks retained'"))continue;
  }
  findings.push(p+': '+name);
 }
}
assert.deepEqual(findings,[],'remaining references to retired test files');
console.log('PASS 50 retired test/build files absent, dependency scan across '+candidates.length+' tracked test/script/workflow files; historical publisher retained');
