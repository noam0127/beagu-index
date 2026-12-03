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
const version=JSON.parse(read('release-candidate.json')).version;
const releaseContract=(await import('./helpers/release-contract.cjs')).default;
if(releaseContract.hasFeature('registeredSchoolMbti',version)){
 const guard=culture.indexOf('readShield(admin,subject'), lookup=culture.indexOf('const result=await getEditedMbti(');
 const denial=culture.indexOf('if(readStatus!==200)return send',guard);
 assert.ok(guard>=0&&denial>guard&&lookup>denial,'Registered edition RPC must follow the read budget and denial gate');
 assert.ok(culture.indexOf('if(sessionError||!session||Number(session.access_level)<1||')>=0&&culture.indexOf('if(sessionError||!session||Number(session.access_level)<1||')<guard,'Session validation precedes the budget');
 assert.match(culture,/getEditedMbti\(\{tokenHash:await sha256\(raw\),schoolIds:body\.schoolIds,rpc:/);
 assert.match(culture,/if\(!result\)return send\(origin,\{error:'DATA_UNAVAILABLE'\},503\)/);
 const tx=read('supabase/functions/_shared/mbti-edited-transaction.mjs');
 assert.match(tx,/rpc\('beagu_2026_edited_mbti_read_r6e',\{p_token_sha256:tokenHash,p_ids:schoolIds\}\)/);
 assert.doesNotMatch(culture,/beagu_release_metrics_v2|beagu_2026_level_released_school_ids/,'No legacy raw-source fallback');
}else{
 const guard=culture.indexOf('readShield(admin,subject'),lookup=culture.indexOf('const {data:releasedIds');
 assert.ok(guard>=0&&lookup>guard);
}
assert.match(culture,/if\(readStatus!==200\)return send/);
assert.match(api,/read-shield:/);assert.match(culture,/read-shield:/);
console.log('PASS shared budget projection, denial, failure and guard placement');
