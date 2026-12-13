import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createBedubaseDurableInvalidation,guardBedubaseRequests} from '../preview/beagu-v3/bedubase-invalidation.mjs';
import {createBedubaseDurableWatchTransport,createBedubaseWatchClient} from '../preview/beagu-v3/bedubase-watch.mjs';
// Synthetic primary metadata, no source records, no database credentials.
// Deliberately suppress every NOTIFY event to model lost notifications.
const now=Date.parse('2026-12-12T04:00:00Z');
let time=now,n=0;
const check=(v,m)=>{assert.ok(v,m);n++};
class Primary extends EventEmitter{
 constructor(){super();this.row={revision:'1',digest:'a'.repeat(64),checkedAt:String(now)};this.reads=0;this.hang=false}
 async query(sql){
  if(sql==='LISTEN bedubase_approval_changed')return;
  assert.match(sql,/^SELECT revision::text AS revision, digest, approved_export->>'checkedAt' AS "checkedAt" FROM bedubase_private\.approved_head WHERE slot = 1$/);
  this.reads++;if(this.hang)return new Promise(()=>{});
  return {rows:this.row?[{...this.row}]:[]};
 }
}
async function setup(){const db=new Primary(),guard=createBedubaseDurableInvalidation({client:db,clock:()=>time,probeDeadlineMs:100});check(await guard.start(),'durable startup');return {db,guard}}
const {db,guard}=await setup();
const first=guard.capture();
let changes=0;
guard.subscribe(first,()=>changes++);
const before=db.reads;
check((await Promise.all(Array.from({length:32},()=>guard.probe(first)))).every(Boolean)&&db.reads===before+1,'overlapping authoritative probes coalesced');
check(await guard.probe(first)&&db.reads===before+2,'no positive cache');
db.row.revision='3'; // withdrawal + reapproval; identical content digest
check(!await guard.probe(first)&&changes===1&&!guard.isCurrent(first),'revision jump invalidates despite identical digest and missing notification');
const second=guard.capture();
check(second!==null&&second!==first&&await guard.probe(second),'explicit fresh request allowed after independent head check');
const request={mode:1,queries:[{source:'bedubaseApproved'}]};
const response={ok:true,results:[]};
const guarded=guardBedubaseRequests(async()=>{db.row.revision='4';return response},guard);
check((await guarded(request)).code==='reference_changed','silent commit during request blocks response');
db.row.revision='3';
check(!await guard.probe(guard.capture())&&guard.capture()===null,'rollback permanently poisons guard');
for(const mutate of [
 d=>{d.row.digest='b'.repeat(64)},
 d=>{d.row=null},
 d=>{d.row.revision='01'},
 d=>{d.row.checkedAt=String(now-60001)},
 d=>{d.row.checkedAt=String(now+1)},
 d=>{d.row.extra='unexpected'},
 d=>{d.hang=true}
]){
 const {db,guard}=await setup();mutate(db);
 check(!await guard.probe(guard.capture())&&guard.capture()===null,'malformed, expired or unavailable committed proof stays closed');
}
const bad=new Primary();bad.row=null;
const failed=createBedubaseDurableInvalidation({client:bad,clock:()=>now});
check(!await failed.start()&&failed.capture()===null,'no bootstrap when head absent');
// Actual Fetch/ReadableStream transport; a lost NOTIFY is detected during the
// periodic authorization cycle, not merely when the user manually refreshes.
const active=await setup();
const origin='https://baeguindex.com',token='c'.repeat(64);
assert.throws(()=>createBedubaseDurableWatchTransport({guard:{...active.guard,durableHead:true}}));n++;
const server=createBedubaseDurableWatchTransport({guard:active.guard,origins:[origin],authorize:async()=>({subject:'synthetic',level:1,revision:1,expiresAt:now+60000}),reserve:async()=>true,clock:()=>now,recheckMs:10,startupMs:250,leaseMs:2000});
const open=(_,signal)=>server(new Request('https://example.invalid/watch',{method:'POST',headers:{origin,'x-beagu-session':token},signal}));
const client=createBedubaseWatchClient({open,timeoutMs:1500});
let invalid=0,marker;
const ac=new AbortController();
check(await client(null,ac.signal,()=>invalid++,false,v=>marker=v),'watch ready with opaque continuity marker');
check(typeof marker==='string'&&!marker.includes(active.db.row.digest),'no committed proof on wire');
active.db.row.revision='2';
for(let i=0;i<100&&invalid===0;i++)await new Promise(r=>setTimeout(r,5));
check(invalid===1,'silent committed change terminates active watch');
const ac2=new AbortController();let nextMarker;
check(await client(null,ac2.signal,()=>invalid++,false,v=>nextMarker=v)&&nextMarker!==marker,'new explicit watch uses changed continuity marker');
active.db.hang=true;
for(let i=0;i<100&&invalid===1;i++)await new Promise(r=>setTimeout(r,5));
check(invalid===2&&active.guard.capture()===null,'silent primary failure terminates watch');
ac.abort();ac2.abort();
console.log('PASS '+n+' durable approval metadata checks (synthetic primary; no NOTIFY)');
