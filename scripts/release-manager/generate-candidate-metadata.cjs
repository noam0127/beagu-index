'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {compare}=require('../../tests/helpers/release-contract.cjs');
const SHA=/^[a-f0-9]{40}$/;
const sources=['release-info.json','release-candidate.json','development-roadmap.json'];
const read=(root,p)=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const encode=x=>JSON.stringify(x,null,2)+'\n';
function project(root,record){
 const {version,name,summary,branch,baseline,scope_type,tests}=record;
 assert.equal(record.schema,1);assert.equal(typeof name,'string');assert.ok(name.trim()===name&&name.length>0);
 assert.equal(typeof summary,'string');assert.ok(summary.trim()===summary&&summary.length>=3&&summary.length<=500);
 assert.ok(summary.startsWith(name+' · '));
 assert.ok(compare(version,baseline.version)>0);assert.match(baseline.sha,SHA);
 assert.equal(typeof branch,'string');assert.match(branch,/^(?:release|dev|fix|hotfix|feat|feature|perf|ui)\/[a-zA-Z0-9._/-]+$/);assert.ok(!branch.includes('..'));
 assert.equal(typeof scope_type,'string');assert.ok(Array.isArray(tests)&&tests.length&&new Set(tests).size===tests.length);
 for(const t of tests)assert.ok(typeof t==='string'&&/^[a-zA-Z0-9._-]+\.yml$/.test(t)&&fs.existsSync(path.join(root,'.github/workflows',t)));
 const info=read(root,sources[0]),candidate=read(root,sources[1]),roadmap=read(root,sources[2]);
 assert.ok(Array.isArray(roadmap.versions));assert.equal(new Set(roadmap.versions.map(x=>x.version)).size,roadmap.versions.length);
 const existing=roadmap.versions.find(x=>x.version===version);
 const prev=roadmap.versions.find(x=>x.version===baseline.version);assert.ok(prev,'unknown predecessor');
 if(existing){assert.equal(roadmap.versions.at(-1).version,version,'cannot overwrite historical version');assert.equal(existing.baseline_sha,baseline.sha,'existing version has different baseline');assert.equal(existing.branch,branch,'existing version has different branch');}
 else {assert.equal(info.version,baseline.version,'source version is not the predecessor');assert.equal(candidate.version,baseline.version);assert.equal(roadmap.versions.at(-1).version,baseline.version);}
 assert.ok(Array.isArray(info.changes)&&info.changes.length);
 if(existing){assert.equal(info.version,version);assert.equal(candidate.version,version);}
 const changes=existing?[summary,...info.changes.slice(1)]:[summary,...info.changes];
 const entry={order:existing?existing.order:Math.max(...roadmap.versions.map(x=>x.order))+1,version,name,scope:summary,scope_type,status:existing?.status||'CANDIDATE_CI_PENDING',branch,baseline_sha:baseline.sha,dependencies:[baseline.version],admin_registration:existing?.admin_registration||'NOT_REGISTERED',production:existing?.production||'NOT_APPROVED',tests};
 if(existing?.pr!==undefined)entry.pr=existing.pr;
 const versions=existing?roadmap.versions.map(x=>x.version===version?entry:x):[...roadmap.versions,entry];
 return { [sources[0]]:{...info,schema:1,version,name,environment:'candidate',commit:null,builtAt:null,deployedAt:null,changes},[sources[1]]:{version,summary},[sources[2]]:{...roadmap,versions}};
}
function run(root,mode){
 assert.ok(['--write','--check'].includes(mode),'use --write or --check');
 const record=read(root,'scripts/release-manager/candidate-source.json'),projected=project(root,record);
 for(const p of sources){const expected=encode(projected[p]),target=path.join(root,p);
 if(mode==='--check')assert.equal(fs.readFileSync(target,'utf8'),expected,'generated metadata drift: '+p);
 else fs.writeFileSync(target,expected);}
 return record;
}
if(require.main===module){const record=run(process.cwd(),process.argv[2]);console.log('PASS candidate metadata '+process.argv[2],record.version,record.baseline.sha);}
module.exports={run,project,encode,sources};
