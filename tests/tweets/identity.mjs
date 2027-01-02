import { setup, actor } from "./db.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = await setup();
const migration = (f) =>
  readFileSync("supabase/migrations/" + f + ".sql", "utf8");
const extract = (s, name) => {
  const start = s.indexOf("create or replace function " + name + "(");
  assert(start >= 0, name);
  return s.slice(start, s.indexOf("$$;", start) + 3);
};
const levels = migration("20261227110000_level3_exp_400_school_subjective_v1");
const school = readFileSync("supabase/school-likes-v1.sql", "utf8");
const token = (i) => String(i).padStart(64, "0");
const call = async (i, action, data = {}) =>
  (
    await db.query("select public.beagu_tweet_v1($1,$2) r", [
      token(i),
      JSON.stringify({
        action,
        nonce: crypto.randomUUID(),
        chips: [],
        featured: true,
        length: 2,
        body: "본문",
        ...data,
      }),
    ])
  ).rows[0].r;
await db.exec(`
create schema auth;
create table auth.sessions(id uuid,user_id uuid,aal text,not_after timestamptz);
create table public.beagu_admin_accounts(user_id uuid,enabled boolean,role text);
create table public.beagu_admin_audit_events(actor_user_id uuid,event_type text,outcome text,details jsonb);
${migration("20261120_admin_mfa_session_collector_guard").split("-- Reuse")[0]}
alter table public.beagu_level_sessions add member_id uuid,add access_level int,add identity_campaign text;
create table beagu_private.member_legacy_identities_v2(member_id uuid,visitor_id uuid,campaign text);
create table beagu_private.member_login_sessions_v2(member_id uuid,token_hash text,account_level int,expires_at timestamptz);
create table beagu_private.member_short_codes_v2(member_id uuid,disabled boolean);
create table beagu_private.survey_sessions_v1(session_id uuid,member_id uuid,highest_stage_completed int);
create table beagu_private.survey_stage_completions_v1(session_id uuid,stage int);
create function public.beagu_has_earned_challenge_visitor(uuid) returns boolean language sql as 'select true';
create function beagu_private.point_policy_int_v1(text) returns int language sql as 'select null::int';
drop function public.beagu_school_like_state_v1(text[],text);
drop function public.beagu_school_like_actor_v1(text);
drop function beagu_private.point_level_for_member_v1(uuid);
drop function beagu_private.level3_session_member_v1(text);
${extract(levels, "beagu_private.level3_session_member_v1")}
${extract(migration("20261227103000_lv1_stage1_gate_and_game_1000_v1"), "beagu_private.point_stage_gate_ok_v1")}
${extract(levels, "beagu_private.point_level_from_total_v1")}
${extract(levels, "beagu_private.point_level_for_member_v1")}
${extract(school, "public.beagu_school_like_actor_v1")}
${extract(school, "public.beagu_school_like_state_v1")}
${extract(school, "public.beagu_school_like_add_v1")}
insert into public.beagu_admin_accounts values('${actor(90)}',true,'viewer');
insert into auth.sessions values('${actor(91)}','${actor(90)}','aal1',null);
insert into beagu_private.member_login_sessions_v2 values('${actor(1)}','${token(5)}',1,now()+interval '1 day');
insert into beagu_private.member_legacy_identities_v2 values('${actor(1)}','${actor(101)}','2026');
insert into public.beagu_level_sessions values
 ('${token(6)}','${actor(101)}',null,now()+interval '1 day',null,1,'2026'),
 ('${token(7)}',null,'${actor(107)}',now()+interval '1 day',null,1,null),
 ('${token(8)}',null,'${actor(1)}',now()-interval '1 day','${actor(1)}',1,null);
update tweet_private.switches set school=true;`);
for (let i = 1; i <= 4; i++) {
  await db.query(
    "insert into public.beagu_level_sessions values($1,null,$2,now()+interval '1 day',$2,1,null)",
    [token(i), actor(i)],
  );
  await db.query(
    "insert into beagu_private.point_ledger_v1(member_id,points,exp_points,reason_code,source_type) values ($1,100,100,'GAME','game')",
    [actor(i)],
  );
  assert.equal((await call(i, "status")).level, 0);
  await db.query(
    "insert into beagu_private.survey_sessions_v1 values(gen_random_uuid(),$1,1)",
    [actor(i)],
  );
}
const { id } = await call(1, "create");
for (const i of [5, 6]) assert.equal((await call(i, "mine")).rows[0].id, id);
for (const i of [7, 8]) await assert.rejects(call(i, "mine"), /LOGIN/);
await db.exec(
  "insert into beagu_private.member_short_codes_v2 values('" +
    actor(1) +
    "',true)",
);
await assert.rejects(call(5, "mine"), /LOGIN/);
await db.exec("update beagu_private.member_short_codes_v2 set disabled=false");
for (const i of [7, 6, 6])
  await db.query("select public.beagu_school_like_add_v1('S000001',$1)", [
    token(i),
  ]);
assert.equal((await call(1, "status")).used, 1);
assert.equal(
  (await db.query("select count(*)::int n from public.beagu_school_likes_v1"))
    .rows[0].n,
  2,
);
assert.equal(
  (await db.query("select count(*)::int n from tweet_private.hearts")).rows[0]
    .n,
  1,
);
await assert.rejects(call(2, "prepare", { intent: "edit", id }), /DENIED/);
for (let i = 0; i < 10; i++) await call(2, "prepare", { intent: "create" });
await assert.rejects(call(2, "prepare", { intent: "create" }), /SLOW/);
const { day } = await call(1, "status");
await call(2, "heart", { id, on: true, day });
const { through } = await call(1, "alerts");
await call(3, "heart", { id, on: true, day });
await call(1, "read", { id, through });
await call(2, "heart", { id, on: false, day });
assert.equal((await call(1, "status")).unread, 1);
for (const i of [2, 3, 4]) await call(i, "report", { id, on: true });
const staff = async (op = "queue") =>
  (
    await db.query(
      "select public.beagu_tweet_staff_v1($1,$2,$3,$4,1,'abuse',10) r",
      [actor(90), actor(91), op, op === "queue" ? null : id],
    )
  ).rows[0].r;
await assert.rejects(staff(), /FORBIDDEN/);
await db.exec("update auth.sessions set aal='aal2'");
await assert.rejects(staff(), /FORBIDDEN/);
await db.exec("update public.beagu_admin_accounts set role='admin'");
const result = await staff();
assert.equal(result.rows.length, 1);
assert(!JSON.stringify(result).includes(actor(1)));
await staff("block");
assert.equal((await call(1, "status")).level, 0);
await call(1, "appeal", { id, version: 1 });
assert.equal((await staff()).rows[0].appeal, true);
await staff("restore");
assert.equal((await call(1, "status")).level, 1);
assert.equal((await staff()).rows.length, 0);
await db.exec("update auth.sessions set not_after=now()-interval '1 hour'");
await assert.rejects(staff(), /FORBIDDEN/);
await db.exec("set role authenticated");
await assert.rejects(staff(), /permission denied/);
await assert.rejects(call(1, "mine"), /permission denied/);
await db.close();
console.log(
  "PASS identity/session, legacy hearts, personal alert cancellation, rate limit, MFA, level rollback",
);
