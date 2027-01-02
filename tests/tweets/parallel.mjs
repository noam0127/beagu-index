import { testEdge } from "./bridge.mjs";
import { Pool } from "pg";
import { setup, actor, rpc } from "./db.mjs";
import assert from "node:assert/strict";
// Run only on a fresh throwaway cluster over its private Unix socket.
const host = process.env.TWEET_TEST_SOCKET;
assert(host?.startsWith("/tmp/"));
const pool = new Pool({ host, database: "postgres", max: 12 });
try {
  await setup({ exec: (s) => pool.query(s) });
  const call = rpc(pool);
  const { id } = await call(1, "create", { body: "A" });
  await Promise.all(
    Array.from({ length: 6 }, (_, n) =>
      call(2, "create", { id, body: "B" + n }),
    ),
  );
  assert.equal(
    new Set((await call(null, "discussion", { id })).rows.map((x) => x.alias))
      .size,
    1,
  );
  // Hold a heart transaction open until another connection is waiting for
  // the same root. The writer must not hold the member lock at this point.
  const holder = await pool.connect(),
    writer = await pool.connect();
  try {
    const { day } = await call(4, "status");
    await holder.query("begin");
    await holder.query("set local lock_timeout='2s'");
    await holder.query(
      "select 1 from tweet_private.content where id=$1 for update",
      [id],
    );
    const pending = rpc(writer)(4, "create", { id, body: "동시 댓글" });
    try {
      let blocked = false;
      for (let n = 0; n < 100; n++) {
        if (
          (
            await holder.query(
              "select cardinality(pg_blocking_pids($1))>0 as blocked",
              [writer.processID],
            )
          ).rows[0].blocked
        ) {
          blocked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      assert(blocked);
      assert.equal(
        (await rpc(holder)(4, "heart", { id, day, on: true })).delta,
        1,
      );
      await holder.query("commit");
    } finally {
      if (holder.getTransactionStatus?.() !== "I")
        await holder.query("rollback");
      await pending;
    }
    assert.equal(
      (await call(4, "ledger")).rows.reduce((n, r) => n + r.balls, 0),
      11,
    );
    console.log("PASS same account heart and reply lock ordering");
  } finally {
    holder.release();
    writer.release();
  }
  const m = actor(3),
    { day } = await call(3, "status");
  await pool.query(`update tweet_private.switches set school=true;
 insert into public.beagu_level_sessions values('${m}','${m}',null,now()+interval '1 hour');
 select public.beagu_school_like_set_v1('S'||lpad(n::text,6,'0'),'${m}',true,'${day}') from generate_series(1,49)n`);
  const results = await Promise.allSettled([
    call(3, "heart", { id, day, on: true }),
    ...Array.from({ length: 10 }, (_, n) =>
      pool
        .query(
          "select public.beagu_school_like_set_v1($2,$1,true,$3) as result",
          [m, "S0000" + (50 + n), day],
        )
        .then(({ rows }) => {
          if (rows[0].result.error) throw Error(rows[0].result.error);
        }),
    ),
  ]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert(
    results.every(
      (x) => x.status === "fulfilled" || x.reason.message === "LIMIT50",
    ),
  );
  assert.equal((await call(3, "ledger")).rows[0].balls, 50);
  assert.equal(
    (await pool.query("select count(*)::int n from beagu_school_likes_v1"))
      .rows[0].n +
      (
        await pool.query(
          "select count(*)::int n from tweet_private.hearts where target like 'c%' and member=$1",
          [m],
        )
      ).rows[0].n,
    50,
  );
  console.log("PASS PostgreSQL concurrent alias and 11 writers at 49/50");
  await testEdge(pool);
} finally {
  await pool.end();
}
