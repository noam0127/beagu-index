// DEV-0713: explicit browser transport candidate. No live endpoint, token storage,
// external model or auto activation. All real authorization remains server-side.
import {createBedubaseWatchClient} from './bedubase-watch.mjs';
import {withDeadline} from './chat-lifecycle.mjs';
import {bedubaseCommand} from './bedubase-panel.mjs';
import {schoolCommand} from './school-panel-evidence.mjs';
const tokenOk=t=>typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const fail=code=>({ok:false,code});
const codes={400:['unsupported'],401:['unauthorized'],403:['authorization_changed','level_locked','source_locked'],408:['cancelled','timeout'],409:['reference_changed'],429:['rate_limited'],503:['busy','source_unavailable','source_stale','unavailable'],504:['timeout']};
function canonical(req){
 if(!exact(req,['mode','queries'])||![0,1,2].includes(req.mode)||!Array.isArray(req.queries)||req.queries.length!==1)return null;
 const q=req.queries[0],m=req.mode;if(!q)return null;let c=null;
 if(q.source==='bedubaseApproved')c=bedubaseCommand(m,q.room,q.year,q.metric);
 else if(q.source==='schoolAnnual')c=schoolCommand(m,'annual',q.schoolIds);
 else if(q.source==='schoolBasicStats'||q.source==='schoolExtended')c=schoolCommand(m,q.source==='schoolBasicStats'?'basic':'extended',[q.schoolId]);
 else if(q.source==='publicResearch'&&[2023,2024,2025,2026,'change'].includes(q.year))c={mode:m,queries:[{source:q.source,year:q.year}]};
 else if(q.source==='researchDeep'&&m===2)c={mode:m,queries:[{source:q.source,years:[2023,2024,2025,2026]}]};
 return c&&JSON.stringify(c)===JSON.stringify(req)?c:null;
}
const noStore=r=>r.headers.get('cache-control')?.split(',').some(x=>x.trim().toLowerCase()==='no-store');
async function boundedJson(r,signal,limit){
 if(r.redirected||r.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||!r.body)throw Error('invalid response');
 const length=r.headers.get('content-length');if(length!==null&&(!/^\d+$/.test(length)||Number(length)>limit)){void r.body.cancel().catch(()=>{});throw Error('too large')}
 const reader=r.body.getReader(),bytes=new Uint8Array(limit);let n=0;
 const cancel=()=>{void reader.cancel().catch(()=>{})};signal.addEventListener('abort',cancel,{once:true});
 try{if(signal.aborted)throw Error('cancelled');while(true){const {done,value}=await reader.read();if(signal.aborted)throw Error('cancelled');if(done)break;if(n+value.byteLength>limit){cancel();throw Error('too large')}bytes.set(value,n);n+=value.byteLength}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,n)))}
 finally{signal.removeEventListener('abort',cancel);reader.releaseLock()}
}
export function createIntelligenceBrowserSession({endpointOrigin,readToken,verify,fetcher,onLease,clock=Date.now,deadlineMs=7000,maxBytes=262144}={}){
 if(typeof endpointOrigin!=='string'||!endpointOrigin.startsWith('https://')||new URL(endpointOrigin).origin!==endpointOrigin||![readToken,verify,fetcher,onLease,clock].every(f=>typeof f==='function')||!Number.isSafeInteger(deadlineMs)||deadlineMs<1||deadlineMs>10000||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>524288)throw Error('invalid browser transport');
 const queryUrl=endpointOrigin+'/v3/intelligence',watchUrl=endpointOrigin+'/v3/bedubase/watch';
 let current=null,verification=null,disposed=false,timer=null;const active=new Set();
 const token=()=>{try{const t=readToken();return tokenOk(t)?t:null}catch{return null}};
 function revoke(){clearTimeout(timer);timer=null;current=null;verification?.abort();verification=null;for(const c of active)c.abort();onLease(null)}
 const isCurrent=lease=>!disposed&&!!current&&current.lease===lease&&current.expiresAt>clock()&&token()===current.token;
 const valid=lease=>!disposed&&(lease===null?current===null:isCurrent(lease));
 function schedule(){if(!current)return;if(!isCurrent(current.lease)){revoke();return}timer=setTimeout(schedule,Math.max(1,Math.min(1000,current.expiresAt-clock())))}
 async function revalidate(){
  if(disposed)return false;revoke();const t=token();if(!t)return false;
  const c=new AbortController();verification=c;
  try{
   const data=await withDeadline(c.signal,async signal=>{const r=await verify(t,signal);if(r.status!==200||r.redirected)throw Error('unauthorized');return boundedJson(r,signal,4096)},deadlineMs);
   if(disposed||verification!==c||c.signal.aborted||token()!==t)return false;
   const expiresAt=typeof data?.expires_at==='string'?Date.parse(data.expires_at):NaN;
   if(![1,2].includes(data?.level)||data.provisional!==false||!Number.isSafeInteger(expiresAt)||expiresAt<=clock())return false;
   const lease=Object.freeze({});current={lease,token:t,level:data.level,expiresAt};schedule();onLease(Object.freeze({lease,level:data.level,expiresAt}));return isCurrent(lease);
  }catch{if(verification===c)revoke();return false}
  finally{if(verification===c)verification=null}
 }
 function init(lease,signal,body){
  const headers={};if(lease!==null)headers['X-Beagu-Session']=current.token;
  if(body!==undefined)headers['Content-Type']='application/json';
  return {method:'POST',headers,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal,...(body===undefined?{}:{body})};
 }
 function bind(signal){const c=new AbortController();active.add(c);const cancel=()=>c.abort();signal.addEventListener('abort',cancel,{once:true});if(signal.aborted)cancel();return {c,release(){active.delete(c);signal.removeEventListener('abort',cancel)}}}
 async function request(req,lease,signal){
  const safe=canonical(req);if(!safe)return fail('unsupported');
  if(!signal||signal.aborted)return fail('cancelled');
  if(!valid(lease)||safe.mode>(current?.level??0))return fail('authorization_changed');
  const body=JSON.stringify(safe);if(new TextEncoder().encode(body).length>2048)return fail('unsupported');
  const {c,release}=bind(signal);
  try{
   const result=await withDeadline(c.signal,async inner=>{
    if(!valid(lease)||inner.aborted)return fail('authorization_changed');
    const r=await fetcher(queryUrl,init(lease,inner,body));
    if(!valid(lease)||inner.aborted||r.redirected||(r.url&&r.url!==queryUrl)||!noStore(r)){void r.body?.cancel().catch(()=>{});return fail('unavailable')}
    const data=await boundedJson(r,inner,maxBytes);
    if(r.status===200&&data?.ok===true)return data;
    return exact(data,['ok','code'])&&data.ok===false&&codes[r.status]?.includes(data.code)?data:fail('unavailable');
   },deadlineMs);
   if(!valid(lease))return fail('authorization_changed');
   if(['unauthorized','authorization_changed','level_locked'].includes(result.code)&&lease!==null)revoke();
   return c.signal.aborted?fail('cancelled'):result;
  }catch(e){return !valid(lease)?fail('authorization_changed'):fail(c.signal.aborted?'cancelled':e?.message==='timeout'?'timeout':'unavailable')}
  finally{release()}
 }
 const client=createBedubaseWatchClient({timeoutMs:30000,open:async(lease,signal)=>{
  if(!valid(lease)||signal.aborted)throw Error('authorization_changed');
  const r=await fetcher(watchUrl,init(lease,signal));
  if(!valid(lease)||signal.aborted||r.redirected||(r.url&&r.url!==watchUrl)||!noStore(r)){void r.body?.cancel().catch(()=>{});throw Error('unavailable')}
  return r;
 }});
 async function watch(lease,signal,onInvalid,renew=false,onContinuity=null){
  if(!signal||signal.aborted||typeof onInvalid!=='function'||!valid(lease))return false;
  const {c,release}=bind(signal);const cleanup=()=>{release();c.signal.removeEventListener('abort',cleanup)};
  c.signal.addEventListener('abort',cleanup,{once:true});
  const ready=await client(lease,c.signal,()=>{cleanup();onInvalid()},renew,onContinuity);
  if(!ready||!valid(lease)||c.signal.aborted){c.abort();cleanup();return false}
  return true;
 }
 return Object.freeze({request,watch,isCurrent,revalidate,revoke,dispose(){disposed=true;revoke()}});
}
