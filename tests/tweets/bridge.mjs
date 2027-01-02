import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { actor } from "./db.mjs";
export async function testEdge(pool) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(`create or replace function beagu_private.level3_session_member_v1(text) returns uuid language sql as
 $$select identity_visitor_id from public.beagu_level_sessions where token_sha256=$1 and expires_at>now()$$`);
    for (let n = 1; n <= 4; n++) {
      const m = actor(100 + n);
      const hash = createHash("sha256")
        .update(String(n).repeat(64))
        .digest("hex");
      await client.query(
        "insert into public.beagu_level_sessions values($1,$2,null,now()+interval '1 hour')",
        [hash, m],
      );
      await client.query(
        "insert into beagu_private.point_ledger_v1(member_id,points,exp_points,reason_code,source_type) values($1,100,100,'GAME','game')",
        [m],
      );
    }
    await client.query("set local role service_role");
    const proc = spawn(
      process.env.DENO_BIN || "deno",
      [
        "run",
        "--node-modules-dir=none",
        "--cached-only",
        "--no-config",
        "--lock=tests/tweets/deno.lock",
        "--frozen",
        "--allow-env",
        "tests/tweets/edge-postgres.mjs",
      ],
      {
        stdio: ["pipe", "pipe", "inherit"],
        timeout: 45000,
        env: {
          PATH: process.env.PATH,
          HOME: process.env.HOME,
          DENO_DIR: process.env.DENO_DIR,
        },
      },
    );
    const finished = once(proc, "exit");
    try {
      for await (const line of createInterface({ input: proc.stdout })) {
        const { path, data: p } = JSON.parse(line);
        const rpc = path === "/rest/v1/rpc/beagu_tweet_v1";
        assert(rpc || path === "/rest/v1/rpc/beagu_tweet_review_v1");
        await client.query("savepoint request");
        let result;
        try {
          result = rpc
            ? (
                await client.query("select public.beagu_tweet_v1($1,$2) as r", [
                  p.p_digest,
                  p.p,
                ])
              ).rows[0].r
            : (
                await client.query(
                  "select public.beagu_tweet_review_v1($1,$2,$3,$4,$5) as r",
                  [p.i, p.rev, p.decision, p.category, p.penalty],
                )
              ).rows[0].r;
        } catch (e) {
          await client.query("rollback to request");
          result = { message: e.message };
        }
        await client.query("release savepoint request");
        proc.stdin.write(JSON.stringify(result) + "\n");
      }
      assert.equal((await finished)[0], 0);
      console.log(
        "PASS Deno Edge + PostgreSQL service role, private notices, simulated Flash review and appeal",
      );
    } finally {
      proc.stdin.end();
      if (proc.exitCode === null) proc.kill();
    }
  } finally {
    await client.query("rollback");
    client.release();
  }
}
