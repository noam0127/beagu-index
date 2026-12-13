import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createServer} from 'node:http';
import {createBedubaseRouteCandidate,INTELLIGENCE_PATH,BEDUBASE_WATCH_PATH} from '../preview/beagu-v3/bedubase-routes.mjs';
import {bedubaseExportProof} from '../preview/beagu-v3/bedubase-approved.mjs';
import {CONNECTION_AUDIT_SQL,createBedubaseCheckedConnection,createVerifiedBedubaseHost} from '../preview/beagu-v3/bedubase-connection.mjs';
const HEAD='SELECT revision::text AS revision, digest, checked_at AS "checkedAt" FROM bedubase_private.approved_head WHERE slot = 1';
const EXPORT='SELECT revision::text AS revision, digest, approved_export AS "approvedExport" FROM bedubase_private.approved_head WHERE slot = 1';
function fixture(kind='watch'){
 const role='bd_'+kind,client=new EventEmitter();
 let row={login:role,role,database:'isolated',pid:kind==='watch'?12:13,safe:true,canReadExport:kind==='search'}, calls=[],after=null;
 client.query=async (sql,values)=>{
  calls.push(sql);assert.deepEqual(values,[]);
  if(sql===CONNECTION_AUDIT_SQL)return {rows:[{...row}]};
  if(after)after();
  return {rows:[{fixture:true}]};
 };
 const options={client,role,database:'isolated',kind};
 return {client,options,calls,change:v=>Object.assign(row,v),after:fn=>{after=fn}};
}
let n=0;
const passed=()=>{n++};
const reject=async p=>{await assert.rejects(p,/connection contract failed/);passed()};
const w=fixture(),watch=createBedubaseCheckedConnection(w.options);
assert.equal(await watch.verify(),12);passed();
assert.deepEqual((await watch.query(HEAD)).rows,[{fixture:true}]);passed();
assert.deepEqual(w.calls,[CONNECTION_AUDIT_SQL,CONNECTION_AUDIT_SQL,HEAD,CONNECTION_AUDIT_SQL]);passed();
await reject(watch.query(EXPORT));await reject(watch.query('UPDATE anything'));await reject(watch.query(HEAD,['x']));
assert.equal(w.calls.length,4);passed();
for(const change of [{safe:false},{safe:'true'},{canReadExport:true},{login:'admin'},{role:'publisher'},{database:'other'},{pid:0}]){
 const f=fixture();f.change(change);const conn=createBedubaseCheckedConnection(f.options);
 await reject(conn.verify());f.change({safe:true});await reject(conn.query(HEAD));
 assert.ok(f.calls.every(x=>x===CONNECTION_AUDIT_SQL));passed();
}
const s=fixture('search'),search=createBedubaseCheckedConnection(s.options);
assert.deepEqual((await search.query(EXPORT)).rows,[{fixture:true}]);passed();
await reject(search.query('LISTEN bedubase_approval_changed'));
s.after(()=>s.change({pid:14}));
await reject(search.query(EXPORT));await reject(search.query(EXPORT));
const changed=fixture('search'),guard=createBedubaseCheckedConnection(changed.options);
changed.after(()=>changed.change({safe:false}));await reject(guard.query(EXPORT));
const revoked=fixture(),closed=createBedubaseCheckedConnection(revoked.options);
revoked.client.emit('end');await reject(closed.query(HEAD));assert.equal(revoked.calls.length,0);passed();
const slow=fixture();slow.client.query=()=>new Promise(()=>{});
const timeout=createBedubaseCheckedConnection({...slow.options,deadlineMs:10});
await reject(timeout.verify());await reject(timeout.verify());
const cancelled=fixture(),abort=new AbortController();abort.abort();
await assert.rejects(createBedubaseCheckedConnection(cancelled.options).query(HEAD,[],abort.signal),/cancelled/);assert.equal(cancelled.calls.length,0);passed();
const a=fixture('search'),b=fixture();
const hostOpts={searchClient:a.client,notificationClient:b.client,searchRole:'bd_search',watchRole:'bd_watch',database:'isolated'};
await reject(createVerifiedBedubaseHost({...hostOpts,notificationClient:a.client}));
await reject(createVerifiedBedubaseHost({...hostOpts,watchRole:'bd_search'}));
await reject(createVerifiedBedubaseHost({...hostOpts,execute:async()=>[]}));
b.change({pid:13});await reject(createVerifiedBedubaseHost(hostOpts));
assert.ok([...a.calls,...b.calls].every(x=>x===CONNECTION_AUDIT_SQL));passed();
// 500 simultaneous admissions against a deliberately stalled first read.
// Exactly sixteen admitted operations, no uncontrolled driver queue or shared
// positive result. Each admitted operation audits its own read independently.
const burst=fixture('search');
const original=burst.client.query;
let release,entered;
const gate=new Promise(r=>{release=r}),started=new Promise(r=>{entered=r});
let first=true;
burst.client.query=async(sql,values)=>{
 if(sql===EXPORT&&first){first=false;entered();await gate}
 return original(sql,values);
};
const limited=createBedubaseCheckedConnection(burst.options);
const batch=Promise.allSettled(Array.from({length:500},()=>limited.query(EXPORT)));
await started;release();
const settled=await batch;
assert.equal(settled.filter(x=>x.status==='fulfilled').length,16);passed();
assert.equal(settled.filter(x=>x.status==='rejected').length,484);passed();
assert.deepEqual(burst.calls,Array.from({length:16},()=>[CONNECTION_AUDIT_SQL,EXPORT,CONNECTION_AUDIT_SQL]).flat());passed();
assert.ok((await limited.query(EXPORT)).rows);passed(); // overload is not a permanent poison
// A waiting operation can expire without entering the driver. The in-flight
// operation times out and poisons the session; queued work cannot emit content.
const stalled=fixture('search');
let auditCount=0;
// Use the fixture's own audit implementation (not the burst fixture).
const stalledOriginal=fixture('search'); 
stalled.client.query=async(sql,values)=>{
 if(sql===CONNECTION_AUDIT_SQL){auditCount++;return stalledOriginal.client.query(sql,values)}
 return new Promise(()=>{});
};
const waiting=createBedubaseCheckedConnection({...stalled.options,deadlineMs:20});
const timed=await Promise.allSettled([waiting.query(EXPORT),waiting.query(EXPORT)]);
assert.ok(timed.every(x=>x.status==='rejected'));assert.equal(auditCount,1);passed();
// Actual loopback HTTP, using a synthetic driver only; no operating DB or data.
const now=Date.parse('2026-12-13T10:00:00Z'),origin='https://baeguindex.com';
const projection={revision:1,checkedAt:now,rows:[]};
const proof=await bedubaseExportProof(projection,now);
const readerFixture=fixture('search'),watchFixture=fixture();
let drift=false;
for(const f of [readerFixture,watchFixture]){
 const originalQuery=f.client.query;
 f.client.query=async(sql,values)=>{
  if(sql===CONNECTION_AUDIT_SQL)return originalQuery(sql,values);
  if(sql===HEAD)return {rows:[{revision:'1',digest:proof.digest,checkedAt:String(now)}]};
  if(sql===EXPORT){
   if(drift)f.change({safe:false});
   return {rows:[{revision:'1',digest:proof.digest,approvedExport:projection}]};
  }
  assert.equal(sql,'LISTEN bedubase_approval_changed');return {rows:[]};
 };
}
const endpointOrigin='https://example.invalid';
await assert.rejects(createBedubaseRouteCandidate({endpointOrigin:'http://example.invalid'}),/invalid route origin/);passed();
const host=await createBedubaseRouteCandidate({endpointOrigin,
 searchClient:readerFixture.client,notificationClient:watchFixture.client,
 searchRole:'bd_search',watchRole:'bd_watch',database:'isolated',origins:[origin],clock:()=>now,
 checkSession:async()=>({access_level:1,expires_at:new Date(now+120000).toISOString(),identity_visitor_id:'synthetic',identity_campaign:null}),
 digestToken:async()=> 'b'.repeat(64),readPublic:async()=>{throw Error('unexpected')},
 readReferences:async()=>{throw Error('unexpected')},reserveQuota:async()=>true,reserveWatch:async()=>true,
 callSchoolApi:async()=>{throw Error('unexpected')}
});
const server=createServer(async(req,res)=>{
 try{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const response=await host.handle(new Request(endpointOrigin+req.url,{method:'POST',headers:req.headers,body:Buffer.concat(chunks)}));
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500);res.end()}
});
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const send=data=>fetch('http://127.0.0.1:'+server.address().port+INTELLIGENCE_PATH,{method:'POST',headers:{origin,'content-type':'application/json','x-beagu-session':'a'.repeat(64)},body:JSON.stringify(data)});
 const query={mode:1,queries:[{source:'bedubaseApproved',room:'02',year:2026,metric:'school_count'}]};
 // Route rejects other origins/paths/query strings without touching the database.
 const before=readerFixture.calls.length+watchFixture.calls.length;
 for(const url of [endpointOrigin+'/unknown',endpointOrigin+INTELLIGENCE_PATH+'?token=synthetic',endpointOrigin+INTELLIGENCE_PATH+'?', 'https://other.invalid'+INTELLIGENCE_PATH]){
  const denied=await host.handle(new Request(url,{method:'POST',headers:{origin}}));
  assert.equal(denied.status,404);assert.match(denied.headers.get('cache-control'),/no-store/);passed();
 }
 assert.equal(readerFixture.calls.length+watchFixture.calls.length,before);passed();
 for(const [p,headers] of [[INTELLIGENCE_PATH,'content-type,x-beagu-session'],[BEDUBASE_WATCH_PATH,'x-beagu-session']]){
  const preflight=await host.handle(new Request(endpointOrigin+p,{method:'OPTIONS',headers:{origin,'access-control-request-method':'POST','access-control-request-headers':headers}}));
  assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),origin);passed();
 }
 const watchAbort=new AbortController();
 const watchResponse=await host.handle(new Request(endpointOrigin+BEDUBASE_WATCH_PATH,{method:'POST',headers:{origin,'x-beagu-session':'a'.repeat(64)},signal:watchAbort.signal}));
 assert.equal(watchResponse.status,200);
 assert.match(watchResponse.headers.get('cache-control'),/no-store/);
 const stream=watchResponse.body.getReader();
 assert.equal(new TextDecoder().decode((await stream.read()).value),'ready\n');passed();
 watchAbort.abort();assert.equal((await stream.read()).done,true);stream.releaseLock();passed();
 const good=await send(query);
 assert.equal(good.status,200);await good.json();passed();
 drift=true;
 const bad=await send(query);
 assert.ok(bad.status>=400);assert.equal((await bad.json()).ok,false);passed();
 drift=false;readerFixture.change({safe:true});
 const again=await send(query);
 assert.ok(again.status>=400);await again.json();passed();
 const guide=await send({mode:0,queries:[{source:'guide',key:'guide'}]});
 assert.equal(guide.status,200);await guide.json();passed();
 host.close();
 const closed=await host.handle(new Request(endpointOrigin+INTELLIGENCE_PATH,{method:'POST',headers:{origin}}));
 assert.equal(closed.status,503);passed();
}finally{host.close();await new Promise(r=>server.close(r))}
console.log('PASS '+n+' verified connection contract checks (synthetic driver and loopback HTTP)');
