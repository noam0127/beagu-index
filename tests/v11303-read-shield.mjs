import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readCost,readShield} from '../supabase/functions/_shared/read-shield-v1.mjs';
const read=p=>readFileSync(p,'utf8');
const digest='a'.repeat(64);
for(const subject of ['public',digest,'b'.repeat(64)]){
 for(const [data,error,expected] of [[true,null,200],[false,null,429],[null,null,503],[true,{code:'unavailable'},503]]){
  const admin={rpc:async(name,args)=>{assert.equal(name,'beagu_consume_read_budget_v1');assert.deepEqual(args,{p_subject:subject,p_cost:5});return {data,error}}};
  assert.equal(await readShield(admin,subject,5),expected);
 }
}
assert.equal(await readShield({rpc:async()=>{throw Error('offline')}},digest,5),503);
assert.equal(await readShield({rpc:async()=>{throw Error('never')}},'caller-ip',5),503);
assert.equal(readCost('school'),5);
assert.equal(readCost('ranked_schools'),20);
assert.equal(readCost('percentiles',Array(20).fill('x')),20);
assert.equal(readCost('culture_batch',Array(200).fill('x')),20);
const api=read('supabase/functions/beagu-level-api/index.ts'),culture=read('supabase/functions/beagu-school-culture-v1/index.ts');
assert.ok(api.indexOf("readShield(admin,'public'")<api.indexOf("if(body.action==='public_school_basics_2026')"));
const sessionAt=api.indexOf('const session=await check(req)');
const sessionShield=api.indexOf('readShield(admin,subject',sessionAt);
assert.ok(sessionAt>=0&&sessionShield>sessionAt&&sessionShield<api.indexOf("if(body.action==='percentiles')",sessionAt));
const likeStart=api.indexOf("if(body.action==='public_school_like_search')");
const likeEnd=api.indexOf("if(body.action==='public_school_basics_2026')",likeStart);
const likeBranch=api.slice(likeStart,likeEnd);
if(api.includes("beagu_school_percentile_rank_v12306")){
 assert.ok(api.includes("['public_school_basics_2026','public_school_like_search','school_like_state']"));
 assert.ok(api.indexOf("readShield(admin,'public'")<likeStart);
 assert.ok(!likeBranch.includes('check(req)'));
 assert.match(likeBranch,/admin\.rpc\('beagu_school_like_search_v1'/);
}

assert.match(api,/if\(readStatus!==200\)return send/);
assert.ok(culture.indexOf('readShield(admin,subject')<culture.indexOf('const {data:releasedIds'));
assert.match(culture,/if\(readStatus!==200\)return send/);
assert.match(api,/read-shield:/);assert.match(culture,/read-shield:/);
console.log('PASS shared budget projection, denial, failure and guard placement');
