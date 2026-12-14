// DEV-0713: disposable real HTTP loopback test; never contacts production.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {EventEmitter,once} from 'node:events';
import {performance} from 'node:perf_hooks';
import {createBedubaseInvalidation} from '../preview/beagu-v3/bedubase-invalidation.mjs';
import {createBedubaseWatchTransport,createBedubaseWatchClient} from '../preview/beagu-v3/bedubase-watch.mjs';
const origin='https://fixture.invalid';
class SyntheticDB extends EventEmitter {
  async query(sql){return sql.startsWith('SELECT')?{rows:[{alive:1}]}:undefined}
}
const db=new SyntheticDB(),guard=createBedubaseInvalidation({client:db});
assert.equal(await guard.start(),true);
const expiry=Date.now()+60000;
const sessions=new Map(Array.from({length:500},(_,i)=>[(i+1).toString(16).padStart(64,'0'),{i,calls:0,pending:0,mode:'ok'}]));
let inFlight=0,peakAuth=0,totalCalls=0,overlap=0,aborted=0;
const delay=(ms,signal)=>new Promise((resolve,reject)=>{
  if(signal.aborted){reject(Error('cancelled'));return}
  const cancel=()=>{clearTimeout(timer);signal.removeEventListener('abort',cancel);reject(Error('cancelled'))};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve()},ms);
  signal.addEventListener('abort',cancel,{once:true});
});
const transport=createBedubaseWatchTransport({
  guard, origins:[origin], maxConcurrent:500, leaseMs:30000,
  authorize:async (token,signal)=>{
    const s=sessions.get(token);if(!s)return null;
    const mode=s.mode;
    s.calls++;totalCalls++;s.pending++;if(s.pending>1)overlap++;
    inFlight++;peakAuth=Math.max(peakAuth,inFlight);
    try{
      await delay(mode==='stall'?10000:20,signal);
      if(mode==='error')throw Error('synthetic unavailable');
      if(mode==='revoked')return null;
      return {level:mode==='downgrade'?1:2,subject:'fixture_'+s.i,revision:mode==='revision'?1:0,expiresAt:expiry};
    }catch(e){if(signal.aborted)aborted++;throw e}
    finally{s.pending--;inFlight--}
  },
  reserve:async()=>true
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

const controllers=new Set();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(predicate,label,ms=10000){
  const start=performance.now();
  while(!predicate()){assert.ok(performance.now()-start<ms,label);await sleep(10)}
}
const watchers=[...sessions.entries()].map(([token,s])=>{
  const ctl=new AbortController();controllers.add(ctl);
  const w={s,ctl,hints:0};
  const open=(_,signal)=>fetch(endpoint,{method:'POST',headers:{origin,'x-beagu-session':token},redirect:'error',cache:'no-store',signal});
  w.ready=createBedubaseWatchClient({open,timeoutMs:28000})(null,ctl.signal,()=>w.hints++);
  return w;
});
try{
  assert.deepEqual(await Promise.all(watchers.map(w=>w.ready)),Array(500).fill(true));
  await until(()=>active===500,'all 500 authorized sockets active');
  const start=performance.now();
  // Production-default 5s cadence, initial authorization plus two completed rechecks.
  await until(()=>watchers.every(w=>w.s.calls>=3&&w.s.pending===0),'two completed rechecks per distinct session',16000);
  assert.equal(overlap,0,'no concurrent authorization for the same watch');
  assert.equal(active,500);assert.ok(watchers.every(w=>w.hints===0));
  const stableMs=Math.round(performance.now()-start),stableCalls=totalCalls;
  const modes=['revoked','downgrade','revision','error','stall'];
  for(let i=0;i<50;i++)watchers[i].s.mode=modes[Math.floor(i/10)];
  const changed=watchers.slice(0,50),stable=watchers.slice(50);
  const changeAt=performance.now();
  await until(()=>changed.every(w=>w.hints===1),'all 50 changed or failed sessions invalidated',9000);
  const invalidationMs=Math.round(performance.now()-changeAt);
  await until(()=>active===450&&changed.every(w=>w.s.pending===0),'affected sockets and probes released');
  assert.ok(stable.every(w=>w.hints===0),'no unrelated session invalidation');
  assert.ok(stable.every(w=>w.s.calls>=4),'unaffected sessions reauthorized');
  assert.equal(aborted,10,'all ten stalled rechecks cancelled');
  assert.equal(overlap,0);
  const beforeGlobal=totalCalls;
  db.emit('notification',{channel:'bedubase_approval_changed',payload:'fixture-only'});
  await until(()=>stable.every(w=>w.hints===1),'remaining 450 receive approval invalidation');
  await until(()=>active===0&&inFlight===0,'all sockets and authorization tasks released');
  assert.ok(watchers.every(w=>w.hints===1),'exactly one notification per session');
  console.log(JSON.stringify({synthetic:true,distinctSessions:500,stableMs,stableCalls,peakConcurrentAuthorizations:peakAuth,selectiveInvalidations:50,invalidationMs,aborted,unaffectedUntilGlobal:450,totalCalls:beforeGlobal,overlap}));
  console.log('PASS 500 distinct HTTP sessions, repeated default reauthorization, selective fail-closed and global approval invalidation');
}finally{
  for(const ctl of controllers)ctl.abort();
  guard.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
}
