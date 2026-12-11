// Unmounted pure transaction candidate. Caller MUST authorize the stable
// principal and atomically compare-and-write state and receipt together.
// Receipt ID is a random 128-bit operation ID, not an account ID or credential.
import {transitionPreference,validPreferenceState,validPreferenceCommand} from './preference-contract.mjs';
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const id=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const empty=()=>({state:{enabled:false,revision:0,selected:[]},lastWithdrawal:null});
const fail=code=>({ok:false,code});
const copy=s=>({enabled:s.enabled,revision:s.revision,selected:[...s.selected]});
const validRow=r=>exact(r,['state','lastWithdrawal'])&&validPreferenceState(r.state)&&(
 r.lastWithdrawal===null||(exact(r.lastWithdrawal,['id','revision'])&&id(r.lastWithdrawal.id)&&rev(r.lastWithdrawal.revision)&&r.lastWithdrawal.revision>0&&r.lastWithdrawal.revision<=r.state.revision&&
 (r.lastWithdrawal.revision!==r.state.revision||r.state.enabled===false))
);
const committed=revision=>({ok:true,receipt:{status:'committed',revision}});
const unknown=()=>({ok:true,receipt:{status:'unknown'}});
// nextRow is INTERNAL transaction data, never an HTTP response.
export function transitionWithWithdrawalReceipt(stored,command){
 const r=stored===null?empty():stored;
 const out=(result,nextRow=null)=>({result,nextRow});
 if(!validRow(r))return out(fail('unavailable'));
 const last=r.lastWithdrawal;
 if(command?.action==='withdrawalReceipt'){
  if(!exact(command,['action','receiptId'])||!id(command.receiptId))return out(fail('unsupported'));
  return out(last?.id===command.receiptId?committed(last.revision):unknown());
 }
 if(command?.action==='withdrawWithReceipt'){
  if(!exact(command,['action','receiptId','expectedRevision'])||!id(command.receiptId)||!rev(command.expectedRevision))return out(fail('unsupported'));
  // Duplicate returns historical evidence, never erases subsequent consent.
  if(last?.id===command.receiptId)return out(last.revision===command.expectedRevision+1?committed(last.revision):fail('conflict'));
  const result=transitionPreference(r.state,{action:'withdraw',expectedRevision:command.expectedRevision});
  if(!result.ok)return out(result);
  return out(committed(result.state.revision),{state:copy(result.state),lastWithdrawal:{id:command.receiptId,revision:result.state.revision}});
 }
 if(!validPreferenceCommand(command))return out(fail('unsupported'));
 const result=transitionPreference(r.state,command);
 if(!result.ok||command.action==='get')return out(result);
 return out(result,{state:copy(result.state),lastWithdrawal:command.action==='withdraw'?null:last?{...last}:null});
}
