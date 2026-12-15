'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{Pool}=require('pg');
const {initialize,migration,hash,shared,shared2,adapter,snapshot,owners}=require('./helpers/member-stage2-db.cjs');
(async()=>{
 const connectionString=process.env.BEAGU_MEMBER_LOGIN_DATABASE_URL,u=new URL(connectionString);
 assert.ok(['127.0.0.1','localhost'].includes(u.hostname)&&u.pathname==='/beagu_member_login_fixture','disposable localhost login fixture only');
 const db=new Pool({connectionString,max:32});
 try{
  await initialize(db);
  const member=async(action,cap=null,session=null,receipt=null)=>(await db.query('select public.beagu_member_v1($1,$2,$3,null,null,$4) data',[action,cap,session,receipt])).rows[0].data;
  const old=await member('create',hash('old-card-capability'),null,hash('old-card-receipt'));
  const legacy=await snapshot(db),oldMembers=(await db.query('select to_jsonb(m) data from beagu_private.members_v1 m')).rows;
  const sql=fs.readFileSync(migration,'utf8');await db.query(sql);
  const identities=(await db.query('select * from beagu_private.member_legacy_identities_v2 order by member_id')).rows;
  await db.query(sql);
  assert.deepEqual((await db.query('select * from beagu_private.member_legacy_identities_v2 order by member_id')).rows,identities);
  assert.deepEqual(await snapshot(db),legacy,'migration/rerun never modify legacy codes or accumulated records');
  assert.deepEqual((await db.query('select to_jsonb(m) data from beagu_private.members_v1 m')).rows,oldMembers,'original long code and fixed identifier survive');
  const compatible=await member('status',hash('old-card-capability'));
  assert.equal(compatible.code,old.code,'existing stage-1 pages retain their original code response during rollout');
  const current={...compatible,code:compatible.shortCode};assert.match(current.code,/^[A-HJ-NP-Z2-9]{10}$/);assert.equal(current.memberId,old.memberId);
  assert.equal((await member('status',null,hash('old-card-capability'))).code,current.code,'initial card capability also restores through the shared session header');
  assert.equal((await member('create',null,hash('old-card-capability'))).memberId,old.memberId,'initial session never creates a duplicate after reload');
  const {createParticipationAuth}=await import('../supabase/functions/_shared/participation-auth-v2.mjs');
  const auth=createParticipationAuth({admin:adapter(db)});
  const login=async code=>{const r=await auth({action:'login',code});assert.equal(r.status,200,JSON.stringify(r.body));return r.body;};
  const verify=async token=>(await auth({action:'verify'},token)).body;
  const a=await login(old.code),b=await login(current.code.toLowerCase());
  assert.equal(a.memberId,old.memberId);assert.equal(b.memberId,a.memberId);assert.equal(a.level,0);assert.equal(b.authKind,'personal');assert.notEqual(a.token,b.token);
  assert.equal((await verify(b.token)).memberId,a.memberId);
  assert.equal((await db.query('select count(*)::int n from public.beagu_level_sessions where token_sha256=$1',[hash(a.token)])).rows[0].n,0,'Lv0 never enters protected session table');
  assert.equal((await member('status',null,hash(b.token))).code,current.code,'another device restores the same private card');
  const cap=await verify('old-card-capability');assert.equal(cap.error,'AUTH_REQUIRED','malformed raw capability is rejected');
  assert.equal((await auth({action:'login',code:current.code,visitor:owners[0]})).status,400,'UUID cannot select an account');
  assert.equal((await auth({action:'login',code:'INVALID99X'})).status,401);
  assert.equal((await auth({action:'login',code:shared.toLowerCase()})).status,401,'shared passwords retain case sensitivity');
  const one=await login(legacy.codes[0].identity_code),two=await login(legacy.codes[1].identity_code),common=await login(shared),common2=await login(shared2);
  assert.equal(one.level,1);assert.equal(two.level,2);assert.equal(one.authKind,'personal');assert.equal(two.provisional,false);
  assert.equal(common.level,1);assert.equal(common.authKind,'shared');assert.equal(common.memberId,null);assert.equal(common2.level,2);assert.equal(common2.provisional,true);
  assert.notEqual(one.memberId,owners[0],'member UUID is separate from legacy visitor UUID');
  const restored=await login(legacy.codes[1].identity_code);assert.equal(restored.memberId,two.memberId);
  const owned=(await db.query('select public.beagu_member_legacy_v1($1,null,null) data',[hash(restored.token)])).rows[0].data;
  assert.equal(owned.identityCode,legacy.codes[1].identity_code);assert.equal(owned.level,2);
  for(const token of [two.token,restored.token]){
   const records=(await db.query('select to_jsonb(h) data from public.beagu_level_sessions s join public.fixture_history h on h.owner=s.identity_visitor_id where s.token_sha256=$1',[hash(token)])).rows;
   assert.deepEqual(records.map(x=>x.data),legacy.history.filter(x=>x.owner===owners[1]),'each device resolves the same saved points, medals, games and activities');
  }
  assert.equal((await db.query('select public.beagu_member_legacy_v1($1,$2,null) data',[hash(common.token),owners[1]])).rows[0].data.available,false);
  assert.equal((await member('create',hash('unused-capability'),hash(one.token),hash('unused-receipt'))).existing,true);
  assert.equal((await member('status',hash('somebody-else'))).available,false);
  await auth({action:'logout'},a.token);assert.equal((await verify(a.token)).error,'AUTH_REQUIRED');assert.equal((await verify(b.token)).memberId,b.memberId,'logging out one device preserves other sessions');
  assert.equal((await login(current.code)).memberId,b.memberId,'logout does not destroy the code');
  await member('logout',hash('old-card-capability'));assert.equal((await login(old.code)).memberId,b.memberId,'revoked card capability does not revoke the original participation code');
  const copies=await Promise.all(Array.from({length:20},()=>login(legacy.codes[0].identity_code)));
  assert.ok(copies.every(r=>r.memberId===one.memberId));assert.equal(new Set(copies.map(r=>r.token)).size,20);
  assert.equal((await db.query('select count(*)::int n from beagu_private.members_v1')).rows[0].n,1,'new device never creates a member');
  assert.deepEqual((await snapshot(db)).history,legacy.history,'points, medals, games and activities unchanged');
  assert.deepEqual((await snapshot(db)).codes,legacy.codes,'all original personal code formats preserved');
  await db.query('update beagu_private.member_short_codes_v2 set account_level=3 where member_id=$1',[old.memberId]);
  assert.equal((await auth({action:'login',code:current.code})).status,401,'production configuration cannot activate Lv3');
  assert.equal((await verify(b.token)).error,'AUTH_REQUIRED','old lower-level session cannot inherit a later level');
  const lv3=createParticipationAuth({admin:adapter(db),allowLevel3:true});
  const isolated=await lv3({action:'login',code:current.code});assert.equal(isolated.status,200);assert.equal(isolated.body.accountLevel,3);assert.equal(isolated.body.level,0,'isolated Lv3 proof does not enable production protected services');
  assert.equal((await lv3({action:'verify'},isolated.body.token)).body.memberId,old.memberId);
  await db.query('update beagu_private.member_short_codes_v2 set account_level=0 where member_id=$1',[old.memberId]);
  await db.query("update beagu_private.challenge_referral_profiles set disabled=true where visitor_id=$1",[owners[1]]);
  assert.equal((await verify(two.token)).error,'AUTH_REQUIRED');
  const deadline=(await db.query("select timestamptz '2027-03-01 00:00:00 Asia/Seoul'=timestamptz '2027-02-28 15:00:00+00' ok")).rows[0].ok;assert.equal(deadline,true);
  await db.query("insert into public.beagu_level_sessions(token_sha256,access_level,like_actor_id,expires_at) values($1,1,'99999999-9999-4999-8999-999999999999','2027-03-15T00:00:00Z')",[hash('shared-boundary')]);
  const boundary=(await db.query("select expires_at>'2027-02-28T14:59:59Z' before_cutoff,expires_at>'2027-02-28T15:00:00Z' at_cutoff,expires_at>'2027-02-28T15:00:01Z' after_cutoff from public.beagu_level_sessions where token_sha256=$1",[hash('shared-boundary')])).rows[0];assert.deepEqual(boundary,{before_cutoff:true,at_cutoff:false,after_cutoff:false});
  // Rehearse the production function beyond the deadline only inside a rollback transaction.
  const fn=sql.slice(sql.indexOf('create or replace function public.beagu_participation_auth_v2'),sql.indexOf('revoke all on function public.beagu_participation_auth_v2'));
  const clock=await db.connect();try{
   await clock.query('begin');await clock.query(fn.replaceAll("timestamptz '2027-02-28 15:00:00+00'","(now()-interval '1 second')"));
   const later=createParticipationAuth({admin:adapter(clock)});
   assert.equal((await later({action:'login',code:shared})).status,401);assert.equal((await later({action:'verify'},common.token)).body.error,'AUTH_REQUIRED');
   assert.equal((await later({action:'verify'},one.token)).body.level,1,'personal Lv1 survives shared-password cutoff');
  }finally{await clock.query('rollback');clock.release();}
  for(const role of ['anon','authenticated']){
   const c=await db.connect();try{await c.query('begin');await c.query('set local role '+role);await assert.rejects(c.query("select public.beagu_participation_auth_v2('verify',repeat('a',64))"),e=>e.code==='42501');await c.query('rollback');
    await c.query('begin');await c.query('set local role '+role);await assert.rejects(c.query('select * from beagu_private.member_short_codes_v2'),e=>e.code==='42501');
   }finally{await c.query('rollback');c.release();}
  }
  await db.query("update public.beagu_login_budget set attempts=60 where bucket=date_trunc('minute',now())");
  assert.equal((await auth({action:'login',code:current.code})).status,429);
  console.log('PASS member stage2 PostgreSQL: original-code preservation; short alias; Lv0/1/2 and isolated Lv3; multi-device identity/records; logout/relogin; no privilege inheritance; common-password deadline; UUID/role denial; shared limiter');
 }finally{await db.end();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
