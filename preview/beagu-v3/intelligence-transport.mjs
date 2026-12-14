// DEV-0713: isolated HTTP boundary for deterministic intelligence reader only.
// No endpoint registration, provider, or live DB. All results private/no-store.
import {withDeadline} from './chat-lifecycle.mjs';
const failure=code=>({ok:false,code});
const errors=Object.freeze({unsupported:400,unauthorized:401,authorization_changed:403,level_locked:403,source_locked:403,source_unavailable:503,source_stale:503,reference_changed:409,cancelled:408,timeout:504,busy:503,rate_limited:429,unavailable:503});
const validOrigin=o=>{try{return typeof o==='string'&&o.startsWith('https://')&&new URL(o).origin===o}catch{return false}};
export function createIntelligenceTransport({open,handle,origins,maxBytes=2048,bodyDeadlineMs=1000,operationDeadlineMs=7000,maxConcurrent=16}={}){
 if(typeof open!=='function'||typeof handle!=='function'||!Array.isArray(origins)||!origins.length||!origins.every(validOrigin)||!Number.isSafeInteger(maxConcurrent)||maxConcurrent<1||maxConcurrent>128||!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>4096||![bodyDeadlineMs,operationDeadlineMs].every(n=>Number.isSafeInteger(n)&&n>0&&n<=10000))throw Error('invalid transport configuration');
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
  if(token!==null&&!/^[a-f0-9]{64}$/.test(token))return reply(401,failure('unauthorized'));
  if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reply(415,failure('content_type'));
  const encoding=req.headers.get('content-encoding');
  if(encoding!==null&&encoding.toLowerCase()!=='identity')return reply(415,failure('content_type'));
  const length=req.headers.get('content-length');
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes))return reply(413,failure('body_too_large'));
  // Reserve before reading, so slow request bodies share the same per-isolate budget.
  if(active>=maxConcurrent)return reply(503,failure('busy'));
  active++;let started=false;
  try{
   let reader,timer,onAbort,timedOut=false,data;
   try{
    if(!req.body)return reply(400,failure('unsupported'));
    reader=req.body.getReader();
    const cancelRead=()=>{void reader.cancel().catch(()=>{})};
    timer=setTimeout(()=>{timedOut=true;cancelRead()},bodyDeadlineMs);
    onAbort=cancelRead;req.signal.addEventListener('abort',onAbort,{once:true});if(req.signal.aborted)cancelRead();
    const bytes=new Uint8Array(maxBytes);let size=0;
    while(true){const {done,value}=await reader.read();if(done)break;if(size+value.byteLength>maxBytes){cancelRead();return reply(413,failure('body_too_large'))}bytes.set(value,size);size+=value.byteLength}
    if(timedOut)return reply(408,failure('timeout'));
    if(req.signal.aborted)return reply(408,failure('cancelled'));
    if(length!==null&&Number(length)!==size)return reply(400,failure('unsupported'));
    data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)));
   }catch{return reply(timedOut||req.signal.aborted?408:400,failure(timedOut?'timeout':req.signal.aborted?'cancelled':'unsupported'))}
   finally{clearTimeout(timer);if(onAbort)req.signal.removeEventListener('abort',onAbort);reader?.releaseLock()}
   if(req.signal.aborted)return reply(408,failure('cancelled'));
   // The reader performs exact allowlisted query validation before any auth/quota/read.
   if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==2||!Object.hasOwn(data,'mode')||!Object.hasOwn(data,'queries')||!Number.isInteger(data.mode)||data.mode<0||data.mode>3||!Array.isArray(data.queries)||data.queries.length<1||data.queries.length>8)return reply(400,failure('unsupported'));
   if(data.mode>0&&token===null)return reply(401,failure('unauthorized'));
   const result=await withDeadline(req.signal,async signal=>{started=true;try{return await handle(data,open(token),signal)}finally{active--}},operationDeadlineMs);
   if(req.signal.aborted)return reply(408,failure('cancelled'));
   // Only the composed, projecting reader may be supplied as handle. No generic model callback.
   if(result?.ok===true&&result.mode===data.mode&&Array.isArray(result.results)&&result.results.length===data.queries.length)return reply(200,result);
   const code=result?.ok===false&&Object.hasOwn(errors,result.code)?result.code:'unavailable';
   return reply(errors[code],failure(code));
  }catch(e){return req.signal.aborted?reply(408,failure('cancelled')):e?.message==='timeout'?reply(504,failure('timeout')):reply(503,failure('unavailable'))}
  finally{if(!started)active--}
 };
}
