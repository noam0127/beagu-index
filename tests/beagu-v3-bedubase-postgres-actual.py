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
    admin.execute("CREATE ROLE bd_reader NOLOGIN; CREATE ROLE bd_writer NOLOGIN; CREATE ROLE bd_denied NOLOGIN")
    admin.execute("GRANT USAGE ON SCHEMA bedubase_private TO bd_reader,bd_writer")
    admin.execute("GRANT SELECT ON bedubase_private.approved_head TO bd_reader,bd_writer")
    admin.execute("GRANT UPDATE (revision,digest,approved_export) ON bedubase_private.approved_head TO bd_writer")
    admin.execute("CREATE POLICY test_read ON bedubase_private.approved_head FOR SELECT TO bd_reader,bd_writer USING (slot=1)")
    admin.execute("CREATE POLICY test_write ON bedubase_private.approved_head FOR UPDATE TO bd_writer USING (slot=1) WITH CHECK (slot=1)")
    admin.execute("INSERT INTO bedubase_private.approved_head VALUES (1,1,%s,%s::jsonb)", ("a"*64, projection(1)))
    listener.execute("LISTEN bedubase_approval_changed")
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
    with connect() as writer:
        writer.execute("SET ROLE bd_writer")
        check(writer.execute(CAS,params(2,"d"*64,1,"a"*64)).fetchall()==[], "stale writer denied")
        check(writer.execute(CAS,params(4,"d"*64,2,winner[1])).fetchall()==[], "skipped revision denied")
        with writer.transaction():
            check(len(writer.execute(CAS,params(3,"d"*64,2,winner[1])).fetchall())==1, "transactional update before rollback")
            check(admin.execute("SELECT revision FROM bedubase_private.approved_head").fetchone()==(2,), "uncommitted update invisible")
            # Explicit rollback using transaction context.
            raise psycopg.Rollback()
        check(admin.execute("SELECT revision,digest FROM bedubase_private.approved_head").fetchone()==winner, "rollback preserves committed head")
        check(not list(listener.notifies(timeout=0.5, stop_after=1)), "rollback sends no notification")
        check(denied(writer, "UPDATE bedubase_private.approved_head SET approved_export='{}'::jsonb", psycopg.errors.CheckViolation), "invalid projection rejected")
        check(denied(writer, "DELETE FROM bedubase_private.approved_head", psycopg.errors.InsufficientPrivilege), "publisher cannot delete head")
        check(denied(writer, "INSERT INTO bedubase_private.approved_head VALUES (1,1,'x','{}')", psycopg.errors.InsufficientPrivilege), "publisher cannot bootstrap head")
    check(not list(listener.notifies(timeout=0.5, stop_after=1)), "rejected writes send no notification")
print(f"PASS {checks} disposable PostgreSQL checks", flush=True)
