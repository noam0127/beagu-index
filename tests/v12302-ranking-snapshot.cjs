'use strict';
const assert=require('node:assert/strict'),{rankMeta,sanitize,createReader,dayKey}=require('../js/beagu-ranking-snapshot-v12302.js');
async function run(){
 const row={school_id:'1000000',school_name:'fixture',region:'경기',visitors:900,growth:899,is_new:false,rank_shift:2};
 const region={region:'경기',office:'테스트교육지원청',selections:900,growth:899,is_new:true,rank_shift:3};
 const raw={schools:[row],regions:[region]};
 const a=sanitize(raw,false),b=sanitize(raw,true);
 assert.deepEqual(Object.keys(a.schools[0]).sort(),['is_new','region','school_id','school_name']);
 assert.equal(a.regions[0].rank_shift,undefined);
 assert.equal(b.schools[0].visitors,undefined);assert.equal(b.regions[0].selections,undefined);
 assert.equal(rankMeta(b.schools[0],true).text,'▲ 2');assert.equal(rankMeta(b.schools[0],false),null);
 assert.equal(rankMeta(b.regions[0],true).text,'NEW');assert.equal(rankMeta(b.regions[0],false).text,'NEW');
 assert.equal(rankMeta({rank_shift:-3},true).text,'▼ 3');assert.equal(rankMeta({rank_shift:0},true),null);
 assert.equal(rankMeta({rank_shift:99},true),null);assert.equal(rankMeta({},true),null);
 let clock=0,calls=0;const read=createReader(async()=>{calls++;return {ok:true,status:200,json:async()=>raw}},()=>clock);
 const [x,y]=await Promise.all([read(''),read('')]);assert.equal(calls,1);assert.deepEqual(x,y);
 await read('');assert.equal(calls,1);clock=2698999;await read('');assert.equal(calls,1);clock=2700000;await read('');assert.equal(calls,2);
 await read('token');assert.equal(calls,3);await read('');assert.equal(calls,4);
 const denied=createReader(async t=>t?{ok:false,status:403}:{ok:true,status:200,json:async()=>raw});
 assert.equal((await denied('bad')).schools[0].rank_shift,undefined);
 const absent=createReader(async()=>({ok:false,status:404}));assert.equal(await absent(''),null);
 const fail=createReader(async()=>({ok:false,status:503}));await assert.rejects(fail(''));
 // Midnight in Korea is 15:00 UTC on the previous date.
 const midnight=Date.parse('2026-12-09T15:00:00Z');
 assert.notEqual(dayKey(midnight-1),dayKey(midnight));
 assert.equal(dayKey(midnight),dayKey(midnight+86399999));
 let dayClock=midnight-1,dayCalls=0;
 const daily=createReader(async()=>{dayCalls++;return {ok:true,status:200,json:async()=>raw}},()=>dayClock);
 await daily('');dayClock=midnight;await daily('');assert.equal(dayCalls,2,'previous day cache must not survive midnight');
 let resolveOld;dayClock=midnight-1;
 const racing=createReader(()=>new Promise(resolve=>{resolveOld=resolve;}),()=>dayClock);
 const old=racing('');dayClock=midnight;
 resolveOld({ok:true,status:200,json:async()=>raw});await assert.rejects(old,/RANKING_DAY_CHANGED/);
 console.log('PASS: KST midnight cache invalidation and stale in-flight rejection');
 console.log('PASS: no count payload, public NEW, verified shift, invalid token fail closed, shared request, cache, legacy fallback');
}
module.exports=run;if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
