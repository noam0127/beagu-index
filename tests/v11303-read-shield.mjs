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
// R7: the old helper is retained for rollback only. Both active routes use
// admission and verified-actor occupancy, not the historical quota RPC.
for(const src of [api,culture]){
 assert.doesNotMatch(src,/readShield\(|readCost\(|read-shield-v1\.mjs|beagu_consume_read_budget_v1/);
 assert.ok(src.includes('readAdmission.acquire(req.signal)'));
 assert.ok(src.includes('actorOccupancy.acquire(actor)'));
 assert.ok(src.includes('finally{releaseActor?.();releaseRead?.();releaseToken?.();}'));
 assert.ok(src.indexOf('releaseToken=tokenOccupancy.acquire')<src.indexOf('releaseRead=await readAdmission.acquire'));
}
const sessionAt=api.indexOf('const session=await check(req)');
assert.ok(sessionAt>=0&&sessionAt<api.indexOf('actorOccupancy.acquire(actor)'));
assert.ok(api.indexOf("if(body.action==='verify')return send")<api.indexOf('actorOccupancy.acquire(actor)'));
assert.ok(culture.indexOf('if(sessionError||!session||Number(session.access_level)<1||')<culture.indexOf('actorOccupancy.acquire(actor)'));
assert.ok(culture.indexOf('actorOccupancy.acquire(actor)')<culture.indexOf('const result=await getEditedMbti('));
assert.match(culture,/const digest=await sha256\(raw\)/);
assert.match(culture,/getEditedMbti\(\{tokenHash:digest,schoolIds:body\.schoolIds,rpc:/);
assert.match(culture,/if\(!result\)return send\(origin,\{error:'DATA_UNAVAILABLE'\},503\)/);
const tx=read('supabase/functions/_shared/mbti-edited-transaction.mjs');
assert.match(tx,/rpc\('beagu_2026_edited_mbti_read_r6e',\{p_token_sha256:tokenHash,p_ids:schoolIds\}\)/);
assert.doesNotMatch(culture,/beagu_release_metrics_v2|beagu_2026_level_released_school_ids/);
const likeStart=api.indexOf("if(body.action==='public_school_like_search')"),likeEnd=api.indexOf("if(body.action==='public_school_basics_2026')",likeStart);
const likeBranch=api.slice(likeStart,likeEnd);
assert.ok(!likeBranch.includes('check(req)'));
assert.match(likeBranch,/admin\.rpc\('beagu_school_like_search_v1'/);
console.log('PASS historical quota helper (rollback only), live admission placement and approval safeguards');
