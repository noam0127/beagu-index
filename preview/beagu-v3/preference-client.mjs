// Unmounted coordinator; opt-in receipt recovery only with a trusted per-account journal.
import {validPreferenceState,validPreferenceCommand} from './preference-contract.mjs';
import {validWithdrawalCommand,validatedWithdrawalReply} from './withdrawal-protocol.mjs';
import {newWithdrawalId} from './withdrawal-journal.mjs';
const shape=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const codes=['unauthorized','authorization_changed','conflict','consent_required','unavailable','cancelled','timeout','busy'];
export function createPreferenceClient({request,onChange=()=>{},newReceiptId=newWithdrawalId}={}){
 if(typeof request!=='function'||typeof onChange!=='function'||typeof newReceiptId!=='function')throw Error('invalid configuration');
 let lease=null,active=null,state=null,revision=-1,phase='detached',withdrawPending=false,issue=null,journal=null,marker=null,blocked=false;
 const snapshot=()=>({phase,enabled:phase==='ready'&&!withdrawPending&&state?.enabled===true,selected:phase==='ready'&&!withdrawPending&&state?.enabled?[...state.selected]:[],canWithdraw:!blocked&&phase==='ready'&&(state?.enabled===true||withdrawPending),canRequestWithdraw:!blocked&&!!lease&&active?.action!=='withdraw'&&(phase==='loading'||phase==='reconcile'||(phase==='ready'&&(state?.enabled===true||withdrawPending))),withdrawPending,issue});
 const emit=()=>{try{onChange(snapshot())}catch{}};
 function cancel(){const old=active;active=null;old?.controller.abort()}
 function change(next,recover=false,nextJournal=null){
  cancel();lease=next;state=null;revision=-1;phase=next?'idle':'detached';withdrawPending=!!next&&recover===true;issue=null;journal=next?nextJournal:null;marker=null;blocked=false;
  if(journal){try{marker=journal.load();withdrawPending=withdrawPending||marker!==null}catch{blocked=true;withdrawPending=true;phase='reconcile';issue='journal_unavailable'}}
  emit();
 }
 function detach(){change(null)}
 function attach(next,{recoverWithdrawal=false,withdrawalJournal=null}={}){
  if(!next||typeof next!=='object'||!Object.isFrozen(next))throw Error('immutable lease required');
  if(withdrawalJournal&&!['load','save','clear'].every(k=>typeof withdrawalJournal[k]==='function'))throw Error('invalid journal');
  if(lease!==next)change(next,recoverWithdrawal,withdrawalJournal);
 }
 function reconcile(code){cancel();state=null;phase='reconcile';issue=code;emit()}
 function journalFailure(){blocked=true;withdrawPending=true;reconcile('journal_unavailable')}
 function persist(expectedRevision){
  if(!journal)return true;
  try{
   const next={receiptId:marker&&(marker.expectedRevision===null||marker.expectedRevision===expectedRevision)?marker.receiptId:newReceiptId(),expectedRevision};
   if(marker&&expectedRevision===null)return true;
   journal.save(next,marker);marker=next;return true;
  }catch{journalFailure();return false}
 }
 function confirm(proof){
  try{journal.clear(marker)}catch{journalFailure();return false}
  marker=null;active=null;revision=Math.max(revision,proof.receipt.revision);state=null;phase='idle';withdrawPending=false;issue='withdraw_confirmed';emit();return true;
 }
 async function run(action,selected){
  if(!lease||active||blocked)return false;
  const read=action==='get';
  if(!read&&(phase!=='ready'||!state||withdrawPending&&action!=='withdraw'))return false;
  if(!read&&((action==='enable'&&state.enabled)||(['setTopics','reset'].includes(action)&&!state.enabled)))return false;
  const receiptWrite=action==='withdraw'&&!!journal;
  if(receiptWrite&&!persist(state.revision))return false;
  const cmd=receiptWrite?{action:'withdrawWithReceipt',receiptId:marker.receiptId,expectedRevision:marker.expectedRevision}:read?{action}:action==='setTopics'?{action,expectedRevision:state.revision,selected:Array.isArray(selected)?[...selected]:selected}:{action,expectedRevision:state.revision};
  if(!(receiptWrite?validWithdrawalCommand(cmd):validPreferenceCommand(cmd)))return false;
  const ticket={lease,action,controller:new AbortController()};active=ticket;
  if(action==='withdraw')withdrawPending=true;
  phase='loading';issue=null;emit();
  const current=()=>active===ticket&&lease===ticket.lease&&!ticket.controller.signal.aborted;
  function rejected(result){
   if(shape(result,['ok','code'])&&result.ok===false&&codes.includes(result.code)){
    if(['unauthorized','authorization_changed'].includes(result.code))detach();else reconcile(result.code);
    return true;
   }
   return false;
  }
  if(!current())return false;
  try{
   // Historical receipt is not current state; require fresh explicit read.
   if(read&&marker&&marker.expectedRevision!==null){
    const query={action:'withdrawalReceipt',receiptId:marker.receiptId};
    const result=await request(query,ticket.lease,ticket.controller.signal);
    if(!current()||rejected(result))return false;
    const proof=validatedWithdrawalReply(query,result);
    if(!proof){reconcile('unavailable');return false}
    if(proof.receipt.status==='committed'){
     if(proof.receipt.revision!==marker.expectedRevision+1){reconcile('unavailable');return false}
     return confirm(proof);
    }
   }
   const result=await request(cmd,ticket.lease,ticket.controller.signal);
   if(!current()||rejected(result))return false;
   if(receiptWrite){
    const proof=validatedWithdrawalReply(cmd,result);
    if(!proof){reconcile('unavailable');return false}
    return confirm(proof);
   }
   if(!shape(result,['ok','state'])||result.ok!==true||!validPreferenceState(result.state)){reconcile('unavailable');return false}
   const s=result.state;
   if(s.revision<revision||(!read&&(s.revision!==cmd.expectedRevision+1||s.enabled!==(action!=='withdraw')||JSON.stringify(s.selected)!==JSON.stringify(action==='setTopics'?cmd.selected:[])))){reconcile('unavailable');return false}
   active=null;revision=s.revision;state={enabled:s.enabled,revision:s.revision,selected:[...s.selected]};phase='ready';issue=null;
   if(action==='withdraw')withdrawPending=false;
   emit();return true;
  }catch{if(!current())return false;reconcile('unavailable');return false}
 }
 return Object.freeze({snapshot,attach,detach,refresh:()=>run('get'),enable:()=>run('enable'),setTopics:ids=>run('setTopics',ids),reset:()=>run('reset'),
  withdraw(){
   if(!lease||blocked||active?.action==='withdraw')return Promise.resolve(false);
   if(active||phase!=='ready'||!state){
    withdrawPending=true;if(!persist(null))return Promise.resolve(false);
    reconcile('withdraw_reconcile');return Promise.resolve(false)
   }
   return run('withdraw');
  }
 });
}
