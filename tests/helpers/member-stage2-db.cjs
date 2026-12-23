'use strict';
const fs=require('node:fs'),{createHash}=require('node:crypto');
const first=require('./member-stage1-db.cjs');
const migration='supabase/migrations/20261216002000_member_login_v2.sql';
const lv1Migration='supabase/migrations/20261223010000_member_lv1_issue_v1.sql';
const hash=s=>createHash('sha256').update(s).digest('hex');
const shared='SharedLv1Fixture',shared2='SharedLv2Fixture';
async function initialize(db){
 await first.initialize(db);
 await db.query(`alter table public.beagu_level_sessions add column created_at timestamptz not null default now()-interval '31 days';
 alter table public.beagu_level_sessions alter column created_at set default now();
 alter table public.beagu_level_sessions add check(access_level in (1,2)),add check(expires_at>created_at);
 create table public.beagu_login_budget(bucket timestamptz primary key,attempts integer not null);
 create function public.beagu_consume_login_budget() returns boolean language plpgsql set search_path='' as $$
 declare n integer; begin
 delete from public.beagu_login_budget where bucket<now()-interval '1 hour';
 insert into public.beagu_login_budget values(date_trunc('minute',now()),1) on conflict(bucket) do update set attempts=public.beagu_login_budget.attempts+1 returning attempts into n;
 return n<=60; end $$;`);
 await db.query('update public.beagu_level_codes set code_sha256=$1',[hash(shared)]);
 await db.query("insert into public.beagu_level_codes values('88888888-8888-4888-8888-888888888888',2,true,$1)",[hash(shared2)]);
 await db.query(fs.readFileSync(first.migration,'utf8'));
}
function adapter(db){return {rpc:async(name,a)=>{
 try{
  const spec=name==='beagu_participation_auth_v2'?['p_action','p_token_hash','p_code_hash','p_personal_hash','p_allow_level3']:
   name==='beagu_member_v1'?['p_action','p_credential_hash','p_digest','p_visitor','p_device_hash','p_challenge_hash']:
   name==='beagu_member_issue_lv1_v1'?['p_shared_digest','p_member_hash','p_new_session_hash']:null;
  if(!spec)throw Error('Unexpected RPC');
  const r=await db.query('select public.'+name+'('+spec.map((_,i)=>'$'+(i+1)).join(',')+') data',spec.map(k=>a[k]??null));
  return {data:r.rows[0].data,error:null};
 }catch(e){return {data:null,error:{code:e.code,message:e.message}};}
}};}
module.exports={initialize,migration,lv1Migration,hash,shared,shared2,adapter,snapshot:first.snapshot,owners:first.owners};
