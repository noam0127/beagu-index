'use strict';
const {reconcileLedger}=require('../scripts/release-manager/central-ledger-reconcile.cjs');
const assert=require('node:assert/strict');
function test(reconcileLedger,assert){
 const s=x=>x.repeat(40),a=s('a'),b=s('b'),c=s('c'),d=s('d'),e=s('e'),f=s('f'),repo='noam0127/beagu-index',t='2026-12-11T10:00:00Z';
 const snap={schema:1,observedAt:t,production:{sha:a,version:'v2.00.11',updatedAt:t},activeCount:0,jobs:[],historyCount:2,history:[[a,'v2.00.11',t],[b,'legacy release','2026-12-10T09:00:00Z']]};
 const rec=(n,h,state='development',base=c,extra={})=>{const p={number:n,head:h,base,draft:true,merged:false,state:'open',headRepo:repo,baseRepo:repo};return {policy:{number:n,head:h,base,state,risk:'low',priority:2},first:p,last:{...p},...extra};};
 const proof=(h,base)=>({schema:1,sha:h,base,developmentChecksPassed:true,releaseEligible:false,unverifiedWorkflows:[]});
 const data={schema:1,complete:true,first:snap,last:{...snap,observedAt:'2026-12-11T10:00:10Z'},records:[rec(1,a),rec(2,b),rec(3,d,'hold'),rec(4,e,'verified',a,{evidence:proof(e,a)}),rec(5,f,'verified')]};
 const r=reconcileLedger(data);
 assert(r.status==='RECONCILED'&&r.inventory.complete,'stable');
 assert(r.rows[0].status==='EXACT_CURRENT_PRODUCTION','current');
 assert(r.rows[1].status==='EXACT_HISTORICAL_DEPLOYMENT','history exact');
 assert(r.inventory.candidates[1].state==='superseded','no duplicate');
 assert(r.rows[2].status==='HOLD','hold');
 assert(r.rows[3].status==='LIVE_BASE_MATCH'&&r.inventory.candidates[3].state==='verified','pinned evidence');
 assert(r.rows[4].status==='EXACT_DEVELOPMENT_EVIDENCE_REQUIRED'&&r.inventory.candidates[4].state==='development','missing evidence');
 assert(!r.releaseEligible&&!r.automaticWrite,'no authorization');
 assert(!reconcileLedger({...data,complete:false}).inventory.complete,'partial');
 const changed=rec(5,f);changed.last={...changed.last,head:e};assert(reconcileLedger({...data,records:[changed]}).status==='PR_IDENTITY_CHANGED','moving head');
 const fork=rec(5,f);fork.last={...fork.last,headRepo:'other/repo'};assert(!reconcileLedger({...data,records:[fork]}).inventory.complete,'fork');
 assert(reconcileLedger({...data,records:[rec(5,f,'verified',c,{evidence:proof(f,c)})]}).rows[0].status==='STALE_BASE_NEEDS_CENTRAL_INTEGRATION','stale');
 assert(reconcileLedger({...data,last:{...data.last,observedAt:'2026-12-11T10:03:00Z'}}).status==='LEDGER_CHANGED_OR_STALE','expired read');
 const active={...snap,activeCount:1,jobs:[['job','running',d,'v2.00.12']]};assert(reconcileLedger({...data,first:active,last:active}).status==='WAIT_ACTIVE_PUBLISHER','active');
 assert(!reconcileLedger({...data,last:{...active,observedAt:data.last.observedAt}}).inventory.complete,'changed active');
 const closed=rec(5,f);closed.first.state='closed';closed.last.state='closed';assert(reconcileLedger({...data,records:[closed]}).rows[0].status==='CLOSED_WITHOUT_EXACT_DEPLOYMENT','closed');
 for(const bad of [{...data,last:{...data.last,historyCount:3}},{...data,last:{...data.last,production:{...snap.production,sha:d}}},{...data,records:[data.records[0],data.records[0]]},{...data,last:{...data.last,activeCount:1}},{...data,last:{...data.last,history:[]}}]){let failed=false;try{reconcileLedger(bad)}catch{failed=true}assert(failed,'reject incomplete or inconsistent');}
}
test(reconcileLedger,(ok,msg)=>assert.ok(ok,msg));
console.log('PASS ledger/PR reconciliation, fail-closed fixtures');
