import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createReadAdmission,isLevelReadAction} from '../supabase/functions/_shared/read-admission-v12602.mjs';
function clock(){let next=0;const jobs=new Map();return {schedule:fn=>{const id=++next;jobs.set(id,fn);return id;},cancel:id=>jobs.delete(id),expire(){for(const [id,fn] of [...jobs]){jobs.delete(id);fn();}},count:()=>jobs.size};}
function signal(){const handlers=new Set();return {aborted:false,addEventListener:(_,fn)=>handlers.add(fn),removeEventListener:(_,fn)=>handlers.delete(fn),abort(){this.aborted=true;for(const fn of [...handlers])fn();},count:()=>handlers.size};}
const t=clock(),g=createReadAdmission({maxActive:2,maxWaiting:2,schedule:t.schedule,cancel:t.cancel});
const a=await g.acquire(),b=await g.acquire();
assert.deepEqual(g.stats(),{active:2,waiting:0});
const s=signal(),c=g.acquire(s),d=g.acquire();
assert.deepEqual(g.stats(),{active:2,waiting:2});
assert.equal(await g.acquire(),null);assert.equal(t.count(),2);
s.abort();assert.equal(await c,null);assert.equal(s.count(),0);
assert.deepEqual(g.stats(),{active:2,waiting:1});
a();const e=await d;assert.equal(typeof e,'function');assert.equal(t.count(),0);
a();assert.deepEqual(g.stats(),{active:2,waiting:0});
const waiting=g.acquire();t.expire();assert.equal(await waiting,null);
b();e();assert.deepEqual(g.stats(),{active:0,waiting:0});
const dead=signal();dead.abort();assert.equal(await g.acquire(dead),null);
for(let i=0;i<2000;i++){const release=await g.acquire();if(typeof release!=='function')throw Error('unexpected sequential rejection');release();}
assert.deepEqual(g.stats(),{active:0,waiting:0});
for(const n of [200,500]){
 const clk=clock(),pool=createReadAdmission({schedule:clk.schedule,cancel:clk.cancel});
 const admitted=Array.from({length:n},()=>pool.acquire());
 assert.deepEqual(pool.stats(),{active:8,waiting:32});
 const first=await Promise.all(admitted.slice(0,8));assert.equal(first.length,8);
 const rejected=await Promise.all(admitted.slice(40));assert.equal(rejected.filter(x=>x===null).length,n-40);
 for(let offset=0;offset<40;offset+=8){const leases=await Promise.all(admitted.slice(offset,offset+8));assert.equal(leases.every(v=>typeof v==='function'),true);leases.forEach(release=>release());}
 assert.deepEqual(pool.stats(),{active:0,waiting:0});assert.equal(clk.count(),0);
}
for(const action of ['school','ranked_schools','percentiles','offices','honor_hall'])assert.equal(isLevelReadAction(action),true);
for(const action of ['verify','login','logout','school_like_add','level3_register'])assert.equal(isLevelReadAction(action),false);
const level=readFileSync('supabase/functions/beagu-level-api/index.ts','utf8'),culture=readFileSync('supabase/functions/beagu-school-culture-v1/index.ts','utf8');
for(const src of [level,culture]){
 assert.ok(src.includes('finally{releaseActor?.();releaseRead?.();releaseToken?.();}'));
 assert.ok(src.indexOf('releaseToken=tokenOccupancy.acquire')<src.indexOf('releaseRead=await readAdmission.acquire'));
 assert.ok(src.indexOf('readAdmission.acquire(req.signal)')<src.indexOf('actorOccupancy.acquire(actor)'));
 assert.ok(src.includes("error:'READ_BUSY',retryAfterSeconds:2"));
}
const sql=readFileSync('tests/v11303-read-shield-postgres.sql','utf8');assert.equal((sql.match(/\$\$/g)||[]).length,4);
console.log('PASS R5 bounded FIFO admission, timeout, abort, sequential reuse and 200/500 synthetic bursts');
