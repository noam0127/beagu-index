// Explicit, unmounted integration. No account activation on import or auth event.
import {createPreferenceSession,bindPreferenceAuthEvents} from './preference-session.mjs';
import {createWithdrawalJournal} from './withdrawal-journal.mjs';
import {createHistoryJournal} from './history-client.mjs';
export function createPreferenceBridge({connectPanel,connectHistoryPanel,historyStorage,win,doc,store,withdrawalReceipts=false,withdrawalStorage,memoryTransport=false,...options}={}){
 if(typeof memoryTransport!=='boolean'||(memoryTransport&&(!withdrawalReceipts||!historyStorage||typeof connectHistoryPanel!=='function'))||typeof withdrawalReceipts!=='boolean'||(withdrawalReceipts&&!withdrawalStorage)||typeof connectPanel!=='function'||!win||!doc)throw Error('invalid bridge');
 let panel=null,history=null,scope=null,disposed=false;
 const pending=new WeakSet();
 function observe(state){
  history?.setPreference(state);
  if(!scope)return;
  if(state.withdrawPending)pending.add(scope);
  else if(state.phase==='ready'||state.issue==='withdraw_confirmed')pending.delete(scope);
 }
 const session=createPreferenceSession({...options,withdrawalReceipts,memoryTransport,onLease(lease,nextScope,receiptScope,previousScopes){
  if(!panel)return;
  if(!lease){history?.detach();panel.detach();scope=null;return}
  scope=nextScope;
  const withdrawalJournal=withdrawalReceipts?createWithdrawalJournal({storage:withdrawalStorage,scope:receiptScope,previousScopes}):null;
  if(history)history.attach(lease,{historyJournal:createHistoryJournal({storage:historyStorage,scope:receiptScope,previousScopes})});
  panel.attach(lease,{recoverWithdrawal:pending.has(scope),withdrawalJournal});
 }});
 try{
  panel=connectPanel({request:session.request,onChange:observe});
  if(!panel||typeof panel.attach!=='function'||typeof panel.detach!=='function')throw Error('invalid panel');
  if(memoryTransport){history=connectHistoryPanel({request:session.request});if(!history||!['attach','detach','setPreference'].every(k=>typeof history[k]==='function'))throw Error('invalid history panel')}
  const unbind=bindPreferenceAuthEvents({session,win,doc,store});
  return Object.freeze({revalidate:()=>disposed?Promise.resolve(false):session.revalidate(),dispose(){if(disposed)return;disposed=true;unbind();scope=null}});
 }catch(e){session.dispose();throw e}
}
