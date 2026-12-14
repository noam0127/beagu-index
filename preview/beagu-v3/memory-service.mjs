import {validResearchEdition} from './research-edition.mjs';
// Server-only candidate; no endpoint, DB or key installed.
// The adapter MUST lock the stable principal AND authoritative entitlement/session
// rows in one DB transaction. Resolve/recheck are live reads, never cached badges.
// Transaction resolves only after COMMIT; rejection rolls back. No callback retries.
// Epoch must come from the authority on every loss/regrant, not the client or token.
import {transitionMemoryLedger} from './memory-ledger.mjs';
import {validPreferenceCommand} from './preference-contract.mjs';
import {validWithdrawalCommand} from './withdrawal-protocol.mjs';
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const revision=n=>Number.isSafeInteger(n)&&n>=0;
const clone=x=>JSON.parse(JSON.stringify(x));
const fail=code=>({ok:false,code});
const validEntitlement=e=>exact(e,['epoch','eligible'])&&revision(e.epoch)&&typeof e.eligible==='boolean';
const validSession=s=>exact(s,['principal','epoch','level','expiresAt'])&&hex(s.principal)&&revision(s.epoch)&&s.level===2&&Number.isSafeInteger(s.expiresAt);
const same=(a,b)=>validSession(a)&&validSession(b)&&a.principal===b.principal&&a.epoch===b.epoch&&a.expiresAt===b.expiresAt;
function validCommand(c){
 if(c?.action==='preference')return exact(c,['action','command'])&&(validPreferenceCommand(c.command)||validWithdrawalCommand(c.command));
 if(c?.action==='historyList')return exact(c,['action']);
 if(c?.action==='historyDelete')return exact(c,['action','expectedRevision','index'])&&revision(c.expectedRevision)&&Number.isSafeInteger(c.index)&&c.index>=0&&c.index<20;
 if(c?.action==='recordResearch')return exact(c,['action','expectedRevision','year','ids','edition'])&&revision(c.expectedRevision)&&validResearchEdition(c.edition)&&[2023,2024,2025,2026,'change'].includes(c.year)&&Array.isArray(c.ids)&&c.ids.length>=1&&c.ids.length<=12&&new Set(c.ids).size===c.ids.length&&c.ids.every(id=>typeof id==='string'&&/^[a-z0-9-]{1,90}$/.test(id));
 return ['historyEnable','historyReset','historyWithdraw'].includes(c?.action)&&exact(c,['action','expectedRevision'])&&revision(c.expectedRevision);
}
export function createMemoryService({resolveSession,withPrincipalTransaction,snapshot,clock=Date.now}={}){
 if(![resolveSession,withPrincipalTransaction,clock].every(f=>typeof f==='function')||!snapshot||typeof snapshot!=='object')throw Error('invalid memory configuration');
 // Snapshot is a fixed public artifact selected by the server, not a request body.
 const publicSnapshot=clone(snapshot);
 const live=s=>validSession(s)&&s.expiresAt>clock();
 async function committed(principal,work){
  let count=0,result;
  await withPrincipalTransaction(principal,async tx=>{
   if(++count!==1)throw Error('transaction callback repeated');
   if(!tx||!['readEntitlement','readSession','readRow','writeRow'].every(k=>typeof tx[k]==='function'))throw Error('invalid transaction');
   result=await work(tx);
  });
  if(count!==1||!result)throw Error('missing transaction callback');
  return result;
 }
 async function fence(tx,row,ent){
  const step=transitionMemoryLedger(row,ent,{action:'maintenance'},publicSnapshot);
  // A cleanup MUST commit even though its result is authorization_changed.
  if(step.nextRow!==null)await tx.writeRow(clone(step.nextRow));
  return step.result;
 }
 async function handle(command,token,signal){
  if(!validCommand(command))return fail('unsupported');
  if(!hex(token))return fail('unauthorized');
  if(signal?.aborted)return fail('cancelled');
  const c=clone(command);
  try{
   const before=await resolveSession(token,signal);
   if(signal?.aborted)return fail('cancelled');
   if(!live(before))return fail('unauthorized');
   const bound=clone(before);
   const result=await committed(bound.principal,async tx=>{
    const ent=await tx.readEntitlement();
    if(!validEntitlement(ent))return fail('unavailable');
    const row=await tx.readRow();
    const clean=await fence(tx,row,ent);
    if(!clean.ok)return clean;
    if(signal?.aborted)return fail('cancelled');
    const now=await tx.readSession(token);
    if(!ent.eligible||ent.epoch!==bound.epoch||!live(now)||!same(bound,now))return fail('authorization_changed');
    if(signal?.aborted)return fail('cancelled');
    const step=transitionMemoryLedger(row,ent,c,publicSnapshot);
    if(step.nextRow!==null){
     if(signal?.aborted||!live(now))return fail(signal?.aborted?'cancelled':'authorization_changed');
     await tx.writeRow(clone(step.nextRow));
    }
    return step.result;
   });
   // A rejected response is not proof a mutation was rolled back.
   if(signal?.aborted)return fail('cancelled');
   if(!result.ok)return result;
   const after=await resolveSession(token,signal);
   if(signal?.aborted)return fail('cancelled');
   if(!live(after)||!same(bound,after))return fail('authorization_changed');
   return result;
  }catch{return fail(signal?.aborted?'cancelled':'unavailable')}
 }
 // Internal revocation worker only. Never expose to the browser or AI.
 // Requires a trusted stable principal from the authority, even without a live session.
 async function reconcile(principal){
  if(!hex(principal))return fail('unavailable');
  try{return await committed(principal,async tx=>{
   const ent=await tx.readEntitlement();
   if(!validEntitlement(ent))return fail('unavailable');
   return fence(tx,await tx.readRow(),ent);
  })}catch{return fail('unavailable')}
 }
 return Object.freeze({handle,reconcile});
}
