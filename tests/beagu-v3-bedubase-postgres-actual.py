"""DEV-0713: disposable PostgreSQL only; no project connection or real data."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier
import json
import psycopg

# Fixed loopback, dedicated synthetic CI database; never accept a DSN from env.
DSN = "host=127.0.0.1 port=55432 dbname=bedubase_test user=postgres password=synthetic-ci-only connect_timeout=5"
SCHEMA = Path("docs/bedubase-approved-head-candidate.sql").read_text()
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

def connect():
    return psycopg.connect(DSN, autocommit=True, options="-c statement_timeout=8000 -c lock_timeout=5000")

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

with connect() as admin, connect() as listener:
    check(admin.execute("SELECT current_database(), inet_server_port()").fetchone() == ("bedubase_test", 5432), "dedicated disposable service")
    check(admin.execute("SELECT to_regnamespace('bedubase_private')").fetchone() == (None,), "fresh schema")
    admin.execute(SCHEMA)
    # Test-only privileges, never part of the review SQL or an applied migration.
    admin.execute("CREATE ROLE bd_reader NOLOGIN; CREATE ROLE bd_writer NOLOGIN; CREATE ROLE bd_denied NOLOGIN; CREATE ROLE bd_watch NOLOGIN NOSUPERUSER NOBYPASSRLS")
    admin.execute("GRANT USAGE ON SCHEMA bedubase_private TO bd_reader,bd_writer,bd_watch")
    admin.execute("GRANT SELECT ON bedubase_private.approved_head TO bd_reader,bd_writer")
    admin.execute("GRANT SELECT (slot,revision,digest,checked_at) ON bedubase_private.approved_head TO bd_watch")
    admin.execute("GRANT UPDATE (revision,digest,approved_export) ON bedubase_private.approved_head TO bd_writer")
    admin.execute("CREATE POLICY test_read ON bedubase_private.approved_head FOR SELECT TO bd_reader,bd_writer,bd_watch USING (slot=1)")
    admin.execute("CREATE POLICY test_write ON bedubase_private.approved_head FOR UPDATE TO bd_writer USING (slot=1) WITH CHECK (slot=1)")
    admin.execute("INSERT INTO bedubase_private.approved_head (slot,revision,digest,approved_export) VALUES (1,1,%s,%s::jsonb)", ("a"*64, projection(1)))
    listener.execute("SET ROLE bd_watch")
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
    with connect() as reader:
        reader.execute("SET ROLE bd_reader")
        check(reader.execute("SELECT revision FROM bedubase_private.approved_head").fetchone() == (1,), "reader can read")
        check(denied(reader, "UPDATE bedubase_private.approved_head SET revision=2", psycopg.errors.InsufficientPrivilege), "reader cannot update")
    with connect() as outsider:
        outsider.execute("SET ROLE bd_denied")
        check(denied(outsider, "SELECT * FROM bedubase_private.approved_head", psycopg.errors.InsufficientPrivilege), "unprivileged role denied")
    # Both workers use the identical expected head, separate DB connections.
    barrier = Barrier(2, timeout=5)
    def publish(digest):
        with connect() as writer:
            writer.execute("SET ROLE bd_writer")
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
    with connect() as writer:
        writer.execute("SET ROLE bd_writer")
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

with connect() as bridge_reader, connect() as bridge_writer:
    bridge_reader.execute("SET ROLE bd_watch")
    bridge_writer.execute("SET ROLE bd_writer")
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
