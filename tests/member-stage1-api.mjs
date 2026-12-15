import test from 'node:test';
import assert from 'node:assert/strict';
import {createMemberHandler,memberHash} from '../supabase/functions/_shared/member-stage1-handler.mjs';
const origin='https://membership.invalid',key='a'.repeat(64);
const req=(body,headers={},method='POST',suffix='')=>new Request(origin+'/member'+suffix,{method,headers:{Origin:origin,'Content-Type':'application/json',...headers},...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})});
function fixture(options={}){
 const calls=[];let answer=options.answer||{available:false};
 const admin={rpc:async(name,args)=>{calls.push({name,args});return {data:args.p_action==='create'?{available:true,level:0}:answer,error:null};}};
 const config={admin,siteKey:'production-site-key-for-fixtures',secretKey:'production-secret-for-fixtures',enabled:true,origins:[origin],
  fetchImpl:async()=>Response.json({success:true,hostname:'membership.invalid',action:'member_create',cdata:await memberHash(key)}),...options};
 return {handle:createMemberHandler(config),calls};
}
test('status is read-only, capabilities are hashed, UUID is not ownership',async()=>{
 const {handle,calls}=fixture();const r=await handle(req({action:'status'}));assert.equal(r.status,200);assert.equal((await r.json()).available,false);
 assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal(calls.length,1);assert.equal(calls[0].args.p_action,'status');
 assert.equal((await handle(req({action:'status',visitor:'11111111-1111-4111-8111-111111111111'}))).status,400);
 await handle(req({action:'status'},{'X-Beagu-Member':key}));assert.equal(calls.at(-1).args.p_credential_hash,await memberHash(key));
 assert.ok(!JSON.stringify(calls).includes(key));
});
test('new issuance requires verified hostname, action, capability binding and single-use receipt',async()=>{
 const {handle,calls}=fixture();const r=await handle(req({action:'create',challenge:'synthetic-token'},{'X-Beagu-Member':key}));
 assert.equal(r.status,200);assert.deepEqual(calls.map(c=>c.args.p_action),['status','create']);assert.equal(calls[1].args.p_challenge_hash,await memberHash('synthetic-token'));
 for(const result of [{success:false},{success:true,hostname:'evil.invalid',action:'member_create',cdata:await memberHash(key)},
  {success:true,hostname:'membership.invalid',action:'login',cdata:await memberHash(key)},
  {success:true,hostname:'membership.invalid',action:'member_create',cdata:'b'.repeat(64)}]){
  const f=fixture({fetchImpl:async()=>Response.json(result)});assert.equal((await f.handle(req({action:'create',challenge:'x'},{'X-Beagu-Member':key}))).status,403);assert.equal(f.calls.length,1);
 }
});
test('known member and authenticated legacy owner never require another issuance',async()=>{
 for(const answer of [{available:true,level:0},{available:false,existing:true}]){
  const f=fixture({answer,fetchImpl:()=>{throw Error('must not call captcha');}});
  assert.equal((await f.handle(req({action:'create'},{'X-Beagu-Member':key}))).status,200);assert.equal(f.calls.length,1);
 }
});
test('fail closed on missing configuration, test keys, broken verifier, revoked auth and malformed input',async()=>{
 for(const settings of [{enabled:false},{secretKey:''},{siteKey:'1x00000000000000000000AA'},{secretKey:'1x0000000000000000000000000000000AA'}]){
  const f=fixture(settings);assert.equal((await f.handle(req({action:'create',challenge:'x'},{'X-Beagu-Member':key}))).status,503);assert.equal(f.calls.length,1);
 }
 const failed=fixture({fetchImpl:async()=>{throw Error('secret internal failure');}});const res=await failed.handle(req({action:'create',challenge:'x'},{'X-Beagu-Member':key}));
 assert.equal(res.status,503);assert.ok(!(await res.text()).includes('secret'));
 const f=fixture();for(const [request,status] of [[req({action:'status'},{Origin:'https://evil.invalid'}),403],[req({}, {},'GET'),405],
  [req({action:'status',memberId:'forged'}),400],[req('['),400],[req('x'.repeat(4097)),413],[req({action:'status'},{'X-Beagu-Member':'bad'}),401],
  [req({action:'status'},{},'POST','?code=forged'),400],[req({action:'create'}),401]])assert.equal((await f.handle(request)).status,status);
 const revoked=fixture({answer:{error:'MEMBER_AUTH_EXPIRED'}});assert.equal((await revoked.handle(req({action:'create'},{'X-Beagu-Member':key}))).status,401);
});
