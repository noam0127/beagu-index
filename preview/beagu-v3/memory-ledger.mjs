import {validResearchEdition,researchEdition} from './research-edition.mjs';
// Unmounted server-only aggregate transition. Read entitlement and lock the SAME
// stable principal inside one transaction. Never trust HTTP epoch, identity or snapshot.
// Epoch increases on each loss/regrant; session expiry alone is not revocation.
import {transitionWithWithdrawalReceipt} from './withdrawal-receipt.mjs';
import {researchCards} from './research.mjs';
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const rev=n=>Number.isSafeInteger(n)&&n>=0;
const bump=n=>Math.min(Number.MAX_SAFE_INTEGER,n+1);
const year=y=>[2023,2024,2025,2026,'change'].includes(y);
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const ids=a=>Array.isArray(a)&&a.length>=1&&a.length<=12&&new Set(a).size===a.length&&a.every(s=>typeof s==='string'&&/^[a-z0-9-]{1,90}$/.test(s));
const entry=e=>exact(e,['year','asOf','ids','edition'])&&year(e.year)&&date(e.asOf)&&ids(e.ids)&&validResearchEdition(e.edition);
const history=h=>exact(h,['enabled','revision','entries'])&&typeof h.enabled==='boolean'&&rev(h.revision)&&Array.isArray(h.entries)&&h.entries.length<=20&&h.entries.every(entry)&&(h.enabled||h.entries.length===0);
const emptyPreference=()=>({state:{enabled:false,revision:0,selected:[]},lastWithdrawal:null});
const emptyHistory=()=>({enabled:false,revision:0,entries:[]});
const validPref=p=>p!==null&&transitionWithWithdrawalReceipt(p,{action:'get'}).result.ok===true;
const validRow=r=>exact(r,['epoch','eligible','preferences','history'])&&rev(r.epoch)&&typeof r.eligible==='boolean'&&validPref(r.preferences)&&history(r.history)&&(!r.history.enabled||r.preferences.state.enabled)&&(r.eligible||(!r.preferences.state.enabled&&!r.history.enabled));
const clone=x=>JSON.parse(JSON.stringify(x));
const fail=code=>({ok:false,code});
const out=(result,nextRow=null)=>({result,nextRow});
const clearHistory=h=>({enabled:false,revision:bump(h.revision),entries:[]});
const clearPreference=p=>({state:{enabled:false,revision:bump(p.state.revision),selected:[]},lastWithdrawal:p.lastWithdrawal===null?null:{...p.lastWithdrawal}});
// nextRow MUST commit even when result is an authorization_changed failure.
// maintenance is internal only, never an HTTP command.
export function transitionMemoryLedger(stored,entitlement,command,snapshot){
 if(!exact(entitlement,['epoch','eligible'])||!rev(entitlement.epoch)||typeof entitlement.eligible!=='boolean')return out(fail('unavailable'));
 if(stored!==null&&!validRow(stored))return out(fail('unavailable'));
 if(stored!==null){
  if(entitlement.epoch<stored.epoch)return out(fail('authorization_changed'));
  if(entitlement.epoch===stored.epoch&&entitlement.eligible!==stored.eligible)return out(fail('authorization_changed'));
  if(entitlement.epoch>stored.epoch){
   // Revoke+regrant between calls destroys old consent too. Reject incoming operation.
   return out(fail('authorization_changed'),{epoch:entitlement.epoch,eligible:entitlement.eligible,preferences:clearPreference(stored.preferences),history:clearHistory(stored.history)});
  }
 }
 if(!entitlement.eligible)return out(fail('unauthorized'));
 const r=stored??{epoch:entitlement.epoch,eligible:true,preferences:emptyPreference(),history:emptyHistory()};
 if(exact(command,['action'])&&command.action==='maintenance')return out({ok:true});
 if(command?.action==='preference'&&exact(command,['action','command'])){
  const p=transitionWithWithdrawalReceipt(r.preferences,command.command);
  if(!p.nextRow)return out(p.result);
  // Historical receipt replay has no nextRow; never erase newer consent on replay.
  const h=!p.nextRow.state.enabled&&r.history.enabled?clearHistory(r.history):clone(r.history);
  return out(p.result,{epoch:r.epoch,eligible:true,preferences:clone(p.nextRow),history:h});
 }
 const h=r.history;
 if(exact(command,['action'])&&command.action==='historyList')return out({ok:true,history:clone(h)});
 if(!['historyEnable','historyReset','historyWithdraw','recordResearch','historyDelete'].includes(command?.action)||!exact(command,command.action==='recordResearch'?['action','expectedRevision','year','ids','edition']:command.action==='historyDelete'?['action','expectedRevision','index']:['action','expectedRevision'])||!rev(command.expectedRevision))return out(fail('unsupported'));
 if(command.expectedRevision!==h.revision)return out(fail('conflict'));
 if(h.revision===Number.MAX_SAFE_INTEGER)return out(fail('unavailable'));
 if(command.action==='historyEnable'&&(!r.preferences.state.enabled||h.enabled))return out(fail(r.preferences.state.enabled?'conflict':'consent_required'));
 if(['historyReset','recordResearch','historyDelete'].includes(command.action)&&(!h.enabled||!r.preferences.state.enabled))return out(fail('consent_required'));
 const next={enabled:command.action==='historyWithdraw'?false:command.action==='historyEnable'?true:h.enabled,revision:h.revision+1,entries:[]};
 if(command.action==='historyDelete'){
  // Index is meaningful only for the exact CAS revision; never retry after conflict.
  if(!Number.isSafeInteger(command.index)||command.index<0||command.index>=h.entries.length)return out(fail('invalid_selection'));
  next.entries=clone(h.entries).filter((_,i)=>i!==command.index);
 }
 if(command.action==='recordResearch'){
  if(!year(command.year)||!ids(command.ids)||!validResearchEdition(command.edition))return out(fail('unsupported'));
  // Only references to actual public cards. No raw prompts, model answers,
  // school queries/IDs, token, visitor identity or statistics.
  let cards;try{cards=researchCards(snapshot,command.year)}catch{return out(fail('unavailable'))}
  if(!command.ids.every(id=>cards.cards.some(c=>c.id===id)))return out(fail('invalid_selection'));
  if(researchEdition({year:command.year,...cards})!==command.edition)return out(fail('edition_changed'));
  next.entries=[...clone(h.entries),{year:command.year,asOf:cards.asOf,ids:[...command.ids],edition:command.edition}].slice(-20);
 }
 return out({ok:true,history:clone(next)},{epoch:r.epoch,eligible:true,preferences:clone(r.preferences),history:next});
}
