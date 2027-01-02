import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { setup, actor, rpc } from "./db.mjs";

const db = await setup();
const call = rpc(db);
const q = async (sql, params) => (await db.query(sql, params)).rows;

// ── Configurable safety settings: safe defaults ──────────────────────────────
{
  const settings = Object.fromEntries(
    (await q("select key,value from tweet_private.settings")).map((r) => [
      r.key,
      r.value,
    ]),
  );
  assert.deepEqual(settings.reward_daily, { post: 3, comment: 5 });
  assert.equal(settings.report_hide_members, 3);
  assert.equal(settings.school_chips, false);
  assert.equal(
    (await q("select school from tweet_private.switches"))[0].school,
    false,
  );
  assert.equal((await call(1, "prepare", { intent: "create" })).school_chips, false);
}

// ── Daily reward caps: posts 3/day, comments 5/day; over cap still saves ──────
{
  const posts = [];
  for (let i = 1; i <= 4; i++) {
    const r = await call(1, "create", { body: "오늘 본글 " + i });
    posts.push(r);
  }
  assert.deepEqual(
    posts.map((p) => p.awarded),
    [20, 20, 20, 0],
  );
  const st = await call(1, "status");
  assert.deepEqual(st.rewards, {
    post: 3,
    comment: 0,
    post_limit: 3,
    comment_limit: 5,
  });
  const ledger = await call(1, "ledger");
  assert.equal(
    ledger.rows.reduce((n, r) => n + r.balls, 0),
    60,
  );
  // The over-cap post is still listed.
  assert.equal((await call(null, "list")).rows.length, 4);
  // Comments: 5 rewarded, 6th saved without reward.
  const comments = [];
  for (let i = 1; i <= 6; i++) {
    comments.push(
      await call(1, "create", { id: posts[0].id, body: "오늘 댓글 " + i }),
    );
  }
  assert.deepEqual(
    comments.map((c) => c.awarded),
    [10, 10, 10, 10, 10, 0],
  );
  assert.equal((await call(1, "status")).rewards.comment, 5);
  assert.equal(
    (await call(null, "discussion", { id: posts[0].id })).rows.length,
    6,
  );
  // Rewards are per-day: an edited-time backdate is not needed — the counters are day-scoped.
  await db.exec(
    "update tweet_private.content set created=created-interval '1 day' where id in (" +
      posts.map((p) => p.id).join(",") +
      ")",
  );
  assert.equal((await call(1, "status")).rewards.post, 0);
}

// ── Consecutive identical sentence blocked in the same context ────────────────
{
  const a = await call(2, "create", { body: "같은 문장" });
  await assert.rejects(call(2, "create", { body: "같은 문장" }), /DUPLICATE/);
  const b = await call(2, "create", { body: "다른 문장" });
  // Not consecutive any more -> allowed again.
  const c = await call(2, "create", { body: "같은 문장" });
  assert.notEqual(a.id, c.id);
  // Same text under a different parent is not a consecutive duplicate.
  const d = await call(3, "create", { id: a.id, body: "댓글 문장" });
  await assert.rejects(
    call(3, "create", { id: a.id, body: "댓글 문장" }),
    /DUPLICATE/,
  );
  const e = await call(3, "create", { id: b.id, body: "댓글 문장" });
  assert.notEqual(d.id, e.id);
}

// ── Report hide: 3 distinct members hide into the review queue ───────────────
{
  const p = await call(3, "create", { body: "신고 대상 글" });
  assert(
    (await call(null, "list")).rows.some((x) => x.id === p.id),
    "visible before reports",
  );
  await call(1, "report", { id: p.id, on: true });
  await call(2, "report", { id: p.id, on: true });
  assert(
    (await call(null, "list")).rows.some((x) => x.id === p.id),
    "still visible after 2 reporters",
  );
  await call(4, "report", { id: p.id, on: true });
  assert(
    !(await call(null, "list")).rows.some((x) => x.id === p.id),
    "hidden after 3 distinct reporters",
  );
  const detailOther = await call(null, "detail", { id: p.id });
  assert.equal(detailOther.rows[0].state, "hidden");
  assert.equal(detailOther.rows[0].body, "");
  const mine = await call(3, "mine", { scope: "post" });
  const own = mine.rows.find((x) => x.id === p.id);
  assert.equal(own.state, "hidden");
  assert.equal(own.body, "신고 대상 글");
  const review = await q(
    "select reason,member,resolved from tweet_private.review where item=$1",
    [p.id],
  );
  assert.equal(review.length, 1);
  assert.equal(review[0].reason, "pending");
  assert.equal(review[0].member, actor(3));
  // Allow restores it and clears reports.
  await db.query(
    "select public.beagu_tweet_review_v1($1,$2,$3,$4,$5)",
    [p.id, 1, "allow", "other", 0],
  );
  assert((await call(null, "list")).rows.some((x) => x.id === p.id));
  assert.equal(
    (await q("select count(*)::int n from tweet_private.reactions where item=$1 and kind='report'", [p.id]))[0].n,
    0,
  );
  // Hide again and block with default penalty 0: no EXP deducted, blocked.
  for (const i of [1, 2, 4]) await call(i, "report", { id: p.id, on: true });
  const before = (await call(3, "ledger")).rows.reduce((n, r) => n + r.exp, 0);
  const pv = (await q("select version from tweet_private.content where id=$1", [p.id]))[0].version;
  await db.query(
    "select public.beagu_tweet_review_v1($1,$2,$3,$4,$5)",
    [p.id, pv, "block", "abuse", 0],
  );
  assert.equal(
    (await q("select state from tweet_private.content where id=$1", [p.id]))[0].state,
    "blocked",
  );
  const after = (await call(3, "ledger")).rows.reduce((n, r) => n + r.exp, 0);
  assert.equal(after, before);
}

