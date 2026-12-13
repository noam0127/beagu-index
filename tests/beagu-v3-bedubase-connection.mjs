import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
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
console.log('PASS '+n+' verified connection contract checks (synthetic driver; SQL catalog execution pending)');
