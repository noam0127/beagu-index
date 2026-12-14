// DEV-0713: real loopback HTTP saturation and reconnect storm, synthetic sessions only.
// Synthetic approved projections and authorization only; no production endpoint.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {EventEmitter,once} from 'node:events';
import {performance} from 'node:perf_hooks';
import {createBedubaseInvalidation,guardBedubaseRequests} from '../preview/beagu-v3/bedubase-invalidation.mjs';
import {createBedubaseWatchTransport,createBedubaseWatchClient} from '../preview/beagu-v3/bedubase-watch.mjs';
import {createBedubaseController} from '../preview/beagu-v3/bedubase-panel.mjs';
import {createBedubaseSnapshot} from '../preview/beagu-v3/bedubase-approved.mjs';

const origin='https://fixture.invalid', baseTime=Date.parse('2026-12-12T10:00:00Z');
const row={id:'bd_'+'a'.repeat(32),room:'07',metric:'survey_response_count',year:2026,basisOn:'2026-12-01',publishedOn:null,observedOn:'2026-12-11',sourceUrl:'https://www.data.go.kr/data/12345678/fileData.do',edition:1,minimumLevel:2,status:'verified',aiApproved:true,privacy:'national_aggregate',value:123,unit:'responses',sampleSize:123};
class SyntheticDB extends EventEmitter {
  async query(sql){return sql.startsWith('SELECT')?{rows:[{alive:1}]}:undefined}
}
async function scenario(capacity){
const db=new SyntheticDB(),guard=createBedubaseInvalidation({client:db});
assert.equal(await guard.start(),true);
const sessions=new Map();
const expiry=Date.now()+120000;
const auth=async token=>sessions.has(token)?{level:2,subject:'fixture_'+sessions.get(token).i,revision:0,expiresAt:expiry}:null;
const transport=createBedubaseWatchTransport({guard,origins:[origin],authorize:auth,reserve:async()=>true,...(capacity===128?{}:{maxConcurrent:capacity}),leaseMs:30000,startupMs:5000});
let projection=row,queries=0,active=0,peak=0,held=null,holdToken=null,gapClient=null;
const query=guardBedubaseRequests(async (req,context,signal)=>{
  if(!await auth(context.token))return {ok:false,code:'unauthorized'};
  queries++;
  const result={ok:true,mode:req.mode,depth:'research',results:[createBedubaseSnapshot({revision:1,checkedAt:baseTime,rows:[projection]},baseTime).find(req.queries[0],req.mode)]};
  if(context.token===holdToken)await new Promise(resolve=>{held=resolve});
  return result;
},guard);
const server=createServer(async(req,res)=>{
  const ctl=new AbortController();
  res.once('close',()=>ctl.abort());
  try{
    const headers=new Headers();
    for(const [k,v] of Object.entries(req.headers))if(typeof v==='string')headers.set(k,v);
    if(req.method!=='POST'||headers.get('origin')!==origin){res.writeHead(403).end();return}
    if(req.url==='/watch'){
      active++;peak=Math.max(peak,active);res.once('close',()=>active--);
      if(req.headers['content-length']&&req.headers['content-length']!=='0'||req.headers['transfer-encoding']){res.writeHead(400).end();return}
      const response=await transport(new Request('http://127.0.0.1/watch',{method:'POST',headers,signal:ctl.signal}));
      if(ctl.signal.aborted){await response.body?.cancel();return}
      res.writeHead(response.status,Object.fromEntries(response.headers));res.flushHeaders();
      if(response.body)await pipeline(Readable.fromWeb(response.body),res,{signal:ctl.signal});else res.end();
    }else if(req.url==='/query'){
      let body='';
      for await(const chunk of req){body+=chunk;if(body.length>2048){res.writeHead(400).end();return}}
      const result=await query(JSON.parse(body),{token:headers.get('x-beagu-session')},ctl.signal);
      if(!ctl.signal.aborted)res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(result));
    }else res.writeHead(404).end();
  }catch{if(!res.destroyed)res.destroy()}
});
server.listen(0,'127.0.0.1',1024);await once(server,'listening');
const endpoint='http://127.0.0.1:'+server.address().port;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(predicate,label,ms=7000){
  const start=performance.now();
  while(!predicate()){assert.ok(performance.now()-start<ms,label);await sleep(10)}
}
const all=[];
function make(i){
  const token=(i+1).toString(16).padStart(64,'0'),lease=Object.freeze({});
  let now=baseTime,seq=0,state=null,timers=new Map(),opens=0,reads=0,hidden=0;
  const s={i,token,lease};sessions.set(token,s);
  const headers={origin,'x-beagu-session':token};
  const watch=createBedubaseWatchClient({timeoutMs:20000,open:(_,signal)=>{
    opens++;
    if(gapClient===s){gapClient=null;projection={...row,status:'withdrawn'};invalidate();projection=row;invalidate();}
    return fetch(endpoint+'/watch',{method:'POST',headers,cache:'no-store',redirect:'error',signal});
  }});
  const controller=createBedubaseController({
    watch,request:async(q,_,signal)=>{
      reads++;
      const r=await fetch(endpoint+'/query',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(q),cache:'no-store',redirect:'error',signal});
      assert.equal(r.status,200);return r.json();
    },isCurrent:g=>g===lease,clock:()=>now,leaseMs:100,deadlineMs:7000,maxRenewals:2,
    schedule:fn=>{timers.set(++seq,fn);return seq},unschedule:id=>timers.delete(id),
    onChange:v=>{state=v;if(v.phase==='loading'&&v.items.length===0)hidden++}
  });
  assert.equal(controller.attach({level:2,expiresAt:baseTime+60000,lease}),true);
  Object.assign(s,{controller,run:()=>controller.run(2,'07',2026,'survey_response_count'),tick:()=>{
    now+=100;const f=[...timers.values()];timers.clear();f.forEach(fn=>fn());
  },state:()=>state,counts:()=>({opens,reads,hidden,timers:timers.size})});
  all.push(s);return s;
}
const invalidate=()=>db.emit('notification',{channel:'bedubase_approval_changed',payload:'fixture-only'});
const isReady=s=>s.state().phase==='ready'&&s.state().items.length===1;
// No staggered batches: test both default and explicitly configured 500 capacity.
try{
  const clients=Array.from({length:500},(_,i)=>make(i));
  const before=queries;
  const initial=await Promise.all(clients.map(s=>s.run()));
  const admitted=clients.filter((_,i)=>initial[i]);
  const denied=clients.filter((_,i)=>!initial[i]);
  assert.equal(admitted.length,capacity,'configured capacity must admit exactly expected sessions');
  assert.equal(denied.length,500-capacity);
  assert.equal(queries-before,capacity,'denied watchers must not query');
  assert.ok(denied.every(s=>s.state().items.length===0&&s.state().phase==='error'));
  await until(()=>active===capacity,'denied sockets released');
  const begin=performance.now(),preRenew=queries;
  // All admitted clients renew together; explicit capacity-only backoff
  // lets closing sockets settle without exposing old evidence.
  admitted.forEach(s=>s.tick());
  assert.ok(admitted.every(s=>s.state().items.length===0),'hide before any renewal');
  await until(()=>admitted.every(s=>s.state().phase!=='loading'),'all renewals settle');
  const renewed=admitted.filter(isReady);
  const rejected=admitted.filter(s=>!isReady(s));
  assert.equal(renewed.length,capacity,'all admitted clients recover within bounded retry budget');
  assert.ok(rejected.every(s=>s.state().items.length===0&&s.state().phase==='error'));
  assert.equal(queries-preRenew,renewed.length);
  await until(()=>active===renewed.length,'renewal socket accounting');
  // Rejected clients must not retry automatically or keep timers.
  assert.ok([...denied,...rejected].every(s=>s.counts().timers===0));
  const stable=queries;
  [...denied,...rejected].forEach(s=>s.tick());
  await sleep(25);assert.equal(queries,stable);
  // Withdraw and reapprove before new watch starts; identical projection must not be restored.
  const beforeGap=queries,first=renewed[0],beforeOpen=first.counts().opens;
  gapClient=first;first.tick(); // old watch cancelled; hook runs before opening new HTTP watch
  assert.equal(first.state().items.length,0,'old evidence hidden synchronously before reconnect');
  // withDeadline defers the watch opener to a microtask; wait for actual injection,
  // not merely for the display timer callback to return.
  await until(()=>gapClient===null,'withdraw/reapprove hook executed in gap');
  await until(()=>first.state().phase==='error','renewal with changed epoch denied');
  assert.ok(first.counts().opens>beforeOpen&&first.state().issue==='reference_changed');
  assert.equal(queries,beforeGap,'no query after changed epoch');
  await until(()=>renewed.every(s=>s.state().items.length===0&&s.state().issue==='reference_changed'),'all surviving displays removed');
  await until(()=>active===0,'all sockets released after withdrawal');
  assert.ok(clients.every(s=>s.state().items.length===0));
  const after=queries;clients.forEach(s=>s.tick());await sleep(25);assert.equal(queries,after);
  clients.forEach(s=>s.controller.detach());
  // A recovered slot may be used by explicit fresh lookup, never stale replay.
  projection=row;
  assert.equal(await clients[499].controller.attach({level:2,expiresAt:baseTime+60000,lease:clients[499].lease}),true);
  assert.equal(await clients[499].run(),true);
  clients[499].controller.detach();
  await until(()=>active===0,'explicit recovery released');
  console.log(JSON.stringify({synthetic:true,attempted:500,capacity,admitted:admitted.length,denied:denied.length,renewed:renewed.length,renewalRejected:rejected.length,elapsedMs:Math.round(performance.now()-begin),renewalExtraAttempts:admitted.reduce((n,s)=>n+Math.max(0,s.counts().opens-2),0),remainingSockets:active}));
  console.log('PASS default watch cap and simultaneous renewal: bounded capacity retry, no stale display, explicit recovery');
}finally{
  for(const s of all)s.controller.detach();
  guard.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}

}
await scenario(128);
await scenario(500);
