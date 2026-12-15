'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
(async()=>{
 const db=new PGlite();
 try{
  await db.exec(`
   create schema beagu_private;
   create role anon;create role authenticated;create role service_role;
   create table public.beagu_level_sessions(token_sha256 text primary key, expires_at timestamptz,access_level integer,identity_visitor_id uuid,like_actor_id uuid);
   create table public.beagu_level_codes(id uuid primary key);
   create table beagu_private.challenge_identity_codes(campaign text,visitor_id uuid,identity_code text);
   create table beagu_private.challenge_device_claims(campaign text,visitor_id uuid,device_secret_sha256 text);
   create function public.beagu_issued_challenge_code_level_v1(p_code text) returns int language sql as \$\$select case when p_code='PROMOTED123' then 0 else 1 end\$\$;
  `);
  await db.exec(fs.readFileSync('supabase/migrations/20261215140000_lv1_personal_member_code.sql','utf8'));
  const owners=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555'];
  await db.query("insert into beagu_private.challenge_identity_codes values ('2026',$1,'PERSONAL111'),('2026',$2,'PERSONAL222'),('2026',$3,'SHARED33333'),('2026',$4,'PROMOTED123'),('2026',$5,'DUPLICATE11'),('2026',$5,'DUPLICATE22')",owners);
  await db.query('insert into public.beagu_level_codes values($1)',[owners[2]]);
  const session=async(ch,owner,level=1,expired=false,bound=null)=>db.query('insert into public.beagu_level_sessions values($1,now()+$2::interval,$3,$4,$5)',[ch.repeat(64),expired?'-1 day':'1 day',level,bound,owner]);
  await session('a',owners[0]);await session('b',owners[1]);await session('c',owners[2]);await session('d',owners[0],1,true);await session('e',owners[0],2);await session('f',owners[3]);await session('1',owners[4]);await session('2',null);await session('3',owners[0],1,false,owners[0]);
  const proof='9'.repeat(64);
  await db.query("insert into beagu_private.challenge_device_claims values ('2026',$1,$2)",[owners[0],proof]);
  const read=async (token,visitor=null,deviceHash=null)=>(await db.query('select public.beagu_lv1_personal_member_code_v1($1,$2,$3) code',[token,visitor,deviceHash])).rows[0].code;
  assert.equal(await read('a'.repeat(64)),'PERSONAL111');assert.equal(await read('b'.repeat(64)),'PERSONAL222');
  for(const key of ['c','d','e','f','1','2','3','4'])assert.equal(await read(key.repeat(64)),null,key);
  assert.equal(await read('c'.repeat(64),owners[0],proof),'PERSONAL111');
  assert.equal(await read('2'.repeat(64),owners[0],proof),'PERSONAL111');
  assert.equal(await read('c'.repeat(64),owners[0],'8'.repeat(64)),null);
  assert.equal(await read('c'.repeat(64),owners[1],proof),null);
  assert.equal(await read('c'.repeat(64),owners[0]),null);
  assert.equal(await read('b'.repeat(64),owners[0],proof),'PERSONAL222');
  assert.equal(await read(owners[0]),null);assert.equal(await read('a'),null);
  for(const role of ['anon','authenticated','service_role']){
   const r=await db.query('select has_function_privilege($1,\'public.beagu_lv1_personal_member_code_v1(text,uuid,text)\',\'EXECUTE\') allowed',[role]);
   assert.equal(r.rows[0].allowed,role==='service_role');
  }
  await db.exec("delete from public.beagu_level_sessions where token_sha256=repeat('a',64)");
  assert.equal(await read('a'.repeat(64)),null);
  console.log('PASS private SQL: two owners, shared with/without device proof, expired, Lv2, disabled, duplicate, unbound, forged UUID, logout and role grants');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
