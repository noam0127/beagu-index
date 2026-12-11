// Explicit, unmounted integration. No account activation on import or auth event.
import {createPreferenceSession,bindPreferenceAuthEvents} from './preference-session.mjs';
import {createWithdrawalJournal} from './withdrawal-journal.mjs';
export function createPreferenceBridge({connectPanel,win,doc,store,withdrawalReceipts=false,withdrawalStorage,...options}={}){
 if(typeof withdrawalReceipts!=='boolean'||(withdrawalReceipts&&!withdrawalStorage)||typeof connectPanel!=='function'||!win||!doc)throw Error('invalid bridge');
 let panel=null,scope=null,disposed=false;
 const pending=new WeakSet();
 function observe(state){
  if(!scope)return;
  if(state.withdrawPending)pending.add(scope);
  else if(state.phase==='ready'||state.issue==='withdraw_confirmed')pending.delete(scope);
 }
 const session=createPreferenceSession({...options,withdrawalReceipts,onLease(lease,nextScope,receiptScope,previousScopes){
  if(!panel)return;
  if(!lease){panel.detach();scope=null;return}
  scope=nextScope;
  const withdrawalJournal=withdrawalReceipts?createWithdrawalJournal({storage:withdrawalStorage,scope:receiptScope,previousScopes}):null;
  panel.attach(lease,{recoverWithdrawal:pending.has(scope),withdrawalJournal});
 }});
 try{
  panel=connectPanel({request:session.request,onChange:observe});
  if(!panel||typeof panel.attach!=='function'||typeof panel.detach!=='function')throw Error('invalid panel');
  const unbind=bindPreferenceAuthEvents({session,win,doc,store});
  return Object.freeze({revalidate:()=>disposed?Promise.resolve(false):session.revalidate(),dispose(){if(disposed)return;disposed=true;unbind();scope=null}});
 }catch(e){session.dispose();throw e}
}
