// DEV-0713: unmounted client adapter; endpoint is a proposed, NOT installed route.
import {validHistoryCommand,validatedMemoryReply} from './memory-protocol.mjs';
import {withDeadline} from './chat-lifecycle.mjs';
import {validWithdrawalScopes} from './withdrawal-journal.mjs';
import {validPreferenceCommand,validPreferenceState} from './preference-contract.mjs';
import {validWithdrawalCommand,validatedWithdrawalReply} from './withdrawal-protocol.mjs';
export const PREFERENCE_ENDPOINT='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-v3-preferences';
export const MEMORY_ENDPOINT='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-v3-memory';
export const HISTORY_RESPONSE_LIMIT=32768;
const TOKEN=/^[a-f0-9]{64}$/;
const errors={400:['invalid_selection'],429:['rate_limited'],401:['unauthorized'],403:['authorization_changed'],409:['conflict','consent_required','edition_changed'],408:['cancelled','timeout'],503:['busy','unavailable'],504:['timeout']};
const fail=code=>({ok:false,code});
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
async function json(response,limit=4096){
 if(response.redirected||response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||!response.body)throw Error('unavailable');
 const declared=response.headers.get('content-length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw Error('unavailable');
 const reader=response.body.getReader(),bytes=new Uint8Array(limit);let n=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;if(n+value.byteLength>limit){void reader.cancel().catch(()=>{});throw Error('unavailable')}bytes.set(value,n);n+=value.byteLength}}
 finally{reader.releaseLock()}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)));
}
export function createPreferenceSession({endpoint,readToken,verify,fetcher,onLease,clock=Date.now,verifyMs=12000,requestMs=4000,withdrawalReceipts=false,withdrawalRotation=false,memoryTransport=false}={}){
 if(typeof memoryTransport!=='boolean'||typeof withdrawalRotation!=='boolean'||(withdrawalRotation&&!withdrawalReceipts)||typeof withdrawalReceipts!=='boolean'||endpoint!==(memoryTransport?MEMORY_ENDPOINT:PREFERENCE_ENDPOINT)||![readToken,verify,fetcher,onLease,clock].every(f=>typeof f==='function')||![verifyMs,requestMs].every(n=>Number.isSafeInteger(n)&&n>0&&n<=12000))throw Error('invalid configuration');
 let current=null,verification=null,disposed=false,timer=null,scope=null,scopeToken="";const active=new Set();
 const token=()=>{try{const t=readToken();return typeof t==='string'&&TOKEN.test(t)?t:''}catch{return ''}};
 function revoke(){if(disposed||token()!==scopeToken){scope=null;scopeToken=""}clearTimeout(timer);timer=null;current=null;const v=verification;verification=null;v?.abort();for(const c of active)c.abort();try{onLease(null)}catch{}}
 function valid(lease){return !!current&&current.lease===lease&&current.token===token()&&current.expiresAt>clock()}
 function schedule(){if(!current)return;const delay=current.expiresAt-clock();if(delay<=0){revoke();return}timer=setTimeout(schedule,Math.min(delay,2147483647))}
 async function revalidate(){
  if(disposed)return false;revoke();const t=token();if(!t)return false;
  const c=new AbortController();verification=c;
  try{
   const data=await withDeadline(c.signal,async signal=>{const r=await verify(t,signal);if(r.status!==200)throw Error('unauthorized');return json(r)},verifyMs);
   if(disposed||verification!==c||c.signal.aborted||token()!==t)return false;
   const expiry=typeof data?.expires_at==='string'?Date.parse(data.expires_at):NaN;
   if(data?.level!==2||data.provisional!==false||!Number.isFinite(expiry)||expiry<=clock())return false;
   // Continuity is opaque and memory-only; never follows a changed token.
   if(!scope||scopeToken!==t){scope=Object.freeze({});scopeToken=t}
   // The current production verifier does not supply this future domain-separated scope.
   const receiptScope=withdrawalReceipts?data.withdrawal_scope:null;
   const previousScopes=withdrawalRotation?data.withdrawal_previous_scopes:[];
   if(withdrawalReceipts&&(!validWithdrawalScopes(receiptScope,previousScopes)||receiptScope===t||
    (withdrawalRotation?(!Array.isArray(previousScopes)||previousScopes.length!==1||previousScopes.includes(t)):Object.hasOwn(data,'withdrawal_previous_scopes'))))return false;
   const lease=Object.freeze({});current={lease,token:t,expiresAt:expiry};schedule();onLease(lease,scope,receiptScope,Object.freeze([...previousScopes]));return valid(lease);
  }catch{if(verification===c)revoke();return false}
  finally{if(verification===c)verification=null}
 }
 async function request(command,lease,signal){
  if(disposed||!valid(lease)){if(current?.lease===lease)revoke();return fail('unauthorized')}
  const receipt=withdrawalReceipts&&validWithdrawalCommand(command);
  const history=memoryTransport&&validHistoryCommand(command);
  if(!receipt&&!history&&!validPreferenceCommand(command))return fail('unavailable');
  const receiptCommand=receipt||history?JSON.parse(JSON.stringify(command)):null;
  if(!signal||signal.aborted)return fail('cancelled');
  if(active.size)return fail('busy');
  const body=JSON.stringify(receiptCommand??command),c=new AbortController();active.add(c);
  const cancel=()=>c.abort();signal.addEventListener('abort',cancel,{once:true});if(signal.aborted)cancel();
  try{
   const result=await withDeadline(c.signal,async inner=>{
    if(!valid(lease)||inner.aborted)return fail('authorization_changed');
    const r=await fetcher(endpoint,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json','X-Beagu-Session':current.token},body,signal:inner});
    if(!valid(lease)||inner.aborted)return fail('authorization_changed');
    if(r.status===401||r.status===403)return fail('authorization_changed');
    const data=await json(r,history?HISTORY_RESPONSE_LIMIT:4096);
    if(r.status===200&&history)return validatedMemoryReply(receiptCommand,data)??fail('unavailable');
    if(r.status===200&&receipt)return validatedWithdrawalReply(receiptCommand,data)??fail('unavailable');
    if(r.status===200&&exact(data,['ok','state'])&&data.ok===true&&validPreferenceState(data.state))return {ok:true,state:{enabled:data.state.enabled,revision:data.state.revision,selected:[...data.state.selected]}};
    if(exact(data,['ok','code'])&&data.ok===false&&errors[r.status]?.includes(data.code))return fail(data.code);
    return fail('unavailable');
   },requestMs);
   if(!valid(lease)||result.code==='authorization_changed'){if(current?.lease===lease)revoke();return fail('authorization_changed')}
   return c.signal.aborted?fail('cancelled'):result;
  }catch(e){if(!valid(lease)){if(current?.lease===lease)revoke();return fail('authorization_changed')}return fail(c.signal.aborted?'cancelled':e?.message==='timeout'?'timeout':'unavailable')}
  finally{active.delete(c);signal.removeEventListener('abort',cancel)}
 }
 return Object.freeze({revalidate,revoke,request,dispose(){disposed=true;revoke()}});
}
// Invalidate only. Never auto-restore a previous account's personalization after an auth event.
export function bindPreferenceAuthEvents({session,win,doc,store}={}){
 if(!session||!win||!doc)throw Error('invalid events');
 const key='beagu-level-session-v1',off=[];
 const add=(target,event,handler)=>{target.addEventListener(event,handler);off.push(()=>target.removeEventListener(event,handler))};
 const revoke=()=>session.revoke();
 for(const event of ['beagu:level-state-change','beagu:participation-logged-out','beagu:challenge-access-revoked','pagehide','focus'])add(win,event,revoke);
 add(win,'pageshow',e=>{if(e.persisted)revoke()});
 add(win,'beagu:level-state-updated',e=>{if(e.detail?.level!==2||e.detail?.provisional!==false)revoke()});
 add(win,'storage',e=>{if(store&&e.storageArea===store&&(e.key===key||e.key===null))revoke()});
 add(doc,'visibilitychange',revoke);
 return ()=>{for(const fn of off)fn();session.dispose()};
}
