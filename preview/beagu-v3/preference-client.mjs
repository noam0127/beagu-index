// Unmounted coordinator. Caller must replace an immutable, single-session lease on auth change.
// No endpoint, credential storage, automatic mutation retry or persistent data.
import {validPreferenceState,validPreferenceCommand} from './preference-contract.mjs';
const shape=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const codes=['unauthorized','authorization_changed','conflict','consent_required','unavailable','cancelled','timeout','busy'];
export function createPreferenceClient({request,onChange=()=>{}}={}){
 if(typeof request!=='function'||typeof onChange!=='function')throw Error('invalid configuration');
 let lease=null,active=null,state=null,revision=-1,phase='detached',withdrawPending=false,issue=null;
 const snapshot=()=>({phase,enabled:phase==='ready'&&!withdrawPending&&state?.enabled===true,selected:phase==='ready'&&!withdrawPending&&state?.enabled?[...state.selected]:[],canWithdraw:phase==='ready'&&(state?.enabled===true||withdrawPending),canRequestWithdraw:!!lease&&active?.action!=='withdraw'&&(phase==='loading'||phase==='reconcile'||(phase==='ready'&&(state?.enabled===true||withdrawPending))),withdrawPending,issue});
 const emit=()=>{try{onChange(snapshot())}catch{}};
 function cancel(){const old=active;active=null;old?.controller.abort()}
 function change(next,recover=false){cancel();lease=next;state=null;revision=-1;phase=next?'idle':'detached';withdrawPending=!!next&&recover===true;issue=null;emit()}
 function detach(){change(null)}
 function attach(next,{recoverWithdrawal=false}={}){if(!next||typeof next!=='object'||!Object.isFrozen(next))throw Error('immutable lease required');if(lease!==next)change(next,recoverWithdrawal)}
 function reconcile(code){cancel();state=null;phase='reconcile';issue=code;emit()}
 async function run(action,selected){
  if(!lease||active)return false;
  const read=action==='get';
  if(!read&&(phase!=='ready'||!state||withdrawPending&&action!=='withdraw'))return false;
  const cmd=read?{action}:action==='setTopics'?{action,expectedRevision:state.revision,selected:Array.isArray(selected)?[...selected]:selected}:{action,expectedRevision:state.revision};
  if(!validPreferenceCommand(cmd))return false;
  if(!read&&((action==='enable'&&state.enabled)||(['setTopics','reset'].includes(action)&&!state.enabled)))return false;
  const ticket={lease,action,controller:new AbortController()};active=ticket;
  if(action==='withdraw')withdrawPending=true;
  phase='loading';issue=null;emit();
  if(active!==ticket)return false;
  try{
   const result=await request(cmd,ticket.lease,ticket.controller.signal);
   if(active!==ticket||lease!==ticket.lease||ticket.controller.signal.aborted)return false;
   if(shape(result,['ok','code'])&&result.ok===false&&codes.includes(result.code)){
    if(['unauthorized','authorization_changed'].includes(result.code))detach();else reconcile(result.code);
    return false;
   }
   if(!shape(result,['ok','state'])||result.ok!==true||!validPreferenceState(result.state)){reconcile('unavailable');return false}
   const s=result.state;
   if(s.revision<revision||(!read&&(s.revision!==cmd.expectedRevision+1||s.enabled!==(action!=='withdraw')||JSON.stringify(s.selected)!==JSON.stringify(action==='setTopics'?cmd.selected:[])))){reconcile('unavailable');return false}
   active=null;revision=s.revision;state={enabled:s.enabled,revision:s.revision,selected:[...s.selected]};phase='ready';issue=null;
   // Reading disabled state cannot rule out a cancelled, still-running enable.
   // Only successful CAS withdrawal advances the tombstone.
   if(action==='withdraw')withdrawPending=false;
   emit();return true;
  }catch{if(active!==ticket||lease!==ticket.lease)return false;reconcile('unavailable');return false}
 }
 return Object.freeze({snapshot,attach,detach,refresh:()=>run('get'),enable:()=>run('enable'),setTopics:ids=>run('setTopics',ids),reset:()=>run('reset'),
  withdraw(){
   if(!lease)return Promise.resolve(false);
   if(active?.action==='withdraw')return Promise.resolve(false);
   if(active||phase!=='ready'||!state){withdrawPending=true;reconcile('withdraw_reconcile');return Promise.resolve(false)}
   return run('withdraw');
  }
 });
}
