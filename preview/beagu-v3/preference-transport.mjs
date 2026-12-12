// DEV-0713: unmounted Fetch adapter for the server-only preference contract.
// No cookies, provider, database, endpoint registration or browser persistence.
import {validPreferenceCommand,validPreferenceState} from './preference-contract.mjs';
import {validWithdrawalCommand,validatedWithdrawalReply} from './withdrawal-protocol.mjs';
import {withDeadline} from './chat-lifecycle.mjs';
const failure=code=>({ok:false,code});
const errors=Object.freeze({unsupported:400,unauthorized:401,authorization_changed:403,consent_required:409,conflict:409,cancelled:408,unavailable:503});
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const validOrigin=o=>{try{return typeof o==='string'&&o.startsWith('https://')&&new URL(o).origin===o}catch{return false}};
export function createPreferenceTransport({handle,origins,maxBytes=512,bodyDeadlineMs=1000,operationDeadlineMs=3000,maxConcurrent=16,withdrawalReceipts=false}={}){
 if(typeof withdrawalReceipts!=='boolean'||typeof handle!=='function'||!Array.isArray(origins)||!origins.length||!origins.every(validOrigin)||!Number.isSafeInteger(maxConcurrent)||maxConcurrent<1||maxConcurrent>128||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>4096||![bodyDeadlineMs,operationDeadlineMs].every(n=>Number.isSafeInteger(n)&&n>0&&n<=5000))throw Error('invalid transport configuration');
 const allowed=new Set(origins);let active=0;
 return async function transport(req){
  const origin=req.headers.get('origin');
  const headers={'Cache-Control':'private, no-store, max-age=0','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Vary':'Origin'};
  if(allowed.has(origin))headers['Access-Control-Allow-Origin']=origin;
  const reply=(status,value)=>new Response(JSON.stringify(value),{status,headers});
  if(!allowed.has(origin))return reply(403,failure('origin_denied'));
  if(req.method==='OPTIONS'){
   const names=(req.headers.get('access-control-request-headers')||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
   if(req.headers.get('access-control-request-method')!=='POST'||names.some(n=>!['content-type','x-beagu-session'].includes(n)))return reply(403,failure('preflight_denied'));
   return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type, X-Beagu-Session','Vary':'Origin, Access-Control-Request-Method, Access-Control-Request-Headers'}});
  }
  if(req.method!=='POST')return reply(405,failure('method_denied'));
  if(req.signal.aborted)return reply(408,failure('cancelled'));
  const token=req.headers.get('x-beagu-session');
  if(typeof token!=='string'||! /^[a-f0-9]{64}$/.test(token))return reply(401,failure('unauthorized'));
  if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reply(415,failure('content_type'));
  const encoding=req.headers.get('content-encoding');
  if(encoding!==null&&encoding.toLowerCase()!=='identity')return reply(415,failure('content_type'));
  const length=req.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes))return reply(413,failure('body_too_large'));
  let reader,timer,onAbort,timedOut=false,data;
  try{
   if(!req.body)return reply(400,failure('unsupported'));
   reader=req.body.getReader();
   const cancelRead=()=>{void reader.cancel().catch(()=>{})};
   timer=setTimeout(()=>{timedOut=true;cancelRead()},bodyDeadlineMs);
   onAbort=cancelRead;req.signal.addEventListener('abort',onAbort,{once:true});if(req.signal.aborted)cancelRead();
   const bytes=new Uint8Array(maxBytes);let size=0;
   while(true){const {done,value}=await reader.read();if(done)break;if(size+value.byteLength>maxBytes){cancelRead();return reply(413,failure('body_too_large'))}bytes.set(value,size);size+=value.byteLength;}
   if(timedOut)return reply(408,failure('timeout'));
   if(req.signal.aborted)return reply(408,failure('cancelled'));
   if(length!==null&&Number(length)!==size)return reply(400,failure('unsupported'));
   data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)));
  }catch{return reply(timedOut||req.signal.aborted?408:400,failure(timedOut?'timeout':req.signal.aborted?'cancelled':'unsupported'))}
  finally{clearTimeout(timer);if(onAbort)req.signal.removeEventListener('abort',onAbort);reader?.releaseLock()}
  if(req.signal.aborted)return reply(408,failure('cancelled'));
  const receipt=withdrawalReceipts&&validWithdrawalCommand(data);
  if(!receipt&&!validPreferenceCommand(data))return reply(400,failure('unsupported'));
  if(active>=maxConcurrent)return reply(503,failure('busy'));
  active++;let started=false;
  // Timeout/cancellation after a mutation begins is an UNKNOWN commit outcome.
  // The client must re-read with live auth before retrying; never auto-repeat a mutation.
  try{
   const result=await withDeadline(req.signal,async signal=>{started=true;try{return await handle(data,token,signal)}finally{active--}},operationDeadlineMs);
   if(req.signal.aborted)return reply(408,failure('cancelled'));
   if(receipt&&result?.ok===true){const checked=validatedWithdrawalReply(data,result);return checked?reply(200,checked):reply(503,failure('unavailable'))}
   if(!receipt&&exact(result,['ok','state'])&&result.ok===true&&validPreferenceState(result.state)){
    const s=result.state;
    if(data.action!=='get'&&(s.revision!==data.expectedRevision+1||s.enabled!==(data.action!=='withdraw')||JSON.stringify(s.selected)!==JSON.stringify(data.action==='setTopics'?data.selected:[])))return reply(503,failure('unavailable'));
    return reply(200,{ok:true,state:{enabled:s.enabled,revision:s.revision,selected:[...s.selected]}});
   }
   const code=result?.ok===false&&Object.hasOwn(errors,result.code)?result.code:'unavailable';
   return reply(errors[code],failure(code));
  }catch(e){return req.signal.aborted?reply(408,failure('cancelled')):e?.message==='timeout'?reply(504,failure('timeout')):reply(503,failure('unavailable'))}
  finally{if(!started)active--}
 };
}
