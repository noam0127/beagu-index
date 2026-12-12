// DEV-0713: isolated adapter for the existing level-api check(req) contract.
// Not an HTTP endpoint. Only a trusted server transport may open a context.
// Do not use the browser badge, verify response, caller body or client cache as authorization.
import {validSchoolApiRequest} from './school-evidence.mjs';
import {validHistoryRequest} from './school-annual-evidence.mjs';
const tokenPattern=/^[a-f0-9]{64}$/;
const validIdentity=v=>v===null||(typeof v==="string"&&v.length>0&&v.length<=128);
const hashToken=async token=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),x=>x.toString(16).padStart(2,"0")).join("");
export function createLevelAuthorizer({checkSession,digestToken=hashToken,clock=Date.now,callSchoolApi=null}={}){
 if(![checkSession,digestToken,clock].every(f=>typeof f==="function"))throw Error("invalid configuration");
 if(callSchoolApi!==null&&typeof callSchoolApi!=='function')throw Error('invalid school API');
 const contexts=new WeakMap();
 function open(rawHeader){
  // rawHeader is read from X-Beagu-Session by the trusted transport, not JSON.
  // Null means truly absent; a presented invalid token must never downgrade to Lv0.
  const token=typeof rawHeader==="string"?rawHeader.trim():null;
  const context=Object.freeze({});
  contexts.set(context,{token,anonymous:rawHeader===null,expiresAt:clock()+60000,revision:0,previous:null});
  return context;
 }
 async function authorize(context,signal){
  const state=contexts.get(context);
  if(!state||signal?.aborted)return null;
  if(state.anonymous){
   // Shared anonymous bucket, public research only; not an individual identity.
   return state.expiresAt>clock()?{subject:"anonymous_public",level:0,revision:0,expiresAt:state.expiresAt}:null;
  }
  if(typeof state.token!=="string"||!tokenPattern.test(state.token))return null;
  // Integration must call existing server check on EVERY invocation; it checks the
  // hashed session row and earned-visitor revocation. No fallback or completed cache.
  const row=await checkSession(state.token,signal);
  if(signal?.aborted||!row||![1,2].includes(row.access_level)||typeof row.expires_at!=="string"||
     !validIdentity(row.identity_visitor_id)||!validIdentity(row.identity_campaign)||
     (Object.hasOwn(row,"level3_account_id")&&!validIdentity(row.level3_account_id)))return null;
  const expiresAt=Date.parse(row.expires_at);
  if(!Number.isSafeInteger(expiresAt)||expiresAt<=clock())return null;
  // Keep authorization fields server-local. The public broker passes only card IDs to AI.
  const signature=JSON.stringify([row.access_level,expiresAt,row.identity_visitor_id,row.identity_campaign,row.level3_account_id??null]);
  const digest=await digestToken(state.token);
  if(signal?.aborted||expiresAt<=clock()||typeof digest!=="string"||!tokenPattern.test(digest))return null;
  if(state.previous!==null&&state.previous!==signature)state.revision++;
  state.previous=signature;
  return {subject:"session_"+digest,level:row.access_level,revision:state.revision,expiresAt};
 }
 // The trusted server transport receives only the bound token and fixed request.
 async function readLevelApi(context,body,signal){
  if(callSchoolApi===null||(!validSchoolApiRequest(body)&&!validHistoryRequest(body))||signal?.aborted)throw Error('school API unavailable');
  const safe=JSON.parse(JSON.stringify(body)),state=contexts.get(context);
  const before=await authorize(context,signal);
  if(!state||!before||state.anonymous||before.level<safe.viewLevel||signal?.aborted)throw Error('school API denied');
  const response=await callSchoolApi(state.token,safe,signal);
  const after=await authorize(context,signal);
  if(signal?.aborted||!after||after.subject!==before.subject||after.level!==before.level||after.revision!==before.revision||after.expiresAt!==before.expiresAt)throw Error('school API denied');
  return response;
 }
 return {open,authorize,...(callSchoolApi===null?{}:{readLevelApi})};
}
