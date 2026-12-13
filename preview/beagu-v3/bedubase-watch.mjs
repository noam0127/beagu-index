// DEV-0713: isolated HTTP signal-only candidate. No route mounted, no approval
// data, no session identifier in response, no authority derived from a watch.
import {withDeadline} from './chat-lifecycle.mjs';
import {isBedubaseDurableInvalidation} from './bedubase-invalidation.mjs';
const originOk=o=>{try{return typeof o==='string'&&o.startsWith('https://')&&new URL(o).origin===o}catch{return false}};
const sessionOk=t=>t===null||typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
const encode=s=>new TextEncoder().encode(s);
const hasNoStore=response=>response?.headers.get('cache-control')?.split(',').some(v=>v.trim().toLowerCase()==='no-store')===true;
// Rejected response metadata must release upstream slots, even if the adapter
// ignores AbortSignal or the response was rejected before getReader().
function discardResponse(response){try{void response?.body?.cancel().catch(()=>{})}catch{}}
// Authorization is server-local; only a fixed changed frame crosses the wire.
function authStamp(auth,token,now){
 if(!auth||![0,1,2].includes(auth.level)||(token===null?auth.level!==0:auth.level===0)||typeof auth.subject!=='string'||!auth.subject.length||auth.subject.length>128||!Number.isSafeInteger(auth.revision)||auth.revision<0||!Number.isSafeInteger(auth.expiresAt)||auth.expiresAt<=now)return null;
 return JSON.stringify([auth.subject,auth.level,auth.revision,auth.expiresAt]);
}
export function createBedubaseWatchTransport({guard,origins,authorize=null,openAuthorization=null,reserve,maxConcurrent=128,leaseMs=24000,startupMs=1500,recheckMs=5000,clock=Date.now}={}){
 if(!guard||!['capture','isCurrent','probe','subscribe'].every(k=>typeof guard[k]==='function')||!Array.isArray(origins)||!origins.length||!origins.every(originOk)||!((typeof authorize==='function'&&openAuthorization===null)||(authorize===null&&typeof openAuthorization==='function'))||typeof reserve!=='function'||!Number.isSafeInteger(maxConcurrent)||maxConcurrent<1||maxConcurrent>512||!Number.isSafeInteger(leaseMs)||leaseMs<1||leaseMs>30000||!Number.isSafeInteger(startupMs)||startupMs<1||startupMs>5000||!Number.isSafeInteger(recheckMs)||recheckMs<1||recheckMs>5000||typeof clock!=='function')throw Error('invalid watch configuration');
 let active=0,markerEpoch=null,marker=null;const allowed=new Set(origins);
 // Shared, non-identifying process-local continuity marker. A new guard epoch
 // or worker restart changes it; it never grants access or substitutes for durable head checks.
 const continuity=e=>{if(e!==markerEpoch){marker=globalThis.crypto.randomUUID();markerEpoch=e}return marker};
 return async req=>{
  const origin=req.headers.get('origin'),headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Vary':'Origin'};
  if(allowed.has(origin))headers['Access-Control-Allow-Origin']=origin;
  const empty=status=>new Response(null,{status,headers});
  if(!allowed.has(origin))return empty(403);
  if(req.method==='OPTIONS'){
   const names=(req.headers.get('access-control-request-headers')||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
   if(req.headers.get('access-control-request-method')!=='POST'||names.some(x=>x!=='x-beagu-session'))return empty(403);
   return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'X-Beagu-Session','Vary':'Origin, Access-Control-Request-Method, Access-Control-Request-Headers'}});
  }
  if(req.method!=='POST'||req.body!==null)return empty(400);
  const token=req.headers.get('x-beagu-session');
  if(!sessionOk(token))return empty(401);
  if(req.signal.aborted)return empty(408);
  if(active>=maxConcurrent)return new Response(null,{status:503,headers:{...headers,'X-Beagu-Watch-Capacity':'1','Access-Control-Expose-Headers':'X-Beagu-Watch-Capacity'}});
  active++;
  // Hold the slot until the bounded startup adapter settles, even on timeout.
  let started=false,settled=false,handed=false,finished=false,off=null,timer=null,streamController=null,abortListener=null,authTimer=null,authProbe=null,authPending=false,released=false,stamp=null,expiresAt=0,authorizeCurrent=null;
  function release(){if(!released&&!authPending){released=true;active--}}
  function finish(notify=false){
   if(finished)return;finished=true;clearTimeout(timer);clearTimeout(authTimer);authProbe?.abort();
   if(abortListener)req.signal.removeEventListener('abort',abortListener);
   try{off?.()}catch{}
   if(streamController){try{if(notify)streamController.enqueue(encode('changed\n'));streamController.close()}catch{}}
   release();
  }
  // One fresh server authorization at a time; a stalled adapter holds its slot
  // until it settles, but the client is invalidated on the bounded deadline.
  function scheduleAuth(epoch){
   if(finished)return;
   authTimer=setTimeout(async()=>{
    if(finished)return;
    const probe=new AbortController();authProbe=probe;
    try{
     const next=await withDeadline(probe.signal,async signal=>{
      authPending=true;
      try{
       const next=authStamp(await authorizeCurrent(signal),token,clock());
       if(signal.aborted||next===null||next!==stamp)return null;
       // For the durable candidate, a fresh primary metadata probe also checks
       // approval changes even if every LISTEN notification was missed.
       if(guard.durableHead===true&&(await guard.probe(epoch)!==true||!guard.isCurrent(epoch)))return null;
       return signal.aborted?null:next;
      }
      finally{authPending=false;if(finished)release()}
     },startupMs);
     if(finished)return;
     if(next===null||next!==stamp){finish(true);return}
     scheduleAuth(epoch);
    }catch{finish(true)}finally{if(authProbe===probe)authProbe=null}
   },recheckMs);
  }
  try{
   const epoch=await withDeadline(req.signal,async signal=>{
    started=true;
    try{
     authorizeCurrent=openAuthorization===null?(s=>authorize(token,s)):openAuthorization(token);
     if(typeof authorizeCurrent!=='function')return null;
     const auth=await authorizeCurrent(signal);
     stamp=authStamp(auth,token,clock());
     if(signal.aborted||stamp===null)return null;
     expiresAt=auth.expiresAt;
     if(await reserve(auth,signal)!==true||signal.aborted)return null;
     const e=guard.capture();
     return e!==null&&await guard.probe(e)===true&&guard.isCurrent(e)&&!signal.aborted?e:null;
    }finally{settled=true;if(signal.aborted)finish()}
   },startupMs);
   if(finished||req.signal.aborted||epoch===null||!guard.isCurrent(epoch))return empty(503);
   const watchMarker=continuity(epoch);
   const stream=new ReadableStream({
    start(controller){
     streamController=controller;
     off=guard.subscribe(epoch,()=>finish(true));
     if(finished){try{off?.()}catch{};return}
     if(typeof off!=='function'||!guard.isCurrent(epoch)||expiresAt<=clock()){finish(true);return}
     abortListener=()=>finish();req.signal.addEventListener('abort',abortListener,{once:true});
     if(req.signal.aborted){finish();return}
     controller.enqueue(encode('ready\n'));
     timer=setTimeout(()=>finish(true),Math.min(leaseMs,expiresAt-clock()));
     scheduleAuth(epoch);
    },
    cancel(){finish()}
   });
   handed=true;
   return new Response(stream,{status:200,headers:{...headers,'Content-Type':'text/plain; charset=utf-8','X-Beagu-Watch-Epoch':watchMarker,'Access-Control-Expose-Headers':'X-Beagu-Watch-Epoch'}});
  }catch{return empty(503)}
  finally{if(!handed&&(!started||settled))finish()}
 };
}
// Server composition must use this entry point. The low-level transport remains
// available for isolated heartbeat/stream fixtures, not for mounting routes.
export function createBedubaseDurableWatchTransport(options={}){
 if(!isBedubaseDurableInvalidation(options.guard))throw Error('durable approval guard required');
 return createBedubaseWatchTransport(options);
}
// Host supplies a bound fetch (session header resolved outside this module).
// It must send only POST, no body, no credential URL, no redirects or storage.
export function createBedubaseWatchClient({open,timeoutMs=12000}={}){
 if(typeof open!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000)throw Error('invalid watch client');
 return (lease,signal,onInvalid,plannedRenewal=false,onContinuity=null)=>new Promise(resolve=>{
  if(!signal||typeof onInvalid!=='function'||signal.aborted){resolve(false);return}
  const local=new AbortController();let reader=null,done=false,ready=false,timer,retryTimer,retryWake;
  const finish=(notify)=>{
   if(done)return;done=true;clearTimeout(timer);clearTimeout(retryTimer);retryWake?.();signal.removeEventListener('abort',cancel);
   local.abort();if(reader)void reader.cancel().catch(()=>{});
   if(!ready)resolve(false);
   if(notify&&!signal.aborted){try{onInvalid()}catch{}}
  };
  const cancel=()=>finish(false);
  signal.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>finish(true),timeoutMs);
  void (async()=>{
   try{
    // Retry ONLY a planned display-lease renewal, before the first ready frame,
    // and only on the server's explicit capacity marker. All other failures stay closed.
    let response;
    for(let attempt=0;;attempt++){
     response=await open(lease,local.signal);
     if(done){discardResponse(response);return}
     const saturated=response?.status===503&&!response.redirected&&response.headers.get('x-beagu-watch-capacity')==='1'&&hasNoStore(response);
     if(plannedRenewal!==true||!saturated||attempt>=3)break;
     discardResponse(response);
     await new Promise(wake=>{retryWake=wake;retryTimer=setTimeout(wake,80*(attempt+1)+Math.floor(Math.random()*120))});
     retryWake=null;clearTimeout(retryTimer);if(done)return;
    }
    if(response?.status!==200||response.redirected||response.headers.get('content-type')!=='text/plain; charset=utf-8'||!hasNoStore(response)||!response.body){discardResponse(response);finish(true);return}
    const continuity=response.headers.get('x-beagu-watch-epoch');
    if(onContinuity!==null&&(typeof onContinuity!=='function'||typeof continuity!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(continuity))){discardResponse(response);finish(true);return}
    reader=response.body.getReader();const decoder=new TextDecoder('utf-8',{fatal:true});let pending='',bytes=0;
    while(!done){
     const {value,done:eof}=await reader.read();if(done)return;
     if(eof){finish(true);return}
     bytes+=value.byteLength;if(bytes>14){finish(true);return}
     pending+=decoder.decode(value,{stream:true});
     let index;
     while((index=pending.indexOf('\n'))>=0){
      const frame=pending.slice(0,index);pending=pending.slice(index+1);
      if(!ready&&frame==='ready'){if(onContinuity!==null)onContinuity(continuity);ready=true;resolve(true)}
      else{finish(true);return}
     }
    }
   }catch{finish(true)}
  })();
 });
}
