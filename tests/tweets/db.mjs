import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
export async function setup(client) {
  const db = client || new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema beagu_private;
 create table public.beagu_level_sessions(token_sha256 text, identity_visitor_id uuid,like_actor_id uuid,expires_at timestamptz);
 create table public.schools(school_id text primary key,status text default '운영');
 insert into public.schools(school_id) select 'S'||lpad(n::text,6,'0') from generate_series(1,100)n;
 create function public.beagu_school_like_state_v1(text[],text) returns jsonb language sql as 'select jsonb_build_object()';
 create table public.beagu_school_likes_v1(visitor_id uuid,school_id text,like_day date default (now() at time zone 'Asia/Seoul')::date,primary key(visitor_id,school_id,like_day));
 create function beagu_private.level3_session_member_v1(text) returns uuid language sql as 'select nullif($1,'''')::uuid';
 create function public.beagu_school_like_actor_v1(text) returns uuid language sql as 'select $1::uuid';
 create function beagu_private.point_level_for_member_v1(uuid) returns int language sql as 'select case when right($1::text,1)=''0'' then 0 else 1 end';
 create table beagu_private.point_accounts_v1(member_id uuid primary key);
 create table beagu_private.point_ledger_v1(id uuid default gen_random_uuid(),member_id uuid,points int,exp_points int default 0,reason_code text check(reason_code in ('GAME','STORE_SPEND')),source_type text check(source_type in ('game','store')),source_id text unique,note text,created_by text,created_at timestamptz default now());
 create function beagu_private.point_total_v1(uuid) returns int language sql as 'select coalesce(sum(points),0)::int from beagu_private.point_ledger_v1 where member_id=$1';
 create function beagu_private.point_earned_v1(uuid) returns integer language sql as 'select 100';
 create function beagu_private.point_exp_v1(p_member uuid) returns int language sql as 'select 100';`);
  const source = readFileSync(
    "supabase/migrations/20261227104000_exp_split_stay_ball_legacy_recover_v1.sql",
    "utf8",
  );
  await db.exec(
    source.slice(
      source.indexOf(
        "create or replace function beagu_private.point_spend_v1(",
      ),
      source.indexOf("-- (3c)"),
    ),
  );
  await db.exec(
    readFileSync("supabase/candidates/anonymous-tweets-v1.sql", "utf8"),
  );
  return db;
}
export const actor = (i) =>
  "00000000-0000-4000-8000-" + String(i).padStart(12, "0");
export const rpc =
  (db) =>
  async (i, action, data = {}) =>
    (
      await db.query("select public.beagu_tweet_v1($1,$2) r", [
        i === null ? "" : actor(i),
        JSON.stringify({
          action,
          nonce: crypto.randomUUID(),
          chips: [],
          featured: true,
          length: data.body?.length,
          ...data,
        }),
      ])
    ).rows[0].r;
if (import.meta.main) {
  const db = await setup(),
    call = rpc(db);
  await db.exec("set role anon");
  await assert.rejects(call(null, "list"), /permission denied/);
  await assert.rejects(
    db.query("select * from tweet_private.ownership"),
    /permission denied/,
  );
  await db.exec("reset role");
  await assert.rejects(call(null, "mine"), /LOGIN/);
  await assert.rejects(call(0, "create", { body: "invalid" }), /LEVEL/);
  const nonce = crypto.randomUUID(),
    { id } = await call(1, "create", { body: "본문", nonce });
  assert.equal((await call(1, "create", { body: "본문", nonce })).id, id);
  const b = await call(2, "create", { id, body: "첫 댓글" });
  const c = await call(1, "create", { id: b.id, body: "답글" });
  await call(2, "create", { id: c.id, body: "답글2" });
  assert.deepEqual(
    (await call(1, "mine", { scope: "post" })).rows.map((x) => x.id),
    [id],
  );
  assert.deepEqual(
    (await call(1, "mine", { scope: "comment" })).rows.map((x) => x.id),
    [c.id],
  );
  assert.deepEqual((await call(2, "mine", { scope: "post" })).rows, []);
  await assert.rejects(call(null, "activity"), /LOGIN/);
  assert.deepEqual((await call(1, "activity")).rows, [
    {
      id: c.id,
      root: id,
      number: 1,
      kind: "reply",
      blocked: false,
      likes: 0,
      responses: 1,
    },
    {
      id,
      root: id,
      number: 1,
      kind: "post",
      blocked: false,
      likes: 0,
      responses: 1,
    },
  ]);
  assert.equal((await call(1, "activity", { before: c.id })).rows.length, 1);
  assert.deepEqual((await call(3, "activity")).rows, []);
  const x = await call(null, "discussion", { id });
  assert.equal(x.rows[0].alias, x.rows[2].alias);
  assert.equal(x.rows[2].to, x.rows[1].alias);
  assert.notEqual(x.rows[0].alias, x.rows[1].alias);
  assert(!JSON.stringify(x).includes(actor(1)));
  assert.equal((await call(2, "mine")).rows.length, 2);
  assert.equal((await call(null, "feed")).rows[0].mine, undefined);
  await assert.rejects(call(1, "delete", { id: b.id, version: 1 }), /DENIED/);
  await assert.rejects(
    call(2, "edit", { id, version: 1, body: "x" }),
    /DENIED/,
  );
  await call(1, "edit", { id, version: 1, body: "수정" });
  await assert.rejects(
    call(1, "edit", { id, version: 1, body: "old" }),
    /STALE/,
  );
  assert.equal(
    (await call(1, "ledger")).rows.reduce((n, r) => n + r.balls, 0),
    30,
  );
  const { day } = await call(3, "status");
  await assert.rejects(call(1, "heart", { id, on: true, day }), /DENIED/);
  await db.exec(`update tweet_private.switches set school=true;
 insert into public.beagu_level_sessions values('${actor(3)}','${actor(3)}',null,now()+interval '1 day');
 select public.beagu_school_like_set_v1('S'||lpad(n::text,6,'0'),'${actor(3)}',true,'${day}') from generate_series(1,49) n`);
  const hearts = await Promise.allSettled(
    [id, b.id].map((id) => call(3, "heart", { id, on: true, day })),
  );
  assert.deepEqual(
    hearts.map((x) => x.status),
    ["fulfilled", "rejected"],
  );
  assert.match(hearts[1].reason.message, /LIMIT50/);
  assert.equal((await call(3, "status")).used, 50);
  assert.equal((await call(3, "ledger")).rows[0].balls, 50);
  await call(3, "heart", { id, on: false, day });
  await assert.rejects(call(3, "heart", { id, on: true, day }), /ONCE/);
  await assert.rejects(
    call(3, "heart", { id, on: true, day: "2000-01-01" }),
    /REFRESH_DAY/,
  );
  await call(2, "delete", { id: b.id, version: 1 });
  assert.equal((await call(null, "discussion", { id })).rows[1].to, null);
  assert.equal((await call(null, "discussion", { id })).rows[0].body, "");
  for (let i = 3; i <= 5; i++) await call(i, "report", { id, on: true });
  assert.equal((await call(null, "feed")).rows.length, 0);
  const decide = (action) =>
    db.query("select public.beagu_tweet_review_v1($1,2,$2,'abuse',10)", [
      id,
      action,
    ]);
  await db.exec(
    "update beagu_private.point_ledger_v1 set exp_points=100 where reason_code='TWEET'",
  );
  await decide("block");
  await decide("block");
  assert.equal(
    (await call(1, "ledger")).rows.find((x) => x.reason === "REVIEW").exp,
    -10,
  );
  await call(1, "appeal", { id, version: 2 });
  await decide("restore");
  assert.equal(
    (await call(1, "ledger")).rows.reduce((n, r) => n + r.exp, 0),
    100,
  );
  await call(1, "delete", { id, version: 3 });
  assert.equal((await call(null, "list")).rows.length, 0);
  await assert.rejects(call(4, "pass"), /BALANCE/);
  await db.exec(
    `insert into beagu_private.point_ledger_v1(member_id,points,reason_code,source_type) values('${actor(4)}',300,'GAME','game')`,
  );
  await call(4, "pass", { nonce });
  await call(4, "pass", { nonce });
  await assert.rejects(call(4, "pass"), /ACTIVE/);
  assert.equal(
    (await call(4, "ledger")).rows.find((x) => x.reason === "PASS").balls,
    -100,
  );
  assert.equal(
    (
      await db.query(
        "select sum(points)::int n from beagu_private.point_ledger_v1 where member_id=$1 and reason_code='STORE_SPEND'",
        [actor(4)],
      )
    ).rows[0].n,
    -100,
  );
  const long = "가".repeat(280);
  const post = await call(4, "create", { body: long });
  const comment = await call(4, "create", { id: post.id, body: long });
  await call(4, "create", { id: comment.id, body: long });
  await assert.rejects(call(4, "create", { body: long + "자" }), /LENGTH/);
  assert((await call(4, "status")).until);
  assert(!(await call(2, "status")).until);
  await db.exec(
    "update tweet_private.passes set purchased=purchased-interval '7 days',expires=expires-interval '7 days'",
  );
  await assert.rejects(
    call(4, "edit", { id: post.id, body: long, version: 1 }),
    /EXPIRED/,
  );
  assert.equal((await call(null, "list")).rows[0].body, long);
  assert(!(await call(4, "status")).until);
  // Multi-page hourly summaries are private and stable across newer events.
  await db.exec(`insert into tweet_private.alerts(recipient,item,kind,created)
    select '${actor(4)}',${post.id},'heart',now()-n*interval '1 hour'
    from generate_series(1,61) n`);
  const first = await call(4, "alerts");
  assert.equal(first.rows.length, 60);
  assert(!JSON.stringify(first).includes(actor(4)));
  await call(5, "heart", { id: post.id, day, on: true });
  const remaining = await call(4, "alerts", {
    offset: 60,
    through: first.through,
  });
  assert.equal(remaining.rows.length, 1);
  assert(!first.rows.some((r) => r.bucket === remaining.rows[0].bucket));
  const one = first.rows[0];
  await call(4, "read", {
    id: one.id,
    kind: one.kind,
    bucket: one.bucket,
    through: first.through,
  });
  assert.equal((await call(4, "status")).unread, 61);
  await call(4, "read", { through: first.through });
  assert.equal((await call(4, "status")).unread, 1);
  assert.deepEqual((await call(5, "alerts")).rows, []);
  await db.close();
  console.log(
    "PASS PostgreSQL privacy, aliases, ownership, rewards, school quota, reports, deletion",
  );
}
