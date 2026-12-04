import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createActorOccupancy,createReadAdmission,isLevelReadAction} from '../supabase/functions/_shared/read-admission-v12602.mjs';
const actors=createActorOccupancy();
const a=Array.from({length:4},()=>actors.acquire('visitor:one'));
assert.ok(a.every(x=>typeof x==='function'));
assert.equal(actors.acquire('visitor:one'),null);
const other=actors.acquire('visitor:two');assert.equal(typeof other,'function');
assert.deepEqual(actors.stats(),{actors:2,active:5});
a[0]();a[0]();assert.deepEqual(actors.stats(),{actors:2,active:4});
const again=actors.acquire('visitor:one');assert.equal(typeof again,'function');
a.slice(1).forEach(f=>f());again();other();
assert.deepEqual(actors.stats(),{actors:0,active:0});
for(let i=0;i<2000;i++){const release=actors.acquire('visitor:one');if(!release)throw Error('cumulative rejection');release();}
assert.deepEqual(actors.stats(),{actors:0,active:0});
const level=readFileSync('supabase/functions/beagu-level-api/index.ts','utf8'),culture=readFileSync('supabase/functions/beagu-school-culture-v1/index.ts','utf8');
for(const src of [level,culture]){
 assert.ok(!/readShield\(|readCost\(|beagu_consume_read_budget_v1|READ_RATE_LIMITED/.test(src));
 assert.ok(src.includes('finally{releaseActor?.();releaseRead?.();releaseToken?.();}'));
 assert.ok(src.indexOf('releaseToken=tokenOccupancy.acquire')<src.indexOf('releaseRead=await readAdmission.acquire'));
 assert.ok(src.includes('actorOccupancy.acquire(actor)'));
 assert.ok(src.includes("error:'READ_BUSY'"));
}
assert.ok(level.indexOf('const session=await check(req)')<level.indexOf('actorOccupancy.acquire(actor)'));
assert.ok(level.includes("admin.rpc('beagu_consume_login_budget')"));
assert.ok(level.includes("admin.rpc('beagu_2026_edited_read_v1'"));
assert.ok(culture.includes('getEditedMbti({tokenHash:digest'));
assert.equal(isLevelReadAction('verify'),false);
assert.equal(isLevelReadAction('login'),false);
// Deterministic single-instance instantaneous arrival, no claim of live throughput.
for(const n of [200,500]){
 const pool=createReadAdmission({schedule:()=>0,cancel:()=>{}});
 const requests=Array.from({length:n},()=>pool.acquire());
 assert.deepEqual(pool.stats(),{active:8,waiting:32});
 const rejected=await Promise.all(requests.slice(40));
 assert.equal(rejected.filter(x=>x===null).length,n-40);
 for(let i=0;i<40;i+=8){const leases=await Promise.all(requests.slice(i,i+8));leases.forEach(f=>f());}
 assert.deepEqual(pool.stats(),{active:0,waiting:0});
}
console.log('PASS R7 no runtime quota, occupancy release, authorization paths and burst capacity');
