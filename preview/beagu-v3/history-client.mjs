// Unmounted, consent-gated history coordinator. No raw chat storage.
import {validHistoryCommand,validatedMemoryReply} from './memory-protocol.mjs';
const deletion=['historyReset','historyWithdraw','historyDelete'];
const valid=m=>m&&typeof m==='object'&&!Array.isArray(m)&&Object.keys(m).length===2&&deletion.includes(m.action)&&Number.isSafeInteger(m.expectedRevision)&&m.expectedRevision>=0;
const equal=(a,b)=>a===null?b===null:valid(b)&&a.action===b.action&&a.expectedRevision===b.expectedRevision;
const copy=x=>JSON.parse(JSON.stringify(x));
export function createHistoryJournal({storage,scope,previousScopes=[]}={}){
 const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
 if(!hex(scope)||!Array.isArray(previousScopes)||previousScopes.length>1||previousScopes.some(s=>!hex(s)||s===scope)||!storage||!['getItem','setItem','removeItem'].every(k=>typeof storage[k]==='function'))throw Error('invalid history journal');
 const keys=[scope,...previousScopes].map(s=>'beagu-v3:history-delete:v1:'+s);
 function locate(){
  let found=null;
  for(const key of keys){
   const raw=storage.getItem(key);if(raw===null)continue;
   if(found||typeof raw!=='string'||raw.length>160)throw Error('history journal unavailable');
   const marker=JSON.parse(raw);if(!valid(marker))throw Error('invalid history marker');
   found={key,marker};
  }
  return found;
 }
 const load=()=>locate()?.marker??null;
 return Object.freeze({load,save(marker,previous){
  const found=locate();if(!valid(marker)||!equal(found?.marker??null,previous))throw Error('history marker changed');
  storage.setItem(found?.key??keys[0],JSON.stringify(marker));if(!equal(load(),marker))throw Error('history marker unavailable');
 },clear(previous){
  const found=locate();if(!found||!equal(found.marker,previous))throw Error('history marker changed');
  storage.removeItem(found.key);if(load()!==null)throw Error('history marker unavailable');
 }});
}
export function createHistoryClient({request,onChange=()=>{}}={}){
 if(typeof request!=='function'||typeof onChange!=='function')throw Error('invalid history client');
 let lease=null,journal=null,allowed=false,active=null,state=null,revision=-1,marker=null,blocked=false,phase='detached',issue=null;
 const snapshot=()=>({phase,issue,enabled:allowed&&phase==='ready'&&!marker&&!blocked&&state?.enabled===true,entries:allowed&&phase==='ready'&&!marker&&!blocked&&state?.enabled?copy(state.entries):[],pending:!!marker||blocked,
  canRefresh:!!lease&&allowed&&!active&&!blocked,canEnable:allowed&&phase==='ready'&&!marker&&!blocked&&state?.enabled===false,
  canDelete:allowed&&phase==='ready'&&!marker&&!blocked&&state?.enabled===true&&state.entries.length>0,
  canReset:allowed&&phase==='ready'&&!blocked&&state?.enabled===true&&(!marker||marker.action!=='historyWithdraw'),
  canWithdraw:allowed&&phase==='ready'&&!blocked&&(state?.enabled===true||!!marker)});
 const emit=()=>{try{onChange(snapshot())}catch{}};
 function cancel(){const prev=active;active=null;prev?.controller.abort()}
 function hide(next,code=null){cancel();state=null;phase=next;issue=code;emit()}
 function detach(){lease=null;journal=null;allowed=false;revision=-1;marker=null;blocked=false;hide('detached')}
 function journalFailure(){blocked=true;hide('reconcile','journal_unavailable')}
 function attach(next,{historyJournal}={}){
  if(!next||typeof next!=='object'||!Object.isFrozen(next)||!historyJournal||!['load','save','clear'].every(k=>typeof historyJournal[k]==='function'))throw Error('verified lease and history journal required');
  detach();lease=next;journal=historyJournal;
  try{marker=journal.load();if(marker!==null&&!valid(marker))throw Error('invalid marker');phase='idle';emit()}catch{journalFailure()}
 }
 function setPreference(s){
  const next=s?.phase==='ready'&&s.enabled===true&&!s.withdrawPending;
  if(next===allowed)return;
  allowed=next;hide(lease?'idle':'detached',next?null:'preference_required');
 }
 function checkJournal(){try{if(!equal(journal.load(),marker))throw Error('journal changed');return true}catch{journalFailure();return false}}
 function persist(action){
  const next={action,expectedRevision:state.revision};
  try{journal.save(next,marker);marker=next;return true}catch{journalFailure();return false}
 }
 // Goal-state proof, not a receipt for a specific deletion transaction.
 function confirmed(h){return marker&&h.revision>marker.expectedRevision&&h.entries.length===0&&(marker.action!=='historyWithdraw'||!h.enabled)}
 async function run(action,year,ids,index,edition){
  if(!lease||!allowed||active||blocked||!checkJournal())return false;
  const read=action==='historyList';
  if(!read&&(phase!=='ready'||!state))return false;
  if(action==='historyEnable'&&!snapshot().canEnable||action==='historyReset'&&!snapshot().canReset||action==='historyWithdraw'&&!snapshot().canWithdraw||action==='recordResearch'&&!snapshot().enabled||action==='historyDelete'&&(!snapshot().canDelete||!Number.isSafeInteger(index)||index<0||index>=state.entries.length))return false;
  const cmd=read?{action}:action==='recordResearch'?{action,expectedRevision:state.revision,year,ids:Array.isArray(ids)?[...ids]:ids,edition}:action==='historyDelete'?{action,expectedRevision:state.revision,index}:{action,expectedRevision:state.revision};
  const expectedRemaining=action==='historyDelete'?copy(state.entries.filter((_,i)=>i!==index)):null;
  if(!validHistoryCommand(cmd))return false;
  if(deletion.includes(action)&&!persist(action))return false;
  const ticket={lease,controller:new AbortController()};active=ticket;phase='loading';issue=null;emit();
  const current=()=>active===ticket&&lease===ticket.lease&&allowed&&!ticket.controller.signal.aborted;
  if(!current())return false;
  try{
   const r=await request(cmd,ticket.lease,ticket.controller.signal);
   if(!current()||!checkJournal())return false;
   if(r?.ok===false&&['unauthorized','authorization_changed'].includes(r.code)){detach();return false}
   const safe=validatedMemoryReply(cmd,r);
   if(!safe||safe.history.revision<revision){hide('reconcile',r?.ok===false&&['conflict','consent_required','edition_changed','timeout','busy','cancelled','rate_limited'].includes(r.code)?r.code:'unavailable');return false}
   const h=safe.history;
   // Direct exact result proves indexed deletion; an ambiguous write
   // cannot be resolved by retrying an index against a different revision.
   if(action==='historyDelete'&&JSON.stringify(h.entries)!==JSON.stringify(expectedRemaining)){hide('reconcile','delete_unconfirmed');return false}
   if(action==='historyDelete'||confirmed(h)){try{journal.clear(marker);marker=null}catch{journalFailure();return false}}
   active=null;state=h;revision=h.revision;phase='ready';issue=marker?'delete_unconfirmed':null;emit();return true;
  }catch{if(current())hide('reconcile','unavailable');return false}
 }
 return Object.freeze({snapshot,attach,detach,setPreference,refresh:()=>run('historyList'),enable:()=>run('historyEnable'),reset:()=>run('historyReset'),remove:index=>run('historyDelete',undefined,undefined,index),withdraw:()=>run('historyWithdraw'),record:(year,ids,edition)=>run('recordResearch',year,ids,undefined,edition)});
}
