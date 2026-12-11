'use strict';
// Read-only diagnostic. Never registers or enqueues a release.
function reconcileLedger(input){
 const check=(ok,msg)=>{if(!ok)throw Error(msg);};
 const sha=x=>typeof x==='string'&&/^[0-9a-f]{40}$/.test(x);
 const str=x=>typeof x==='string'&&x.trim().length>0;
 const time=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
 const int=x=>Number.isSafeInteger(x)&&x>=0;
 const repo='noam0127/beagu-index';
 function validate(s){
  check(s?.schema===1&&time(s.observedAt)&&sha(s.production?.sha)&&/^v\d+\.\d+\.\d+(?:\.\d+)?$/.test(s.production.version)&&time(s.production.updatedAt),'invalid production snapshot');
  check(int(s.activeCount)&&Array.isArray(s.jobs)&&s.jobs.length===s.activeCount,'incomplete active jobs');
  check(s.jobs.every(j=>Array.isArray(j)&&j.length===4&&str(j[0])&&!['deployed','failed'].includes(j[1])&&(j[2]===null||sha(j[2]))&&(j[3]===null||str(j[3])))&&new Set(s.jobs.map(j=>j[0])).size===s.jobs.length,'invalid active jobs');
  check(int(s.historyCount)&&s.historyCount>0&&s.historyCount<=5000&&Array.isArray(s.history)&&s.history.length===s.historyCount,'incomplete history');
  check(s.history.every((h,i)=>Array.isArray(h)&&h.length===3&&sha(h[0])&&str(h[1])&&time(h[2])&&(i===0||Date.parse(s.history[i-1][2])>=Date.parse(h[2]))),'invalid history');
  check(s.history[0][0]===s.production.sha&&s.history[0][1]===s.production.version,'state/history disagreement');
  check(Date.parse(s.production.updatedAt)<=Date.parse(s.observedAt)&&Date.parse(s.history[0][2])<=Date.parse(s.observedAt),'future ledger timestamp');
  return JSON.stringify({production:[s.production.sha,s.production.version,s.production.updatedAt],jobs:s.jobs,history:s.history});
 }
 check(input?.schema===1&&typeof input.complete==='boolean'&&Array.isArray(input.records),'invalid reconciliation input');
 const {first,last,records,frozen=null}=input;
 const stable=validate(first)===validate(last)&&Date.parse(last.observedAt)>=Date.parse(first.observedAt)&&Date.parse(last.observedAt)-Date.parse(first.observedAt)<=120000;
 const published=new Map();for(const h of last.history)if(!published.has(h[0]))published.set(h[0],h);
 const rows=[],candidates=[],numbers=new Set();let allPinned=true;
 for(const {policy:p,first:a,last:b,evidence:e=null} of records){
  check(p&&Number.isSafeInteger(p.number)&&p.number>0&&!numbers.has(p.number),'invalid/duplicate PR number');numbers.add(p.number);
  check(sha(p.head)&&sha(p.base)&&p.base!==p.head&&['verified','development','hold','blocked','superseded'].includes(p.state)&&['low','medium','high','unknown'].includes(p.risk)&&int(p.priority)&&p.priority<=3,'invalid candidate policy');
  const valid=x=>x&&x.number===p.number&&sha(x.head)&&sha(x.base)&&x.head!==x.base&&typeof x.draft==='boolean'&&typeof x.merged==='boolean'&&['open','closed'].includes(x.state)&&x.headRepo===repo&&x.baseRepo===repo;
  const key=x=>JSON.stringify([x.number,x.head,x.base,x.draft,x.merged,x.state,x.headRepo,x.baseRepo]);
  const pinned=!!(valid(a)&&valid(b)&&key(a)===key(b)&&p.head===b.head&&p.base===b.base);
  let state=p.state;const out={number:p.number,head:p.head,base:p.base,prPinned:pinned,state:p.state,status:null,officialReleaseEligible:false};rows.push(out);
  if(!pinned){out.status='PR_CHANGED_OR_UNAVAILABLE';allPinned=false;state='blocked';}
  else if(published.has(p.head)){const h=published.get(p.head);out.status=p.head===last.production.sha?'EXACT_CURRENT_PRODUCTION':'EXACT_HISTORICAL_DEPLOYMENT';out.published={version:h[1],at:h[2]};state='superseded';}
  else if(['hold','blocked','superseded'].includes(state)){out.status=state.toUpperCase();}
  else if(b.state!=='open'){out.status='CLOSED_WITHOUT_EXACT_DEPLOYMENT';state='blocked';}
  else if(state==='verified'&&!(e?.schema===1&&e.sha===p.head&&e.base===p.base&&e.developmentChecksPassed===true&&e.releaseEligible===false&&Array.isArray(e.unverifiedWorkflows)&&!e.unverifiedWorkflows.length)){out.status='EXACT_DEVELOPMENT_EVIDENCE_REQUIRED';state='development';}
  else out.status=p.base===last.production.sha?'LIVE_BASE_MATCH':'STALE_BASE_NEEDS_CENTRAL_INTEGRATION';
  candidates.push({number:p.number,head:p.head,base:p.base,state,risk:p.risk,priority:p.priority});
 }
 const complete=input.complete&&stable&&allPinned;
 return {schema:1,status:!stable?'LEDGER_CHANGED_OR_STALE':!allPinned?'PR_IDENTITY_CHANGED':!input.complete?'PARTIAL_INVENTORY':last.activeCount?'WAIT_ACTIVE_PUBLISHER':'RECONCILED',releaseEligible:false,automaticWrite:false,observedAt:last.observedAt,historyCount:last.historyCount,rows,inventory:{schema:1,complete,production:{sha:last.production.sha,version:last.production.version},jobs:last.jobs.map(j=>({status:j[1]})),frozen,candidates}};
}
function normalizePr(x){return {number:x.number,head:x.head?.sha,base:x.base?.sha,draft:x.draft,merged:x.merged,state:x.state,headRepo:x.head?.repo?.full_name,baseRepo:x.base?.repo?.full_name};}

