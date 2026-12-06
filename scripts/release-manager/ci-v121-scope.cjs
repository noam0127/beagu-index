'use strict';
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {select,SHA,WORKFLOWS}=require('./ci-v121-policy.cjs');
function plan(){
 const record=JSON.parse(fs.readFileSync('scripts/release-manager/candidate-source.json','utf8'));
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:8*1024*1024});
 const head=git('rev-parse','HEAD').trim(),base=record.baseline.sha;
 if(!SHA.test(base)||!SHA.test(head))throw Error('invalid baseline/head');
 if(process.env.CANDIDATE_SHA&&process.env.CANDIDATE_SHA!==head)throw Error('checkout mismatch');
 execFileSync('git',['merge-base','--is-ancestor',base,head]);
 if(git('status','--porcelain','--untracked-files=no').trim())throw Error('tracked candidate drift');
 const paths=git('diff','--no-renames','--name-only','-z',base,head).split('\0').filter(Boolean);
 return {head,base,paths,...select(paths)};
}
if(require.main===module){
 const group=process.argv[2];if(!WORKFLOWS.some(x=>x.id===group))throw Error('unknown group');
 const p=plan(),run=p.groups.includes(group);
 if(!process.env.GITHUB_OUTPUT)throw Error('GITHUB_OUTPUT required');
 fs.appendFileSync(process.env.GITHUB_OUTPUT,'run='+run+'\n');
 console.log(JSON.stringify({group,run,head:p.head,base:p.base,full:p.full,reasons:p.reasons}));
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'### '+group+'\n'+(run?'Selected for validation':'Not selected; no relevant change in allowlisted scope')+'\n\n'+p.reasons.map(x=>'- '+x.replace(/[\r\n]/g,' ')).join('\n')+'\n');
}
module.exports={plan};
