// DEV-0713: disposable real HTTP loopback test; never contacts production.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {EventEmitter,once} from 'node:events';
import {performance} from 'node:perf_hooks';
import {createBedubaseInvalidation} from '../preview/beagu-v3/bedubase-invalidation.mjs';
import {createBedubaseWatchTransport,createBedubaseWatchClient} from '../preview/beagu-v3/bedubase-watch.mjs';
const origin='https://fixture.invalid', token='a'.repeat(64);
class SyntheticDB extends EventEmitter {
  async query(sql){return sql.startsWith('SELECT')?{rows:[{alive:1}]}:undefined}
}
const db=new SyntheticDB(),guard=createBedubaseInvalidation({client:db});
assert.equal(await guard.start(),true);
const expiry=Date.now()+60000;
const transport=createBedubaseWatchTransport({
  guard, origins:[origin], authorize:async t=>t===token?{level:1,subject:'synthetic_session',revision:0,expiresAt:expiry}:null,
  reserve:async()=>true,maxConcurrent:500,leaseMs:30000,startupMs:5000
});
let active=0,peak=0;
const server=createServer(async(req,res)=>{
  const ctl=new AbortController();
  active++; peak=Math.max(peak,active);
  res.once('close',()=>{active--;ctl.abort()});
  try{
    const headers=new Headers();
    for(const [k,v] of Object.entries(req.headers))if(typeof v==='string')headers.set(k,v);
    if(req.url!=='/watch'||req.headers['content-length']&&req.headers['content-length']!=='0'||req.headers['transfer-encoding']){
      res.writeHead(400).end();return;
    }
    const response=await transport(new Request('http://127.0.0.1/watch',{
      method:req.method,headers,signal:ctl.signal
    }));
    if(ctl.signal.aborted){await response.body?.cancel();return}
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.flushHeaders();
    if(response.body)await pipeline(Readable.fromWeb(response.body),res,{signal:ctl.signal});
    else res.end();
  }catch{if(!res.destroyed)res.destroy()}
});
server.listen(0,'127.0.0.1',1024);
await once(server,'listening');
const endpoint='http://127.0.0.1:'+server.address().port+'/watch';
const open=(_,signal)=>fetch(endpoint,{
  method:'POST',headers:{origin,'x-beagu-session':token},
  redirect:'error',cache:'no-store',signal
});
const watch=createBedubaseWatchClient({open,timeoutMs:20000});
const controllers=new Set();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(predicate,label,ms=5000){
  const start=performance.now();
  while(!predicate()){assert.ok(performance.now()-start<ms,label);await sleep(10)}
}
function startWatcher(){
  const ctl=new AbortController();controllers.add(ctl);
  const entry={ctl,hints:0};
  entry.ready=watch(null,ctl.signal,()=>entry.hints++);
  return entry;
}
async function wave(count,disconnect=false){
  const start=performance.now();
  const watchers=Array.from({length:count},startWatcher);
  assert.deepEqual(await Promise.all(watchers.map(w=>w.ready)),Array(count).fill(true));
  await until(()=>active===count,'all real HTTP connections active');
  if(count===500){
    const rejected=await open(null,new AbortController().signal);
    assert.equal(rejected.status,503,'501st concurrent watcher rejected');
    await rejected.body?.cancel();
    await until(()=>active===count,'overflow connection released');
    const cancelled=watchers.splice(0,10);
    for(const w of cancelled)w.ctl.abort();
    await until(()=>active===count-10,'cancelled sockets released');
    assert.ok(cancelled.every(w=>w.hints===0),'intentional cancel does not invalidate');
    const refill=Array.from({length:10},startWatcher);
    assert.ok((await Promise.all(refill.map(w=>w.ready))).every(Boolean),'slots reusable');
    watchers.push(...refill);
    await until(()=>active===count,'refill connections active');
  }
  const readyMs=Math.round(performance.now()-start);
  const signalAt=performance.now();
  if(disconnect)db.emit('end');
  else db.emit('notification',{channel:'bedubase_approval_changed',payload:'synthetic-not-for-client'});
  await until(()=>watchers.every(w=>w.hints===1),'all watchers invalidated exactly once');
  const invalidationMs=Math.round(performance.now()-signalAt);
  await until(()=>active===0,'all sockets released after invalidation');
  console.log(JSON.stringify({synthetic:true,connections:count,readyMs,invalidationMs,disconnect,peakHttpRequests:peak}));
}
try{
  await wave(200);
  await wave(500,true);
  const denied=await open(null,new AbortController().signal);
  assert.equal(denied.status,503,'closed notification guard denies new watches');
  await denied.body?.cancel();
  console.log('PASS real loopback HTTP 200/500 watchers, capacity, cancellation, refill, invalidation and terminal disconnect');
}finally{
  for(const ctl of controllers)ctl.abort();
  guard.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
}
