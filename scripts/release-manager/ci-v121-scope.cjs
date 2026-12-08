'use strict';
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {select,SHA,WORKFLOWS}=require('./ci-v121-policy.cjs');
const {metadataOnly,isMetadataPaths}=require('./reviewed-metadata-scope.cjs');
const {reviewedColorOnly}=require('../../tests/helpers/hero-color-scope.cjs');
const {reviewedIntroOnly}=require('../../tests/helpers/intro-copy-scope.cjs');
function reviewedPlan(paths,git){
 const full=select(paths);
 if(!full.full)return full;
 try{
  // Git is the evidence, not candidate-controlled risk labels.
  const record=JSON.parse(fs.readFileSync('scripts/release-manager/candidate-source.json','utf8')),base=record.baseline.sha,head=git('rev-parse','HEAD').trim();
  if(!SHA.test(base)||!SHA.test(head)||git('diff','--no-renames','--summary',base,head).trim())return full;
  const required=WORKFLOWS.filter(w=>w.mandatory).map(w=>w.id);
  if(isMetadataPaths(paths)&&metadataOnly(paths,git('show',base+':index.html'),git('show',head+':index.html')))return {groups:required,full:false,reasons:['proved-exact-ownership-meta-insertion']};
  if(reviewedColorOnly(process.cwd(),paths))return {groups:[...required,'browser-ui'],full:false,reasons:['proved-reviewed-hero-color']};
  if(reviewedIntroOnly(process.cwd(),paths))return {groups:[...required,'browser-ui','ai-mcp-publication'],full:false,reasons:['proved-reviewed-intro-copy']};
 }catch{/* Unknown or unavailable evidence always retains full scope. */}
 return full;
}

function plan(){
 const record=JSON.parse(fs.readFileSync('scripts/release-manager/candidate-source.json','utf8'));
 const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:8*1024*1024});
 const head=git('rev-parse','HEAD').trim(),base=record.baseline.sha;
 if(!SHA.test(base)||!SHA.test(head))throw Error('invalid baseline/head');
 if(process.env.CANDIDATE_SHA&&process.env.CANDIDATE_SHA!==head)throw Error('checkout mismatch');
 execFileSync('git',['merge-base','--is-ancestor',base,head]);
 if(git('status','--porcelain','--untracked-files=no').trim())throw Error('tracked candidate drift');
 const paths=git('diff','--no-renames','--name-only','-z',base,head).split('\0').filter(Boolean);
 return {head,base,paths,...reviewedPlan(paths,git)};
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