// ── Official seed: 4 draft posts, no fake teacher accounts ───────────────────
{
  const seed = readFileSync(
    "supabase/candidates/anonymous-tweets-v1-seed-official.sql",
    "utf8",
  );
  for (const banned of ["명주초", "유천초", "선생님 계정", "insert into tweet_private.ownership"])
    assert(!seed.includes(banned), "seed must not contain " + banned);
  assert(!/insert into tweet_private\.aliases/i.test(seed));
  await db.exec(seed);
  await db.exec(seed); // guarded: second run inserts nothing
  const official = await q(
    "select id,post_kind,body,chips,state,featured from tweet_private.content where post_kind<>'user' order by id",
  );
  assert.equal(official.length, 4);
  assert.equal(official.filter((r) => r.post_kind === "official_topic").length, 2);
  assert.equal(official.filter((r) => r.post_kind === "archive_curation").length, 2);
  assert(official.every((r) => r.state === "live" && r.featured));
  assert.equal(
    (await q("select count(*)::int n from tweet_private.ownership o join tweet_private.content c on c.id=o.item where c.post_kind<>'user'"))[0].n,
    0,
  );
  for (const r of official) {
    assert(!r.body.includes("명주초") && !r.body.includes("유천초"));
    assert(r.chips.length >= 1 && r.chips.every((c) => c.type === "topic"));
  }
  const list = await call(null, "list");
  const kinds = Object.fromEntries(list.rows.map((x) => [x.id, x.kind]));
  for (const r of official) assert.equal(kinds[r.id], r.post_kind);
  assert(
    list.rows
      .filter((x) => x.official)
      .every((x) => x.kind !== "user" && x.mine === false),
  );
  const feed = await call(null, "feed");
  assert.equal(feed.rows.filter((x) => x.kind !== "user").length, 4);
  // Official posts can receive hearts without an owner/alert failure.
  const { day } = await call(5, "status");
  const target = official[0].id;
  assert.equal((await call(5, "heart", { id: target, on: true, day })).delta, 1);
  // Reports on an official post hide it and queue with no member (no penalty target).
  for (const i of [1, 2, 4]) await call(i, "report", { id: target, on: true });
  const row = await q("select state from tweet_private.content where id=$1", [target]);
  assert.equal(row[0].state, "hidden");
  const review = await q("select member from tweet_private.review where item=$1", [target]);
  assert.equal(review[0].member, null);
  await db.query(
    "select public.beagu_tweet_review_v1($1,$2,$3,$4,$5)",
    [target, 1, "allow", "other", 0],
  );
  assert.equal(
    (await q("select state from tweet_private.content where id=$1", [target]))[0].state,
    "live",
  );
  // Official posts cannot be edited or deleted by a signed-in member.
  await assert.rejects(
    call(5, "edit", { id: target, version: 2, body: "가짜 수정" }),
    /DENIED/,
  );
  await assert.rejects(call(5, "delete", { id: target, version: 2 }), /DENIED/);
}

// ── Static: no forbidden school names or fake teacher seeds in tweet files ───
{
  const files = [
    "js/tweets.js",
    "js/tweet-review.js",
    "tweet.html",
    "supabase/candidates/anonymous-tweets-v1.sql",
    "supabase/candidates/anonymous-tweets-v1-seed-official.sql",
    "supabase/functions/beagu-tweet-v1/handler.ts",
    "supabase/functions/beagu-tweet-v1/policy.mjs",
  ];
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    assert(!s.includes("명주초"), f + " must not mention 명주초");
    assert(!s.includes("유천초"), f + " must not mention 유천초");
  }
  const html = readdirSync(".").filter((f) => f.endsWith(".html"));
  assert(html.includes("tweet.html"));
}

await db.close();
console.log(
  "PASS safety limits (daily reward caps, duplicate block), report auto-hide, official seed and badges",
);
