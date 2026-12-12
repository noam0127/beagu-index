// DEV-0713: isolated HTTP signal-only candidate. No route mounted, no approval
// data, no session identifier in response, no authority derived from a watch.
import {withDeadline} from './chat-lifecycle.mjs';
const originOk=o=>{try{return typeof o==='string'&&o.startsWith('https://')&&new URL(o).origin===o}catch{return false}};
const sessionOk=t=>t===null||typeof t==='string'&&/^[a-f0-9]{64}$/.test(t);
const encode=s=>new TextEncoder().encode(s);
export function createBedubaseWatchTransport({guard,origins,authorize,reserve,maxConcurrent=128,leaseMs=24000,startupMs=1500}={}){
 if(!guard||!['capture','isCurrent','probe','subscribe'].every(k=>typeof guard[k]==='function')||!Array.isArray(origins)||!origins.length||!origins.every(originOk)||typeof authorize!=='function'||typeof reserve!=='function'||!Number.isSafeInteger(maxConcurrent)||maxConcurrent<1||maxConcurrent>512||!Number.isSafeInteger(leaseMs)||leaseMs<1||leaseMs>30000||!Number.isSafeInteger(startupMs)||startupMs<1||startupMs>5000)throw Error('invalid watch configuration');
 let active=0;const allowed=new Set(origins);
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
  if(active>=maxConcurrent)return empty(503);
  active++;
  // Hold the slot until the bounded startup adapter settles, even on timeout.
  let started=false,settled=false,handed=false,finished=false,off=null,timer=null,streamController=null,abortListener=null;
  function finish(notify=false){
   if(finished)return;finished=true;clearTimeout(timer);
   if(abortListener)req.signal.removeEventListener('abort',abortListener);
   try{off?.()}catch{}
   if(streamController){try{if(notify)streamController.enqueue(encode('changed\n'));streamController.close()}catch{}}
   active--;
  }
  try{
   const epoch=await withDeadline(req.signal,async signal=>{
    started=true;
    try{
     const auth=await authorize(token,signal);
     if(signal.aborted||!auth||![0,1,2].includes(auth.level)||(token===null?auth.level!==0:auth.level===0))return null;
     if(await reserve(auth,signal)!==true||signal.aborted)return null;
     const e=guard.capture();
     return e!==null&&await guard.probe(e)===true&&guard.isCurrent(e)&&!signal.aborted?e:null;
    }finally{settled=true;if(signal.aborted)finish()}
   },startupMs);
   if(finished||req.signal.aborted||epoch===null||!guard.isCurrent(epoch))return empty(503);
   const stream=new ReadableStream({
    start(controller){
     streamController=controller;
     off=guard.subscribe(epoch,()=>finish(true));
     if(typeof off!=='function'||!guard.isCurrent(epoch)){finish(true);return}
     abortListener=()=>finish();req.signal.addEventListener('abort',abortListener,{once:true});
     if(req.signal.aborted){finish();return}
     controller.enqueue(encode('ready\n'));
     timer=setTimeout(()=>finish(true),leaseMs);
    },
    cancel(){finish()}
   });
   handed=true;
   return new Response(stream,{status:200,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
  }catch{return empty(503)}
  finally{if(!handed&&(!started||settled))finish()}
 };
}
// Host supplies a bound fetch (session header resolved outside this module).
// It must send only POST, no body, no credential URL, no redirects or storage.
export function createBedubaseWatchClient({open,timeoutMs=12000}={}){
 if(typeof open!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000)throw Error('invalid watch client');
 return (lease,signal,onInvalid)=>new Promise(resolve=>{
  if(!signal||typeof onInvalid!=='function'||signal.aborted){resolve(false);return}
  const local=new AbortController();let reader=null,done=false,ready=false,timer;
  const finish=(notify)=>{
   if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',cancel);
   local.abort();if(reader)void reader.cancel().catch(()=>{});
   if(!ready)resolve(false);
   if(notify&&!signal.aborted){try{onInvalid()}catch{}}
  };
  const cancel=()=>finish(false);
  signal.addEventListener('abort',cancel,{once:true});
  timer=setTimeout(()=>finish(true),timeoutMs);
  void (async()=>{
   try{
    const response=await open(lease,local.signal);
    if(done){void response?.body?.cancel().catch(()=>{});return}
    if(response?.status!==200||response.headers.get('content-type')!=='text/plain; charset=utf-8'||!response.headers.get('cache-control')?.includes('no-store')||!response.body){finish(true);return}
    reader=response.body.getReader();const decoder=new TextDecoder('utf-8',{fatal:true});let pending='',bytes=0;
    while(!done){
     const {value,done:eof}=await reader.read();if(done)return;
     if(eof){finish(true);return}
     bytes+=value.byteLength;if(bytes>14){finish(true);return}
     pending+=decoder.decode(value,{stream:true});
     let index;
     while((index=pending.indexOf('\n'))>=0){
      const frame=pending.slice(0,index);pending=pending.slice(index+1);
      if(!ready&&frame==='ready'){ready=true;resolve(true)}
      else{finish(true);return}
     }
    }
   }catch{finish(true)}
  })();
 });
}
