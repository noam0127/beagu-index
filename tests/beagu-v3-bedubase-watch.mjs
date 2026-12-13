import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createBedubaseInvalidation} from '../preview/beagu-v3/bedubase-invalidation.mjs';
import {createBedubaseWatchTransport,createBedubaseWatchClient} from '../preview/beagu-v3/bedubase-watch.mjs';
import {createBedubaseController} from '../preview/beagu-v3/bedubase-panel.mjs';
let n=0;const check=(v,m)=>{assert.ok(v,m);n++};
const tick=()=>new Promise(r=>setTimeout(r,0));
class Client extends EventEmitter{async query(sql){return sql.startsWith('SELECT')?{rows:[{alive:1}]}:undefined}}
const db=new Client(),guard=createBedubaseInvalidation({client:db});await guard.start();
const origin='https://baeguindex.com',url='https://example.invalid/watch',token='a'.repeat(64);
let allowed=true,quota=true,level=1,revision=0;
const expiresAt=Date.now()+60000;
const authorize=async t=>allowed?{level:t===null?0:level,subject:t===null?'anonymous_public':'synthetic_session',revision,expiresAt}:null;
const watchServer=createBedubaseWatchTransport({guard,origins:[origin],authorize,reserve:async()=>quota,maxConcurrent:2,leaseMs:1000});
const request=(signal,headers={},method='POST')=>new Request(url,{method,headers:{origin,'x-beagu-session':token,...headers},signal});
const send=(signal,headers,method)=>watchServer(request(signal,headers,method));
const client=createBedubaseWatchClient({open:(_,signal)=>send(signal),timeoutMs:900});
let hints=0;const a=new AbortController(),b=new AbortController();
check(await client(null,a.signal,()=>hints++),'ready handshake');
check(await client(null,b.signal,()=>hints++),'second watcher');
const full=await send(undefined);check(full.status===503&&full.headers.get('x-beagu-watch-capacity')==='1'&&full.headers.get('access-control-expose-headers')==='X-Beagu-Watch-Capacity','capacity marker exposed');
db.emit('notification',{channel:'unrelated'});await tick();check(hints===0,'unrelated ignored');
db.emit('notification',{channel:'bedubase_approval_changed',payload:'PRIVATE'});await tick();check(hints===2,'one-shot broadcast');
check((await send(undefined,{origin:'https://evil.invalid'})).status===403,'origin denied');
check((await send(undefined,{'x-beagu-session':'bad'})).status===401,'bad session denied');
allowed=false;const revoked=await send(undefined);check(revoked.status===503&&!revoked.headers.has('x-beagu-watch-capacity'),'revoked session denied without capacity marker');allowed=true;
quota=false;check((await send(undefined)).status===503,'quota denied');quota=true;
const c=new AbortController();check(await client(null,c.signal,()=>hints++),'slot released');c.abort();await tick();check(hints===2,'intentional cancellation no hint');
let raw=await send(undefined);check(raw.headers.get('cache-control').includes('no-store'),'no store');
const reader=raw.body.getReader();check(new TextDecoder().decode((await reader.read()).value)==='ready\n','literal ready only');
db.emit('notification',{channel:'bedubase_approval_changed',payload:'PRIVATE'});check(new TextDecoder().decode((await reader.read()).value)==='changed\n','no payload');check((await reader.read()).done,'stream closed');
const bad=createBedubaseWatchClient({open:async()=>new Response('ready\nPRIVATE\n',{headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}})});
const d=new AbortController();await bad(null,d.signal,()=>hints++);await tick();check(hints===3,'malformed signal invalidates');
const timeout=createBedubaseWatchClient({open:()=>new Promise(()=>{}),timeoutMs:10});check(!await timeout(null,new AbortController().signal,()=>hints++),'silent connect timeout');check(hints===4,'timeout hint');
let search=0,release;
const ctl=createBedubaseController({watch:client,request:()=>{search++;return new Promise(r=>release=r)}});
const pending=ctl.run(0,'01',2026,'reference');
for(let i=0;i<20&&!release;i++)await tick();check(search===1,'watch ready before data search');
db.emit('notification',{channel:'bedubase_approval_changed'});await tick();release({ok:false,code:'unavailable'});check(!await pending&&ctl.snapshot().issue==='reference_changed'&&!ctl.snapshot().items.length,'pending result cleared');
const noWatch=createBedubaseController({watch:async()=>false,request:async()=>{search++}});
check(!await noWatch.run(0,'01',2026,'reference')&&search===1,'no search without signal ready');
// Reauthorization after the handshake, independent from DB approval notifications.
const fast=createBedubaseWatchTransport({guard,origins:[origin],authorize,reserve:async()=>true,maxConcurrent:2,leaseMs:1000,recheckMs:10,startupMs:100});
const fastClient=createBedubaseWatchClient({open:(_,signal)=>fast(request(signal)),timeoutMs:800});
const waitFor=async predicate=>{for(let i=0;i<100&&!predicate();i++)await new Promise(r=>setTimeout(r,5));return predicate()};
let revokes=0;
const f=new AbortController();check(await fastClient(null,f.signal,()=>revokes++),'reauth handshake');
allowed=false;check(await waitFor(()=>revokes===1),'session revoked while watching');allowed=true;
const g=new AbortController();check(await fastClient(null,g.signal,()=>revokes++),'new watch after fresh authorization');
level=2;check(await waitFor(()=>revokes===2),'level changed while watching');level=1;
const h=new AbortController();check(await fastClient(null,h.signal,()=>revokes++),'revision handshake');
revision++;check(await waitFor(()=>revokes===3),'authorization revision changed');
const malformed=createBedubaseWatchTransport({guard,origins:[origin],authorize:async()=>({level:1}),reserve:async()=>true});
check((await malformed(request(undefined))).status===503,'incomplete authorization stamp denied');
const e=new AbortController();check(await client(null,e.signal,()=>hints++),'before disconnect');db.emit('end');await tick();check(hints===5,'disconnect signal');check(!await client(null,new AbortController().signal,()=>{}),'closed guard denied');
// Explicit capacity-only retry contract, independent of real server timing.
const busy=()=>new Response(null,{status:503,headers:{'cache-control':'no-store','x-beagu-watch-capacity':'1'}});
const success=()=>new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('ready\n'))}}),{headers:{'cache-control':'no-store','content-type':'text/plain; charset=utf-8'}});
let tries=0,invalid=0;
const retry=createBedubaseWatchClient({open:async()=>++tries===1?busy():success(),timeoutMs:2000});
const renew=new AbortController();check(await retry(null,renew.signal,()=>invalid++,true)&&tries===2&&invalid===0,'planned renewal retries capacity and requires ready');renew.abort();
tries=0;check(!await retry(null,new AbortController().signal,()=>invalid++)&&tries===1,'initial lookup never retries');
tries=0;const denied=createBedubaseWatchClient({open:async()=>{tries++;return new Response(null,{status:503})}});
check(!await denied(null,new AbortController().signal,()=>{},true)&&tries===1,'unmarked failure never retries');
tries=0;const cancelled=new AbortController();const waiting=createBedubaseWatchClient({open:async()=>{tries++;return busy()}});
const wait=waiting(null,cancelled.signal,()=>invalid++,true);await tick();cancelled.abort();check(!await wait,'cancel during backoff');await new Promise(r=>setTimeout(r,250));check(tries===1,'no retry after cancellation');
tries=0;const bounded=createBedubaseWatchClient({open:async()=>{tries++;return busy()},timeoutMs:3000});
check(!await bounded(null,new AbortController().signal,()=>{},true)&&tries===4,'retry budget exhausted fails closed');
// Rejection before obtaining a reader must cancel the upstream body even
// for an adapter that ignores AbortSignal.
for(const [label,status,headers,needMarker] of [
 ['wrong media type',200,{'content-type':'application/json','cache-control':'no-store'},false],
 ['missing no-store',200,{'content-type':'text/plain; charset=utf-8','cache-control':'private, x-no-store'},false],
 ['missing continuity',200,{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'},true],
 ['unmarked overload',503,{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'},false],
 ['false capacity retry',503,{'x-beagu-watch-capacity':'1','cache-control':'x-no-store'},false]
]){
 let cancelledBody=0,notified=0,opened=0;
 const rejected=createBedubaseWatchClient({open:async()=>{
  opened++;
  return new Response(new ReadableStream({cancel(){cancelledBody++}}),{status,headers});
 }});
 check(!await rejected(null,new AbortController().signal,()=>notified++,true,needMarker?()=>{}:null),label+' rejected');
 await tick();check(cancelledBody===1&&notified===1&&opened===1,label+' cancels body exactly once without retry');
}
const slotDb=new Client(),slotGuard=createBedubaseInvalidation({client:slotDb});await slotGuard.start();
const single=createBedubaseWatchTransport({guard:slotGuard,origins:[origin],authorize,reserve:async()=>true,maxConcurrent:1,leaseMs:5000});
const strip=createBedubaseWatchClient({open:async()=>{
 const real=await single(request(undefined));
 return new Response(real.body,{status:real.status,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}});
}});
check(!await strip(null,new AbortController().signal,()=>{},false,()=>{}),'missing continuity on server stream rejected');
await tick();
const freshSlot=await single(request(undefined));
check(freshSlot.status===200,'rejected server stream releases sole slot');
await freshSlot.body.cancel();slotDb.emit('end');
console.log('PASS '+n+' Bedubase signal transport checks (in-process Fetch/Streams)');
