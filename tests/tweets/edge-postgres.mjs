// Deno side of a private stdin/stdout RPC transport. No listening port or network.
import assert from "node:assert/strict";
const origin = "https://test.invalid";
for (const [key, value] of Object.entries({
  SUPABASE_URL: "https://db.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "local-only",
  TWEET_ENABLED: "true",
  TWEET_ORIGINS: origin,
  GEMINI_API_KEY: "local-only",
  TWEET_FLASH_MODEL: "gemini-test-flash",
  TWEET_EXP_PENALTY: "10",
  TWEET_AUTO_REVIEW: "true",
}))
  Deno.env.set(key, value);
let pending,
  inference = 0,
  block = false;
globalThis.EdgeRuntime = {
  waitUntil(task) {
    pending = task;
  },
};
const lines = Deno.stdin.readable
  .pipeThrough(new TextDecoderStream())
  .getReader();
let buffer = "";
globalThis.fetch = async (url, options) => {
  const u = new URL(url);
  const data = JSON.parse(options.body);
  if (u.hostname === "generativelanguage.googleapis.com") {
    const text = data.contents[0].parts[0].text;
    assert(!/매탄초|수원|홍길동|local-only/.test(text));
    inference++;
    const result = {
      decision: block ? "block" : "allow",
      private: false,
      feed: true,
      topics: ["전보"],
      reason: block ? "abuse" : "other",
    };
    return Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(result) }] } }],
    });
  }
  assert.equal(u.hostname, "db.invalid");
  console.log(JSON.stringify({ path: u.pathname, data }));
  while (!buffer.includes("\n")) {
    const next = await lines.read();
    if (next.done) throw Error("RPC closed");
    buffer += next.value;
  }
  const i = buffer.indexOf("\n");
  const r = JSON.parse(buffer.slice(0, i));
  buffer = buffer.slice(i + 1);
  return Response.json(r, { status: r.message ? 400 : 200 });
};
const { handle } =
  await import("../../supabase/functions/beagu-tweet-v1/handler.ts");
async function send(n, action, extra = {}, status = 200) {
  const r = await handle(
    new Request(origin, {
      method: "POST",
      headers: { origin, "X-Beagu-Session": n ? String(n).repeat(64) : "" },
      body: JSON.stringify({ action, nonce: crypto.randomUUID(), ...extra }),
    }),
  );
  if (pending) {
    await pending;
    pending = null;
  }
  const v = await r.json();
  assert.equal(r.status, status, action + " " + (v.error || ""));
  assert.equal(r.headers.get("cache-control"), "private,no-store");
  assert(!JSON.stringify(v).includes("00000000-0000-4000-8000-"));
  return v;
}
assert.equal((await send(null, "mine", {}, 400)).error, "LOGIN");
assert.equal(
  (await send(1, "create", { body: "홍길동 선생님" }, 400)).error,
  "PRIVACY",
);
assert.equal(inference, 0);
const nonce = crypto.randomUUID();
const item = { body: "매탄초에서 수원으로 전보", nonce };
const { id } = await send(1, "create", item);
assert.equal((await send(1, "create", item)).id, id);
assert.equal((await send(1, "mine")).rows[0].awarded, 20);
assert.equal(
  (await send(1, "ledger")).rows.find((x) => x.reason === "TWEET").balls,
  20,
);
const post = (await send(null, "detail", { id })).rows[0];
assert(!post.mine && !("awarded" in post));
// School chips are OFF by default (settings.school_chips=false); region stays.
assert.deepEqual(
  post.chips.map((c) => c.type),
  ["topic", "region"],
);
assert.equal(
  (await send(2, "edit", { id, version: 1, body: "가로쓰기" }, 400)).error,
  "DENIED",
);
for (const body of ["첫 댓글", "두 번째 댓글"])
  await send(2, "create", { id, body });
const discussion = await send(null, "discussion", { id });
assert.equal(discussion.rows[0].alias, discussion.rows[1].alias);
const { rows, through } = await send(1, "alerts");
assert.equal(
  rows.reduce((n, x) => n + x.count, 0),
  2,
);
assert(!JSON.stringify(rows).includes("댓글"));
const { day } = await send(3, "status");
await send(3, "heart", { id, day, on: true });
for (const { id, kind, bucket } of rows)
  await send(1, "read", { id, kind, bucket, through });
assert.equal((await send(1, "status")).unread, 1);
block = true;
for (const n of [2, 3, 4]) await send(n, "report", { id, on: true });
const hidden = (await send(null, "detail", { id })).rows[0];
assert.equal(hidden.state, "blocked");
assert.equal(hidden.body, "");
assert.equal(hidden.reason, null);
assert.equal(
  (await send(1, "ledger")).rows.find((x) => x.reason === "REVIEW").exp,
  -10,
);
assert.deepEqual(
  (await send(1, "alerts")).rows.map((r) => r.kind),
  ["block"],
);
await send(1, "appeal", { id, version: 1 });
assert.equal((await send(1, "mine")).rows[0].appeal, "sent");
await lines.cancel();
