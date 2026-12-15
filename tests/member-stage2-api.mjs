import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createParticipationAuth} from '../supabase/functions/_shared/participation-auth-v2.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
test('the single exchange hashes credentials and never trusts a client UUID or tier',async()=>{
 const calls=[];const api=createParticipationAuth({admin:{rpc:async(name,args)=>{calls.push({name,args});return {data:{level:0,authKind:'personal',memberId:'11111111-1111-4111-8111-111111111111'},error:null};}}});
 const r=await api({action:'login',code:'abc234def5'});assert.equal(r.status,200);assert.equal(r.body.level,0);assert.match(r.body.token,/^[a-f0-9]{64}$/);
 assert.equal(calls[0].args.p_code_hash,hash('abc234def5'));assert.equal(calls[0].args.p_personal_hash,hash('ABC234DEF5'));assert.equal(calls[0].args.p_token_hash,hash(r.body.token));assert.equal(calls[0].args.p_allow_level3,false);
 assert.ok(!JSON.stringify(calls).includes('abc234def5'));assert.ok(!JSON.stringify(calls).includes(r.body.token));
 for(const extra of [{visitor:'11111111-1111-4111-8111-111111111111'},{level:3},{memberId:'forged'},{allowLevel3:true}])assert.equal((await api({action:'login',code:'ABC234DEF5',...extra})).status,400);
 assert.equal(calls.length,1);
});
test('verification and logout use only the presented opaque token',async()=>{
 const calls=[];const api=createParticipationAuth({admin:{rpc:async(_n,a)=>{calls.push(a);return {data:{ok:true},error:null};}}});
 for(const action of ['verify','logout']){assert.equal((await api({action},'a'.repeat(64))).status,200);assert.equal(calls.at(-1).p_token_hash,hash('a'.repeat(64)));assert.equal(calls.at(-1).p_code_hash,null);assert.equal((await api({action},'visitor-uuid')).status,401);}
});
test('fail closed on backend errors, invalid credentials, and exhausted login budget',async()=>{
 for(const [data,error,status] of [[null,{message:'private backend detail'},503],[{error:'INVALID_CODE'},null,401],[{error:'RATE_LIMITED'},null,429]]){
  const api=createParticipationAuth({admin:{rpc:async()=>({data,error})}});const r=await api({action:'login',code:'ABC234DEF5'});assert.equal(r.status,status);assert.ok(!JSON.stringify(r).includes('private backend detail'));
 }
 const source=readFileSync('supabase/functions/beagu-level-api/index.ts','utf8');assert.match(source,/createParticipationAuth\(\{admin,allowLevel3:false\}\)/);
 assert.doesNotMatch(source,/p_allow_level3:\s*(?:body|input)/);
});
