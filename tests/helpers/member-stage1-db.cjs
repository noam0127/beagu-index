'use strict';
const fs=require('node:fs');
const migration='supabase/migrations/20261215100730_member_stage1_v1.sql';
const owners=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333'];
async function initialize(db){
 await db.query(`
 create schema extensions; create extension pgcrypto with schema extensions;
 create schema beagu_private;
 do $$begin
  if not exists(select from pg_roles where rolname='anon') then create role anon; end if;
  if not exists(select from pg_roles where rolname='authenticated') then create role authenticated; end if;
  if not exists(select from pg_roles where rolname='service_role') then create role service_role; end if;
 end $$;
 create table public.beagu_level_sessions(token_sha256 text primary key,access_level smallint,expires_at timestamptz,identity_campaign text,identity_visitor_id uuid,like_actor_id uuid);
 create table public.beagu_level_codes(id uuid primary key,access_level smallint,active boolean,code_sha256 text);
 create table beagu_private.participants(campaign text,visitor_id uuid,participant_no bigint,primary key(campaign,visitor_id));
 create table beagu_private.challenge_identity_codes(campaign text,visitor_id uuid,participant_no bigint,identity_code text unique,primary key(campaign,visitor_id));
 create table beagu_private.challenge_device_claims(campaign text,visitor_id uuid,device_secret_sha256 text,primary key(campaign,visitor_id));
 create table beagu_private.challenge_referral_profiles(campaign text,visitor_id uuid,identity_code_sha256 text,access_level smallint,valid_referrals int,upgraded_at timestamptz,disabled boolean);
 create table public.fixture_history(owner uuid,points bigint,medals jsonb,games jsonb,activities jsonb);
 create function public.beagu_issued_challenge_code_level_v1(p_code text) returns int language sql stable security definer set search_path='' as $$
  select case when exists(select 1 from beagu_private.challenge_identity_codes c where c.campaign='2026' and c.identity_code=p_code
   and not exists(select 1 from beagu_private.challenge_referral_profiles p where p.campaign=c.campaign and p.visitor_id=c.visitor_id and p.disabled)) then 1 else 0 end;
 $$;
 `);
 await db.query(fs.readFileSync('supabase/migrations/20261121_earned_challenge_participation_auth.sql','utf8'));
 for(let i=0;i<owners.length;i++){
  const code=['BG26-AAAA-BBBB-CCCC-DDDD-EEEE','BG26-ABCDEF-GHJKLM','K7M9Q2X4T8'][i];
  await db.query("insert into beagu_private.participants values('2026',$1,$2)",[owners[i],i+1]);
  await db.query("insert into beagu_private.challenge_identity_codes values('2026',$1,$2,$3)",[owners[i],i+1,code]);
  await db.query("insert into beagu_private.challenge_referral_profiles values('2026',$1,encode(extensions.digest($2,'sha256'),'hex'),$3,$4,now(),false)",[owners[i],code,i===1?2:1,i===1?3:0]);
  await db.query("insert into public.fixture_history values($1,12345,'[\"first\",\"777\"]','[{\"game\":\"volleyball\",\"score\":390}]','[{\"year\":2025}]')",[owners[i]]);
 }
 await db.query("insert into beagu_private.challenge_device_claims values('2026',$1,repeat('9',64))",[owners[0]]);
 await db.query("insert into public.beagu_level_codes values('99999999-9999-4999-8999-999999999999',1,true,repeat('8',64))");
 for(const [token,level,owner,actor,expired] of [
  ['a',1,null,owners[0],false],['b',2,owners[1],null,false],['c',1,null,'99999999-9999-4999-8999-999999999999',false],
  ['d',1,null,owners[0],true],['e',1,null,owners[2],false]])
  await db.query("insert into public.beagu_level_sessions values($1,$2,now()+$3::interval,'2026',$4,$5)",[token.repeat(64),level,expired?'-1 day':'1 day',owner,actor]);
}
const snapshot=async db=>(await db.query(`select jsonb_build_object(
 'participants',(select jsonb_agg(t order by visitor_id) from beagu_private.participants t),
 'codes',(select jsonb_agg(t order by visitor_id) from beagu_private.challenge_identity_codes t),
 'claims',(select jsonb_agg(t order by visitor_id) from beagu_private.challenge_device_claims t),
 'profiles',(select jsonb_agg(t order by visitor_id) from beagu_private.challenge_referral_profiles t),
 'level_codes',(select jsonb_agg(t order by id) from public.beagu_level_codes t),
 'sessions',(select jsonb_agg(t order by token_sha256) from public.beagu_level_sessions t),
 'history',(select jsonb_agg(t order by owner) from public.fixture_history t)) as data`)).rows[0].data;
module.exports={initialize,snapshot,migration,owners};
