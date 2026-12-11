'use strict';
const {planBatch}=require('../scripts/release-manager/central-batch-plan.cjs');
const assert=require('node:assert/strict');
function fixtureTests(planBatch,assert){
  const s=n=>n.repeat(40),live=s('a'),old=s('b'),heads=['c','d','e','f','1','2','3','4','5','6','7','8'].map(s);
  const map={};const ancestors=new Set([old+':'+live]);const paths={};
  const register=(head,p,baseValue='before',liveValue=baseValue,headValue='after')=>{ancestors.add(old+':'+head);paths[head]=[p];map[old+':'+p]=baseValue;map[live+':'+p]=liveValue;map[head+':'+p]=headValue;};
  register(heads[0],'styles/a.css');register(heads[1],'styles/b.css');register(heads[2],'styles/a.css','before','before','alternate');register(heads[3],'styles/c.css','before','live-edit','new');register(heads[4],'styles/d.css','before','after','after');register(heads[5],'supabase/functions/test/index.ts');register(heads[6],'styles/e.css');register(heads[7],'styles/f.css');register(heads[8],'styles/g.css');register(heads[9],'styles/h.css');register(heads[10],'styles/i.css');register(heads[11],'styles/j.css');ancestors.add(heads[11]+':'+live);
  const ops={ancestor:(a,b)=>a===b||ancestors.has(a+':'+b),paths:(b,h)=>paths[h],entry:(h,p)=>Object.hasOwn(map,h+':'+p)?map[h+':'+p]:null};
  const c=(i,more={})=>({number:i+1,base:old,head:heads[i],state:'verified',priority:2,risk:'low',...more});
  const snap={schema:1,complete:true,production:{sha:live,version:'v2.00.11'},jobs:[],candidates:[c(0),c(1),c(2),c(3),c(4),c(5),c(6,{state:'hold'}),c(7,{state:'development'}),c(8),c(9),c(10),c(11)]};
  const r=planBatch(snap,ops),status=n=>r.rows.find(x=>x.number===n).status;
  assert(r.status==='PROPOSE_BATCH'&&r.selected.length===5,'five-item batch');
  assert(status(3)==='BATCH_CONFLICT','overlap');assert(status(4)==='LIVE_CONFLICT','live conflict');assert(status(5)==='CONTENT_ALREADY_PRESENT','already present');assert(status(6)==='SEPARATE_REVIEW_REQUIRED','security review');assert(status(7)==='HOLD','hold');assert(status(8)==='DEVELOPMENT_EVIDENCE_REQUIRED','unverified');assert(status(12)==='ALREADY_IN_PRODUCTION_ANCESTRY','deployed ancestry');
  assert(!r.releaseEligible&&!r.automaticWrite,'not authorization');
  assert(planBatch({...snap,jobs:[{status:'running'}]},ops).status==='WAIT_ACTIVE_PUBLISHER','active job');
  assert(planBatch({...snap,jobs:[{status:'unknown'}]},ops).status==='WAIT_ACTIVE_PUBLISHER','unknown active job');
  assert(planBatch({...snap,candidates:[c(0,{priority:0}),c(1)]},ops).status==='P0_REVIEW_REQUIRED','P0 no overtaking');
  ancestors.add(live+':'+heads[0]);
  assert(planBatch({...snap,frozen:{base:live,head:heads[0],prs:[1]}},ops).status==='KEEP_FROZEN_CANDIDATE','freeze');
  assert(planBatch({...snap,frozen:{base:old,head:heads[0],prs:[1]}},ops).status==='REPLAN_STALE_FROZEN','stale freeze');
  assert(planBatch({...snap,frozen:{base:old,head:heads[11],prs:[12]}},ops).status==='RECONCILE_DEPLOYED_FROZEN','deployed freeze');
  for(const bad of [{...snap,complete:false},{...snap,candidates:[c(0),c(0)]},{...snap,candidates:[c(0,{head:'main'})]}]){let failed=false;try{planBatch(bad,ops)}catch{failed=true}assert(failed,'fail closed invalid input');}
}
fixtureTests(planBatch,(ok,msg)=>assert.ok(ok,msg));
console.log('PASS central batch planning: conflict, hold, stale, active and fail-closed fixtures');
