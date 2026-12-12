// DEV-0713: unmounted server-only preference contract. No database or AI call.
// Store only fixed topic IDs and consent. Never store questions, school IDs or raw session tokens.
import {validWithdrawalCommand,validatedWithdrawalReply} from './withdrawal-protocol.mjs';
const topics=['school','culture','compare','game','guide'];
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const revision=n=>Number.isSafeInteger(n)&&n>=0;
const validTopics=a=>Array.isArray(a)&&a.length<=topics.length&&new Set(a).size===a.length&&a.every(x=>topics.includes(x));
const validState=s=>exact(s,['enabled','revision','selected'])&&typeof s.enabled==='boolean'&&revision(s.revision)&&validTopics(s.selected)&&(s.enabled||s.selected.length===0);
const copy=s=>({enabled:s.enabled,revision:s.revision,selected:[...s.selected]});
const fail=code=>({ok:false,code});
const initial=()=>({enabled:false,revision:0,selected:[]});
function validCommand(c){
 if(c?.action==='get')return exact(c,['action']);
 if(c?.action==='setTopics')return exact(c,['action','expectedRevision','selected'])&&revision(c.expectedRevision)&&validTopics(c.selected);
 return ['enable','reset','withdraw'].includes(c?.action)&&exact(c,['action','expectedRevision'])&&revision(c.expectedRevision);
}
// The eventual database transaction must reproduce this transition under a per-principal lock/CAS.
// A withdrawal deletes topics but retains a monotonic revision tombstone to prevent stale resurrection.
export function transitionPreference(stored,command){
 if(!validCommand(command))return fail('unsupported');
 const s=stored===null?initial():stored;
 if(!validState(s))return fail('unavailable');
 if(command.action==='get')return {ok:true,state:copy(s)};
 if(command.expectedRevision!==s.revision)return fail('conflict');
 if(s.revision===Number.MAX_SAFE_INTEGER)return fail('unavailable');
 if(['setTopics','reset'].includes(command.action)&&!s.enabled)return fail('consent_required');
 if(command.action==='enable'&&s.enabled)return fail('conflict');
 const enabled=command.action==='withdraw'?false:command.action==='enable'?true:s.enabled;
 const selected=command.action==='setTopics'?[...command.selected]:[];
 return {ok:true,state:{enabled,revision:s.revision+1,selected}};
}
const tokenPattern=/^[a-f0-9]{64}$/;
const hex=buf=>Array.from(new Uint8Array(buf),n=>n.toString(16).padStart(2,'0')).join('');
const bytes=new TextEncoder();
// A stable visitor is not a general account. Lv0/Lv1 remain memory-only until a stable account exists.
export function createPreferenceContract({checkSession,executeAuthorized,secret,clock=Date.now,withdrawalReceipts=false}={}){
 if(typeof withdrawalReceipts!=='boolean'||![checkSession,executeAuthorized,clock].every(f=>typeof f==='function')||!(secret instanceof Uint8Array)||secret.length!==32)throw Error('invalid configuration');
 const key=crypto.subtle.importKey('raw',new Uint8Array(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 async function auth(token,signal){
  if(signal?.aborted||typeof token!=='string'||!tokenPattern.test(token))return null;
  const row=await checkSession(token,signal);
  if(signal?.aborted||row?.access_level!==2||row.identity_campaign!=='2026'||typeof row.identity_visitor_id!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(row.identity_visitor_id)||typeof row.expires_at!=='string')return null;
  const expiresAt=Date.parse(row.expires_at);
  if(!Number.isSafeInteger(expiresAt)||expiresAt<=clock())return null;
  const principal=hex(await crypto.subtle.sign('HMAC',await key,bytes.encode('beagu-v3-preferences:2026:'+row.identity_visitor_id)));
  if(signal?.aborted||expiresAt<=clock())return null;
  return {principal,expiresAt};
 }
 return async function handle(command,token,signal){
  const receipt=withdrawalReceipts&&validWithdrawalCommand(command);
  if(!receipt&&!validCommand(command))return fail('unsupported');
  if(signal?.aborted)return fail('cancelled');
  // Clone before awaiting so a mutable caller cannot alter an authorized operation.
  const c=receipt?(command.action==='withdrawalReceipt'?{action:command.action,receiptId:command.receiptId}:{action:command.action,receiptId:command.receiptId,expectedRevision:command.expectedRevision}):command.action==='get'?{action:'get'}:command.action==='setTopics'?{action:command.action,expectedRevision:command.expectedRevision,selected:[...command.selected]}:{action:command.action,expectedRevision:command.expectedRevision};
  try{
   const before=await auth(token,signal);if(!before)return fail(signal?.aborted?'cancelled':'unauthorized');
   const sessionDigest=hex(await crypto.subtle.digest('SHA-256',bytes.encode(token)));
   if(signal?.aborted)return fail('cancelled');
   // REQUIRED: executeAuthorized must check the live session, earned identity, expiry and principal
   // within the same transaction as CAS. Never treat this outer check alone as write authorization.
   const result=await executeAuthorized({principal:before.principal,sessionDigest,expiresAt:before.expiresAt,command:c},signal);
   if(signal?.aborted)return fail('cancelled');
   const after=await auth(token,signal);
   if(signal?.aborted)return fail('cancelled');
   if(!after||before.principal!==after.principal||before.expiresAt!==after.expiresAt)return fail('authorization_changed');
   if(exact(result,['ok','code'])&&result.ok===false&&['conflict','consent_required','unauthorized','unavailable'].includes(result.code))return fail(result.code);
   if(receipt)return validatedWithdrawalReply(c,result)??fail('unavailable');
   if(!exact(result,['ok','state'])||result.ok!==true||!validState(result.state))return fail('unavailable');
   const s=result.state;
   if(c.action!=='get'&&(s.revision!==c.expectedRevision+1||s.enabled!==(c.action!=='withdraw')||JSON.stringify(s.selected)!==JSON.stringify(c.action==='setTopics'?c.selected:[])))return fail('unavailable');
   return {ok:true,state:copy(s)};
  }catch{return fail(signal?.aborted?'cancelled':'unavailable')}
 };
}

export {validCommand as validPreferenceCommand,validState as validPreferenceState};
