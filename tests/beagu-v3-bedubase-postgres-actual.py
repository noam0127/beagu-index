"""DEV-0713: disposable PostgreSQL only; no project connection or real data."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from pathlib import Path
from threading import Barrier
import json
import psycopg

# Fixed loopback, dedicated synthetic CI database; never accept a DSN from env.
DSN = "host=127.0.0.1 port=55432 dbname=bedubase_test user=postgres password=synthetic-ci-only connect_timeout=5"
SCHEMA = Path("docs/bedubase-approved-head-candidate.sql").read_text()
# Execute exactly the candidate's catalog query, not a parallel imitation.
AUDIT = Path("preview/beagu-v3/bedubase-connection.mjs").read_text().split("CONNECTION_AUDIT_SQL=`", 1)[1].split("`;", 1)[0]
def audit(conn):
    return conn.execute(AUDIT).fetchone()
CAS = """UPDATE bedubase_private.approved_head
SET revision = %s::bigint, digest = %s::text, approved_export = %s::jsonb
WHERE slot = 1 AND revision = %s::bigint AND digest = %s::text
AND %s::bigint = revision + 1 RETURNING revision, digest"""
checks = 0

def check(condition, label):
    global checks
    assert condition, label
    checks += 1
    print("PASS", label, flush=True)

def connect(role="postgres"):
    # Distinct credentials for disposable logins only. No real secrets or DSNs.
    assert role in {"postgres", "bd_reader", "bd_writer", "bd_watch", "bd_denied"}
    password = "synthetic-ci-only" if role == "postgres" else f"synthetic-ci-{role}-only"
    conn = psycopg.connect(DSN, user=role, password=password, autocommit=True,
                           options="-c statement_timeout=8000 -c lock_timeout=5000")
    try:
        assert conn.execute("SELECT session_user,current_user,current_database(),pg_is_in_recovery(),current_setting('transaction_read_only')").fetchone() == (
            role, role, "bedubase_test", False, "off")
        return conn
    except BaseException:
        conn.close()
        raise

def projection(revision):
    return json.dumps({"revision": revision, "checkedAt": 1797048000000, "rows": []})

def params(revision, digest, previous, old_digest):
    return (revision, digest, projection(revision), previous, old_digest, revision)

def denied(conn, statement, error):
    try:
        conn.execute(statement)
    except error:
        return True
    return False

with connect() as admin, ExitStack() as stack:
    check(admin.execute("SELECT current_database(), inet_server_port()").fetchone() == ("bedubase_test", 5432), "dedicated disposable service")
    check(admin.execute("SELECT to_regnamespace('bedubase_private')").fetchone() == (None,), "fresh schema")
    admin.execute(SCHEMA)
    # Test-only privileges, never part of the review SQL or an applied migration.
    for role in ("bd_reader", "bd_writer", "bd_denied", "bd_watch"):
        # Fixed identifiers and distinct synthetic passwords, local CI only.
        admin.execute(f"CREATE ROLE {role} LOGIN NOINHERIT NOSUPERUSER NOCREATEROLE NOCREATEDB NOREPLICATION NOBYPASSRLS PASSWORD 'synthetic-ci-{role}-only'")
    check(admin.execute("""SELECT count(*) FROM pg_roles WHERE rolname IN
        ('bd_reader','bd_writer','bd_denied','bd_watch') AND rolcanlogin AND
        NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls OR rolinherit)""").fetchone() == (4,),
        "four distinct non-privileged login roles")
    check(admin.execute("""SELECT count(*) FROM pg_auth_members m JOIN pg_roles r
        ON m.member=r.oid WHERE r.rolname IN ('bd_reader','bd_writer','bd_denied','bd_watch')""").fetchone() == (0,),
        "runtime logins have no role memberships")
    admin.execute("GRANT USAGE ON SCHEMA bedubase_private TO bd_reader,bd_writer,bd_watch")
    admin.execute("GRANT SELECT ON bedubase_private.approved_head TO bd_writer")
    admin.execute("GRANT SELECT (slot,revision,digest,checked_at,approved_export) ON bedubase_private.approved_head TO bd_reader")
    admin.execute("GRANT SELECT (slot,revision,digest,checked_at) ON bedubase_private.approved_head TO bd_watch")
    admin.execute("GRANT UPDATE (revision,digest,approved_export) ON bedubase_private.approved_head TO bd_writer")
    admin.execute("CREATE POLICY test_read ON bedubase_private.approved_head FOR SELECT TO bd_reader,bd_writer,bd_watch USING (slot=1)")
    admin.execute("CREATE POLICY test_write ON bedubase_private.approved_head FOR UPDATE TO bd_writer USING (slot=1) WITH CHECK (slot=1)")
    admin.execute("INSERT INTO bedubase_private.approved_head (slot,revision,digest,approved_export) VALUES (1,1,%s,%s::jsonb)", ("a"*64, projection(1)))
    listener = stack.enter_context(connect("bd_watch"))
    check(listener.execute("SELECT session_user,current_user").fetchone() == ("bd_watch","bd_watch"), "watcher independently authenticated")
    for target in ("postgres", "bd_reader", "bd_writer"):
        check(denied(listener, f"SET ROLE {target}", psycopg.errors.InsufficientPrivilege), "watcher cannot assume " + target)
    check(denied(listener, "SET SESSION AUTHORIZATION bd_writer", psycopg.errors.InsufficientPrivilege), "watcher cannot change session identity")
    watcher_audit = audit(listener)
    check(watcher_audit[:3] == ("bd_watch","bd_watch","bedubase_test") and watcher_audit[3]>0 and watcher_audit[4:] == (True,False), "candidate audit accepts independently authenticated metadata-only watcher")
    admin.execute("GRANT SELECT (approved_export) ON bedubase_private.approved_head TO bd_watch")
    check(audit(listener)[5] is True, "candidate audit exposes accidental watcher export permission")
    admin.execute("REVOKE SELECT (approved_export) ON bedubase_private.approved_head FROM bd_watch")
    check(audit(listener)[4:] == (True,False), "candidate audit sees watcher permission restoration")
    listener.execute("LISTEN bedubase_approval_changed")
    check(listener.execute("SELECT revision,digest,checked_at FROM bedubase_private.approved_head WHERE slot=1").fetchone() == (1,"a"*64,"1797048000000"), "watcher can read metadata and listen")
    for statement in (
        "SELECT approved_export FROM bedubase_private.approved_head",
        "SELECT approved_export->>'checkedAt' FROM bedubase_private.approved_head",
        "SELECT * FROM bedubase_private.approved_head",
        "UPDATE bedubase_private.approved_head SET revision=2",
        "UPDATE bedubase_private.approved_head SET checked_at=DEFAULT",
        "DELETE FROM bedubase_private.approved_head",
        "INSERT INTO bedubase_private.approved_head (slot,revision,digest,approved_export) VALUES (1,1,'x','{}')",
    ):
        check(denied(listener, statement, psycopg.errors.InsufficientPrivilege), "watcher denied: " + statement.split()[0] + " " + statement.split()[1])
    check(not admin.execute("SELECT pg_has_role('bd_watch','bd_writer','MEMBER')").fetchone()[0], "watcher has no publisher membership")
    with connect("bd_reader") as reader:
        check(reader.execute("SELECT session_user,current_user").fetchone() == ("bd_reader","bd_reader"), "reader independently authenticated")
        check(reader.execute("SELECT approved_export FROM bedubase_private.approved_head").fetchone()[0]["revision"] == 1, "reader can read approved projection")
        reader_audit = audit(reader)
        check(reader_audit[:3] == ("bd_reader","bd_reader","bedubase_test") and reader_audit[3]!=watcher_audit[3] and reader_audit[4:] == (True,True), "candidate audit accepts separate column-scoped reader")
        admin.execute("GRANT SELECT ON bedubase_private.approved_head TO bd_reader")
        check(audit(reader)[4] is False, "candidate audit detects table-wide SELECT drift")
        admin.execute("REVOKE SELECT ON bedubase_private.approved_head FROM bd_reader")
        admin.execute("GRANT SELECT (slot,revision,digest,checked_at,approved_export) ON bedubase_private.approved_head TO bd_reader")
        admin.execute("GRANT UPDATE (revision) ON bedubase_private.approved_head TO bd_reader")
        check(audit(reader)[4] is False, "candidate audit detects column UPDATE drift")
        admin.execute("REVOKE UPDATE (revision) ON bedubase_private.approved_head FROM bd_reader")
        check(audit(reader)[4:] == (True,True), "candidate audit sees reader permission restoration")
        check(denied(reader, "SET ROLE bd_writer", psycopg.errors.InsufficientPrivilege), "reader cannot assume publisher")
        check(reader.execute("SELECT revision FROM bedubase_private.approved_head").fetchone() == (1,), "reader can read")
        check(denied(reader, "UPDATE bedubase_private.approved_head SET revision=2", psycopg.errors.InsufficientPrivilege), "reader cannot update")
    with connect("bd_denied") as outsider:
        check(audit(outsider)[4:] == (False,False), "candidate audit rejects outsider")
        check(denied(outsider, "SET ROLE bd_watch", psycopg.errors.InsufficientPrivilege), "outsider cannot assume watcher")
        check(denied(outsider, "SET ROLE bd_reader", psycopg.errors.InsufficientPrivilege), "outsider cannot assume reader")
        check(denied(outsider, "SELECT * FROM bedubase_private.approved_head", psycopg.errors.InsufficientPrivilege), "unprivileged role denied")
    # Both workers use the identical expected head, separate DB connections.
    barrier = Barrier(2, timeout=5)
    def publish(digest):
        with connect("bd_writer") as writer:
            barrier.wait()
            return writer.execute(CAS, params(2,digest,1,"a"*64)).fetchall()
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(publish, digest*64) for digest in ("b","c")]
        results = [future.result(timeout=15) for future in futures]
    check(sorted(map(len,results)) == [0,1], "two real concurrent CAS writers: one winner")
    winner = next(result[0] for result in results if result)
    check(admin.execute("SELECT revision,digest,(approved_export->>'revision')::bigint FROM bedubase_private.approved_head").fetchone() == (2,winner[1],2), "head and projection committed atomically")
    notes = list(listener.notifies(timeout=2, stop_after=1))
    check(len(notes)==1 and notes[0].channel=="bedubase_approval_changed" and notes[0].payload=="changed", "commit sends content-free notification")
    check(not list(listener.notifies(timeout=0.5, stop_after=1)), "losing CAS sends no notification")
    check(listener.execute("SELECT revision,digest,checked_at FROM bedubase_private.approved_head WHERE slot=1").fetchone() == (2,winner[1],"1797048000000"), "watcher sees committed metadata without export grant")
    with connect("bd_writer") as writer:
        check(writer.execute("SELECT session_user,current_user").fetchone() == ("bd_writer","bd_writer"), "publisher independently authenticated")
        check(denied(writer, "SET ROLE postgres", psycopg.errors.InsufficientPrivilege), "publisher cannot assume owner")
        check(audit(writer)[4] is False, "candidate audit rejects writer as reader")
        check(writer.execute(CAS,params(2,"d"*64,1,"a"*64)).fetchall()==[], "stale writer denied")
        check(writer.execute(CAS,params(4,"d"*64,2,winner[1])).fetchall()==[], "skipped revision denied")
        with writer.transaction():
            updated = list(params(3,"d"*64,2,winner[1]))
            updated[2] = json.dumps({"revision":3,"checkedAt":1797048000001,"rows":[]})
            check(len(writer.execute(CAS,updated).fetchall())==1, "transactional update before rollback")
            check(writer.execute("SELECT checked_at FROM bedubase_private.approved_head").fetchone() == ("1797048000001",), "generated timestamp follows projection atomically")
            check(admin.execute("SELECT revision FROM bedubase_private.approved_head").fetchone()==(2,), "uncommitted update invisible")
            # Explicit rollback using transaction context.
            raise psycopg.Rollback()
        check(admin.execute("SELECT revision,digest FROM bedubase_private.approved_head").fetchone()==winner, "rollback preserves committed head")
        check(not list(listener.notifies(timeout=0.5, stop_after=1)), "rollback sends no notification")
        check(denied(writer, "UPDATE bedubase_private.approved_head SET approved_export='{}'::jsonb", psycopg.errors.CheckViolation), "invalid projection rejected")
        check(denied(writer, "DELETE FROM bedubase_private.approved_head", psycopg.errors.InsufficientPrivilege), "publisher cannot delete head")
        check(denied(writer, "INSERT INTO bedubase_private.approved_head (slot,revision,digest,approved_export) VALUES (1,1,'x','{}')", psycopg.errors.InsufficientPrivilege), "publisher cannot bootstrap head")
    check(not list(listener.notifies(timeout=0.5, stop_after=1)), "rejected writes send no notification")
print(f"PASS {checks} disposable PostgreSQL checks", flush=True)

# Actual JS guard against a disposable primary, deliberately suppressing all
# NOTIFY delivery. Narrow test-only JSON-lines adapter, no arbitrary SQL.
import subprocess

NODE_DURABLE = r"""
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createInterface} from 'node:readline';
import {performance} from 'node:perf_hooks';
import {createBedubaseDurableInvalidation} from './preview/beagu-v3/bedubase-invalidation.mjs';
import {createBedubaseWatchTransport,createBedubaseWatchClient} from './preview/beagu-v3/bedubase-watch.mjs';
const now=1797048000000, origin='https://baeguindex.com';
const lines=createInterface({input:process.stdin});
let serial=0, reads=0, count=0;
const pending=new Map();
lines.on('line',line=>{
 const {id,ok,rows}=JSON.parse(line), p=pending.get(id);
 if(!p)return;
 pending.delete(id);ok?p.resolve(rows):p.reject(Error('isolated database unavailable'));
});
function rpc(op){
 return new Promise((resolve,reject)=>{
  const id=++serial;pending.set(id,{resolve,reject});
  process.stdout.write(JSON.stringify({id,op})+'\n');
 });
}
const check=(v,msg)=>{assert.ok(v,msg);count++;console.error('PASS',msg)};
class Primary extends EventEmitter{
 async query(sql){
  if(sql==='LISTEN bedubase_approval_changed'){await rpc('listen');return {rows:[]}}
  assert.equal(sql,'SELECT revision::text AS revision, digest, checked_at AS "checkedAt" FROM bedubase_private.approved_head WHERE slot = 1');
  reads++;return {rows:await rpc('read')};
 }
}
const guard=createBedubaseDurableInvalidation({client:new Primary(),clock:()=>now,probeDeadlineMs:1000});
const controllers=[];
const watchdog=setTimeout(()=>{console.error('durable test deadline');process.exit(1)},30000);
async function until(fn,ms){
 const deadline=performance.now()+ms;
 while(!fn()&&performance.now()<deadline)await new Promise(r=>setTimeout(r,10));
 return fn();
}
try{
 check(await guard.start(),'real primary LISTEN and committed head startup');
 const epoch=guard.capture(), initial=reads;
 const probes=await Promise.all(Array.from({length:500},()=>guard.probe(epoch)));
 check(probes.every(Boolean)&&reads===initial+1,'500 overlapping probes coalesce into one real primary SELECT');
 check(await guard.probe(epoch)&&reads===initial+2,'next probe performs a fresh real SELECT');
 let authCalls=0;
 const invalid=new Set();
 const server=createBedubaseWatchTransport({guard,origins:[origin],
  authorize:async token=>{authCalls++;return {subject:token,level:1,revision:1,expiresAt:now+60000}},
  reserve:async()=>true,maxConcurrent:512,recheckMs:1000,startupMs:5000,leaseMs:15000,clock:()=>now});
 const markers=new Set(), before=reads;
 const active=await Promise.all(Array.from({length:500},(_,i)=>{
  const token=(i+1).toString(16).padStart(64,'0'), ac=new AbortController();controllers.push(ac);
  const open=(_,signal)=>server(new Request('https://example.invalid/watch',{method:'POST',headers:{origin,'x-beagu-session':token},signal}));
  return createBedubaseWatchClient({open,timeoutMs:20000})(null,ac.signal,()=>invalid.add(i),false,m=>markers.add(m));
 }));
 check(active.every(Boolean)&&invalid.size===0&&markers.size===1,'500 distinct synthetic sessions ready on real primary-backed guard');
 check(await until(()=>authCalls>=1000,6000)&&invalid.size===0&&reads>before,'500 sessions sustain repeated authorization with fresh primary probes');
 const readsBeforeChange=reads, start=performance.now();
 await rpc('advance_twice');
 check(await until(()=>invalid.size===500,6000),'500 active sessions invalidated despite suppressed NOTIFY and two committed revisions');
 check(!guard.isCurrent(epoch)&&reads>readsBeforeChange,'silent change detected by real SELECT');
 console.error('DURABLE_PG_METRICS sessions=500 auth_calls='+authCalls+' primary_selects='+reads+' invalidation_ms='+Math.round(performance.now()-start));
 const next=guard.capture();
 check(next!==null&&next!==epoch&&await guard.probe(next),'explicit fresh epoch can be verified');
 await rpc('close_reader');
 check(!await guard.probe(next)&&guard.capture()===null,'real closed reader fails permanently closed');
 console.error('PASS '+count+' real-primary JS durable watch checks');
}finally{
 for(const ac of controllers)ac.abort();
 guard.close();clearTimeout(watchdog);lines.close();process.stdin.pause();
}
"""

with connect("bd_watch") as bridge_reader, connect("bd_writer") as bridge_writer:
    child = subprocess.Popen(
        ["node", "--input-type=module", "-e", NODE_DURABLE],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1,
    )
    try:
        for line in child.stdout:
            req = json.loads(line)
            assert set(req) == {"id", "op"} and type(req["id"]) is int
            op = req["op"]
            reply = {"id": req["id"], "ok": True, "rows": []}
            try:
                if op == "listen":
                    bridge_reader.execute("LISTEN bedubase_approval_changed")
                elif op == "read":
                    rows = bridge_reader.execute(
                        """SELECT revision::text, digest, checked_at
                        FROM bedubase_private.approved_head WHERE slot = 1"""
                    ).fetchall()
                    reply["rows"] = [dict(zip(("revision", "digest", "checkedAt"), row)) for row in rows]
                elif op == "advance_twice":
                    previous, digest = bridge_writer.execute(
                        "SELECT revision,digest FROM bedubase_private.approved_head WHERE slot=1"
                    ).fetchone()
                    intermediate = "e"*64 if digest != "e"*64 else "f"*64
                    assert len(bridge_writer.execute(CAS, params(previous+1, intermediate, previous, digest)).fetchall()) == 1
                    assert len(bridge_writer.execute(CAS, params(previous+2, digest, previous+1, intermediate)).fetchall()) == 1
                elif op == "close_reader":
                    bridge_reader.close()
                else:
                    raise AssertionError("unexpected bridge operation")
            except psycopg.Error:
                reply["ok"] = False
            child.stdin.write(json.dumps(reply) + "\n")
            child.stdin.flush()
        assert child.wait(timeout=5) == 0, "real-primary JS durable watch checks failed"
    finally:
        if child.poll() is None:
            child.kill()
            child.wait(timeout=5)


# Actual loopback HTTP + checked host + independently authenticated PostgreSQL.
# Nonempty, entirely synthetic projection; the fixture URL is not a real citation.
# SQL and admin mutations are confined to the disposable loopback database above.
import hashlib
NODE_CHECKED_HTTP = r"""
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createInterface} from 'node:readline';
import {createServer} from 'node:http';
import {createVerifiedBedubaseHost,CONNECTION_AUDIT_SQL} from './preview/beagu-v3/bedubase-connection.mjs';
const now=1797048000000,origin='https://baeguindex.com',token='a'.repeat(64);
const lines=createInterface({input:process.stdin});
let serial=0,count=0;
const pending=new Map();
lines.on('line',line=>{
 const {id,ok,rows}=JSON.parse(line),p=pending.get(id);
 if(!p)return;pending.delete(id);ok?p.resolve(rows):p.reject(Error('isolated DB unavailable'));
});
function rpc(op,kind='control'){
 return new Promise((resolve,reject)=>{
  const id=++serial;pending.set(id,{resolve,reject});
  process.stdout.write(JSON.stringify({id,op,kind})+'\n');
 });
}
class Primary extends EventEmitter{
 constructor(kind){super();this.kind=kind}
 async query(sql,values=[]){
  assert.deepEqual(values,[]);
  const op=sql===CONNECTION_AUDIT_SQL?'audit':
   sql==='SELECT revision::text AS revision, digest, checked_at AS "checkedAt" FROM bedubase_private.approved_head WHERE slot = 1'?'head':
   sql==='SELECT revision::text AS revision, digest, approved_export AS "approvedExport" FROM bedubase_private.approved_head WHERE slot = 1'?'export':
   sql==='LISTEN bedubase_approval_changed'?'listen':null;
  assert.ok(op);return {rows:await rpc(op,this.kind)};
 }
}
const check=(v,msg)=>{assert.ok(v,msg);count++;console.error('PASS',msg)};
const watchdog=setTimeout(()=>{console.error('checked HTTP deadline');process.exit(1)},30000);
let host,server;
try{
 host=await createVerifiedBedubaseHost({
  searchClient:new Primary('search'),notificationClient:new Primary('watch'),
  searchRole:'bd_reader',watchRole:'bd_watch',database:'bedubase_test',origins:[origin],
  // Guard probes have a hard 1000 ms contract; connection deadline is separate.
  clock:()=>now,connectionDeadlineMs:2000,probeDeadlineMs:1000,
  checkSession:async()=>({access_level:1,expires_at:new Date(now+120000).toISOString(),identity_visitor_id:'synthetic',identity_campaign:null}),
  digestToken:async()=> 'b'.repeat(64),readPublic:async()=>{throw Error('unexpected')},
  readReferences:async()=>{throw Error('unexpected')},reserveQuota:async()=>true,reserveWatch:async()=>true,
  callSchoolApi:async()=>{throw Error('unexpected')}
 });
 server=createServer(async(req,res)=>{
  try{
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const response=await host.intelligence(new Request('https://example.invalid/intelligence',
    {method:'POST',headers:req.headers,body:Buffer.concat(chunks)}));
   res.writeHead(response.status,Object.fromEntries(response.headers));
   res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(500);res.end()}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const send=async(data,t=token)=>{
  const response=await fetch('http://127.0.0.1:'+server.address().port,{method:'POST',
   headers:{origin,'content-type':'application/json',...(t?{'x-beagu-session':t}:{})},body:JSON.stringify(data)});
  return {status:response.status,cache:response.headers.get('cache-control'),body:await response.json()};
 };
 const q={source:'bedubaseApproved',room:'02',year:2026,metric:'school_count'};
 const query={mode:1,queries:[q]},guide={mode:0,queries:[{source:'guide',key:'guide'}]};
 const good=await send(query);
 const item=good.body.results?.[0]?.items?.[0];
 check(good.status===200&&good.body.ok===true&&item?.value===424242&&item?.year===2026&&item?.basisOn==='2026-04-01'&&item?.sampleSize===null&&item?.sourceUrl==='https://www.data.go.kr/data/12345678/standard.do','actual PostgreSQL approved nonempty synthetic aggregate and provenance over HTTP');
 check(good.cache?.includes('no-store')&&!JSON.stringify(good.body).includes('bd_'+'a'.repeat(32)),'private response not cached and internal row ID absent');
 const low=await send({mode:0,queries:[q]},null);
 check(!JSON.stringify(low.body).includes('424242'),'anonymous level cannot receive protected synthetic value');
 await rpc('arm');
 const bad=await send(query);
 check(bad.status>=400&&bad.body.ok===false&&!Object.hasOwn(bad.body,'results')&&!JSON.stringify(bad.body).includes('424242'),'real GRANT between export and post-audit blocks nonempty HTTP result');
 await rpc('restore');
 const again=await send(query);
 check(again.status>=400&&!JSON.stringify(again.body).includes('424242'),'restored grant does not revive poisoned checked reader');
 const publicReply=await send(guide,null);
 check(publicReply.status===200&&publicReply.body.ok===true,'public guide survives protected reader failure');
 console.error('PASS '+count+' actual checked PostgreSQL loopback HTTP checks');
}finally{
 host?.close();if(server){server.closeAllConnections();await new Promise(r=>server.close(r))}
 clearTimeout(watchdog);lines.close();process.stdin.pause();
}
"""
with connect() as admin, connect("bd_reader") as search, connect("bd_watch") as watcher, connect("bd_writer") as writer:
    row = dict(id="bd_"+"a"*32, room="02", metric="school_count", year=2026,
               basisOn="2026-04-01", publishedOn="2026-05-01", observedOn="2026-12-11",
               sourceUrl="https://www.data.go.kr/data/12345678/standard.do",
               edition=1, minimumLevel=1, status="verified", aiApproved=True,
               privacy="national_aggregate", value=424242, unit="schools", sampleSize=None)
    previous, old_digest = writer.execute("SELECT revision,digest FROM bedubase_private.approved_head WHERE slot=1").fetchone()
    digest = hashlib.sha256(json.dumps([row],separators=(",",":"),ensure_ascii=False).encode()).hexdigest()
    exported = json.dumps(dict(revision=previous+1,checkedAt=1797048000000,rows=[row]))
    assert len(writer.execute(CAS,(previous+1,digest,exported,previous,old_digest,previous+1)).fetchall())==1
    # Verify startup prerequisites independently before invoking the checked host.
    # Emit only synthetic test labels, never session data or projection contents.
    search_audit, watch_audit = audit(search), audit(watcher)
    assert search_audit[:3] == ("bd_reader", "bd_reader", "bedubase_test")
    assert watch_audit[:3] == ("bd_watch", "bd_watch", "bedubase_test")
    assert search_audit[3] != watch_audit[3]
    assert search_audit[4:] == (True, True) and watch_audit[4:] == (True, False)
    print("PASS checked HTTP startup: independent reader and metadata-only watcher", flush=True)
    armed = False
    drifted = False
    child = subprocess.Popen(["node","--input-type=module","-e",NODE_CHECKED_HTTP],
                             stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
    try:
        for line in child.stdout:
            req=json.loads(line)
            assert set(req)=={"id","op","kind"} and type(req["id"]) is int
            op,kind=req["op"],req["kind"]
            reply=dict(id=req["id"],ok=True,rows=[])
            try:
                if kind=="control":
                    if op=="arm":
                        assert not armed and not drifted
                        armed=True
                    elif op=="restore":
                        assert drifted
                        admin.execute("REVOKE UPDATE (revision) ON bedubase_private.approved_head FROM bd_reader")
                    else:
                        raise AssertionError("unexpected control")
                else:
                    assert kind in ("search","watch")
                    conn=search if kind=="search" else watcher
                    if op=="audit":
                        keys=("login","role","database","pid","safe","canReadExport")
                        reply["rows"]=[dict(zip(keys,x)) for x in conn.execute(AUDIT).fetchall()]
                    elif op=="head":
                        keys=("revision","digest","checkedAt")
                        reply["rows"]=[dict(zip(keys,x)) for x in conn.execute("SELECT revision::text,digest,checked_at FROM bedubase_private.approved_head WHERE slot=1").fetchall()]
                    elif op=="export" and kind=="search":
                        keys=("revision","digest","approvedExport")
                        reply["rows"]=[dict(zip(keys,x)) for x in conn.execute("SELECT revision::text,digest,approved_export FROM bedubase_private.approved_head WHERE slot=1").fetchall()]
                        if armed:
                            admin.execute("GRANT UPDATE (revision) ON bedubase_private.approved_head TO bd_reader")
                            armed=False
                            drifted=True
                    elif op=="listen" and kind=="watch":
                        watcher.execute("LISTEN bedubase_approval_changed")
                    else:
                        raise AssertionError("unexpected checked bridge operation")
            except psycopg.Error:
                reply["ok"]=False
            child.stdin.write(json.dumps(reply)+"\n")
            child.stdin.flush()
        assert child.wait(timeout=5)==0 and drifted, "actual checked HTTP tests failed"
    finally:
        if child.poll() is None:
            child.kill()
            child.wait(timeout=5)
        admin.execute("REVOKE UPDATE (revision) ON bedubase_private.approved_head FROM bd_reader")
