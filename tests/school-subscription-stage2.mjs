import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {initialize,migration,hash,shared,shared2,adapter} from './helpers/member-stage2-db.cjs';
import {createParticipationAuth} from '../supabase/functions/_shared/participation-auth-v2.mjs';
import {createSchoolSubscription} from '../supabase/functions/_shared/school-subscription-v1.mjs';
if(!process.env.PGLITE_MODULE||!process.env.PGLITE_PGCRYPTO)throw Error('Both paths must point to the installed local PGlite package.');
const {PGlite}=await import(process.env.PGLITE_MODULE);
const {pgcrypto}=await import(process.env.PGLITE_PGCRYPTO);
const db=new PGlite({extensions:{pgcrypto}});
try{
 const legacyDb={query:(sql,params)=>params?db.query(sql,params):db.exec(sql)};
 await initialize(legacyDb);
 await db.exec(await readFile(migration,'utf8'));
 await db.exec(`alter role service_role bypassrls;create table public.schools(school_id text primary key, school_name text not null);
 insert into public.schools values('1234567','시험초등학교');grant select on public.schools to service_role;`);
 await db.exec(await readFile('supabase/migrations/20261216010000_school_subscriptions_v1.sql','utf8'));
 const auth=createParticipationAuth({admin:adapter(db)});
 const login=async(code)=>{const r=await auth({action:'login',code});assert.equal(r.status,200,JSON.stringify(r.body));return r.body.token;};
 const code1='BG26-AAAA-BBBB-CCCC-DDDD-EEEE',code2='BG26-ABCDEF-GHJKLM';
 const first=await login(code1),otherDevice=await login(code1),second=await login(code2),common1=await login(shared),common2=await login(shared2);
 const backend=createSchoolSubscription({hash,admin:{rpc:async(name,p)=>{
  assert.equal(name,'beagu_school_subscription_v1');await db.exec('set role service_role');
  try{return {data:(await db.query('select public.beagu_school_subscription_v1($1,$2,$3) as r',[p.p_action,p.p_token_hash,p.p_school_id])).rows[0].r};}
  finally{await db.exec('reset role');}
 }}});
 const call=(a,t)=>backend({action:'school_subscription_'+a,...(a==='list'?{}:{schoolId:'1234567'})},t);
 assert.deepEqual((await call('add',first)).body.schools,[{id:'1234567',name:'시험초등학교'}]);
 assert.deepEqual((await call('list',otherDevice)).body.schools,[{id:'1234567',name:'시험초등학교'}]);
 assert.deepEqual((await call('list',second)).body.schools,[]);
 assert.equal((await call('add',common1)).status,403);
 assert.equal((await call('add',common2)).status,403);
 assert.equal((await auth({action:'logout'},first)).status,200);
 assert.equal((await call('list',first)).status,401);
 assert.deepEqual((await call('remove',otherDevice)).body.schools,[]);
 assert.deepEqual((await call('list',await login(code1))).body.schools,[]);
 console.log('PASS: real #855 login SQL and JS, disposable PostgreSQL, service-role RPC, two devices, distinct member, common codes, logout and unsubscribe');
}finally{await db.close();}
