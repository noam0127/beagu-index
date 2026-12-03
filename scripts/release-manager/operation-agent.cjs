'use strict';
const assert=require('node:assert/strict'),{execFileSync,spawnSync}=require('node:child_process'),fs=require('node:fs');
const {policy}=require('./ci-readiness.cjs');
const SHA=/^[a-f0-9]{40}$/;
const BASE_BRANCH='release/base-pages-v11211-ai-open-court';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:64*1024*1024,env:{...process.env,GIT_LITERAL_PATHSPECS:'1'}}).trim();
function ancestor(a,b){
 const r=spawnSync('git',['merge-base','--is-ancestor',a,b],{encoding:'utf8'});
 if(r.error)throw r.error;
 if(r.status!==0&&r.status!==1)throw Error('Cannot establish Git ancestry');
 return r.status===0;
}
const gitOps={
 ancestor,
 version:sha=>JSON.parse(git('show',sha+':release-candidate.json')).version,
 divergentPaths:(base,head)=>{const common=git('merge-base',base,head);return git('diff','--name-only','-z',common,head).split('\0').filter(Boolean);},
 samePath:(a,b,p)=>git('ls-tree','-z',a,'--',p)===git('ls-tree','-z',b,'--',p)
};
function classifyCandidates(prs,record,sha,ops=gitOps){
 assert.match(sha,SHA);assert.match(record.baseline.sha,SHA);
 assert.ok(Array.isArray(prs),'missing PR inventory');
 const result={schema:1,sha,base:record.baseline.sha,scope:BASE_BRANCH,counts:{self:0,incorporated:0,content_equivalent:0,competing:0,unreconciled:0,unverified:0,external:0},rows:[]};
 const seen=new Set();
 for(const pr of prs){
  assert.ok(Number.isSafeInteger(pr.number)&&pr.number>0&&!seen.has(pr.number),'invalid PR identity');seen.add(pr.number);
  assert.equal(pr.state,'open');assert.equal(pr.base?.ref,BASE_BRANCH);
  const head=pr.head?.sha,branch=pr.head?.ref;
  assert.match(head,SHA);assert.equal(typeof branch,'string');
  const row={number:pr.number,branch,sha:head,category:null,unmatchedPaths:[]};
  if(pr.head?.repo?.full_name!==policy.repository){row.category='external';}
  else if(branch===record.branch){row.category=head===sha?'self':'competing';}
  else if(head===sha){row.category='competing';}
  else {
   try{
    if(ops.ancestor(head,record.baseline.sha))row.category='incorporated';
    else{
     const otherVersion=ops.version(head);
     row.version=otherVersion;
     if(otherVersion===record.version||ops.ancestor(record.baseline.sha,head))row.category='competing';
     else{
      const paths=ops.divergentPaths(record.baseline.sha,head);
      row.changedPathCount=paths.length;
      row.unmatchedPaths=paths.filter(p=>!ops.samePath(record.baseline.sha,head,p));
      row.category=row.unmatchedPaths.length?'unreconciled':'content_equivalent';
     }
    }
   }catch{row.category='unverified';}
  }
  result.counts[row.category]++;result.rows.push(row);
 }
 // External PRs are visible, never executed. Do not silently permit a competing external release candidate.
 const c=result.counts;
 result.safe=c.self===1&&c.competing+c.unreconciled+c.unverified+c.external===0;
 result.status=result.safe?'CLEAR':'BLOCKED';
 result.actions=result.safe?['CONTINUE_READ_ONLY_CI']:['REVIEW_PR_INVENTORY','RECONCILE_UNMERGED_CHANGES','RECHECK_PINNED_BASE'];
 return result;
}
function diagnose(ci){
 const actionByState={pending:'WAIT_FOR_CI',self_pending:'WAIT_FOR_REPORTER',missing:'CHECK_WORKFLOW_TRIGGER',skipped:'REVIEW_SKIP_CONDITION',failed:'INSPECT_FAILED_JOB_LOG',unexpected:'RECONCILE_REQUIRED_POLICY',identity_mismatch:'VERIFY_WORKFLOW_IDENTITY'};
 const group=p=>/privacy|security|auth|rls|participation|levelup|lv2|release-controller|release-manager|direct-pages/.test(p)?'security_or_access':/browser|landing|navigation|search-compare/.test(p)?'browser_or_ui':/2026|school|ranking|manual/.test(p)?'data_or_school':/release|citation|measurement/.test(p)?'release_or_metadata':'other';
 return ci.rows.filter(r=>r.state!=='success').map(r=>{
  let action=actionByState[r.state]||'REVIEW_UNKNOWN_STATE';
  if(r.state==='failed'&&['cancelled','timed_out','startup_failure','action_required','stale'].includes(r.conclusion))action='CHECK_RUNNER_OR_EXECUTION_STATUS';
  return {path:r.path,state:r.state,conclusion:r.conclusion??null,id:r.id??null,category:group(r.path),nextAction:action,automaticWrite:false,rootCauseConfirmed:false};
 });
}
async function readOpenPRs(){
 const out=[];
 for(let page=1;page<=10;page++){
  const url=new URL('https://api.github.com/repos/'+policy.repository+'/pulls');
  for(const [k,v] of Object.entries({state:'open',base:BASE_BRANCH,per_page:'100',page:String(page)}))url.searchParams.set(k,v);
  const headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
  if(process.env.GITHUB_TOKEN)headers.Authorization='Bearer '+process.env.GITHUB_TOKEN;
  const res=await fetch(url,{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  assert.equal(res.status,200,'PR inventory HTTP failure');
  const batch=await res.json();assert.ok(Array.isArray(batch));out.push(...batch);
  if(batch.length<100)return out;
 }
 throw Error('PR inventory exceeds safe pagination limit');
}
async function inspect(record,sha){
 const report=classifyCandidates(await readOpenPRs(),record,sha);
 const output=process.env.BEAGU_OPERATION_AUDIT_PATH||'/tmp/beagu-operation-audit.json';
 fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n',{mode:0o600});
 console.log('Candidate collision audit',report.status,JSON.stringify(report.counts));
 assert.ok(report.safe,'candidate collision or unverified open PR; inspect operation audit');
 return report;
}
module.exports={classifyCandidates,diagnose,inspect,gitOps,BASE_BRANCH};