const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
function readLedger(){
 const file=path.resolve(__dirname,'../../docs/releases/central-ledger-read.sql');
 const env={...process.env,PGOPTIONS:(process.env.PGOPTIONS||'')+' -c default_transaction_read_only=on -c statement_timeout=15000',PGCONNECT_TIMEOUT:'5'};
 return JSON.parse(execFileSync('psql',['-X','-q','-A','-t','-v','ON_ERROR_STOP=1','-f',file],{encoding:'utf8',env,timeout:20000,maxBuffer:8*1024*1024,stdio:['ignore','pipe','ignore']}).trim());
}
async function readPr(number){
 if(!Number.isSafeInteger(number)||number<1)throw Error('invalid PR number');
 const headers={Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
 if(process.env.GITHUB_TOKEN)headers.Authorization='Bearer '+process.env.GITHUB_TOKEN;
 const r=await fetch('https://api.github.com/repos/noam0127/beagu-index/pulls/'+number,{method:'GET',headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('PR read failed: '+r.status);
 return normalizePr(await r.json());
}
async function collect(manifest){
 if(manifest?.schema!==1||typeof manifest.complete!=='boolean'||!Array.isArray(manifest.candidates)||manifest.candidates.length>50)throw Error('invalid or oversized reviewed manifest');
 const first=readLedger(),records=[];
 for(const p of manifest.candidates){const {evidence=null,...policy}=p;records.push({policy,evidence,first:await readPr(policy.number)});}
 for(const r of records)r.last=await readPr(r.policy.number);
 return {schema:1,complete:manifest.complete,first,last:readLedger(),records,frozen:manifest.frozen??null};
}
async function main(){
 const [mode,file,...rest]=process.argv.slice(2);
 if(!file||rest.length||!['--snapshot','--live'].includes(mode))throw Error('usage: node scripts/release-manager/central-ledger-reconcile.cjs --snapshot input.json | --live reviewed-manifest.json');
 const input=JSON.parse(fs.readFileSync(file,'utf8'));
 const report=reconcileLedger(mode==='--live'?await collect(input):input);
 console.log(JSON.stringify(report,null,2));
 if(!report.inventory.complete)process.exitCode=2;
}
if(require.main===module)main().catch(e=>{console.error('Ledger reconciliation blocked:',e.message);process.exitCode=1;});
module.exports={reconcileLedger,normalizePr};
