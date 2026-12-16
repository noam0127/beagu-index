import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
if(!process.env.PGLITE_MODULE)throw new Error('Set PGLITE_MODULE to a local installation of @electric-sql/pglite');
const {PGlite}=await import(process.env.PGLITE_MODULE);
const db=new PGlite(); // Isolated in-memory PostgreSQL only; no network.
const t1='a'.repeat(64),t2='b'.repeat(64),t3='c'.repeat(64),t4='d'.repeat(64),t5='e'.repeat(64),t6='f'.repeat(64);
await db.exec(`create schema beagu_private; create role anon; create role authenticated; create role service_role bypassrls;
create table public.schools(school_id text primary key,school_name text not null);
insert into public.schools select (1234500+i)::text,'학교 '||i from generate_series(1,120) i;
grant select on public.schools to service_role;
create function public.beagu_participation_auth_v2(text,text,text,text,boolean) returns jsonb language sql as
'select case $2 when repeat(''a'',64) then ''{"level":1,"authKind":"personal","memberId":"10000000-0000-4000-8000-000000000001"}''
when repeat(''b'',64) then ''{"level":2,"authKind":"personal","memberId":"10000000-0000-4000-8000-000000000002"}''
when repeat(''c'',64) then ''{"level":1,"authKind":"shared","memberId":null}''
when repeat(''d'',64) then ''{"level":0,"authKind":"personal","memberId":"10000000-0000-4000-8000-000000000003"}''
when repeat(''e'',64) then ''{"level":1,"authKind":"personal","memberId":"10000000-0000-4000-8000-000000000001"}''
else ''{"error":"AUTH_REQUIRED"}'' end::jsonb';`);
await db.exec(await readFile(new URL('../supabase/migrations/20261216010000_school_subscriptions_v1.sql',import.meta.url),'utf8'));
for(const role of ['anon','authenticated']){
 await db.exec('set role '+role);
 await assert.rejects(db.query('select public.beagu_school_subscription_v1($1,$2,$3)',['list',t1,null]),/permission denied/);
 await db.exec('reset role');
}
await db.exec('set role service_role');
const run=async(a,t,id=null)=>(await db.query('select public.beagu_school_subscription_v1($1,$2,$3) as r',[a,t,id])).rows[0].r;
const id='1234501';
assert.deepEqual((await run('list',t1)).schools,[]);
assert.deepEqual((await run('add',t1,id)).schools,[{id,name:'학교 1'}]);
assert.equal((await run('add',t1,id)).schools.length,1);
assert.equal((await run('list',t5)).schools.length,1);
assert.deepEqual((await run('list',t2)).schools,[]);
assert.equal((await run('add',t3,id)).error,'PERSONAL_LEVEL_REQUIRED');
assert.equal((await run('add',t4,id)).error,'PERSONAL_LEVEL_REQUIRED');
assert.equal((await run('add',t6,id)).error,'AUTH_REQUIRED');
assert.equal((await run('add',t1,'9999999')).error,'SCHOOL_NOT_FOUND');
assert.deepEqual((await run('remove',t2,id)).schools,[]);
assert.equal((await run('list',t1)).schools.length,1);
assert.deepEqual((await run('remove',t5,id)).schools,[]);
assert.equal((await run('list',t1)).schools.length,0);
for(let i=1;i<=100;i++)await run('add',t1,String(1234500+i));
assert.equal((await run('add',t1,'1234601')).error,'SUBSCRIPTION_LIMIT');
assert.equal((await run('add',t1,id)).schools.length,100);
await db.close();
console.log('PostgreSQL subscription assertions passed: owner isolation, another device, eligibility, duplicates, remove and cap; auth resolver was synthesized.');
