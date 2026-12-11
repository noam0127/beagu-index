'use strict';
// Read-only planning. Never grants approval, writes refs or dispatches jobs.
function planBatch(snapshot, ops) {
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
  const meta=new Set(['release-info.json','release-candidate.json','development-roadmap.json','scripts/release-manager/candidate-source.json']);
  const unsafe=p=>/^(?:supabase\/|data\/|\.github\/|scripts\/|tests\/|agents\/|ai\/|admin|_headers|_redirects|\.gitattributes|\.gitignore|CNAME|package|.*(?:auth|privacy|permission|level|lv[012]|release|token|security|approval|survey|2026))/i.test(p);
  check(snapshot?.schema===1&&snapshot.complete===true,'incomplete inventory');
  const {production,jobs,candidates,frozen=null}=snapshot;
  check(sha(production?.sha)&&/^v\d+\.\d+\.\d+(?:\.\d+)?$/.test(production.version),'invalid production identity');
  check(Array.isArray(jobs)&&Array.isArray(candidates),'missing jobs or candidates');
  const report={schema:1,baseline:production.sha,version:production.version,releaseEligible:false,automaticWrite:false,status:'NO_ELIGIBLE_BATCH',selected:[],rows:[]};
  const active=jobs.filter(j=>!['deployed','failed'].includes(j.status));
  if(active.length)return {...report,status:'WAIT_ACTIVE_PUBLISHER',activeJobs:active.length};
  if(frozen!==null){
    check(sha(frozen.base)&&sha(frozen.head)&&frozen.base!==frozen.head&&Array.isArray(frozen.prs)&&frozen.prs.length>0&&frozen.prs.every(n=>Number.isSafeInteger(n)&&n>0)&&new Set(frozen.prs).size===frozen.prs.length,'invalid frozen candidate');
    check(ops.ancestor(frozen.base,frozen.head),'frozen ancestry unavailable');
    if(ops.ancestor(frozen.head,production.sha))return {...report,status:'RECONCILE_DEPLOYED_FROZEN',frozen};
    if(frozen.base!==production.sha)return {...report,status:'REPLAN_STALE_FROZEN',frozen};
    return {...report,status:'KEEP_FROZEN_CANDIDATE',frozen};
  }
  const ids=new Set(),used=new Set();
  for(const c of candidates){
    check(Number.isSafeInteger(c.number)&&c.number>0&&!ids.has(c.number),'duplicate/invalid PR number');
    ids.add(c.number);
    check(sha(c.base)&&sha(c.head)&&c.base!==c.head,'invalid candidate identity');
    check(Number.isInteger(c.priority)&&c.priority>=0&&c.priority<=3,'invalid priority');
    check(['verified','development','hold','blocked','superseded'].includes(c.state),'unknown candidate state');
  }
  for(const c of [...candidates].sort((a,b)=>a.priority-b.priority||a.number-b.number)){
    const row={number:c.number,head:c.head,base:c.base,status:null,paths:[],conflicts:[]};
    report.rows.push(row);
    if(c.state==='hold'||c.state==='blocked'||c.state==='superseded'){row.status=c.state.toUpperCase();continue;}
    try{
      check(ops.ancestor(c.base,c.head),'candidate ancestry unavailable');
      if(ops.ancestor(c.head,production.sha)){row.status='ALREADY_IN_PRODUCTION_ANCESTRY';continue;}
      const paths=ops.paths(c.base,c.head).filter(p=>!meta.has(p));
      check(paths.every(p=>typeof p==='string'&&p.length>0&&!p.startsWith('/')&&!p.split('/').includes('..'))&&new Set(paths).size===paths.length,'invalid path inventory');
      if(!paths.length){row.status='METADATA_ONLY';continue;}
      const pending=[];
      for(const p of paths){
        const b=ops.entry(c.base,p),h=ops.entry(c.head,p),l=ops.entry(production.sha,p);
        check([b,h,l].every(x=>x===null||typeof x==='string'),'unknown tree entry');
        if(h===l)continue;
        pending.push(p);
        if(b!==l)row.conflicts.push(p);
      }
      row.paths=pending;
      if(!pending.length){row.status='CONTENT_ALREADY_PRESENT';continue;}
      if(c.state!=='verified'){row.status='DEVELOPMENT_EVIDENCE_REQUIRED';continue;}
      if(row.conflicts.length){row.status='LIVE_CONFLICT';continue;}
      if(c.priority===0||c.risk!=='low'||pending.some(unsafe)||pending.length>40){row.status='SEPARATE_REVIEW_REQUIRED';continue;}
      const overlap=pending.filter(p=>used.has(p)||[...used].some(q=>q.startsWith(p+'/')||p.startsWith(q+'/')));
      if(overlap.length){row.status='BATCH_CONFLICT';row.conflicts=overlap;continue;}
      if(report.selected.length>=5||used.size+pending.length>100){row.status='NEXT_BATCH';continue;}
      row.status='PROPOSED_FOR_CENTRAL_INTEGRATION';
      for(const p of pending)used.add(p);
      report.selected.push({number:c.number,head:c.head,paths:pending});
    }catch(e){row.status='EVIDENCE_UNAVAILABLE';row.error=String(e.message||e).slice(0,250);}
  }
  // A P0 item cannot be silently overtaken by an ordinary batch.
  const p0=candidates.some(c=>c.priority===0&&!['superseded','hold'].includes(c.state)&&!['ALREADY_IN_PRODUCTION_ANCESTRY','CONTENT_ALREADY_PRESENT'].includes(report.rows.find(r=>r.number===c.number)?.status));
  if(p0){report.selected=[];for(const r of report.rows)if(r.status==='PROPOSED_FOR_CENTRAL_INTEGRATION')r.status='WAIT_PRIORITY_REVIEW';report.status='P0_REVIEW_REQUIRED';}
  else if(report.selected.length)report.status='PROPOSE_BATCH';
  return report;
}

const {execFileSync,spawnSync}=require('node:child_process');
const fs=require('node:fs');
function gitOps(root=process.cwd()){
 const opts={cwd:root,encoding:'utf8',maxBuffer:32*1024*1024,env:{...process.env,GIT_LITERAL_PATHSPECS:'1'}};
 const git=(...args)=>execFileSync('git',args,opts);
 return {
  ancestor(a,b){
   const r=spawnSync('git',['merge-base','--is-ancestor',a,b],opts);
   if(r.error||![0,1].includes(r.status))throw Error('cannot establish ancestry');
   return r.status===0;
  },
  paths:(a,b)=>git('diff','--no-renames','--name-only','-z',a,b).split('\0').filter(Boolean),
  entry(commit,path){
   const raw=git('ls-tree','-z',commit,'--',path);
   if(!raw)return null;
   const rows=raw.split('\0').filter(Boolean);
   if(rows.length!==1||rows[0].slice(rows[0].indexOf('\t')+1)!==path)throw Error('tree entry ambiguous');
   return rows[0].slice(0,rows[0].indexOf('\t'));
  }
 };
}
if(require.main===module){
 try{
  if(process.argv.length!==3)throw Error('usage: node scripts/release-manager/central-batch-plan.cjs inventory.json');
  const snapshot=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  console.log(JSON.stringify(planBatch(snapshot,gitOps()),null,2));
 }catch(e){console.error('Batch planning blocked:',e.message);process.exitCode=1;}
}
module.exports={planBatch,gitOps};
