'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{Pool}=require('pg');
const {initialize,snapshot,migration,owners}=require('./helpers/member-stage1-db.cjs');
(async()=>{
 const connectionString=process.env.BEAGU_MEMBER_TEST_DATABASE_URL,url=new URL(connectionString);
 assert.ok(['127.0.0.1','localhost'].includes(url.hostname)&&url.pathname==='/beagu_member_fixture','disposable localhost database only');
 const db=new Pool({connectionString,max:32});
 try{
  await initialize(db);const before=await snapshot(db);
  await db.query(fs.readFileSync(migration,'utf8'));await db.query(fs.readFileSync(migration,'utf8'));
  assert.deepEqual(await snapshot(db),before,'migration and rerun preserve every legacy fixture byte');
  const legacy=async(session=null,visitor=null,proof=null)=>(await db.query('select public.beagu_member_legacy_v1($1,$2,$3) data',[session,visitor,proof])).rows[0].data;
  const member=async(action,key=null,session=null,visitor=null,proof=null,challenge=null)=>(await db.query('select public.beagu_member_v1($1,$2,$3,$4,$5,$6) data',[action,key,session,visitor,proof,challenge])).rows[0].data;
  assert.equal((await member('status')).available,false);
  assert.equal((await db.query('select count(*)::int n from beagu_private.members_v1')).rows[0].n,0,'visits issue no code');
  assert.equal((await legacy('a'.repeat(64))).identityCode,before.codes[0].identity_code);
  assert.equal((await legacy('b'.repeat(64))).level,2,'highest earned level uses original code');
  for(const proof of [null,'8'.repeat(64)])assert.equal((await legacy('c'.repeat(64),owners[0],proof)).available,false,'UUID alone or wrong proof');
  assert.equal((await legacy('c'.repeat(64),owners[0],'9'.repeat(64))).identityCode,before.codes[0].identity_code);
  assert.equal((await legacy('b'.repeat(64),owners[0],'9'.repeat(64))).error,'OWNERSHIP_CONFLICT','never merge separate proven members');
  assert.equal((await legacy('d'.repeat(64))).error,'AUTH_REQUIRED');
  assert.equal((await legacy(owners[0])).error,'AUTH_REQUIRED');
  for(const token of ['a','b'])assert.equal((await member('create','1'.repeat(64),token.repeat(64))).existing,true,'authenticated personal owner gets no duplicate');
  const key='1'.repeat(64),challenge='2'.repeat(64);
  const results=await Promise.all(Array.from({length:30},()=>member('create',key,null,null,null,challenge)));
  assert.equal(new Set(results.map(x=>x.memberId)).size,1,'30 concurrent connections create one member');
  const created=results[0];assert.equal(created.level,0);assert.match(created.code,/^M0-[A-F0-9]{32}$/);
  assert.notEqual(created.memberId,owners[0]);assert.equal((await member('status',key)).code,created.code);
  assert.equal((await member('status','3'.repeat(64))).available,false,'other capability cannot read card');
  assert.equal((await member('create','3'.repeat(64),null,null,null,challenge)).error,'CHALLENGE_REUSED');
  assert.equal((await member('create','3'.repeat(64))).error,'CHALLENGE_REQUIRED');
  assert.equal((await db.query('select public.beagu_issued_challenge_code_level_v1($1) n',[created.code])).rows[0].n,0,'Lv0 never unlocks Lv1');
  assert.equal((await db.query('select public.beagu_earned_challenge_visitor($1) n',[created.code])).rows[0].n,null,'Lv0 never unlocks Lv2');
  await member('logout',key);assert.equal((await member('status',key)).error,'MEMBER_AUTH_EXPIRED');
  assert.equal((await member('create',key,null,null,null,'4'.repeat(64))).error,'MEMBER_AUTH_EXPIRED','revoked request cannot create again');
  const fresh=await member('create','5'.repeat(64),null,null,null,'6'.repeat(64));
  await db.query("update beagu_private.members_v1 set expires_at=now()-interval '1 second' where member_id=$1",[fresh.memberId]);
  assert.equal((await member('status','5'.repeat(64))).error,'MEMBER_AUTH_EXPIRED');
  for(const role of ['anon','authenticated']){
   const c=await db.connect();try{await c.query('begin');await c.query('set local role '+role);
    await assert.rejects(c.query('select * from beagu_private.members_v1'),e=>e.code==='42501');await c.query('rollback');
    await c.query('begin');await c.query('set local role '+role);
    await assert.rejects(c.query("select public.beagu_member_v1('status')"),e=>e.code==='42501');
   }finally{await c.query('rollback');c.release();}
  }
  assert.deepEqual(await snapshot(db),before,'create/read/logout never mutate existing history');
  await db.query("insert into beagu_private.member_creation_receipts_v1 select lpad(i::text,64,'0'),now() from generate_series(1,18)i");
  assert.equal((await member('create','7'.repeat(64),null,null,null,'8'.repeat(64))).error,'RATE_LIMITED','global minute budget');
  await db.query("update beagu_private.member_creation_receipts_v1 set created_at=now()-interval '2 minutes'; insert into beagu_private.member_creation_receipts_v1 select lpad(i::text,64,'0'),now()-interval '2 minutes' from generate_series(19,498)i");
  assert.equal((await member('create','7'.repeat(64),null,null,null,'8'.repeat(64))).error,'RATE_LIMITED','global daily budget');
  await db.query("update beagu_private.challenge_referral_profiles set disabled=true where visitor_id=$1",[owners[1]]);
  assert.equal((await legacy('b'.repeat(64))).error,'AUTH_REQUIRED','revoked credit');
  await db.query("delete from public.beagu_level_sessions where token_sha256=repeat('a',64)");
  assert.equal((await legacy('a'.repeat(64))).error,'AUTH_REQUIRED','legacy logout');
  console.log('PASS member-stage1 PostgreSQL: migration/rerun preservation, legacy ownership, 30 concurrent requests, token isolation, replay, quotas, role denial, expiry, logout and unchanged level authorization');
 }finally{await db.end();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
