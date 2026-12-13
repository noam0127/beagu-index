// DEV-0713: real loopback HTTP watch + panel controller integration.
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
const db=new SyntheticDB(),guard=createBedubaseInvalidation({client:db});
assert.equal(await guard.start(),true);
const sessions=new Map();
const expiry=Date.now()+120000;
const auth=async token=>sessions.has(token)?{level:2,subject:'fixture_'+sessions.get(token).i,revision:0,expiresAt:expiry}:null;
const transport=createBedubaseWatchTransport({guard,origins:[origin],authorize:auth,reserve:async()=>true,maxConcurrent:512,leaseMs:30000,startupMs:5000});
let projection=row,queries=0,active=0,peak=0,held=null,holdToken=null;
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
    opens++;return fetch(endpoint+'/watch',{method:'POST',headers,cache:'no-store',redirect:'error',signal});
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
async function wave(count){
  const begin=performance.now(),before=queries,clients=Array.from({length:count},(_,i)=>make(i));
  assert.ok((await Promise.all(clients.map(s=>s.run()))).every(Boolean),'initial queries succeed');
  await until(()=>active===count,'initial watchers active');
  assert.ok(clients.every(isReady));
  // Stagger renewal in batches of 8 to keep deliberate headroom during
  // socket cancellation; this is not a simultaneous reconnect storm test.
  for(let round=1;round<=2;round++){
    for(let i=0;i<count;i+=8){
      const batch=clients.slice(i,i+8);
      batch.forEach(s=>s.tick());
      assert.ok(batch.every(s=>s.state().items.length===0),'previous projection hidden before reconnect');
      await until(()=>batch.every(isReady),'renewed panel projection');
      await until(()=>active===count,'old watch sockets released');
    }
    assert.ok(clients.every(s=>s.counts().opens===round+1&&s.counts().reads===round+1&&s.counts().hidden===round+1));
  }
  assert.equal(queries-before,count*3);
  const elapsedMs=Math.round(performance.now()-begin),signalAt=performance.now();
  projection={...row,status:'withdrawn'};invalidate();
  await until(()=>clients.every(s=>s.state().issue==='reference_changed'&&s.state().items.length===0),'all panel results removed');
  const removalMs=Math.round(performance.now()-signalAt);
  await until(()=>active===0,'all watch sockets released');
  const total=queries;
  clients.forEach(s=>s.tick());await sleep(25);
  assert.equal(queries,total,'no automatic query after withdrawal');
  assert.ok(clients.every(s=>s.counts().timers===0));
  clients.forEach(s=>s.controller.detach());sessions.clear();projection=row;
  console.log(JSON.stringify({synthetic:true,clients:count,renewals:2,queries:count*3,elapsedMs,removalMs,peakWatchSockets:peak}));
}
try{
  await wave(200);
  await wave(500);
  // A query that was already in flight at withdrawal must not render.
  const late=make(0);holdToken=late.token;
  const pending=late.run();await until(()=>typeof held==='function','in-flight query held');
  projection={...row,status:'withdrawn'};invalidate();
  await until(()=>late.state().issue==='reference_changed','in-flight panel invalidated');
  held();assert.equal(await pending,false);assert.equal(late.state().items.length,0);
  await until(()=>active===0,'late watcher released');
  console.log('PASS loopback panel + watch + guarded query: 200/500 sessions, two staggered renewals, withdrawal and late response cancellation');
}finally{
  held?.();for(const s of all)s.controller.detach();
  guard.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
}
